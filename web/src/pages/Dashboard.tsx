import { useEffect, useRef, useState, type ReactNode } from "react";
import { App, Button, Card, Col, Row, Space, Statistic, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { enrichWhois, getStats } from "@/api/domain";
import { errorMessage } from "@/lib/http";
import { registrarRenewal } from "@/lib/registrar";
import type { ExpiringItem, StatsResult } from "@/types/api";

const emptyStats: StatsResult = {
  total_domains: 0,
  expiring_soon: 0,
  expired: 0,
  ssl_expiring_soon: 0,
  ssl_expired: 0,
  accounts: 0,
  threshold_days: 30,
  by_account: [],
  expiring_list: []
};

export default function Dashboard() {
  const { message } = App.useApp();
  const [stats, setStats] = useState<StatsResult>(emptyStats);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const lastRefresh = useRef(0);

  async function load(refresh = false) {
    if (refresh) {
      const now = Date.now();
      if (now - lastRefresh.current < 2000) return;
      lastRefresh.current = now;
    }
    setLoading(true);
    try {
      const result = await getStats(refresh);
      setStats(result.data);
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function syncNow() {
    setSyncing(true);
    try {
      const result = await enrichWhois();
      const summary = `同步完成：成功 ${result.data.success} / 失败 ${result.data.failed}`;
      if (result.data.failed > 0) {
        message.warning(summary);
      } else {
        message.success(summary);
      }
      await load();
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const expiringColumns: ColumnsType<ExpiringItem> = [
    { title: "域名", dataIndex: "domain", key: "domain", width: 170 },
    { title: "账户", dataIndex: "account_name", key: "account_name", width: 140 },
    { title: "注册商", dataIndex: "registrar", key: "registrar", width: 150 },
    {
      title: "剩余",
      key: "days_left",
      width: 100,
      render: (_value, row) => (
        <Tag color={row.days_left < 0 ? "red" : "orange"}>
          {row.days_left < 0 ? "已过期" : `${row.days_left} 天`}
        </Tag>
      )
    },
    {
      title: "到期日",
      dataIndex: "expire_at",
      key: "expire_at",
      width: 120,
      render: (value: string) => value?.slice(0, 10)
    },
    {
      title: "续费",
      key: "renewal",
      width: 110,
      render: (_value, row) => {
        const link = registrarRenewal(row.registrar);
        return link ? (
          <Button
            type="link"
            size="small"
            onClick={() => window.open(link.url, "_blank", "noopener")}
          >
            {link.label}
          </Button>
        ) : (
          <span className="text-muted">—</span>
        );
      }
    }
  ];

  const accountColumns: ColumnsType<StatsResult["by_account"][number]> = [
    { title: "账户", dataIndex: "account_name", key: "account_name" },
    { title: "域名数", dataIndex: "count", key: "count", width: 100 }
  ];

  return (
    <div>
      <div className="toolbar">
        <TypographyTitle>域名概览</TypographyTitle>
        <Space>
          <Button loading={syncing} onClick={syncNow}>
            立即同步 WHOIS
          </Button>
          <Button loading={loading} onClick={() => void load(true)}>
            刷新
          </Button>
        </Space>
      </div>

      <Row gutter={16}>
        <Col xs={12} sm={6}>
          <Card hoverable>
            <Statistic title="域名总数" value={stats.total_domains} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card hoverable>
            <Statistic title="临期（≤阈值）" value={stats.expiring_soon} />
            <div className="text-muted">阈值 {stats.threshold_days} 天</div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card hoverable>
            <Statistic title="已过期" value={stats.expired} valueStyle={{ color: "#ff4d4f" }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card hoverable>
            <Statistic title="证书临期（≤阈值）" value={stats.ssl_expiring_soon} />
            <div className="text-muted">阈值 {stats.threshold_days} 天</div>
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card hoverable>
            <Statistic
              title="证书已过期"
              value={stats.ssl_expired}
              valueStyle={{ color: "#ff4d4f" }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card hoverable>
            <Statistic title="DNS 账户" value={stats.accounts} />
          </Card>
        </Col>
      </Row>

      <Row gutter={16} style={{ marginTop: 16 }}>
        <Col xs={24} md={14}>
          <Card title="临期域名" loading={loading}>
            <Table
              rowKey={row => `${row.domain}|${row.account_name}`}
              columns={expiringColumns}
              dataSource={stats.expiring_list}
              size="small"
              pagination={false}
              locale={{ emptyText: "没有临期域名" }}
            />
          </Card>
        </Col>
        <Col xs={24} md={10}>
          <Card title="按账户分布">
            <Table
              rowKey="account_id"
              columns={accountColumns}
              dataSource={stats.by_account}
              size="small"
              pagination={false}
              locale={{ emptyText: "暂无账户" }}
            />
          </Card>
        </Col>
      </Row>
    </div>
  );
}

function TypographyTitle({ children }: { children: ReactNode }) {
  return (
    <span style={{ fontSize: 20, fontWeight: 600 }}>{children}</span>
  );
}
