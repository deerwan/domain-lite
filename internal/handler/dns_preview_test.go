package handler

import (
	"strings"
	"testing"

	"domain-lite/internal/provider"
)

func TestRecordChanges(t *testing.T) {
	before := &provider.Record{ID: "1", Name: "www", Type: "A", Content: "1.1.1.1", TTL: 600, Proxied: boolPtr(false)}
	after := &provider.Record{ID: "1", Name: "www", Type: "A", Content: "2.2.2.2", TTL: 1200, Proxied: boolPtr(true)}
	changes := recordChanges(before, after)
	if len(changes) != 3 {
		t.Fatalf("expected content/ttl/proxied changes, got %+v", changes)
	}
	fields := map[string]bool{}
	for _, change := range changes {
		fields[change["field"].(string)] = true
	}
	for _, field := range []string{"content", "ttl", "proxied"} {
		if !fields[field] {
			t.Fatalf("missing change for %s: %+v", field, changes)
		}
	}
}

func TestRecordPreviewWarnings(t *testing.T) {
	records := []provider.Record{{ID: "1", Name: "www", Type: "A", Content: "1.1.1.1"}}
	after := &provider.Record{Name: "www", Type: "A", Content: "1.1.1.1"}
	warnings := recordPreviewWarnings("create", "", nil, after, records, "example.com")
	if len(warnings) == 0 || !strings.Contains(warnings[0], "完全相同") {
		t.Fatalf("expected duplicate warning, got %+v", warnings)
	}

	apex := &provider.Record{Name: "@", Type: "CNAME", Content: "target.example.com"}
	warnings = recordPreviewWarnings("create", "", nil, apex, nil, "example.com")
	if len(warnings) == 0 || !strings.Contains(warnings[0], "CNAME") {
		t.Fatalf("expected CNAME apex warning, got %+v", warnings)
	}
}

func boolPtr(value bool) *bool {
	return &value
}
