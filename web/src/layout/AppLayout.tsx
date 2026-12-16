import { lazy, Suspense, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Layout,
  Menu,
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

  const isMac =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.platform);
  const searchShortcut = isMac ? "⌘K" : "Ctrl K";
  const collapseShortcut = isMac ? "⌘B" : "Ctrl B";

  useEffect(() => {
    if (!isMobile) setDrawerOpen(false);
  }, [isMobile]);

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
                      key: "logout",
                      icon: <LogoutOutlined />,
                      label: "退出登录",
                      danger: true
                    }
                  ],
                  onClick: ({ key }) => {
                    if (key === "logout") {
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
    </>
  );
}
