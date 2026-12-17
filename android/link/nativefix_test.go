package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"strings"
	"testing"
	"time"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/proto/waHistorySync"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

func TestOldestCursorAdvancesForFilteredMessages(t *testing.T) {
	s := testSession(t)
	s.from = "2026-01-01"
	s.fromUnix = parseDayStartUnix(s.from, s.zone)
	peer := types.NewJID("4321", types.DefaultUserServer)
	at := func(day int) time.Time { return time.Date(2026, 1, day, 12, 0, 0, 0, s.zone) }
	add := func(id string, ts time.Time, msg *events.Message) {
		msg.Info = types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: peer}, ID: id, Timestamp: ts}
		s.add(msg)
	}
	viewOnce := func() *events.Message {
		return &events.Message{IsViewOnce: true, Message: &waE2E.Message{ImageMessage: &waE2E.ImageMessage{ViewOnce: new(true)}}}
	}
	unsupported := func() *events.Message {
		return &events.Message{Message: &waE2E.Message{ProtocolMessage: &waE2E.ProtocolMessage{}}}
	}
	add("newest", at(10), &events.Message{Message: &waE2E.Message{Conversation: new("merhaba")}})
	c := s.get(peer.String())
	if c.oldest.ID != "newest" || s.total != 1 {
		t.Fatalf("unexpected initial cursor: %q total=%d", c.oldest.ID, s.total)
	}

	// An older batch containing only view-once and unsupported items must
	// still advance the history cursor.
	add("view-once-1", at(5), viewOnce())
	if c.oldest.ID != "view-once-1" || !c.oldest.Timestamp.Equal(at(5)) || s.total != 1 {
		t.Fatalf("view-once did not advance cursor: %+v total=%d", c.oldest, s.total)
	}
	add("unsupported-1", at(4), unsupported())
	if c.oldest.ID != "unsupported-1" || s.total != 1 {
		t.Fatalf("unsupported message did not advance cursor: %+v total=%d", c.oldest, s.total)
	}

	// Another older real message paginates to the start date.
	add("older", at(3), &events.Message{Message: &waE2E.Message{Conversation: new("eski")}})
	if c.oldest.ID != "older" || s.total != 2 || !c.reached("2026-01-03", s.zone) {
		t.Fatalf("older message failed to reach cursor target: %+v total=%d", c.oldest, s.total)
	}
	list := s.export(command{Action: "chats", From: "2026-01-03", To: "2026-01-31"})["chats"].([]obj)
	if len(list) != 1 || list[0]["reachedStart"] != true || list[0]["needsOlder"] != false || list[0]["inRangeCount"] != 2 {
		t.Fatalf("unexpected chat row for cursor range: %v", list)
	}

	// Older batches can still move the cursor to the requested start date.
	list = s.export(command{Action: "chats", From: "2026-01-01", To: "2026-01-31"})["chats"].([]obj)
	if list[0]["reachedStart"] != false || list[0]["needsOlder"] != true || list[0]["needsReconnect"] != false {
		t.Fatalf("expected cursor to still need older messages: %v", list)
	}
	add("view-once-2", at(2), viewOnce())
	add("unsupported-2", at(1), unsupported())
	if !c.reached("2026-01-01", s.zone) || s.total != 2 {
		t.Fatalf("filtered older batches did not reach start date: %+v total=%d", c.oldest, s.total)
	}
	list = s.export(command{Action: "chats", From: "2026-01-01", To: "2026-01-31"})["chats"].([]obj)
	if list[0]["reachedStart"] != true || list[0]["needsOlder"] != false {
		t.Fatalf("expected reached start after filtered batches: %v", list)
	}
}

