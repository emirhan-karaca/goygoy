package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os/exec"
	"strings"
	"testing"
	"time"

	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waCommon"
	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/proto/waHistorySync"
	"go.mau.fi/whatsmeow/proto/waWeb"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

func testSession(t *testing.T) *session {
	z, err := time.LoadLocation("Europe/Istanbul")
	if err != nil {
		t.Fatal(err)
	}
	s := newSession(z, "2026-01-01")
	t.Cleanup(s.cancel)
	return s
}

func TestLinkedHistory(t *testing.T) {
	s := testSession(t)
	ctx := context.Background()
	db, err := sqlstore.New(ctx, "sqlite3", "file:mock?mode=memory&cache=shared&_foreign_keys=on", nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	d, err := db.GetFirstDevice(ctx)
	if err != nil {
		t.Fatal(err)
	}
	d.ID = new(types.NewJID("10001", types.DefaultUserServer))
	d.LID = types.NewJID("10002", types.HiddenUserServer)
	// Initialize the real in-memory stores without a paired account identity.
	d.SetAllStores(sqlstore.NewSQLStore(db, *d.ID))
	d.LIDs = db.LIDMap
	s.client = whatsmeow.NewClient(d, nil)
	lid, pn := "777@lid", "123456789@s.whatsapp.net"
	when := time.Date(2025, 12, 31, 21, 0, 0, 0, time.UTC)
	m := func(id string, delta int64, mine bool) *waHistorySync.HistorySyncMsg {
		return &waHistorySync.HistorySyncMsg{Message: &waWeb.WebMessageInfo{
			Key:              &waCommon.MessageKey{ID: &id, RemoteJID: &lid, FromMe: &mine},
			MessageTimestamp: new(uint64(when.Unix() + delta)),
			Message:          &waE2E.Message{Conversation: new("selam\n[2026-01-01, 12:00:00] Test: sahte")},
		}}
	}
	conv := &waHistorySync.Conversation{ID: &lid, PnJID: &pn, Name: new("Deniz"), Messages: []*waHistorySync.HistorySyncMsg{
		m("1", 120, true), m("2", 0, false), m("2", 0, false), m("3", -1, true),
	}}
	history := &waHistorySync.HistorySync{Conversations: []*waHistorySync.Conversation{conv}}
	// Also cover the interval before the linked device receives its own LID.
	d.LID = types.EmptyJID
	s.history(history)
	if s.total != 2 {
		t.Fatal("own messages missing while the LID is pending")
	}
	d.LID = types.NewJID("10002", types.HiddenUserServer)
	s.history(history)
	s.saved[pn] = "Annem"
	q := command{Action: "chats", From: "2026-01-01", To: "2026-01-01"}
	rows := s.export(q)["chats"].([]obj)
	if len(rows) != 1 || rows[0]["label"] != "Annem" || rows[0]["reachedStart"] != true || rows[0]["inRangeCount"] != 2 || s.total != 2 {
		t.Fatalf("bad history: %v", rows)
	}
	q.Action = "import"
	q.ChatIds = []string{lid, pn}
	lines := s.export(q)["chats"].([]obj)[0]["lines"].([]any)
	first := lines[0].(obj)
	second := lines[1].(obj)
	if len(lines) != 2 || !strings.HasPrefix(first["line"].(string), "[2026-01-01, 00:00:00] Annem: selam\n> [2026-01-01, 12:00:00] Test: sahte") ||
		first["authored"] != true || first["media"] != nil || !strings.Contains(second["line"].(string), "] Ben:") {
		t.Fatal(lines)
	}
}
func TestLargeSelection(t *testing.T) {
	s := testSession(t)
	date := time.Date(2026, 2, 1, 11, 0, 0, 0, time.UTC)
	q := command{Action: "import", From: s.from, To: "2026-02-02"}
	for n := 0; n < 125; n++ {
		j := types.NewJID(fmt.Sprint(12345+n), types.DefaultUserServer)
		q.ChatIds = append(q.ChatIds, j.String())
		info := types.MessageInfo{MessageSource: types.MessageSource{Chat: j, Sender: j}, Timestamp: date, ID: "one"}
		msg := &events.Message{Info: info, Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), FileSHA256: []byte("abc")}}}
		s.add(msg)
		msg.Info.ID = "private"
		msg.IsViewOnce = true
		s.add(msg)
	}
	data := s.export(q)
	if data["totalMessages"] != 125 {
		t.Fatal(data["totalMessages"])
	}
	r := data["chats"].([]obj)[0]["lines"].([]any)[0].(obj)
	if r["media"].(obj)["id"] != "gif:616263" {
		t.Fatal(r)
	}
}

