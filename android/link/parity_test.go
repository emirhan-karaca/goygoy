package main

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

// CI sets GOYGOY_REQUIRE_NODE so cross-language parity tests cannot be
// silently skipped when Node.js is missing from the runner.
func requireNode(t *testing.T) string {
	t.Helper()
	nodeBin, err := exec.LookPath("node")
	if err == nil {
		return nodeBin
	}
	if os.Getenv("GOYGOY_REQUIRE_NODE") == "1" {
		t.Fatal("node is required for JS-Go parity tests but was not found in PATH")
	}
	t.Skip("node not installed")
	return ""
}

func assertGoJsParity(t *testing.T, s *session, chatIDs []string, from, to string, ranges []obj) {
	t.Helper()
	nodeBin := requireNode(t)
	summaryOut := s.export(command{Action: "import", From: from, To: to, ChatIds: chatIDs, SummaryOnly: true})
	if failure, bad := summaryOut["failure"]; bad {
		t.Fatalf("native summary failed: %v", failure)
	}
	linesOut := s.export(command{Action: "import", From: from, To: to, ChatIds: chatIDs, SummaryOnly: false})
	if failure, bad := linesOut["failure"]; bad {
		t.Fatalf("native lines failed: %v", failure)
	}
	payload, err := json.Marshal(obj{
		"summary": summaryOut,
		"lines":   linesOut,
		"me":      s.me,
		"from":    from,
		"to":      to,
		"ranges":  ranges,
	})
	if err != nil {
		t.Fatal(err)
	}
	js := `
const assert = require('node:assert/strict');
const fs = require('node:fs');
const G = require('../../dist/engine.js');
const decode = (k, v) => Array.isArray(v?.mapEntries) ? new Map(v.mapEntries) : Array.isArray(v?.setValues) ? new Set(v.setValues) : v;
const raw = JSON.parse(fs.readFileSync(0, 'utf8'), decode);
const ranges = [{ from: raw.from, to: raw.to }, ...(raw.ranges || [])];
for (const goChat of raw.summary.chats) {
  const lineChat = raw.lines.chats.find(c => c.jid === goChat.jid);
  assert.ok(lineChat, 'missing exported lines for ' + goChat.jid);
  const parsed = G.parseMessages(lineChat.lines);
  const recGo = { ...goChat.stats, label: goChat.label, jid: goChat.jid, isGroup: goChat.isGroup };
  const recJs = { ...parsed, label: lineChat.label, jid: lineChat.jid, isGroup: lineChat.isGroup };
  assert.deepEqual(recGo, recJs);
  const years = [...new Set([...goChat.stats.years.keys()])];
  const targets = [...years, ...ranges];
  const whos = [...new Set([null, raw.me, ...[...goChat.stats.years.values()].flatMap(rows => [...rows.keys()])])];
  for (const target of targets) {
    for (const who of whos) {
      assert.deepEqual(G.summarize([recGo], target, who), G.summarize([recJs], target, who));
      assert.deepEqual(G.summarizeChat(recGo, target, who), G.summarizeChat(recJs, target, who));
    }
  }
}
process.stdout.write('PARITY_OK');
`
	cmd := exec.Command(nodeBin, "-e", js)
	cmd.Stdin = strings.NewReader(string(payload))
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("Go vs JS parity failed: %v\n%s", err, string(out))
	}
	if !strings.Contains(string(out), "PARITY_OK") {
		t.Fatalf("unexpected node output: %s", string(out))
	}
}

