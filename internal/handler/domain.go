package handler

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"sort"
	"strconv"
	"sync"
	"time"

	"domain-lite/internal/config"
	"domain-lite/internal/crypto"
	"domain-lite/internal/model"
	"domain-lite/internal/notify"
	"domain-lite/internal/provider"
	"domain-lite/internal/sslcheck"
	"domain-lite/internal/whois"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

// DomainHandler 管理域名集合（识别逻辑后续阶段补充）。
type DomainHandler struct {
	cfg *config.Config
	db  *gorm.DB
	// syncMu 保证同一时间只有一个全量 WHOIS 同步在运行，
	// 避免手动刷新与定时任务叠加触发服务商/注册局限流。
	syncMu sync.Mutex
}

func NewDomainHandler(cfg *config.Config, db *gorm.DB) *DomainHandler {
	return &DomainHandler{cfg: cfg, db: db}
}

type domainReq struct {
	Domain       string `json:"domain"`
	DnsAccountID uint   `json:"dns_account_id"`
	ZoneID       string `json:"zone_id"`
	Note         string `json:"note"`
}

// DiscoveredDomain 从 DNS 账户自动识别到的域名（区别于手动录入的 Domain 表）。
type DiscoveredDomain struct {
	Domain      string     `json:"domain"`
	ZoneID      string     `json:"zone_id"`
	AccountID   uint       `json:"account_id"`
	AccountName string     `json:"account_name"`
	AccountType string     `json:"account_type"`
	Registrar   string     `json:"registrar"`
	ExpireAt    *time.Time `json:"expire_at"`
	Status      string     `json:"status"`
	WhoisManual bool       `json:"whois_manual"`
	Privacy     bool       `json:"privacy"`
	SyncStatus  string     `json:"sync_status"`
	SyncError   string     `json:"sync_error"`
	LastCheck   *time.Time `json:"last_check"`
	// SSL 证书检查结果
	SSLExpireAt  *time.Time `json:"ssl_expire_at"`
	SSLIssuer    string     `json:"ssl_issuer"`
	SSLSubject   string     `json:"ssl_subject"`
	SSLCheckedAt *time.Time `json:"ssl_checked_at"`
	SSLError     string     `json:"ssl_error"`
}

// collectZones 并发拉取当前用户所有 DNS 账户下的域名(zone)，
// 返回域名列表与每个失败账户的报错。被 Discover 与 EnrichWHOIS 复用。
func (h *DomainHandler) collectZones(ctx context.Context, uid any) ([]DiscoveredDomain, []map[string]string) {
	var accounts []model.DnsAccount
	h.db.Where("user_id = ?", uid).Find(&accounts)

	var (
		mu   sync.Mutex
		wg   sync.WaitGroup
		out  = make([]DiscoveredDomain, 0, len(accounts))
		errs = make([]map[string]string, 0)
	)
	ctx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	for _, acc := range accounts {
		wg.Add(1)
		go func(acc model.DnsAccount) {
			defer wg.Done()
			p, err := provider.New(h.cfg, &acc)
			if err != nil {
				mu.Lock()
				errs = append(errs, map[string]string{"account": acc.Name, "error": "构建账户失败: " + err.Error()})
				mu.Unlock()
				return
			}
			zones, err := p.ListZones(ctx)
			if err != nil {
				mu.Lock()
				errs = append(errs, map[string]string{"account": acc.Name, "error": err.Error()})
				mu.Unlock()
				return
			}
			disc := make([]DiscoveredDomain, 0, len(zones))
			for _, z := range zones {
				disc = append(disc, DiscoveredDomain{
					Domain:      z.Name,
					ZoneID:      z.ID,
					AccountID:   acc.ID,
					AccountName: acc.Name,
					AccountType: acc.Type,
				})
			}
			mu.Lock()
			out = append(out, disc...)
			mu.Unlock()
		}(acc)
	}
	wg.Wait()
	return out, errs
}

