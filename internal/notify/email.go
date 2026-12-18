package notify

import (
	"crypto/tls"
	"fmt"
	"io"
	"mime"
	"net"
	"net/mail"
	"net/smtp"
	"strconv"
	"strings"
	"time"
)

// SMTPConfig 是网页保存的邮件配置，整体加密后落库。
type SMTPConfig struct {
	Host     string `json:"host"`
	Port     int    `json:"port"`
	Username string `json:"username"`
	Password string `json:"password,omitempty"`
	From     string `json:"from"`
	TLS      string `json:"tls"`
}

// sendEmail 使用配置中的 SMTP 参数发送纯文本邮件。
// 收件人来自 EmailTo；密码可以来自网页加密配置或运行环境兜底，不写入日志。
func sendEmail(cfg Config, subject, text string) error {
	host := strings.TrimSpace(cfg.SMTPHost)
	if host == "" {
		return fmt.Errorf("email SMTP_HOST 未配置")
	}
	port := cfg.SMTPPort
	if port <= 0 {
		port = 587
	}

	fromRaw := strings.TrimSpace(cfg.SMTPFrom)
	if fromRaw == "" {
		fromRaw = strings.TrimSpace(cfg.SMTPUsername)
	}
	if fromRaw == "" {
		return fmt.Errorf("email SMTP_FROM 未配置")
	}
	from, err := mail.ParseAddress(fromRaw)
	if err != nil {
		return fmt.Errorf("email SMTP_FROM 无效: %w", err)
	}
	recipients, err := parseRecipients(cfg.EmailTo)
	if err != nil {
		return err
	}
	if len(recipients) == 0 {
		return fmt.Errorf("email 收件人为空")
	}

	toHeader := make([]string, 0, len(recipients))
	for _, recipient := range recipients {
		toHeader = append(toHeader, recipient.String())
	}
	body := strings.ReplaceAll(strings.ReplaceAll(text, "\r\n", "\n"), "\n", "\r\n")
	message := fmt.Sprintf(
		"From: %s\r\nTo: %s\r\nSubject: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nDate: %s\r\n\r\n%s",
		from.String(),
		strings.Join(toHeader, ", "),
		mime.QEncoding.Encode("utf-8", subject),
		time.Now().Format(time.RFC1123Z),
		body,
	)

	conn, err := dialSMTP(host, port, cfg.SMTPTLS)
	if err != nil {
		return err
	}
	defer conn.Close()
	_ = conn.SetDeadline(time.Now().Add(20 * time.Second))

	client, err := smtp.NewClient(conn, host)
	if err != nil {
		return fmt.Errorf("SMTP 连接失败: %w", err)
	}
	defer client.Close()

	mode := strings.ToLower(strings.TrimSpace(cfg.SMTPTLS))
	if mode == "" {
		mode = "starttls"
	}
	switch mode {
	case "starttls":
		if ok, _ := client.Extension("STARTTLS"); !ok {
			return fmt.Errorf("SMTP 服务器不支持 STARTTLS，可将 SMTP_TLS 设为 ssl 或 none")
		}
		if err := client.StartTLS(&tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}); err != nil {
			return fmt.Errorf("SMTP STARTTLS 失败: %w", err)
		}
		_ = conn.SetDeadline(time.Now().Add(20 * time.Second))
	case "ssl", "tls", "none":
		// ssl 已在 dialSMTP 建立 TLS；none 保持明文。
	default:
		return fmt.Errorf("不支持的 SMTP_TLS: %s", cfg.SMTPTLS)
	}

	if strings.TrimSpace(cfg.SMTPUsername) != "" {
		auth := smtp.PlainAuth("", cfg.SMTPUsername, cfg.SMTPPassword, host)
		if err := client.Auth(auth); err != nil {
			return fmt.Errorf("SMTP 认证失败: %w", err)
		}
	}
	if err := client.Mail(from.Address); err != nil {
		return fmt.Errorf("SMTP MAIL FROM 失败: %w", err)
	}
	for _, recipient := range recipients {
		if err := client.Rcpt(recipient.Address); err != nil {
			return fmt.Errorf("SMTP RCPT TO 失败: %w", err)
		}
	}
	writer, err := client.Data()
	if err != nil {
		return fmt.Errorf("SMTP DATA 失败: %w", err)
	}
	if _, err := io.WriteString(writer, message); err != nil {
		_ = writer.Close()
		return fmt.Errorf("SMTP 写入邮件失败: %w", err)
	}
	if err := writer.Close(); err != nil {
		return fmt.Errorf("SMTP 发送邮件失败: %w", err)
	}
	if err := client.Quit(); err != nil {
		return fmt.Errorf("SMTP 退出失败: %w", err)
	}
	return nil
}

func dialSMTP(host string, port int, mode string) (net.Conn, error) {
	address := net.JoinHostPort(host, strconv.Itoa(port))
	switch strings.ToLower(strings.TrimSpace(mode)) {
	case "ssl", "tls":
		conn, err := tls.DialWithDialer(
			&net.Dialer{Timeout: 10 * time.Second},
			"tcp",
			address,
			&tls.Config{ServerName: host, MinVersion: tls.VersionTLS12},
		)
		if err != nil {
			return nil, fmt.Errorf("SMTP TLS 连接失败: %w", err)
		}
		return conn, nil
	default:
		conn, err := net.DialTimeout("tcp", address, 10*time.Second)
		if err != nil {
			return nil, fmt.Errorf("SMTP 连接失败: %w", err)
		}
		return conn, nil
	}
}

func parseRecipients(raw string) ([]*mail.Address, error) {
	raw = strings.ReplaceAll(raw, ";", ",")
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	recipients, err := mail.ParseAddressList(raw)
	if err != nil {
		return nil, fmt.Errorf("email 收件人无效: %w", err)
	}
	return recipients, nil
}
