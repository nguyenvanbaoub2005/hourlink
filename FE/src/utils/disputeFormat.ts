import type { AppointmentDispute, DisputeResolutionType } from '../types/appointment';

export function formatDisputeTc(amount?: number | null): string {
  const numeric = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  const rounded = Math.round(numeric * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toString()} TC`;
}

export function getDisputeResolutionLabel(type?: DisputeResolutionType | null): string {
  switch (type) {
    case 'REFUND_RECEIVER':
      return 'Hoàn 100% cho học viên';
    case 'PAY_PROVIDER':
      return 'Trả 100% cho mentor';
    case 'SPLIT_ESCROW':
      return 'Chia Time Credit Escrow';
    default:
      return 'Đã phân xử';
  }
}

export function getDisputeOutcomeSummary(
  dispute: AppointmentDispute,
  isProvider: boolean,
): string {
  const refund = formatDisputeTc(dispute.refundAmount);
  const payout = formatDisputeTc(dispute.providerPayoutAmount);

  if (dispute.resolutionType === 'REFUND_RECEIVER') {
    return isProvider
      ? `Quản trị viên đã hoàn toàn bộ ${refund} về ví học viên (bạn nhận 0 TC).`
      : `Quản trị viên đã hoàn lại ${refund} vào ví khả dụng của bạn.`;
  }
  if (dispute.resolutionType === 'PAY_PROVIDER') {
    return isProvider
      ? `Quản trị viên đã giải phóng ${payout} vào ví khả dụng của bạn.`
      : `Quản trị viên đã chi trả ${payout} cho mentor (bạn nhận hoàn 0 TC).`;
  }
  return isProvider
    ? `Escrow được chia theo quyết định: bạn nhận ${payout}, học viên được hoàn ${refund}.`
    : `Escrow được chia theo quyết định: bạn được hoàn ${refund}, mentor nhận ${payout}.`;
}
