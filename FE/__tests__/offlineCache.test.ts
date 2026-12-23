/// <reference types="jest" />
import type {
  AssignmentDetailEntity,
  AssignmentEntity,
} from '../src/domain/entities/Assignment';
import type { Wallet, WalletTransaction } from '../src/types';
import {
  MAX_CACHED_WALLET_TRANSACTIONS,
  deriveOfflineDashboardSummary,
  filterActiveHelpRequestsForHome,
  formatCacheUpdatedAtVi,
  makeAssignmentCacheKey,
  mergeWalletTransactionsForCache,
  parseTimestampMs,
  selectUpcomingAppointmentsForHome,
  shouldFallbackToOfflineCache,
} from '../src/utils/offlineCache';
import {
  clearAllLocalCache,
  getLocalAssignmentDetail,
  getLocalAssignments,
  getLocalAssignmentsByAppointment,
  getLocalWalletSummary,
  getLocalWalletTransactions,
  removeLocalAssignmentDetail,
  saveAssignmentDetailToLocal,
  saveAssignmentsToLocal,
  saveWalletSummaryToLocal,
  saveWalletTransactionsToLocal,
} from '../src/offline/database.web';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeAssignment(overrides: Partial<AssignmentEntity> = {}): AssignmentEntity {
  return {
    id: overrides.id ?? 'asg-1',
    appointmentId: overrides.appointmentId ?? 'apt-1',
    appointmentTitle: overrides.appointmentTitle ?? 'Buổi học tiếng Nhật N3',
    mentorId: 'm-1',
    mentorName: 'Mentor A',
    learnerId: 'l-1',
    learnerName: 'Học viên B',
    orderIndex: overrides.orderIndex ?? 1,
    title: overrides.title ?? 'Bài tập từ vựng N3',
    description: overrides.description ?? 'Học 20 từ vựng và đặt câu.',
    assignmentType: overrides.assignmentType ?? 'PRACTICE',
    required: overrides.required ?? true,
    gradingMode: overrides.gradingMode ?? 'TOTAL_SCORE',
    maxScore: overrides.maxScore ?? 10,
    passingScore: overrides.passingScore ?? 5,
    attemptCount: overrides.attemptCount ?? 0,
    allowLateSubmission: true,
    overdue: false,
    promptAttachments: [],
    status: overrides.status ?? 'ASSIGNED',
    ...overrides,
  };
}

function makeAssignmentDetail(id: string, appointmentId = 'apt-1'): AssignmentDetailEntity {
  return {
    assignment: makeAssignment({ id, appointmentId, title: `Chi tiết ${id}` }),
    criteria: [],
    submissions: [],
    viewerIsMentor: false,
    canEdit: false,
    canDelete: false,
    canSubmit: true,
    canGrade: false,
    canRegrade: false,
    canExtendDeadline: false,
    canGrantAttempt: false,
  };
}

function makeTx(
  id: string,
  createdAt: string,
  overrides: Partial<WalletTransaction> = {}
): WalletTransaction {
  return {
    id,
    type: overrides.type ?? 'EARN',
    amount: overrides.amount ?? 1,
    balanceAfter: overrides.balanceAfter ?? 5,
    description: overrides.description ?? `Giao dịch ${id}`,
    createdAt,
    ...overrides,
  };
}

const sampleWallet: Wallet = {
  id: 'w-1',
  userId: 'u-1',
  userFullName: 'Nguyễn Hữu Việt',
  balance: 12.5,
  heldAmount: 1,
  totalEarned: 20,
  totalUsed: 6.5,
  updatedAt: '2026-12-20T14:00:00.000Z',
};

