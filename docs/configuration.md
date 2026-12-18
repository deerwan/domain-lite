# 配置

完整示例见 [`../.env.example`](../.env.example)。前端开发代理可通过 [`../web/.env.development`](../web/.env.development) 的 `VITE_API_TARGET` 配置。

| 变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务端口 | `8080` |
| `DB_PATH` | SQLite 数据库路径 | `data/domain-lite.db` |
| `APP_KEY_PATH` | 持久化应用主密钥文件路径 | 数据库同目录下的 `.domain-lite.key` |
| `TOKEN_TTL_MINUTES` | Token 有效期（分钟） | `10080` |
| `SYNC_INTERVAL_MIN` | WHOIS 自动同步周期（分钟） | `720` |
| `NOTIFY_ENABLED` | 是否开启临期提醒 | `false` |
| `NOTIFY_TYPE` | 通知渠道：`feishu` / `wecom` / `dingtalk` / `telegram` / `email` / `generic` | `feishu` |
| `NOTIFY_WEBHOOK_URL` | Webhook 地址 | 空 |
| `NOTIFY_CHAT_ID` | Telegram chat_id / 邮件收件人（逗号或分号分隔） | 空 |
| `NOTIFY_THRESHOLD_DAYS` | 到期提醒阈值（天） | `30` |
| `SMTP_HOST` | 邮件 SMTP 服务器 | 空 |
| `SMTP_PORT` | SMTP 端口 | `587` |
| `SMTP_USERNAME` | SMTP 用户名 | 空 |
| `SMTP_PASSWORD` | SMTP 密码 | 空 |
| `SMTP_FROM` | 发件人地址（留空则使用 SMTP 用户名） | 空 |
| `SMTP_TLS` | SMTP 加密方式：`starttls` / `ssl` / `none` | `starttls` |

邮件 SMTP 参数优先使用通知设置页保存的加密配置，以下环境变量仅作为兜底。`SMTP_TLS=ssl` 通常用于 465 端口，`starttls` 通常用于 587 端口；`none` 仅建议用于可信内网。钉钉渠道当前使用 Webhook 自定义关键词或 IP 白名单安全模式，不包含加签密钥。

新安装首次启动时，程序会生成 256 位随机主密钥并保存到 `APP_KEY_PATH`。JWT 签名密钥与数据库凭据加密密钥会从主密钥分别派生。主密钥文件权限为 `0600`；备份或迁移时必须与数据库一起保存，丢失后无法解密已保存的 DNS 凭据。

首次管理员通过服务启动日志中的一次性初始化口令创建。尚未完成初始化时重启服务会生成并输出新的口令。

本版本不兼容旧版数据，必须使用全新的数据卷部署，不能复用旧数据库。详见[部署文档](deployment.md#旧版本升级策略)。
