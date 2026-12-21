import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  Megaphone,
  RefreshCw,
  Send,
  Smartphone,
  User,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  broadcastsApi,
  type BroadcastAudience,
} from '@/api/broadcasts';
import Modal from '@/components/ui/Modal';

const AUDIENCE_META: Record<
  BroadcastAudience,
  { label: string; desc: string; icon: typeof Users; badgeClass: string }
> = {
  ALL: {
    label: 'Tất cả người dùng',
    desc: 'Gửi tới toàn bộ tài khoản Cá nhân & Tổ chức đang hoạt động',
    icon: Users,
    badgeClass: 'bg-primary/10 text-primary border-primary/25',
  },
  INDIVIDUAL: {
    label: 'Cá nhân',
    desc: 'Chỉ gửi cho học viên và mentor cá nhân',
    icon: User,
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  ORGANIZATION: {
    label: 'Tổ chức / CLB',
    desc: 'Chỉ gửi cho tài khoản tổ chức, CLB, trường học',
    icon: Building2,
    badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
  },
};

const formatDateTime = (value: string) =>
  new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(value));

export default function BroadcastsPage() {
  const queryClient = useQueryClient();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<BroadcastAudience>('ALL');
  const [sendPush, setSendPush] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [filterAudience, setFilterAudience] = useState<BroadcastAudience | ''>('');
  const [page, setPage] = useState(0);
  const size = 8;

  const overviewQuery = useQuery({
    queryKey: ['admin-broadcasts-overview'],
    queryFn: broadcastsApi.getOverview,
  });

  const historyQuery = useQuery({
    queryKey: ['admin-broadcasts', page, filterAudience],
    queryFn: () => broadcastsApi.getHistory({ page, size, audience: filterAudience }),
  });

  const sendMutation = useMutation({
    mutationFn: broadcastsApi.sendBroadcast,
    onSuccess: (res) => {
      toast.success(
        `Đã gửi thông báo tới ${res.recipientCount} tài khoản (${res.pushQueuedCount} thiết bị Push).`,
      );
      setTitle('');
      setBody('');
      setConfirmOpen(false);
      setPage(0);
      queryClient.invalidateQueries({ queryKey: ['admin-broadcasts'] });
      queryClient.invalidateQueries({ queryKey: ['admin-broadcasts-overview'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-logs'] });
      queryClient.invalidateQueries({ queryKey: ['admin-audit-stats'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Không thể gửi thông báo toàn hệ thống';
      toast.error(msg);
      setConfirmOpen(false);
    },
  });

  const overview = overviewQuery.data;
  const audienceCountMap: Record<BroadcastAudience, number> = {
    ALL: overview?.allUsersCount ?? 0,
    INDIVIDUAL: overview?.individualCount ?? 0,
    ORGANIZATION: overview?.organizationCount ?? 0,
  };

  const selectedRecipientCount = audienceCountMap[audience];
  const historyItems = historyQuery.data?.content ?? [];
  const isFetching = overviewQuery.isFetching || historyQuery.isFetching;

  const refresh = async () => {
    const results = await Promise.all([overviewQuery.refetch(), historyQuery.refetch()]);
    if (results.some((r) => r.isError)) {
      toast.error('Không thể làm mới dữ liệu thông báo hệ thống');
      return;
    }
    toast.success('Đã cập nhật dữ liệu');
  };

  const handleRequestSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Vui lòng nhập tiêu đề thông báo');
      return;
    }
    if (!body.trim()) {
      toast.error('Vui lòng nhập nội dung thông báo');
      return;
    }
    setConfirmOpen(true);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text">Thông báo Toàn hệ thống</h1>
          <p className="mt-1 text-sm text-text-muted">
            Phát thông báo trong ứng dụng và thông báo đẩy (Expo Push) tới toàn bộ hoặc từng nhóm người dùng.
          </p>
        </div>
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

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          {
            label: 'Tổng đợt phát',
            value: overview?.totalBroadcasts ?? 0,
            icon: Megaphone,
            color: 'bg-primary/10 text-primary',
          },
          {
            label: 'Phát hôm nay',
            value: overview?.broadcastsToday ?? 0,
            icon: Bell,
            color: 'bg-blue-50 text-blue-700',
          },
          {
            label: 'Tổng lượt đã nhận',
            value: overview?.totalDelivered ?? 0,
            icon: Send,
            color: 'bg-emerald-50 text-emerald-700',
          },
          {
            label: 'Tài khoản hoạt động',
            value: overview?.allUsersCount ?? 0,
            sub: `${overview?.individualCount ?? 0} cá nhân · ${overview?.organizationCount ?? 0} tổ chức`,
            icon: Users,
            color: 'bg-violet-50 text-violet-700',
          },
        ].map(({ label, value, sub, icon: Icon, color }) => (
          <div key={label} className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl ${color}`}>
              <Icon size={18} />
            </div>
            <p className="text-2xl font-bold text-text">{overviewQuery.isLoading ? '…' : value}</p>
            <p className="mt-1 text-xs text-text-muted">{label}</p>
            {sub && <p className="mt-0.5 text-[11px] text-text-dim">{sub}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.05fr_1fr]">
        {/* Composer */}
        <section className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Megaphone size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-text">Soạn thông báo mới</h2>
              <p className="text-xs text-text-muted">Mỗi đợt phát sẽ tự động ghi vào Nhật ký kiểm toán.</p>
            </div>
          </div>

          <form onSubmit={handleRequestSend} className="space-y-5">
            {/* Audience selector */}
            <div>
              <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-text-muted">
                Đối tượng nhận
              </label>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {(['ALL', 'INDIVIDUAL', 'ORGANIZATION'] as BroadcastAudience[]).map((key) => {
                  const meta = AUDIENCE_META[key];
                  const Icon = meta.icon;
                  const active = audience === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setAudience(key)}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? 'border-primary bg-primary/[0.08] ring-1 ring-primary/30'
                          : 'border-border bg-surface-2 hover:border-primary/40'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <Icon size={16} className={active ? 'text-primary' : 'text-text-muted'} />
                        <span className={`text-sm font-bold ${active ? 'text-primary' : 'text-text'}`}>
                          {audienceCountMap[key]}
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-bold text-text">{meta.label}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-text-muted">{meta.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Title */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="broadcast-title" className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Tiêu đề
                </label>
                <span className="text-[11px] text-text-dim">{title.length}/200</span>
              </div>
              <input
                id="broadcast-title"
                value={title}
                maxLength={200}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Thông báo nâng cấp hệ thống HourLink"
                className="w-full rounded-xl border border-border bg-surface-2 px-3.5 py-2.5 text-sm text-text outline-none focus:border-primary"
              />
            </div>

            {/* Body */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="broadcast-body" className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Nội dung
                </label>
                <span className="text-[11px] text-text-dim">{body.length}/2000</span>
              </div>
              <textarea
                id="broadcast-body"
                value={body}
                maxLength={2000}
                rows={4}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Nhập nội dung thông báo gửi tới người dùng..."
                className="w-full resize-none rounded-xl border border-border bg-surface-2 px-3.5 py-2.5 text-sm text-text outline-none focus:border-primary"
              />
            </div>

            {/* Push toggle */}
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface-2 px-4 py-3">
              <div className="flex items-center gap-3">
                <Smartphone size={18} className="text-primary" />
                <div>
                  <p className="text-sm font-semibold text-text">Gửi kèm thông báo đẩy (Expo Push)</p>
                  <p className="text-xs text-text-muted">
                    Đẩy trực tiếp tới các thiết bị iOS/Android đã cấp quyền thông báo.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={sendPush}
                onChange={(e) => setSendPush(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
            </label>

            {/* Preview */}
            <div className="rounded-xl border border-dashed border-border bg-surface-2 p-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                Xem trước trên ứng dụng
              </p>
              <div className="flex items-start gap-3 rounded-xl border border-border bg-surface p-3.5 shadow-sm">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-700">
                  <Megaphone size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-text">
                    {title.trim() || 'Tiêu đề thông báo hệ thống'}
                  </p>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-text-muted">
                    {body.trim() || 'Nội dung thông báo sẽ hiển thị như thế này trong hộp thư của người dùng.'}
                  </p>
                  <p className="mt-1.5 text-[11px] text-text-dim">Vừa xong · HourLink Admin</p>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={sendMutation.isPending}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-primary-hover disabled:opacity-60"
            >
              <Send size={16} />
              {sendMutation.isPending
                ? 'Đang phát thông báo...'
                : `Gửi thông báo tới ${selectedRecipientCount} tài khoản`}
            </button>
          </form>
        </section>

        {/* History */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
          <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-text">Lịch sử đã phát</h2>
              <p className="text-xs text-text-muted">Các thông báo hệ thống mới nhất.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: '' as const, label: 'Tất cả' },
                { id: 'ALL' as const, label: 'Toàn hệ thống' },
                { id: 'INDIVIDUAL' as const, label: 'Cá nhân' },
                { id: 'ORGANIZATION' as const, label: 'Tổ chức' },
              ].map((tab) => (
                <button
                  key={tab.id || 'all'}
                  type="button"
                  onClick={() => {
                    setFilterAudience(tab.id);
                    setPage(0);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    filterAudience === tab.id
                      ? 'bg-primary text-white'
                      : 'bg-surface-2 text-text-muted hover:text-text'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 divide-y divide-border overflow-y-auto">
            {historyQuery.isLoading && (
              <div className="p-10 text-center text-sm text-text-muted">Đang tải lịch sử...</div>
            )}
            {historyQuery.isError && (
              <div className="p-10 text-center text-sm text-danger">Không thể tải lịch sử thông báo.</div>
            )}
            {!historyQuery.isLoading && !historyQuery.isError && historyItems.length === 0 && (
              <div className="flex flex-col items-center gap-2 p-12 text-center text-sm text-text-muted">
                <Megaphone size={32} className="text-text-dim" />
                <p>Chưa có đợt phát thông báo nào.</p>
              </div>
            )}
            {historyItems.map((item) => {
              const meta = AUDIENCE_META[item.audience] ?? AUDIENCE_META.ALL;
              return (
                <article key={item.id} className="p-5 transition-colors hover:bg-surface-hover">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <span className="text-xs text-text-dim">{formatDateTime(item.createdAt)}</span>
                  </div>
                  <h3 className="mt-2.5 text-sm font-bold text-text">{item.title}</h3>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-text-muted">
                    {item.body}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-text-muted">
                    <span>
                      Đã gửi: <strong className="text-text">{item.recipientCount}</strong> tài khoản
                    </span>
                    <span>
                      Push:{' '}
                      <strong className="text-text">
                        {item.sendPush ? `${item.pushQueuedCount} thiết bị` : 'Đã tắt'}
                      </strong>
                    </span>
                    <span>Bởi: {item.adminName}</span>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-text-muted">
            <span>
              Tổng <strong className="text-text">{historyQuery.data?.totalElements ?? 0}</strong> đợt phát
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="rounded-lg border border-border p-1 hover:bg-surface-2 disabled:opacity-40"
              >
                <ChevronLeft size={15} />
              </button>
              <span>
                {page + 1} / {Math.max(historyQuery.data?.totalPages ?? 1, 1)}
              </span>
              <button
                type="button"
                disabled={page + 1 >= (historyQuery.data?.totalPages ?? 1)}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-border p-1 hover:bg-surface-2 disabled:opacity-40"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </section>
      </div>

      <Modal
        isOpen={confirmOpen}
        title="Xác nhận phát thông báo toàn hệ thống"
        message={`Bạn sắp gửi thông báo "${title.trim()}" tới ${selectedRecipientCount} tài khoản thuộc nhóm "${AUDIENCE_META[audience].label}"${sendPush ? ' (kèm thông báo đẩy Expo Push)' : ''}. Tiếp tục?`}
        confirmText="Gửi ngay"
        cancelText="Xem lại"
        type="primary"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          sendMutation.mutate({
            title: title.trim(),
            body: body.trim(),
            audience,
            sendPush,
          });
        }}
      />
    </div>
  );
}
