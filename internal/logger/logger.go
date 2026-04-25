package logger

import (
	"sync"
	"time"

	"github.com/google/uuid"
)

type LogEntry struct {
	ID          string            `json:"id"`
	Timestamp   time.Time         `json:"timestamp"`
	Method      string            `json:"method"`
	Path        string            `json:"path"`
	Status      int               `json:"status"`
	MatchedCase string            `json:"matchedCase"`
	Latency     int64             `json:"latency"`
	QueryParams map[string]string `json:"queryParams"`
	ReqHeaders  map[string]string `json:"reqHeaders"`
}

type Logger struct {
	mu      sync.RWMutex
	entries []LogEntry
	maxSize int
}

func NewLogger() *Logger {
	return &Logger{
		entries: make([]LogEntry, 0),
		maxSize: 500,
	}
}

func (l *Logger) Add(entry LogEntry) {
	if entry.ID == "" {
		entry.ID = uuid.New().String()
	}

	l.mu.Lock()
	defer l.mu.Unlock()

	l.entries = append([]LogEntry{entry}, l.entries...)
	if len(l.entries) > l.maxSize {
		l.entries = l.entries[:l.maxSize]
	}
}

func (l *Logger) Entries() []LogEntry {
	l.mu.RLock()
	defer l.mu.RUnlock()

	out := make([]LogEntry, len(l.entries))
	copy(out, l.entries)
	return out
}

func (l *Logger) Clear() {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.entries = make([]LogEntry, 0)
}
