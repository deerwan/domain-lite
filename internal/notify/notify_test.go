package notify

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestTelegramBusinessFailure(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":false,"description":"chat not found"}`))
	}))
	defer srv.Close()

	err := Send(Config{
		Enabled:    true,
		Type:       "telegram",
		WebhookURL: srv.URL,
		ChatID:     "123",
	}, "title", []string{"line"})
	if err == nil || !strings.Contains(err.Error(), "telegram") {
		t.Fatalf("expected telegram business error, got %v", err)
	}
}

func TestWebhookURLErrorIsRedacted(t *testing.T) {
	secret := "very-secret-webhook-token"
	err := Send(Config{
		Enabled:    true,
		Type:       "generic",
		WebhookURL: "http://127.0.0.1:1/" + secret,
	}, "title", []string{"line"})
	if err == nil {
		t.Fatal("expected network error")
	}
	if strings.Contains(err.Error(), secret) {
		t.Fatalf("error leaked webhook secret: %v", err)
	}
}

func TestEmailRequiresSMTPConfig(t *testing.T) {
	err := Send(Config{
		Enabled: true,
		Type:    "email",
		EmailTo: "test@example.com",
	}, "title", []string{"line"})
	if err == nil || !strings.Contains(err.Error(), "SMTP_HOST") {
		t.Fatalf("expected SMTP configuration error, got %v", err)
	}
}

func TestDingTalkPayload(t *testing.T) {
	var body string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		data, _ := io.ReadAll(r.Body)
		body = string(data)
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"errcode":0,"errmsg":"ok"}`))
	}))
	defer srv.Close()

	err := Send(Config{
		Enabled:    true,
		Type:       "dingtalk",
		WebhookURL: srv.URL,
	}, "title", []string{"line"})
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(body, `"msgtype":"text"`) || !strings.Contains(body, "title") {
		t.Fatalf("unexpected dingtalk payload: %s", body)
	}
}

func TestDingTalkBusinessFailure(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"errcode":310000,"errmsg":"keywords not in content"}`))
	}))
	defer srv.Close()

	err := Send(Config{
		Enabled:    true,
		Type:       "dingtalk",
		WebhookURL: srv.URL,
	}, "title", []string{"line"})
	if err == nil || !strings.Contains(err.Error(), "dingtalk") {
		t.Fatalf("expected dingtalk business error, got %v", err)
	}
}
