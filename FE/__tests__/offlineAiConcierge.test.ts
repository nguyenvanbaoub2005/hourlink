/// <reference types="jest" />

jest.mock('../src/offline', () => ({
  getLocalWalletSummary: jest.fn(),
  getLocalWalletTransactions: jest.fn(),
  getLocalAppointments: jest.fn(),
  getLocalAssignments: jest.fn(),
  getLocalHelpRequests: jest.fn(),
  getLocalSkills: jest.fn(),
}));

import * as offlineDb from '../src/offline';
import {
  generateOfflineAiReply,
  streamOfflineAiReply,
  type OfflineAiContext,
} from '../src/ai/offlineAiConcierge';

const mockOfflineDb = offlineDb as unknown as {
  getLocalWalletSummary: jest.Mock;
  getLocalWalletTransactions: jest.Mock;
  getLocalAppointments: jest.Mock;
  getLocalAssignments: jest.Mock;
  getLocalHelpRequests: jest.Mock;
  getLocalSkills: jest.Mock;
};

function createSampleContext(overrides: Partial<OfflineAiContext> = {}): OfflineAiContext {
  return {
    userName: 'Trần Gia Bảo',
    userId: 'me-1',
    wallet: {
      id: 'w-1',
      userId: 'me-1',
      userFullName: 'Trần Gia Bảo',
      balance: 4.5,
      heldAmount: 1.0,
      totalEarned: 6.0,
      totalUsed: 3.5,
      updatedAt: new Date().toISOString(),
    },
    walletUpdatedAt: Date.now() - 60_000,
    transactions: [
      {
        id: 'tx-1',
        amount: 1.0,
        type: 'EARN',
        description: 'Hoàn thành buổi hướng dẫn React',
        createdAt: new Date().toISOString(),
      } as any,
    ],
    appointments: [
      {
        id: 'appt-1',
        title: 'Học Spring Boot Security',
        appointmentDate: '2026-12-25',
        startTime: '19:00:00',
        status: 'CONFIRMED',
      },
    ],
    learnerAssignments: [
      {
        id: 'asg-1',
        title: 'Bài tập Exception Handler',
        status: 'ASSIGNED',
        dueAt: '2026-12-26T23:59:00Z',
      } as any,
    ],
    mentorAssignments: [
      {
        id: 'asg-2',
        title: 'Chấm bài UI Figma',
        status: 'SUBMITTED',
      } as any,
    ],
    helpRequests: [
      {
        id: 'req-1',
        title: 'Cần mentor React Native',
        description: 'Học navigation và SQLite offline',
        categoryName: 'Lập trình',
        format: 'ONLINE',
        desiredTime: 'Tối thứ 2, thứ 6',
        status: 'SEARCHING',
      },
    ],
    skills: [
      {
        id: 'sk-1',
        name: 'Lập trình React Native',
        description: 'Expo, SQLite offline, REST API',
        categoryName: 'Lập trình',
        format: 'ONLINE',
        userId: 'mentor-1',
        userFullName: 'Nguyễn Minh Quân',
        userReputationScore: 4.9,
        availableDays: [1, 5],
      },
      {
        id: 'sk-2',
        name: 'IELTS Speaking 7.5',
        categoryName: 'Ngôn ngữ',
        format: 'ONLINE',
        userId: 'mentor-2',
        userFullName: 'Trần Thảo Vy',
        userReputationScore: 4.7,
        availableDays: [6, 7],
      },
    ],
    ...overrides,
  };
}

