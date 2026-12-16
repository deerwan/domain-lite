# 配置

完整示例见 [`../.env.example`](../.env.example)。前端开发代理可通过 [`../web/.env.development`](../web/.env.development) 的 `VITE_API_TARGET` 配置。

| 变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务端口 | `8080` |
| `JWT_SECRET` | JWT 签名密钥，**生产必须显式设置** | 无，缺失则启动失败 |
| `ADMIN_USERNAME` | 首次初始化管理员用户名 | `admin` |
| `ADMIN_PASSWORD` | 首次初始化管理员密码 | `admin123` |
| `DB_PATH` | SQLite 数据库路径 | `data/domain-lite.db` |
| `TOKEN_TTL_MINUTES` | Token 有效期（分钟） | `10080` |
| `SYNC_INTERVAL_MIN` | WHOIS 自动同步周期（分钟） | `720` |
| `NOTIFY_ENABLED` | 是否开启临期提醒 | `false` |
| `NOTIFY_TYPE` | 通知渠道：`feishu` / `wecom` / `telegram` / `generic` | `feishu` |
| `NOTIFY_WEBHOOK_URL` | Webhook 地址 | 空 |
| `NOTIFY_CHAT_ID` | Telegram chat_id | 空 |
| `NOTIFY_THRESHOLD_DAYS` | 到期提醒阈值（天） | `30` |
