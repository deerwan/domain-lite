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

### 旧版本升级策略

当前版本不再兼容旧版部署方式或旧版数据，**必须全新部署**。旧数据库不会自动导入，旧版环境变量和迁移命令均不再支持。

从旧版本迁移时请按以下步骤操作：

1. 停止旧容器并自行备份旧 SQLite 数据库与 `.domain-lite.key`（如存在）。
2. 使用新的数据卷启动新容器，不要挂载或复用旧 `/data` 卷。
3. 从启动日志复制一次性初始化口令，重新创建管理员。
4. 重新添加 DNS 账户、通知设置，并等待一次 WHOIS 同步。

旧数据不会自动导入。需要保留历史数据时，请在旧环境中人工导出后再在新实例中重新配置。

### 忘记管理员密码

在容器中运行以下命令会生成随机新密码、撤销已有登录令牌，并只输出一次新密码：

```bash
docker compose exec domain-lite domain-lite reset-password
```

将输出的密码保存到安全位置并立即登录修改。

## 发布

发布 GitHub Release 时会触发 `.github/workflows/docker-publish.yml`，构建并推送 Docker 镜像。当前版本：`v3.0.0`。

镜像支持 `linux/amd64`、`linux/arm64`、`linux/arm/v7`。

镜像仓库：<https://hub.docker.com/r/mrdeer1997/domain-lite>