func TestGoKindsParityWithJs(t *testing.T) {
	s := testSession(t)
	s.me = "Mustafa"
	loc := s.zone
	ece := types.NewJID("905551112233", types.DefaultUserServer)
	mert := types.NewJID("905553334455", types.DefaultUserServer)
	group := types.NewJID("1200", types.GroupServer)
	own := types.NewJID("905550000000", types.DefaultUserServer)
	s.saved[ece.String()] = "Ece"
	s.saved[mert.String()] = "Mert"
	s.get(group.String()).name = "Ekip"

	base := time.Date(2026, 3, 10, 9, 0, 0, 0, loc)
	seq := 0
	add := func(chat, sender types.JID, mine bool, msg *waE2E.Message) {
		seq++
		if mine {
			sender = own
		}
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: chat, Sender: sender, IsFromMe: mine}, ID: fmt.Sprintf("k%d", seq), Timestamp: base.Add(time.Duration(seq) * time.Minute)},
			Message: msg,
		})
	}
	add(ece, ece, false, &waE2E.Message{Conversation: new("düz metin GIF <Medya>")})
	add(ece, ece, true, &waE2E.Message{Conversation: new("GIF")})
	add(ece, ece, false, &waE2E.Message{Conversation: new("video")})
	add(ece, ece, false, &waE2E.Message{ExtendedTextMessage: &waE2E.ExtendedTextMessage{Text: new("uzatılmış metin")}})
	add(ece, ece, false, &waE2E.Message{ExtendedTextMessage: &waE2E.ExtendedTextMessage{Text: new("iletilen metin"), ContextInfo: &waE2E.ContextInfo{IsForwarded: new(true)}}})
	add(ece, ece, false, &waE2E.Message{ImageMessage: &waE2E.ImageMessage{Caption: new("foto açıklama")}})
	add(ece, ece, true, &waE2E.Message{ImageMessage: &waE2E.ImageMessage{}})
	add(ece, ece, false, &waE2E.Message{VideoMessage: &waE2E.VideoMessage{Caption: new("video açıklama")}})
	add(ece, ece, true, &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), Caption: new("gif açıklama"), FileSHA256: []byte{1, 2}}})
	add(ece, ece, false, &waE2E.Message{VideoMessage: &waE2E.VideoMessage{GifPlayback: new(true), FileSHA256: []byte{3, 4}}})
	add(ece, ece, false, &waE2E.Message{VideoMessage: &waE2E.VideoMessage{}})
	add(ece, ece, true, &waE2E.Message{PtvMessage: &waE2E.VideoMessage{Caption: new("ptv açıklaması yok sayılır")}})
	add(ece, ece, false, &waE2E.Message{StickerMessage: &waE2E.StickerMessage{FileSHA256: []byte{5, 6}, PngThumbnail: []byte("RIFF\x00\x00\x00\x00WEBP")}})
	add(ece, ece, true, &waE2E.Message{AudioMessage: &waE2E.AudioMessage{}})
	add(ece, ece, false, &waE2E.Message{DocumentMessage: &waE2E.DocumentMessage{Caption: new("belge açıklama")}})
	add(ece, ece, false, &waE2E.Message{DocumentMessage: &waE2E.DocumentMessage{}})
	add(ece, ece, true, &waE2E.Message{DocumentMessage: &waE2E.DocumentMessage{Caption: new("   ")}})
	add(ece, ece, false, &waE2E.Message{ContactMessage: &waE2E.ContactMessage{DisplayName: new("Kişi")}})
	add(ece, ece, false, &waE2E.Message{ContactsArrayMessage: &waE2E.ContactsArrayMessage{DisplayName: new("Kişiler")}})
	add(ece, ece, true, &waE2E.Message{LocationMessage: &waE2E.LocationMessage{}})
	add(ece, ece, false, &waE2E.Message{LiveLocationMessage: &waE2E.LiveLocationMessage{}})
	add(ece, ece, false, &waE2E.Message{OrderMessage: &waE2E.OrderMessage{}})
	add(ece, ece, true, &waE2E.Message{ProductMessage: &waE2E.ProductMessage{}})
	add(ece, ece, false, &waE2E.Message{PollCreationMessage: &waE2E.PollCreationMessage{Name: new("anket bir")}})
	add(ece, ece, true, &waE2E.Message{PollCreationMessageV2: &waE2E.PollCreationMessage{Name: new("anket iki")}})
	add(ece, ece, false, &waE2E.Message{PollCreationMessageV3: &waE2E.PollCreationMessage{Name: new("anket üç")}})
	add(ece, ece, false, &waE2E.Message{EventMessage: &waE2E.EventMessage{Name: new("etkinlik adı")}})
	add(ece, ece, false, &waE2E.Message{ButtonsResponseMessage: &waE2E.ButtonsResponseMessage{Response: &waE2E.ButtonsResponseMessage_SelectedDisplayText{SelectedDisplayText: "buton cevabı"}}})
	add(ece, ece, true, &waE2E.Message{ListResponseMessage: &waE2E.ListResponseMessage{Title: new("liste cevabı")}})
	add(ece, ece, false, &waE2E.Message{TemplateButtonReplyMessage: &waE2E.TemplateButtonReplyMessage{SelectedDisplayText: new("şablon cevabı")}})
	add(ece, ece, false, &waE2E.Message{ProtocolMessage: &waE2E.ProtocolMessage{}})
	add(ece, ece, false, &waE2E.Message{ReactionMessage: &waE2E.ReactionMessage{Text: new("❤️")}})
	add(ece, ece, false, &waE2E.Message{Conversation: new("")})

	// A second group chat with multiple senders exercises summarizeChat/sender filters.
	for i := 0; i < 6; i++ {
		sender := ece
		if i%2 == 1 {
			sender = mert
		}
		mine := i == 2 || i == 5
		msg := &waE2E.Message{Conversation: new(fmt.Sprintf("grup mesajı %d", i))}
		if i == 3 {
			msg = &waE2E.Message{ImageMessage: &waE2E.ImageMessage{}}
		}
		add(group, sender, mine, msg)
	}

	personalOut := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{ece.String()}, SummaryOnly: false})
	personalRow := personalOut["chats"].([]obj)[0]
	personalLines := personalRow["lines"].([]any)
	// 31 accepted messages; protocol/reaction wrappers are dropped.
	if personalOut["totalMessages"] != 31 {
		t.Fatalf("unexpected personal message count: %v", personalOut["totalMessages"])
	}
	if len(personalLines) != 31 {
		t.Fatalf("unexpected exported line count: %d", len(personalLines))
	}
	byBody := map[string]obj{}
	for _, raw := range personalLines {
		item := raw.(obj)
		line := item["line"].(string)
		_, body, ok := strings.Cut(line, "] Ece: ")
		if !ok {
			_, body, ok = strings.Cut(line, "] Mustafa: ")
		}
		if !ok {
			t.Fatalf("unexpected line sender: %s", line)
		}
		byBody[body] = item
	}
	expectPlain := map[string]bool{
		"düz metin GIF <Medya>": true, "GIF": true, "video": true,
		"uzatılmış metin": true, "iletilen metin": true,
		"anket bir": true, "anket iki": true, "anket üç": true,
		"etkinlik adı": true, "buton cevabı": true, "liste cevabı": true, "şablon cevabı": true,
		"<Medya>": true,
	}
	for body := range expectPlain {
		item, ok := byBody[body]
		if !ok {
			t.Fatalf("missing exported text %q", body)
		}
		if item["media"] != nil {
			t.Fatalf("plain text %q must export media:null, got %v", body, item["media"])
		}
	}
	for _, body := range []string{"buton cevabı", "liste cevabı", "şablon cevabı"} {
		if byBody[body]["authored"] != false {
			t.Fatalf("button/list/template reply %q must be unauthored", body)
		}
	}
	for _, body := range []string{"iletilen metin"} {
		if byBody[body]["authored"] != false {
			t.Fatalf("forwarded %q must be unauthored", body)
		}
	}
	if !strings.HasSuffix(byBody["<GIF>"]["line"].(string), ": <GIF>") || byBody["<GIF>"]["media"].(obj)["kind"] != "gif" || byBody["<GIF>"]["media"].(obj)["hasCaption"] != false {
		t.Fatalf("bad captionless GIF line: %v", byBody["<GIF>"])
	}
	if byBody["foto açıklama"]["media"].(obj)["kind"] != "image" || byBody["foto açıklama"]["media"].(obj)["hasCaption"] != true {
		t.Fatalf("bad image caption media: %v", byBody["foto açıklama"])
	}
	if byBody["gif açıklama"]["media"].(obj)["kind"] != "gif" || byBody["gif açıklama"]["media"].(obj)["hasCaption"] != true {
		t.Fatalf("bad gif caption media: %v", byBody["gif açıklama"])
	}
	if _, ok := byBody["<Video>"]; !ok {
		t.Fatal("missing video placeholder")
	}
	if _, ok := byBody["<Çıkartma>"]; !ok {
		t.Fatal("missing sticker placeholder")
	}
	if _, ok := byBody["<Sesli mesaj>"]; !ok {
		t.Fatal("missing audio placeholder")
	}
	if _, ok := byBody["<Fotoğraf>"]; !ok {
		t.Fatal("missing image placeholder")
	}
	if len(byBody["<Medya>"]) == 0 {
		t.Fatal("missing media placeholder")
	}

	// Search finds captionless media through the same placeholder text.
	for query, want := range map[string]int{"<GIF>": 1, "gif": 1, "çıkartma": 1, "sesli": 1, "fotoğraf": 1} {
		if got := s.search(command{Query: query})["total"].(int); got < want {
			t.Fatalf("search %q total=%v want>=%d", query, got, want)
		}
	}

	ranges := []obj{{"from": "2026-03-10", "to": "2026-03-10"}, {"from": "2026-03-11", "to": "2026-03-12"}}
	assertGoJsParity(t, s, []string{ece.String(), group.String()}, "2026-01-01", "2026-12-31", ranges)
}

