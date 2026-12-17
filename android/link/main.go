package main

import (
	"context"
	"encoding/json"
	"fmt"
	"regexp"
	"sync"
	"time"
	_ "time/tzdata"

	_ "github.com/mattn/go-sqlite3"
	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waCompanionReg"
	"go.mau.fi/whatsmeow/store"
	"go.mau.fi/whatsmeow/store/sqlstore"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
	"google.golang.org/protobuf/proto"
)

func main() {}
func init() {
	store.DeviceProps.RequireFullSync = new(true)
	store.DeviceProps.PlatformType = waCompanionReg.DeviceProps_DESKTOP.Enum()
	store.DeviceProps.Os = new("Goygoy")
}

type obj map[string]any
type command struct {
	Action, Phone, Zone, From, To, Jid, ID string
	Query, Sender                          string
	Offset, Limit                          int
	ChatIds                                []string
	SummaryOnly                            bool
}

var current struct {
	sync.Mutex
	s *session
}

type session struct {
	sync.Mutex
	ctx                                           context.Context
	cancel                                        context.CancelFunc
	db                                            *sqlstore.Container
	client                                        *whatsmeow.Client
	zone                                          *time.Location
	status, code, problem, from, since, phase, me string
	fromUnix                                      int64
	revision, progress, chunks, total             int
	mediaSeq                                      uint64
	histPending                                   int
	last, connected, codeAt                       time.Time
	chats                                         map[string]*chat
	aliases                                       map[string]string
	lids                                          map[string]string
	names, saved                                  map[string]string
	sources                                       map[string]source
	recentStickers                                map[string]mediaCopy
	mediaCache                                    []cachedMedia
	olderCancel                                   context.CancelFunc
	olderAt, olderTotal                           int
	stopping                                      bool
	contactTimer                                  *time.Timer
	histCh                                        chan *waHistorySyncMsgBatch
	olderNotify                                   map[string]chan struct{}
	retryWaiters                                  map[types.MessageID]chan *events.MediaRetry
}

func parseDayStartUnix(day string, zone *time.Location) int64 {
	if zone == nil {
		zone = time.UTC
	}
	t, err := time.ParseInLocation(time.DateOnly, day, zone)
	if err != nil {
		return 0
	}
	return t.Unix()
}

func configureHistorySync(from string, zone *time.Location) {
	days := uint32(375)
	if t, err := time.ParseInLocation(time.DateOnly, from, zone); err == nil {
		diff := int(time.Since(t).Hours()/24) + 14
		if diff < 30 {
			diff = 30
		} else if diff > 3650 {
			diff = 3650
		}
		days = uint32(diff)
	}
	store.DeviceProps.RequireFullSync = new(true)
	if cfg := store.DeviceProps.HistorySyncConfig; cfg != nil {
		cfg.FullSyncDaysLimit = proto.Uint32(days)
		recent := days
		if recent > 90 {
			recent = 90
		}
		cfg.RecentSyncDaysLimit = proto.Uint32(recent)
		cfg.ThumbnailSyncDaysLimit = proto.Uint32(days)
		cfg.SupportCallLogHistory = new(false)
		cfg.SupportBotUserAgentChatHistory = new(false)
		cfg.SupportBizHostedMsg = new(false)
		cfg.SupportFbidBotChatHistory = new(false)
	}
}

func newSession(zone *time.Location, from string) *session {
	ctx, cancel := context.WithCancel(context.Background())
	s := &session{
		ctx: ctx, cancel: cancel, zone: zone, status: "connecting", from: from,
		fromUnix: parseDayStartUnix(from, zone), me: "Ben",
		chats: make(map[string]*chat), aliases: make(map[string]string), lids: make(map[string]string),
		names: make(map[string]string), saved: make(map[string]string), sources: make(map[string]source),
		histCh:       make(chan *waHistorySyncMsgBatch, 8),
		olderNotify:  make(map[string]chan struct{}),
		retryWaiters: make(map[types.MessageID]chan *events.MediaRetry),
	}
	go s.histWorker()
	return s
}
func problem(msg string) obj { return obj{"failure": msg} }

var phonePattern = regexp.MustCompile("^[1-9][0-9]{6,14}$")

func validDate(d string) bool { _, err := time.Parse(time.DateOnly, d); return err == nil }