func TestSearchCaptionlessMediaPlaceholdersAndChatListLastTs(t *testing.T) {
	s := testSession(t)
	s.from = "2024-01-01"
	s.fromUnix = parseDayStartUnix(s.from, s.zone)
	s.me = "Deniz"
	loc := s.zone
	peer := types.NewJID("905551112233", types.DefaultUserServer)
	s.saved[peer.String()] = "Ece"
	add := func(id string, at time.Time, mine bool, msg *waE2E.Message) {
		sender := peer
		if mine {
			sender = types.NewJID("905550000000", types.DefaultUserServer)
		}
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: sender, IsFromMe: mine}, ID: id, Timestamp: at},
			Message: msg,
		})
	}
	older := time.Date(2025, 6, 1, 10, 0, 0, 0, loc)
	newer := time.Date(2026, 3, 1, 10, 0, 0, 0, loc)
	add("m1", older, false, &waE2E.Message{ImageMessage: &waE2E.ImageMessage{}})
	add("m2", older.Add(time.Minute), true, &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true)}})
	add("m3", older.Add(2*time.Minute), false, &waE2E.Message{StickerMessage: &waE2E.StickerMessage{}})
	add("m4", older.Add(3*time.Minute), true, &waE2E.Message{AudioMessage: &waE2E.AudioMessage{}})
	add("m5", older.Add(4*time.Minute), false, &waE2E.Message{VideoMessage: &waE2E.VideoMessage{}})
	add("m6", older.Add(5*time.Minute), true, &waE2E.Message{DocumentMessage: &waE2E.DocumentMessage{}})
	add("m7", newer, false, &waE2E.Message{Conversation: new("yeni mesaj")})

	for query, wantText := range map[string]string{
		"fotoğraf": "<Fotoğraf>",
		"gif":      "<GIF>",
		"çıkartma": "<Çıkartma>",
		"sesli":    "<Sesli mesaj>",
		"video":    "<Video>",
		"medya":    "<Medya>",
	} {
		res := s.search(command{Query: query, From: "2025-01-01", To: "2025-12-31"})
		hits := res["hits"].([]obj)
		if len(hits) == 0 || hits[0]["text"] != wantText {
			t.Fatalf("search %q expected placeholder %q, got %v", query, wantText, hits)
		}
	}

	// latest in-range timestamp must be used for a past date range, falling
	// back to the global chat last timestamp only when the range is empty.
	listFor := func(from, to string) obj {
		rows := s.export(command{Action: "chats", From: from, To: to})["chats"].([]obj)
		if len(rows) != 1 {
			t.Fatalf("expected 1 chat for %s..%s, got %v", from, to, rows)
		}
		return rows[0]
	}
	past := listFor("2025-01-01", "2025-12-31")
	if past["lastTs"] != older.Add(5*time.Minute).Unix() || past["inRangeCount"] != 6 {
		t.Fatalf("past range lastTs=%v want %d", past["lastTs"], older.Add(5*time.Minute).Unix())
	}
	emptyPast := listFor("2024-01-01", "2024-12-31")
	if emptyPast["lastTs"] != newer.Unix() || emptyPast["inRangeCount"] != 0 {
		t.Fatalf("empty past range should fall back to global lastTs=%v want %d", emptyPast["lastTs"], newer.Unix())
	}
	current := listFor("2026-01-01", "2026-12-31")
	if current["lastTs"] != newer.Unix() || current["inRangeCount"] != 1 {
		t.Fatalf("current range lastTs=%v want %d", current["lastTs"], newer.Unix())
	}
	// Repeated cached listing still reflects messages added later.
	add("m8", newer.Add(time.Hour), true, &waE2E.Message{Conversation: new("daha yeni")})
	current = listFor("2026-01-01", "2026-12-31")
	if current["lastTs"] != newer.Add(time.Hour).Unix() || current["inRangeCount"] != 2 {
		t.Fatalf("cached range did not refresh: %v", current)
	}
}

