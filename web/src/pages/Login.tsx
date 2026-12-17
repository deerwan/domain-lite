import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { App, Button, Card, Col, Form, Input, Row, Typography } from "antd";
import { LockOutlined, UserOutlined } from "@ant-design/icons";
import { errorMessage } from "@/lib/http";
import { useAuthStore } from "@/store/auth";
import { useEffectiveTheme, useIsMobile } from "@/store/ui";
import ThemeSwitch from "@/components/ThemeSwitch";

interface LoginValues {
  username: string;
  password: string;
}

export default function Login() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const login = useAuthStore(state => state.login);
  const [loading, setLoading] = useState(false);
  const isDark = useEffectiveTheme() === "dark";
  const isMobile = useIsMobile();

  const onFinish = async (values: LoginValues) => {
    setLoading(true);
    try {
      await login(values.username, values.password);
      message.success("登录成功");
      navigate("/", { replace: true });
    } catch (error) {
      message.error(`登录失败：${errorMessage(error)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        padding: "32px 24px",
        background: isDark ? "#141414" : "#ffffff"
      }}
    >
      <ThemeSwitch variant="toggle" />
      {!isMobile && (
        <img
          src="/login/bg-wave.png"
          alt=""
          aria-hidden="true"
          style={{
            position: "fixed",
            left: 0,
            bottom: 0,
            width: "80vw",
            height: "100vh",
            pointerEvents: "none",
            zIndex: 0
          }}
        />
      )}
      <Row
        align="middle"
        justify="center"
        gutter={[48, 32]}
        style={{ width: "100%", position: "relative", zIndex: 1 }}
      >
        <Col xs={0} lg={12} xl={11}>
          <img
            src="/illustrations/undraw-secure-login.svg"
            alt="安全登录"
            style={{ width: "min(100%, 520px)", display: "block", margin: "0 auto" }}
          />
        </Col>
        <Col xs={24} lg={10} xl={9}>
          <Card
            style={{
              width: "100%",
              maxWidth: 400,
              margin: "0 auto",
              boxShadow: isDark ? undefined : "0 12px 32px rgba(0, 0, 0, 0.08)"
            }}
            styles={{ body: { padding: 32 } }}
          >
            <img
              src="/logo.svg"
              alt="DomainLite"
              style={{ width: 56, height: 56, display: "block", margin: "0 auto 12px" }}
            />
            <Typography.Title level={3} style={{ textAlign: "center", marginBottom: 8 }}>
              DomainLite
            </Typography.Title>
            <Typography.Paragraph type="secondary" style={{ textAlign: "center" }}>
              域名与解析管理后台
            </Typography.Paragraph>
            <Form<LoginValues>
              name="login"
              layout="vertical"
              initialValues={{ username: "", password: "" }}
              onFinish={onFinish}
            >
              <Form.Item
                label="用户名"
                name="username"
                rules={[{ required: true, message: "请输入用户名" }]}
              >
                <Input prefix={<UserOutlined />} placeholder="用户名" size="large" autoFocus />
              </Form.Item>
              <Form.Item
                label="密码"
                name="password"
                rules={[{ required: true, message: "请输入密码" }]}
              >
                <Input.Password
                  prefix={<LockOutlined />}
                  placeholder="密码"
                  size="large"
                  onPressEnter={() => void 0}
                />
              </Form.Item>
              <Form.Item style={{ marginBottom: 0 }}>
                <Button type="primary" htmlType="submit" size="large" block loading={loading}>
                  登录
                </Button>
              </Form.Item>
            </Form>
          </Card>
        </Col>
      </Row>
    </div>
  );
}
