package keystore

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

// LoadOrCreate loads the persistent application master key. JWT_SECRET remains
// accepted as a one-time migration input for installations created by older
// versions. The returned bool reports whether this call created the key file.
// The database and key file must live on persistent storage.
func LoadOrCreate(dbPath, keyPath, legacySecret string) (string, bool, error) {
	if key, err := readKey(keyPath); err == nil {
		if legacySecret != "" && legacySecret != key {
			return "", false, fmt.Errorf("JWT_SECRET conflicts with the persisted application key at %s; remove JWT_SECRET or restore the matching key", keyPath)
		}
		return key, false, nil
	} else if !errors.Is(err, os.ErrNotExist) {
		return "", false, fmt.Errorf("read application key: %w", err)
	}

	if databaseExists(dbPath) && legacySecret == "" {
		return "", false, fmt.Errorf("database exists but application key %s is missing; restore the key file or temporarily provide the previous JWT_SECRET to migrate this installation", keyPath)
	}

	key := legacySecret
	if key == "" {
		buf := make([]byte, 32)
		if _, err := io.ReadFull(rand.Reader, buf); err != nil {
			return "", false, fmt.Errorf("generate application key: %w", err)
		}
		key = hex.EncodeToString(buf)
	}
	if err := persistKey(keyPath, key); err != nil {
		if errors.Is(err, os.ErrExist) {
			stored, readErr := readKey(keyPath)
			if readErr != nil {
				return "", false, fmt.Errorf("read concurrently created application key: %w", readErr)
			}
			if legacySecret != "" && legacySecret != stored {
				return "", false, fmt.Errorf("JWT_SECRET conflicts with the concurrently created application key at %s", keyPath)
			}
			return stored, false, nil
		}
		return "", false, err
	}
	return key, true, nil
}

func readKey(path string) (string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return "", err
	}
	key := strings.TrimSpace(string(data))
	if key == "" {
		return "", fmt.Errorf("application key file %s is empty", path)
	}
	if err := os.Chmod(path, 0o600); err != nil {
		return "", fmt.Errorf("secure application key permissions: %w", err)
	}
	return key, nil
}

func persistKey(path, key string) error {
	dir := filepath.Dir(path)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return fmt.Errorf("create application key directory: %w", err)
	}
	f, err := os.CreateTemp(dir, ".domain-lite-key-*")
	if err != nil {
		return err
	}
	tmpPath := f.Name()
	defer os.Remove(tmpPath)
	if err := f.Chmod(0o600); err != nil {
		f.Close()
		return fmt.Errorf("secure temporary application key: %w", err)
	}
	if _, err := f.WriteString(key + "\n"); err != nil {
		f.Close()
		return fmt.Errorf("write application key: %w", err)
	}
	if err := f.Sync(); err != nil {
		f.Close()
		return fmt.Errorf("sync application key: %w", err)
	}
	if err := f.Close(); err != nil {
		return fmt.Errorf("close application key: %w", err)
	}
	if err := os.Link(tmpPath, path); err != nil {
		return err
	}
	return nil
}

func databaseExists(path string) bool {
	if path == "" || path == ":memory:" || strings.Contains(path, "mode=memory") {
		return false
	}
	if strings.HasPrefix(path, "file:") {
		path = strings.TrimPrefix(path, "file:")
		if i := strings.IndexByte(path, '?'); i >= 0 {
			path = path[:i]
		}
	}
	info, err := os.Stat(path)
	return err == nil && info.Size() > 0
}
