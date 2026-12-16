# 本地开发

需要 Go 1.22+、Node 20+、pnpm 12+。

## 后端

```bash
JWT_SECRET=domain-lite-local-dev-secret \
ADMIN_USERNAME=admin \
ADMIN_PASSWORD=admin123 \
go run ./cmd/server
```

后端监听 `:8080`。

## 前端

```bash
cd web
pnpm install
pnpm dev
```

前端监听 `:8848`，`/api` 会代理到 `http://localhost:8080`。打开 http://localhost:8848 ，默认开发账号：`admin` / `admin123`。

## 构建与运行

```bash
make build
./domain-lite
```

`make build` 会依次构建前端、复制 `web/dist` 到 `internal/static/dist`，再编译 Go 二进制。

## 前端脚本

在 `web/` 目录下：

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动开发服务器 |
| `pnpm typecheck` | TypeScript 类型检查 |
| `pnpm build` | 类型检查 + 生产构建 |
| `pnpm preview` | 预览构建产物 |
