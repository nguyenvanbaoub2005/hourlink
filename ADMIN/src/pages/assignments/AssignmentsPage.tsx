import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  useReactTable,
} from '@tanstack/react-table';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock3,
  Download,
  ExternalLink,
  Eye,
  Hourglass,
  Paperclip,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  assignmentsApi,
  type AdminAssignment,
  type AssignmentStatus,
  type AssignmentType,
} from '@/api/assignments';
import { downloadCsv, fetchAllPagesForExport, formatLocalDateTimeCsv } from '@/utils/csvExport';

const STATUS_META: Record<AssignmentStatus, { label: string; className: string }> = {
  ASSIGNED: { label: 'Chưa nộp', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  SUBMITTED: { label: 'Chờ chấm', className: 'bg-violet-50 text-violet-700 border-violet-200' },
  NEEDS_REVISION: { label: 'Cần làm lại', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  PASSED: { label: 'Đã đạt', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  FAILED: { label: 'Chưa đạt', className: 'bg-red-50 text-red-700 border-red-200' },
};

const TYPE_LABEL: Record<AssignmentType, string> = {
  PREPARATION: 'Chuẩn bị',
  PRACTICE: 'Thực hành',
  ASSESSMENT: 'Kiểm tra',
};

const tooltipStyle = {
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
  fontSize: 12,
};

const numberFormat = new Intl.NumberFormat('vi-VN');

const formatDateTime = (value?: string | null) => {
  if (!value) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));
};

const formatScore = (value?: number | null) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
};

const formatPercent = (value?: number | null) => {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}%`;
};

const formatHours = (hours?: number | null) => {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '—';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} phút`;
  if (hours < 48) return `${hours} giờ`;
  return `${Math.round((hours / 24) * 10) / 10} ngày`;
};

function StatusBadge({ status }: { status: AssignmentStatus }) {
  const item = STATUS_META[status] ?? STATUS_META.ASSIGNED;
  return (
    <span className={`inline-flex whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold ${item.className}`}>
      {item.label}
    </span>
  );
}

const columnHelper = createColumnHelper<AdminAssignment>();

