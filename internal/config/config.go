package config

import (
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Config 保存运行期配置；用户可配置项来自环境变量，应用密钥由持久化密钥文件提供。
type Config struct {
	Port          string
	JWTSecret     string // 从 MasterKey 派生，用于 JWT 签名
	EncryptionKey string // 从 MasterKey 派生，用于凭据加密
	MasterKeyPath string
	DBPath        string
	TokenTTL      time.Duration
	// 定时同步与临期通知
	SyncIntervalMin  int    // 自动同步 WHOIS 的周期（分钟），默认 720（12h）
	NotifyEnabled    bool   // 是否启用临期 Webhook 提醒
	NotifyType       string // feishu | wecom | telegram | generic
	NotifyWebhookURL string // Webhook 地址
	NotifyChatID     string // telegram 需要
	NotifyThreshold  int    // 剩余天数 <= 该值则提醒，默认 30

	// 邮件通知 SMTP（密码仅来自环境变量）
	SMTPHost     string
	SMTPPort     int
	SMTPUsername string
	SMTPPassword string
	SMTPFrom     string
	SMTPTLS      string
}

func Load() *Config {
	ttlMin := getenvInt("TOKEN_TTL_MINUTES", 7*24*60)
	dbPath := getenv("DB_PATH", "data/domain-lite.db")
	keyPath := getenv("APP_KEY_PATH", filepath.Join(filepath.Dir(dbPath), ".domain-lite.key"))
	c := &Config{
		Port:          getenv("PORT", "8080"),
		MasterKeyPath: keyPath,
		DBPath:        dbPath,
		TokenTTL:      time.Duration(ttlMin) * time.Minute,
		// 定时同步与临期通知（均可通过环境变量覆盖）
		SyncIntervalMin:  getenvInt("SYNC_INTERVAL_MIN", 720),
		NotifyEnabled:    getenvBool("NOTIFY_ENABLED", false),
		NotifyType:       getenv("NOTIFY_TYPE", "feishu"),
		NotifyWebhookURL: getenv("NOTIFY_WEBHOOK_URL", ""),
		NotifyChatID:     getenv("NOTIFY_CHAT_ID", ""),
		NotifyThreshold:  getenvInt("NOTIFY_THRESHOLD_DAYS", 30),
		SMTPHost:         getenv("SMTP_HOST", ""),
		SMTPPort:         getenvInt("SMTP_PORT", 587),
		SMTPUsername:     getenv("SMTP_USERNAME", ""),
		SMTPPassword:     os.Getenv("SMTP_PASSWORD"),
		SMTPFrom:         getenv("SMTP_FROM", ""),
		SMTPTLS:          getenv("SMTP_TLS", "starttls"),
	}

	return c
}

func getenv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func getenvInt(key string, def int) int {
	if v := os.Getenv(key); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return def
}

func getenvBool(key string, def bool) bool {
	if v := os.Getenv(key); v != "" {
		return strings.EqualFold(v, "true") || v == "1"
	}
	return def
}
