# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Early releases are documented in [GitHub Releases](https://github.com/deerwan/domain-lite/releases).

## [Unreleased]

## [3.0.0] - 2026-12-18

### Added

- SSL 证书到期监控：只读检查域名 443 端口证书，展示签发者/到期日并纳入临期通知
- 通知渠道新增邮件 SMTP（网页配置，密码加密保存且不回显）与钉钉 Webhook
- 解析记录新增/修改/删除前支持只读 dry-run/diff 预览，并提示重复记录、CNAME apex、MX 代理等风险
- 域名、解析记录、变更日志支持搜索、筛选、分页与 CSV 导出
- 新增 GitHub Actions CI，执行 Go vet/test 与前端类型检查/构建

### Fixed

- 共享同一个 DomainHandler 实例，使手动 WHOIS 同步与定时同步真正互斥
- 静态入口不再被缓存，哈希资源使用长期缓存，缺失静态资源返回 404
- 通知失败日志对 Webhook URL 脱敏，并校验 Telegram 业务响应
- 手动钉住的 WHOIS 信息不再被失败的自动同步标记为「同步失败」

### Removed

- 移除旧版 `JWT_SECRET` 密钥迁移逻辑、`migrate-credentials` 命令与相关启动参数
- 移除旧版明文 `AccessKey` 兼容字段与回落读取逻辑
- 文档不再提供旧版默认管理员环境变量说明，统一为一次性初始化口令流程
- **破坏性变更**：不再支持复用旧数据库升级，必须使用全新数据卷部署并重新创建管理员与 DNS 账户

## [2.4.0] - 2026-12-18

### Added

- 登录页与初始化页视觉改版，新增主题切换入口
- 新增界面设置抽屉，可切换浅色、深色与跟随系统主题

### Changed

- 域名列表说明调整为「聚合 DNS 账户域名」，与当前实现保持一致
- 同步更新项目结构文档与登录页静态资源

### Fixed

- `make build` 拷贝前端产物时生成嵌套 `dist/dist`，导致嵌入的前端无法访问
- GoDaddy 同名多值记录在更新/删除时被整组覆盖或删除
- Cloudflare、阿里云、DNSPod、Namecheap、Spaceship、GoDaddy 域名/记录列表未分页，数据量大时静默缺失
- Namecheap 对 `co.uk`、`com.cn` 等多段 TLD 的域名词缀拆分错误
- zone 缓存被并发请求原地修改导致的数据竞争与缓存污染
- SQLite 未启用 WAL/busy_timeout，且部分数据库写入错误被忽略
- 手动刷新与定时任务可能并发触发全量 WHOIS 同步
- WHOIS 查询在所有候选层级失败后重复请求一次
- 前端域名表格 `rowKey` 在域名归属多个账户时冲突

## [2.3.0] - 2026-12-16

### Added

- 首次启动口令初始化管理员，支持网页修改用户名和密码及命令行重置密码
- 自动生成并持久化应用主密钥，分离 JWT 签名与凭据加密密钥

### Changed

- Docker Compose 首次部署无需预设 `JWT_SECRET` 或管理员默认密码
- DNS 服务商 AccessKey 改为加密存储，并支持旧版数据迁移

### Security

- 修改管理员账户信息或重置密码后，撤销此前签发的登录令牌

## [2.2.0] - 2026-12-16

### Added

- Docker 镜像新增 `linux/arm/v7` 架构，覆盖 32 位 ARM 设备

### Changed

- Dockerfile 构建阶段固定在 `BUILDPLATFORM`
- Go 后端按 `TARGETARCH` / `TARGETVARIANT` 交叉编译，前端静态产物与架构解耦

## [2.1.0] - 2026-12-16

### Added

- 全局菜单搜索：支持 `Ctrl/Cmd + K` 打开、↑↓ 选择、Enter 跳转和关键词高亮
- 主题系统：浅色、深色、自动（跟随系统 `prefers-color-scheme`）
- 桌面端侧栏折叠与移动端抽屉导航，支持 `Ctrl/Cmd + B` 快捷切换
- 错误边界和 404 页面，避免未知路由静默跳转
- 用户头像下拉菜单，退出登录不再单独占用顶栏按钮
- 项目 Logo，并用于浏览器标签、侧栏、抽屉标题和登录页
- README 动态徽章与按主题拆分的 `docs/` 文档目录

### Changed

- 前端从 pure-admin-thin 重写为 React 18 + Vite 6 + Ant Design 5
- 页面改为路由级懒加载，并拆分 React / Ant Design / HTTP vendor chunk
- Dockerfile 改为 React 构建方式，使用 pnpm 12.16.1
- README 精简为项目概览，部署、配置、开发和目录结构移入 `docs/`
- LICENSE 更正为 MIT，仅保留 deerwan 版权声明
- 前端版本号升级至 2.1.0

### Removed

- 移除旧 pure-admin-thin Vue 前端及其构建、代码检查和提交钩子配置

### Fixed

- 401 响应时同步清理前端登录态，避免 token 失效后继续请求或白屏
- 移动端抽屉移除左上角关闭按钮，改为点击遮罩关闭
- README 中 Docker run 示例的 `JWT_SECRET` 转义错误

### Security

- 升级 `react-router-dom` 至 7.x，修复 ReDoS、开放重定向等 4 个安全漏洞

[Unreleased]: https://github.com/deerwan/domain-lite/compare/v3.0.0...HEAD
[3.0.0]: https://github.com/deerwan/domain-lite/compare/v2.4.0...v3.0.0
[2.4.0]: https://github.com/deerwan/domain-lite/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/deerwan/domain-lite/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/deerwan/domain-lite/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/deerwan/domain-lite/compare/v1.0.1...v2.1.0
