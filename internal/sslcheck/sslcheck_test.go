package sslcheck

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strconv"
	"testing"
)

func TestCheckDomain(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	}))
	defer srv.Close()

	u, err := url.Parse(srv.URL)
	if err != nil {
		t.Fatal(err)
	}
	port, err := strconv.Atoi(u.Port())
	if err != nil {
		t.Fatal(err)
	}

	info := CheckDomain(context.Background(), u.Hostname(), port)
	if info.Error != "" {
		t.Fatalf("unexpected check error: %s", info.Error)
	}
	if info.ExpireAt == nil {
		t.Fatal("expected certificate expiry")
	}
	if info.Issuer == "" {
		t.Fatal("expected certificate issuer")
	}
	if info.CheckedAt.IsZero() {
		t.Fatal("expected check time")
	}
}

func TestCheckDomainEmpty(t *testing.T) {
	info := CheckDomain(context.Background(), "", DefaultPort)
	if info.Error == "" {
		t.Fatal("expected error for empty domain")
	}
}
