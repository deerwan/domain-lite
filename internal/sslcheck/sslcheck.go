// Package sslcheck performs read-only TLS certificate checks for domain expiry monitoring.
package sslcheck

import (
	"context"
	"crypto/tls"
	"net"
	"strconv"
	"strings"
	"time"
)

const DefaultPort = 443

// Info 是一次 TLS 证书检查的结果。Error 非空时表示检查失败；
// 失败时仍可能保留上一次成功的证书信息（由调用方决定是否覆盖）。
type Info struct {
	ExpireAt  *time.Time
	Issuer    string
	Subject   string
	CheckedAt time.Time
	Error     string
}

// CheckDomain 读取域名 443 端口证书。InsecureSkipVerify 是刻意设置的：
// 监控需要读取已过期、自签名或域名不匹配的证书，而不是拒绝连接。
func CheckDomain(ctx context.Context, domain string, port int) Info {
	domain = strings.TrimSuffix(strings.TrimSpace(domain), ".")
	info := Info{CheckedAt: time.Now()}
	if domain == "" {
		info.Error = "empty domain"
		return info
	}
	if port <= 0 {
		port = DefaultPort
	}

	dialer := &tls.Dialer{
		NetDialer: &net.Dialer{Timeout: 8 * time.Second},
		Config: &tls.Config{
			ServerName:         domain,
			InsecureSkipVerify: true, //nolint:gosec // 监控需要读取任意状态的证书
		},
	}
	conn, err := dialer.DialContext(ctx, "tcp", net.JoinHostPort(domain, strconv.Itoa(port)))
	if err != nil {
		info.Error = err.Error()
		return info
	}
	defer conn.Close()

	tlsConn, ok := conn.(*tls.Conn)
	if !ok {
		info.Error = "not a TLS connection"
		return info
	}
	state := tlsConn.ConnectionState()
	if len(state.PeerCertificates) == 0 {
		info.Error = "server returned no certificate"
		return info
	}
	cert := state.PeerCertificates[0]
	expireAt := cert.NotAfter
	info.ExpireAt = &expireAt
	info.Issuer = strings.TrimSpace(cert.Issuer.CommonName)
	if info.Issuer == "" {
		info.Issuer = strings.TrimSpace(cert.Issuer.String())
	}
	info.Subject = strings.TrimSpace(cert.Subject.CommonName)
	info.CheckedAt = time.Now()
	return info
}
