# DomainLite

[![license](https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square)](LICENSE)
[![docker pulls](https://img.shields.io/docker/pulls/mrdeer1997/domain-lite?label=docker%20pulls&style=flat-square)](https://hub.docker.com/r/mrdeer1997/domain-lite)
[![release](https://img.shields.io/github/v/release/deerwan/domain-lite?label=release&style=flat-square)](https://github.com/deerwan/domain-lite/releases/latest)
[![Stars](https://img.shields.io/github/stars/deerwan/domain-lite?style=social)](https://github.com/deerwan/domain-lite/stargazers)
[![Forks](https://img.shields.io/github/forks/deerwan/domain-lite?style=social)](https://github.com/deerwan/domain-lite/forks)

轻量域名与 DNS 解析管理后台。后端是 Go 单二进制，前端用 React + Ant Design 构建，构建产物通过 Go `embed` 打进二进制，部署时只需要一个容器或可执行文件。

## 功能

- 域名概览：总量、即将到期、已过期等统计
- 域名列表：聚合 DNS 账户域名、批量 WHOIS 刷新、手动校准并钉住到期信息
- SSL 证书到期监控：只读检查 443 证书、Dashboard 统计、到期通知
- 域名、解析记录、变更日志支持搜索、筛选、分页和 CSV 导出
- 解析记录新增/修改/删除前支持只读 diff 预览与风险提示
- DNS 账户：支持 Cloudflare、阿里云、腾讯云等服务商
- DNS 解析：区域与记录增删改查、变更日志
- 通知设置：飞书、企业微信、钉钉、Telegram、邮件 SMTP、通用 Webhook 临期提醒
- 到期日历：按日期查看域名到期分布
- 首次部署通过日志口令创建管理员，网页内可修改用户名和密码
- 全局菜单搜索：`Ctrl/Cmd + K`
- 侧栏折叠与移动端抽屉：`Ctrl/Cmd + B`
- 主题：浅色 / 深色 / 自动（跟随系统）

## 技术栈

- 后端：Go、Gin、GORM、SQLite、JWT、Go embed
- 前端：React 18、TypeScript、Vite 6、Ant Design 5、React Router 7、Zustand、Axios
- 数据库：SQLite，无需额外数据库服务
- 包管理：Go Modules、pnpm

## 许可证

MIT License，见 [LICENSE](LICENSE)。