func TestChatAndSenderLabelsWhenContactMatchesSelf(t *testing.T) {
	s := testSession(t)
	s.me = "Deniz"
	loc := s.zone
	peer := types.NewJID("905551112233", types.DefaultUserServer)
	s.saved[peer.String()] = "Deniz"
	add := func(id string, at time.Time, mine bool, text string) {
		sender := peer
		if mine {
			sender = types.NewJID("905550000000", types.DefaultUserServer)
		}
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: sender, IsFromMe: mine}, ID: id, Timestamp: at},
			Message: &waE2E.Message{Conversation: new(text)},
		})
	}
	t0 := time.Date(2026, 4, 1, 10, 0, 0, 0, loc)
	add("a", t0, false, "selam merhaba")
	add("b", t0.Add(time.Minute), true, "merhaba")

	list := s.export(command{Action: "chats", From: "2026-01-01", To: "2026-12-31"})["chats"].([]obj)
	row := list[0]
	if row["label"] != "Deniz" || row["sender"] != "Deniz (kişi)" {
		t.Fatalf("chat label/sender mismatch: label=%v sender=%v", row["label"], row["sender"])
	}
	summary := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{peer.String()}, SummaryOnly: true})
	srow := summary["chats"].([]obj)[0]
	if srow["label"] != "Deniz" || srow["sender"] != "Deniz (kişi)" {
		t.Fatalf("summary label/sender mismatch: label=%v sender=%v", srow["label"], srow["sender"])
	}
	lines := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{peer.String()}, SummaryOnly: false})["chats"].([]obj)[0]["lines"].([]any)
	firstLine := lines[0].(obj)["line"].(string)
	secondLine := lines[1].(obj)["line"].(string)
	if !strings.Contains(firstLine, "] Deniz (kişi): selam merhaba") || !strings.Contains(secondLine, "] Deniz: merhaba") {
		t.Fatalf("unexpected export line labels: %q / %q", firstLine, secondLine)
	}
	search := s.search(command{Query: "merhaba"})
	hits := search["hits"].([]obj)
	if len(hits) != 2 {
		t.Fatalf("unexpected search hits: %v", hits)
	}
	for _, hit := range hits {
		if hit["chat"] != "Deniz" {
			t.Fatalf("search chat label must not carry suffix: %v", hit)
		}
		if hit["text"] == "selam merhaba" && hit["sender"] != "Deniz (kişi)" {
			t.Fatalf("incoming search sender label mismatch: %v", hit)
		}
		if hit["text"] == "merhaba" && hit["sender"] != "Deniz" {
			t.Fatalf("outgoing search sender label mismatch: %v", hit)
		}
	}
	senders := search["senders"].([]string)
	if !strings.Contains(strings.Join(senders, "|"), "Deniz (kişi)") || !strings.Contains(strings.Join(senders, "|"), "Deniz") {
		t.Fatalf("unexpected search senders: %v", senders)
	}
}

func TestAvatarVersionBumpsOnMetadataChanges(t *testing.T) {
	s := testSession(t)
	s.me = "Deniz"
	loc := s.zone
	peer := types.NewJID("905551112233", types.DefaultUserServer)
	at := time.Date(2026, 5, 1, 10, 0, 0, 0, loc)
	add := func(id, push string, mine bool) {
		sender := peer
		if mine {
			sender = types.NewJID("905550000000", types.DefaultUserServer)
		}
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: sender, IsFromMe: mine}, ID: id, Timestamp: at, PushName: push},
			Message: &waE2E.Message{Conversation: new("merhaba")},
		})
	}
	version := func() int {
		rows := s.export(command{Action: "chats", From: "2026-01-01", To: "2026-12-31"})["chats"].([]obj)
		if len(rows) != 1 {
			t.Fatalf("expected one chat: %v", rows)
		}
		return rows[0]["avatarVersion"].(int)
	}
	add("m1", "Ali", false)
	v0 := version()
	add("m2", "Veli", false)
	v1 := version()
	if v1 <= v0 {
		t.Fatalf("push name change did not bump avatarVersion: %d -> %d", v0, v1)
	}
	// Contact saved-name metadata change.
	s.Lock()
	s.setSaved(peer.String(), "Ece")
	s.Unlock()
	v2 := version()
	if v2 <= v1 {
		t.Fatalf("contact metadata change did not bump avatarVersion: %d -> %d", v1, v2)
	}
	// LID mapping metadata change invalidates the PN chat avatar.
	lid := "777@lid"
	s.alias(lid, peer.String())
	v3 := version()
	if v3 <= v2 {
		t.Fatalf("LID mapping did not bump avatarVersion: %d -> %d", v2, v3)
	}
	// Conversation title update from history.
	s.history(&waHistorySync.HistorySync{Conversations: []*waHistorySync.Conversation{{ID: new(peer.String()), Name: new("Yeni Ad")}}})
	v4 := version()
	if v4 <= v3 {
		t.Fatalf("history name change did not bump avatarVersion: %d -> %d", v3, v4)
	}
	// Even a direct metadata lookup change that alters the resolved label is
	// detected so the JS avatar cache cannot stay stale.
	s.Lock()
	s.saved[peer.String()] = "Doğrudan"
	s.Unlock()
	v5 := version()
	if v5 <= v4 {
		t.Fatalf("resolved label change did not bump avatarVersion: %d -> %d", v4, v5)
	}
}

