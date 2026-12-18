import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { App, Button, Card, DatePicker, Form, Input, Modal, Alert, Select, Space, Table, Tag, Tooltip } from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs, { type Dayjs } from "dayjs";
import {
  checkSsl,
  clearDomainWhois,
  enrichWhois,
  listDiscoveredDomains,
  setDomainWhois
} from "@/api/domain";
import { downloadCsv } from "@/lib/csv";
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

type ExpiryFilter = "all" | "expired" | "soon30" | "soon90" | "unqueried";

export default function Domains() {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  const [list, setList] = useState<DiscoveredDomain[]>([]);
  const [errors, setErrors] = useState<Array<{ account?: string; error?: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [checkingSsl, setCheckingSsl] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [accountFilter, setAccountFilter] = useState<number | undefined>();
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>("all");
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

  async function checkCertificates() {
    setCheckingSsl(true);
    try {
      const result = await checkSsl();
      const summary = `证书检查完成：成功 ${result.data.success} / 失败 ${result.data.failed}`;
      if (result.data.failed > 0) {
        message.warning(summary);
      } else {
        message.success(summary);
      }
      await load();
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setCheckingSsl(false);
    }
  }

  const accountOptions = useMemo(() => {
    const names = new Map<number, string>();
    for (const row of list) {
      names.set(row.account_id, row.account_name);
    }
    return Array.from(names, ([value, label]) => ({ value, label }));
  }, [list]);

  const filteredList = useMemo(() => {
    const needle = keyword.trim().toLowerCase();
    return list.filter(row => {
      if (accountFilter !== undefined && row.account_id !== accountFilter) {
        return false;
      }
      if (needle) {
        const haystack = [
          row.domain,
          row.registrar,
          row.account_name,
          row.account_type,
          row.status,
          row.ssl_issuer
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      if (!row.expire_at) {
        return expiryFilter === "all" || expiryFilter === "unqueried";
      }
      const days = daysUntil(row.expire_at);
      if (expiryFilter === "expired") return days < 0;
      if (expiryFilter === "soon30") return days >= 0 && days <= 30;
      if (expiryFilter === "soon90") return days >= 0 && days <= 90;
      if (expiryFilter === "unqueried") return false;
      return true;
    });
  }, [list, keyword, accountFilter, expiryFilter]);

  function exportCsv() {
    downloadCsv<DiscoveredDomain>(
      `domains-${dayjs().format("YYYYMMDD-HHmm")}.csv`,
      [
        { title: "域名", value: row => row.domain },
        { title: "DNS 账户", value: row => row.account_name },
        { title: "账户类型", value: row => row.account_type },
        { title: "Zone ID", value: row => row.zone_id },
        { title: "注册商", value: row => row.registrar },
        { title: "到期日", value: row => (row.expire_at ? row.expire_at.slice(0, 10) : "") },
        { title: "状态", value: row => row.status },
        { title: "手动钉住", value: row => (row.whois_manual ? "是" : "否") },
        { title: "隐私保护", value: row => (row.privacy ? "是" : "否") },
        { title: "同步状态", value: row => row.sync_status },
        { title: "同步错误", value: row => row.sync_error },
        { title: "最近检查", value: row => row.last_check?.replace("T", " ").slice(0, 19) },
        { title: "SSL 到期日", value: row => (row.ssl_expire_at ? row.ssl_expire_at.slice(0, 10) : "") },
        { title: "SSL 签发者", value: row => row.ssl_issuer },
        { title: "SSL 最近检查", value: row => row.ssl_checked_at?.replace("T", " ").slice(0, 19) },
        { title: "SSL 错误", value: row => row.ssl_error }
      ],
      filteredList
    );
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
      title: "SSL 到期",
      key: "ssl",
      width: 190,
      render: (_value, row) => {
        if (row.ssl_error) {
          return (
            <Tooltip title={row.ssl_error}>
              <Tag color="red">检查失败</Tag>
            </Tooltip>
          );
        }
        if (!row.ssl_expire_at) {
          return <span className="text-muted">未检查</span>;
        }
        const checked = row.ssl_checked_at
          ? row.ssl_checked_at.replace("T", " ").slice(0, 19)
          : "未知";
        return (
          <Tooltip title={`签发者：${row.ssl_issuer || "未知"}；最近检查：${checked}`}>
            <span style={{ color: expireColor(row.ssl_expire_at), fontWeight: 600 }}>
              {row.ssl_expire_at.slice(0, 10)}{" "}
              <span style={{ fontSize: 12 }}>{expireText(row.ssl_expire_at)}</span>
            </span>
          </Tooltip>
        );
      }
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
          <Space wrap>
            <Input.Search
              allowClear
              placeholder="搜索域名 / 注册商 / 账户"
              style={{ width: 240 }}
              value={keyword}
              onChange={event => setKeyword(event.target.value)}
            />
            <Select
              allowClear
              placeholder="全部账户"
              style={{ width: 180 }}
              value={accountFilter}
              onChange={value => setAccountFilter(value)}
              options={accountOptions}
            />
            <Select
              style={{ width: 140 }}
              value={expiryFilter}
              onChange={value => setExpiryFilter(value as ExpiryFilter)}
              options={[
                { value: "all", label: "全部到期状态" },
                { value: "expired", label: "已过期" },
                { value: "soon30", label: "30 天内" },
                { value: "soon90", label: "90 天内" },
                { value: "unqueried", label: "未查询" }
              ]}
            />
            <span className="text-muted">
              共 {filteredList.length} 个域名
              {filteredList.length !== list.length ? `（总计 ${list.length}）` : ""}
            </span>
            <Button onClick={exportCsv}>导出 CSV</Button>
            <Button
              loading={checkingSsl}
              disabled={enriching}
              onClick={() => void checkCertificates()}
            >
              检查证书
            </Button>
            <Button
              loading={enriching}
              disabled={checkingSsl}
              onClick={() => void enrich()}
            >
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
          dataSource={filteredList}
          bordered
          scroll={{ x: 1500 }}
          pagination={{
            pageSize: 10,
            showSizeChanger: true,
            showTotal: total => `共 ${total} 条`
          }}
          locale={{ emptyText: "没有匹配的域名" }}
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
