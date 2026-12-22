package places

import (
	"sync"
	"time"
)

// Cache menyimpan respons Overpass di memori dengan masa berlaku.
// Isinya hilang saat server restart; untuk skala app ini itu tidak masalah.
//
// Setelah masa berlaku (ttl) habis, entri masih disimpan selama staleFor sebagai
// cadangan: GetStale mengembalikannya saat semua server Overpass gagal.
type Cache struct {
	mu         sync.Mutex
	ttl        time.Duration
	staleFor   time.Duration
	maxEntries int
	entries    map[string]cacheEntry
	now        func() time.Time
}

type cacheEntry struct {
	body       []byte
	savedAt    time.Time
	expiresAt  time.Time
	staleUntil time.Time
}

// NewCache membuat cache. staleFor 0 berarti entri dibuang begitu masa berlakunya habis.
func NewCache(ttl, staleFor time.Duration, maxEntries int) *Cache {
	return &Cache{
		ttl:        ttl,
		staleFor:   staleFor,
		maxEntries: maxEntries,
		entries:    make(map[string]cacheEntry),
		now:        time.Now,
	}
}

// Get mengembalikan entri yang masih berlaku.
func (c *Cache) Get(key string) ([]byte, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()

	entry, ok := c.lookupLocked(key)
	if !ok || c.now().After(entry.expiresAt) {
		return nil, false
	}
	return entry.body, true
}

// GetStale mengembalikan entri meskipun masa berlakunya sudah habis, selama masih
// dalam jangka staleFor, beserta waktu entri itu disimpan.
func (c *Cache) GetStale(key string) ([]byte, time.Time, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()

	entry, ok := c.lookupLocked(key)
	if !ok {
		return nil, time.Time{}, false
	}
	return entry.body, entry.savedAt, true
}

// lookupLocked mencari entri dan membuangnya jika sudah lewat jangka cadangan.
func (c *Cache) lookupLocked(key string) (cacheEntry, bool) {
	entry, ok := c.entries[key]
	if !ok {
		return cacheEntry{}, false
	}
	if c.now().After(entry.staleUntil) {
		delete(c.entries, key)
		return cacheEntry{}, false
	}
	return entry, true
}

func (c *Cache) Set(key string, body []byte) {
	c.mu.Lock()
	defer c.mu.Unlock()

	if _, exists := c.entries[key]; !exists && len(c.entries) >= c.maxEntries {
		c.evictLocked()
	}
	now := c.now()
	expiresAt := now.Add(c.ttl)
	c.entries[key] = cacheEntry{body: body, savedAt: now, expiresAt: expiresAt, staleUntil: expiresAt.Add(c.staleFor)}
}

// evictLocked membuang entri yang sudah lewat jangka cadangan; jika masih penuh,
// buang entri yang paling lama disimpan.
func (c *Cache) evictLocked() {
	now := c.now()
	var oldestKey string
	var oldest time.Time
	for key, entry := range c.entries {
		if now.After(entry.staleUntil) {
			delete(c.entries, key)
			continue
		}
		if oldestKey == "" || entry.savedAt.Before(oldest) {
			oldestKey, oldest = key, entry.savedAt
		}
	}
	if len(c.entries) >= c.maxEntries && oldestKey != "" {
		delete(c.entries, oldestKey)
	}
}
