import { useEffect, useState } from "react";
import { App, Button, Card, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { listRecordLogs } from "@/api/domain";
import { errorMessage } from "@/lib/http";
import type { RecordLog } from "@/types/api";

function actionType(action: string): "success" | "warning" | "error" {
  if (action === "create") return "success";
  if (action === "update") return "warning";
  return "error";
}

function actionLabel(action: string): string {
  if (action === "create") return "新增";
  if (action === "update") return "修改";
  return "删除";
}

export default function RecordLogs() {
  const { message } = App.useApp();
  const [logs, setLogs] = useState<RecordLog[]>([]);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const result = await listRecordLogs();
      setLogs(result.data || []);
    } catch (error) {
      message.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const columns: ColumnsType<RecordLog> = [
    {
      title: "时间",
      dataIndex: "created_at",
      key: "created_at",
      width: 180,
      render: (value: string) => value?.replace("T", " ").slice(0, 19)
    },
    { title: "DNS 账户", dataIndex: "account_name", key: "account_name", width: 150 },
    { title: "域名", dataIndex: "zone", key: "zone", width: 170 },
    {
      title: "操作",
      dataIndex: "action",
      key: "action",
      width: 90,
      render: (value: string) => <Tag color={actionType(value)}>{actionLabel(value)}</Tag>
    },
    { title: "类型", dataIndex: "record_type", key: "record_type", width: 90 },
    { title: "记录名", dataIndex: "record_name", key: "record_name", width: 170 },
    {
      title: "变更前",
      dataIndex: "content_before",
      key: "content_before",
      ellipsis: true,
      render: (value: string) => value || "—"
    },
    {
      title: "变更后",
      dataIndex: "content_after",
      key: "content_after",
      ellipsis: true,
      render: (value: string) => value || "—"
    }
  ];

  return (
    <Card>
      <div className="toolbar">
        <span style={{ fontSize: 18, fontWeight: 600 }}>解析记录变更日志</span>
        <Button loading={loading} onClick={() => void load()}>
          刷新
        </Button>
      </div>
      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={logs}
        bordered
        size="middle"
        scroll={{ x: 1200 }}
        locale={{ emptyText: "暂无变更记录" }}
      />
    </Card>
  );
}
