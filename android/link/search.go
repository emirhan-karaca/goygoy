package main

import (
	"sort"
	"strings"
	"time"
	"unicode"
	"unicode/utf16"

	"golang.org/x/text/unicode/norm"
)

// Archive search mirrors the JS engine rules: whole words, Turkish/accent
// folding, quoted phrases and trailing * prefixes, newest first.
var searchFold = map[rune]string{
	'ı': "i", 'ł': "l", 'ø': "o", 'đ': "d", 'ð': "d", 'þ': "th", 'ß': "ss", 'æ': "ae", 'œ': "oe",
}

func foldSearch(s string) string {
	s = norm.NFC.String(s)
	var b strings.Builder
	for _, r := range s {
		switch r {
		case 'İ', 'I', 'ı':
			r = 'i'
		default:
			r = unicode.ToLower(r)
		}
		for _, part := range norm.NFD.String(string(r)) {
			if unicode.Is(unicode.Mn, part) {
				continue
			}
			if mapped, ok := searchFold[part]; ok {
				b.WriteString(mapped)
			} else {
				b.WriteRune(part)
			}
		}
	}
	return b.String()
}

func searchTokens(text string) []string {
	var out []string
	var cur []rune
	flush := func() {
		if len(cur) == 0 {
			return
		}
		if f := foldSearch(string(cur)); f != "" {
			out = append(out, f)
		}
		cur = cur[:0]
	}
	for _, r := range text {
		if unicode.IsLetter(r) || unicode.IsNumber(r) || unicode.Is(unicode.Mn, r) {
			cur = append(cur, r)
		} else {
			flush()
		}
	}
	flush()
	return out
}

type searchTerm struct {
	words  []string
	phrase bool
	prefix bool
}

func parseSearchQuery(input string) []searchTerm {
	s := []rune(strings.NewReplacer("“", "\"", "”", "\"", "„", "\"", "‟", "\"", "«", "\"", "»", "\"").Replace(input))
	var terms []searchTerm
	push := func(raw string, prefix bool) {
		words := searchTokens(raw)
		if len(words) == 0 {
			return
		}
		terms = append(terms, searchTerm{words: words, phrase: len(words) > 1, prefix: prefix && len(words) == 1})
	}
	for i := 0; i < len(s); {
		for i < len(s) && unicode.IsSpace(s[i]) {
			i++
		}
		if i >= len(s) {
			break
		}
		if s[i] == '"' {
			i++
			var buf []rune
			for i < len(s) && s[i] != '"' {
				buf = append(buf, s[i])
				i++
			}
			if i < len(s) {
				i++
			}
			push(string(buf), false)
		} else {
			var buf []rune
			for i < len(s) && !unicode.IsSpace(s[i]) && s[i] != '"' {
				buf = append(buf, s[i])
				i++
			}
			raw := string(buf)
			prefix := strings.HasSuffix(raw, "*")
			if prefix {
				raw = strings.TrimRight(raw, "*")
			}
			push(raw, prefix)
		}
	}
	return terms
}

func termMatches(tokens []string, term searchTerm) bool {
	if len(term.words) == 1 {
		w := term.words[0]
		if term.prefix {
			for _, t := range tokens {
				if strings.HasPrefix(t, w) {
					return true
				}
			}
			return false
		}
		for _, t := range tokens {
			if t == w {
				return true
			}
		}
		return false
	}
	for i := 0; i+len(term.words) <= len(tokens); i++ {
		ok := true
		for j, w := range term.words {
			if tokens[i+j] != w {
				ok = false
				break
			}
		}
		if ok {
			return true
		}
	}
	return false
}

func matchSearchTokens(tokens []string, terms []searchTerm) bool {
	if len(terms) == 0 {
		return false
	}
	for _, term := range terms {
		if !termMatches(tokens, term) {
			return false
		}
	}
	return true
}

