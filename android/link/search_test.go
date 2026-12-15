package main

import (
	"encoding/json"
	"os/exec"
	"reflect"
	"strings"
	"testing"
	"time"

	"go.mau.fi/whatsmeow/proto/waE2E"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

func TestSearchMessagesAndFilters(t *testing.T) {
	s := testSession(t)
	s.me = "Deniz"
	loc := s.zone
	ece := types.NewJID("905551112233", types.DefaultUserServer)
	group := types.NewJID("120363000000000001", types.GroupServer)
	mert := types.NewJID("905553334455", types.DefaultUserServer)
	own := types.NewJID("905550000000", types.DefaultUserServer)
	s.saved[ece.String()] = "Ece"
	s.saved[mert.String()] = "Mert"
	s.get(group.String()).name = "Goygoy Ekibi"

	add := func(chat, sender types.JID, id string, at time.Time, mine bool, text string) {
		if mine {
			sender = own
		}
		s.add(&events.Message{
			Info:    types.MessageInfo{MessageSource: types.MessageSource{Chat: chat, Sender: sender, IsFromMe: mine}, ID: id, Timestamp: at},
			Message: &waE2E.Message{Conversation: new(text)},
		})
	}
	add(ece, ece, "s1", time.Date(2026, 5, 1, 10, 0, 0, 0, loc), false, "İyi geceler kahve içelim mi")
	add(ece, ece, "s2", time.Date(2026, 5, 1, 10, 1, 0, 0, loc), true, "iyi geceler, yarın görüşürüz")
	add(ece, ece, "s3", time.Date(2026, 5, 2, 9, 30, 0, 0, loc), false, "Kahveler hazır, CAFÉ açık mı?")
	add(ece, ece, "s4", time.Date(2026, 5, 3, 21, 0, 0, 0, loc), false, "release notları hazır, lease bitti")
	add(group, mert, "g1", time.Date(2026, 5, 4, 22, 15, 0, 0, loc), false, "yarın kahve içelim mi?")
	add(ece, ece, "s5", time.Date(2026, 5, 5, 8, 0, 0, 0, loc), true, "günaydın")

	hitsOf := func(res obj) []obj {
		if f, bad := res["failure"]; bad {
			t.Fatalf("search failed: %v", f)
		}
		hits, _ := res["hits"].([]obj)
		return hits
	}
	totalOf := func(res obj) int { return res["total"].(int) }

	phrase := s.search(command{Query: `"iyi geceler"`})
	hits := hitsOf(phrase)
	if totalOf(phrase) != 2 || len(hits) != 2 {
		t.Fatalf("phrase total=%d hits=%d", totalOf(phrase), len(hits))
	}
	want := []obj{
		{"chat": "Ece", "sender": "Deniz", "date": "2026-05-01", "time": "10:01", "text": "iyi geceler, yarın görüşürüz"},
		{"chat": "Ece", "sender": "Ece", "date": "2026-05-01", "time": "10:00", "text": "İyi geceler kahve içelim mi"},
	}
	if !reflect.DeepEqual(hits, want) {
		t.Fatalf("phrase hits mismatch:\n%#v\nwant %#v", hits, want)
	}
	if senders, ok := phrase["senders"].([]string); !ok || !reflect.DeepEqual(senders, []string{"Ece", "Deniz", "Mert"}) {
		t.Fatalf("senders mismatch: %#v", phrase["senders"])
	}

	prefix := s.search(command{Query: "kahve*"})
	if totalOf(prefix) != 3 {
		t.Fatalf("prefix total=%d", totalOf(prefix))
	}
	var dates []string
	for _, h := range hitsOf(prefix) {
		dates = append(dates, h["date"].(string))
	}
	if !reflect.DeepEqual(dates, []string{"2026-05-04", "2026-05-02", "2026-05-01"}) {
		t.Fatalf("newest-first dates mismatch: %v", dates)
	}
	cases := []struct {
		query string
		want  int
	}{
		{"kahve", 2}, {"lease", 1}, {"release lease", 1}, {"cafe", 1}, {"CAFÉ", 1},
		{"geceler iyi", 2}, {`"geceler iyi"`, 0}, {"   ", 0}, {`""`, 0},
	}
	for _, tc := range cases {
		res := s.search(command{Query: tc.query})
		if got := totalOf(res); got != tc.want {
			t.Fatalf("query %q total=%d want %d", tc.query, got, tc.want)
		}
	}
	filtered := hitsOf(s.search(command{Query: "kahve*", From: "2026-05-02", To: "2026-05-04", Sender: "Ece"}))
	if len(filtered) != 1 || filtered[0]["date"] != "2026-05-02" {
		t.Fatalf("filtered mismatch: %#v", filtered)
	}
	groupHit := hitsOf(s.search(command{Query: "kahve*", Sender: "Mert"}))
	if len(groupHit) != 1 || groupHit[0]["chat"] != "Goygoy Ekibi" || groupHit[0]["sender"] != "Mert" {
		t.Fatalf("group filter mismatch: %#v", groupHit)
	}
	page1 := s.search(command{Query: "kahve*", Limit: 1})
	if totalOf(page1) != 3 || len(hitsOf(page1)) != 1 || page1["hasMore"] != true {
		t.Fatalf("page 1 mismatch: %#v", page1)
	}
	page2 := s.search(command{Query: "kahve*", Limit: 1, Offset: 2})
	if len(hitsOf(page2)) != 1 || page2["hasMore"] != false {
		t.Fatalf("page 2 mismatch: %#v", page2)
	}
	if res := s.search(command{Query: "kahve", From: "2026-02-31"}); res["failure"] == nil {
		t.Fatal("invalid date should fail")
	}
	if res := s.search(command{Query: "kahve", From: "2026-05-04", To: "2026-05-02"}); totalOf(res) != 1 {
		t.Fatalf("reversed date range should be normalized: %#v", res)
	}
}

func TestGoSearchParityWithJS(t *testing.T) {
	nodeBin, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node not installed")
	}
	foldInputs := []string{"İSTANBUL IŞIK CAFÉ", "Ğüneş çiçeği", "Straße ÆØ", "Iİıi ŞşĞğÜüÖöÇç", "“Akıllı” tırnak"}
	texts := []string{
		"İyi geceler kahve içelim", "Geceler iyi kahve", "Kahveler hazır", "release notları",
		"lease bitti", "CAFÉ açık mı", "sıkıldım", "tamam mı", "alıntı ifade burada",
	}
	queries := []string{
		`"İyi GECELER" kahve*`, `"iyi geceler"`, `kahve*`, `kahve`, `lease`, `CAFE`, `SIKILDIM`,
		`"geceler iyi"`, `geceler iyi`, `tamam mı`, `"alıntı"`, `"ifade"* burada`, `   `, `""`,
		`"çiçeği"`, `cicegi`, `strasse`, `æø`,
	}
	payload, err := json.Marshal(obj{"fold": foldInputs, "texts": texts, "queries": queries})
	if err != nil {
		t.Fatal(err)
	}
	js := `
const fs = require('node:fs');
const G = require('../../dist/engine.js');
const p = JSON.parse(fs.readFileSync(0, 'utf8'));
const out = {
  fold: p.fold.map(x => G.foldSearch(x)),
  matrix: p.texts.map(t => p.queries.map(q => G.matchSearchTokens(G.searchTokens(t), G.parseSearchQuery(q))))
};
process.stdout.write(JSON.stringify(out));
`
	cmd := exec.Command(nodeBin, "-e", js)
	cmd.Stdin = strings.NewReader(string(payload))
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("node search parity failed: %v\n%s", err, string(out))
	}
	var got struct {
		Fold   []string `json:"fold"`
		Matrix [][]bool `json:"matrix"`
	}
	if err := json.Unmarshal(out, &got); err != nil {
		t.Fatalf("bad node output: %v\n%s", err, string(out))
	}
	wantFold := make([]string, len(foldInputs))
	for i, in := range foldInputs {
		wantFold[i] = foldSearch(in)
	}
	if !reflect.DeepEqual(got.Fold, wantFold) {
		t.Fatalf("fold mismatch:\n go %v\n js %v", wantFold, got.Fold)
	}
	for ti, text := range texts {
		tokens := searchTokens(text)
		for qi, q := range queries {
			terms := parseSearchQuery(q)
			goVal := len(terms) > 0 && matchSearchTokens(tokens, terms)
			if goVal != got.Matrix[ti][qi] {
				t.Fatalf("match mismatch for text %q query %q: go=%v js=%v", text, q, goVal, got.Matrix[ti][qi])
			}
		}
	}
}
