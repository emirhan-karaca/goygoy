package main

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"

	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/proto/waMmsRetry"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

const (
	maxReactionCopies  = 4
	maxMediaCacheSize  = 16
	maxReactionBytes   = 16 << 20
	maxMediaCacheBytes = 32 << 20
	maxAnimationBytes  = 1 << 20
	animationMime      = "application/vnd.goygoy.sticker+json"
)

type mediaCopy struct {
	file     whatsmeow.DownloadableMessage
	rawURL   string
	info     types.MessageInfo
	mime     string
	size     uint64
	ts       int64
	isLottie bool
}

type source struct {
	copies    []mediaCopy
	thumb     []byte
	thumbMime string
	thumbTs   int64
}

type cachedMedia struct {
	id   string
	mime string
	data []byte
}

func (cp mediaCopy) hasPath() bool {
	if cp.file != nil && len(cp.file.GetDirectPath()) > 0 {
		return true
	}
	return extractDirectPath(cp.rawURL) != ""
}

func (src *source) addCopy(cp mediaCopy, thumb []byte, thumbMime string) {
	if len(thumb) <= maxReactionBytes && detectReactionMime(thumb, thumbMime) != "" && (len(src.thumb) == 0 || cp.ts >= src.thumbTs) {
		src.thumb = thumb
		src.thumbMime = thumbMime
		src.thumbTs = cp.ts
	}
	if cp.file == nil {
		return
	}
	replaced := false
	for i, existing := range src.copies {
		if cp.info.ID != "" && existing.info.ID == cp.info.ID {
			if !existing.hasPath() || (cp.hasPath() && (len(cp.file.GetMediaKey()) > 0 || len(existing.file.GetMediaKey()) == 0)) {
				src.copies[i] = cp
			}
			replaced = true
			break
		}
	}
	if !replaced {
		src.copies = append(src.copies, cp)
	}
	sort.SliceStable(src.copies, func(i, j int) bool {
		pi, pj := src.copies[i].hasPath(), src.copies[j].hasPath()
		if pi != pj {
			return pi
		}
		if src.copies[i].isLottie != src.copies[j].isLottie {
			return !src.copies[i].isLottie
		}
		return src.copies[i].ts > src.copies[j].ts
	})
	if len(src.copies) > maxReactionCopies {
		src.copies = src.copies[:maxReactionCopies]
	}
}

func extractDirectPath(rawURL string) string {
	rawURL = strings.TrimSpace(rawURL)
	if rawURL == "" {
		return ""
	}
	if strings.HasPrefix(rawURL, "/") {
		return rawURL
	}
	u, err := url.Parse(rawURL)
	if err != nil || u == nil {
		return ""
	}
	if u.Scheme != "" && u.Scheme != "https" {
		return ""
	}
	if host := strings.ToLower(u.Hostname()); host != "" {
		if !strings.HasSuffix(host, ".whatsapp.net") && !strings.HasSuffix(host, ".whatsapp.com") && !strings.HasSuffix(host, ".fbcdn.net") {
			return ""
		}
	}
	uri := u.RequestURI()
	if strings.HasPrefix(uri, "/") && len(uri) > 1 {
		return uri
	}
	return ""
}

func detectReactionMime(data []byte, fallback string) string {
	// A sender can omit the declared file length. Validate the bytes too,
	// before caching or serializing any preview (including CDN retries).
	if len(data) < 3 || len(data) > maxReactionBytes {
		return ""
	}
	if len(data) >= 12 && string(data[0:4]) == "RIFF" && string(data[8:12]) == "WEBP" {
		return "image/webp"
	}
	if len(data) >= 4 && string(data[0:4]) == "GIF8" {
		return "image/gif"
	}
	if len(data) >= 8 && string(data[4:8]) == "ftyp" {
		return "video/mp4"
	}
	if len(data) >= 4 && data[0] == 0x89 && data[1] == 'P' && data[2] == 'N' && data[3] == 'G' {
		return "image/png"
	}
	if data[0] == 0xFF && data[1] == 0xD8 && data[2] == 0xFF {
		return "image/jpeg"
	}
	detected := http.DetectContentType(data)
	switch detected {
	case "image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4":
		return detected
	}
	// Reject ZIP/JSON/Lottie payloads rather than mislabeling them as video/mp4.
	if fallback != "" && strings.HasPrefix(detected, "video/") {
		return fallback
	}
	return ""
}