export default function AssignmentsPage() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<AssignmentStatus | ''>('');
  const [type, setType] = useState<AssignmentType | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [pendingOver7DaysOnly, setPendingOver7DaysOnly] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const size = 10;

  const overviewQuery = useQuery({
    queryKey: ['admin-assignments-overview'],
    queryFn: assignmentsApi.getOverview,
  });

  const listQuery = useQuery({
    queryKey: ['admin-assignments', page, search, status, type, overdueOnly, pendingOver7DaysOnly],
    queryFn: () =>
      assignmentsApi.getAssignments({
        page,
        size,
        search,
        status,
        type,
        overdueOnly,
        pendingOver7DaysOnly,
      }),
  });

  const detailQuery = useQuery({
    queryKey: ['admin-assignment-detail', selectedId],
    queryFn: () => assignmentsApi.getDetail(selectedId!),
    enabled: Boolean(selectedId),
  });

  const isFetching = overviewQuery.isFetching || listQuery.isFetching;

  const refresh = async () => {
    const results = await Promise.all([overviewQuery.refetch(), listQuery.refetch()]);
    if (results.some((r) => r.isError)) {
      toast.error('Không thể cập nhật đầy đủ dữ liệu bài tập');
      return;
    }
    toast.success('Đã cập nhật dữ liệu bài tập');
  };

  const clearFilters = () => {
    setSearch('');
    setStatus('');
    setType('');
    setOverdueOnly(false);
    setPendingOver7DaysOnly(false);
    setPage(0);
  };

  const togglePendingOver7Days = () => {
    setPendingOver7DaysOnly((prev) => !prev);
    setOverdueOnly(false);
    setStatus('');
    setPage(0);
  };

  const items = listQuery.data?.content ?? [];
  const overview = overviewQuery.data;

  const columns = useMemo(
    () => [
      columnHelper.accessor('title', {
        header: 'Bài tập & Kỹ năng',
        cell: (info) => {
          const item = info.row.original;
          return (
            <div className="max-w-[260px]">
              <p className="truncate font-semibold text-text" title={item.title}>
                {item.title}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                <span className="truncate">{item.skillName}</span>
                <span>·</span>
                <span className="rounded bg-surface-2 px-1.5 py-0.5 font-medium text-text-muted">
                  {TYPE_LABEL[item.assignmentType]}
                </span>
                {!item.required && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                    Luyện thêm
                  </span>
                )}
              </div>
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'mentor',
        header: 'Mentor',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-text">{row.original.mentorName}</p>
            <p className="text-xs text-text-muted">{row.original.mentorEmail}</p>
          </div>
        ),
      }),
      columnHelper.display({
        id: 'learner',
        header: 'Học viên',
        cell: ({ row }) => (
          <div>
            <p className="font-medium text-text">{row.original.learnerName}</p>
            <p className="text-xs text-text-muted">{row.original.learnerEmail}</p>
          </div>
        ),
      }),
      columnHelper.display({
        id: 'score',
        header: 'Điểm & Xếp loại',
        cell: ({ row }) => {
          const item = row.original;
          if (item.latestScore === null || item.latestScore === undefined) {
            return <span className="text-text-muted">—</span>;
          }
          return (
            <div>
              <p className="font-bold text-text">{formatScore(item.latestScore)} / 10</p>
              <p className="text-xs text-text-muted">{item.latestGradeLabel || 'Đã chấm'}</p>
            </div>
          );
        },
      }),
      columnHelper.display({
        id: 'deadline',
        header: 'Hạn nộp & Lượt',
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div>
              <p className={`text-xs font-medium ${item.overdue ? 'text-red-600 font-semibold' : 'text-text'}`}>
                {item.dueAt ? formatDateTime(item.dueAt) : 'Không giới hạn'}
              </p>
              <p className="mt-0.5 text-xs text-text-muted">
                Lượt nộp: {item.attemptCount}/{item.maxAttempts ?? '∞'}
              </p>
            </div>
          );
        },
      }),
      columnHelper.accessor('status', {
        header: 'Trạng thái',
        cell: (info) => <StatusBadge status={info.getValue()} />,
      }),
      columnHelper.display({
        id: 'actions',
        header: () => <div className="text-right">Chi tiết</div>,
        cell: ({ row }) => (
          <div className="text-right">
            <button
              type="button"
              onClick={() => setSelectedId(row.original.id)}
              className="inline-flex items-center gap-1 rounded-lg px-3 py-2 font-semibold text-primary hover:bg-primary/10"
            >
              <Eye size={15} /> Xem
            </button>
          </div>
        ),
      }),
    ],
    []
  );

  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const pendingAlerts = overview?.pendingOver7Days ?? [];
  const hasPendingAlerts = (overview?.pendingGradeOver7DaysCount ?? 0) > 0;

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const { rows, truncated } = await fetchAllPagesForExport((p, s) =>
        assignmentsApi.getAssignments({
          page: p,
          size: s,
          search,
          status,
          type,
          overdueOnly,
          pendingOver7DaysOnly,
        }),
      );
      if (rows.length === 0) {
        toast('Không có bài tập nào để xuất');
        return;
      }
      downloadCsv('hourlink_bai_tap', rows, [
        { header: 'Mã bài tập', value: (a) => a.id },
        { header: 'Tiêu đề', value: (a) => a.title },
        { header: 'Loại bài', value: (a) => a.assignmentType },
        { header: 'Bắt buộc', value: (a) => a.required },
        { header: 'Kỹ năng', value: (a) => a.skillName },
        { header: 'Mentor', value: (a) => a.mentorName },
        { header: 'Email Mentor', value: (a) => a.mentorEmail },
        { header: 'Học viên', value: (a) => a.learnerName },
        { header: 'Email Học viên', value: (a) => a.learnerEmail },
        { header: 'Trạng thái', value: (a) => STATUS_META[a.status]?.label ?? a.status },
        { header: 'Lượt nộp', value: (a) => a.attemptCount },
        { header: 'Điểm (/10)', value: (a) => a.latestScore ?? '' },
        { header: 'Xếp loại', value: (a) => a.latestGradeLabel ?? '' },
        { header: 'Hạn nộp', value: (a) => formatLocalDateTimeCsv(a.dueAt) },
        { header: 'Quá hạn', value: (a) => a.overdue },
        { header: 'Ngày tạo', value: (a) => formatLocalDateTimeCsv(a.createdAt) },
      ]);
      toast.success(
        truncated
          ? `Đã xuất ${rows.length} bài tập đầu tiên (giới hạn 1.000 dòng)`
          : `Đã xuất ${rows.length} bài tập ra CSV`,
      );
    } catch {
      toast.error('Không thể xuất file CSV bài tập');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text">Quản lý Bài tập & Chấm điểm</h1>
          <p className="mt-1 text-sm text-text-muted">
            Giám sát tiến độ giao bài, tỷ lệ đạt, phân bố điểm và các bài chờ chấm tồn đọng.
          </p>
          {overview?.generatedAt && (
            <p className="mt-1 text-xs text-text-dim">
              Cập nhật lúc {formatDateTime(overview.generatedAt)}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-semibold text-text shadow-sm hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Download size={16} /> {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </button>
          <button
            type="button"
            onClick={refresh}
            disabled={isFetching}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-semibold text-text shadow-sm hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} /> Làm mới
          </button>
        </div>
      </div>

      {/* Overview error banner */}
      {overviewQuery.isError && (
        <div className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-red-700">
            Không thể tải thống kê bài tập. Hãy kiểm tra Backend và quyền Admin.
          </p>
          <button
            type="button"
            onClick={() => overviewQuery.refetch()}
            className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-red-700 shadow-sm"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <div className="rounded-2xl border border-border bg-white p-4 shadow-sm">
          <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <ClipboardCheck size={18} />
          </div>
          <p className="text-2xl font-bold text-text">
            {overviewQuery.isLoading ? '…' : numberFormat.format(overview?.totalAssignments ?? 0)}
          </p>
          <p className="mt-1 text-xs font-medium text-text-muted">Tổng bài tập</p>
          <p className="mt-0.5 text-[11px] text-text-dim">
            {numberFormat.format(overview?.requiredAssignments ?? 0)} bài bắt buộc
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-white p-4 shadow-sm">
          <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={18} />
          </div>
          <p className="text-2xl font-bold text-text">
            {overviewQuery.isLoading ? '…' : formatPercent(overview?.passRatePercent)}
          </p>
          <p className="mt-1 text-xs font-medium text-text-muted">Tỷ lệ đạt</p>
          <p className="mt-0.5 text-[11px] text-text-dim">
            {numberFormat.format(overview?.passedCount ?? 0)}/{numberFormat.format(overview?.gradedCount ?? 0)} bài đã chấm
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-white p-4 shadow-sm">
          <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <Award size={18} />
          </div>
          <p className="text-2xl font-bold text-text">
            {overviewQuery.isLoading
              ? '…'
              : overview?.averageScore !== null && overview?.averageScore !== undefined
                ? `${formatScore(overview.averageScore)}/10`
                : '—'}
          </p>
          <p className="mt-1 text-xs font-medium text-text-muted">Điểm TB hệ thống</p>
          <p className="mt-0.5 text-[11px] text-text-dim">
            Phản hồi TB: {formatHours(overview?.avgGradingHours)}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-white p-4 shadow-sm">
          <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <Clock3 size={18} />
          </div>
          <p className="text-2xl font-bold text-text">
            {overviewQuery.isLoading ? '…' : numberFormat.format(overview?.overdueCount ?? 0)}
          </p>
          <p className="mt-1 text-xs font-medium text-text-muted">Bài quá hạn</p>
          <p className="mt-0.5 text-[11px] text-text-dim">
            Chiếm {formatPercent(overview?.overdueRatePercent)} · Đúng hạn {formatPercent(overview?.onTimeRatePercent)}
          </p>
        </div>

        <button
          type="button"
          onClick={togglePendingOver7Days}
          className={`rounded-2xl border p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
            pendingOver7DaysOnly
              ? 'border-orange-400 bg-orange-50 ring-2 ring-orange-200'
              : hasPendingAlerts
                ? 'border-orange-200 bg-orange-50/60'
                : 'border-border bg-white'
          }`}
        >
          <div
            className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${
              hasPendingAlerts ? 'bg-orange-100 text-orange-600' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Hourglass size={18} />
          </div>
          <p className={`text-2xl font-bold ${hasPendingAlerts ? 'text-orange-700' : 'text-text'}`}>
            {overviewQuery.isLoading ? '…' : numberFormat.format(overview?.pendingGradeOver7DaysCount ?? 0)}
          </p>
          <p className="mt-1 text-xs font-medium text-text-muted">Chờ chấm &gt; 7 ngày</p>
          <p className="mt-0.5 text-[11px] text-text-dim">
            {pendingOver7DaysOnly ? 'Đang lọc danh sách này' : 'Nhấn để lọc nhanh'}
          </p>
        </button>
      </div>

      {/* Charts & Watchlist Row */}
      <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
        <section className="rounded-2xl border border-border bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-text">Phân bố xếp loại toàn hệ thống</h2>
              <p className="mt-1 text-xs text-text-muted">
                Tổng hợp từ {numberFormat.format(overview?.gradedCount ?? 0)} bài tập đã được chấm điểm.
              </p>
            </div>
            <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-text-muted">
              Cần sửa/chưa đạt: {formatPercent(overview?.failOrRevisionRatePercent)}
            </span>
          </div>

          {overviewQuery.isLoading ? (
            <div className="flex h-[240px] items-end gap-4 px-4 pb-4">
              {[40, 72, 56, 30, 22].map((h, i) => (
                <div key={i} className="flex-1 animate-pulse rounded-t-lg bg-surface-3" style={{ height: `${h}%` }} />
              ))}
            </div>
          ) : !overview || overview.gradedCount === 0 ? (
            <div className="flex h-[240px] flex-col items-center justify-center text-center text-sm text-text-muted">
              Chưa có bài tập nào được chấm điểm để hiển thị biểu đồ phân bố.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={overview.gradeDistribution} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 12, fill: '#475569' }}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  labelStyle={{ color: '#1e293b', fontWeight: 600 }}
                  cursor={{ fill: '#f8fafc' }}
                  formatter={(value, _name, item) => {
                    const count = typeof value === 'number' ? value : Number(value ?? 0);
                    const pct = (item?.payload as { percent?: number } | undefined)?.percent ?? 0;
                    return [`${count} bài (${formatPercent(pct)})`, 'Số lượng'];
                  }}
                />
                <Bar dataKey="count" name="Số lượng" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {overview.gradeDistribution.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-text">Chờ chấm quá 7 ngày</h2>
              <p className="mt-1 text-xs text-text-muted">Danh sách bài nộp cần nhắc mentor xử lý sớm.</p>
            </div>
            {hasPendingAlerts && (
              <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-700">
                <AlertTriangle size={13} /> {overview?.pendingGradeOver7DaysCount}
              </span>
            )}
          </div>

          {overviewQuery.isLoading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 animate-pulse rounded-xl bg-surface-2" />
              ))}
            </div>
          ) : pendingAlerts.length === 0 ? (
            <div className="flex h-[200px] flex-col items-center justify-center rounded-xl bg-emerald-50/60 p-4 text-center">
              <CheckCircle2 size={28} className="mb-2 text-emerald-600" />
              <p className="text-sm font-semibold text-emerald-800">Không có bài tồn đọng</p>
              <p className="mt-1 text-xs text-emerald-700/80">
                Tất cả bài nộp đều đang được chấm trong vòng 7 ngày.
              </p>
            </div>
          ) : (
            <div className="max-h-[240px] space-y-2.5 overflow-y-auto pr-1">
              {pendingAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-orange-100 bg-orange-50/50 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-text" title={alert.title}>
                      {alert.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-text-muted">
                      {alert.skillName} · Mentor: {alert.mentorName}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-orange-700">
                      Đã chờ {alert.waitingDays} ngày · HV: {alert.learnerName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedId(alert.id)}
                    className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-primary shadow-sm hover:bg-primary/10"
                  >
                    Xem
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Filters & TanStack Table */}
      <div className="rounded-2xl border border-border bg-white shadow-sm">
        <div className="grid gap-3 border-b border-border p-4 md:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto_auto_auto]">
          <label className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Tên bài tập, mentor, học viên, email, kỹ năng..."
              className="w-full rounded-xl border border-border bg-surface-2 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-primary"
            />
          </label>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as AssignmentStatus | '');
              setPendingOver7DaysOnly(false);
              setPage(0);
            }}
            className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary"
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATUS_META).map(([value, meta]) => (
              <option key={value} value={value}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value as AssignmentType | '');
              setPage(0);
            }}
            className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary"
          >
            <option value="">Tất cả loại bài</option>
            {Object.entries(TYPE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setOverdueOnly((prev) => !prev);
              setPendingOver7DaysOnly(false);
              setPage(0);
            }}
            className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
              overdueOnly
                ? 'border-red-300 bg-red-50 text-red-700'
                : 'border-border bg-white text-text-muted hover:bg-surface-2'
            }`}
          >
            Chỉ bài quá hạn
          </button>

          <button
            type="button"
            onClick={togglePendingOver7Days}
            className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
              pendingOver7DaysOnly
                ? 'border-orange-300 bg-orange-50 text-orange-700'
                : 'border-border bg-white text-text-muted hover:bg-surface-2'
            }`}
          >
            Chờ chấm &gt; 7 ngày
          </button>

          <button
            type="button"
            onClick={clearFilters}
            className="rounded-xl px-3 py-2 text-sm font-medium text-text-muted hover:bg-surface-2"
          >
            Xóa lọc
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px] text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase tracking-wide text-text-muted">
              {table.getHeaderGroups().map((headerGroup) => (
                <tr key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <th key={header.id} className="px-5 py-3">
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-border">
              {listQuery.isLoading && (
                <tr>
                  <td colSpan={columns.length} className="py-14 text-center text-sm text-text-muted">
                    Đang tải danh sách bài tập...
                  </td>
                </tr>
              )}
              {listQuery.isError && (
                <tr>
                  <td colSpan={columns.length} className="py-14 text-center text-sm text-danger">
                    Không thể tải dữ liệu. Vui lòng kiểm tra Backend và thử lại.
                  </td>
                </tr>
              )}
              {!listQuery.isLoading && !listQuery.isError && items.length === 0 && (
                <tr>
                  <td colSpan={columns.length} className="py-14 text-center text-sm text-text-muted">
                    Không có bài tập phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              )}
              {!listQuery.isLoading &&
                !listQuery.isError &&
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-surface-hover">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-5 py-4 align-top">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-border px-5 py-4 text-sm">
          <span className="text-text-muted">
            {numberFormat.format(listQuery.data?.totalElements ?? 0)} bài tập
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((value) => value - 1)}
              className="rounded-lg border border-border p-2 disabled:opacity-40"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="min-w-24 text-center text-text-muted">
              Trang {page + 1}/{Math.max(listQuery.data?.totalPages ?? 1, 1)}
            </span>
            <button
              type="button"
              disabled={page + 1 >= (listQuery.data?.totalPages ?? 1)}
              onClick={() => setPage((value) => value + 1)}
              className="rounded-lg border border-border p-2 disabled:opacity-40"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Slide-over Detail Drawer */}
      {selectedId && (
        <div
          className="fixed inset-0 z-[80] flex justify-end bg-slate-900/40 backdrop-blur-sm"
          onMouseDown={() => setSelectedId(null)}
        >
          <aside
            className="h-full w-full max-w-2xl overflow-y-auto bg-white shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-white px-6 py-5">
              <div className="min-w-0 pr-3">
                <h2 className="text-xl font-bold text-text">Chi tiết bài tập</h2>
                <p className="truncate text-xs text-text-muted">Mã: {selectedId}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-lg p-2 hover:bg-surface-2"
              >
                <X size={20} />
              </button>
            </div>

            {detailQuery.isLoading && (
              <p className="p-8 text-center text-text-muted">Đang tải chi tiết bài tập...</p>
            )}
            {detailQuery.isError && (
              <p className="p-8 text-center text-danger">Không thể tải chi tiết bài tập.</p>
            )}

            {detailQuery.data && (() => {
              const detail = detailQuery.data;
              const s = detail.summary;
              return (
                <div className="space-y-6 p-6">
                  <section>
                    <div className="mb-3 flex flex-wrap items-center gap-2.5">
                      <h3 className="text-xl font-bold text-text">{s.title}</h3>
                      <StatusBadge status={s.status} />
                      <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs font-semibold text-text-muted">
                        {TYPE_LABEL[s.assignmentType]}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                        {s.required ? 'Bắt buộc' : 'Luyện thêm'}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-6 text-text-muted">
                      {detail.description}
                    </p>
                  </section>

                  <section className="grid gap-3 rounded-2xl bg-surface-2 p-4 sm:grid-cols-2">
                    <Info label="Kỹ năng / Danh mục" value={s.categoryName ? `${s.skillName} (${s.categoryName})` : s.skillName} />
                    <Info label="Buổi học liên quan" value={`${s.appointmentTitle ?? '—'}${s.appointmentStatus ? ` (${s.appointmentStatus})` : ''}`} />
                    <Info label="Hình thức chấm" value={s.gradingMode === 'CRITERIA_SUM' ? 'Theo barem tiêu chí' : 'Chấm điểm tổng'} />
                    <Info label="Thang điểm / Ngưỡng đạt" value={`Tối đa ${formatScore(s.maxScore)}đ · Đạt từ ${formatScore(s.passingScore)}/10`} />
                    <Info label="Hạn nộp" value={s.dueAt ? `${formatDateTime(s.dueAt)}${s.overdue ? ' (Quá hạn)' : ''}` : 'Không giới hạn'} />
                    <Info label="Nộp trễ & Lượt nộp" value={`${detail.allowLateSubmission ? 'Cho phép nộp trễ' : 'Khóa sau hạn'} · ${s.attemptCount}/${s.maxAttempts ?? '∞'} lượt`} />
                  </section>

                  <section className="grid gap-3 sm:grid-cols-2">
                    <Person title="Người hướng dẫn (Mentor)" name={s.mentorName} email={s.mentorEmail} />
                    <Person title="Học viên" name={s.learnerName} email={s.learnerEmail} />
                  </section>

                  {detail.promptAttachments.length > 0 && (
                    <section className="rounded-2xl border border-border p-4">
                      <h4 className="mb-3 flex items-center gap-2 text-sm font-bold text-text">
                        <Paperclip size={16} /> Tệp đính kèm đề bài ({detail.promptAttachments.length})
                      </h4>
                      <div className="space-y-2">
                        {detail.promptAttachments.map((att, idx) => (
                          <a
                            key={`${att.url}-${idx}`}
                            href={att.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/10"
                          >
                            <span className="truncate">{att.name}</span>
                            <ExternalLink size={14} className="shrink-0" />
                          </a>
                        ))}
                      </div>
                    </section>
                  )}

                  {detail.criteria.length > 0 && (
                    <section className="rounded-2xl border border-border p-4">
                      <h4 className="mb-3 text-sm font-bold text-text">
                        Barem chấm điểm ({detail.criteria.length} tiêu chí)
                      </h4>
                      <div className="space-y-2">
                        {detail.criteria.map((c) => (
                          <div key={c.id} className="flex items-start justify-between gap-3 rounded-xl bg-surface-2 p-3">
                            <div>
                              <p className="text-sm font-semibold text-text">
                                {c.orderIndex}. {c.name}
                              </p>
                              {c.description && (
                                <p className="mt-0.5 text-xs text-text-muted">{c.description}</p>
                              )}
                            </div>
                            <span className="shrink-0 rounded-lg bg-white px-2 py-1 text-xs font-bold text-text shadow-sm">
                              {formatScore(c.maxScore)}đ
                            </span>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <section>
                    <h4 className="mb-3 text-sm font-bold text-text">
                      Lịch sử nộp bài & chấm điểm ({detail.submissions.length})
                    </h4>
                    {detail.submissions.length === 0 ? (
                      <p className="rounded-xl bg-surface-2 p-4 text-sm text-text-muted">
                        Học viên chưa nộp bài tập này.
                      </p>
                    ) : (
                      <div className="space-y-4">
                        {detail.submissions.map((sub) => (
                          <div key={sub.id} className="rounded-2xl border border-border p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                                  Lần nộp #{sub.attemptNo}
                                </span>
                                {sub.late && (
                                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200">
                                    Nộp trễ
                                  </span>
                                )}
                                {sub.resultStatus && <StatusBadge status={sub.resultStatus} />}
                              </div>
                              <span className="text-xs text-text-muted">
                                {formatDateTime(sub.submittedAt)}
                              </span>
                            </div>

                            {sub.content && (
                              <p className="mt-3 whitespace-pre-wrap rounded-xl bg-surface-2 p-3 text-sm text-text">
                                {sub.content}
                              </p>
                            )}

                            {sub.submissionLink && (
                              <a
                                href={sub.submissionLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                              >
                                <ExternalLink size={13} /> Liên kết bài làm: {sub.submissionLink}
                              </a>
                            )}

                            {sub.attachments.length > 0 && (
                              <div className="mt-3 space-y-1.5">
                                {sub.attachments.map((att, idx) => (
                                  <a
                                    key={`${att.url}-${idx}`}
                                    href={att.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-primary hover:bg-surface-2"
                                  >
                                    <span className="truncate">{att.name}</span>
                                    <ExternalLink size={12} className="shrink-0" />
                                  </a>
                                ))}
                              </div>
                            )}

                            {sub.score !== null && sub.score !== undefined && (
                              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <p className="text-sm font-bold text-emerald-800">
                                    Điểm: {formatScore(sub.score)} / 10
                                    {sub.gradeLabel ? ` (${sub.gradeLabel})` : ''}
                                    {sub.rawScore !== null && sub.rawScore !== undefined && Math.abs((s.maxScore || 10) - 10) > 0.001
                                      ? ` · Điểm gốc: ${formatScore(sub.rawScore)}/${formatScore(s.maxScore)}`
                                      : ''}
                                  </p>
                                  <span className="text-xs text-emerald-700/80">
                                    Chấm lúc {formatDateTime(sub.gradedAt)}
                                  </span>
                                </div>

                                {sub.criterionScores.length > 0 && (
                                  <div className="mt-2.5 space-y-1.5 border-t border-emerald-200/70 pt-2.5">
                                    {sub.criterionScores.map((cs) => (
                                      <div key={cs.id} className="text-xs">
                                        <span className="font-semibold text-text">
                                          {cs.criterionName}: {formatScore(cs.score)}/{formatScore(cs.criterionMaxScore)}đ
                                        </span>
                                        {cs.comment && (
                                          <span className="text-text-muted"> — {cs.comment}</span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {sub.strengths && (
                                  <p className="mt-2 whitespace-pre-wrap text-xs text-text">
                                    <span className="font-semibold text-emerald-700">Điểm mạnh: </span>
                                    {sub.strengths}
                                  </p>
                                )}
                                {sub.improvements && (
                                  <p className="mt-1 whitespace-pre-wrap text-xs text-text">
                                    <span className="font-semibold text-amber-700">Cần cải thiện: </span>
                                    {sub.improvements}
                                  </p>
                                )}
                                {sub.mentorFeedback && (
                                  <p className="mt-1 whitespace-pre-wrap text-xs text-text">
                                    <span className="font-semibold text-text">Nhận xét: </span>
                                    {sub.mentorFeedback}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              );
            })()}
          </aside>
        </div>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="mb-1 last:mb-0">
      <p className="text-xs font-medium uppercase tracking-wide text-text-muted">{label}</p>
      <p className="mt-1 break-words text-sm font-medium text-text">{value}</p>
    </div>
  );
}

function Person({ title, name, email }: { title: string; name: string; email: string }) {
  return (
    <div className="rounded-2xl border border-border p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-text-muted">{title}</p>
      <p className="mt-2 font-semibold text-text">{name || '—'}</p>
      <p className="text-sm text-text-muted">{email || '—'}</p>
    </div>
  );
}