// ===== 聚合域名(zone)列表的 TTL 缓存 =====
// Discover/Stats 默认命中缓存，避免每次刷新都实时调用所有 DNS 服务商 API，
// 在账户多、域名多时减少限流风险与界面卡顿。WHOIS 同步(enrichAll)属低频操作，
// 始终强制实时拉取以保证拿到最新域名集合。

const zoneCacheTTL = 5 * time.Minute

var (
	zoneCacheMu sync.Mutex
	zoneCache   = make(map[any]zoneCacheEntry)
)

type zoneCacheEntry struct {
	data   []DiscoveredDomain
	errs   []map[string]string
	expire time.Time
}

// collectZonesCached 带 TTL 缓存的 collectZones。force=true 时跳过缓存强制实时拉取。
func (h *DomainHandler) collectZonesCached(ctx context.Context, uid any, force bool) ([]DiscoveredDomain, []map[string]string) {
	if !force {
		zoneCacheMu.Lock()
		if e, ok := zoneCache[uid]; ok && time.Now().Before(e.expire) {
			// 返回副本：调用方(attachCache)会写入 WHOIS 字段，
			// 直接返回缓存切片会与并发请求产生数据竞争并污染缓存。
			data := append([]DiscoveredDomain(nil), e.data...)
			errs := e.errs
			zoneCacheMu.Unlock()
			return data, errs
		}
		zoneCacheMu.Unlock()
	}
	data, errs := h.collectZones(ctx, uid)
	zoneCacheMu.Lock()
	zoneCache[uid] = zoneCacheEntry{
		data:   append([]DiscoveredDomain(nil), data...),
		errs:   errs,
		expire: time.Now().Add(zoneCacheTTL),
	}
	zoneCacheMu.Unlock()
	return data, errs
}

// InvalidateZoneCache 清除指定用户的 zone 缓存，账户增删后调用，使下次 Discovery 重新实时拉取。
func InvalidateZoneCache(uid any) {
	zoneCacheMu.Lock()
	delete(zoneCache, uid)
	zoneCacheMu.Unlock()
}

// attachCache 将已 enrich 的 WHOIS 缓存(注册商/到期日/状态) 附加到聚合域名列表上。
func (h *DomainHandler) attachCache(uid any, disc []DiscoveredDomain) {
	var cached []model.Domain
	h.db.Where("user_id = ?", uid).Find(&cached)
	cacheMap := make(map[string]model.Domain, len(cached))
	for _, d := range cached {
		cacheMap[d.Domain+"|"+strconv.Itoa(int(d.DnsAccountID))] = d
	}
	for i := range disc {
		if cd, ok := cacheMap[disc[i].Domain+"|"+strconv.Itoa(int(disc[i].AccountID))]; ok {
			disc[i].Registrar = cd.Registrar
			disc[i].ExpireAt = cd.ExpireAt
			disc[i].Status = cd.Status
			disc[i].WhoisManual = cd.WhoisManual
			disc[i].Privacy = cd.Privacy
			disc[i].SyncStatus = cd.SyncStatus
			disc[i].SyncError = cd.SyncError
			disc[i].LastCheck = cd.LastCheck
			disc[i].SSLExpireAt = cd.SSLExpireAt
			disc[i].SSLIssuer = cd.SSLIssuer
			disc[i].SSLSubject = cd.SSLSubject
			disc[i].SSLCheckedAt = cd.SSLCheckedAt
			disc[i].SSLError = cd.SSLError
		}
	}
}

// Discover 实时聚合所有 DNS 账户的域名，并附带已缓存的 WHOIS(注册商/到期日/状态)。
func (h *DomainHandler) Discover(c *gin.Context) {
	uid, _ := c.Get("uid")
	force := c.Query("refresh") == "1"
	disc, errs := h.collectZonesCached(c.Request.Context(), uid, force)
	h.attachCache(uid, disc)

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": disc, "errors": errs})
}