describe('Offline Context-Aware AI Concierge', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('trả lời đúng số dư ví, Escrow và giao dịch gần nhất kèm action card WALLET', () => {
    const reply = generateOfflineAiReply('Số dư Time Credit hiện tại của tôi là bao nhiêu?', createSampleContext());
    expect(reply.content).toContain('4.5 TC');
    expect(reply.content).toContain('1.0 TC');
    expect(reply.content).toContain('Hoàn thành buổi hướng dẫn React');
    expect(reply.actions[0]?.type).toBe('WALLET');
    expect(reply.actions[0]?.route).toBe('/profile/wallet');
  });

  it('tóm tắt lịch hẹn sắp tới và bài tập cần làm / cần chấm', () => {
    const reply = generateOfflineAiReply('Tuần này tôi có lịch hẹn và bài tập nào sắp đến hạn?', createSampleContext());
    expect(reply.content).toContain('Học Spring Boot Security');
    expect(reply.content).toContain('Bài tập Exception Handler');
    expect(reply.content).toContain('Chấm bài UI Figma');
    expect(reply.actions.map((a) => a.type)).toEqual(['APPOINTMENT', 'ASSIGNMENT']);
  });

  it('gợi ý Top mentor cục bộ cho cả câu hỏi cụ thể và câu hỏi chung theo yêu cầu đang mở', () => {
    const specific = generateOfflineAiReply('Gợi ý mentor dạy IELTS Speaking', createSampleContext());
    expect(specific.content).toContain('Trần Thảo Vy');
    expect(specific.actions.some((a) => a.type === 'EXPLORE')).toBe(true);

    const generic = generateOfflineAiReply('Gợi ý mentor phù hợp', createSampleContext());
    expect(generic.content).toContain('Nguyễn Minh Quân');
    expect(generic.actions.some((a) => a.type === 'MENTOR' && a.route === '/profile/ai-suggest')).toBe(true);
  });

  it('trả lời FAQ HourLink về Escrow và QR/OTP', () => {
    const escrowReply = generateOfflineAiReply('Escrow là gì?', createSampleContext());
    expect(escrowReply.content).toContain('tạm giữ (Escrow)');

    const qrReply = generateOfflineAiReply('QR OTP hoạt động sao?', createSampleContext());
    expect(qrReply.content).toContain('QR/OTP');
  });

  it('xử lý êm khi cache trống hoàn toàn (không NaN/undefined)', () => {
    const emptyCtx = createSampleContext({
      wallet: null,
      transactions: [],
      appointments: [],
      learnerAssignments: [],
      mentorAssignments: [],
      helpRequests: [],
      skills: [],
    });
    const walletReply = generateOfflineAiReply('Ví tôi còn bao nhiêu', emptyCtx);
    expect(walletReply.content).not.toContain('NaN');
    expect(walletReply.content).not.toContain('undefined');
    expect(walletReply.content).toContain('chưa thấy dữ liệu');

    const mentorReply = generateOfflineAiReply('Gợi ý mentor', emptyCtx);
    expect(mentorReply.content).toContain('Khám phá');
  });

  it('câu hỏi kiến thức ngoài phạm vi offline giải thích rõ và đính kèm action cards', () => {
    const reply = generateOfflineAiReply('Giải thích định lý bất toàn Gödel', createSampleContext());
    expect(reply.content).toContain('AI cục bộ (Offline)');
    expect(reply.actions.length).toBeGreaterThanOrEqual(2);
  });

  it('streamOfflineAiReply phát từng đoạn token, gửi actions và hỗ trợ hủy qua AbortSignal', async () => {
    mockOfflineDb.getLocalWalletSummary.mockResolvedValue({
      data: createSampleContext().wallet,
      updatedAt: Date.now(),
    });
    mockOfflineDb.getLocalWalletTransactions.mockResolvedValue({ items: [], updatedAt: null });
    mockOfflineDb.getLocalAppointments.mockResolvedValue([]);
    mockOfflineDb.getLocalAssignments.mockResolvedValue({ items: [], updatedAt: null });
    mockOfflineDb.getLocalHelpRequests.mockResolvedValue([]);
    mockOfflineDb.getLocalSkills.mockResolvedValue({ items: [], updatedAt: null });

    let assembled = '';
    let gotActions = 0;
    let doneCount = 0;
    await streamOfflineAiReply(
      'Số dư ví của tôi',
      {
        onToken: (chunk) => { assembled += chunk; },
        onActions: (actions) => { gotActions = actions.length; },
        onDone: () => { doneCount += 1; },
      },
      undefined,
      { id: 'me-1', fullName: 'Trần Gia Bảo' },
    );

    expect(assembled).toContain('4.5 TC');
    expect(gotActions).toBeGreaterThan(0);
    expect(doneCount).toBe(1);

    // Test abort immediately
    const controller = new AbortController();
    controller.abort();
    let abortedTokens = 0;
    let abortedDone = 0;
    await streamOfflineAiReply(
      'Số dư ví của tôi',
      {
        onToken: () => { abortedTokens += 1; },
        onDone: () => { abortedDone += 1; },
      },
      controller.signal,
    );
    expect(abortedTokens).toBe(0);
    expect(abortedDone).toBe(1);
  });
});
