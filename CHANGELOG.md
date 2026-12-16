# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

Early releases are documented in [GitHub Releases](https://github.com/deerwan/domain-lite/releases).

## [Unreleased]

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

[Unreleased]: https://github.com/deerwan/domain-lite/compare/v2.3.0...HEAD
[2.3.0]: https://github.com/deerwan/domain-lite/compare/v2.2.0...v2.3.0
[2.2.0]: https://github.com/deerwan/domain-lite/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/deerwan/domain-lite/compare/v1.0.1...v2.1.0
