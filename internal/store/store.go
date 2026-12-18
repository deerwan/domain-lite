package store

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"domain-lite/internal/crypto"
	"domain-lite/internal/model"

	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Init 打开（或创建）SQLite 数据库并执行自动迁移。
// 使用纯 Go 的 modernc/sqlite 驱动，无需 cgo，可静态编译进单二进制。
func Init(dbPath string) *gorm.DB {
	if dir := filepath.Dir(dbPath); dir != "" && dir != "." {
		if err := os.MkdirAll(dir, 0o755); err != nil {
			log.Fatalf("create db dir: %v", err)
		}
	}
	db, err := gorm.Open(sqlite.Open(withSQLitePragmas(dbPath)), &gorm.Config{
		Logger: logger.Default.LogMode(logger.Warn),
	})
	if err != nil {
		log.Fatalf("open db: %v", err)
	}
	// SQLite 同一时刻只允许一个写者。串行化连接可避免后台 WHOIS 并发同步
	// 与页面写入互相触发 SQLITE_BUSY；WAL + busy_timeout 作为额外兜底。
	if sqlDB, dberr := db.DB(); dberr == nil {
		sqlDB.SetMaxOpenConns(1)
		sqlDB.SetMaxIdleConns(1)
	}
	if err := db.AutoMigrate(&model.User{}, &model.DnsAccount{}, &model.Domain{}, &model.NotifySetting{}, &model.DnsRecordLog{}); err != nil {
		log.Fatalf("migrate: %v", err)
	}
	secureDatabaseFile(dbPath)
	return db
}

// withSQLitePragmas 为数据库连接追加 WAL 与 busy_timeout，降低并发写入时的锁冲突。
func withSQLitePragmas(dbPath string) string {
	if dbPath == "" || dbPath == ":memory:" || strings.Contains(dbPath, "mode=memory") {
		return dbPath
	}
	if strings.Contains(dbPath, "_pragma=") {
		return dbPath
	}
	sep := "?"
	if strings.Contains(dbPath, "?") {
		sep = "&"
	}
	return dbPath + sep + "_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)"
}

// secureDatabaseFile 将 SQLite 文件权限收紧到仅当前用户可读写，避免密码哈希与密文被同机其他用户读取。
func secureDatabaseFile(dbPath string) {
	if dbPath == "" || strings.HasPrefix(dbPath, "file:") || strings.Contains(dbPath, "mode=memory") {
		return
	}
	if err := os.Chmod(dbPath, 0o600); err != nil && !os.IsNotExist(err) {
		log.Printf("secure database file permissions: %v", err)
	}
}

// HasUsers reports whether initial administrator setup has completed.
func HasUsers(db *gorm.DB) (bool, error) {
	var count int64
	if err := db.Model(&model.User{}).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

// MigrateCredentials encrypts legacy plaintext access keys and re-encrypts
// values written by the previous release's direct JWT_SECRET derivation.
func MigrateCredentials(db *gorm.DB, encryptionKey, legacyMasterKey string) error {
	return db.Transaction(func(tx *gorm.DB) error {
		return migrateCredentials(tx, encryptionKey, legacyMasterKey)
	})
}

func migrateCredentials(db *gorm.DB, encryptionKey, legacyMasterKey string) error {
	var accounts []model.DnsAccount
	if err := db.Find(&accounts).Error; err != nil {
		return fmt.Errorf("load DNS accounts for credential migration: %w", err)
	}
	for _, account := range accounts {
		updates := map[string]any{}
		if account.AccessKeyEnc == "" && account.AccessKey != "" {
			enc, err := crypto.Encrypt(account.AccessKey, encryptionKey)
			if err != nil {
				return fmt.Errorf("encrypt access key for account %d: %w", account.ID, err)
			}
			updates["access_key_enc"] = enc
			updates["access_key"] = ""
		} else if account.AccessKey != "" {
			updates["access_key"] = ""
		}
		if account.SecretEnc != "" {
			plain, legacy, err := crypto.DecryptWithLegacy(account.SecretEnc, encryptionKey, legacyMasterKey)
			if err != nil {
				return fmt.Errorf("decrypt DNS secret for account %d: key mismatch or damaged data", account.ID)
			}
			if legacy {
				enc, err := crypto.Encrypt(plain, encryptionKey)
				if err != nil {
					return fmt.Errorf("re-encrypt DNS secret for account %d: %w", account.ID, err)
				}
				updates["secret_enc"] = enc
			}
		}
		if len(updates) > 0 {
			if err := db.Model(&account).Updates(updates).Error; err != nil {
				return fmt.Errorf("save migrated DNS account %d: %w", account.ID, err)
			}
		}
	}

	var settings []model.NotifySetting
	if err := db.Where("webhook_url_enc <> ''").Find(&settings).Error; err != nil {
		return fmt.Errorf("load notification credentials for migration: %w", err)
	}
	for _, setting := range settings {
		plain, legacy, err := crypto.DecryptWithLegacy(setting.WebhookURLEnc, encryptionKey, legacyMasterKey)
		if err != nil {
			return fmt.Errorf("decrypt webhook for user %d: key mismatch or damaged data", setting.UserID)
		}
		if legacy {
			enc, err := crypto.Encrypt(plain, encryptionKey)
			if err != nil {
				return fmt.Errorf("re-encrypt webhook for user %d: %w", setting.UserID, err)
			}
			if err := db.Model(&setting).Update("webhook_url_enc", enc).Error; err != nil {
				return fmt.Errorf("save migrated webhook for user %d: %w", setting.UserID, err)
			}
		}
	}
	return nil
}
