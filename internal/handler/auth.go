package handler

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"domain-lite/internal/config"
	"domain-lite/internal/middleware"
	"domain-lite/internal/model"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// AuthHandler 处理登录/注册/用户信息。
type AuthHandler struct {
	cfg        *config.Config
	db         *gorm.DB
	setupToken string
	setupMu    sync.Mutex
}

func NewAuthHandler(cfg *config.Config, db *gorm.DB, setupToken string) *AuthHandler {
	return &AuthHandler{cfg: cfg, db: db, setupToken: setupToken}
}

var errSetupComplete = errors.New("initial setup already completed")

// NewBootstrapToken creates a one-time secret for first administrator setup.
func NewBootstrapToken() (string, error) {
	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// SetupStatus is public and only reveals whether the first administrator exists.
func (h *AuthHandler) SetupStatus(c *gin.Context) {
	initialized, err := storeHasUsers(h.db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "setup status unavailable"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": gin.H{"initialized": initialized}})
}

type setupReq struct {
	Token    string `json:"token"`
	Username string `json:"username"`
	Password string `json:"password"`
}

// Setup creates the first administrator exactly once.
func (h *AuthHandler) Setup(c *gin.Context) {
	var req setupReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid params"})
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	if err := validateAccount(req.Username, req.Password); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": err.Error()})
		return
	}

	h.setupMu.Lock()
	defer h.setupMu.Unlock()
	if h.setupToken == "" || len(req.Token) != len(h.setupToken) || subtle.ConstantTimeCompare([]byte(req.Token), []byte(h.setupToken)) != 1 {
		c.JSON(http.StatusForbidden, gin.H{"code": 403, "message": "初始化口令无效或已使用"})
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "password hash failed"})
		return
	}
	err = h.db.Transaction(func(tx *gorm.DB) error {
		var count int64
		if err := tx.Model(&model.User{}).Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			return errSetupComplete
		}
		return tx.Create(&model.User{
			Username:     req.Username,
			PasswordHash: string(hash),
			Role:         "admin",
			TokenVersion: 1,
		}).Error
	})
	if errors.Is(err, errSetupComplete) {
		h.setupToken = ""
		c.JSON(http.StatusConflict, gin.H{"code": 409, "message": "初始化已完成"})
		return
	}
	if err != nil {
		c.JSON(http.StatusConflict, gin.H{"code": 409, "message": "无法创建管理员；用户名可能已被占用"})
		return
	}
	h.setupToken = ""
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok"})
}

func validateAccount(username, password string) error {
	if n := utf8.RuneCountInString(username); n < 2 || n > 64 {
		return errors.New("用户名长度需为 2 到 64 个字符")
	}
	if len(password) < 12 || len(password) > 72 {
		return errors.New("密码长度需为 12 到 72 个字节")
	}
	return nil
}

func storeHasUsers(db *gorm.DB) (bool, error) {
	var count int64
	if err := db.Model(&model.User{}).Count(&count).Error; err != nil {
		return false, err
	}
	return count > 0, nil
}

type loginReq struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// 登录失败锁定：同一账号连续失败超过阈值后临时锁定，防暴力破解。
// 基于账号名（而非 IP）计数，避免反代后 IP 不准确导致的误判/绕过。
const (
	loginMaxFails   = 5
	loginLockWindow = 15 * time.Minute
)

var (
	loginFailsMu     sync.Mutex
	loginFailCounts  = make(map[string]int)
	loginFailSeen    = make(map[string]time.Time)
	loginLockedUntil = make(map[string]time.Time)
)

// loginMaxTracked 限制按用户名记录的失败次数，避免任意用户名把内存撑大。
const loginMaxTracked = 4096

func loginCheckLocked(username string) (bool, time.Duration) {
	loginFailsMu.Lock()
	defer loginFailsMu.Unlock()
	if t, ok := loginLockedUntil[username]; ok {
		if time.Now().Before(t) {
			return true, t.Sub(time.Now())
		}
		delete(loginLockedUntil, username)
		delete(loginFailCounts, username)
		delete(loginFailSeen, username)
	}
	return false, 0
}

