import { lazy, Suspense, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  App,
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Form,
  Input,
  Layout,
  Menu,
  Modal,
  Space,
  theme,
  type MenuProps
} from "antd";
import {
  BgColorsOutlined,
  CheckOutlined,
  DownOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  MoonOutlined,
  SearchOutlined,
  SunOutlined,
  UserOutlined
} from "@ant-design/icons";
import { menuEntries } from "@/config/menus";
import { updateAccount } from "@/api/auth";
import { errorMessage } from "@/lib/http";
import { useAuthStore } from "@/store/auth";
import {
  useEffectiveTheme,
  useIsMobile,
  useUIStore,
  type EffectiveThemeMode,
  type ThemeMode
} from "@/store/ui";

const GlobalSearch = lazy(() => import("@/components/GlobalSearch"));
const { Header, Sider, Content } = Layout;

const items = menuEntries as MenuProps["items"];

interface AccountFormValues {
  username: string;
  current_password: string;
  new_password?: string;
  confirm_password?: string;
}

const themeText: Record<ThemeMode, string> = {
  light: "浅色",
  dark: "深色",
  auto: "自动（跟随系统）"
};

interface SidebarNavProps {
  collapsed: boolean;
  mode: EffectiveThemeMode;
  selectedKey: string;
  onNavigate: (path: string) => void;
  showLogo?: boolean;
}

function SidebarNav({
  collapsed,
  mode,
  selectedKey,
  onNavigate,
  showLogo = true
}: SidebarNavProps) {
  const { token } = theme.useToken();
  return (
    <>
      {showLogo && (
        <div
          style={{
            height: 56,
            display: "flex",
            alignItems: "center",
            justifyContent: collapsed ? "center" : "flex-start",
            gap: 8,
            padding: collapsed ? 0 : "0 16px",
            color:
              mode === "dark" ? token.colorTextLightSolid : token.colorText,
            fontSize: 16,
            fontWeight: 600,
            letterSpacing: 1,
            whiteSpace: "nowrap",
            overflow: "hidden"
          }}
        >
          <img
            src="/logo.png"
            alt=""
            style={{ width: 28, height: 28, flexShrink: 0 }}
          />
          {!collapsed && <span>DomainLite</span>}
        </div>
      )}
      <Menu
        theme={mode}
        mode="inline"
        items={items}
        selectedKeys={[selectedKey]}
        onClick={({ key }) => onNavigate(key)}
      />
    </>
  );
}

