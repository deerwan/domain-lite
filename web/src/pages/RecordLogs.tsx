import { useEffect, useMemo, useState } from "react";
import { App, Button, Card, Input, Select, Space, Table, Tag } from "antd";
import type { ColumnsType } from "antd/es/table";
import { listRecordLogs } from "@/api/domain";
import { downloadCsv } from "@/lib/csv";
import { errorMessage } from "@/lib/http";
import type { RecordLog } from "@/types/api";
import dayjs from "dayjs";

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
  const [keyword, setKeyword] = useState("");
  const [actionFilter, setActionFilter] = useState<string | undefined>();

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

  const filteredLogs = useMemo(() => {
    const needle = keyword.trim().toLowerCase();
    return logs.filter(log => {
      if (actionFilter && log.action !== actionFilter) return false;
      if (!needle) return true;
      return [
        log.account_name,
        log.zone,
        log.action,
        actionLabel(log.action),
        log.record_type,
        log.record_name,
        log.content_before,
        log.content_after
      ]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [logs, keyword, actionFilter]);

  function exportCsv() {
    downloadCsv<RecordLog>(
      `record-logs-${dayjs().format("YYYYMMDD-HHmm")}.csv`,
      [
        { title: "时间", value: log => log.created_at?.replace("T", " ").slice(0, 19) },
        { title: "DNS 账户", value: log => log.account_name },
        { title: "域名", value: log => log.zone },
        { title: "操作", value: log => actionLabel(log.action) },
        { title: "类型", value: log => log.record_type },
        { title: "记录名", value: log => log.record_name },
        { title: "变更前", value: log => log.content_before },
        { title: "变更后", value: log => log.content_after }
      ],
      filteredLogs
    );
  }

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
        <Space wrap>
          <Input.Search
            allowClear
            placeholder="搜索账户 / 域名 / 记录 / 内容"
            style={{ width: 260 }}
            value={keyword}
            onChange={event => setKeyword(event.target.value)}
          />
          <Select
            allowClear
            placeholder="全部操作"
            style={{ width: 130 }}
            value={actionFilter}
            onChange={value => setActionFilter(value)}
            options={[
              { value: "create", label: "新增" },
              { value: "update", label: "修改" },
              { value: "delete", label: "删除" }
            ]}
          />
          <span className="text-muted">共 {filteredLogs.length} 条</span>
          <Button onClick={exportCsv}>导出 CSV</Button>
          <Button loading={loading} onClick={() => void load()}>
            刷新
          </Button>
        </Space>
      </div>
      <Table
        rowKey="id"
        loading={loading}
        columns={columns}
        dataSource={filteredLogs}
        bordered
        size="middle"
        scroll={{ x: 1200 }}
        pagination={{
          pageSize: 10,
          showSizeChanger: true,
          showTotal: total => `共 ${total} 条`
        }}
        locale={{ emptyText: "没有匹配的变更记录" }}
      />
    </Card>
  );
}