// EnrichWHOIS 对所有已识别域名查询 WHOIS，填充注册商/到期日/状态，并触发临期提醒。
func (h *DomainHandler) EnrichWHOIS(c *gin.Context) {
	uid, _ := c.Get("uid")
	if !h.syncMu.TryLock() {
		c.JSON(http.StatusConflict, gin.H{"code": 409, "message": "WHOIS 同步正在进行中，请稍后再试"})
		return
	}
	defer h.syncMu.Unlock()
	// 使用独立于 HTTP 请求的 context：即便前端因超时报错提前断开，
	// 后端批量 WHOIS 仍会跑完并落库，避免刷新不完全。整体仍受 90s 上限约束。
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Second)
	defer cancel()
	total, success, failed, failedList := h.enrichAll(ctx, uid)
	h.notifyExpiring(uid)
	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "ok",
		"data": gin.H{
			"total":      total,
			"success":    success,
			"failed":     failed,
			"failedList": failedList,
		},
	})
}

// CheckSSL 对所有已识别域名执行只读 TLS 证书检查。
func (h *DomainHandler) CheckSSL(c *gin.Context) {
	uid, _ := c.Get("uid")
	if !h.syncMu.TryLock() {
		c.JSON(http.StatusConflict, gin.H{"code": 409, "message": "同步任务正在进行中，请稍后再试"})
		return
	}
	defer h.syncMu.Unlock()
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Second)
	defer cancel()
	total, success, failed, failedList := h.checkAllSSL(ctx, uid)
	h.notifyExpiring(uid)
	c.JSON(http.StatusOK, gin.H{
		"code":    0,
		"message": "ok",
		"data": gin.H{
			"total":      total,
			"success":    success,
			"failed":     failed,
			"failedList": failedList,
		},
	})
}

