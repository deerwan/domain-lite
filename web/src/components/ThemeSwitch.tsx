import { Button, Dropdown } from "antd";
import type { MenuProps } from "antd";
import {
  BgColorsOutlined,
  CheckOutlined,
  MoonOutlined,
  SunOutlined
} from "@ant-design/icons";
import { useEffectiveTheme, useUIStore, type ThemeMode } from "@/store/ui";

const themeText: Record<ThemeMode, string> = {
  light: "浅色",
  dark: "深色",
  auto: "自动（跟随系统）"
};

const defaultModes: ThemeMode[] = ["light", "dark", "auto"];

interface ThemeSwitchProps {
  modes?: ThemeMode[];
  variant?: "dropdown" | "toggle";
}

export default function ThemeSwitch({
  modes = defaultModes,
  variant = "dropdown"
}: ThemeSwitchProps) {
  const preference = useUIStore(state => state.mode);
  const setMode = useUIStore(state => state.setMode);
  const effectiveTheme = useEffectiveTheme();
  const activeMode = preference === "auto" ? effectiveTheme : preference;

  const themeItems: MenuProps["items"] = [
    modes.includes("light") && {
      key: "light",
      icon: preference === "light" ? <CheckOutlined /> : <SunOutlined />,
      label: "浅色"
    },
    modes.includes("dark") && {
      key: "dark",
      icon: preference === "dark" ? <CheckOutlined /> : <MoonOutlined />,
      label: "深色"
    },
    modes.includes("auto") && {
      key: "auto",
      icon: preference === "auto" ? <CheckOutlined /> : <BgColorsOutlined />,
      label: "自动（跟随系统）"
    }
  ].filter(Boolean) as MenuProps["items"];

  return (
    <div style={{ position: "fixed", top: 24, right: 24, zIndex: 2 }}>
      {variant === "toggle" ? (
        <Button
          type="text"
          icon={effectiveTheme === "dark" ? <MoonOutlined /> : <SunOutlined />}
          title={effectiveTheme === "dark" ? "切换到浅色" : "切换到深色"}
          aria-label="切换主题"
          onClick={() => setMode(effectiveTheme === "dark" ? "light" : "dark")}
        />
      ) : (
        <Dropdown
          menu={{
            items: themeItems,
            selectedKeys: [preference],
            onClick: ({ key }) => setMode(key as ThemeMode)
          }}
          placement="bottomRight"
        >
          <Button
            type="text"
            icon={
              activeMode === "dark" ? (
                <MoonOutlined />
              ) : (
                <SunOutlined />
              )
            }
            title={`主题：${themeText[activeMode]}`}
            aria-label="切换主题"
          />
        </Dropdown>
      )}
    </div>
  );
}
