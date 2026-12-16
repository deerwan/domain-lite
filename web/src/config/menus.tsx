import type { ReactNode } from "react";
import {
  BellOutlined,
  CalendarOutlined,
  CloudOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  GlobalOutlined
} from "@ant-design/icons";

export interface MenuEntry {
  key: string;
  label: string;
  icon: ReactNode;
  keywords?: string;
}

export const menuEntries: MenuEntry[] = [
  {
    key: "/",
    label: "域名概览",
    icon: <DashboardOutlined />,
    keywords: "首页 总览 dashboard"
  },
  {
    key: "/domains",
    label: "域名列表",
    icon: <GlobalOutlined />,
    keywords: "域名 whois 到期"
  },
  {
    key: "/dns-accounts",
    label: "DNS 账户",
    icon: <CloudOutlined />,
    keywords: "cloudflare aliyun 服务商"
  },
  {
    key: "/dns-records",
    label: "DNS 解析",
    icon: <DatabaseOutlined />,
    keywords: "记录 record zone"
  },
  {
    key: "/notify",
    label: "通知设置",
    icon: <BellOutlined />,
    keywords: "webhook 飞书 企业微信 telegram"
  },
  {
    key: "/calendar",
    label: "到期日历",
    icon: <CalendarOutlined />,
    keywords: "日历 到期 提醒"
  },
  {
    key: "/record-logs",
    label: "变更日志",
    icon: <FileTextOutlined />,
    keywords: "日志 审计 记录"
  }
];
