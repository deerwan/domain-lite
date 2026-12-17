import { Drawer, Segmented, Typography } from "antd";
import {
  BgColorsOutlined,
  MoonOutlined,
  SunOutlined
} from "@ant-design/icons";
import { useUIStore, type ThemeMode } from "@/store/ui";

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
}

const modeOptions = [
  { label: "浅色", value: "light", icon: <SunOutlined /> },
  { label: "深色", value: "dark", icon: <MoonOutlined /> },
  { label: "自动", value: "auto", icon: <BgColorsOutlined /> }
] satisfies Parameters<typeof Segmented>[0]["options"];

export default function SettingsDrawer({ open, onClose }: SettingsDrawerProps) {
  const mode = useUIStore(state => state.mode);
  const setMode = useUIStore(state => state.setMode);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="界面设置"
      width={360}
      closable={false}
      maskClosable
    >
      <Typography.Title level={5} style={{ marginTop: 0 }}>
        整体风格
      </Typography.Title>
      <Segmented
        block
        value={mode}
        options={modeOptions}
        onChange={value => setMode(value as ThemeMode)}
      />
      <Typography.Paragraph
        type="secondary"
        style={{ marginTop: 12, marginBottom: 0, fontSize: 12 }}
      >
        设置会保存在当前浏览器，修改后立即生效。
      </Typography.Paragraph>
    </Drawer>
  );
}
