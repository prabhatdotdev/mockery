package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/prabhatdotdev/mockery/internal/config"
	"github.com/prabhatdotdev/mockery/internal/logger"
	"github.com/prabhatdotdev/mockery/internal/server"
	"github.com/spf13/cobra"
)

func serveCmd() *cobra.Command {
	var configFlag string
	var portFlag int

	cmd := &cobra.Command{
		Use:   "serve",
		Short: "Run mock server from a YAML config file",
		RunE: func(cmd *cobra.Command, args []string) error {
			cfg, err := config.Load(configFlag)
			if err != nil {
				return fmt.Errorf("load config: %w", err)
			}

			if cmd.Flags().Changed("port") {
				cfg.Server.Port = portFlag
			}

			handler, err := server.NewMockRouter(cfg, logger.NewLogger())
			if err != nil {
				return fmt.Errorf("validate config: %w", err)
			}
			addr := fmt.Sprintf(":%d", cfg.Server.Port)
			srv := &http.Server{
				Addr:    addr,
				Handler: handler,
			}

			listener, err := net.Listen("tcp", addr)
			if err != nil {
				return fmt.Errorf("listen: %w", err)
			}
			go func() {
				log.Printf("mockery serving on %s", addr)
				if err := srv.Serve(listener); err != nil && err != http.ErrServerClosed {
					log.Fatalf("server error: %v", err)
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

	cmd.Flags().StringVarP(&configFlag, "config", "c", "", "path to yaml file (required)")
	cmd.Flags().IntVarP(&portFlag, "port", "p", 0, "override server port")
	cmd.MarkFlagRequired("config")

	return cmd
}