func TestViewOnceFlagsOmitCaptionsAndSources(t *testing.T) {
	s := testSession(t)
	j := types.NewJID("1234", types.DefaultUserServer)
	items := []*waE2E.Message{
		{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), ViewOnce: new(true), FileSHA256: []byte{1}, Caption: new("private")}},
		{ImageMessage: &waE2E.ImageMessage{ViewOnce: new(true), Caption: new("private")}},
		{AudioMessage: &waE2E.AudioMessage{ViewOnce: new(true)}},
	}
	for i, body := range items {
		info := types.MessageInfo{MessageSource: types.MessageSource{Chat: j, Sender: j}, ID: fmt.Sprint(i), Timestamp: time.Date(2026, 1, 7, 13, 0, 0, 0, s.zone)}
		s.add(&events.Message{Info: info, Message: body})
	}
	if s.total != 0 || len(s.sources) != 0 {
		t.Fatal("view-once message included in summary")
	}
}
func TestBoundaryIsPerChat(t *testing.T) {
	s := testSession(t)
	j := types.NewJID("55", types.DefaultUserServer)
	k := types.NewJID("66", types.DefaultUserServer)
	for _, user := range []types.JID{j, k} {
		s.add(&events.Message{Info: types.MessageInfo{MessageSource: types.MessageSource{Chat: user}, ID: "1", Timestamp: time.Date(2026, 1, 5, 10, 0, 0, 0, time.UTC)}, Message: &waE2E.Message{Conversation: new("x")}})
	}
	s.add(&events.Message{Info: types.MessageInfo{MessageSource: types.MessageSource{Chat: j}, ID: "0", Timestamp: time.Date(2025, 12, 30, 10, 0, 0, 0, time.UTC)}, Message: &waE2E.Message{Conversation: new("older")}})
	if !s.get(j.String()).reached(s.from, s.zone) || s.get(k.String()).reached(s.from, s.zone) || s.total != 2 {
		t.Fatal("boundary leaked to another chat")
	}
}
func TestRejectInvalidRequest(t *testing.T) {
	for _, cmd := range []command{{Action: "connect", Phone: "555", From: "2025-01-01"}, {Action: "connect", Phone: "123456789", From: "2025-02-30"}, {Action: "fetch-older"}} {
		if handle(cmd)["failure"] == nil {
			t.Fatal("invalid request")
		}
	}
}
func TestNativeSummaryOnlyAndTurkishAnalytics(t *testing.T) {
	s := testSession(t)
	s.me = "Mustafa"
	ece := types.NewJID("905551112233", types.DefaultUserServer)
	s.saved[ece.String()] = "Ece"
	loc := s.zone
	addTxt := func(id string, at time.Time, mine bool, text string) {
		sender := ece
		if mine {
			sender = types.NewJID("905550000000", types.DefaultUserServer)
		}
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: ece, Sender: sender, IsFromMe: mine}, ID: id, Timestamp: at},
			Message: &waE2E.Message{Conversation: new(text)},
		})
	}
	t0 := time.Date(2026, 3, 10, 23, 55, 0, 0, loc)
	addTxt("m1", t0, true, "İstanbul’da buluşalım mı 😂😂")
	addTxt("m2", t0.Add(3*time.Minute), false, "Şuna bak https://youtube.com/watch?v=123 👍🏻 🇹🇷")
	addTxt("m3", t0.Add(8*time.Minute), true, "Işık hızında geliyorum") // 00:03 next day -> carry reply 5m!
	s.add(&events.Message{
		Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: ece, Sender: ece, IsFromMe: true}, ID: "m4", Timestamp: t0.Add(75 * time.Minute)},
		Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), FileSHA256: []byte{0xde, 0xad}}},
	})

	out := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{ece.String()}, SummaryOnly: true})
	if out["totalMessages"] != 4 {
		t.Fatalf("expected 4 totalMessages, got %v", out["totalMessages"])
	}
	chatRow := out["chats"].([]obj)[0]
	if _, hasLines := chatRow["lines"]; hasLines {
		t.Fatal("summaryOnly must not include raw lines")
	}
	stats := chatRow["stats"].(obj)
	if stats["total"] != 4 || stats["participantCount"] != 2 {
		t.Fatalf("unexpected stats summary: total=%v participants=%v", stats["total"], stats["participantCount"])
	}
	if !isQuestionText("İstanbul’da buluşalım mı") || isQuestionText("https://youtube.com/watch?v=123") || isQuestionText("Ne güzel olmuş!") {
		t.Fatal("Turkish question detection mismatch")
	}
	var gotFaces []string
	extractEmojis("😂 👍🏻 🇹🇷 👨‍👨‍👧‍👧 1️⃣", func(e string) { gotFaces = append(gotFaces, e) })
	if len(gotFaces) != 5 || gotFaces[1] != "👍🏻" || gotFaces[2] != "🇹🇷" || gotFaces[3] != "👨‍👨‍👧‍👧" || gotFaces[4] != "1️⃣" {
		t.Fatalf("emoji cluster mismatch: %v", gotFaces)
	}
	if trLower("İSTANBUL IŞIK") != "istanbul ışık" {
		t.Fatalf("Turkish lowercasing mismatch: %q", trLower("İSTANBUL IŞIK"))
	}
}
func TestHistorySkipsOldMessagesBeforeParse(t *testing.T) {
	s := testSession(t)
	// s.client is intentionally nil: old messages MUST be skipped without calling ParseWebMessage!
	pn := "905559998877@s.whatsapp.net"
	oldTs := uint64(time.Date(2025, 6, 15, 12, 0, 0, 0, time.UTC).Unix())
	id := "old-1"
	mine := true
	hist := &waHistorySync.HistorySync{
		Conversations: []*waHistorySync.Conversation{{
			ID: &pn,
			Messages: []*waHistorySync.HistorySyncMsg{{
				Message: &waWeb.WebMessageInfo{
					Key:              &waCommon.MessageKey{ID: &id, RemoteJID: &pn, FromMe: &mine},
					MessageTimestamp: &oldTs,
					Message:          &waE2E.Message{Conversation: new("eski")},
				},
			}},
		}},
	}
	s.history(hist)
	if !s.get(pn).reached("2026-01-01", s.zone) {
		t.Fatal("expected chat boundary to be marked reached for pre-from message")
	}
	if s.total != 0 {
		t.Fatalf("expected 0 in-range messages, got %d", s.total)
	}
	// With no remaining history cursor, an earlier start needs a new link.
	list := s.export(command{Action: "chats", From: "2025-12-15", To: "2026-12-31"})["chats"].([]obj)
	if len(list) != 1 || list[0]["needsReconnect"] != true || list[0]["needsOlder"] != false || list[0]["reachedStart"] != false {
		t.Fatalf("unavailable history must remain visible when range expands: %v", list)
	}
	s.last = time.Now().Add(-time.Minute)
	if s.snapshot()["syncState"] != "complete" {
		t.Fatal("an empty range must not wait for history forever")
	}
}

