import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Scale, X } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  appointmentsApi,
  type AdminAppointmentDetail,
  type DisputeResolutionType,
} from '@/api/appointments';

interface ResolveDisputeModalProps {
  detail: AdminAppointmentDetail;
  onClose: () => void;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

const RESOLUTION_OPTIONS: Array<{
  value: DisputeResolutionType;
  title: string;
  description: string;
}> = [
  {
    value: 'REFUND_RECEIVER',
    title: 'Hoàn 100% cho Học viên',
    description: 'Hoàn toàn bộ Time Credit tạm giữ về ví người nhận và chuyển lịch hẹn sang Đã hủy.',
  },
  {
    value: 'PAY_PROVIDER',
    title: 'Trả 100% cho Mentor',
    description: 'Giải phóng toàn bộ Time Credit cho người hỗ trợ và chuyển lịch hẹn sang Hoàn thành.',
  },
  {
    value: 'SPLIT_ESCROW',
    title: 'Chia Time Credit Escrow',
    description: 'Tự chia tỷ lệ hoàn trả và chi trả giữa hai bên (tổng phải bằng đúng số TC tạm giữ).',
  },
];

export default function ResolveDisputeModal({ detail, onClose }: ResolveDisputeModalProps) {
  const queryClient = useQueryClient();
  const totalTc = round2(detail.timeCreditAmount || 0);
  const initialHalf = round2(totalTc / 2);

  const [resolutionType, setResolutionType] = useState<DisputeResolutionType>('REFUND_RECEIVER');
  const [refundInput, setRefundInput] = useState<string>(String(initialHalf));
  const [payoutInput, setPayoutInput] = useState<string>(String(round2(totalTc - initialHalf)));
  const [note, setNote] = useState('');

  const splitValues = useMemo(() => {
    const refund = Number(refundInput);
    const payout = Number(payoutInput);
    const validNumbers = Number.isFinite(refund) && Number.isFinite(payout) && refund >= 0 && payout >= 0;
    const sum = validNumbers ? round2(refund + payout) : NaN;
    const balanced = validNumbers && Math.abs(sum - totalTc) <= 0.009;
    return { refund, payout, sum, balanced };
  }, [refundInput, payoutInput, totalTc]);

  const handleRefundChange = (raw: string) => {
    setRefundInput(raw);
    const parsed = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= totalTc) {
      setPayoutInput(String(round2(totalTc - parsed)));
    }
  };

