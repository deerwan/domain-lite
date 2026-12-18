package main

import (
	"context"
	cryptorand "crypto/rand"
	"encoding/base64"
	"fmt"
	"log"
	"os"

	"domain-lite/internal/config"
	appcrypto "domain-lite/internal/crypto"
	"domain-lite/internal/handler"
	"domain-lite/internal/keystore"
	"domain-lite/internal/model"
	"domain-lite/internal/router"
	"domain-lite/internal/store"

	"golang.org/x/crypto/bcrypt"
)

func main() {
	cfg := config.Load()
	if len(os.Args) > 1 {
		switch os.Args[1] {
		case "reset-password":
			resetPassword(cfg)
			return
		case "help", "-h", "--help":
			fmt.Println("Usage: domain-lite [reset-password]")
			return
		default:
			log.Fatalf("unknown command %q; use --help", os.Args[1])
		}
	}

	masterKey, keyCreated, err := keystore.LoadOrCreate(cfg.DBPath, cfg.MasterKeyPath)
	if err != nil {
		log.Fatal(err)
	}
	cfg.JWTSecret, cfg.EncryptionKey = appcrypto.DeriveKeys(masterKey)
	if keyCreated {
		log.Printf("generated persistent application key at %s; include this file in backups", cfg.MasterKeyPath)
	}

	db := store.Init(cfg.DBPath)
	initialized, err := store.HasUsers(db)
	if err != nil {
		log.Fatalf("check initial setup: %v", err)
	}
	setupToken := ""
	if !initialized {
		setupToken, err = handler.NewBootstrapToken()
		if err != nil {
			log.Fatalf("generate initial setup token: %v", err)
		}
		log.Printf("initial setup token (one-time; enter it on the setup page): %s", setupToken)
	}
	domainH := handler.NewDomainHandler(cfg, db)
	r := router.New(cfg, db, setupToken, domainH)

	// 后台定时同步 WHOIS 并发送临期提醒（不阻塞主服务）。
	go domainH.ScheduleSync(context.Background())

	addr := ":" + cfg.Port
	log.Printf("domain-lite listening on %s", addr)
	if err := r.Run(addr); err != nil {
		log.Fatal(err)
	}
}

func resetPassword(cfg *config.Config) {
	db := store.Init(cfg.DBPath)
	var user model.User
	if err := db.Where("role = ?", "admin").Order("id").First(&user).Error; err != nil {
		log.Fatalf("find administrator: %v", err)
	}
	bytes := make([]byte, 24)
	if _, err := cryptorand.Read(bytes); err != nil {
		log.Fatalf("generate password: %v", err)
	}
	password := base64.RawURLEncoding.EncodeToString(bytes)
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		log.Fatalf("hash password: %v", err)
	}
	if err := db.Model(&user).Updates(map[string]any{
		"password_hash": string(hash),
		"token_version": user.TokenVersion + 1,
	}).Error; err != nil {
		log.Fatalf("save password: %v", err)
	}
	fmt.Printf("Administrator: %s\nNew password: %s\n", user.Username, password)
}