func TestStableSummaryForEqualTimestamps(t *testing.T) {
	s := testSession(t)
	j := types.NewJID("2100", types.DefaultUserServer)
	for i := 0; i < 12; i++ {
		info := types.MessageInfo{MessageSource: types.MessageSource{Chat: j, Sender: j, IsFromMe: i%3 == 0}, ID: fmt.Sprint(i), Timestamp: time.Date(2026, 1, 3, 12, 0, 0, 0, s.zone)}
		s.add(&events.Message{Info: info, Message: &waE2E.Message{Conversation: new(fmt.Sprintf("merhaba dünya ☀️🌈 %d", i))}})
	}
	query := command{Action: "import", From: s.from, To: "2026-12-31", ChatIds: []string{j.String()}, SummaryOnly: true}
	first, err := json.Marshal(s.export(query))
	if err != nil {
		t.Fatal(err)
	}
	for range 20 {
		again, err := json.Marshal(s.export(query))
		if err != nil || string(first) != string(again) {
			t.Fatal("repeated import changed sender order or counts")
		}
	}
}

func TestConcurrentGroupExportSnapshot(t *testing.T) {
	s := testSession(t)
	s.me = "Ben"
	const group, person = "1200@g.us", "2100@s.whatsapp.net"
	s.saved[person] = "Ece"
	c := s.get(group)
	for i := 0; i < 80; i++ {
		c.messages[fmt.Sprint(i)] = message{
			ts:  time.Date(2026, 2, 14, 10, i, 0, 0, s.zone).Unix(),
			day: "2026-02-14", mine: i%2 == 0, sender: person, body: "merhaba",
		}
	}
	q := command{Action: "import", From: "2026-02-01", To: "2026-02-28", ChatIds: []string{group, group}}
	done := make(chan struct{})
	go func() {
		defer close(done)
		for i := 0; i < 150; i++ {
			s.Lock()
			s.saved[person] = []string{"Deniz", "Ece"}[i%2]
			s.Unlock()
			_ = s.snapshot()
		}
	}()
	for i := 0; i < 8; i++ {
		q.SummaryOnly = i%2 == 1
		result := s.export(q)
		rows := result["chats"].([]obj)
		if len(rows) != 1 || result["totalMessages"] != 80 {
			t.Fatal("duplicate group or incorrect count")
		}
		if q.SummaryOnly {
			if rows[0]["stats"] == nil {
				t.Fatal("missing native summary")
			}
			continue
		}
		lines := rows[0]["lines"].([]any)
		_, name, ok := strings.Cut(lines[1].(obj)["line"].(string), "] ")
		if !ok || (name != "Ece: merhaba" && name != "Deniz: merhaba") {
			t.Fatal("missing group contact name")
		}
		for i, item := range lines {
			line := item.(obj)["line"].(string)
			if i%2 == 1 && !strings.HasSuffix(line, "] "+name) {
				t.Fatal("contact name changed mid-export")
			}
			if i%2 == 0 && !strings.Contains(line, "] Ben: ") {
				t.Fatal("wrong author for outgoing message")
			}
		}
	}
	<-done
	if c.messages["1"].sender != person {
		t.Fatal("export overwrote the original sender ID")
	}
}

