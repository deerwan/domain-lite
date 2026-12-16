# 配置

完整示例见 [`../.env.example`](../.env.example)。前端开发代理可通过 [`../web/.env.development`](../web/.env.development) 的 `VITE_API_TARGET` 配置。

| 变量 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 服务端口 | `8080` |
| `DB_PATH` | SQLite 数据库路径 | `data/domain-lite.db` |
| `APP_KEY_PATH` | 持久化应用主密钥文件路径 | 数据库同目录下的 `.domain-lite.key` |
| `JWT_SECRET` | 仅旧版本升级时临时提供原密钥以迁移数据；新安装无需设置 | 空 |
| `TOKEN_TTL_MINUTES` | Token 有效期（分钟） | `10080` |
| `SYNC_INTERVAL_MIN` | WHOIS 自动同步周期（分钟） | `720` |
| `NOTIFY_ENABLED` | 是否开启临期提醒 | `false` |
| `NOTIFY_TYPE` | 通知渠道：`feishu` / `wecom` / `telegram` / `generic` | `feishu` |
| `NOTIFY_WEBHOOK_URL` | Webhook 地址 | 空 |
| `NOTIFY_CHAT_ID` | Telegram chat_id | 空 |
| `NOTIFY_THRESHOLD_DAYS` | 到期提醒阈值（天） | `30` |

新安装首次启动时，程序会生成 256 位随机主密钥并保存到 `APP_KEY_PATH`。JWT 签名密钥与数据库凭据加密密钥会从主密钥分别派生。主密钥文件权限为 `0600`；备份或迁移时必须与数据库一起保存，丢失后无法解密已保存的 DNS 凭据。

首次管理员不再通过环境变量或固定默认密码创建。服务启动日志会输出一次性初始化口令，在初始化页面输入口令并设置用户名、密码。尚未完成初始化时重启服务会生成并输出新的口令。

旧版本数据库升级说明见[部署文档](deployment.md#从旧版本升级)。