// enrichAll 对所有已识别域名并发查询 WHOIS 并落库，返回统计。与 HTTP 层解耦，供定时任务复用。
func (h *DomainHandler) enrichAll(ctx context.Context, uid any) (total, success, failed int, failedList []string) {
	// 同步场景强制实时拉取，保证拿到最新域名集合（含新接入账户）。
	disc, _ := h.collectZonesCached(ctx, uid, true)

	type job struct {
		domain    string
		accountID uint
		zoneID    string
	}
	seen := make(map[string]bool)
	jobs := make([]job, 0)
	for _, d := range disc {
		key := d.Domain + "|" + strconv.Itoa(int(d.AccountID))
		if seen[key] {
			continue
		}
		seen[key] = true
		jobs = append(jobs, job{d.Domain, d.AccountID, d.ZoneID})
	}

	var (
		mu sync.Mutex
		wg sync.WaitGroup
	)
	sem := make(chan struct{}, 10)
	ctx, cancel := context.WithTimeout(ctx, 90*time.Second)
	defer cancel()

	for _, j := range jobs {
		wg.Add(1)
		sem <- struct{}{}
		go func(j job) {
			defer wg.Done()
			defer func() { <-sem }()
			info, err := whois.Lookup(ctx, j.domain)
			mu.Lock()
			defer mu.Unlock()
			if err != nil {
				var d model.Domain
				if u, ok := uid.(uint); ok {
					d.UserID = u
				}
				d.DnsAccountID = j.accountID
				d.Domain = j.domain
				if dbErr := h.db.Where("user_id = ? AND domain = ? AND dns_account_id = ?", uid, j.domain, j.accountID).
					FirstOrCreate(&d).Error; dbErr != nil {
					failed++
					failedList = append(failedList, j.domain+": 保存失败: "+dbErr.Error())
					return
				}
				// 手动钉住的行不因 WHOIS 查询失败而变成「同步失败」。
				if d.WhoisManual {
					if dbErr := h.db.Model(&d).Updates(map[string]any{
						"zone_id":     j.zoneID,
						"last_check":  time.Now(),
						"sync_status": "manual",
						"sync_error":  "",
					}).Error; dbErr != nil {
						failed++
						failedList = append(failedList, j.domain+": 保存失败: "+dbErr.Error())
						return
					}
					success++
					return
				}
				failed++
				failedList = append(failedList, j.domain+": "+err.Error())
				// 记录失败状态，便于前端标记「同步失败」。
				if dbErr := h.db.Model(&d).Updates(map[string]any{
					"zone_id":     j.zoneID,
					"last_check":  time.Now(),
					"sync_status": "failed",
					"sync_error":  err.Error(),
				}).Error; dbErr != nil {
					failedList = append(failedList, j.domain+": 保存失败: "+dbErr.Error())
				}
				return
			}
			var d model.Domain
			// GORM 的 FirstOrCreate 内联 Where 条件仅用于查询，不会作为新建记录的字段值，
			// 必须显式把归属字段写到 struct 上，否则新建行 user_id/dns_account_id 会变成 0。
			if u, ok := uid.(uint); ok {
				d.UserID = u
			}
			d.DnsAccountID = j.accountID
			d.Domain = j.domain
			if dbErr := h.db.Where("user_id = ? AND domain = ? AND dns_account_id = ?", uid, j.domain, j.accountID).
				FirstOrCreate(&d).Error; dbErr != nil {
				failed++
				failedList = append(failedList, j.domain+": 保存失败: "+dbErr.Error())
				return
			}
			// 强策略：手动钉住的行整行跳过，WHOIS 结果一律不写（含 last_check）。
			if d.WhoisManual {
				if dbErr := h.db.Model(&d).Updates(map[string]any{
					"zone_id":     j.zoneID,
					"last_check":  time.Now(),
					"sync_status": "manual",
					"sync_error":  "",
				}).Error; dbErr != nil {
					failed++
					failedList = append(failedList, j.domain+": 保存失败: "+dbErr.Error())
					return
				}
				success++
				return
			}
			// 空值守卫：WHOIS 可能查通但解析不出某字段，
			// 只写非空字段，避免把库里已有的正确值覆盖成空。
			upd := map[string]any{
				"zone_id":    j.zoneID,
				"last_check": time.Now(),
			}
			if info.Registrar != "" {
				upd["registrar"] = info.Registrar
			}
			if info.ExpireAt != nil {
				upd["expire_at"] = info.ExpireAt
			}
			if info.Status != "" {
				upd["status"] = info.Status
			}
			// 隐私保护标记：每次同步刷新，反映当前是否启用隐私。
			upd["privacy"] = info.Privacy
			// 同步状态：查通但注册商与到期日均为空，视为「未同步到数据」。
			if info.Registrar == "" && info.ExpireAt == nil {
				upd["sync_status"] = "empty"
			} else {
				upd["sync_status"] = "ok"
			}
			upd["sync_error"] = ""
			if dbErr := h.db.Model(&d).Updates(upd).Error; dbErr != nil {
				failed++
				failedList = append(failedList, j.domain+": 保存失败: "+dbErr.Error())
				return
			}
			success++
		}(j)
	}
	wg.Wait()
	total = len(jobs)
	return
}

