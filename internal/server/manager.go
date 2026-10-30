package server

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/logger"
)

type Status struct {
	Running        bool   `json:"running"`
	Port           int    `json:"port"`
	PendingChanges bool   `json:"pendingChanges"`
	Error          string `json:"error,omitempty"`
}

type Manager struct {
	mu        sync.Mutex
	srv       *http.Server
	listener  net.Listener
	cfg       *config.Config
	lastError string
	logger    *logger.Logger
}

func NewManager() *Manager { return &Manager{logger: logger.NewLogger()} }

func (m *Manager) Start(cfg *config.Config) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.srv != nil {
		return fmt.Errorf("server already running")
	}
	handler, err := NewMockRouter(cfg, m.logger)
	if err != nil {
		return err
	}
	listener, err := net.Listen("tcp", fmt.Sprintf(":%d", cfg.Server.Port))
	if err != nil {
		return fmt.Errorf("listen: %w", err)
	}
	srv := &http.Server{Handler: handler, Addr: listener.Addr().String()}
	m.srv, m.cfg, m.lastError = srv, config.Clone(cfg), ""
	m.listener = listener
	go m.serve(srv, listener)
	return nil
}

func (m *Manager) serve(srv *http.Server, listener net.Listener) {
	err := srv.Serve(listener)
	if err != nil && err != http.ErrServerClosed {
		_ = srv.Close()
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	// An older Serve goroutine must not clear a newly started server.
	if m.srv == srv {
		m.srv = nil
		m.listener = nil
		if err != nil && err != http.ErrServerClosed {
			m.lastError = err.Error()
		}
	}
}

func (m *Manager) Stop() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.srv == nil {
		return fmt.Errorf("server not running")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	err := m.srv.Shutdown(ctx)
	// Shutdown may run before Serve has registered the already-bound listener.
	if m.listener != nil {
		_ = m.listener.Close()
	}
	if err != nil {
		_ = m.srv.Close()
	}
	m.srv = nil
	m.listener = nil
	return err
}

func (m *Manager) IsRunning() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.srv != nil
}

func (m *Manager) Config() *config.Config {
	m.mu.Lock()
	defer m.mu.Unlock()
	return config.Clone(m.cfg)
}

func (m *Manager) Status(draft *config.Config) Status {
	m.mu.Lock()
	defer m.mu.Unlock()
	status := Status{Running: m.srv != nil, Port: draft.Server.Port, Error: m.lastError}
	if status.Running {
		status.Port = m.cfg.Server.Port
		current, currentErr := json.Marshal(draft)
		active, activeErr := json.Marshal(m.cfg)
		status.PendingChanges = currentErr != nil || activeErr != nil || !bytes.Equal(current, active)
	}
	return status
}

func (m *Manager) Logger() *logger.Logger { return m.logger }