export default function AppLayout() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore(state => state.user);
  const logout = useAuthStore(state => state.logout);
  const { token } = theme.useToken();

  const preference = useUIStore(state => state.mode);
  const setMode = useUIStore(state => state.setMode);
  const collapsed = useUIStore(state => state.sidebarCollapsed);
  const setCollapsed = useUIStore(state => state.setSidebarCollapsed);
  const effectiveMode = useEffectiveTheme();
  const isMobile = useIsMobile();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountForm] = Form.useForm<AccountFormValues>();

  const isMac =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform);
  const searchShortcut = isMac ? "⌘K" : "Ctrl K";
  const collapseShortcut = isMac ? "⌘B" : "Ctrl B";

  useEffect(() => {
    if (!isMobile) setDrawerOpen(false);
  }, [isMobile]);

  useEffect(() => {
    if (accountOpen) {
      accountForm.setFieldsValue({
        username: user?.username || "",
        current_password: "",
        new_password: "",
        confirm_password: ""
      });
    }
  }, [accountOpen, accountForm, user?.username]);

  const saveAccount = async (values: AccountFormValues) => {
    setAccountSaving(true);
    try {
      await updateAccount({
        username: values.username.trim(),
        current_password: values.current_password,
        ...(values.new_password ? { new_password: values.new_password } : {})
      });
      setAccountOpen(false);
      accountForm.resetFields();
      message.success("账户信息已更新，请重新登录");
      logout();
      navigate("/login", { replace: true });
    } catch (error) {
      message.error(`保存失败：${errorMessage(error)}`);
    } finally {
      setAccountSaving(false);
    }
  };

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (!event.metaKey && !event.ctrlKey) return;
      const key = event.key.toLowerCase();
      if (key === "k") {
        event.preventDefault();
        setSearchOpen(value => !value);
      } else if (key === "b") {
        event.preventDefault();
        if (isMobile) {
          setDrawerOpen(value => !value);
        } else {
          setCollapsed(!collapsed);
        }
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [collapsed, isMobile, setCollapsed]);

  const themeItems: MenuProps["items"] = [
    {
      key: "light",
      icon: preference === "light" ? <CheckOutlined /> : <SunOutlined />,
      label: "浅色"
    },
    {
      key: "dark",
      icon: preference === "dark" ? <CheckOutlined /> : <MoonOutlined />,
      label: "深色"
    },
    {
      key: "auto",
      icon: preference === "auto" ? <CheckOutlined /> : <BgColorsOutlined />,
      label: "自动（跟随系统）"
    }
  ];

  return (
    <>
      <Layout style={{ minHeight: "100vh" }}>
        {!isMobile && (
          <Sider
            theme={effectiveMode}
            width={208}
            collapsedWidth={64}
            collapsible
            collapsed={collapsed}
            onCollapse={value => setCollapsed(value)}
            trigger={
              <div
                className="sider-trigger"
                role="button"
                aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
                title={`${collapsed ? "展开" : "收起"}侧边栏（${collapseShortcut}）`}
                style={{
                  color:
                    effectiveMode === "dark"
                      ? token.colorTextLightSolid
                      : token.colorText
                }}
              >
                {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              </div>
            }
          >
            <SidebarNav
              collapsed={collapsed}
              mode={effectiveMode}
              selectedKey={location.pathname}
              onNavigate={navigate}
            />
          </Sider>
        )}
        <Layout>
          <Header
            style={{
              background: token.colorBgContainer,
              display: "flex",
              alignItems: "center",
              justifyContent: isMobile ? "space-between" : "flex-end",
              paddingInline: 24,
              borderBottom: `1px solid ${token.colorBorderSecondary}`
            }}
          >
            {isMobile && (
              <Button
                type="text"
                icon={<MenuUnfoldOutlined />}
                onClick={() => setDrawerOpen(true)}
                title="打开菜单"
              />
            )}
            <Space size="middle">
              <Button
                type="text"
                icon={<SearchOutlined />}
                onClick={() => setSearchOpen(true)}
                title={`搜索菜单（${searchShortcut}）`}
              >
                搜索
                {!isMobile && (
                  <span className="shortcut-hint">{searchShortcut}</span>
                )}
              </Button>
              <Dropdown
                menu={{
                  items: themeItems,
                  onClick: ({ key }) => setMode(key as ThemeMode)
                }}
                placement="bottomRight"
              >
                <Button
                  type="text"
                  icon={
                    preference === "auto" ? (
                      <BgColorsOutlined />
                    ) : preference === "dark" ? (
                      <MoonOutlined />
                    ) : (
                      <SunOutlined />
                    )
                  }
                  title={`主题：${themeText[preference]}`}
                />
              </Dropdown>
              <Dropdown
                menu={{
                  items: [
                    {
                      key: "account",
                      icon: <UserOutlined />,
                      label: "账户设置"
                    },
                    {
                      key: "logout",
                      icon: <LogoutOutlined />,
                      label: "退出登录",
                      danger: true
                    }
                  ],
                  onClick: ({ key }) => {
                    if (key === "account") {
                      setAccountOpen(true);
                    } else if (key === "logout") {
                      logout();
                      navigate("/login", { replace: true });
                    }
                  }
                }}
                placement="bottomRight"
              >
                <Button
                  type="text"
                  aria-label="用户菜单"
                  style={{
                    height: "auto",
                    padding: "4px 8px",
                    display: "flex",
                    alignItems: "center",
                    gap: 8
                  }}
                >
                  <Avatar size="small" icon={<UserOutlined />} />
                  <span>{user?.username || "管理员"}</span>
                  <DownOutlined style={{ fontSize: 10 }} />
                </Button>
              </Dropdown>
            </Space>
          </Header>
          <Content style={{ overflow: "auto" }}>
            <div className="page">
              <Outlet />
            </div>
          </Content>
        </Layout>
      </Layout>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        placement="left"
        width={208}
        title={
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <img
              src="/logo.png"
              alt=""
              style={{ width: 24, height: 24, flexShrink: 0 }}
            />
            DomainLite
          </span>
        }
        closable={false}
        maskClosable
        styles={{ body: { padding: 0 } }}
      >
        <SidebarNav
          collapsed={false}
          mode={effectiveMode}
          selectedKey={location.pathname}
          showLogo={false}
          onNavigate={key => {
            navigate(key);
            setDrawerOpen(false);
          }}
        />
      </Drawer>

      {searchOpen && (
        <Suspense fallback={null}>
          <GlobalSearch
            open={searchOpen}
            onClose={() => setSearchOpen(false)}
          />
        </Suspense>
      )}

      <Modal
        title="账户设置"
        open={accountOpen}
        onCancel={() => setAccountOpen(false)}
        onOk={() => accountForm.submit()}
        confirmLoading={accountSaving}
        okText="保存并重新登录"
        cancelText="取消"
        destroyOnClose
      >
        <Form<AccountFormValues>
          form={accountForm}
          layout="vertical"
          onFinish={saveAccount}
          requiredMark={false}
        >
          <Form.Item
            label="用户名"
            name="username"
            rules={[
              { required: true, whitespace: true, message: "请输入用户名" },
              { min: 2, max: 64, message: "用户名长度需为 2 到 64 个字符" }
            ]}
          >
            <Input autoComplete="username" />
          </Form.Item>
          <Form.Item
            label="当前密码"
            name="current_password"
            rules={[{ required: true, message: "请输入当前密码以确认身份" }]}
          >
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Form.Item
            label="新密码（留空表示不修改）"
            name="new_password"
            rules={[
              {
                validator(_, value?: string) {
                  if (!value) return Promise.resolve();
                  const size = new TextEncoder().encode(value).length;
                  if (size >= 12 && size <= 72) return Promise.resolve();
                  return Promise.reject(new Error("新密码长度需为 12 到 72 个字节"));
                }
              }
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            label="确认新密码"
            name="confirm_password"
            dependencies={["new_password"]}
            rules={[
              ({ getFieldValue }) => ({
                validator(_, value?: string) {
                  const password = getFieldValue("new_password");
                  if ((!password && !value) || password === value) return Promise.resolve();
                  return Promise.reject(new Error("两次输入的新密码不一致"));
                }
              })
            ]}
          >
            <Input.Password autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
