// Package notify 发送文本通知（飞书 / 企业微信 / 钉钉 / Telegram / 邮件 / 通用 Webhook）。
// 不引入额外依赖，仅使用标准库。
package notify

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// Config 通知渠道配置。
type Config struct {
	Enabled       bool
	Type          string // feishu | wecom | dingtalk | telegram | email | generic
	WebhookURL    string
	ChatID        string // telegram 需要
	EmailTo       string // email 收件人，逗号/分号分隔
	ThresholdDays int

	// 邮件 SMTP（来自环境变量，密码不落库）
	SMTPHost     string
	SMTPPort     int
	SMTPUsername string
	SMTPPassword string
	SMTPFrom     string
	SMTPTLS      string // starttls | ssl | none
}

// Send 将标题与多行内容拼接为纯文本，按渠道格式发送。
// 未启用或非邮件渠道缺少 URL 时直接返回 nil（静默跳过）。
func Send(cfg Config, title string, lines []string) error {
	if !cfg.Enabled {
		return nil
	}
	cfg.Type = strings.ToLower(strings.TrimSpace(cfg.Type))
	if cfg.Type != "email" && cfg.WebhookURL == "" {
		return nil
	}
	text := title + "\n" + strings.Join(lines, "\n")
	if cfg.Type == "email" {
		return sendEmail(cfg, title, text)
	}

	var (
		url     = cfg.WebhookURL
		payload []byte
		err     error
	)
	switch cfg.Type {
	case "telegram":
		payload, err = json.Marshal(map[string]string{"chat_id": cfg.ChatID, "text": text})
	case "wecom":
		payload, err = json.Marshal(map[string]any{
			"msgtype": "text",
			"text":    map[string]string{"content": text},
		})
	case "feishu":
		payload, err = json.Marshal(map[string]any{
			"msg_type": "text",
			"content":  map[string]string{"text": text},
		})
	case "dingtalk":
		payload, err = json.Marshal(map[string]any{
			"msgtype": "text",
			"text":    map[string]string{"content": text},
		})
	default: // generic
		payload, err = json.Marshal(map[string]string{"text": text})
	}
	if err != nil {
		return fmt.Errorf("notify marshal: %w", err)
	}

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Post(url, "application/json", bytes.NewReader(payload))
	if err != nil {
		// http.Client 的错误会包含完整 URL，Telegram/飞书/企微的 Webhook URL
		// 本身携带密钥，必须脱敏后再交给调用方记录日志。
		return fmt.Errorf("notify post failed: %s", redactWebhookURL(err.Error(), url))
	}
	defer resp.Body.Close()
	if resp.StatusCode >= 300 {
		return fmt.Errorf("notify webhook status %d", resp.StatusCode)
	}
	// 这些平台即便业务失败也可能返回 HTTP 200，需要解析响应体中的业务码。
	respBody, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	switch cfg.Type {
	case "feishu", "wecom":
		var r struct {
			Code    int    `json:"code"`
			ErrCode int    `json:"errcode"`
			Msg     string `json:"msg"`
			Message string `json:"message"`
		}
		if json.Unmarshal(respBody, &r) == nil {
			if cfg.Type == "feishu" && r.Code != 0 {
				return fmt.Errorf("feishu 业务错误 code=%d msg=%s", r.Code, r.Msg)
			}
			if cfg.Type == "wecom" && r.ErrCode != 0 {
				return fmt.Errorf("wecom 业务错误 errcode=%d msg=%s", r.ErrCode, r.Message)
			}
		}
	case "telegram":
		var r struct {
			OK          bool   `json:"ok"`
			Description string `json:"description"`
		}
		if json.Unmarshal(respBody, &r) == nil && !r.OK {
			return fmt.Errorf("telegram 业务错误: %s", r.Description)
		}
	case "dingtalk":
		var r struct {
			ErrCode int    `json:"errcode"`
			ErrMsg  string `json:"errmsg"`
		}
		if json.Unmarshal(respBody, &r) == nil && r.ErrCode != 0 {
			return fmt.Errorf("dingtalk 业务错误 errcode=%d msg=%s", r.ErrCode, r.ErrMsg)
		}
	}
	return nil
}

// redactWebhookURL 避免 Webhook URL 中的 Token/Key 被写入应用日志。
func redactWebhookURL(message, webhookURL string) string {
	if webhookURL == "" {
		return message
	}
	return strings.ReplaceAll(message, webhookURL, "<webhook>")
}