describe('offlineCache helpers', () => {
  it('makeAssignmentCacheKey tách biệt theo vai trò', () => {
    expect(makeAssignmentCacheKey('LEARNER', 'abc')).toBe('LEARNER:abc');
    expect(makeAssignmentCacheKey('MENTOR', 'abc')).toBe('MENTOR:abc');
  });

  it('parseTimestampMs xử lý số, chuỗi ISO và giá trị lỗi', () => {
    expect(parseTimestampMs(1700000000000)).toBe(1700000000000);
    expect(parseTimestampMs(Number.NaN)).toBe(0);
    expect(parseTimestampMs('2026-12-20T10:00:00.000Z')).toBe(
      Date.parse('2026-12-20T10:00:00.000Z')
    );
    expect(parseTimestampMs('khong-hop-le')).toBe(0);
    expect(parseTimestampMs(null)).toBe(0);
  });

  it('formatCacheUpdatedAtVi hiển thị đúng giờ địa phương', () => {
    const now = new Date(2026, 11, 20, 22, 30, 0); // 20/12/2026 22:30 local
    expect(formatCacheUpdatedAtVi(null, now)).toBe('Đã lưu trên thiết bị');
    expect(formatCacheUpdatedAtVi(0, now)).toBe('Đã lưu trên thiết bị');

    const sameDay = new Date(2026, 11, 20, 9, 5, 0).getTime();
    expect(formatCacheUpdatedAtVi(sameDay, now)).toBe('Cập nhật lúc 09:05');

    const earlierSameYear = new Date(2026, 10, 8, 14, 15, 0).getTime();
    expect(formatCacheUpdatedAtVi(earlierSameYear, now)).toBe('Cập nhật 08/11 · 14:15');

    const prevYear = new Date(2025, 0, 2, 7, 3, 0).getTime();
    expect(formatCacheUpdatedAtVi(prevYear, now)).toBe('Cập nhật 02/01/2025 · 07:03');
  });

  it('mergeWalletTransactionsForCache khử trùng, sắp xếp mới nhất trước và giới hạn 50', () => {
    const existing = [
      makeTx('tx-1', '2026-12-01T10:00:00.000Z', { description: 'cũ' }),
      makeTx('tx-2', '2026-12-02T10:00:00.000Z'),
    ];
    const incoming = [
      makeTx('tx-1', '2026-12-01T10:00:00.000Z', { description: 'mới cập nhật' }),
      makeTx('tx-3', '2026-12-05T10:00:00.000Z'),
    ];

    const merged = mergeWalletTransactionsForCache(existing, incoming);
    expect(merged.map((t) => t.id)).toEqual(['tx-3', 'tx-2', 'tx-1']);
    expect(merged[2].description).toBe('mới cập nhật');

    const many = Array.from({ length: 75 }, (_, i) => {
      const day = String(Math.floor(i / 24) + 1).padStart(2, '0');
      const hour = String(i % 24).padStart(2, '0');
      return makeTx(`bulk-${i}`, `2026-12-${day}T${hour}:00:00.000Z`);
    });
    const capped = mergeWalletTransactionsForCache([], many);
    expect(capped).toHaveLength(MAX_CACHED_WALLET_TRANSACTIONS);
    expect(capped[0].id).toBe('bulk-74');
  });

  it('deriveOfflineDashboardSummary tính đúng số đếm từng vai trò', () => {
    const summary = deriveOfflineDashboardSummary(
      [
        { status: 'ASSIGNED' },
        { status: 'NEEDS_REVISION' },
        { status: 'SUBMITTED' },
        { status: 'PASSED' },
      ],
      [
        { status: 'SUBMITTED' },
        { status: 'SUBMITTED' },
        { status: 'ASSIGNED' },
        { status: 'FAILED' },
      ]
    );
    expect(summary).toEqual({
      learnerTodoCount: 2,
      learnerWaitingCount: 1,
      mentorToGradeCount: 2,
      mentorActiveCount: 1,
      totalActionNeeded: 4,
    });
  });

  it('shouldFallbackToOfflineCache phân biệt lỗi mạng với lỗi HTTP 4xx/5xx', () => {
    expect(shouldFallbackToOfflineCache({ response: { status: 403 } }, true)).toBe(true);
    expect(shouldFallbackToOfflineCache({ code: 'ERR_NETWORK', request: {} }, false)).toBe(true);
    expect(shouldFallbackToOfflineCache({ response: { status: 403 } }, false)).toBe(false);
    expect(shouldFallbackToOfflineCache({ response: { status: 500 } }, false)).toBe(false);
  });

  it('selectUpcomingAppointmentsForHome lọc bỏ lịch sử Dạy N3 cũ, khử trùng lặp và chỉ lấy lịch sớm nhất', () => {
    const items = [
      { id: 'old-1', title: 'Hỗ trợ: Dạy N3', status: 'COMPLETED', appointmentDate: '2026-12-20', startTime: '20:00:00' },
      { id: 'old-2', title: 'Hỗ trợ: Dạy N3', status: 'CANCELLED', appointmentDate: '2026-12-20', startTime: '14:00:00' },
      { id: 'old-3', title: 'Hỗ trợ: Dạy N3', status: 'DISPUTED', appointmentDate: '2026-12-20', startTime: '00:00:00' },
      { id: 'up-2', title: 'Học sau', status: 'CONFIRMED', appointmentDate: '2026-12-28', startTime: '19:00:00' },
      { id: 'up-1', title: 'Spring Boot + Docker', status: 'CONFIRMED', appointmentDate: '2026-12-24', startTime: '19:00:00' },
      { id: 'up-1', title: 'Spring Boot + Docker', status: 'CONFIRMED', appointmentDate: '2026-12-24', startTime: '19:00:00' },
    ];
    const selected = selectUpcomingAppointmentsForHome(items, 1);
    expect(selected.map((x) => x.id)).toEqual(['up-1']);
    expect(selectUpcomingAppointmentsForHome(items, 3).map((x) => x.id)).toEqual(['up-1', 'up-2']);
  });

  it('filterActiveHelpRequestsForHome loại bỏ DELETED và khử trùng lặp', () => {
    const res = filterActiveHelpRequestsForHome([
      { id: 'r1', status: 'SEARCHING' },
      { id: 'r2', status: 'DELETED' },
      { id: 'r1', status: 'ASSIGNED' },
    ]);
    expect(res).toEqual([{ id: 'r1', status: 'ASSIGNED' }]);
  });
});

