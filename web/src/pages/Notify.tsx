import { useEffect, useState } from "react";
import { App, Alert, Button, Card, Form, Input, InputNumber, Select, Space, Switch, Tag, Typography, theme } from "antd";
import {
  getNotifySettings,
  testNotifySettings,
  updateNotifySettings
} from "@/api/domain";
import { errorMessage } from "@/lib/http";
import type { NotifySettings } from "@/types/api";

interface PlatformMeta {
  title: string;
  desc: string;
  webhook: boolean;
  chatId: boolean;
  tokenMode?: boolean;
  tokenPlaceholder: string;
  hint: string;
  howto: string;
}

const platforms: Record<string, PlatformMeta> = {
  feishu: {
    title: "飞书",
    desc: "通过飞书群机器人推送临期提醒，支持 Markdown 富文本。",
    webhook: true,
    chatId: false,
    tokenPlaceholder: "https://open.feishu.cn/open-apis/bot/v2/hook/xxxx",
    hint: "在飞书群设置中添加自定义机器人后复制 Webhook 地址。",
    howto: "飞书群 → 设置 → 群机器人 → 添加机器人 → 复制 Webhook 地址"
  },
  wecom: {
    title: "企业微信",
    desc: "通过企业微信群机器人推送消息到指定群聊。",
    webhook: true,
    chatId: false,
    tokenPlaceholder: "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=xxxx",
    hint: "粘贴企业微信群机器人 Webhook 地址。",
    howto: "企业微信群聊 → 添加群机器人 → 获取 Webhook 地址"
  },
  telegram: {
    title: "Telegram",
    desc: "通过 Bot API 发送私信或频道消息，填写 Bot Token 与 Chat ID。",
    webhook: true,
    chatId: true,
    tokenMode: true,
    tokenPlaceholder: "123456789:AAExxxxx（BotFather 提供的 Token）",
    hint: "仅填写 BotFather 提供的 Token，系统自动拼接发送地址。",
    howto: "向 @BotFather 创建机器人获取 Token；Chat ID 可用 @userinfobot 查询"
  },
  generic: {
    title: "通用 Webhook",
    desc: '向任意支持接收 JSON 的端点 POST { text: "..." }。',
    webhook: true,
    chatId: false,
    tokenPlaceholder: "https://example.com/webhook",
    hint: "填写完整的 Webhook 地址即可。",
    howto: "填写任意可接收 JSON POST 的 Webhook 地址"
  }
};

interface NotifyFormValues {
  enabled: boolean;
  type: string;
  webhook_url?: string;
  chat_id?: string;
  threshold_days: number;
  sync_interval_min: number;
}

function resolveWebhook(type: string, webhookUrl?: string): string | undefined {
  const value = (webhookUrl || "").trim();
  if (!value) return undefined;
  if (type === "telegram" && !value.startsWith("http")) {
    return `https://api.telegram.org/bot${value}/sendMessage`;
  }
  return value;
}

export default function Notify() {
  const { message } = App.useApp();
  const { token } = theme.useToken();
  const [form] = Form.useForm<NotifyFormValues>();
  const type = Form.useWatch("type", form) || "feishu";
  const meta = platforms[type] || platforms.feishu;
  const [settings, setSettings] = useState<NotifySettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const result = await getNotifySettings();
      setSettings(result.data);
      form.setFieldsValue({
        enabled: result.data.enabled,
        type: result.data.type || "feishu",
        chat_id: result.data.chat_id || "",
        threshold_days: result.data.threshold_days || 30,
        sync_interval_min: result.data.sync_interval_min || 720,
        webhook_url: ""
      });
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function save() {
    const values = await form.validateFields();
    setSaving(true);
    try {
      await updateNotifySettings({
        enabled: values.enabled,
        type: values.type,
        webhook_url: resolveWebhook(values.type, values.webhook_url),
        chat_id: values.chat_id || "",
        threshold_days: values.threshold_days,
        sync_interval_min: values.sync_interval_min
      });
      message.success("已保存");
      await load();
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function sendTest() {
    const values = await form.validateFields();
    setTesting(true);
    try {
      await testNotifySettings({
        type: values.type,
        webhook_url: resolveWebhook(values.type, values.webhook_url),
        chat_id: values.chat_id || "",
        threshold_days: values.threshold_days
      });
      message.success("测试消息已发送，请检查收件端");
      form.setFieldValue("webhook_url", "");
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setTesting(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const currentConfigured = settings?.has_webhook && settings.type === type;

  return (
    <Card loading={loading}>
      <div className="toolbar">
        <span style={{ fontSize: 18, fontWeight: 600 }}>通知设置</span>
        <Space>
          <Button loading={testing} onClick={() => void sendTest()}>
            发送测试
          </Button>
          <Button type="primary" loading={saving} onClick={() => void save()}>
            保存
          </Button>
        </Space>
      </div>

      <Form form={form} layout="horizontal" labelCol={{ span: 4 }} wrapperCol={{ span: 20 }}>
        <Form.Item label="启用通知" name="enabled" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Typography.Text type="secondary">
          关闭后，定时同步仍会进行，但不会发送临期提醒。
        </Typography.Text>

        <Form.Item label="通知渠道" name="type" style={{ marginTop: 16 }}>
          <Select
            style={{ width: 240 }}
            options={[
              { value: "feishu", label: "飞书" },
              { value: "wecom", label: "企业微信" },
              { value: "telegram", label: "Telegram" },
              { value: "generic", label: "通用 Webhook" }
            ]}
          />
        </Form.Item>
        <Form.Item wrapperCol={{ offset: 4, span: 20 }}>
          {currentConfigured ? (
            <Tag color="green">当前渠道已配置</Tag>
          ) : settings?.has_webhook ? (
            <Tag>已配置其他渠道</Tag>
          ) : null}
        </Form.Item>

        <Card
          size="small"
          title={meta.title}
          style={{ background: token.colorFillQuaternary, marginBottom: 16 }}
        >
          <Typography.Paragraph type="secondary">{meta.desc}</Typography.Paragraph>
          {meta.webhook && (
            <Form.Item
              label={meta.tokenMode ? "BOT TOKEN" : "Webhook 地址"}
              name="webhook_url"
              extra={
                <div className="text-muted">
                  {currentConfigured
                    ? `已配置（${settings?.webhook_masked}），留空则保持不变`
                    : meta.hint}
                </div>
              }
            >
              <Input.Password
                placeholder={meta.tokenPlaceholder}
                autoComplete="off"
              />
            </Form.Item>
          )}
          {meta.chatId && (
            <Form.Item label="Chat ID" name="chat_id">
              <Input placeholder="Telegram 会话 / 频道 ID" />
            </Form.Item>
          )}
          <Alert type="info" showIcon message={meta.howto} />
        </Card>

        <Form.Item label="临期阈值" name="threshold_days" rules={[{ required: true }]}>
          <InputNumber min={1} max={365} />
        </Form.Item>
        <Typography.Text type="secondary">剩余天数 ≤ 该值时提醒（天）</Typography.Text>

        <Form.Item label="自动同步间隔" name="sync_interval_min" style={{ marginTop: 16 }} rules={[{ required: true }]}>
          <InputNumber min={10} max={10080} step={10} />
        </Form.Item>
        <Typography.Text type="secondary">自动查询 WHOIS 的周期（分钟），修改后下一轮生效</Typography.Text>
      </Form>
    </Card>
  );
}
