package main

import (
	"context"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"sort"
	"strings"
	"sync"
	"time"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/proto/waHistorySync"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

type waHistorySyncMsgBatch struct {
	data *waHistorySync.HistorySync
}

type message struct {
	ts                          int64
	sequence                    int
	day, sender, body, kind, id string
	mine, forwarded             bool
}
type chat struct {
	name       string
	messages   map[string]message
	oldest     types.MessageInfo
	boundary   string
	last       int64
	rangeFrom  string
	rangeTo    string
	rangeCount int
	dirty      bool
}

func clean(x string) string {
	// Apply the same normalization as the web bridge before comparing a
	// contact's label with the linked user's own name.
	x = strings.Map(func(r rune) rune {
		switch {
		case r == '\u200b', r == '\u200e', r == '\u200f', r == '\ufeff',
			r >= '\u202a' && r <= '\u202e', r >= '\u2066' && r <= '\u2069':
			return -1
		case r == ':', r < 32:
			return ' '
		}
		return r
	}, x)
	x = strings.Join(strings.Fields(x), " ")
	if r := []rune(x); len(r) > 80 {
		return string(r[:80])
	}
	return x
}
func jid(x string) string {
	j, _ := types.ParseJID(x)
	if j.User == "" {
		return ""
	}
	return j.ToNonAD().String()
}
func first(a ...string) string {
	for _, v := range a {
		if v != "" {
			return v
		}
	}
	return ""
}
func (s *session) key(x string) string { return first(s.aliases[x], x) }
func (s *session) alias(a, b string) {
	if strings.HasSuffix(b, "@lid") {
		a, b = b, a
	}
	if !strings.HasSuffix(a, "@lid") || !strings.HasSuffix(b, "@s.whatsapp.net") || s.aliases[a] == b {
		return
	}
	s.aliases[a] = b
	s.lids[b] = a
	s.saved[b] = first(s.saved[b], s.saved[a])
	s.names[b] = first(s.names[b], s.names[a])
	if old := s.chats[a]; old != nil {
		delete(s.chats, a)
		if c := s.chats[b]; c == nil {
			s.chats[b] = old
		} else {
			c.name = first(c.name, old.name)
			if old.boundary != "" && (c.boundary == "" || old.boundary < c.boundary) {
				c.boundary = old.boundary
			}
			for id, m := range old.messages {
				if _, ok := c.messages[id]; ok {
					s.total--
				}
				c.messages[id] = m
			}
			if c.oldest.ID == "" || old.oldest.ID != "" && old.oldest.Timestamp.Before(c.oldest.Timestamp) {
				c.oldest = old.oldest
			}
			c.last = max(c.last, old.last)
			c.dirty = true
		}
	}
	if wake := s.olderNotify[a]; wake != nil && s.olderNotify[b] == nil {
		s.olderNotify[b] = wake
		delete(s.olderNotify, a)
	}
	s.revision++
}
func (s *session) contacts() {
	if s.ctx.Err() != nil || s.client == nil || s.client.Store.Contacts == nil {
		return
	}
	entries, err := s.client.Store.Contacts.GetAllContacts(s.ctx)
	if err != nil {
		return
	}
	s.Lock()
	defer s.Unlock()
	for user, c := range entries {
		k := s.key(user.ToNonAD().String())
		if n := clean(first(c.FullName, c.FirstName)); n != "" {
			s.saved[k] = n
		}
		if n := clean(first(c.PushName, c.BusinessName)); n != "" {
			s.names[k] = n
		}
	}
	s.revision++
}
func (s *session) enqueueHistory(data *waHistorySync.HistorySync) {
	if data == nil {
		return
	}
	s.Lock()
	s.histPending++
	s.last = time.Now()
	s.Unlock()
	batch := &waHistorySyncMsgBatch{data: data}
	select {
	case s.histCh <- batch:
	case <-s.ctx.Done():
		s.Lock()
		s.histPending--
		s.Unlock()
	}
}
func (s *session) histWorker() {
	for {
		select {
		case <-s.ctx.Done():
			return
		case batch := <-s.histCh:
			if batch == nil {
				continue
			}
			s.history(batch.data)
			s.Lock()
			s.histPending--
			s.Unlock()
		}
	}
}
func (s *session) notifyOlderLocked(k string) {
	if ch := s.olderNotify[s.key(k)]; ch != nil {
		select {
		case ch <- struct{}{}:
		default:
		}
	}
}
func (s *session) history(data *waHistorySync.HistorySync) {
	s.Lock()
	for _, p := range data.GetPhoneNumberToLidMappings() {
		s.alias(jid(p.GetLidJID()), jid(p.GetPnJID()))
	}
	for _, p := range data.GetPushnames() {
		if n := clean(p.GetPushname()); n != "" {
			s.names[s.key(jid(p.GetID()))] = n
		}
	}
	// RecentStickers can arrive before or after a conversation. These entries
	// only supply another download path for an already counted sticker.
	for _, sticker := range data.GetRecentStickers() {
		if len(sticker.GetFileSHA256()) != sha256.Size || sticker.GetFileLength() > maxReactionBytes {
			continue
		}
		cp := mediaCopy{file: sticker, rawURL: sticker.GetURL(), mime: "image/webp",
			size: sticker.GetFileLength(), ts: int64(sticker.GetLastStickerSentTS()), isLottie: sticker.GetIsLottie()}
		if !cp.hasPath() {
			continue
		}
		id := "sticker:" + hex.EncodeToString(sticker.GetFileSHA256())
		if s.recentStickers == nil {
			s.recentStickers = make(map[string]mediaCopy)
		}
		if old, ok := s.recentStickers[id]; !ok || old.ts <= cp.ts {
			s.recentStickers[id] = cp
		}
	}
	s.chunks++
	s.progress = int(data.GetProgress())
	s.phase = data.GetSyncType().String()
	s.last = time.Now()
	s.Unlock()

	for _, conv := range data.GetConversations() {
		if s.ctx.Err() != nil {
			return
		}
		id, err := types.ParseJID(conv.GetID())
		if err != nil || !supported(id) {
			continue
		}
		key := id.ToNonAD().String()

		s.Lock()
		lid, pn := jid(conv.GetLidJID()), jid(conv.GetPnJID())
		s.alias(lid, pn)
		s.alias(key, pn)
		s.alias(key, lid)
		// When the device's own LID hasn't arrived yet, ParseWebMessage
		// needs the mapped number to resolve outgoing messages.
		if id.Server == types.HiddenUserServer && s.client != nil && s.client.Store.GetLID().IsEmpty() {
			if mapped, err := types.ParseJID(s.key(key)); err == nil && mapped.Server == types.DefaultUserServer {
				id = mapped
			}
		}
		c := s.get(key)
		c.name = first(clean(conv.GetName()), clean(conv.GetDisplayName()), c.name)
		fromStr, fromUnix := s.from, s.fromUnix
		s.Unlock()

		// Parse in-range messages outside the global lock; skip old messages BEFORE ParseWebMessage!
		rawMsgs := conv.GetMessages()
		parsed := make([]*events.Message, 0, min(len(rawMsgs), 256))
		convBoundary := ""
		for _, item := range rawMsgs {
			if s.ctx.Err() != nil {
				return
			}
			raw := item.GetMessage()
			if raw == nil {
				continue
			}
			if ts := int64(raw.GetMessageTimestamp()); ts > 0 && fromUnix > 0 && ts < fromUnix {
				convBoundary = fromStr
				continue
			}
			m, err := s.client.ParseWebMessage(id, raw)
			if err != nil || m == nil {
				continue
			}
			parsed = append(parsed, m)
		}

		// Apply entire conversation batch under a single lock acquisition.
		s.Lock()
		if convBoundary != "" {
			c = s.get(key)
			if c.boundary == "" || convBoundary < c.boundary {
				c.boundary = convBoundary
				s.revision++
			}
		}
		for _, m := range parsed {
			s.add(m)
		}
		if convBoundary != "" || len(parsed) > 0 {
			s.notifyOlderLocked(key)
		}
		s.Unlock()
	}

	s.Lock()
	s.last = time.Now()
	s.revision++
	s.scheduleContactsLocked()
	s.Unlock()
}
func supported(j types.JID) bool {
	return j.User != "" && (j.Server == types.GroupServer || j.Server == types.DefaultUserServer || j.Server == types.HiddenUserServer)
}
func (s *session) get(k string) *chat {
	k = s.key(k)
	if s.chats[k] == nil {
		s.chats[k] = &chat{messages: map[string]message{}, dirty: true}
	}
	return s.chats[k]
}
func (s *session) add(m *events.Message) {
	i := m.Info
	msg := m.Message
	if !supported(i.Chat) || i.ID == "" || i.Timestamp.IsZero() || m.IsViewOnce ||
		m.IsViewOnceV2 || m.IsViewOnceV2Extension || msg.GetImageMessage().GetViewOnce() ||
		msg.GetVideoMessage().GetViewOnce() || msg.GetAudioMessage().GetViewOnce() ||
		msg.GetPtvMessage().GetViewOnce() {
		return
	}
	sender := i.Sender.ToNonAD().String()
	k := i.Chat.ToNonAD().String()
	s.alias(sender, i.SenderAlt.ToNonAD().String())
	if !i.IsGroup && i.IsFromMe {
		s.alias(k, i.RecipientAlt.ToNonAD().String())
	}
	c := s.get(k)
	previous, seen := c.messages[i.ID]
	if seen && previous.id == "" {
		return
	}
	day := i.Timestamp.In(s.zone).Format(time.DateOnly)
	if day < s.from {
		// Keep only the fact that the requested boundary was crossed.
		if c.boundary == "" || s.from < c.boundary {
			c.boundary = s.from
			s.revision++
		}
		return
	}
	if !i.IsFromMe && i.PushName != "" {
		s.names[s.key(sender)] = clean(i.PushName)
	}
	r := message{day: day, ts: i.Timestamp.Unix(), sequence: s.revision, sender: sender, mine: i.IsFromMe}
	var cp mediaCopy
	var thumb []byte
	var thumbMime string
	var hash []byte
	var contextInfo *waE2E.ContextInfo
	switch {
	case msg.GetVideoMessage() != nil:
		v := msg.GetVideoMessage()
		contextInfo = v.GetContextInfo()
		r.kind = "video"
		r.body = strings.ReplaceAll(strings.ReplaceAll(v.GetCaption(), "\n", " "), "\r", " ")
		if v.GetGifPlayback() {
			r.kind = "gif"
			hash = v.GetFileSHA256()
			if len(hash) == 0 {
				if loc := first(v.GetDirectPath(), v.GetURL()); loc != "" {
					sum := sha256.Sum256([]byte(loc))
					hash = sum[:]
				}
			}
			cp = mediaCopy{file: v, rawURL: v.GetURL(), info: i, mime: "video/mp4", size: v.GetFileLength(), ts: r.ts}
			thumb = v.GetJPEGThumbnail()
			thumbMime = "image/jpeg"
		}
	case msg.GetStickerMessage() != nil:
		v := msg.GetStickerMessage()
		r.kind = "sticker"
		hash = v.GetFileSHA256()
		if len(hash) == 0 {
			if loc := first(v.GetDirectPath(), v.GetURL()); loc != "" {
				sum := sha256.Sum256([]byte(loc))
				hash = sum[:]
			}
		}
		cp = mediaCopy{file: v, rawURL: v.GetURL(), info: i, mime: "image/webp", size: v.GetFileLength(), ts: r.ts, isLottie: m.IsLottieSticker || v.GetIsLottie()}
		thumb = v.GetPngThumbnail()
		thumbMime = "image/png"
	case msg.GetPtvMessage() != nil:
		r.kind = "video"
	case msg.GetAudioMessage() != nil:
		r.kind = "audio"
	case msg.GetImageMessage() != nil:
		v := msg.GetImageMessage()
		contextInfo = v.GetContextInfo()
		r.kind = "image"
		r.body = strings.ReplaceAll(strings.ReplaceAll(v.GetCaption(), "\n", " "), "\r", " ")
	case msg.GetDocumentMessage() != nil:
		contextInfo = msg.GetDocumentMessage().GetContextInfo()
		r.kind = "other"
		r.body = strings.ReplaceAll(strings.ReplaceAll(msg.GetDocumentMessage().GetCaption(), "\n", " "), "\r", " ")
	case msg.GetContactMessage() != nil || msg.GetLocationMessage() != nil:
		r.kind = "other"
	default:
		contextInfo = msg.GetExtendedTextMessage().GetContextInfo()
		r.body = first(msg.GetConversation(), msg.GetExtendedTextMessage().GetText())
		if r.body == "" {
			return
		}
		r.body = strings.ReplaceAll(strings.ReplaceAll(r.body, "\n", " "), "\r", " ")
	}
	r.forwarded = contextInfo.GetIsForwarded() || contextInfo.GetForwardingScore() > 0
	if len(hash) == 0 && len(thumb) > 0 {
		sum := sha256.Sum256(thumb)
		hash = sum[:]
	}
	if len(hash) > 0 {
		r.id = r.kind + ":" + hex.EncodeToString(hash)
		if seen && previous.id != r.id {
			return
		}
		src := s.sources[r.id]
		src.addCopy(cp, thumb, thumbMime)
		s.sources[r.id] = src
	}
	// History and realtime events can supply complementary media metadata.
	// Preserve the original sender, message and counts on a duplicate.
	if seen {
		return
	}
	if c.oldest.ID == "" || i.Timestamp.Before(c.oldest.Timestamp) {
		c.oldest = i
	}
	c.last = max(c.last, r.ts)
	c.messages[i.ID] = r
	c.dirty = true
	if s.since == "" || day < s.since {
		s.since = day
	}
	s.total++
	s.revision++
}
func (s *session) label(k string) (string, string) {
	k = s.key(k)
	j, _ := types.ParseJID(k)
	phone := ""
	if j.Server == types.DefaultUserServer {
		phone = "+" + j.User
	}
	name := ""
	if c := s.chats[k]; c != nil {
		name = c.name
	}
	if j.Server == types.GroupServer {
		return first(name, "Grup "+suffix(j.User)), phone
	}
	label := first(s.saved[k], s.names[k], name, phone, "Kişi "+suffix(j.User))
	if label == s.me {
		label += " (kişi)"
	}
	return label, phone
}
func suffix(x string) string { return x[max(0, len(x)-5):] }
func (c *chat) reached(from string, z *time.Location) bool {
	return (c.boundary != "" && c.boundary <= from) || (c.oldest.ID != "" && c.oldest.Timestamp.In(z).Format(time.DateOnly) <= from)
}
func sortMessages(selected []message) {
	// Maps have no insertion order. Preserve reception order for messages in
	// the same second so reply times and who started a chat do not fluctuate.
	sort.Slice(selected, func(i, j int) bool {
		if selected[i].ts == selected[j].ts {
			return selected[i].sequence < selected[j].sequence
		}
		return selected[i].ts < selected[j].ts
	})
}
func (s *session) export(q command) obj {
	s.Lock()
	me, zone := s.me, s.zone
	ids := q.ChatIds
	if q.Action == "chats" {
		ids = make([]string, 0, len(s.chats))
		for k := range s.chats {
			ids = append(ids, k)
		}
	}
	s.Unlock()
	if q.Action == "chats" {
		sort.Strings(ids)
	}
	rows := []obj{}
	total := 0
	seen := map[string]bool{}
	for _, id := range ids {
		row, selected, n := s.selectChat(q, id, me, seen)
		if row == nil {
			continue
		}
		total += n
		rows = append(rows, row)
		if q.Action == "chats" {
			continue
		}
		if q.SummaryOnly {
			row["stats"] = summarizeSelected(selected, zone)
			topGifs, topStickers := s.reactionThumbs(selected)
			if len(topGifs) > 0 {
				row["topGifs"] = topGifs
			}
			if len(topStickers) > 0 {
				row["topStickers"] = topStickers
			}
			continue
		}
		sortMessages(selected)
		lines := make([]any, 0, n)
		for _, r := range selected {
			line := "[" + time.Unix(r.ts, 0).In(zone).Format("2006-01-02, 15:04:05") + "] " + r.sender + ": " + r.body
			if r.kind == "" && !r.forwarded {
				lines = append(lines, line)
				continue
			}
			item := obj{"line": line, "authored": !r.forwarded}
			if r.kind != "" {
				if r.body == "" {
					item["line"] = line + "<Medya dahil edilmedi>"
				}
				item["media"] = obj{"kind": r.kind, "id": r.id, "hasCaption": r.body != ""}
			}
			lines = append(lines, item)
		}
		row["lines"] = lines
	}
	return obj{"chats": rows, "meName": me, "totalMessages": total}
}

// Copy only the selected range and resolve sender names while the session is
// locked. Sorting and analysis can then run without blocking sync or status.
func (s *session) selectChat(q command, id, me string, seen map[string]bool) (obj, []message, int) {
	s.Lock()
	defer s.Unlock()
	key := s.key(id)
	c := s.chats[key]
	if c == nil || seen[key] || (len(c.messages) == 0 && c.boundary == "") {
		return nil, nil, 0
	}
	seen[key] = true
	label, phone := s.label(key)
	group := strings.HasSuffix(key, "@g.us")
	row := obj{"jid": key, "label": label, "sender": label, "phone": phone, "isGroup": group, "saved": s.saved[key] != "", "lastTs": c.last, "avatarVersion": 0}
	row["lid"] = s.lids[key]

	if q.Action == "chats" {
		var n int
		if !c.dirty && c.rangeFrom == q.From && c.rangeTo == q.To {
			n = c.rangeCount
		} else {
			for _, r := range c.messages {
				if r.day >= q.From && r.day <= q.To {
					n++
				}
			}
			c.rangeFrom = q.From
			c.rangeTo = q.To
			c.rangeCount = n
			c.dirty = false
		}

		row["totalSynced"] = len(c.messages)
		row["inRangeCount"] = n
		reached := c.reached(q.From, s.zone)
		row["reachedStart"] = reached
		row["needsOlder"] = !reached && c.oldest.ID != ""
		row["needsReconnect"] = !reached && c.oldest.ID == ""
		if c.oldest.ID != "" {
			row["earliestSynced"] = c.oldest.Timestamp.In(s.zone).Format(time.DateOnly)
		}
		return row, nil, n
	}
	capacity := len(c.messages)
	if !c.dirty && c.rangeFrom == q.From && c.rangeTo == q.To {
		capacity = c.rangeCount
	}
	selected := make([]message, 0, capacity)
	senders := map[string]string{}
	for _, r := range c.messages {
		if r.day < q.From || r.day > q.To {
			continue
		}
		switch {
		case r.mine:
			r.sender = me
		case !group:
			r.sender = label
		default:
			sender, ok := senders[r.sender]
			if !ok {
				sender, _ = s.label(r.sender)
				senders[r.sender] = sender
			}
			r.sender = sender
		}
		selected = append(selected, r)
	}
	if len(selected) == 0 {
		return nil, nil, 0
	}
	return row, selected, len(selected)
}

func (s *session) reactionThumbs(selected []message) ([]obj, []obj) {
	counts := map[string]int{}
	for _, r := range selected {
		if r.id != "" && (r.kind == "gif" || r.kind == "sticker") {
			counts[r.id]++
		}
	}
	if len(counts) == 0 {
		return nil, nil
	}
	type pair struct {
		id    string
		count int
	}
	collect := func(prefix string) []obj {
		var items []pair
		for id, n := range counts {
			if strings.HasPrefix(id, prefix) {
				items = append(items, pair{id, n})
			}
		}
		sort.Slice(items, func(i, j int) bool {
			if items[i].count == items[j].count {
				return items[i].id < items[j].id
			}
			return items[i].count > items[j].count
		})
		var out []obj
		for _, it := range items {
			if len(out) >= 4 {
				break
			}
			s.Lock()
			src, ok := s.sources[it.id]
			s.Unlock()
			if !ok || len(src.thumb) == 0 || len(src.thumb) > 64*1024 {
				continue
			}
			mime := detectReactionMime(src.thumb, src.thumbMime)
			if mime == "" {
				continue
			}
			out = append(out, obj{
				"id":    it.id,
				"count": it.count,
				"thumb": "data:" + mime + ";base64," + base64.StdEncoding.EncodeToString(src.thumb),
			})
		}
		return out
	}
	return collect("gif:"), collect("sticker:")
}
func (s *session) older(ctx context.Context, q command) {
	defer func() {
		s.Lock()
		if s.olderCancel != nil {
			s.olderCancel()
			s.olderCancel = nil
		}
		s.stopping = false
		s.Unlock()
	}()
	if len(q.ChatIds) == 0 {
		return
	}

	jobs := make(chan string, len(q.ChatIds))
	for _, k := range q.ChatIds {
		jobs <- k
	}
	close(jobs)

	workers := min(5, len(q.ChatIds))
	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for k := range jobs {
				if ctx.Err() != nil {
					return
				}
				s.fetchOlderOne(ctx, k, q.From)
				s.Lock()
				s.olderAt++
				s.Unlock()
			}
		}()
	}
	wg.Wait()
}
func (s *session) fetchOlderOne(ctx context.Context, rawKey, from string) {
	s.Lock()
	canonical := s.key(rawKey)
	wake := make(chan struct{}, 1)
	s.olderNotify[canonical] = wake
	s.Unlock()
	defer func() {
		s.Lock()
		if key := s.key(canonical); s.olderNotify[key] == wake {
			delete(s.olderNotify, key)
		}
		s.Unlock()
	}()

	for round := 0; round < 4 && ctx.Err() == nil; round++ {
		s.Lock()
		c := s.chats[s.key(canonical)]
		if c == nil || c.oldest.ID == "" || c.reached(from, s.zone) || s.from != from {
			s.Unlock()
			return
		}
		cursor := c.oldest
		s.Unlock()

		// Drain stale notifications before sending request
		select {
		case <-wake:
		default:
		}

		timeout, stop := context.WithTimeout(ctx, 12*time.Second)
		_, err := s.client.SendPeerMessage(timeout, s.client.BuildHistorySyncRequest(&cursor, 100))
		stop()
		if err != nil {
			return
		}

		deadline := time.NewTimer(6 * time.Second)
		moved := false
		for !moved {
			select {
			case <-ctx.Done():
				deadline.Stop()
				return
			case <-deadline.C:
				s.Lock()
				c = s.chats[s.key(canonical)]
				moved = c != nil && (c.oldest.Timestamp.Before(cursor.Timestamp) || c.reached(from, s.zone))
				s.Unlock()
				if !moved {
					return
				}
			case <-wake:
				s.Lock()
				c = s.chats[s.key(canonical)]
				moved = c != nil && (c.oldest.Timestamp.Before(cursor.Timestamp) || c.reached(from, s.zone))
				s.Unlock()
			}
		}
		deadline.Stop()
	}
}
