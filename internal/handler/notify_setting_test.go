package handler

import (
	"strings"
	"testing"

	"domain-lite/internal/config"
	"domain-lite/internal/notify"
)

func TestEmailConfigEncryptRoundTrip(t *testing.T) {
	key := "test-encryption-key"
	want := notify.SMTPConfig{
		Host:     "smtp.example.com",
		Port:     465,
		Username: "user@example.com",
		Password: "smtp-password",
		From:     "noreply@example.com",
		TLS:      "ssl",
	}
	enc, err := encryptEmailConfig(want, key)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(enc, want.Password) || strings.Contains(enc, want.Host) {
		t.Fatal("encrypted email config contains plaintext")
	}
	got, err := decryptEmailConfig(enc, key)
	if err != nil {
		t.Fatal(err)
	}
	if got != want {
		t.Fatalf("round trip mismatch: got %+v want %+v", got, want)
	}
}

func TestMergeEmailConfig(t *testing.T) {
	base := notify.SMTPConfig{
		Host:     "smtp.env",
		Port:     587,
		Username: "env-user",
		Password: "env-pass",
		From:     "env@example.com",
		TLS:      "starttls",
	}
	override := notify.SMTPConfig{Host: "smtp.web", Port: 465, TLS: "SSL"}
	got := mergeEmailConfig(base, override)
	if got.Host != "smtp.web" || got.Port != 465 || got.TLS != "SSL" {
		t.Fatalf("unexpected merge result: %+v", got)
	}
	if got.Password != "env-pass" || got.Username != "env-user" {
		t.Fatalf("merge unexpectedly cleared credentials: %+v", got)
	}
}

func TestApplySMTPFallback(t *testing.T) {
	appCfg := &config.Config{
		SMTPHost:     "smtp.env",
		SMTPPort:     587,
		SMTPUsername: "env-user",
		SMTPPassword: "env-pass",
		SMTPFrom:     "env@example.com",
		SMTPTLS:      "starttls",
	}
	cfg := &notify.Config{SMTPHost: "smtp.web", SMTPPort: 465}
	applySMTPConfig(cfg, appCfg)
	if cfg.SMTPHost != "smtp.web" || cfg.SMTPPort != 465 {
		t.Fatalf("web config should win: %+v", cfg)
	}
	if cfg.SMTPUsername != "env-user" || cfg.SMTPPassword != "env-pass" {
		t.Fatalf("missing fields should fall back to env: %+v", cfg)
	}
}
