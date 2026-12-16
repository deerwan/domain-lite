package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
)

// DeriveKeys derives purpose-specific secrets from the persistent master key.
func DeriveKeys(master string) (jwtKey, encryptionKey string) {
	derive := func(purpose string) string {
		mac := hmac.New(sha256.New, []byte(master))
		_, _ = mac.Write([]byte(purpose))
		return hex.EncodeToString(mac.Sum(nil))
	}
	return derive("domain-lite/jwt-signing/v1"), derive("domain-lite/data-encryption/v1")
}

// key derives the AES-256 key from an application encryption secret.
func key(secret string) [32]byte {
	return sha256.Sum256([]byte(secret))
}

// Encrypt AES-256-GCM 加密，返回 hex 字符串（含 nonce 前缀）。
func Encrypt(plain, secret string) (string, error) {
	k := key(secret)
	block, err := aes.NewCipher(k[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}
	ct := gcm.Seal(nonce, nonce, []byte(plain), nil)
	return hex.EncodeToString(ct), nil
}

// Decrypt 解密 Encrypt 产生的密文。
func Decrypt(enc, secret string) (string, error) {
	data, err := hex.DecodeString(enc)
	if err != nil {
		return "", err
	}
	k := key(secret)
	block, err := aes.NewCipher(k[:])
	if err != nil {
		return "", err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}
	ns := gcm.NonceSize()
	if len(data) < ns {
		return "", errors.New("ciphertext too short")
	}
	nonce, ct := data[:ns], data[ns:]
	plain, err := gcm.Open(nil, nonce, ct, nil)
	if err != nil {
		return "", err
	}
	return string(plain), nil
}

// DecryptWithLegacy supports the previous release, which encrypted values
// directly with SHA-256(master key). The boolean reports use of that format.
func DecryptWithLegacy(enc, encryptionKey, legacyMasterKey string) (string, bool, error) {
	plain, err := Decrypt(enc, encryptionKey)
	if err == nil {
		return plain, false, nil
	}
	if legacyMasterKey == "" || legacyMasterKey == encryptionKey {
		return "", false, err
	}
	legacyPlain, legacyErr := Decrypt(enc, legacyMasterKey)
	if legacyErr != nil {
		return "", false, err
	}
	return legacyPlain, true, nil
}