// Only accept the primary vector animation. Never extract archive paths to
// disk or forward arbitrary ZIP/JSON data as a browser image.
func stickerAnimation(data []byte) []byte {
	if len(data) == 0 || len(data) > maxReactionBytes {
		return nil
	}
	if bytes.HasPrefix(data, []byte("PK\x03\x04")) {
		reader, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
		if err != nil || len(reader.File) > 64 {
			return nil
		}
		var animation []byte
		for _, file := range reader.File {
			if file.Name != "animation/animation.json" || file.UncompressedSize64 > maxAnimationBytes {
				continue
			}
			rc, err := file.Open()
			if err != nil {
				return nil
			}
			animation, err = io.ReadAll(io.LimitReader(rc, maxAnimationBytes+1))
			rc.Close()
			if err != nil {
				return nil
			}
			break
		}
		data = animation
	}
	if len(data) == 0 || len(data) > maxAnimationBytes || !json.Valid(data) {
		return nil
	}
	var header struct {
		W, H   int
		Layers []json.RawMessage
	}
	if json.Unmarshal(data, &header) != nil || header.W < 1 || header.W > 2048 ||
		header.H < 1 || header.H > 2048 || len(header.Layers) == 0 || len(header.Layers) > 256 {
		return nil
	}
	return data
}

func (s *session) preview(id string, cp mediaCopy, data []byte) obj {
	mime := detectReactionMime(data, cp.mime)
	if mime == "" && strings.HasPrefix(id, "sticker:") && (cp.isLottie || bytes.HasPrefix(data, []byte("PK\x03\x04"))) {
		if animation := stickerAnimation(data); animation != nil {
			data, mime = animation, animationMime
		}
	}
	if mime == "" {
		return nil
	}
	s.cacheMedia(id, mime, data)
	return obj{"mime": mime, "data": data}
}

func isRetryableMediaErr(err error) bool {
	if err == nil {
		return false
	}
	if errors.Is(err, whatsmeow.ErrMediaDownloadFailedWith403) ||
		errors.Is(err, whatsmeow.ErrMediaDownloadFailedWith404) ||
		errors.Is(err, whatsmeow.ErrMediaDownloadFailedWith410) ||
		errors.Is(err, whatsmeow.ErrNoURLPresent) {
		return true
	}
	msg := err.Error()
	return strings.Contains(msg, "403") || strings.Contains(msg, "404") || strings.Contains(msg, "410")
}

func (s *session) downloadCopy(ctx context.Context, cp mediaCopy, overridePath string) ([]byte, error) {
	if cp.file == nil || cp.size > maxReactionBytes || s.client == nil {
		return nil, errors.New("undownloadable")
	}
	if overridePath == "" && len(cp.file.GetDirectPath()) > 0 {
		return s.client.Download(ctx, cp.file)
	}
	directPath := overridePath
	if directPath == "" {
		directPath = extractDirectPath(cp.rawURL)
	}
	if !strings.HasPrefix(directPath, "/") {
		return nil, whatsmeow.ErrNoURLPresent
	}
	mediaType := whatsmeow.GetMediaType(cp.file)
	if mediaType == "" {
		return nil, whatsmeow.ErrUnknownMediaType
	}
	encSHA256 := cp.file.GetFileEncSHA256()
	fileSHA256 := cp.file.GetFileSHA256()
	mediaKey := cp.file.GetMediaKey()
	if encSHA256 == nil || bytes.Equal(encSHA256, fileSHA256) {
		encSHA256 = nil
		mediaKey = nil
	}
	return s.client.DownloadMediaWithPath(ctx, directPath, encSHA256, fileSHA256, mediaKey, mediaType, "", false)
}

func (s *session) retryDownloadCopy(ctx context.Context, cp mediaCopy) ([]byte, error) {
	if cp.file == nil || cp.size > maxReactionBytes || s.client == nil {
		return nil, errors.New("undownloadable")
	}
	mediaKey := cp.file.GetMediaKey()
	if cp.info.ID == "" || len(mediaKey) == 0 {
		return nil, errors.New("missing retry metadata")
	}
	ch := make(chan *events.MediaRetry, 1)
	s.Lock()
	if s.retryWaiters == nil {
		s.retryWaiters = map[types.MessageID]chan *events.MediaRetry{}
	}
	s.retryWaiters[cp.info.ID] = ch
	s.Unlock()
	defer func() {
		s.Lock()
		if s.retryWaiters[cp.info.ID] == ch {
			delete(s.retryWaiters, cp.info.ID)
		}
		s.Unlock()
	}()

	reqCtx, stopReq := context.WithTimeout(ctx, 5*time.Second)
	err := s.client.SendMediaRetryReceipt(reqCtx, &cp.info, mediaKey)
	stopReq()
	if err != nil {
		return nil, err
	}

	timer := time.NewTimer(5 * time.Second)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-timer.C:
		return nil, context.DeadlineExceeded
	case evt := <-ch:
		notif, err := whatsmeow.DecryptMediaRetryNotification(evt, mediaKey)
		if err != nil {
			return nil, err
		}
		if notif.GetResult() != waMmsRetry.MediaRetryNotification_SUCCESS || notif.GetDirectPath() == "" {
			return nil, whatsmeow.ErrMediaNotAvailableOnPhone
		}
		return s.downloadCopy(ctx, cp, notif.GetDirectPath())
	}
}