// checkAllSSL 对所有已识别域名执行 TLS 证书检查并落库。同一域名只检查一次，
// 结果写到该域名对应的所有 DNS 账户缓存行。
func (h *DomainHandler) checkAllSSL(ctx context.Context, uid any) (total, success, failed int, failedList []string) {
	disc, _ := h.collectZonesCached(ctx, uid, false)

	type sslJob struct {
		domain    string
		accountID uint
		zoneID    string
	}
	jobs := make([]sslJob, 0, len(disc))
	domains := make([]string, 0, len(disc))
	seenRow := make(map[string]bool, len(disc))
	seenDomain := make(map[string]bool, len(disc))
	for _, d := range disc {
		key := d.Domain + "|" + strconv.Itoa(int(d.AccountID))
		if seenRow[key] {
			continue
		}
		seenRow[key] = true
		jobs = append(jobs, sslJob{domain: d.Domain, accountID: d.AccountID, zoneID: d.ZoneID})
		if !seenDomain[d.Domain] {
			seenDomain[d.Domain] = true
			domains = append(domains, d.Domain)
		}
	}
	if len(jobs) == 0 {
		return 0, 0, 0, nil
	}

	results := make(map[string]sslcheck.Info, len(domains))
	var mu sync.Mutex
	sem := make(chan struct{}, 10)
	var wg sync.WaitGroup
	for _, domain := range domains {
		wg.Add(1)
		sem <- struct{}{}
		go func(domain string) {
			defer wg.Done()
			defer func() { <-sem }()
			info := sslcheck.CheckDomain(ctx, domain, sslcheck.DefaultPort)
			mu.Lock()
			results[domain] = info
			mu.Unlock()
		}(domain)
	}
	wg.Wait()

	total = len(jobs)
	for _, j := range jobs {
		info := results[j.domain]
		var d model.Domain
		if u, ok := uid.(uint); ok {
			d.UserID = u
		}
		d.DnsAccountID = j.accountID
		d.Domain = j.domain
		if dbErr := h.db.Where("user_id = ? AND domain = ? AND dns_account_id = ?", uid, j.domain, j.accountID).
			FirstOrCreate(&d).Error; dbErr != nil {
			failed++
			failedList = append(failedList, j.domain+": 保存失败: "+dbErr.Error())
			continue
		}

		ok := info.Error == ""
		upd := map[string]any{
			"zone_id":        j.zoneID,
			"ssl_checked_at": info.CheckedAt,
		}
		if ok {
			upd["ssl_expire_at"] = info.ExpireAt
			upd["ssl_issuer"] = info.Issuer
			upd["ssl_subject"] = info.Subject
			upd["ssl_error"] = ""
			success++
		} else {
			upd["ssl_error"] = info.Error
			failed++
			failedList = append(failedList, j.domain+": "+info.Error)
		}
		if dbErr := h.db.Model(&d).Updates(upd).Error; dbErr != nil {
			if ok {
				success--
				failed++
			}
			failedList = append(failedList, j.domain+": 保存失败: "+dbErr.Error())
		}
	}
	return total, success, failed, failedList
}

// buildNotifyConfig 读取当前用户的通知配置：优先用数据库中的设置，未配置则回退到 env 默认值。
// 返回 nil 表示无需发送（未启用或无 Webhook 地址）。
func (h *DomainHandler) buildNotifyConfig(uid any) *notify.Config {
	var s model.NotifySetting
	if err := h.db.Where("user_id = ?", uid).First(&s).Error; err == nil {
		cfg := &notify.Config{
			Enabled:       s.Enabled,
			Type:          s.Type,
			ChatID:        s.ChatID,
			EmailTo:       s.ChatID,
			ThresholdDays: s.ThresholdDays,
		}
		if s.WebhookURLEnc != "" {
			if url, derr := crypto.Decrypt(s.WebhookURLEnc, h.cfg.EncryptionKey); derr == nil {
				cfg.WebhookURL = url
			}
		}
		if cfg.Type == "" {
			cfg.Type = h.cfg.NotifyType
		}
		if cfg.ThresholdDays <= 0 {
			cfg.ThresholdDays = h.cfg.NotifyThreshold
		}
		if s.EmailConfigEnc != "" {
			if emailCfg, derr := decryptEmailConfig(s.EmailConfigEnc, h.cfg.EncryptionKey); derr == nil {
				applyEmailConfig(cfg, emailCfg)
			}
		}
		applySMTPConfig(cfg, h.cfg)
		return cfg
	}
	// 回退到 env 默认值
	cfg := &notify.Config{
		Enabled:       h.cfg.NotifyEnabled,
		Type:          h.cfg.NotifyType,
		WebhookURL:    h.cfg.NotifyWebhookURL,
		ChatID:        h.cfg.NotifyChatID,
		EmailTo:       h.cfg.NotifyChatID,
		ThresholdDays: h.cfg.NotifyThreshold,
	}
	applySMTPConfig(cfg, h.cfg)
	return cfg
}