func TestTooManySendersReturnsExportFailure(t *testing.T) {
	s := testSession(t)
	group := types.NewJID("1200", types.GroupServer)
	base := time.Date(2026, 6, 1, 10, 0, 0, 0, s.zone)
	for i := 0; i <= maxSendersYr; i++ {
		sender := types.NewJID(fmt.Sprintf("%d", 9000000+i), types.DefaultUserServer)
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: group, Sender: sender}, ID: fmt.Sprintf("s%d", i), Timestamp: base.Add(time.Duration(i) * time.Second)},
			Message: &waE2E.Message{Conversation: new("selam")},
		})
	}
	out := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{group.String()}, SummaryOnly: true})
	if out["failure"] != "Dosyada çok fazla farklı gönderen var." {
		t.Fatalf("expected sender limit failure, got %v", out)
	}
	if _, hasChats := out["chats"]; hasChats {
		t.Fatalf("failure must not include partially counted chats: %v", out)
	}
	// The native summarizer itself also reports the error without panicking.
	s.Lock()
	c := s.get(group.String())
	selected := make([]message, 0, len(c.messages))
	for _, r := range c.messages {
		selected = append(selected, r)
	}
	s.Unlock()
	if stats, err := summarizeSelectedChecked(selected, s.zone); err == nil || stats != nil || err.Error() != "Dosyada çok fazla farklı gönderen var." {
		t.Fatalf("summarizeSelected error mismatch: stats=%v err=%v", stats, err)
	}
	if stats := summarizeSelected(selected, s.zone); stats["failure"] != "Dosyada çok fazla farklı gönderen var." {
		t.Fatalf("summarizeSelected wrapper failure mismatch: %v", stats)
	}
}

func TestBoundedDownloadFileAndDeclaredSizeRejection(t *testing.T) {
	const limit = 1024
	file := newBoundedDownloadFile(limit)
	if n, err := file.Write(bytes.Repeat([]byte{'a'}, limit)); err != nil || n != limit {
		t.Fatalf("writing exactly at limit failed: n=%d err=%v", n, err)
	}
	if _, err := file.Write([]byte{'b'}); !errors.Is(err, errMediaTooLarge) {
		t.Fatalf("oversized stream write must fail with errMediaTooLarge, got %v", err)
	}
	info, _ := file.Stat()
	if info.Size() != limit || len(file.data) != limit {
		t.Fatalf("bounded file exceeded cap: stat=%d len=%d", info.Size(), len(file.data))
	}

	// Streaming io.Copy from a missing-length/oversized source must be bounded.
	streamFile := newBoundedDownloadFile(maxReactionBytes + mediaDownloadOverhead)
	oversized := io.LimitReader(bytes.NewReader(make([]byte, maxReactionBytes+mediaDownloadOverhead+4096)), int64(maxReactionBytes+mediaDownloadOverhead+4096))
	if _, err := io.Copy(streamFile, oversized); !errors.Is(err, errMediaTooLarge) {
		t.Fatalf("oversized streaming download must stop at cap, got %v", err)
	}
	info, _ = streamFile.Stat()
	if info.Size() > maxReactionBytes+mediaDownloadOverhead || len(streamFile.data) > maxReactionBytes+mediaDownloadOverhead {
		t.Fatalf("streaming download exceeded hard cap: %d", info.Size())
	}

	s := testSession(t)
	cp := mediaCopy{file: &waE2E.VideoMessage{}, size: maxReactionBytes + 1}
	if _, err := s.downloadCopy(t.Context(), cp, ""); !errors.Is(err, errMediaTooLarge) {
		t.Fatalf("declared oversized download must fail early, got %v", err)
	}
	if _, err := s.retryDownloadCopy(t.Context(), cp); !errors.Is(err, errMediaTooLarge) {
		t.Fatalf("declared oversized retry must fail early, got %v", err)
	}
	// Missing/zero declared length is not trusted, and attempted download still
	// requires a client (so it cannot bypass the bounded path).
	cp.size = 0
	if _, err := s.downloadCopy(t.Context(), cp, "/v/media"); err == nil {
		t.Fatal("download without client must not succeed")
	}
}

