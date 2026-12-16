import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { App, Alert, Button, Card, Form, Input, InputNumber, Modal, Select, Space, Switch, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  createRecord,
  deleteRecord,
  listDnsAccounts,
  listRecords,
  listZones,
  updateRecord
} from "@/api/domain";
import { errorMessage } from "@/lib/http";
import type { DnsAccountItem, DnsRecord, Zone } from "@/types/api";

const recordTypes = ["A", "AAAA", "CNAME", "MX", "TXT", "NS", "SRV", "CAA", "HTTPS", "SVCB"];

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
    if (value && accountId) void loadRecords(accountId, value);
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
    } finally {
      setSaving(false);
    }
  }

  function remove(row: DnsRecord) {
    if (!accountId || !zone) return;
    modal.confirm({
      title: "提示",
      content: `确认删除记录「${row.name} ${row.type} ${row.content}」？`,
      okText: "确认",
      cancelText: "取消",
      onOk: async () => {
        try {
          await deleteRecord(accountId, zone, row.id);
          message.success("已删除");
          await loadRecords(accountId, zone);
        } catch (error) {
          message.error(`删除失败：${errorMessage(error)}`);
        }
      }
    });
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
            dataSource={records}
            bordered
            scroll={{ x: 900 }}
            locale={{ emptyText: "该域名下暂无解析记录" }}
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