func loginFail(username string) {
	loginFailsMu.Lock()
	defer loginFailsMu.Unlock()
	now := time.Now()
	loginFailCounts[username]++
	loginFailSeen[username] = now
	if len(loginFailSeen) > loginMaxTracked {
		for name, seen := range loginFailSeen {
			if now.Sub(seen) > loginLockWindow {
				delete(loginFailSeen, name)
				delete(loginFailCounts, name)
			}
		}
		if len(loginFailSeen) > loginMaxTracked {
			loginFailSeen = make(map[string]time.Time)
			loginFailCounts = make(map[string]int)
		}
	}
	if loginFailCounts[username] >= loginMaxFails {
		loginLockedUntil[username] = now.Add(loginLockWindow)
		delete(loginFailCounts, username)
		delete(loginFailSeen, username)
	}
}

func loginSuccess(username string) {
	loginFailsMu.Lock()
	defer loginFailsMu.Unlock()
	delete(loginFailCounts, username)
	delete(loginFailSeen, username)
	delete(loginLockedUntil, username)
}

// Login 校验凭据并返回 JWT。
func (h *AuthHandler) Login(c *gin.Context) {
	var req loginReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid params"})
		return
	}
	// 先检查是否处于锁定状态
	if locked, remain := loginCheckLocked(req.Username); locked {
		c.JSON(http.StatusTooManyRequests, gin.H{
			"code":    429,
			"message": "too many failed login attempts, try again later: " + remain.Round(time.Minute).String(),
		})
		return
	}
	var user model.User
	err := h.db.Where("username = ?", req.Username).First(&user).Error
	if err != nil || bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)) != nil {
		// 用户不存在或密码错误都计入失败，避免账号枚举
		loginFail(req.Username)
		c.JSON(http.StatusUnauthorized, gin.H{"code": 401, "message": "invalid username or password"})
		return
	}
	loginSuccess(req.Username)
	token, err := middleware.GenerateToken(h.cfg, user.ID, user.Role, user.TokenVersion)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "token gen failed"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": gin.H{
		"token": token,
		"user":  gin.H{"id": user.ID, "username": user.Username, "role": user.Role},
	}})
}

// Me 返回当前登录用户信息。
func (h *AuthHandler) Me(c *gin.Context) {
	uid, _ := c.Get("uid")
	var user model.User
	if err := h.db.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "user not found"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok", "data": gin.H{
		"id": user.ID, "username": user.Username, "role": user.Role,
	}})
}

type updateAccountReq struct {
	Username        string `json:"username"`
	CurrentPassword string `json:"current_password"`
	NewPassword     string `json:"new_password"`
}

// UpdateAccount changes the current administrator's username and/or password.
func (h *AuthHandler) UpdateAccount(c *gin.Context) {
	uid, _ := c.Get("uid")
	var req updateAccountReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "invalid params"})
		return
	}
	req.Username = strings.TrimSpace(req.Username)
	if n := utf8.RuneCountInString(req.Username); n < 2 || n > 64 {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "用户名长度需为 2 到 64 个字符"})
		return
	}
	if req.CurrentPassword == "" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "请输入当前密码"})
		return
	}
	if req.NewPassword != "" && (len(req.NewPassword) < 12 || len(req.NewPassword) > 72) {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "新密码长度需为 12 到 72 个字节"})
		return
	}

	var user model.User
	if err := h.db.First(&user, uid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{"code": 404, "message": "user not found"})
		return
	}
	if bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.CurrentPassword)) != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"code": 401, "message": "当前密码不正确"})
		return
	}
	if req.Username == user.Username && req.NewPassword == "" {
		c.JSON(http.StatusBadRequest, gin.H{"code": 400, "message": "没有需要保存的修改"})
		return
	}
	updates := map[string]any{
		"username":      req.Username,
		"token_version": user.TokenVersion + 1,
	}
	if req.NewPassword != "" {
		hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"code": 500, "message": "password hash failed"})
			return
		}
		updates["password_hash"] = string(hash)
	}
	if err := h.db.Model(&user).Updates(updates).Error; err != nil {
		c.JSON(http.StatusConflict, gin.H{"code": 409, "message": "用户名已被占用或保存失败"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"code": 0, "message": "ok"})
}