func TestMediaThumbnailAndMapBounds(t *testing.T) {
	s := testSession(t)
	peer := types.NewJID("2300", types.DefaultUserServer)
	loc := s.zone
	base := time.Date(2026, 1, 5, 9, 0, 0, 0, loc)
	smallThumb := []byte{0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10}
	if maxReactionThumb != 64*1024 {
		t.Fatalf("unexpected thumb cap %d", maxReactionThumb)
	}
	hash := sha256.Sum256([]byte("small"))
	hashCopy := hash
	s.add(&events.Message{
		Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: peer}, ID: "thumb1", Timestamp: base},
		Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), FileSHA256: hashCopy[:], JPEGThumbnail: smallThumb}},
	})
	id := "gif:" + hex.EncodeToString(hash[:])
	if !bytes.Equal(s.sources[id].thumb, smallThumb) {
		t.Fatal("small thumbnail was not stored")
	}
	largeThumb := append([]byte{0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10}, bytes.Repeat([]byte{0xaa}, maxReactionThumb)...)
	hash2 := sha256.Sum256([]byte("large"))
	s.add(&events.Message{
		Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: peer}, ID: "thumb2", Timestamp: base.Add(time.Second)},
		Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), FileSHA256: hash2[:], JPEGThumbnail: largeThumb}},
	})
	if len(s.sources["gif:"+hex.EncodeToString(hash2[:])].thumb) != 0 {
		t.Fatal("oversized thumbnail must not be retained")
	}
	// Updating an existing source with an oversized newer thumb keeps the old small one.
	s.add(&events.Message{
		Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: peer}, ID: "thumb3", Timestamp: base.Add(2 * time.Second)},
		Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), FileSHA256: hashCopy[:], JPEGThumbnail: largeThumb}},
	})
	if !bytes.Equal(s.sources[id].thumb, smallThumb) {
		t.Fatal("oversized new thumbnail replaced valid small one")
	}

	// Sources map is bounded to the newest 512 entries.
	s2 := testSession(t)
	for i := 0; i < maxMediaSources+8; i++ {
		sum := sha256.Sum256([]byte(fmt.Sprintf("source-%d", i)))
		s2.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: peer}, ID: fmt.Sprintf("src-%d", i), Timestamp: base.Add(time.Duration(i) * time.Second)},
			Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), FileSHA256: sum[:]}},
		})
	}
	if len(s2.sources) != maxMediaSources {
		t.Fatalf("sources map grew to %d", len(s2.sources))
	}
	firstSum := sha256.Sum256([]byte("source-0"))
	if _, ok := s2.sources["gif:"+hex.EncodeToString(firstSum[:])]; ok {
		t.Fatal("oldest media source should be evicted")
	}
	lastSum := sha256.Sum256([]byte(fmt.Sprintf("source-%d", maxMediaSources+7)))
	if _, ok := s2.sources["gif:"+hex.EncodeToString(lastSum[:])]; !ok {
		t.Fatal("newest media source should remain")
	}

	// Recent sticker metadata is also bounded to 512 entries.
	s3 := testSession(t)
	stickers := make([]*waHistorySync.StickerMetadata, 0, maxRecentStickers+8)
	for i := 0; i < maxRecentStickers+8; i++ {
		sum := sha256.Sum256([]byte(fmt.Sprintf("recent-%d", i)))
		path := fmt.Sprintf("/v/recent-%d", i)
		stickers = append(stickers, &waHistorySync.StickerMetadata{FileSHA256: sum[:], DirectPath: &path, MediaKey: []byte{1}, FileLength: new(uint64(10))})
	}
	s3.history(&waHistorySync.HistorySync{RecentStickers: stickers})
	if len(s3.recentStickers) != maxRecentStickers {
		t.Fatalf("recentStickers map grew to %d", len(s3.recentStickers))
	}
	recentOld := sha256.Sum256([]byte("recent-0"))
	if _, ok := s3.recentStickers["sticker:"+hex.EncodeToString(recentOld[:])]; ok {
		t.Fatal("oldest recent sticker should be evicted")
	}
	recentNew := sha256.Sum256([]byte(fmt.Sprintf("recent-%d", maxRecentStickers+7)))
	if _, ok := s3.recentStickers["sticker:"+hex.EncodeToString(recentNew[:])]; !ok {
		t.Fatal("newest recent sticker should remain")
	}
}
