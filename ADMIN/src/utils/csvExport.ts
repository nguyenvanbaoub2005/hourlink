export interface CsvColumn<T> {
  header: string;
  value: (row: T) => unknown;
}

/**
 * Chuẩn hóa 1 ô CSV theo RFC 4180 và phòng chống CSV Formula Injection (Excel/Sheets).
 */
export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text =
    typeof value === 'boolean'
      ? value
        ? 'Có'
        : 'Không'
      : String(value);

  if (/^[=@\t\r]/.test(text) || /^[+-](?![0-9.])/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

/**
 * Tạo nội dung CSV kèm UTF-8 BOM (\uFEFF) và CRLF để Excel mở tiếng Việt không bị lỗi font.
 */
export function buildCsvContent<T>(
  rows: ReadonlyArray<T>,
  columns: ReadonlyArray<CsvColumn<T>>,
): string {
  const headerLine = columns.map((col) => escapeCsvCell(col.header)).join(',');
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCsvCell(col.value(row))).join(','),
  );
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}`;
}

/**
 * Tạo hậu tố thời gian theo giờ địa phương YYYYMMDD_HHmm (không dùng toISOString()).
 */
function localFileTimestamp(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}${mm}${dd}_${hh}${mi}`;
}

export function formatLocalDateTimeCsv(value?: string | null): string {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mi = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}`;
}

/**
 * Kích hoạt tải file CSV về trình duyệt.
 */
export function downloadCsv<T>(
  filenamePrefix: string,
  rows: ReadonlyArray<T>,
  columns: ReadonlyArray<CsvColumn<T>>,
): void {
  const csv = buildCsvContent(rows, columns);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${filenamePrefix}_${localFileTimestamp()}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Lặp qua các trang phân trang BE (mặc định 100 dòng/trang, tối đa 1.000 dòng) để xuất CSV đầy đủ.
 */
export async function fetchAllPagesForExport<T>(
  fetchPage: (page: number, size: number) => Promise<{ content: T[]; totalPages: number }>,
  maxRows = 1000,
  pageSize = 100,
): Promise<{ rows: T[]; truncated: boolean }> {
  const collected: T[] = [];
  let page = 0;
  let totalPages = 1;
  let truncated = false;

  while (page < totalPages && collected.length < maxRows) {
    const remaining = maxRows - collected.length;
    const reqSize = Math.min(pageSize, remaining);
    const res = await fetchPage(page, reqSize);
    const batch = res.content ?? [];
    collected.push(...batch);
    totalPages = Math.max(res.totalPages ?? 1, 1);
    if (batch.length === 0) break;
    page += 1;
    if (collected.length >= maxRows && page < totalPages) {
      truncated = true;
    }
  }

  return { rows: collected.slice(0, maxRows), truncated };
}
