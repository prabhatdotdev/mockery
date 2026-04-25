package server

import (
	"context"
	"fmt"
	"net/http"
	"sync"
	"time"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/logger"
)

type Manager struct {
	mu      sync.Mutex
	srv     *http.Server
	running bool
	cfg     *config.Config
	logger  *logger.Logger
}

func NewManager() *Manager {
	return &Manager{
		logger: logger.NewLogger(),
	}
}

func (m *Manager) Start(cfg *config.Config) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	if m.running {
		return fmt.Errorf("server already running")
	}

	m.cfg = cfg
	handler := NewMockRouter(cfg, m.logger)
	addr := fmt.Sprintf(":%d", cfg.Server.Port)

	m.srv = &http.Server{
		Addr:    addr,
		Handler: handler,
	}
	m.running = true

	go func() {
		if err := m.srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			fmt.Printf("server error: %v\n", err)
		}
	}()

	return nil
}

func (m *Manager) Stop() error {
	m.mu.Lock()
	defer m.mu.Unlock()

	if !m.running {
		return fmt.Errorf("server not running")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	err := m.srv.Shutdown(ctx)
	m.running = false
	m.srv = nil
	return err
}

func (m *Manager) IsRunning() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.running
}

func (m *Manager) Config() *config.Config {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.cfg
}

func (m *Manager) Logger() *logger.Logger {
	return m.logger
}
