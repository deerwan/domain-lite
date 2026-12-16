import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Empty, Input, Modal, Tag, theme } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { menuEntries } from "@/config/menus";

interface GlobalSearchProps {
  open: boolean;
  onClose: () => void;
}

function Highlight({ text, query }: { text: string; query: string }) {
  const keyword = query.trim();
  if (!keyword) return <>{text}</>;
  const index = text.toLowerCase().indexOf(keyword.toLowerCase());
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + keyword.length)}</mark>
      {text.slice(index + keyword.length)}
    </>
  );
}

export default function GlobalSearch({ open, onClose }: GlobalSearchProps) {
  const navigate = useNavigate();
  const { token } = theme.useToken();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
    }
  }, [open]);

  const results = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword) return menuEntries;
    return menuEntries.filter(item =>
      [item.label, item.key, item.keywords || ""]
        .join(" ")
        .toLowerCase()
        .includes(keyword)
    );
  }, [query]);

  useEffect(() => {
    if (activeIndex >= results.length) setActiveIndex(0);
  }, [activeIndex, results.length]);

  function go(path: string) {
    navigate(path);
    onClose();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length) setActiveIndex(index => (index + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length)
        setActiveIndex(index => (index - 1 + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      const item = results[activeIndex];
      if (item) go(item.key);
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title={null}
      footer={null}
      width={560}
      centered
      destroyOnHidden
      styles={{ body: { padding: 0 } }}
    >
      <div
        style={{
          padding: 12,
          borderBottom: `1px solid ${token.colorBorderSecondary}`
        }}
      >
        <Input
          autoFocus
          allowClear
          size="large"
          prefix={<SearchOutlined />}
          placeholder="搜索菜单，例如：域名、解析、通知"
          value={query}
          onChange={event => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
        />
      </div>

      <div style={{ maxHeight: 360, overflowY: "auto", padding: 8 }}>
        {results.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description="没有匹配的菜单"
            style={{ padding: "32px 0" }}
          />
        ) : (
          results.map((item, index) => (
            <button
              key={item.key}
              type="button"
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => go(item.key)}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                border: "none",
                borderRadius: token.borderRadius,
                background:
                  index === activeIndex ? token.colorFillTertiary : "transparent",
                color: token.colorText,
                cursor: "pointer",
                textAlign: "left",
                fontSize: 14
              }}
            >
              <span style={{ display: "flex", color: token.colorPrimary }}>
                {item.icon}
              </span>
              <span>
                <Highlight text={item.label} query={query} />
              </span>
              <span className="text-muted" style={{ marginLeft: "auto" }}>
                {item.key}
              </span>
            </button>
          ))
        )}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "flex-end",
          gap: 8,
          padding: "8px 12px",
          borderTop: `1px solid ${token.colorBorderSecondary}`,
          color: token.colorTextTertiary,
          fontSize: 12
        }}
      >
        <span>↑ ↓ 选择 · Enter 打开 · Esc 关闭</span>
        <Tag style={{ margin: 0 }}>ESC</Tag>
      </div>
    </Modal>
  );
}
