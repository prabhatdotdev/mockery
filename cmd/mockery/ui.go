package main

import (
	"context"
	"fmt"
	"log"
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
	"github.com/go-chi/cors"
	"github.com/spf13/cobra"

	"github.com/prabhatdotdev/mockery/internal/api"
	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/server"
	"github.com/prabhatdotdev/mockery/internal/web"
)

func uiCmd() *cobra.Command {
	var portFlag int
	var configFlag string

	cmd := &cobra.Command{
		Use:   "ui",
		Short: "Start the mockery UI in your browser",
		RunE: func(cmd *cobra.Command, args []string) error {
			mgr := server.NewManager()

			if configFlag != "" {
				cfg, err := config.Load(configFlag)
				if err != nil {
					return fmt.Errorf("load config: %w", err)
				}
				api.SetConfig(cfg)
			}

			apiRouter := api.NewAPIRouter(mgr)
			spaHandler := web.SPAHandler()

			r := chi.NewRouter()
			r.Use(middleware.Recoverer)
			r.Use(middleware.Logger)
			r.Use(cors.AllowAll().Handler)

			r.Handle("/*", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if strings.HasPrefix(r.URL.Path, "/api/") {
					apiRouter.ServeHTTP(w, r)
				} else {
					spaHandler.ServeHTTP(w, r)
				}
			}))

			addr := fmt.Sprintf(":%d", portFlag)
			srv := &http.Server{
				Addr:    addr,
				Handler: r,
			}

			go func() {
				url := fmt.Sprintf("http://localhost%s", addr)
				log.Printf("mockery UI running at %s", url)
				openBrowser(url)
				if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
					log.Fatalf("ui server error: %v", err)
				}
			}()

			ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
			defer stop()
			<-ctx.Done()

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
