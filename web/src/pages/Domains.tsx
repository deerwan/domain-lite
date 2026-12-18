import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { App, Button, Card, DatePicker, Form, Input, Modal, Alert, Space, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs, { type Dayjs } from "dayjs";
import {
  clearDomainWhois,
  enrichWhois,
  listDiscoveredDomains,
  setDomainWhois
} from "@/api/domain";
import { errorMessage } from "@/lib/http";
import { registrarRenewal } from "@/lib/registrar";
import type { DiscoveredDomain } from "@/types/api";

function daysUntil(expire: string): number {
  return Math.floor((new Date(expire).getTime() - Date.now()) / 86400000);
}

function expireColor(expire?: string): string {
  if (!expire) return "#8c8c8c";
  const days = daysUntil(expire);
  if (days < 0 || days <= 30) return "#ff4d4f";
  if (days <= 90) return "#fa8c16";
  return "#52c41a";
}

function expireText(expire: string): string {
  const days = daysUntil(expire);
  return days < 0 ? `已过期 ${-days} 天` : `剩 ${days} 天`;
}

function statusType(status?: string): "success" | "error" | "warning" {
  if (!status) return "warning";
  const low = status.toLowerCase();
  if (low.includes("hold") || low.includes("redemption") || low.includes("pendingdelete")) {
    return "error";
  }
  if (low.includes("ok") || low.includes("active")) return "success";
  return "warning";
}

function typeLabel(type: string): string {
  if (type === "aliyun") return "阿里云 DNS";
  if (type === "cloudflare") return "Cloudflare";
  return type;
}

interface ManualValues {
  registrar?: string;
  expire_at?: Dayjs | null;
  status?: string;
}

export default function Domains() {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const [list, setList] = useState<DiscoveredDomain[]>([]);
  const [errors, setErrors] = useState<Array<{ account?: string; error?: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const lastRefresh = useRef(0);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualRow, setManualRow] = useState<DiscoveredDomain | null>(null);
  const [form] = Form.useForm<ManualValues>();

  async function load(refresh = false) {
    if (refresh) {
      const now = Date.now();
      if (now - lastRefresh.current < 2000) return;
      lastRefresh.current = now;
    }
    setLoading(true);
    try {
      const result = await listDiscoveredDomains(refresh);
      setErrors(result.errors || []);
      setList(result.data || []);
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function enrich() {
    setEnriching(true);
    try {
      const result = await enrichWhois();
      const { total, success, failed } = result.data;
      if (failed > 0) {
        message.warning(`WHOIS 刷新完成：成功 ${success}/${total}，失败 ${failed}`);
      } else {
        message.success(`WHOIS 刷新完成：成功 ${success}/${total}`);
      }
      await load();
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setEnriching(false);
    }
  }

  function openManual(row: DiscoveredDomain) {
    setManualRow(row);
    form.setFieldsValue({
      registrar: row.registrar || "",
      expire_at: row.expire_at ? dayjs(row.expire_at.slice(0, 10)) : null,
      status: row.status || ""
    });
    setManualOpen(true);
  }

  async function saveManual() {
    if (!manualRow) return;
    const values = await form.validateFields();
    setManualSaving(true);
    try {
      await setDomainWhois({
        domain: manualRow.domain,
        dns_account_id: manualRow.account_id,
        registrar: values.registrar,
        expire_at: values.expire_at ? values.expire_at.toISOString() : null,
        status: values.status
      });
      message.success("已保存并钉住");
      setManualOpen(false);
      await load();
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setManualSaving(false);
    }
  }

  function restoreAuto(row: DiscoveredDomain) {
    modal.confirm({
      title: "恢复自动",
      content: `确定恢复「${row.domain}」的自动同步？下次刷新将以真实 WHOIS 为准。`,
      okText: "确认",
      cancelText: "取消",
      onOk: async () => {
        try {
          await clearDomainWhois({ domain: row.domain, dns_account_id: row.account_id });
          message.success("已恢复自动");
          await load();
        } catch (error) {
          message.error(errorMessage(error));
        }
      }
    });
  }

  function manage(row: DiscoveredDomain) {
    navigate(`/dns-records?account=${row.account_id}&zone=${encodeURIComponent(row.zone_id)}`);
  }

  const columns: ColumnsType<DiscoveredDomain> = [
    { title: "域名", dataIndex: "domain", key: "domain", width: 190 },
    {
      title: "来源",
      key: "source",
      width: 200,
      render: (_value, row) => (
        <Tag color={row.account_type === "cloudflare" ? "gold" : "green"}>
          {typeLabel(row.account_type)} · {row.account_name}
        </Tag>
      )
    },
    {
      title: "Zone ID",
      dataIndex: "zone_id",
      key: "zone_id",
      width: 160,
      ellipsis: true
    },
    {
      title: "注册商",
      dataIndex: "registrar",
      key: "registrar",
      width: 160,
      render: (value: string | undefined, row) => (
        <span>
          {value || "—"}
          {row.whois_manual && (
            <Tag color="blue" style={{ marginLeft: 6 }}>
              手动
            </Tag>
          )}
        </span>
      )
    },
    {
      title: "到期日",
      dataIndex: "expire_at",
      key: "expire_at",
      width: 190,
      render: (value: string | undefined) =>
        value ? (
          <span style={{ color: expireColor(value), fontWeight: 600 }}>
            {value.slice(0, 10)}{" "}
            <span style={{ fontSize: 12 }}>{expireText(value)}</span>
          </span>
        ) : (
          <span className="text-muted">未查询</span>
        )
    },
    {
      title: "状态",
      dataIndex: "status",
      key: "status",
      width: 120,
      render: (value: string | undefined) =>
        value ? <Tag color={statusType(value)}>{value}</Tag> : <span className="text-muted">—</span>
    },
    {
      title: "同步",
      key: "sync",
      width: 140,
      render: (_value, row) => {
        if (row.sync_error) {
          return (
            <Tooltip title={`失败原因：${row.sync_error}`}>
              <Tag color="red">同步失败</Tag>
            </Tooltip>
          );
        }
        if (row.whois_manual) return <Tag color="blue">手动钉住</Tag>;
        if (row.sync_status === "empty") return <Tag color="orange">未同步到数据</Tag>;
        if (row.sync_status === "ok") return <Tag color="green">已同步</Tag>;
        return <Tag>未同步</Tag>;
      }
    },
    {
      title: "操作",
      key: "actions",
      width: 280,
      render: (_value, row) => {
        const renewal = registrarRenewal(row.registrar);
        return (
          <Space size={0} wrap>
            <Button type="link" size="small" onClick={() => manage(row)}>
              管理解析
            </Button>
            {renewal && (
              <Button
                type="link"
                size="small"
                onClick={() => window.open(renewal.url, "_blank", "noopener")}
              >
                续费
              </Button>
            )}
            <Button type="link" size="small" onClick={() => openManual(row)}>
              {row.whois_manual ? "编辑" : "手动设置"}
            </Button>
            {row.whois_manual && (
              <Button type="link" size="small" onClick={() => restoreAuto(row)}>
                恢复自动
              </Button>
            )}
          </Space>
        );
      }
    }
  ];

  useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <Card>
        <div className="toolbar">
          <span style={{ fontSize: 18, fontWeight: 600 }}>域名列表</span>
          <Space>
            <span className="text-muted">共 {list.length} 个域名</span>
            <Button loading={enriching} onClick={() => void enrich()}>
              刷新到期信息
            </Button>
            <Button type="primary" loading={loading} onClick={() => void load(true)}>
              刷新
            </Button>
          </Space>
        </div>
        {!loading && errors.length > 0 && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message={`${errors.length} 个账户识别失败`}
            description={errors.map(e => `${e.account}: ${e.error}`).join("；")}
          />
        )}
        <Table
          rowKey={row => `${row.domain}|${row.account_id}`}
          loading={loading}
          columns={columns}
          dataSource={list}
          bordered
          scroll={{ x: 1300 }}
          locale={{ emptyText: "暂无域名，请先在「DNS 账户」添加账户并测试通过" }}
        />
      </Card>

      <Modal
        title="手动设置到期信息"
        open={manualOpen}
        width={460}
        okText="保存"
        cancelText="取消"
        confirmLoading={manualSaving}
        onOk={() => void saveManual()}
        onCancel={() => setManualOpen(false)}
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="保存后该域名将被钉住，自动刷新与后台同步不再覆盖这些值，可随时「恢复自动」。"
        />
        <Form form={form} layout="horizontal" labelCol={{ span: 5 }}>
          <Form.Item label="域名">
            <Input value={manualRow?.domain} disabled />
          </Form.Item>
          <Form.Item label="注册商" name="registrar">
            <Input placeholder="如 GoDaddy、阿里云" />
          </Form.Item>
          <Form.Item label="到期日" name="expire_at">
            <DatePicker style={{ width: "100%" }} placeholder="选择到期日" />
          </Form.Item>
          <Form.Item label="状态" name="status">
            <Input placeholder="如 ok、clientHold" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
