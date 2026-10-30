package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strings"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/spf13/cobra"

	"github.com/prabhatdotdev/mockery/internal/api"
	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/server"
	"github.com/prabhatdotdev/mockery/internal/web"
)

func uiCmd() *cobra.Command {
	var portFlag int
	var configFlag string
	var noOpenFlag bool

	cmd := &cobra.Command{
		Use:   "ui",
		Short: "Start the mockery UI in your browser",
		RunE: func(cmd *cobra.Command, args []string) error {
			if portFlag < 1 || portFlag > 65535 {
				return fmt.Errorf("UI port must be 1-65535")
			}
			mgr := server.NewManager()

			if configFlag != "" {
				cfg, err := config.Load(configFlag)
				if err != nil {
					return fmt.Errorf("load config: %w", err)
				}
				if err := api.SetConfig(cfg); err != nil {
					return err
				}
			}

			apiRouter := api.NewAPIRouter(mgr, portFlag)
			spaHandler := web.SPAHandler()

			r := chi.NewRouter()
			r.Use(middleware.Recoverer)
			r.Use(middleware.Logger)

			r.Handle("/*", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if strings.HasPrefix(r.URL.Path, "/api/") {
					apiRouter.ServeHTTP(w, r)
				} else {
					spaHandler.ServeHTTP(w, r)
				}
			}))

			addr := net.JoinHostPort("127.0.0.1", fmt.Sprint(portFlag))
			srv := &http.Server{
				Addr:    addr,
				Handler: r,
			}

			listener, err := net.Listen("tcp", addr)
			if err != nil {
				return fmt.Errorf("listen: %w", err)
			}
			go func() {
				url := "http://" + addr
				log.Printf("mockery UI running at %s", url)
				if !noOpenFlag {
					openBrowser(url)
				}
				if err := srv.Serve(listener); err != nil && err != http.ErrServerClosed {
					log.Fatalf("ui server error: %v", err)
				}
			}()

			ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
			defer stop()
			<-ctx.Done()
			if mgr.IsRunning() {
				_ = mgr.Stop()
			}

			shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			if err := srv.Shutdown(shutdownCtx); err != nil {
				log.Printf("shutdown error: %v", err)
			}
			return nil
		},
	}

	cmd.Flags().IntVarP(&portFlag, "port", "p", 4000, "config API port")
	cmd.Flags().StringVarP(&configFlag, "config", "c", "", "optional yaml to preload")
	cmd.Flags().BoolVar(&noOpenFlag, "no-open", false, "start without opening a browser")

	return cmd
}

func openBrowser(url string) {
	var cmd string
	var args []string
	switch runtime.GOOS {
	case "darwin":
		cmd = "open"
		args = []string{url}
	case "windows":
		cmd = "rundll32"
		args = []string{"url.dll,FileProtocolHandler", url}
	default:
		cmd = "xdg-open"
		args = []string{url}
	}
	if err := exec.Command(cmd, args...).Start(); err != nil {
		log.Printf("failed to open browser: %v", err)
	}
}