// getThreshold 返回当前用户的临期提醒阈值（天），优先数据库设置，回退 env。
func (h *DomainHandler) getThreshold(uid any) int {
	var s model.NotifySetting
	if err := h.db.Where("user_id = ?", uid).First(&s).Error; err == nil && s.ThresholdDays > 0 {
		return s.ThresholdDays
	}
	if h.cfg.NotifyThreshold > 0 {
		return h.cfg.NotifyThreshold
	}
	return 30
}

// currentSyncIntervalMin 返回自动同步间隔（分钟），优先数据库设置，回退 env，兜底 720。
func (h *DomainHandler) currentSyncIntervalMin() int {
	var s model.NotifySetting
	if err := h.db.Order("id").First(&s).Error; err == nil && s.SyncIntervalMin > 0 {
		return s.SyncIntervalMin
	}
	if h.cfg.SyncIntervalMin > 0 {
		return h.cfg.SyncIntervalMin
	}
	return 720
}

// notifyExpiring 找出剩余天数 <= 阈值且未近期提醒过的域名/证书，发送提醒并去重。
func (h *DomainHandler) notifyExpiring(uid any) {
	cfg := h.buildNotifyConfig(uid)
	if cfg == nil || !cfg.Enabled {
		return
	}
	if cfg.Type != "email" && cfg.WebhookURL == "" {
		return
	}
	if cfg.Type == "email" && cfg.EmailTo == "" {
		return
	}
	if cfg.ThresholdDays <= 0 {
		cfg.ThresholdDays = 30
	}
	repeat := 7 * 24 * time.Hour // 同一域名最多每 7 天提醒一次

	var domains []model.Domain
	h.db.Where("user_id = ? AND (expire_at IS NOT NULL OR ssl_expire_at IS NOT NULL)", uid).Find(&domains)
	now := time.Now()
	var lines []string
	notified := make([]uint, 0, len(domains))
	for _, d := range domains {
		if d.LastNotifiedAt != nil && now.Sub(*d.LastNotifiedAt) < repeat {
			continue
		}
		added := false
		if d.ExpireAt != nil {
			days := int(d.ExpireAt.Sub(now).Hours() / 24)
			if days <= cfg.ThresholdDays {
				lines = append(lines, fmt.Sprintf("- %s 将于 %s 到期（剩 %d 天，注册商：%s）",
					d.Domain, d.ExpireAt.Format("2006-01-02"), days, d.Registrar))
				added = true
			}
		}
		if d.SSLExpireAt != nil && d.SSLError == "" {
			days := int(d.SSLExpireAt.Sub(now).Hours() / 24)
			if days <= cfg.ThresholdDays {
				issuer := d.SSLIssuer
				if issuer == "" {
					issuer = "未知"
				}
				lines = append(lines, fmt.Sprintf("- [SSL] %s 证书将于 %s 到期（剩 %d 天，签发者：%s）",
					d.Domain, d.SSLExpireAt.Format("2006-01-02"), days, issuer))
				added = true
			}
		}
		if added {
			notified = append(notified, d.ID)
		}
	}
	if len(lines) == 0 {
		return
	}
	if err := notify.Send(*cfg, "🔔 域名/证书临期提醒", lines); err != nil {
		log.Printf("[notify] send failed: %v", err)
		return
	}
	// 标记已通知，避免重复轰炸
	for _, id := range notified {
		h.db.Model(&model.Domain{}).Where("id = ?", id).Update("last_notified_at", now)
	}
}