func TestGoMultilineExportNoteParityWithJs(t *testing.T) {
	s := testSession(t)
	s.me = "Mustafa"
	loc := s.zone
	ece := types.NewJID("905551112233", types.DefaultUserServer)
	s.saved[ece.String()] = "Ece"
	day1 := time.Date(2026, 3, 10, 12, 0, 0, 0, loc)
	day2 := time.Date(2026, 3, 11, 12, 0, 0, 0, loc)
	add := func(id string, mine bool, at time.Time, msg *waE2E.Message) {
		sender := ece
		if mine {
			sender = types.NewJID("905550000000", types.DefaultUserServer)
		}
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: ece, Sender: sender, IsFromMe: mine}, ID: id, Timestamp: at},
			Message: msg,
		})
	}
	text := func(body string) *waE2E.Message { return &waE2E.Message{Conversation: &body} }
	add("l1", false, day1, text("ilk satır\nikinci satır\n\nüçüncü satır"))
	add("l2", true, day1.Add(time.Minute), text("başlangıç\n[2026-03-10, 12:02:00] Sahte: satır"))
	add("l3", false, day1.Add(2*time.Minute), text("giriş\n"+strings.Repeat("a", 230)+" mı\nkısa soru?\nkısa soru?"))
	add("l4", true, day1.Add(3*time.Minute), text(strings.Repeat("x", 250)+"?"))
	add("l5", false, day1.Add(4*time.Minute), text("bir\r\niki\rüç"))
	add("l6", true, day1.Add(5*time.Minute), text("a\u00a0b\u200bc"))
	add("l7", false, day1.Add(6*time.Minute), text("\nilk\nson\n"))
	add("l8", true, day1.Add(7*time.Minute), text("   \n  "))
	add("l9", false, day1.Add(8*time.Minute), text("Bu mesaj silindi"))
	add("l10", true, day1.Add(9*time.Minute), text("This message was deleted."))
	add("l11", false, day1.Add(10*time.Minute), text("Bu mesaj düzenlendi"))
	add("l12", true, day1.Add(11*time.Minute), text("düzenlenmiş metin <Bu mesaj düzenlendi>"))
	add("l13", false, day1.Add(12*time.Minute), text("Bu mesaj silindi\ngizli kelime"))
	add("l14", true, day1.Add(13*time.Minute), text("ilk cümle\nBu mesaj silindi"))
	add("l15", false, day2, text("ikinci gün\nuzun satır burada"))
	add("l16", false, day2.Add(time.Minute), &waE2E.Message{ImageMessage: &waE2E.ImageMessage{Caption: new("foto\nikinci satır")}})
	add("l17", true, day2.Add(2*time.Minute), text("bu gece geliyor musun"))

	ranges := []obj{{"from": "2026-03-10", "to": "2026-03-10"}, {"from": "2026-03-11", "to": "2026-03-11"}, {"from": "2026-03-12", "to": "2026-03-12"}}
	assertGoJsParity(t, s, []string{ece.String()}, "2026-03-01", "2026-03-31", ranges)

	out := s.export(command{Action: "import", From: "2026-03-01", To: "2026-03-31", ChatIds: []string{ece.String()}, SummaryOnly: true})
	stats := out["chats"].([]obj)[0]["stats"].(obj)
	if stats["total"] != 17 {
		t.Fatalf("multiline total=%v", stats["total"])
	}
}
