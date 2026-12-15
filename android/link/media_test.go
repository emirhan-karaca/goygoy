package main

import (
	"fmt"
	"testing"
)

func TestPreviewUsesActualSize(t *testing.T) {
	gif := make([]byte, maxReactionBytes+1)
	copy(gif, "GIF89a")
	if got := detectReactionMime(gif[:maxReactionBytes], ""); got != "image/gif" {
		t.Fatalf("valid GIF at limit rejected: %q", got)
	}
	if got := detectReactionMime(gif, "image/gif"); got != "" {
		t.Fatalf("oversized preview accepted: %q", got)
	}
}

func TestPreviewCacheBudget(t *testing.T) {
	s := testSession(t)
	for i := 0; i < maxMediaCacheSize+1; i++ {
		s.cacheMedia(fmt.Sprint(i), "image/gif", []byte("GIF89a"))
	}
	if len(s.mediaCache) != maxMediaCacheSize || s.mediaCache[len(s.mediaCache)-1].id != "1" {
		t.Fatal("older previews should leave the cache first")
	}
	s.cacheMedia("1", "image/webp", []byte("new"))
	hit := s.media(command{Action: "reaction", ID: "1"})
	if hit["mime"] != "image/webp" || string(hit["data"].([]byte)) != "new" || len(s.mediaCache) != maxMediaCacheSize {
		t.Fatalf("duplicate cache entry or stale preview: %v", hit)
	}
	for i := 0; i < 3; i++ {
		s.cacheMedia(fmt.Sprint(i), "video/mp4", make([]byte, 6, maxReactionBytes))
	}
	if len(s.mediaCache) != 2 || s.mediaCache[0].id != "2" || s.mediaCache[1].id != "1" {
		t.Fatal("cache should count backing arrays and keep the newest previews")
	}
}
