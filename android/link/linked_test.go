package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os/exec"
	"strings"
	"testing"
	"time"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/proto/waHistorySync"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

func TestLinkedSignatureOnlyUsesAuthoredMessages(t *testing.T) {
	s := testSession(t)
	s.me = "Deniz"
	peer := types.NewJID("2300", types.DefaultUserServer)
	s.saved[peer.String()] = clean("Den\u200biz")
	add := func(id string, mine bool, text string, forwarded bool) {
		s.add(&events.Message{
			Info: types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: peer, IsFromMe: mine}, ID: id, Timestamp: time.Date(2026, 3, 14, 12, 0, 0, 0, s.zone)},
			Message: &waE2E.Message{ExtendedTextMessage: &waE2E.ExtendedTextMessage{
				Text: &text, ContextInfo: &waE2E.ContextInfo{IsForwarded: &forwarded, QuotedMessage: &waE2E.Message{Conversation: new("alıntı alıntı")}},
			}},
		})
	}
	add("1", true, "kiraz kahve 2 lira örnek@example.test", false)
	add("2", true, "kiraz kahve https://example.test lira örnek@example.test", false)
	add("3", true, "iletilen iletilen kampanya kampanya", true)
	add("4", false, "yabancı yabancı kahve kahve kahve kahve", false)
	query := command{Action: "import", From: "2026-03-01", To: "2026-03-31", ChatIds: []string{peer.String()}, SummaryOnly: true}
	result := s.export(query)
	if result["totalMessages"] != 4 || s.search(command{Query: "iletilen"})["total"] != 1 {
		t.Fatal("forwarded text must remain searchable and count as a message")
	}
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node not installed")
	}
	query.SummaryOnly = false
	result["lines"] = s.export(query)["chats"].([]obj)[0]["lines"]
	payload, err := json.Marshal(result)
	if err != nil {
		t.Fatal(err)
	}
	cmd := exec.Command(node, "-e", `
const assert=require('node:assert/strict'), engine=require('../../dist/engine.js');
const raw=JSON.parse(require('node:fs').readFileSync(0,'utf8'),(_,v)=>v?.mapEntries?new Map(v.mapEntries):v?.setValues?new Set(v.setValues):v);
const chat=raw.chats[0].stats, a=engine.summarize([chat],2026,raw.meName);
assert.equal(a.total,3);
assert.deepEqual(a.signature.map(s=>s.word),['kiraz','lira']);
assert.deepEqual(engine.summarize([engine.parseMessages(raw.lines)],2026,raw.meName).signature,a.signature);
assert.deepEqual(a.style.phrases.bi,[['kiraz kahve',2]]);
assert.deepEqual(engine.summarizeChat(chat,2026,raw.meName).members.find(m=>m.name===raw.meName).signature,a.signature);
`)
	cmd.Stdin = bytes.NewReader(payload)
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v: %s", err, out)
	}
}

func TestStickerDuplicateAndRecentHistory(t *testing.T) {
	s := testSession(t)
	j := types.NewJID("2300", types.DefaultUserServer)
	hash := sha256.Sum256([]byte("synthetic sticker"))
	id := "sticker:" + hex.EncodeToString(hash[:])
	s.history(&waHistorySync.HistorySync{RecentStickers: []*waHistorySync.StickerMetadata{
		{FileSHA256: hash[:], DirectPath: new("/new"), MediaKey: []byte{1}},
	}})
	if len(s.sources) != 0 || len(s.recentStickers) != 1 || s.total != 0 {
		t.Fatal("recent media metadata must not create new chat items")
	}
	add := func(thumb []byte) {
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: j, Sender: j, IsFromMe: true}, ID: "sticker", Timestamp: time.Date(2026, 1, 5, 9, 0, 0, 0, s.zone)},
			Message: &waE2E.Message{StickerMessage: &waE2E.StickerMessage{FileSHA256: hash[:], PngThumbnail: thumb}},
		})
	}
	add(nil)
	thumb := []byte("RIFF\x00\x00\x00\x00WEBP")
	add(thumb)
	add([]byte("bad"))
	if s.total != 1 || !bytes.Equal(s.sources[id].thumb, thumb) {
		t.Fatal("lost thumbnail or counted duplicate")
	}
	res := s.media(command{Action: "reaction", ID: id})
	if res["mime"] != "image/webp" {
		t.Fatalf("bad MIME: %v", res)
	}
	row := s.export(command{Action: "import", From: "2026-01-01", To: "2026-12-31", ChatIds: []string{j.String()}, SummaryOnly: true})["chats"].([]obj)[0]
	item := row["topStickers"].([]obj)[0]
	if item["count"] != 1 || !strings.HasPrefix(item["thumb"].(string), "data:image/webp;base64,") {
		t.Fatalf("wrong poster: %v", item)
	}
}

func TestStickerAnimationContainer(t *testing.T) {
	archive := func(path, body string) []byte {
		buf := new(bytes.Buffer)
		z := zip.NewWriter(buf)
		w, err := z.Create(path)
		if err != nil {
			t.Fatal(err)
		}
		if _, err = w.Write([]byte(body)); err != nil {
			t.Fatal(err)
		}
		if err = z.Close(); err != nil {
			t.Fatal(err)
		}
		return buf.Bytes()
	}
	const path = "animation/animation.json"
	const animation = `{"w":512,"h":512,"layers":[{"ty":1}]}`
	s := testSession(t)
	item := s.preview("sticker:a", mediaCopy{isLottie: true}, archive(path, animation))
	if item["mime"] != animationMime || string(item["data"].([]byte)) != animation {
		t.Fatal("missing vector payload")
	}
	for _, raw := range [][]byte{archive("../"+path, animation), archive(path, strings.Repeat(" ", maxAnimationBytes)+animation), archive(path, "not json"), []byte(`{"w":9999,"h":42,"layers":[{}]}`)} {
		if stickerAnimation(raw) != nil {
			t.Fatal("invalid or oversized animation accepted")
		}
	}
}

func TestSameSecondSearchPagination(t *testing.T) {
	s := testSession(t)
	peer := types.NewJID("2300", types.DefaultUserServer)
	for i := 0; i < 65; i++ {
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: peer, Sender: peer}, ID: fmt.Sprint(i), Timestamp: time.Date(2026, 2, 22, 10, 0, 0, 0, s.zone)},
			Message: &waE2E.Message{Conversation: new(fmt.Sprintf("sıra %d", i))},
		})
	}
	for _, offset := range []int{0, 40, 0, 40} {
		hits := s.search(command{Query: "sıra", Offset: offset, Limit: 40})["hits"].([]obj)
		if len(hits) != min(40, 65-offset) {
			t.Fatal("incorrect page size")
		}
		for i, hit := range hits {
			if hit["text"] != fmt.Sprintf("sıra %d", 64-offset-i) {
				t.Fatal("unstable ordering")
			}
		}
	}
}