// ScheduleSync 后台定时同步 WHOIS 并发送临期提醒。启动时先跑一次，之后按周期循环。
// 同步间隔从数据库/环境变量动态读取，修改设置后下一次等待自动生效。
func (h *DomainHandler) ScheduleSync(ctx context.Context) {
	log.Printf("[sync] scheduler started")
	h.runSyncForAll(ctx)
	for {
		interval := h.currentSyncIntervalMin()
		select {
		case <-ctx.Done():
			log.Printf("[sync] scheduler stopped")
			return
		case <-time.After(time.Duration(interval) * time.Minute):
			h.runSyncForAll(ctx)
		}
	}
}

// runSyncForAll 对所有用户执行一次 WHOIS 同步与临期提醒（单用户自用场景通常只有一个用户）。
func (h *DomainHandler) runSyncForAll(ctx context.Context) {
	h.syncMu.Lock()
	defer h.syncMu.Unlock()
	var users []model.User
	h.db.Find(&users)
	for _, u := range users {
		syncCtx, cancel := context.WithTimeout(ctx, 3*time.Minute)
		total, success, failed, _ := h.enrichAll(syncCtx, u.ID)
		cancel()
		log.Printf("[sync] user=%d total=%d success=%d failed=%d", u.ID, total, success, failed)

		sslCtx, cancelSSL := context.WithTimeout(ctx, 2*time.Minute)
		sslTotal, sslSuccess, sslFailed, _ := h.checkAllSSL(sslCtx, u.ID)
		cancelSSL()
		log.Printf("[ssl] user=%d total=%d success=%d failed=%d", u.ID, sslTotal, sslSuccess, sslFailed)

		h.notifyExpiring(u.ID)
	}
}

// Stats 返回仪表盘所需的聚合统计：域名总数、临期/已过期数量、按账户分布、临期清单。
func (h *DomainHandler) Stats(c *gin.Context) {
	uid, _ := c.Get("uid")
	force := c.Query("refresh") == "1"
	disc, errs := h.collectZonesCached(c.Request.Context(), uid, force)
	h.attachCache(uid, disc)

	threshold := h.getThreshold(uid)
	now := time.Now()
	var total, expiringSoon, expired, sslExpiringSoon, sslExpired int
	byAccCount := make(map[uint]int)
	nameMap := make(map[uint]string)
	expiringList := make([]gin.H, 0)
	for _, d := range disc {
		total++
		byAccCount[d.AccountID]++
		nameMap[d.AccountID] = d.AccountName
		if d.ExpireAt != nil {
			days := int(d.ExpireAt.Sub(now).Hours() / 24)
			if days < 0 {
				expired++
			} else if days <= threshold {
				expiringSoon++
				expiringList = append(expiringList, gin.H{
					"domain":       d.Domain,
					"expire_at":    d.ExpireAt,
					"days_left":    days,
					"registrar":    d.Registrar,
					"status":       d.Status,
					"account_name": d.AccountName,
				})
			}
		}
		if d.SSLExpireAt != nil && d.SSLError == "" {
			days := int(d.SSLExpireAt.Sub(now).Hours() / 24)
			if days < 0 {
				sslExpired++
			} else if days <= threshold {
				sslExpiringSoon++
			}
		}
	}
	sort.Slice(expiringList, func(i, j int) bool {
		return expiringList[i]["days_left"].(int) < expiringList[j]["days_left"].(int)
	})

	var accounts int64
	h.db.Model(&model.DnsAccount{}).Where("user_id = ?", uid).Count(&accounts)

	byAccount := make([]gin.H, 0, len(byAccCount))
	for id, cnt := range byAccCount {
		byAccount = append(byAccount, gin.H{
			"account_id":   id,
			"account_name": nameMap[id],
			"count":        cnt,
		})
	}
	sort.Slice(byAccount, func(i, j int) bool {
		return byAccount[i]["account_id"].(uint) < byAccount[j]["account_id"].(uint)
	})

	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": gin.H{
		"total_domains":     total,
		"expiring_soon":     expiringSoon,
		"expired":           expired,
		"ssl_expiring_soon": sslExpiringSoon,
		"ssl_expired":       sslExpired,
		"accounts":          accounts,
		"threshold_days":    threshold,
		"by_account":        byAccount,
		"expiring_list":     expiringList,
		"errors":            errs,
	}})
}

