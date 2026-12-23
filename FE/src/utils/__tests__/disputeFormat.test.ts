import {
  formatDisputeTc,
  getDisputeOutcomeSummary,
  getDisputeResolutionLabel,
} from '../disputeFormat';
import { notificationTarget } from '../notificationNav';
import type { AppointmentDispute } from '../../types/appointment';

describe('disputeFormat helpers', () => {
  test('formatDisputeTc formats integer, fractional, and empty values', () => {
    expect(formatDisputeTc(2)).toBe('2 TC');
    expect(formatDisputeTc(0.75)).toBe('0.75 TC');
    expect(formatDisputeTc(1.5)).toBe('1.5 TC');
    expect(formatDisputeTc(null)).toBe('0 TC');
    expect(formatDisputeTc(undefined)).toBe('0 TC');
  });

  test('getDisputeResolutionLabel returns Vietnamese labels for all modes', () => {
    expect(getDisputeResolutionLabel('REFUND_RECEIVER')).toBe('Hoàn 100% cho học viên');
    expect(getDisputeResolutionLabel('PAY_PROVIDER')).toBe('Trả 100% cho mentor');
    expect(getDisputeResolutionLabel('SPLIT_ESCROW')).toBe('Chia Time Credit Escrow');
    expect(getDisputeResolutionLabel(null)).toBe('Đã phân xử');
  });

  test('getDisputeOutcomeSummary describes outcomes for mentor and receiver', () => {
    const base: AppointmentDispute = {
      id: 'd1',
      status: 'RESOLVED',
      reason: 'Mất kết nối',
      resolutionType: 'REFUND_RECEIVER',
      refundAmount: 2,
      providerPayoutAmount: 0,
    };

    expect(getDisputeOutcomeSummary(base, false)).toContain('hoàn lại 2 TC');
    expect(getDisputeOutcomeSummary(base, true)).toContain('nhận 0 TC');

    const payout: AppointmentDispute = {
      ...base,
      resolutionType: 'PAY_PROVIDER',
      refundAmount: 0,
      providerPayoutAmount: 2,
    };
    expect(getDisputeOutcomeSummary(payout, true)).toContain('giải phóng 2 TC');
    expect(getDisputeOutcomeSummary(payout, false)).toContain('hoàn 0 TC');

    const split: AppointmentDispute = {
      ...base,
      resolutionType: 'SPLIT_ESCROW',
      refundAmount: 0.75,
      providerPayoutAmount: 1.25,
    };
    expect(getDisputeOutcomeSummary(split, true)).toContain('bạn nhận 1.25 TC');
    expect(getDisputeOutcomeSummary(split, false)).toContain('bạn được hoàn 0.75 TC');
  });

  test('notificationTarget routes dispute notifications to appointment detail', () => {
    expect(notificationTarget({ type: 'APPOINTMENT_DISPUTED', referenceId: 'apt-123' })).toEqual({
      pathname: '/appointment/[id]',
      params: { id: 'apt-123' },
    });
    expect(
      notificationTarget({ type: 'APPOINTMENT_DISPUTE_RESOLVED', referenceId: 'apt-456' }),
    ).toEqual({
      pathname: '/appointment/[id]',
      params: { id: 'apt-456' },
    });
  });
});
