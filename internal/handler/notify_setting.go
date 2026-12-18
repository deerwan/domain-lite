package handler

import (
	"encoding/json"
	"net/http"
	"strings"

	"domain-lite/internal/config"
	"domain-lite/internal/crypto"
	"domain-lite/internal/model"
	"domain-lite/internal/notify"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// NotifySettingHandler 管理每用户的通知与自动同步配置（前端可编辑，覆盖 env 默认值）。
type NotifySettingHandler struct {
	cfg *config.Config
	db  *gorm.DB
}

func NewNotifySettingHandler(cfg *config.Config, db *gorm.DB) *NotifySettingHandler {
	return &NotifySettingHandler{cfg: cfg, db: db}
}

type notifySettingReq struct {
	Enabled         bool   `json:"enabled"`
	Type            string `json:"type"`
	WebhookURL      string `json:"webhook_url"` // 空表示保留原值
	ChatID          string `json:"chat_id"`
	ThresholdDays   int    `json:"threshold_days"`
	SyncIntervalMin int    `json:"sync_interval_min"`

	EmailHost     string `json:"email_host"`
	EmailPort     int    `json:"email_port"`
	EmailUsername string `json:"email_username"`
	EmailPassword string `json:"email_password"` // 空表示保留原值
	EmailFrom     string `json:"email_from"`
	EmailTLS      string `json:"email_tls"`
}

// Get 返回当前用户的通知配置；若未设置过则返回 env 默认值，敏感字段脱敏。
func (h *NotifySettingHandler) Get(c *gin.Context) {
	uid, _ := c.Get("uid")
	emailCfg := h.envSMTPConfig()
	out := gin.H{
		"enabled":            h.cfg.NotifyEnabled,
		"type":               h.cfg.NotifyType,
		"chat_id":            h.cfg.NotifyChatID,
		"threshold_days":     h.cfg.NotifyThreshold,
		"sync_interval_min":  h.cfg.SyncIntervalMin,
		"has_webhook":        false,
		"webhook_masked":     "",
		"email_host":         emailCfg.Host,
		"email_port":         emailCfg.Port,
		"email_username":     emailCfg.Username,
		"email_from":         emailCfg.From,
		"email_tls":          emailCfg.TLS,
		"has_email_password": emailCfg.Password != "",
	}
	var s model.NotifySetting
	if err := h.db.Where("user_id = ?", uid).First(&s).Error; err == nil {
		out["enabled"] = s.Enabled
		out["type"] = s.Type
		out["chat_id"] = s.ChatID
		out["threshold_days"] = s.ThresholdDays
		out["sync_interval_min"] = s.SyncIntervalMin
		if s.WebhookURLEnc != "" {
			out["has_webhook"] = true
			if url, derr := crypto.Decrypt(s.WebhookURLEnc, h.cfg.EncryptionKey); derr == nil {
				out["webhook_masked"] = maskURL(url)
			}
		}
		emailCfg = h.effectiveEmailConfig(s)
		out["email_host"] = emailCfg.Host
		out["email_port"] = emailCfg.Port
		out["email_username"] = emailCfg.Username
		out["email_from"] = emailCfg.From
		out["email_tls"] = emailCfg.TLS
		out["has_email_password"] = emailCfg.Password != ""
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": out})
}

// Update 新增或更新当前用户的通知配置；webhook_url 传空表示沿用已保存的值。
func (h *NotifySettingHandler) Update(c *gin.Context) {
	uid, _ := c.Get("uid")
	var req notifySettingReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid params"})
		return
	}
	if req.Type == "" {
		req.Type = h.cfg.NotifyType
	}
	if req.ThresholdDays <= 0 {
		req.ThresholdDays = h.cfg.NotifyThreshold
	}
	if req.SyncIntervalMin <= 0 {
		req.SyncIntervalMin = h.cfg.SyncIntervalMin
	}

	var s model.NotifySetting
	if err := h.db.Where("user_id = ?", uid).First(&s).Error; err != nil {
		s = model.NotifySetting{UserID: uid.(uint)}
		if err := h.db.Create(&s).Error; err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "创建通知设置失败: " + err.Error()})
			return
		}
	}

	updates := map[string]any{
		"enabled":           req.Enabled,
		"type":              req.Type,
		"chat_id":           req.ChatID,
		"threshold_days":    req.ThresholdDays,
		"sync_interval_min": req.SyncIntervalMin,
	}
	if strings.TrimSpace(req.WebhookURL) != "" {
		enc, err := crypto.Encrypt(strings.TrimSpace(req.WebhookURL), h.cfg.EncryptionKey)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "encrypt failed"})
			return
		}
		updates["webhook_url_enc"] = enc
	}

	emailCfg := emailConfigFromReq(req)
	if s.EmailConfigEnc != "" {
		if old, derr := decryptEmailConfig(s.EmailConfigEnc, h.cfg.EncryptionKey); derr == nil {
			emailCfg = mergeEmailConfig(old, emailCfg)
		} else {
			emailCfg = mergeEmailConfig(notify.SMTPConfig{}, emailCfg)
		}
	} else {
		emailCfg = mergeEmailConfig(notify.SMTPConfig{}, emailCfg)
	}
	emailEnc, err := encryptEmailConfig(emailCfg, h.cfg.EncryptionKey)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "encrypt email config failed"})
		return
	}
	updates["email_config_enc"] = emailEnc

	if err := h.db.Model(&s).Updates(updates).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "保存通知设置失败: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok"})
}

