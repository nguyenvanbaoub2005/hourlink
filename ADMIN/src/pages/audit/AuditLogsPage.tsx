import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Eye,
  RefreshCw,
  ScrollText,
  Search,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  auditLogsApi,
  type AdminAuditLog,
  type AdminAuditTargetType,
} from '@/api/auditLogs';
import { downloadCsv, fetchAllPagesForExport, formatLocalDateTimeCsv } from '@/utils/csvExport';

const TARGET_META: Record<AdminAuditTargetType, { label: string; className: string }> = {
  USER: { label: 'Người dùng', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  WALLET: { label: 'Ví Time Credit', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REPORT: { label: 'Báo cáo', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  SKILL: { label: 'Kỹ năng', className: 'bg-violet-50 text-violet-700 border-violet-200' },
  SKILL_CATEGORY: { label: 'Danh mục kỹ năng', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  HELP_REQUEST: { label: 'Yêu cầu hỗ trợ', className: 'bg-orange-50 text-orange-700 border-orange-200' },
  COMMUNITY_ACTIVITY: { label: 'Cộng đồng', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  BROADCAST: { label: 'Thông báo hệ thống', className: 'bg-blue-50 text-blue-700 border-blue-200' },
  SYSTEM: { label: 'Hệ thống', className: 'bg-slate-100 text-slate-700 border-slate-200' },
};

const ACTION_LABELS: Record<string, string> = {
  USER_CREATE: 'Tạo người dùng',
  USER_UPDATE: 'Cập nhật người dùng',
  USER_UPDATE_NOTES: 'Sửa ghi chú QT',
  USER_WARN: 'Cảnh cáo người dùng',
  USER_LOCK: 'Khóa tài khoản',
  USER_UNLOCK: 'Mở khóa tài khoản',
  USER_SOFT_DELETE: 'Xóa mềm tài khoản',
  USER_RESET_PASSWORD: 'Đặt lại mật khẩu',
  WALLET_ADJUSTMENT: 'Điều chỉnh ví',
  WALLET_INITIALIZED: 'Khởi tạo ví',
  REPORT_UPDATE_STATUS: 'Xử lý báo cáo',
  SKILL_CREATE: 'Tạo kỹ năng',
  SKILL_UPDATE: 'Cập nhật kỹ năng',
  SKILL_HIDE: 'Ẩn kỹ năng',
  SKILL_SHOW: 'Hiện kỹ năng',
  SKILL_DELETE: 'Xóa mềm kỹ năng',
  SKILL_WARN: 'Cảnh cáo kỹ năng',
  CATEGORY_CREATE: 'Tạo danh mục',
  CATEGORY_UPDATE: 'Sửa danh mục',
  CATEGORY_DELETE: 'Xóa danh mục',
  HELP_REQUEST_CREATE: 'Tạo yêu cầu hỗ trợ',
  HELP_REQUEST_UPDATE: 'Sửa yêu cầu hỗ trợ',
  HELP_REQUEST_DELETE: 'Xóa yêu cầu hỗ trợ',
  HELP_REQUEST_WARN: 'Cảnh cáo yêu cầu',
  COMMUNITY_CLOSE: 'Đóng đăng ký CĐ',
  COMMUNITY_CANCEL: 'Hủy hoạt động CĐ',
  BROADCAST_SEND: 'Gửi thông báo hệ thống',
};

const actionLabel = (actionType: string) => ACTION_LABELS[actionType] ?? actionType;

const actionBadgeClass = (actionType: string) => {
  if (actionType.includes('DELETE') || actionType.includes('LOCK') || actionType.includes('CANCEL')) {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (actionType.includes('WARN') || actionType.includes('HIDE') || actionType.includes('CLOSE')) {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  if (actionType.includes('WALLET') || actionType.includes('UNLOCK') || actionType.includes('SHOW')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  return 'bg-blue-50 text-blue-700 border-blue-200';
};

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(value));

export default function AuditLogsPage() {
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [actionType, setActionType] = useState('');
  const [targetType, setTargetType] = useState<AdminAuditTargetType | ''>('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selected, setSelected] = useState<AdminAuditLog | null>(null);
  const [exporting, setExporting] = useState(false);
  const size = 20;

  const statsQuery = useQuery({
    queryKey: ['admin-audit-stats'],
    queryFn: auditLogsApi.getStats,
  });

  const logsQuery = useQuery({
    queryKey: ['admin-audit-logs', page, search, adminEmail, actionType, targetType, dateFrom, dateTo],
    queryFn: () =>
      auditLogsApi.getLogs({
        page,
        size,
        search,
        adminEmail,
        actionType,
        targetType,
        dateFrom,
        dateTo,
      }),
  });

  const stats = statsQuery.data;
  const items = logsQuery.data?.content ?? [];
  const isFetching = statsQuery.isFetching || logsQuery.isFetching;

  const refresh = async () => {
    const results = await Promise.all([statsQuery.refetch(), logsQuery.refetch()]);
    if (results.some((r) => r.isError)) {
      toast.error('Không thể làm mới nhật ký kiểm toán');
      return;
    }
    toast.success('Đã cập nhật nhật ký kiểm toán');
  };

  const clearFilters = () => {
    setSearch('');
    setAdminEmail('');
    setActionType('');
    setTargetType('');
    setDateFrom('');
    setDateTo('');
    setPage(0);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const { rows, truncated } = await fetchAllPagesForExport((p, s) =>
        auditLogsApi.getLogs({
          page: p,
          size: s,
          search,
          adminEmail,
          actionType,
          targetType,
          dateFrom,
          dateTo,
        }),
      );
      if (rows.length === 0) {
        toast('Không có nhật ký kiểm toán để xuất');
        return;
      }
      downloadCsv('hourlink_nhat_ky_kiem_toan', rows, [
        { header: 'Thời gian', value: (log) => formatLocalDateTimeCsv(log.createdAt) },
        { header: 'Quản trị viên', value: (log) => log.adminName },
        { header: 'Email QT', value: (log) => log.adminEmail },
        { header: 'Mã hành động', value: (log) => log.actionType },
        { header: 'Hành động', value: (log) => actionLabel(log.actionType) },
        { header: 'Nhóm đối tượng', value: (log) => TARGET_META[log.targetType]?.label ?? log.targetType },
        { header: 'Đối tượng', value: (log) => log.targetLabel ?? '' },
        { header: 'Tóm tắt', value: (log) => log.summary },
        { header: 'Chi tiết / Lý do', value: (log) => log.details ?? '' },
      ]);
      toast.success(
        truncated
          ? `Đã xuất ${rows.length} dòng đầu tiên (giới hạn 1.000 dòng)`
          : `Đã xuất ${rows.length} bản ghi nhật ký ra CSV`,
      );
    } catch {
      toast.error('Không thể xuất file CSV nhật ký kiểm toán');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text">Nhật ký Kiểm toán</h1>
          <p className="mt-1 text-sm text-text-muted">
            Truy vết toàn bộ thao tác quản trị người dùng, ví Time Credit, báo cáo, kỹ năng và thông báo hệ thống.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text shadow-sm transition hover:bg-surface-2 disabled:opacity-60"
          >
            <Download size={16} />
            {exporting ? 'Đang xuất...' : 'Xuất CSV'}
          </button>
          <button
            type="button"
            onClick={refresh}
            disabled={isFetching}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text shadow-sm transition hover:bg-surface-2 disabled:opacity-60"
          >
            <RefreshCw size={16} className={isFetching ? 'animate-spin' : ''} />
            Làm mới
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          {
            label: 'Tổng bản ghi',
            value: stats?.totalLogs ?? 0,
            icon: ScrollText,
            color: 'bg-primary/10 text-primary',
          },
          {
            label: 'Hôm nay',
            value: stats?.todayLogs ?? 0,
            icon: Clock3,
            color: 'bg-blue-50 text-blue-700',
          },
          {
            label: '7 ngày gần nhất',
            value: stats?.last7DaysLogs ?? 0,
            icon: Activity,
            color: 'bg-violet-50 text-violet-700',
          },
          {
            label: 'Quản trị viên hoạt động',
            value: stats?.uniqueAdminsCount ?? 0,
            icon: Users,
            color: 'bg-emerald-50 text-emerald-700',
          },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${color}`}>
              <Icon size={18} />
            </div>
            <p className="text-2xl font-bold text-text">{statsQuery.isLoading ? '…' : value}</p>
            <p className="mt-1 text-xs text-text-muted">{label}</p>
          </div>
        ))}
      </div>

      {/* Table card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
        {/* Filters */}
        <div className="grid gap-3 border-b border-border p-4 md:grid-cols-2 xl:grid-cols-6">
          <label className="relative xl:col-span-2">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Tìm tóm tắt, đối tượng, lý do, admin..."
              className="w-full rounded-xl border border-border bg-surface-2 py-2.5 pl-9 pr-3 text-sm text-text outline-none focus:border-primary"
            />
          </label>

          <select
            value={adminEmail}
            onChange={(e) => {
              setAdminEmail(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
          >
            <option value="">Tất cả quản trị viên</option>
            {(stats?.admins ?? []).map((a) => (
              <option key={a.email} value={a.email}>
                {a.name} ({a.email})
              </option>
            ))}
          </select>

          <select
            value={targetType}
            onChange={(e) => {
              setTargetType(e.target.value as AdminAuditTargetType | '');
              setPage(0);
            }}
            className="rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
          >
            <option value="">Tất cả đối tượng</option>
            {Object.entries(TARGET_META).map(([key, meta]) => (
              <option key={key} value={key}>
                {meta.label}
              </option>
            ))}
          </select>

          <select
            value={actionType}
            onChange={(e) => {
              setActionType(e.target.value);
              setPage(0);
            }}
            className="rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm text-text outline-none focus:border-primary"
          >
            <option value="">Tất cả hành động</option>
            {(stats?.actionTypes ?? []).map((act) => (
              <option key={act} value={act}>
                {actionLabel(act)}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={clearFilters}
              className="w-full rounded-xl border border-border px-3 py-2 text-sm font-medium text-text-muted transition hover:bg-surface-2 hover:text-text"
            >
              Xóa lọc
            </button>
          </div>

          <div className="flex items-center gap-2 md:col-span-2 xl:col-span-3">
            <span className="shrink-0 text-xs font-medium text-text-muted">Từ ngày:</span>
            <input
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(0);
              }}
              className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-primary"
            />
            <span className="shrink-0 text-xs font-medium text-text-muted">Đến ngày:</span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(0);
              }}
              className="w-full rounded-xl border border-border bg-surface-2 px-3 py-2 text-sm text-text outline-none focus:border-primary"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase tracking-wide text-text-muted">
              <tr>
                <th className="px-5 py-3">Thời gian</th>
                <th className="px-5 py-3">Quản trị viên</th>
                <th className="px-5 py-3">Hành động</th>
                <th className="px-5 py-3">Đối tượng</th>
                <th className="px-5 py-3">Tóm tắt</th>
                <th className="px-5 py-3 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logsQuery.isLoading && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-text-muted">
                    Đang tải nhật ký kiểm toán...
                  </td>
                </tr>
              )}
              {logsQuery.isError && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-danger">
                    Không thể tải dữ liệu nhật ký kiểm toán. Vui lòng thử lại.
                  </td>
                </tr>
              )}
              {!logsQuery.isLoading && !logsQuery.isError && items.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-text-muted">
                    <div className="flex flex-col items-center gap-2">
                      <ShieldCheck size={32} className="text-text-dim" />
                      <p>Chưa có bản ghi nhật ký phù hợp bộ lọc hiện tại.</p>
                    </div>
                  </td>
                </tr>
              )}
              {items.map((log) => {
                const targetMeta = TARGET_META[log.targetType] ?? TARGET_META.SYSTEM;
                return (
                  <tr key={log.id} className="transition-colors hover:bg-surface-hover">
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-text-muted">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-text">{log.adminName}</p>
                      <p className="text-xs text-text-muted">{log.adminEmail || '—'}</p>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${actionBadgeClass(log.actionType)}`}
                      >
                        {actionLabel(log.actionType)}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${targetMeta.className}`}
                      >
                        {targetMeta.label}
                      </span>
                      {log.targetLabel && (
                        <p className="mt-1 max-w-[200px] truncate text-xs text-text-muted" title={log.targetLabel}>
                          {log.targetLabel}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <p className="max-w-[300px] truncate font-medium text-text" title={log.summary}>
                        {log.summary}
                      </p>
                      {log.details && (
                        <p className="mt-0.5 max-w-[300px] truncate text-xs text-text-muted" title={log.details}>
                          {log.details}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelected(log)}
                        className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-primary transition hover:bg-primary/10"
                      >
                        <Eye size={14} /> Xem
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-5 py-3.5 text-xs text-text-muted sm:flex-row">
          <span>
            Tổng cộng <strong className="text-text">{logsQuery.data?.totalElements ?? 0}</strong> bản ghi
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-lg border border-border p-1.5 hover:bg-surface-2 disabled:opacity-40"
            >
              <ChevronLeft size={16} />
            </button>
            <span>
              Trang <strong className="text-text">{page + 1}</strong> /{' '}
              {Math.max(logsQuery.data?.totalPages ?? 1, 1)}
            </span>
            <button
              type="button"
              disabled={page + 1 >= (logsQuery.data?.totalPages ?? 1)}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-border p-1.5 hover:bg-surface-2 disabled:opacity-40"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>

      {/* Detail Modal */}
      {selected && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-text">Chi tiết nhật ký kiểm toán</h2>
                <p className="mt-0.5 text-xs text-text-muted">{formatDateTime(selected.createdAt)}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 text-text-muted hover:bg-surface-2 hover:text-text"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-4 p-6 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <DetailBox label="Quản trị viên" value={selected.adminName} sub={selected.adminEmail} />
                <DetailBox label="Hành động" value={actionLabel(selected.actionType)} sub={selected.actionType} />
                <DetailBox
                  label="Nhóm đối tượng"
                  value={TARGET_META[selected.targetType]?.label ?? selected.targetType}
                />
                <DetailBox label="Mã đối tượng" value={selected.targetId ?? '—'} mono />
              </div>
              <DetailBox label="Tên / mô tả đối tượng" value={selected.targetLabel ?? '—'} />
              <DetailBox label="Tóm tắt thao tác" value={selected.summary} />
              <DetailBox label="Chi tiết / Lý do" value={selected.details || 'Không có ghi chú thêm'} />
            </div>
            <div className="flex justify-end border-t border-border bg-surface-2 px-6 py-3.5 rounded-b-2xl">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailBox({
  label,
  value,
  sub,
  mono = false,
}: {
  label: string;
  value: string;
  sub?: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">{label}</p>
      <p className={`mt-1 break-words text-text ${mono ? 'font-mono text-xs' : 'font-medium'}`}>{value}</p>
      {sub && <p className="mt-0.5 break-all text-xs text-text-muted">{sub}</p>}
    </div>
  );
}
