import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { App, Alert, Button, Card, Form, Input, InputNumber, Modal, Select, Space, Switch, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  createRecord,
  deleteRecord,
  listDnsAccounts,
  listRecords,
  listZones,
  previewRecord,
  updateRecord
} from "@/api/domain";
import { downloadCsv } from "@/lib/csv";
import { errorMessage } from "@/lib/http";
import type { DnsAccountItem, DnsRecord, RecordPreview, Zone } from "@/types/api";
import dayjs from "dayjs";

const recordTypes = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SRV", "CAA", "HTTPS", "SVCB"];

function previewFieldLabel(field: string): string {
  const labels: Record<string, string> = {
    name: "主机记录",
    type: "类型",
    content: "记录值",
    ttl: "TTL",
    priority: "优先级",
    proxied: "代理"
  };
  return labels[field] || field;
}

function previewValue(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "是" : "否";
  return String(value);
}

function recordSummary(record?: DnsRecord | null): string {
  if (!record) return "—";
  return `${record.name}  ${record.type}  ${record.content}`;
}

function renderPreview(preview: RecordPreview): ReactNode {
  const actionLabel: Record<string, string> = {
    create: "新增记录",
    update: "修改记录",
    delete: "删除记录"
  };
  return (
    <div>
      <p style={{ marginTop: 0 }}>操作：{actionLabel[preview.action] || preview.action}</p>
      {preview.action === "update" ? (
        preview.changes.length > 0 ? (
          <div style={{ marginBottom: 12 }}>
            {preview.changes.map(change => (
              <div key={change.field} style={{ marginBottom: 6 }}>
                <b>{previewFieldLabel(change.field)}</b>：
                <span>{previewValue(change.before)}</span>
                {" → "}
                <span>{previewValue(change.after)}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-muted">没有检测到字段变化</p>
        )
      ) : (
        <p style={{ wordBreak: "break-all" }}>
          {recordSummary(preview.action === "create" ? preview.after : preview.before)}
        </p>
      )}
      {preview.warnings.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message="注意事项"
          description={
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {preview.warnings.map((warning, index) => (
                <li key={`${index}-${warning}`}>{warning}</li>
              ))}
            </ul>
          }
        />
      )}
    </div>
  );
}

function typeLabel(type: string): string {
  const map: Record<string, string> = {
    aliyun: "阿里云 DNS",
    cloudflare: "Cloudflare",
    godaddy: "GoDaddy",
    dnspod: "DNSPod（腾讯云）",
    namecheap: "Namecheap",
    spaceship: "Spaceship"
  };
  return map[type] || type;
}

interface RecordFormValues {
  name: string;
  type: string;
  content: string;
  ttl: number;
  priority?: number;
  proxied?: boolean;
}

export default function DnsRecords() {
  const { message, modal } = App.useApp();
  const [searchParams] = useSearchParams();
  const [accounts, setAccounts] = useState<DnsAccountItem[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [records, setRecords] = useState<DnsRecord[]>([]);
  const [keyword, setKeyword] = useState("");
  const [typeFilter, setTypeFilter] = useState<string | undefined>();
  const [accountId, setAccountId] = useState<number | undefined>();
  const [zone, setZone] = useState<string>();
  const [loadingZones, setLoadingZones] = useState(false);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [form] = Form.useForm<RecordFormValues>();

  const selectedAccountType = accounts.find(item => item.id === accountId)?.type || "";
  const isCloudflare = selectedAccountType === "cloudflare";

  async function loadZones(id: number) {
    setLoadingZones(true);
    try {
      const result = await listZones(id);
      setZones(result.data || []);
    } catch (error) {
      message.error(errorMessage(error));
      setZones([]);
    } finally {
      setLoadingZones(false);
    }
  }

  async function loadRecords(id: number, currentZone: string) {
    setLoadingRecords(true);
    try {
      const result = await listRecords(id, currentZone);
      setRecords(result.data || []);
    } catch (error) {
      message.error(errorMessage(error));
      setRecords([]);
    } finally {
      setLoadingRecords(false);
    }
  }

  function onAccountChange(id: number | undefined) {
    setAccountId(id);
    setZone(undefined);
    setZones([]);
    setRecords([]);
    if (id) void loadZones(id);
  }

  function onZoneChange(value: string | undefined) {
    setZone(value);
    setRecords([]);
    setKeyword("");
    setTypeFilter(undefined);
    if (value && accountId) void loadRecords(accountId, value);
  }

  const recordTypeOptions = useMemo(() => {
    return Array.from(new Set(records.map(record => record.type)))
      .sort()
      .map(value => ({ value, label: value }));
  }, [records]);

  const filteredRecords = useMemo(() => {
    const needle = keyword.trim().toLowerCase();
    return records.filter(record => {
      if (typeFilter && record.type !== typeFilter) return false;
      if (!needle) return true;
      return [record.name, record.type, record.content]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [records, keyword, typeFilter]);

  function exportCsv() {
    if (!zone) return;
    const suffix = zone.replace(/[^a-zA-Z0-9.-]/g, "_");
    downloadCsv<DnsRecord>(
      `records-${suffix}-${dayjs().format("YYYYMMDD-HHmm")}.csv`,
      [
        { title: "Zone", value: () => zone },
        { title: "主机记录", value: record => record.name },
        { title: "类型", value: record => record.type },
        { title: "记录值", value: record => record.content },
        { title: "TTL", value: record => record.ttl },
        { title: "优先级", value: record => record.priority },
        { title: "代理", value: record => (record.proxied === undefined ? "" : record.proxied ? "是" : "否") }
      ],
      filteredRecords
    );
  }

  function openAdd() {
    setEditingId(undefined);
    form.resetFields();
    form.setFieldsValue({ type: "A", ttl: 600, priority: 0, proxied: false });
    setOpen(true);
  }

  function openEdit(row: DnsRecord) {
    setEditingId(row.id);
    form.setFieldsValue({
      name: row.name,
      type: row.type,
      content: row.content,
      ttl: row.ttl || 600,
      priority: row.priority || 0,
      proxied: !!row.proxied
    });
    setOpen(true);
  }

  async function save() {
    if (!accountId || !zone) return;
    const values = await form.validateFields();
    const payload: Partial<DnsRecord> = {
      name: values.name,
      type: values.type,
      content: values.content,
      ttl: values.ttl,
      priority: values.priority
    };
    if (isCloudflare) payload.proxied = values.proxied;

    setSaving(true);
    try {
      const preview = await previewRecord(accountId, zone, {
        action: editingId ? "update" : "create",
        ...(editingId ? { record_id: editingId } : {}),
        record: payload
      });
      modal.confirm({
        title: editingId ? "确认修改记录" : "确认新增记录",
        content: renderPreview(preview.data),
        okText: "确认应用",
        cancelText: "取消",
        onOk: async () => {
          try {
            if (editingId) {
              await updateRecord(accountId, zone, editingId, payload);
              message.success("已更新");
            } else {
              await createRecord(accountId, zone, payload);
              message.success("已添加");
            }
            setOpen(false);
            await loadRecords(accountId, zone);
          } catch (error) {
            message.error(`${editingId ? "更新失败" : "创建失败"}：${errorMessage(error)}`);
            throw error;
          }
        }
      });
    } catch (error) {
      message.error(`预览失败：${errorMessage(error)}`);
    } finally {
      setSaving(false);
    }
  }

  async function remove(row: DnsRecord) {
    if (!accountId || !zone) return;
    try {
      const preview = await previewRecord(accountId, zone, {
        action: "delete",
        record_id: row.id
      });
      modal.confirm({
        title: "确认删除记录",
        content: renderPreview(preview.data),
        okText: "确认删除",
        okButtonProps: { danger: true },
        cancelText: "取消",
        onOk: async () => {
          try {
            await deleteRecord(accountId, zone, row.id);
            message.success("已删除");
            await loadRecords(accountId, zone);
          } catch (error) {
            message.error(`删除失败：${errorMessage(error)}`);
            throw error;
          }
        }
      });
    } catch (error) {
      message.error(`预览失败：${errorMessage(error)}`);
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const result = await listDnsAccounts();
        const items = result.data || [];
        setAccounts(items);
        const qa = searchParams.get("account");
        if (qa) {
          const id = Number(qa);
          setAccountId(id);
          await loadZones(id);
          const qz = searchParams.get("zone");
          if (qz) {
            setZone(qz);
            await loadRecords(id, qz);
          }
        }
      } catch (error) {
        message.error(errorMessage(error));
      }
    })();
  }, []);

  const columns: ColumnsType<DnsRecord> = [
    { title: "主机记录", dataIndex: "name", key: "name", width: 180 },
    {
      title: "类型",
      dataIndex: "type",
      key: "type",
      width: 90,
      render: (value: string) => <Tag>{value}</Tag>
    },
    { title: "记录值", dataIndex: "content", key: "content", ellipsis: true },
    { title: "TTL", dataIndex: "ttl", key: "ttl", width: 90 },
    ...(isCloudflare
      ? [
          {
            title: "代理",
            dataIndex: "proxied" as const,
            key: "proxied",
            width: 100,
            render: (value: boolean) => (
              <Tag color={value ? "green" : "default"}>{value ? "已代理" : "仅 DNS"}</Tag>
            )
          }
        ]
      : []),
    {
      title: "操作",
      key: "actions",
      width: 130,
      render: (_value, row) => (
        <Space size={0}>
          <Button type="link" size="small" onClick={() => openEdit(row)}>
            编辑
          </Button>
          <Button type="link" size="small" danger onClick={() => remove(row)}>
            删除
          </Button>
        </Space>
      )
    }
  ];

  return (
    <div>
      <Card>
        <div className="toolbar">
          <span style={{ fontSize: 18, fontWeight: 600 }}>DNS 解析</span>
          <Space wrap>
            <Select
              allowClear
              placeholder="选择 DNS 账户"
              style={{ width: 220 }}
              value={accountId}
              onChange={onAccountChange}
              options={accounts.map(item => ({
                value: item.id,
                label: `${item.name}（${typeLabel(item.type)}）`
              }))}
            />
            <Select
              allowClear
              placeholder="选择域名 / Zone"
              style={{ width: 260 }}
              value={zone}
              disabled={!accountId || zones.length === 0}
              loading={loadingZones}
              onChange={onZoneChange}
              options={zones.map(item => ({ value: item.id, label: item.name }))}
            />
            <Input.Search
              allowClear
              placeholder="搜索记录名 / 类型 / 值"
              style={{ width: 200 }}
              value={keyword}
              onChange={event => setKeyword(event.target.value)}
            />
            <Select
              allowClear
              placeholder="全部类型"
              style={{ width: 120 }}
              value={typeFilter}
              onChange={value => setTypeFilter(value)}
              options={recordTypeOptions}
            />
            <span className="text-muted">共 {filteredRecords.length} 条</span>
            <Button disabled={!zone} onClick={exportCsv}>
              导出 CSV
            </Button>
            <Button type="primary" disabled={!zone} onClick={openAdd}>
              新增记录
            </Button>
            <Button
              disabled={!zone}
              onClick={() => accountId && zone && void loadRecords(accountId, zone)}
            >
              刷新
            </Button>
          </Space>
        </div>
        {!accountId && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 12 }}
            message="请先选择 DNS 账户，再选择要管理的域名。"
          />
        )}
        {accountId && !loadingZones && zones.length === 0 && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message="该账户未返回任何域名"
            description="请确认服务商 API Token 拥有 Zone · DNS · Read 权限，且作用域包含你的域名。"
          />
        )}
        {accountId && zones.length > 0 && !zone && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 12 }}
            message="请选择域名 / Zone 以查看并管理其解析记录。"
          />
        )}
        {zone && (
          <Table
            rowKey="id"
            loading={loadingRecords}
            columns={columns}
            dataSource={filteredRecords}
            bordered
            scroll={{ x: 900 }}
            pagination={{
              pageSize: 10,
              showSizeChanger: true,
              showTotal: total => `共 ${total} 条`
            }}
            locale={{ emptyText: "没有匹配的解析记录" }}
          />
        )}
      </Card>

      <Modal
        title={editingId ? "编辑记录" : "新增记录"}
        open={open}
        width={480}
        okText="保存"
        cancelText="取消"
        confirmLoading={saving}
        onOk={() => void save()}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Form form={form} layout="horizontal" labelCol={{ span: 6 }}>
          <Form.Item
            label="主机记录"
            name="name"
            rules={[{ required: true, message: "请输入主机记录" }]}
          >
            <Input placeholder="@ 或 www 或完整域名" />
          </Form.Item>
          <Form.Item label="记录类型" name="type" rules={[{ required: true }]}>
            <Select options={recordTypes.map(value => ({ value, label: value }))} />
          </Form.Item>
          <Form.Item
            label="记录值"
            name="content"
            rules={[{ required: true, message: "请输入记录值" }]}
          >
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item label="TTL" name="ttl" rules={[{ required: true }]}>
            <InputNumber min={1} max={2147483647} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item label="优先级" name="priority">
            <InputNumber min={0} max={65535} style={{ width: "100%" }} />
          </Form.Item>
          {isCloudflare && (
            <Form.Item label="Cloudflare 代理" name="proxied" valuePropName="checked">
              <Switch checkedChildren="已代理" unCheckedChildren="仅 DNS" />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
}