// Test 使用当前保存或表单传入的配置发送一条测试消息。
func (h *NotifySettingHandler) Test(c *gin.Context) {
	uid, _ := c.Get("uid")
	var req notifySettingReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid params"})
		return
	}
	cfg := notify.Config{
		Enabled:       true,
		Type:          req.Type,
		WebhookURL:    strings.TrimSpace(req.WebhookURL),
		ChatID:        req.ChatID,
		EmailTo:       strings.TrimSpace(req.ChatID),
		ThresholdDays: req.ThresholdDays,
	}
	if cfg.Type == "" {
		cfg.Type = h.cfg.NotifyType
	}
	if cfg.Type == "" {
		cfg.Type = "feishu"
	}
	var saved model.NotifySetting
	savedErr := h.db.Where("user_id = ?", uid).First(&saved).Error
	if cfg.Type == "email" {
		emailCfg := h.envSMTPConfig()
		if savedErr == nil {
			emailCfg = h.effectiveEmailConfig(saved)
		}
		emailCfg = mergeEmailConfig(emailCfg, emailConfigFromReq(req))
		applyEmailConfig(&cfg, emailCfg)
		if cfg.EmailTo == "" && savedErr == nil {
			cfg.EmailTo = saved.ChatID
		}
	} else if cfg.WebhookURL == "" && savedErr == nil && saved.WebhookURLEnc != "" {
		if url, derr := crypto.Decrypt(saved.WebhookURLEnc, h.cfg.EncryptionKey); derr == nil {
			cfg.WebhookURL = url
		}
	}
	if cfg.Type != "email" && cfg.WebhookURL == "" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "未配置 Webhook 地址"})
		return
	}
	applySMTPConfig(&cfg, h.cfg)
	if err := notify.Send(cfg, "✅ 通知测试", []string{"这是一条来自 domain-lite 的测试消息，说明通知配置正确。"}); err != nil {
		c.JSON(http.StatusOK, gin.H{"code": 1, "message": "发送失败: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "发送成功"})
}

// envSMTPConfig 返回环境变量中的 SMTP 兜底配置。
func (h *NotifySettingHandler) envSMTPConfig() notify.SMTPConfig {
	port := h.cfg.SMTPPort
	if port <= 0 {
		port = 587
	}
	tls := strings.ToLower(strings.TrimSpace(h.cfg.SMTPTLS))
	if tls == "" {
		tls = "starttls"
	}
	return notify.SMTPConfig{
		Host:     h.cfg.SMTPHost,
		Port:     port,
		Username: h.cfg.SMTPUsername,
		Password: h.cfg.SMTPPassword,
		From:     h.cfg.SMTPFrom,
		TLS:      tls,
	}
}

// effectiveEmailConfig 合并数据库中的网页配置与环境变量兜底。
func (h *NotifySettingHandler) effectiveEmailConfig(s model.NotifySetting) notify.SMTPConfig {
	base := h.envSMTPConfig()
	if s.EmailConfigEnc == "" {
		return base
	}
	stored, err := decryptEmailConfig(s.EmailConfigEnc, h.cfg.EncryptionKey)
	if err != nil {
		return base
	}
	return mergeEmailConfig(base, stored)
}

// applySMTPConfig 用环境变量补齐未在网页配置的 SMTP 字段。
func applySMTPConfig(cfg *notify.Config, appCfg *config.Config) {
	if cfg.SMTPHost == "" {
		cfg.SMTPHost = appCfg.SMTPHost
	}
	if cfg.SMTPPort <= 0 {
		cfg.SMTPPort = appCfg.SMTPPort
		if cfg.SMTPPort <= 0 {
			cfg.SMTPPort = 587
		}
	}
	if cfg.SMTPUsername == "" {
		cfg.SMTPUsername = appCfg.SMTPUsername
	}
	if cfg.SMTPPassword == "" {
		cfg.SMTPPassword = appCfg.SMTPPassword
	}
	if cfg.SMTPFrom == "" {
		cfg.SMTPFrom = appCfg.SMTPFrom
	}
	if cfg.SMTPTLS == "" {
		cfg.SMTPTLS = appCfg.SMTPTLS
		if cfg.SMTPTLS == "" {
			cfg.SMTPTLS = "starttls"
		}
	}
}

func emailConfigFromReq(req notifySettingReq) notify.SMTPConfig {
	return notify.SMTPConfig{
		Host:     strings.TrimSpace(req.EmailHost),
		Port:     req.EmailPort,
		Username: strings.TrimSpace(req.EmailUsername),
		Password: req.EmailPassword,
		From:     strings.TrimSpace(req.EmailFrom),
		TLS:      strings.ToLower(strings.TrimSpace(req.EmailTLS)),
	}
}

func mergeEmailConfig(base, override notify.SMTPConfig) notify.SMTPConfig {
	out := base
	if override.Host != "" {
		out.Host = override.Host
	}
	if override.Port > 0 {
		out.Port = override.Port
	}
	if override.Username != "" {
		out.Username = override.Username
	}
	if override.Password != "" {
		out.Password = override.Password
	}
	if override.From != "" {
		out.From = override.From
	}
	if override.TLS != "" {
		out.TLS = override.TLS
	}
	if out.Port <= 0 {
		out.Port = 587
	}
	if out.TLS == "" {
		out.TLS = "starttls"
	}
	return out
}

func applyEmailConfig(cfg *notify.Config, src notify.SMTPConfig) {
	cfg.SMTPHost = src.Host
	cfg.SMTPPort = src.Port
	cfg.SMTPUsername = src.Username
	cfg.SMTPPassword = src.Password
	cfg.SMTPFrom = src.From
	cfg.SMTPTLS = src.TLS
}

func encryptEmailConfig(cfg notify.SMTPConfig, key string) (string, error) {
	data, err := json.Marshal(cfg)
	if err != nil {
		return "", err
	}
	return crypto.Encrypt(string(data), key)
}

func decryptEmailConfig(enc, key string) (notify.SMTPConfig, error) {
	plain, err := crypto.Decrypt(enc, key)
	if err != nil {
		return notify.SMTPConfig{}, err
	}
	var cfg notify.SMTPConfig
	if err := json.Unmarshal([]byte(plain), &cfg); err != nil {
		return notify.SMTPConfig{}, err
	}
	return cfg, nil
}

// maskURL 对 Webhook 地址做脱敏，仅保留头尾少量字符。
func maskURL(u string) string {
	if len(u) <= 12 {
		return strings.Repeat("*", len(u))
	}
	return u[:8] + "****" + u[len(u)-4:]
}
