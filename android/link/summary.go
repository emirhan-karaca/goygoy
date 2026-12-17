package main

import (
	"errors"
	"maps"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"go.mau.fi/util/emojirunes"
	"golang.org/x/text/unicode/norm"
)

const (
	starterGapMin    = 60
	sessionGapMin    = 10
	doubleTextGapMin = 5
	burstGapMin      = 2
	burstMinMsgs     = 4
	ngramMaxWord     = 24
	ngramMaxLen      = 48
	maxSendersYr     = 4000
	maxFacesYr       = 4096
	maxFaceUTF16     = 48
)

var (
	urlRe        = regexp.MustCompile(`(?i)(?:https?://|www\.)\S+|[^\s@]+@[^\s@]+\.[^\s@]+`)
	wordTokenRe  = regexp.MustCompile(`[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*`)
	trCliticRe   = regexp.MustCompile(`(?:^|[^\p{L}\p{N}])\p{L}+\s+(?:m[ıiuü](?:y[ıiuü]m|s[ıiuü]n|y[ıiuü]z|s[ıiuü]n[ıiuü]z|lar|ler|d[ıiuü]r|yd[ıiuü]|ym[ıiuü]ş)?)(?:$|[^\p{L}\p{N}])`)
	trStartRe    = regexp.MustCompile(`^(?:naber|ne\s+haber|nasılsın|nasılsınız|napıyorsun|napıyon|napıyosun|napıon|ne\s+yapıyorsun|ne\s+yapıyon|noldu|ne\s+oldu|nerdesin|neredesin|neredeydin|nereye|nerede|nerde|nereden|nerden|ne\s+zaman|saat\s+kaç|saat\s+kaçta|kaçta|kaça|kaç\s+kişi|kaç\s+lira|kaç\s+tl|hangisi|hangi\s+\p{L}+|neden|niye|niçin|acaba|kim\s+\p{L}+|kiminle|kime|kimi)(?:$|[^\p{L}\p{N}])`)
	trPhraseRe   = regexp.MustCompile(`(?:^|[^\p{L}\p{N}])(?:naber|ne\s+haber|nasılsın|nasılsınız|napıyorsun|napıyon|nerdesin|neredesin|ne\s+zaman|saat\s+kaçta|olur\s+mu|var\s+mı|yok\s+mu|tamam\s+mı|müsait\s+misin|gelecek\s+misin|geliyor\s+musun)(?:$|[^\p{L}\p{N}])`)
	lineStampRe  = regexp.MustCompile(`^\s*\[?\d{1,4}[./-]\d{1,2}[./-]\d{1,4}`)
	editSuffixRe = regexp.MustCompile(`(?i)\s*<\s*(?:bu mesaj düzenlendi|this message was edited|edited)\s*>\s*$`)
	exportNoteRe = regexp.MustCompile(`(?i)^(?:<)?(?:bu mesaj silindi|bu mesajı sildiniz|bu mesajı sildin|this message was deleted|you deleted this message|this message was edited|bu mesaj düzenlendi)(?:>)?[.!]?$`)
)

func jsTrim(s string) string {
	return strings.TrimFunc(s, func(r rune) bool { return unicode.IsSpace(r) || r == '\ufeff' })
}

func sanitizeBodyForTxt(body string) string {
	body = strings.ReplaceAll(body, "\r\n", "\n")
	body = strings.ReplaceAll(body, "\r", "\n")
	lines := strings.Split(body, "\n")
	for i := 1; i < len(lines); i++ {
		if lineStampRe.MatchString(lines[i]) {
			lines[i] = "> " + lines[i]
		}
	}
	out := jsTrim(strings.Join(lines, "\n"))
	if out == "" {
		return "<Medya>"
	}
	return out
}