// List 返回当前用户的域名集合（手动录入）。
func (h *DomainHandler) List(c *gin.Context) {
	uid, _ := c.Get("uid")
	var domains []model.Domain
	h.db.Where("user_id = ?", uid).Find(&domains)
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": domains})
}

// Create 新增域名。
func (h *DomainHandler) Create(c *gin.Context) {
	uid, _ := c.Get("uid")
	var req domainReq
	if err := c.ShouldBindJSON(&req); err != nil || req.Domain == "" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid params"})
		return
	}
	d := model.Domain{
		UserID:       uid.(uint),
		Domain:       req.Domain,
		DnsAccountID: req.DnsAccountID,
		ZoneID:       req.ZoneID,
		Note:         req.Note,
	}
	if err := h.db.Create(&d).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "save domain failed: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": gin.H{"id": d.ID}})
}

// Delete 删除域名。
func (h *DomainHandler) Delete(c *gin.Context) {
	uid, _ := c.Get("uid")
	res := h.db.Where("user_id = ? AND id = ?", uid, c.Param("id")).Delete(&model.Domain{})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "delete domain failed: " + res.Error.Error()})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok"})
}

// whoisManualReq 手动设置/清除 WHOIS 信息的请求体，按「域名 + DNS 账户」定位缓存行。
type whoisManualReq struct {
	Domain       string     `json:"domain"`
	DnsAccountID uint       `json:"dns_account_id"`
	Registrar    string     `json:"registrar"`
	ExpireAt     *time.Time `json:"expire_at"`
	Status       string     `json:"status"`
}

// SetWhois 手动设置某域名的注册商/到期日/状态，并钉住(whois_manual=true)，
// 之后自动同步不再覆盖，直到用户「恢复自动」。用于 WHOIS 识别不到信息的域名兜底。
func (h *DomainHandler) SetWhois(c *gin.Context) {
	uid, _ := c.Get("uid")
	var req whoisManualReq
	if err := c.ShouldBindJSON(&req); err != nil || req.Domain == "" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid params"})
		return
	}
	var d model.Domain
	if u, ok := uid.(uint); ok {
		d.UserID = u
	}
	d.Domain = req.Domain
	d.DnsAccountID = req.DnsAccountID
	if err := h.db.Where("user_id = ? AND domain = ? AND dns_account_id = ?", uid, req.Domain, req.DnsAccountID).
		FirstOrCreate(&d).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "save whois failed: " + err.Error()})
		return
	}
	if err := h.db.Model(&d).Updates(map[string]any{
		"registrar":    req.Registrar,
		"expire_at":    req.ExpireAt,
		"status":       req.Status,
		"whois_manual": true,
		"sync_status":  "manual",
		"sync_error":   "",
		"last_check":   time.Now(),
	}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "save whois failed: " + err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok"})
}

// ClearWhois 取消手动钉住(whois_manual=false)，让下一次自动同步重新以真实 WHOIS 为准。
func (h *DomainHandler) ClearWhois(c *gin.Context) {
	uid, _ := c.Get("uid")
	var req whoisManualReq
	if err := c.ShouldBindJSON(&req); err != nil || req.Domain == "" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid params"})
		return
	}
	res := h.db.Model(&model.Domain{}).
		Where("user_id = ? AND domain = ? AND dns_account_id = ?", uid, req.Domain, req.DnsAccountID).
		Updates(map[string]any{
			"whois_manual": false,
			"sync_status":  "",
			"sync_error":   "",
		})
	if res.Error != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "update whois failed: " + res.Error.Error()})
		return
	}
	if res.RowsAffected == 0 {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok"})
}