func compareUTF16(a, b string) int {
	if a == b {
		return 0
	}
	ua, ub := utf16.Encode([]rune(a)), utf16.Encode([]rune(b))
	n := len(ua)
	if len(ub) < n {
		n = len(ub)
	}
	for i := 0; i < n; i++ {
		if ua[i] != ub[i] {
			if ua[i] < ub[i] {
				return -1
			}
			return 1
		}
	}
	if len(ua) < len(ub) {
		return -1
	}
	return 1
}

type searchRow struct {
	ts                        int64
	seq                       int
	chat, sender, date, clock string
	text                      string
}

func (s *session) search(q command) obj {
	from, to := strings.TrimSpace(q.From), strings.TrimSpace(q.To)
	if from != "" && !validDate(from) {
		return problem("Geçerli bir tarih aralığı seç.")
	}
	if to != "" && !validDate(to) {
		return problem("Geçerli bir tarih aralığı seç.")
	}
	if from != "" && to != "" && from > to {
		from, to = to, from
	}
	off := q.Offset
	if off < 0 {
		off = 0
	}
	lim := q.Limit
	if lim <= 0 {
		lim = 40
	}
	if lim > 100 {
		lim = 100
	}
	terms := parseSearchQuery(q.Query)
	if len(terms) == 0 {
		return obj{"total": 0, "offset": off, "limit": lim, "hasMore": false, "hits": []obj{}, "senders": []string{}}
	}

	// Copy lightweight message rows under the lock, then filter and sort outside it.
	s.Lock()
	zone := s.zone
	me := s.me
	rows := make([]searchRow, 0)
	for key, c := range s.chats {
		if len(c.messages) == 0 {
			continue
		}
		isGroup := strings.HasSuffix(key, "@g.us")
		chatLabel, _ := s.chatLabel(key)
		senderLabel := s.senderLabel(key)
		senderNames := map[string]string{}
		for _, r := range c.messages {
			if from != "" && r.day < from {
				continue
			}
			if to != "" && r.day > to {
				continue
			}
			var sender string
			switch {
			case r.mine:
				sender = me
			case !isGroup:
				sender = senderLabel
			default:
				name, ok := senderNames[r.sender]
				if !ok {
					name = s.senderLabel(r.sender)
					senderNames[r.sender] = name
				}
				sender = name
			}
			body := r.body
			if body == "" && r.kind != "" {
				body = mediaPlaceholder(r.kind)
			}
			at := time.Unix(r.ts, 0).In(zone)
			rows = append(rows, searchRow{
				ts: r.ts, seq: r.sequence, chat: chatLabel, sender: sender,
				date: at.Format("2006-01-02"), clock: at.Format("15:04"), text: body,
			})
		}
	}
	s.Unlock()

	wanted := q.Sender
	counts := map[string]int{}
	for _, r := range rows {
		counts[r.sender]++
	}
	hits := make([]searchRow, 0)
	for _, r := range rows {
		if wanted != "" && r.sender != wanted {
			continue
		}
		if !matchSearchTokens(searchTokens(r.text), terms) {
			continue
		}
		hits = append(hits, r)
	}
	sort.SliceStable(hits, func(i, j int) bool {
		if hits[i].ts == hits[j].ts {
			return hits[i].seq > hits[j].seq
		}
		return hits[i].ts > hits[j].ts
	})
	total := len(hits)
	if off > total {
		off = total
	}
	end := off + lim
	if end > total {
		end = total
	}
	out := make([]obj, 0, end-off)
	for _, h := range hits[off:end] {
		out = append(out, obj{"chat": h.chat, "sender": h.sender, "date": h.date, "time": h.clock, "text": h.text})
	}
	type nameCount struct {
		name string
		n    int
	}
	list := make([]nameCount, 0, len(counts))
	for name, n := range counts {
		list = append(list, nameCount{name, n})
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].n == list[j].n {
			return compareUTF16(list[i].name, list[j].name) < 0
		}
		return list[i].n > list[j].n
	})
	senders := make([]string, 0, len(list))
	for _, item := range list {
		senders = append(senders, item.name)
	}
	return obj{
		"total": total, "offset": off, "limit": lim,
		"hasMore": off+len(out) < total, "hits": out, "senders": senders,
	}
}