func call(data []byte) (out []byte) {
	defer func() {
		if recover() != nil {
			out, _ = json.Marshal(problem("İşlem tamamlanamadı. Bağlantıyı kontrol et."))
		}
	}()
	var q command
	if json.Unmarshal(data, &q) != nil {
		return []byte("{}")
	}
	out, _ = json.Marshal(handle(q))
	return
}
func handle(q command) obj {
	current.Lock()
	s := current.s
	if q.Action == "connect" {
		defer current.Unlock()
		if !phonePattern.MatchString(q.Phone) || !validDate(q.From) {
			return problem("Ülke koduyla birlikte geçerli bir numara ve tarih gir.")
		}
		zone, err := time.LoadLocation(q.Zone)
		if err != nil || q.Zone == "" {
			zone = time.UTC
		}
		if s != nil {
			s.close()
		}
		current.s = nil
		configureHistorySync(q.From, zone)
		s = newSession(zone, q.From)
		// A unique SQLite memory database per link. No credentials on disk.
		db, err := sqlstore.New(s.ctx, "sqlite3", fmt.Sprintf("file:wa%d?mode=memory&cache=shared&_foreign_keys=on&_busy_timeout=5000", time.Now().UnixNano()), nil)
		if err != nil {
			s.cancel()
			return problem("Geçici oturum açılamadı.")
		}
		device, err := db.GetFirstDevice(s.ctx)
		if err != nil {
			s.cancel()
			db.Close()
			return problem("Cihaz hazırlanamadı.")
		}
		s.db = db
		s.client = whatsmeow.NewClient(device, nil)
		s.client.EnableAutoReconnect = true
		s.client.AutoTrustIdentity = true
		s.client.AddEventHandler(s.event)
		current.s = s
		go s.connect(q.Phone)
		return s.snapshot()
	}
	if q.Action == "disconnect" {
		defer current.Unlock()
		current.s = nil
		if s != nil && !s.close() {
			return obj{"status": "error", "error": "Yerel oturum kapandı. WhatsApp > Bağlı cihazlar bölümünden eşleşmeyi kaldır."}
		}
		return obj{"status": "idle"}
	}
	current.Unlock()
	if s == nil {
		if q.Action == "status" {
			return obj{"status": "idle"}
		}
		return problem("Önce WhatsApp’ı bağla.")
	}
	switch q.Action {
	case "status":
		return s.snapshot()
	case "avatar", "reaction":
		return s.media(q)
	case "search":
		return s.search(q)
	case "chats", "import":
		if !validDate(q.From) || !validDate(q.To) || q.From > q.To {
			return problem("Tarih aralığını kontrol et.")
		}
		return s.export(q)
	case "history-start":
		if !validDate(q.From) {
			return problem("Başlangıç tarihini kontrol et.")
		}
		s.Lock()
		if s.from != q.From {
			s.from = q.From
			s.fromUnix = parseDayStartUnix(q.From, s.zone)
			s.revision++
			if s.olderCancel != nil {
				s.olderCancel()
			}
		}
		s.Unlock()
	case "fetch-older":
		if !validDate(q.From) {
			return problem("Başlangıç tarihini kontrol et.")
		}
		s.Lock()
		if s.olderCancel == nil && s.status == "connected" {
			ctx, stop := context.WithCancel(s.ctx)
			s.olderCancel = stop
			s.olderAt = 0
			s.olderTotal = len(q.ChatIds)
			s.problem = ""
			go s.older(ctx, q)
		}
		s.Unlock()
	case "stop-older":
		s.Lock()
		if s.olderCancel != nil {
			s.stopping = true
			s.olderCancel()
		}
		s.Unlock()
	default:
		return problem("Geçersiz işlem.")
	}
	return s.snapshot()
}
func (s *session) close() bool {
	s.Lock()
	if s.contactTimer != nil {
		s.contactTimer.Stop()
	}
	s.Unlock()
	ok := true
	if s.client != nil && s.client.IsLoggedIn() {
		ctx, stop := context.WithTimeout(context.Background(), 6*time.Second)
		ok = s.client.Logout(ctx) == nil
		stop()
	}
	s.cancel()
	if s.client != nil {
		s.client.Disconnect()
	}
	if s.db != nil {
		s.db.Close()
	}
	return ok
}
func (s *session) fail(msg string) {
	s.Lock()
	defer s.Unlock()
	s.status = "error"
	s.code = ""
	s.codeAt = time.Time{}
	s.problem = msg
}
func (s *session) scheduleContactsLocked() {
	if s.contactTimer == nil {
		s.contactTimer = time.AfterFunc(750*time.Millisecond, s.contacts)
	} else {
		s.contactTimer.Reset(750 * time.Millisecond)
	}
}
func (s *session) connect(phone string) {
	qr, err := s.client.GetQRChannel(s.ctx)
	if err != nil || s.client.ConnectContext(s.ctx) != nil {
		s.fail("WhatsApp’a ulaşılamadı. İnterneti kontrol edip tekrar dene.")
		return
	}
	sent := false
	for item := range qr {
		if s.ctx.Err() != nil {
			return
		}
		switch item.Event {
		case "code":
			if sent {
				continue
			}
			sent = true
			ctx, cancel := context.WithTimeout(s.ctx, 25*time.Second)
			code, err := s.client.PairPhone(ctx, phone, true, whatsmeow.PairClientChrome, "Chrome (Linux)")
			cancel()
			if err != nil {
				s.fail("Kod alınamadı. Numarayı ve internet bağlantını kontrol et.")
				s.client.Disconnect()
				return
			}
			s.Lock()
			if s.status == "connecting" {
				s.code = code
				s.codeAt = time.Now()
				s.status = "qr"
			}
			s.Unlock()
		case "success":
			s.Lock()
			s.code = ""
			s.codeAt = time.Time{}
			if s.status == "qr" {
				s.status = "connecting"
			}
			s.Unlock()
			return
		case "error":
			s.fail("Eşleştirme reddedildi veya kod eşleşmedi. Yeni kod alıp tekrar dene.")
			return
		default:
			s.fail("Eşleştirme süresi doldu veya bağlantı koptu. Yeni kod alıp tekrar dene.")
			return
		}
	}
}
func (s *session) event(evt any) {
	if s.ctx.Err() != nil {
		return
	}
	switch v := evt.(type) {
	case *events.Connected:
		s.Lock()
		s.status = "connected"
		s.code = ""
		s.codeAt = time.Time{}
		s.problem = ""
		s.connected = time.Now()
		if n := clean(s.client.Store.PushName); n != "" {
			s.me = n
		}
		s.scheduleContactsLocked()
		s.Unlock()
	case *events.Disconnected:
		s.Lock()
		if s.status == "connected" {
			s.problem = "Bağlantı kesildi. Geçici bellekteki mesajları aktarabilirsin."
		}
		s.Unlock()
	case *events.LoggedOut, *events.ConnectFailure:
		s.fail("WhatsApp oturumu kapandı. Yeniden bağlan.")
	case *events.HistorySync:
		s.enqueueHistory(v.Data)
	case *events.Message:
		s.Lock()
		s.add(v)
		s.Unlock()
	case *events.AppStateSyncComplete, *events.Contact:
		// Initial address book sync can emit an event per contact.
		s.Lock()
		s.scheduleContactsLocked()
		s.Unlock()
	case *events.MediaRetry:
		s.Lock()
		ch := s.retryWaiters[v.MessageID]
		s.Unlock()
		if ch != nil {
			select {
			case ch <- v:
			default:
			}
		}
	}
}
func (s *session) snapshot() obj {
	s.Lock()
	defer s.Unlock()
	state := "waiting"
	if s.chunks > 0 || s.histPending > 0 {
		state = "syncing"
	}
	chatCount := 0
	for _, chat := range s.chats {
		if len(chat.messages) > 0 || chat.boundary != "" {
			chatCount++
		}
	}
	if s.histPending == 0 && chatCount > 0 && (time.Since(s.last) > 18*time.Second || (s.phase == "FULL" && s.progress >= 100)) {
		state = "complete"
	}
	info := s.problem
	if s.status == "connected" && chatCount == 0 && s.histPending == 0 && time.Since(s.connected) > 45*time.Second {
		info = "Henüz geçmiş gelmedi. WhatsApp’ı açık tut veya Dosya yükle’yi kullan."
	}
	phase := map[string]string{
		"INITIAL_BOOTSTRAP": "bootstrap", "RECENT": "recent", "FULL": "full",
		"PUSH_NAME": "names", "ON_DEMAND": "ondemand",
	}[s.phase]
	codeExpiresAt := int64(0)
	if s.code != "" && !s.codeAt.IsZero() {
		codeExpiresAt = s.codeAt.Add(150 * time.Second).UnixMilli()
	}
	return obj{"status": s.status, "pairCode": s.code, "codeExpiresAt": codeExpiresAt, "error": info, "revision": s.revision,
		"meName": s.me, "historyFrom": s.from, "earliestDate": s.since, "syncDone": state == "complete",
		"syncState": state, "syncProgress": s.progress, "syncPhase": phase, "syncChunks": s.chunks,
		"chatCount": chatCount, "totalSyncedMessages": s.total, "lastSyncChunkAt": s.last.UnixMilli(),
		"fetchingOlder": s.olderCancel != nil, "historyProgress": obj{"current": s.olderAt, "total": s.olderTotal, "stopping": s.stopping}}
}
