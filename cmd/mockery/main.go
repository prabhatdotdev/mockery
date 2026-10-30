package main

import (
	"log"

	"github.com/spf13/cobra"
)

var Version = "v0.2.0"

func main() {
	rootCmd := &cobra.Command{
		Use:     "mockery",
		Short:   "Mock REST server",
		Version: Version,
	}
	rootCmd.AddCommand(serveCmd(), uiCmd())
	if err := rootCmd.Execute(); err != nil {
		log.Fatal(err)
	}
}