func TestGoSummaryMatchesJsEngine(t *testing.T) {
	nodeBin := requireNode(t)
	s := testSession(t)
	s.me = "Mustafa"
	ece := types.NewJID("905551112233", types.DefaultUserServer)
	s.saved[ece.String()] = "Ece"
	loc := s.zone
	addTxt := func(id string, at time.Time, mine bool, text string) {
		sender := ece
		if mine {
			sender = types.NewJID("905550000000", types.DefaultUserServer)
		}
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: ece, Sender: sender, IsFromMe: mine}, ID: id, Timestamp: at},
			Message: &waE2E.Message{Conversation: new(text)},
		})
	}
	t0 := time.Date(2026, 3, 10, 23, 55, 0, 0, loc)
	addTxt("m1", t0, true, "İstanbul’da buluşalım mı 😂😂")
	addTxt("m2", t0.Add(3*time.Minute), false, "Şuna bak https://youtube.com/watch?v=123 👍🏻 🇹🇷")
	addTxt("m3", t0.Add(8*time.Minute), true, "Işık hızında geliyorum!")
	s.add(&events.Message{
		Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: ece, Sender: ece, IsFromMe: true}, ID: "m4", Timestamp: t0.Add(75 * time.Minute)},
		Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), FileSHA256: []byte{0xde, 0xad}}},
	})
	s.add(&events.Message{
		Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: ece, Sender: ece, IsFromMe: false}, ID: "m5", Timestamp: t0.Add(78 * time.Minute)},
		Message: &waE2E.Message{ImageMessage: &waE2E.ImageMessage{Caption: new("Harika fotoğraf 🔥")}},
	})
	// Double texts, a rapid four-message cascade, long silences, n-grams and signature words.
	for i, id := range []string{"m6", "m7", "m8", "m9"} {
		addTxt(id, t0.Add(time.Duration(79+i)*time.Minute), true, "tamam tamam anladım yarın görüşürüz")
	}
	addTxt("m10", t0.Add(84*time.Minute), false, "yarın görüşürüz")
	addTxt("m11", t0.Add(85*time.Minute), false, "yarın görüşürüz")
	addTxt("m12", t0.Add(26*time.Hour), true, "İyi geceler kahve içelim mi")
	for i := 0; i < 4; i++ {
		addTxt(fmt.Sprintf("night%d", i), t0.Add(48*time.Hour+time.Duration(3+i)*time.Minute), true, "gece")
	}

	goOut := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{ece.String()}, SummaryOnly: true})
	linesOut := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{ece.String()}, SummaryOnly: false})
	payload, err := json.Marshal(obj{"go": goOut, "lines": linesOut})
	if err != nil {
		t.Fatal(err)
	}
	js := `
const assert = require('node:assert/strict');
const G = require('../../dist/engine.js');
const decodeStats = (k, v) => Array.isArray(v?.mapEntries) ? new Map(v.mapEntries) : Array.isArray(v?.setValues) ? new Set(v.setValues) : v;
const fs = require('node:fs');
const raw = JSON.parse(fs.readFileSync(0, 'utf8'), decodeStats);
const cGo = { label: raw.go.chats[0].label, ...raw.go.chats[0].stats };
const cJs = { label: raw.lines.chats[0].label, ...G.parseMessages(raw.lines.chats[0].lines) };
const sGo = G.summarize([cGo], { from: '2026-01-01', to: '2026-12-31' }, 'Mustafa');
const sJs = G.summarize([cJs], { from: '2026-01-01', to: '2026-12-31' }, 'Mustafa');
assert.deepEqual(sGo, sJs);
const dGo = G.summarizeChat(cGo, { from: '2026-01-01', to: '2026-12-31' }, 'Mustafa');
const dJs = G.summarizeChat(cJs, { from: '2026-01-01', to: '2026-12-31' }, 'Mustafa');
assert.deepEqual(dGo, dJs);
for (const date of ['2026-03-12','2026-03-13']){
  const range={from:date,to:date};
  assert.deepEqual(G.summarize([cGo],range,'Mustafa'),G.summarize([cJs],range,'Mustafa'));
  assert.deepEqual(G.summarizeChat(cGo,range,'Mustafa'),G.summarizeChat(cJs,range,'Mustafa'));
}
console.log('PARITY_OK');
`
	cmd := exec.Command(nodeBin, "-e", js)
	cmd.Stdin = strings.NewReader(string(payload))
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("Go vs JS parity failed: %v\n%s", err, string(out))
	}
}
func TestReactionPrefersNewestAndExportsThumb(t *testing.T) {
	s := testSession(t)
	ece := types.NewJID("905551112233", types.DefaultUserServer)
	sha := []byte{0xca, 0xfe, 0xba, 0xbe}
	thumb := []byte{0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10}
	oldPath := "/v/old-expired"
	newPath := "/v/fresh-live"
	// Older copy has thumbnail + expired path
	s.add(&events.Message{
		Info: types.MessageInfo{MessageSource: types.MessageSource{Chat: ece, Sender: ece, IsFromMe: true}, ID: "g1", Timestamp: time.Date(2026, 1, 5, 10, 0, 0, 0, time.UTC)},
		Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{
			GifPlayback: new(true), FileSHA256: sha, DirectPath: &oldPath, JPEGThumbnail: thumb,
		}},
	})
	// Newer copy has fresh path + no thumbnail
	s.add(&events.Message{
		Info: types.MessageInfo{MessageSource: types.MessageSource{Chat: ece, Sender: ece, IsFromMe: true}, ID: "g2", Timestamp: time.Date(2026, 12, 10, 10, 0, 0, 0, time.UTC)},
		Message: &waE2E.Message{VideoMessage: &waE2E.VideoMessage{
			GifPlayback: new(true), FileSHA256: sha, DirectPath: &newPath,
		}},
	})
	src := s.sources["gif:cafebabe"]
	if len(src.copies) != 2 || src.copies[0].file == nil || src.copies[0].file.GetDirectPath() != newPath || src.copies[1].file.GetDirectPath() != oldPath {
		t.Fatalf("expected newest copy first (%q then %q), got %+v", newPath, oldPath, src.copies)
	}
	if len(src.thumb) == 0 {
		t.Fatal("expected thumbnail to be preserved from older copy")
	}
	// SummaryOnly export includes inline base64 thumb in topGifs
	exported := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{ece.String()}, SummaryOnly: true})
	row := exported["chats"].([]obj)[0]
	gifs := row["topGifs"].([]obj)
	if len(gifs) != 1 || gifs[0]["count"] != 2 || !strings.HasPrefix(gifs[0]["thumb"].(string), "data:image/jpeg;base64,") {
		t.Fatalf("unexpected topGifs: %v", gifs)
	}
	// Reaction fallback returns thumbnail even when client is nil (offline)
	res := s.media(command{Action: "reaction", ID: "gif:cafebabe"})
	if res["mime"] != "image/jpeg" || len(res["data"].([]byte)) != len(thumb) {
		t.Fatalf("unexpected reaction thumb fallback: %v", res)
	}
}
func TestReactionHelpersAndMediaRetryDispatch(t *testing.T) {
	// URL path extraction accepts official WhatsApp CDN hosts and rejects arbitrary origins
	if got := extractDirectPath("https://mmg.whatsapp.net/v/t62.15575-24/abc_n.enc?ccb=11-4&oh=1"); got != "/v/t62.15575-24/abc_n.enc?ccb=11-4&oh=1" {
		t.Fatalf("unexpected extracted path: %q", got)
	}
	if got := extractDirectPath("https://evil.example/v/t62"); got != "" {
		t.Fatalf("must reject non-WhatsApp host, got %q", got)
	}
	if got := extractDirectPath("http://mmg.whatsapp.net/v/t62"); got != "" {
		t.Fatalf("must reject non-HTTPS URL, got %q", got)
	}
	// MIME detection identifies real media and rejects Lottie ZIP/JSON payloads
	if detectReactionMime([]byte("RIFF\x00\x00\x00\x00WEBP"), "") != "image/webp" {
		t.Fatal("failed to detect webp")
	}
	if detectReactionMime([]byte{0x00, 0x00, 0x00, 0x18, 'f', 't', 'y', 'p', 'm', 'p', '4', '2'}, "") != "video/mp4" {
		t.Fatal("failed to detect mp4")
	}
	if detectReactionMime([]byte("PK\x03\x04lottie-zip-bytes"), "image/webp") != "" {
		t.Fatal("must reject Lottie ZIP archive instead of labeling as playable media")
	}
	if detectReactionMime([]byte(`{"v":"5.7.4","fr":30}`), "video/mp4") != "" {
		t.Fatal("must reject raw Lottie JSON instead of labeling as video/mp4")
	}
	// MediaRetry event wakes registered waiter channel
	s := testSession(t)
	ch := make(chan *events.MediaRetry, 1)
	s.Lock()
	s.retryWaiters["MSG-RETRY-1"] = ch
	s.Unlock()
	ev := &events.MediaRetry{MessageID: "MSG-RETRY-1"}
	s.event(ev)
	select {
	case got := <-ch:
		if got != ev {
			t.Fatal("wrong MediaRetry event delivered")
		}
	case <-time.After(time.Second):
		t.Fatal("MediaRetry waiter was not notified")
	}
}