describe('database.web.ts offline persistence', () => {
  const originalWindow = (globalThis as any).window;
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: memoryStorage },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as any).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it('lưu & tách riêng bài tập LEARNER / MENTOR, thay thế khi xóa trên server', async () => {
    await saveAssignmentsToLocal('LEARNER', [
      makeAssignment({ id: 'l-1', orderIndex: 2, appointmentId: 'apt-1' }),
      makeAssignment({ id: 'l-2', orderIndex: 1, appointmentId: 'apt-1' }),
    ]);
    await saveAssignmentsToLocal('MENTOR', [
      makeAssignment({ id: 'm-1', orderIndex: 1, appointmentId: 'apt-2', status: 'SUBMITTED' }),
    ]);

    const learnerRes = await getLocalAssignments('LEARNER');
    const mentorRes = await getLocalAssignments('MENTOR');
    expect(learnerRes.items.map((x) => x.id)).toEqual(['l-1', 'l-2']);
    expect(learnerRes.updatedAt).not.toBeNull();
    expect(mentorRes.items.map((x) => x.id)).toEqual(['m-1']);

    const byApt = await getLocalAssignmentsByAppointment('apt-1');
    expect(byApt.items.map((x) => x.id)).toEqual(['l-2', 'l-1']);

    // Ghi đè danh sách LEARNER chỉ còn 1 bài -> bài cũ biến mất
    await saveAssignmentsToLocal('LEARNER', [
      makeAssignment({ id: 'l-2', orderIndex: 1, appointmentId: 'apt-1' }),
    ]);
    const refreshed = await getLocalAssignments('LEARNER');
    expect(refreshed.items.map((x) => x.id)).toEqual(['l-2']);
  });

  it('lưu, đọc và xóa chi tiết bài tập đồng bộ cả danh sách', async () => {
    await saveAssignmentsToLocal('LEARNER', [makeAssignment({ id: 'd-1' })]);
    await saveAssignmentDetailToLocal(makeAssignmentDetail('d-1'));

    const cached = await getLocalAssignmentDetail('d-1');
    expect(cached.data?.assignment.title).toBe('Chi tiết d-1');
    expect(cached.updatedAt).not.toBeNull();

    await removeLocalAssignmentDetail('d-1');
    expect((await getLocalAssignmentDetail('d-1')).data).toBeNull();
    expect((await getLocalAssignments('LEARNER')).items).toEqual([]);
  });

  it('lưu tổng quan ví và giới hạn 50 giao dịch gần nhất', async () => {
    await saveWalletSummaryToLocal(sampleWallet);
    const walletRes = await getLocalWalletSummary();
    expect(walletRes.data?.balance).toBe(12.5);
    expect(walletRes.updatedAt).not.toBeNull();

    const firstBatch = [makeTx('tx-old', '2026-12-01T08:00:00.000Z')];
    await saveWalletTransactionsToLocal(firstBatch, true);

    const extraBatch = Array.from({ length: 60 }, (_, i) => {
      const day = String(Math.floor(i / 24) + 2).padStart(2, '0');
      const hour = String(i % 24).padStart(2, '0');
      return makeTx(`tx-n-${i}`, `2026-12-${day}T${hour}:00:00.000Z`);
    });
    await saveWalletTransactionsToLocal(extraBatch, false);

    const txRes = await getLocalWalletTransactions();
    expect(txRes.items).toHaveLength(50);
    expect(txRes.items[0].id).toBe('tx-n-59');

    // replace=true thay thế hoàn toàn bộ nhớ cũ
    await saveWalletTransactionsToLocal([makeTx('tx-only', '2026-12-20T12:00:00.000Z')], true);
    const replaced = await getLocalWalletTransactions();
    expect(replaced.items.map((x) => x.id)).toEqual(['tx-only']);
  });

  it('clearAllLocalCache xóa sạch toàn bộ dữ liệu bài tập & ví', async () => {
    await saveAssignmentsToLocal('LEARNER', [makeAssignment({ id: 'x-1' })]);
    await saveAssignmentDetailToLocal(makeAssignmentDetail('x-1'));
    await saveWalletSummaryToLocal(sampleWallet);
    await saveWalletTransactionsToLocal([makeTx('tx-1', '2026-12-20T12:00:00.000Z')], true);

    await clearAllLocalCache();

    expect((await getLocalAssignments('LEARNER')).items).toEqual([]);
    expect((await getLocalAssignmentDetail('x-1')).data).toBeNull();
    expect((await getLocalWalletSummary()).data).toBeNull();
    expect((await getLocalWalletTransactions()).items).toEqual([]);
  });
});
