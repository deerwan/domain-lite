import { useEffect, useState } from "react";
import { App, Button, Card, Form, Input, Modal, Select, Space, Table, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import {
  createDnsAccount,
  deleteDnsAccount,
  listDnsAccounts,
  listZones
} from "@/api/domain";
import { errorMessage } from "@/lib/http";
import type { DnsAccountItem } from "@/types/api";

const providerOptions = [
  { value: "cloudflare", label: "Cloudflare" },
  { value: "aliyun", label: "阿里云 DNS" },
  { value: "godaddy", label: "GoDaddy" },
  { value: "dnspod", label: "DNSPod（腾讯云）" },
  { value: "namecheap", label: "Namecheap" },
  { value: "spaceship", label: "Spaceship" }
];

function typeLabel(type: string): string {
  return providerOptions.find(item => item.value === type)?.label || type;
}

function providerConsoleUrl(type: string): string | null {
  switch (type) {
    case "cloudflare":
      return "https://dash.cloudflare.com/profile/api-tokens";
    case "aliyun":
      return "https://ram.console.aliyun.com/manage/ak";
    case "godaddy":
      return "https://developer.godaddy.com/keys/";
    case "dnspod":
      return "https://console.dnspod.cn/account/token/token";
    case "namecheap":
      return "https://www.namecheap.com/settings/tools/api/";
    case "spaceship":
      return "https://www.spaceship.com/application/api-manager/";
    default:
      return null;
  }
}

function credentialHints(type: string) {
  const needsAccessKey = !["cloudflare", "dnspod"].includes(type);
  let accessKeyLabel = "API Key";
  let accessKeyPlaceholder = "API Key / AccessKeyId";
  let secretLabel = "API Token / Secret";
  let secretPlaceholder = "API Token / Secret";
  if (type === "aliyun") {
    accessKeyLabel = "AccessKeyId";
    secretLabel = "AccessKeySecret";
  } else if (type === "dnspod") {
    secretLabel = "login_token";
    secretPlaceholder = "格式：ID,Token（DNSPod 控制台获取）";
  } else if (type === "namecheap") {
    accessKeyLabel = "ApiUser";
    accessKeyPlaceholder = "Namecheap ApiUser（与 UserName 相同）";
    secretLabel = "ApiKey";
  } else if (type === "spaceship") {
    accessKeyLabel = "Api Key";
    accessKeyPlaceholder = "Spaceship API Key";
    secretLabel = "Api Secret";
    secretPlaceholder = "Spaceship API Secret";
  }
  return { needsAccessKey, accessKeyLabel, accessKeyPlaceholder, secretLabel, secretPlaceholder };
}

interface AccountFormValues {
  type: string;
  name: string;
  access_key?: string;
  secret_key: string;
  client_ip?: string;
}

export default function DnsAccounts() {
  const { message, modal } = App.useApp();
  const [list, setList] = useState<DnsAccountItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<AccountFormValues>();
  const type = Form.useWatch("type", form) || "cloudflare";
  const hints = credentialHints(type);
  const consoleUrl = providerConsoleUrl(type);

  async function load() {
    setLoading(true);
    try {
      const result = await listDnsAccounts();
      setList(result.data || []);
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  function openAdd() {
    form.resetFields();
    form.setFieldsValue({ type: "cloudflare" });
    setOpen(true);
  }

  async function save() {
    const values = await form.validateFields();
    if (!values.name || !values.secret_key) {
      message.warning("请填写完整信息");
      return;
    }
    if (values.type === "aliyun" && !values.access_key) {
      message.warning("请填写 AccessKeyId");
      return;
    }
    if (values.type === "namecheap" && !values.client_ip) {
      message.warning("请填写 Namecheap Client IP");
      return;
    }
    const payload: {
      type: string;
      name: string;
      access_key: string;
      secret_key: string;
      ext?: string;
    } = {
      type: values.type,
      name: values.name,
      access_key: values.access_key || "",
      secret_key: values.secret_key
    };
    if (values.type === "namecheap") {
      payload.ext = JSON.stringify({ client_ip: values.client_ip });
    }
    setSaving(true);
    try {
      await createDnsAccount(payload);
      message.success("已添加");
      setOpen(false);
      await load();
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  function remove(row: DnsAccountItem) {
    modal.confirm({
      title: "删除账户",
      content: `确认删除账户「${row.name}」？`,
      okText: "删除",
      okButtonProps: { danger: true },
      cancelText: "取消",
      onOk: async () => {
        try {
          await deleteDnsAccount(row.id);
          message.success("已删除");
          await load();
        } catch (error) {
          message.error(errorMessage(error));
        }
      }
    });
  }

  async function test(row: DnsAccountItem) {
    try {
      const result = await listZones(row.id);
      const zones = result.data || [];
      if (zones.length === 0) {
        message.warning(
          "连接成功，但未返回任何域名。请检查 API Token 的 Zone·DNS·Read 权限与 Zone 作用域（建议 All zones）。"
        );
      } else {
        message.success(`连接成功，获取到 ${zones.length} 个域名`);
      }
    } catch (error) {
      message.error(`测试失败：${errorMessage(error)}`);
    }
  }

  const columns: ColumnsType<DnsAccountItem> = [
    { title: "ID", dataIndex: "id", key: "id", width: 80 },
    {
      title: "类型",
      dataIndex: "type",
      key: "type",
      width: 150,
      render: (value: string) => <Tag>{typeLabel(value)}</Tag>
    },
    { title: "备注名", dataIndex: "name", key: "name" },
    { title: "AccessKey(脱敏)", dataIndex: "access_key", key: "access_key" },
    { title: "创建时间", dataIndex: "created_at", key: "created_at" },
    {
      title: "操作",
      key: "actions",
      width: 260,
      render: (_value, row) => (
        <Space size={4} wrap>
          <Button type="link" size="small" onClick={() => void test(row)}>
            测试
          </Button>
          <Button type="link" size="small" danger onClick={() => remove(row)}>
            删除
          </Button>
          {providerConsoleUrl(row.type) && (
            <Typography.Link
              href={providerConsoleUrl(row.type)!}
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: 12 }}
            >
              控制台 ↗
            </Typography.Link>
          )}
        </Space>
      )
    }
  ];

  useEffect(() => {
    void load();
  }, []);

  return (
    <div>
      <Card>
        <div className="toolbar">
          <span style={{ fontSize: 18, fontWeight: 600 }}>DNS 账户</span>
          <Button type="primary" onClick={openAdd}>
            新增账户
          </Button>
        </div>
        <Table
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={list}
          bordered
        />
      </Card>

      <Modal
        title="新增 DNS 账户"
        open={open}
        okText="保存"
        cancelText="取消"
        confirmLoading={saving}
        onOk={() => void save()}
        onCancel={() => setOpen(false)}
        destroyOnHidden
      >
        <Form form={form} layout="horizontal" labelCol={{ span: 6 }} initialValues={{ type: "cloudflare" }}>
          <Form.Item label="服务商类型" name="type" rules={[{ required: true }]}>
            <Select options={providerOptions} />
          </Form.Item>
          {consoleUrl && (
            <Form.Item label="获取凭证">
              <Typography.Link href={consoleUrl} target="_blank" rel="noreferrer">
                前往 {typeLabel(type)} 控制台获取 API 凭证 ↗
              </Typography.Link>
            </Form.Item>
          )}
          <Form.Item label="备注名" name="name" rules={[{ required: true }]}>
            <Input placeholder="如：我的 Cloudflare" />
          </Form.Item>
          {hints.needsAccessKey && (
            <Form.Item label={hints.accessKeyLabel} name="access_key">
              <Input placeholder={hints.accessKeyPlaceholder} />
            </Form.Item>
          )}
          <Form.Item label={hints.secretLabel} name="secret_key" rules={[{ required: true }]}>
            <Input.Password placeholder={hints.secretPlaceholder} />
          </Form.Item>
          {type === "namecheap" && (
            <Form.Item label="Client IP" name="client_ip">
              <Input placeholder="Namecheap 后台白名单中填写的本机出口 IP" />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </div>
  );
}