func (s *session) cacheMedia(id, mime string, data []byte) {
	if len(data) == 0 || len(data) > maxReactionBytes {
		return
	}
	s.Lock()
	defer s.Unlock()
	// Newest first. Budget for the backing arrays, including spare capacity.
	used := cap(data)
	if used > maxMediaCacheBytes {
		return
	}
	next := make([]cachedMedia, 1, maxMediaCacheSize)
	next[0] = cachedMedia{id: id, mime: mime, data: data}
	for _, entry := range s.mediaCache {
		if entry.id == id || used+cap(entry.data) > maxMediaCacheBytes {
			continue
		}
		next = append(next, entry)
		used += cap(entry.data)
		if len(next) == maxMediaCacheSize {
			break
		}
	}
	s.mediaCache = next
}

func (s *session) media(q command) obj {
	timeout := 7 * time.Second
	if q.Action == "reaction" {
		timeout = 16 * time.Second
	}
	ctx, stop := context.WithTimeout(s.ctx, timeout)
	defer stop()
	s.Lock()
	if q.Action == "reaction" {
		for _, hit := range s.mediaCache {
			if hit.id == q.ID {
				s.Unlock()
				return obj{"mime": hit.mime, "data": hit.data}
			}
		}
	}
	src, recorded := s.sources[q.ID]
	copies := append([]mediaCopy(nil), src.copies...)
	if recent, ok := s.recentStickers[q.ID]; recorded && ok {
		copies = append([]mediaCopy{recent}, copies...)
	}
	thumb := src.thumb
	thumbMime := src.thumbMime
	k := s.key(q.Jid)
	exists := s.chats[k] != nil
	var ids []string
	if exists {
		ids = append(ids, k)
		if lid := s.lids[k]; lid != "" {
			ids = append(ids, lid)
		}
	}
	s.Unlock()
	if q.Action == "reaction" {
		if s.client != nil && len(copies) > 0 {
			var retryCandidates []mediaCopy
			// Pass 1: try direct CDN download across newest stored copies.
			for _, cp := range copies {
				if ctx.Err() != nil {
					break
				}
				if cp.size > maxReactionBytes {
					continue
				}
				data, err := s.downloadCopy(ctx, cp, "")
				if err == nil && len(data) > 0 {
					if hit := s.preview(q.ID, cp, data); hit != nil {
						return hit
					}
					continue
				}
				if isRetryableMediaErr(err) && cp.info.ID != "" && len(cp.file.GetMediaKey()) > 0 && len(retryCandidates) < 2 {
					retryCandidates = append(retryCandidates, cp)
				}
			}
			// Pass 2: ask the user's phone to re-upload expired 403/404/410 CDN media.
			for _, cp := range retryCandidates {
				if ctx.Err() != nil {
					break
				}
				data, err := s.retryDownloadCopy(ctx, cp)
				if err == nil && len(data) > 0 {
					if hit := s.preview(q.ID, cp, data); hit != nil {
						return hit
					}
				}
			}
		}
		if len(thumb) > 0 {
			if tMime := detectReactionMime(thumb, thumbMime); tMime != "" {
				return obj{"mime": tMime, "data": thumb}
			}
		}
		return obj{}
	}
	client := http.Client{CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	for _, id := range ids {
		j, err := types.ParseJID(id)
		if err != nil {
			continue
		}
		for _, preview := range []bool{true, false} {
			p, err := s.client.GetProfilePictureInfo(ctx, j, &whatsmeow.GetProfilePictureParams{Preview: preview})
			if err != nil || p == nil {
				continue
			}
			req, err := http.NewRequestWithContext(ctx, "GET", p.URL, nil)
			if err != nil || req.URL.Scheme != "https" {
				continue
			}
			host := strings.ToLower(req.URL.Hostname())
			if !strings.HasSuffix(host, ".whatsapp.net") && !strings.HasSuffix(host, ".whatsapp.com") && !strings.HasSuffix(host, ".fbcdn.net") {
				continue
			}
			res, err := client.Do(req)
			if err != nil {
				continue
			}
			data, err := io.ReadAll(io.LimitReader(res.Body, 2<<20))
			res.Body.Close()
			if err == nil && res.StatusCode == 200 && len(data) > 0 && len(data) < 2<<20 {
				if mime := http.DetectContentType(data); mime == "image/jpeg" || mime == "image/png" || mime == "image/webp" {
					return obj{"mime": mime, "data": data}
				}
			}
		}
	}
	return obj{}
}