  const handlePayoutChange = (raw: string) => {
    setPayoutInput(raw);
    const parsed = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= totalTc) {
      setRefundInput(String(round2(totalTc - parsed)));
    }
  };

  const resolveMutation = useMutation({
    mutationFn: () => {
      const trimmedNote = note.trim();
      return appointmentsApi.resolveDispute(detail.id, {
        resolutionType,
        refundAmount: resolutionType === 'SPLIT_ESCROW' ? round2(splitValues.refund) : undefined,
        providerPayoutAmount: resolutionType === 'SPLIT_ESCROW' ? round2(splitValues.payout) : undefined,
        resolutionNote: trimmedNote,
      });
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-appointments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-appointment-stats'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-appointment', detail.id] }),
        queryClient.invalidateQueries({ queryKey: ['admin-wallets'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-wallet-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-wallet-transactions'] }),
      ]);
      toast.success('Đã phân xử tranh chấp và giải phóng Time Credit');
      onClose();
    },
    onError: (err: unknown) => {
      const message =
        typeof err === 'object' && err !== null && 'response' in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined;
      toast.error(message || 'Không thể phân xử tranh chấp. Vui lòng kiểm tra lại dữ liệu.');
    },
  });

  const noteLength = note.trim().length;
  const canSubmit =
    noteLength >= 5 &&
    noteLength <= 1000 &&
    (resolutionType !== 'SPLIT_ESCROW' || splitValues.balanced) &&
    !resolveMutation.isPending;

  const previewRefund =
    resolutionType === 'REFUND_RECEIVER'
      ? totalTc
      : resolutionType === 'PAY_PROVIDER'
        ? 0
        : Number.isFinite(splitValues.refund)
          ? round2(splitValues.refund)
          : 0;
  const previewPayout =
    resolutionType === 'PAY_PROVIDER'
      ? totalTc
      : resolutionType === 'REFUND_RECEIVER'
        ? 0
        : Number.isFinite(splitValues.payout)
          ? round2(splitValues.payout)
          : 0;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
      onMouseDown={() => {
        if (!resolveMutation.isPending) onClose();
      }}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-border bg-white shadow-2xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
              <Scale size={20} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-text">Phân xử tranh chấp</h3>
              <p className="text-xs text-text-muted">
                Escrow đang tạm giữ: <span className="font-semibold text-text">{totalTc} TC</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={resolveMutation.isPending}
            className="rounded-lg p-2 hover:bg-surface-2 disabled:opacity-50"
            aria-label="Đóng hộp thoại phân xử"
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5">
          <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
            <p className="font-semibold">{detail.title}</p>
            <p className="mt-1 text-xs text-orange-800">
              Mentor: <span className="font-medium">{detail.providerName}</span> · Học viên:{' '}
              <span className="font-medium">{detail.receiverName}</span>
            </p>
          </div>

          <fieldset className="space-y-2.5">
            <legend className="mb-2 text-sm font-semibold text-text">Chọn phương án giải phóng Escrow</legend>
            {RESOLUTION_OPTIONS.map((option) => {
              const selected = resolutionType === option.value;
              return (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition ${
                    selected
                      ? 'border-primary bg-primary/5 ring-1 ring-primary'
                      : 'border-border bg-white hover:bg-surface-hover'
                  }`}
                >
                  <input
                    type="radio"
                    name="dispute-resolution-type"
                    checked={selected}
                    onChange={() => setResolutionType(option.value)}
                    className="mt-1 accent-primary"
                  />
                  <div>
                    <p className="text-sm font-semibold text-text">{option.title}</p>
                    <p className="mt-0.5 text-xs text-text-muted">{option.description}</p>
                  </div>
                </label>
              );
            })}
          </fieldset>

          {resolutionType === 'SPLIT_ESCROW' && (
            <div className="space-y-3 rounded-xl border border-border bg-surface-2 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    Hoàn cho Học viên (TC)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={totalTc}
                    step="0.01"
                    value={refundInput}
                    onChange={(event) => handleRefundChange(event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm font-semibold text-text outline-none focus:border-primary"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                    Trả cho Mentor (TC)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={totalTc}
                    step="0.01"
                    value={payoutInput}
                    onChange={(event) => handlePayoutChange(event.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm font-semibold text-text outline-none focus:border-primary"
                  />
                </label>
              </div>
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                  splitValues.balanced
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {splitValues.balanced ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                <span>
                  Tổng phân bổ: {Number.isFinite(splitValues.sum) ? splitValues.sum : '—'} / {totalTc} TC
                  {splitValues.balanced ? ' (Khớp Escrow)' : ' (Chưa khớp số TC tạm giữ)'}
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-white p-3 text-center">
            <div>
              <p className="text-xs text-text-muted">Hoàn Học viên</p>
              <p className="mt-1 text-base font-bold text-cyan-700">+{previewRefund} TC</p>
            </div>
            <div className="border-l border-border">
              <p className="text-xs text-text-muted">Trả Mentor</p>
              <p className="mt-1 text-base font-bold text-emerald-700">+{previewPayout} TC</p>
            </div>
          </div>

          <label className="block">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-text">Ghi chú phân xử (bắt buộc) *</span>
              <span className={`text-xs ${noteLength > 1000 ? 'text-danger' : 'text-text-muted'}`}>
                {noteLength}/1000
              </span>
            </div>
            <textarea
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="Ghi rõ căn cứ và kết luận để hai bên đều nhận được thông báo minh bạch..."
              className="mt-1.5 w-full rounded-xl border border-border bg-surface-2 px-3 py-2.5 text-sm outline-none focus:border-primary"
            />
            {noteLength > 0 && noteLength < 5 && (
              <p className="mt-1 text-xs text-danger">Ghi chú phân xử cần tối thiểu 5 ký tự.</p>
            )}
          </label>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-border bg-surface-2 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={resolveMutation.isPending}
            className="rounded-xl border border-border bg-white px-4 py-2 text-sm font-semibold text-text hover:bg-surface-hover disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => resolveMutation.mutate()}
            disabled={!canSubmit}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Scale size={16} />
            {resolveMutation.isPending ? 'Đang xử lý...' : 'Xác nhận phân xử'}
          </button>
        </div>
      </div>
    </div>
  );
}
