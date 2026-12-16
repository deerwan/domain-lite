# 部署

## Docker

```bash
docker run -d \
  --name domain-lite \
  -p 8080:8080 \
  -e JWT_SECRET="$(openssl rand -base64 32)" \
  -e ADMIN_USERNAME=myadmin \
  -e ADMIN_PASSWORD=mypassword \
  -v domain-lite-data:/data \
  --restart unless-stopped \
  mrdeer1997/domain-lite:latest
```

`JWT_SECRET` 必须显式设置，缺失时程序会启动失败。SQLite 数据库保存在 `/data` 卷中。

## 发布

发布 GitHub Release 时会触发 `.github/workflows/docker-publish.yml`，构建并推送 Docker 镜像。当前版本：`v2.2.0`。

镜像支持 `linux/amd64`、`linux/arm64`、`linux/arm/v7`。

镜像仓库：<https://hub.docker.com/r/mrdeer1997/domain-lite>
