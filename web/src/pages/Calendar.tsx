import { useEffect, useState, type ReactNode } from "react";
import { App, Alert, Button, Calendar, Card, Spin, Space } from "antd";
import dayjs, { type Dayjs } from "dayjs";
import { listDiscoveredDomains } from "@/api/domain";
import { errorMessage } from "@/lib/http";
import { registrarRenewal } from "@/lib/registrar";
import type { DiscoveredDomain } from "@/types/api";

function daysUntil(expire: string): number {
  return Math.floor((new Date(expire).getTime() - Date.now()) / 86400000);
}

function dotColor(expire: string): string {
  const days = daysUntil(expire);
  if (days < 0 || days <= 30) return "#ff4d4f";
  if (days <= 90) return "#fa8c16";
  return "#52c41a";
}

export default function CalendarPage() {
  const { message } = App.useApp();
  const [map, setMap] = useState<Record<string, DiscoveredDomain[]>>({});
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const result = await listDiscoveredDomains();
      const next: Record<string, DiscoveredDomain[]> = {};
      for (const domain of result.data || []) {
        if (!domain.expire_at) continue;
        const day = domain.expire_at.slice(0, 10);
        (next[day] ||= []).push(domain);
      }
      setMap(next);
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const cellRender = (current: Dayjs, info: { type: string; originNode?: ReactNode }): ReactNode => {
    if (info.type !== "date") return info.originNode;
    const key = current.format("YYYY-MM-DD");
    const items = map[key] || [];
    return (
      <div style={{ minHeight: 56 }}>
        <div style={{ fontSize: 12 }}>{current.date()}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {items.map(item => (
            <div
              key={item.domain}
              className="calendar-domain"
              style={{
                background: `${dotColor(item.expire_at as string)}22`,
                color: dotColor(item.expire_at as string)
              }}
              title={`${item.domain}（剩 ${daysUntil(item.expire_at as string)} 天）`}
              onClick={() => {
                const link = registrarRenewal(item.registrar);
                if (link) window.open(link.url, "_blank", "noopener");
              }}
            >
              {item.domain}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <Card>
      <div className="toolbar">
        <span style={{ fontSize: 18, fontWeight: 600 }}>到期日历</span>
        <Space size={12} wrap>
          <span className="text-muted">
            <i className="dot expired" /> 已过期
          </span>
          <span className="text-muted">
            <i className="dot soon" /> 30 天内
          </span>
          <span className="text-muted">
            <i className="dot warn" /> 90 天内
          </span>
          <span className="text-muted">
            <i className="dot ok" /> 正常
          </span>
          <Button loading={loading} onClick={() => void load()}>
            刷新
          </Button>
        </Space>
      </div>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="点击域名可打开对应注册商的续费页面（如已识别）。"
      />
      <Spin spinning={loading}>
        <Calendar cellRender={cellRender} />
      </Spin>
    </Card>
  );
}
