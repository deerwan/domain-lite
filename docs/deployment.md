# 部署

## Docker

```bash
docker run -d \
  --name domain-lite \
  -p 8080:8080 \
  -v domain-lite-data:/data \
  --restart unless-stopped \
  mrdeer1997/domain-lite:latest
```

SQLite 数据库和自动生成的应用主密钥都保存在 `/data` 卷中。启动后运行 `docker logs domain-lite`，从日志复制一次性初始化口令，然后访问 `http://服务器地址:8080` 创建管理员。口令只在当前进程有效；未完成初始化前重启服务会生成新口令。

### 从旧版本升级

升级前先停止旧版容器并备份 SQLite 数据库。旧版本没有独立的主密钥文件，升级时必须临时提供旧版实际使用的 `JWT_SECRET`，程序会创建主密钥文件并迁移加密数据。使用本项目旧版 Compose 默认值的安装，其旧密钥是 `change-me-in-production`；如果之前通过 `.env` 设置过 `JWT_SECRET`，必须使用那个值。保留现有 Docker 数据卷，不要在停止容器时删除数据卷。

使用新版 `docker-compose.yml` 和新镜像后，先执行一次迁移命令：

```bash
docker compose run --rm \
  -e JWT_SECRET='旧版实际使用的密钥' \
  domain-lite migrate-credentials
```

迁移成功后，`/data/.domain-lite.key` 已保存新派生密钥所需的主密钥；之后运行 `docker compose up -d`，不再设置 `JWT_SECRET`。备份时始终同时备份数据库和 `.domain-lite.key`。如果旧数据库已经存在但密钥文件丢失，且原 `JWT_SECRET` 也无法找回，程序会拒绝启动，因为无法安全恢复已加密的 DNS 凭据。

### 忘记管理员密码

在容器中运行以下命令会生成随机新密码、撤销已有登录令牌，并只输出一次新密码：

```bash
docker compose exec domain-lite domain-lite reset-password
```

将输出的密码保存到安全位置并立即登录修改。

## 发布

发布 GitHub Release 时会触发 `.github/workflows/docker-publish.yml`，构建并推送 Docker 镜像。当前版本：`v2.4.0`。

镜像支持 `linux/amd64`、`linux/arm64`、`linux/arm/v7`。

镜像仓库：<https://hub.docker.com/r/mrdeer1997/domain-lite>
