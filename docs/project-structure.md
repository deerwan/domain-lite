# 项目结构

```text
cmd/server/              程序入口
internal/                配置、路由、处理器、模型、通知、WHOIS、provider 等
web/
  public/logo.svg        Logo 与 favicon
  src/api/               接口封装
  src/components/        错误边界、全局搜索、鉴权包装、主题切换
  src/config/            共享菜单配置
  src/layout/            主布局、侧栏与顶栏
  src/lib/               HTTP 客户端、注册商工具
  src/pages/             页面组件
  src/store/             鉴权与 UI 状态
```
