export interface CsvColumn<T> {
  title: string;
  value: (row: T) => string | number | boolean | null | undefined;
}

function escapeCell(value: string | number | boolean | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  // 防止导出的内容在 Excel 中被当作公式执行。
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function downloadCsv<T>(
  filename: string,
  columns: ReadonlyArray<CsvColumn<T>>,
  rows: ReadonlyArray<T>
): void {
  const lines = [
    columns.map(column => escapeCell(column.title)).join(","),
    ...rows.map(row => columns.map(column => escapeCell(column.value(row))).join(","))
  ];
  const blob = new Blob(["\ufeff", lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