func cleanTextLine(s string) string {
	var b strings.Builder
	for _, r := range s {
		switch {
		case r == '\u0000' || r == '\u200b' || r == '\u200e' || r == '\u200f' ||
			(r >= '\u202a' && r <= '\u202e') || (r >= '\u2066' && r <= '\u2069') || r == '\ufeff':
			continue
		case r == '\u00a0' || r == '\u202f':
			b.WriteByte(' ')
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}

func trLower(s string) string {
	s = norm.NFC.String(s)
	var b strings.Builder
	b.Grow(len(s))
	for _, r := range s {
		switch r {
		case '’':
			b.WriteByte('\'')
		case 'I':
			b.WriteRune('ı')
		case 'İ':
			b.WriteByte('i')
		default:
			b.WriteRune(unicode.ToLower(r))
		}
	}
	return b.String()
}

func utf16Len(s string) int {
	n := 0
	for _, r := range s {
		if r >= 0x10000 {
			n += 2
		} else {
			n++
		}
	}
	return n
}

func hasDigit(s string) bool {
	for _, r := range s {
		if unicode.IsNumber(r) {
			return true
		}
	}
	return false
}

func isRegionalIndicator(r rune) bool { return r >= 0x1F1E6 && r <= 0x1F1FF }
func isEmojiModifier(r rune) bool     { return r >= 0x1F3FB && r <= 0x1F3FF }
func isKeycapBase(r rune) bool        { return (r >= '0' && r <= '9') || r == '#' || r == '*' }
func isEmojiBase(r rune) bool {
	if r == 0x200D || r == 0xFE0F || r == 0xFE0E || r == 0x20E3 || isEmojiModifier(r) || isRegionalIndicator(r) {
		return false
	}
	return emojirunes.Is(r)
}

func extractEmojis(s string, emit func(string)) {
	for i := 0; i < len(s); {
		r, sz := utf8.DecodeRuneInString(s[i:])
		if r < 0x80 && !isKeycapBase(r) {
			i += sz
			continue
		}
		// Regional indicator pair (flags)
		if isRegionalIndicator(r) {
			if i+sz < len(s) {
				r2, sz2 := utf8.DecodeRuneInString(s[i+sz:])
				if isRegionalIndicator(r2) {
					emit(s[i : i+sz+sz2])
					i += sz + sz2
					continue
				}
			}
			i += sz
			continue
		}
		// Keycap sequences: [#*0-9]\uFE0F?\u20E3
		if isKeycapBase(r) {
			j := i + sz
			if j < len(s) {
				rn, sn := utf8.DecodeRuneInString(s[j:])
				if rn == 0xFE0F {
					j += sn
				}
			}
			if j < len(s) {
				rn, sn := utf8.DecodeRuneInString(s[j:])
				if rn == 0x20E3 {
					emit(s[i : j+sn])
					i = j + sn
					continue
				}
			}
			i += sz
			continue
		}
		// Extended pictographic / emoji ZWJ sequence
		if isEmojiBase(r) {
			j := i + sz
			for {
				if j < len(s) {
					rn, sn := utf8.DecodeRuneInString(s[j:])
					if rn == 0xFE0F || rn == 0xFE0E {
						j += sn
					}
				}
				if j < len(s) {
					rn, sn := utf8.DecodeRuneInString(s[j:])
					if isEmojiModifier(rn) {
						j += sn
					}
				}
				// Tag sequences (e.g. subdivision flags)
				for j < len(s) {
					rn, sn := utf8.DecodeRuneInString(s[j:])
					if rn >= 0xE0020 && rn <= 0xE007F {
						j += sn
					} else {
						break
					}
				}
				if j < len(s) {
					rn, sn := utf8.DecodeRuneInString(s[j:])
					if rn == 0x200D && j+sn < len(s) {
						rNext, sNext := utf8.DecodeRuneInString(s[j+sn:])
						if isEmojiBase(rNext) {
							j += sn + sNext
							continue
						}
					}
				}
				break
			}
			emit(s[i:j])
			i = j
			continue
		}
		i += sz
	}
}

func isQuestionText(s string) bool {
	if s == "" {
		return false
	}
	cleanStr := strings.TrimSpace(urlRe.ReplaceAllString(s, " "))
	if cleanStr == "" {
		return false
	}
	if strings.ContainsRune(cleanStr, '?') {
		return true
	}
	if utf16Len(cleanStr) > 220 {
		return false
	}
	low := trLower(cleanStr)
	return trCliticRe.MatchString(low) || trStartRe.MatchString(low) || trPhraseRe.MatchString(low)
}

func countWordsAndTrack(s string, dr *dayStats, authored bool) int {
	count := 0
	for _, part := range urlRe.Split(s, -1) {
		tokens := wordTokenRe.FindAllString(part, -1)
		count += len(tokens)
		if !authored {
			continue
		}
		previous, pair := "", ""
		for _, tok := range tokens {
			if utf16Len(tok) > 64 || hasDigit(tok) {
				previous, pair = "", ""
				continue
			}
			w := trLower(tok)
			if dr.words == nil {
				dr.words = map[string]int{}
			}
			dr.words[w]++
			if l := utf16Len(w); l < 2 || l > ngramMaxWord {
				previous, pair = "", ""
				continue
			}
			if pair != "" && utf16Len(pair)+1+utf16Len(w) <= ngramMaxLen {
				if dr.tg == nil {
					dr.tg = map[string]int{}
				}
				dr.tg[pair+" "+w]++
			}
			pair = ""
			if previous != "" {
				pair = previous + " " + w
				if utf16Len(pair) <= ngramMaxLen {
					if dr.bg == nil {
						dr.bg = map[string]int{}
					}
					dr.bg[pair]++
				}
			}
			previous = w
		}
	}
	return count
}

type dayStats struct {
	c         int
	m         int
	h         map[string]int
	f         map[string]int
	w         int
	ch        int
	tc        int
	me        int
	mk        map[string]int
	q         int
	st        int
	rb        map[string]int
	carry     *carryStats
	words     map[string]int
	mediaIds  map[string]int
	dt        int
	bc        int
	cm        int
	en        int
	em        int
	nextEdge  []int
	crossRuns [][2]int
	bg        map[string]int
	tg        map[string]int
}

type carryStats struct {
	hasReply bool
	replyMin int
}

type authorStats struct {
	total  int
	hours  [24]int
	months [12]int
	days   map[int]int
	faces  map[string]int
	daily  map[int]*dayStats
}

type sessionPart struct {
	day    int
	start  int
	end    int
	msgs   int
	people map[string]struct{}
}

func encodeStringIntMap(m map[string]int) obj {
	entries := make([][2]any, 0, len(m))
	for _, k := range slices.Sorted(maps.Keys(m)) {
		entries = append(entries, [2]any{k, m[k]})
	}
	return obj{"mapEntries": entries}
}

func encodeIntIntMap(m map[int]int) obj {
	entries := make([][2]any, 0, len(m))
	for _, k := range slices.Sorted(maps.Keys(m)) {
		entries = append(entries, [2]any{k, m[k]})
	}
	return obj{"mapEntries": entries}
}

func encodeDayStats(d *dayStats) obj {
	o := obj{
		"c":  d.c,
		"m":  d.m,
		"h":  d.h,
		"f":  nil,
		"w":  d.w,
		"ch": d.ch,
		"tc": d.tc,
		"me": d.me,
		"mk": nil,
		"q":  d.q,
		"st": d.st,
		"rb": nil,
	}
	if len(d.f) > 0 {
		o["f"] = encodeStringIntMap(d.f)
	}
	if len(d.mk) > 0 {
		o["mk"] = d.mk
	}
	if len(d.rb) > 0 {
		o["rb"] = d.rb
	}
	if d.carry != nil {
		if d.carry.hasReply {
			o["carry"] = obj{"replyMin": d.carry.replyMin}
		} else {
			o["carry"] = obj{"replyMin": nil}
		}
	}
	if len(d.words) > 0 {
		o["words"] = encodeStringIntMap(d.words)
	}
	if len(d.mediaIds) > 0 {
		o["mediaIds"] = encodeStringIntMap(d.mediaIds)
	}
	if d.dt > 0 {
		o["dt"] = d.dt
	}
	if d.bc > 0 {
		o["bc"] = d.bc
	}
	if d.cm > 0 {
		o["cm"] = d.cm
	}
	if d.en > 0 {
		o["en"] = d.en
	}
	if d.em > 0 {
		o["em"] = d.em
	}
	if d.nextEdge != nil {
		o["nextEdge"] = d.nextEdge
	}
	if d.crossRuns != nil {
		o["crossRuns"] = d.crossRuns
	}
	if len(d.bg) > 0 {
		o["bg"] = encodeStringIntMap(d.bg)
	}
	if len(d.tg) > 0 {
		o["tg"] = encodeStringIntMap(d.tg)
	}
	return o
}

func encodeSessionPart(p *sessionPart) obj {
	people := make([]string, 0, len(p.people))
	for _, name := range slices.Sorted(maps.Keys(p.people)) {
		people = append(people, name)
	}
	return obj{
		"day":    p.day,
		"start":  p.start,
		"end":    p.end,
		"msgs":   p.msgs,
		"people": obj{"setValues": people},
	}
}

// summarizeSelected computes the exact Goygoy stats payload directly in Go,
// eliminating text formatting + WebView regex re-parsing during Android import.
func summarizeSelected(selected []message, zone *time.Location) obj {
	stats, err := summarizeSelectedChecked(selected, zone)
	if err != nil {
		return problem(err.Error())
	}
	return stats
}

func summarizeSelectedChecked(selected []message, zone *time.Location) (obj, error) {
	sortMessages(selected)

	years := map[int]map[string]*authorStats{}
	var sessions [][]*sessionPart
	dailyBest := map[int]map[string]*sessionPart{}
	allSenders := map[string]struct{}{}

	total := 0
	minDay := int(^uint(0) >> 1)
	maxDay := -minDay - 1
	hasPrev := false
	prevTsMin := 0
	prevSender := ""
	var curSession []*sessionPart

	flushSession := func() {
		if len(curSession) == 0 {
			return
		}
		if len(curSession) > 1 {
			sessions = append(sessions, curSession)
		} else {
			part := curSession[0]
			if part.end > part.start {
				winners := dailyBest[part.day]
				if winners == nil {
					winners = map[string]*sessionPart{}
					dailyBest[part.day] = winners
				}
				for person := range part.people {
					old := winners[person]
					delta := 1
					if old != nil {
						delta = (part.end - part.start) - (old.end - old.start)
					}
					if delta > 0 || (delta == 0 && part.msgs > old.msgs) {
						winners[person] = part
					}
				}
			}
		}
		curSession = nil
	}
	var prevDr *dayStats
	burstLen := 0
	var burstDr *dayStats
	// Preserve each day's contribution for date ranges selected in the WebView.
	type burstPart struct {
		dr *dayStats
		n  int
	}
	var burstParts []burstPart
	burstID := 0
	closeBurst := func() {
		if burstLen >= burstMinMsgs && burstDr != nil {
			if burstParts != nil {
				for _, part := range burstParts {
					part.dr.crossRuns = append(part.dr.crossRuns, [2]int{burstID, part.n})
				}
				burstID++
			} else {
				burstDr.bc++
				burstDr.cm += burstLen
			}
		}
		burstLen = 0
		burstDr = nil
		burstParts = nil
	}

	collectFaces := func(a *authorStats, dr *dayStats, text string) {
		if text == "" {
			return
		}
		extractEmojis(text, func(face string) {
			if utf16Len(face) <= maxFaceUTF16 && (len(a.faces) < maxFacesYr || a.faces[face] > 0) {
				a.faces[face]++
				if dr.f == nil {
					dr.f = map[string]int{}
				}
				dr.f[face]++
			}
		})
	}

	for _, r := range selected {
		sender := jsTrim(cleanTextLine(r.sender))
		if sender == "" {
			continue
		}

		t := time.Unix(r.ts, 0).In(zone)
		year, mo, dom := t.Date()
		if year < 2009 || year > 2099 {
			continue
		}
		monthIdx := int(mo) - 1
		hour, minute := t.Hour(), t.Minute()
		dayNum := int(time.Date(year, mo, dom, 0, 0, 0, 0, time.UTC).Unix() / 86400)
		tsMin := dayNum*1440 + hour*60 + minute
		allSenders[sender] = struct{}{}

		yMap := years[year]
		if yMap == nil {
			yMap = map[string]*authorStats{}
			years[year] = yMap
		}
		a := yMap[sender]
		if a == nil {
			if len(yMap) >= maxSendersYr {
				return nil, errors.New("Dosyada çok fazla farklı gönderen var.")
			}
			a = &authorStats{
				days:  map[int]int{},
				faces: map[string]int{},
				daily: map[int]*dayStats{},
			}
			yMap[sender] = a
		}

		hasGap := hasPrev && tsMin >= prevTsMin
		gap := 0
		if hasGap {
			gap = tsMin - prevTsMin
		}
		isStarter := !hasGap || gap >= starterGapMin
		hasReply := hasGap && gap < starterGapMin && prevSender != "" && prevSender != sender
		replyMin := 0
		if hasReply {
			replyMin = gap
		}

		if !hasGap || gap > sessionGapMin {
			flushSession()
		}
		var part *sessionPart
		if len(curSession) > 0 && curSession[len(curSession)-1].day == dayNum {
			part = curSession[len(curSession)-1]
		} else {
			part = &sessionPart{day: dayNum, start: tsMin, end: tsMin, people: map[string]struct{}{}}
			curSession = append(curSession, part)
		}
		part.end = tsMin
		part.msgs++
		part.people[sender] = struct{}{}

		prevWho, prevRec, prevHasGap, prevGap := prevSender, prevDr, hasGap, gap
		crossesDay := hasGap && prevTsMin/1440 < dayNum
		continuesPrevDay := !isStarter && crossesDay
		hasPrev = true
		prevTsMin = tsMin
		prevSender = sender

		a.total++
		total++
		a.hours[hour]++
		a.months[monthIdx]++
		a.days[dayNum]++

		dr := a.daily[dayNum]
		if dr == nil {
			dr = &dayStats{m: monthIdx, h: map[string]int{}}
			a.daily[dayNum] = dr
		}
		// Conversation rhythm signals: double texts, rapid cascades and who ends a long silence.
		if crossesDay {
			if (prevWho == sender && prevGap <= doubleTextGapMin) || prevGap >= starterGapMin {
				prevRec.nextEdge = []int{dayNum, prevGap}
			}
		} else if prevHasGap && prevRec != nil {
			if prevWho == sender && prevGap <= doubleTextGapMin {
				prevRec.dt++
			}
			if prevGap >= starterGapMin {
				prevRec.en++
				if prevGap > prevRec.em {
					prevRec.em = prevGap
				}
			}
		}
		if prevHasGap && prevWho == sender && prevGap <= burstGapMin {
			if crossesDay {
				if burstParts == nil {
					burstParts = []burstPart{{burstDr, burstLen}}
				}
				burstParts = append(burstParts, burstPart{dr: dr})
			}
			if burstParts != nil {
				burstParts[len(burstParts)-1].n++
			}
			burstLen++
			burstDr = dr
		} else {
			closeBurst()
			burstLen = 1
			burstDr = dr
		}
		prevDr = dr
		dr.c++
		hKey := strconv.Itoa(hour)
		dr.h[hKey]++
		if isStarter {
			dr.st++
		}
		if continuesPrevDay {
			dr.carry = &carryStats{hasReply: hasReply, replyMin: replyMin}
		}
		if hasReply {
			if dr.rb == nil {
				dr.rb = map[string]int{}
			}
			rKey := strconv.Itoa(replyMin)
			dr.rb[rKey]++
		}

		// Mirror Goygoy.parseMessages on the full exported line: sanitize the
		// body, remove invisible marks like cleanLines, then count/trim each
		// continuation line separately with the same media/authored rules.
		bodyForExport := sanitizeBodyForTxt(r.body)
		segments := strings.Split(cleanTextLine(bodyForExport), "\n")
		body := segments[0]
		body = editSuffixRe.ReplaceAllString(body, "")
		authored := !r.forwarded && !r.notAuthored
		lastAuthored := authored && !exportNoteRe.MatchString(jsTrim(body))
		lastWasMedia := false
		lastHadQ := false
		if r.kind != "" {
			if r.id != "" {
				if dr.mediaIds == nil {
					dr.mediaIds = map[string]int{}
				}
				dr.mediaIds[r.id]++
			}
			dr.me++
			if dr.mk == nil {
				dr.mk = map[string]int{}
			}
			dr.mk[r.kind]++
			lastWasMedia = true
		}
		if r.kind == "" || r.hasCaption {
			lastWasMedia = false
			trimmed := jsTrim(body)
			dr.tc++
			dr.ch += utf16Len(trimmed)
			dr.w += countWordsAndTrack(trimmed, dr, lastAuthored)
			if isQuestionText(trimmed) {
				dr.q++
				lastHadQ = true
			}
		}
		collectFaces(a, dr, body)
		for _, line := range segments[1:] {
			collectFaces(a, dr, line)
			if !lastWasMedia {
				trimmed := jsTrim(editSuffixRe.ReplaceAllString(line, ""))
				if trimmed != "" {
					dr.ch += utf16Len(trimmed) + 1
					dr.w += countWordsAndTrack(trimmed, dr, lastAuthored && !exportNoteRe.MatchString(trimmed))
					if !lastHadQ && isQuestionText(trimmed) {
						dr.q++
						lastHadQ = true
					}
				}
			}
		}

		if dayNum < minDay {
			minDay = dayNum
		}
		if dayNum > maxDay {
			maxDay = dayNum
		}
	}
	flushSession()
	closeBurst()

	seenParts := map[*sessionPart]struct{}{}
	for _, day := range slices.Sorted(maps.Keys(dailyBest)) {
		winners := dailyBest[day]
		for _, name := range slices.Sorted(maps.Keys(winners)) {
			part := winners[name]
			if _, ok := seenParts[part]; !ok {
				seenParts[part] = struct{}{}
				sessions = append(sessions, []*sessionPart{part})
			}
		}
	}

	// Encode years map in wire format expected by decodeStats in wa-bridge.js
	yearEntries := make([][2]any, 0, len(years))
	for _, yr := range slices.Sorted(maps.Keys(years)) {
		authorMap := years[yr]
		authorEntries := make([][2]any, 0, len(authorMap))
		for _, name := range slices.Sorted(maps.Keys(authorMap)) {
			a := authorMap[name]
			dailyEntries := make([][2]any, 0, len(a.daily))
			for _, dNum := range slices.Sorted(maps.Keys(a.daily)) {
				dailyEntries = append(dailyEntries, [2]any{dNum, encodeDayStats(a.daily[dNum])})
			}
			authorEntries = append(authorEntries, [2]any{name, obj{
				"total":  a.total,
				"hours":  a.hours[:],
				"months": a.months[:],
				"days":   encodeIntIntMap(a.days),
				"faces":  encodeStringIntMap(a.faces),
				"daily":  obj{"mapEntries": dailyEntries},
			}})
		}
		yearEntries = append(yearEntries, [2]any{yr, obj{"mapEntries": authorEntries}})
	}

	encSessions := make([][]obj, 0, len(sessions))
	for _, chain := range sessions {
		row := make([]obj, 0, len(chain))
		for _, part := range chain {
			row = append(row, encodeSessionPart(part))
		}
		encSessions = append(encSessions, row)
	}

	if total == 0 {
		minDay = 0
		maxDay = 0
	}

	return obj{
		"years":            obj{"mapEntries": yearEntries},
		"total":            total,
		"bad":              0,
		"ambiguous":        false,
		"order":            "dmy",
		"minDay":           minDay,
		"maxDay":           maxDay,
		"participantCount": len(allSenders),
		"sessions":         encSessions,
	}, nil
}
