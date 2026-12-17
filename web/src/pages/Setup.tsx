import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { App, Button, Card, Form, Input, Typography } from "antd";
import { KeyOutlined, LockOutlined, UserOutlined } from "@ant-design/icons";
import { createInitialAdmin } from "@/api/auth";
import { errorMessage } from "@/lib/http";
import ThemeSwitch from "@/components/ThemeSwitch";
import { useEffectiveTheme } from "@/store/ui";

interface SetupValues {
  token: string;
  username: string;
  password: string;
  confirmPassword: string;
}

interface SetupProps {
  onComplete: () => void;
}

export default function Setup({ onComplete }: SetupProps) {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const isDark = useEffectiveTheme() === "dark";

  const onFinish = async (values: SetupValues) => {
    setLoading(true);
    try {
      await createInitialAdmin({
        token: values.token.trim(),
        username: values.username.trim(),
        password: values.password
      });
      message.success("管理员已创建，请使用新账户登录");
      onComplete();
      navigate("/login", { replace: true });
    } catch (error) {
      message.error(`初始化失败：${errorMessage(error)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: isDark ? "#141414" : "#ffffff"
      }}
    >
      <ThemeSwitch variant="toggle" />
      <Card style={{ width: "min(440px, 100%)" }} styles={{ body: { padding: 32 } }}>
        <img
          src="/logo.svg"
          alt="DomainLite"
          style={{ width: 56, height: 56, display: "block", margin: "0 auto 12px" }}
        />
        <Typography.Title level={3} style={{ textAlign: "center", marginBottom: 8 }}>
          初始化 DomainLite
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ textAlign: "center" }}>
          从服务启动日志中复制一次性初始化口令，然后设置管理员账户。
        </Typography.Paragraph>
        <Form<SetupValues>
          layout="vertical"
          initialValues={{ username: "admin" }}
          onFinish={onFinish}
          requiredMark={false}
        >
          <Form.Item
            label="一次性初始化口令"
            name="token"
            rules={[{ required: true, whitespace: true, message: "请输入日志中的初始化口令" }]}
          >
            <Input prefix={<KeyOutlined />} placeholder="粘贴启动日志中的口令" autoComplete="off" />
          </Form.Item>
          <Form.Item
            label="管理员用户名"
            name="username"
            rules={[
              { required: true, whitespace: true, message: "请输入用户名" },
              { min: 2, max: 64, message: "用户名长度需为 2 到 64 个字符" }
            ]}
          >
            <Input prefix={<UserOutlined />} autoComplete="username" />
          </Form.Item>
          <Form.Item
            label="管理员密码"
            name="password"
            extra="密码长度需为 12 到 72 个字节。"
            rules={[
              { required: true, message: "请设置管理员密码" },
              {
                validator(_, value?: string) {
                  const size = new TextEncoder().encode(value || "").length;
                  if (size >= 12 && size <= 72) return Promise.resolve();
                  return Promise.reject(new Error("密码长度需为 12 到 72 个字节"));
                }
              }
            ]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            label="确认密码"
            name="confirmPassword"
            dependencies={["password"]}
            rules={[
              { required: true, message: "请再次输入密码" },
              ({ getFieldValue }) => ({
                validator(_, value: string) {
                  if (!value || getFieldValue("password") === value) return Promise.resolve();
                  return Promise.reject(new Error("两次输入的密码不一致"));
                }
              })
            ]}
          >
            <Input.Password prefix={<LockOutlined />} autoComplete="new-password" />
          </Form.Item>
          <Form.Item style={{ marginBottom: 0 }}>
            <Button type="primary" htmlType="submit" block loading={loading}>
              创建管理员
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
