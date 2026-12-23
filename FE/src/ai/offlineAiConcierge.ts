/**
 * Offline Context-Aware AI Concierge — Chạy 100% cục bộ trên thiết bị (0ms mạng).
 * Đọc dữ liệu thật đã lưu trong SQLite (Mobile) / localStorage (Web) để trả lời
 * câu hỏi cá nhân hóa về Ví Time Credit, Lịch hẹn, Bài tập, Gợi ý Mentor & FAQ HourLink,
 * đồng thời phát Action Cards mở thẳng màn hình tương ứng.
 */

import type { AssignmentEntity } from '../domain/entities/Assignment';
import type { Wallet, WalletTransaction } from '../types';
import {
  getLocalAppointments,
  getLocalAssignments,
  getLocalHelpRequests,
  getLocalSkills,
  getLocalWalletSummary,
  getLocalWalletTransactions,
} from '../offline';
import type { AiActionCard } from '../utils/aiConcierge';
import {
  deriveOfflineDashboardSummary,
  formatCacheUpdatedAtVi,
} from '../utils/offlineCache';
import {
  normalizeVi,
  recommendHelpersOnDevice,
  type CachedSkillCandidate,
} from './onDeviceAi';

export interface OfflineAiContext {
  userName?: string | null;
  userId?: string | null;
  wallet: Wallet | null;
  walletUpdatedAt: number | null;
  transactions: WalletTransaction[];
  appointments: any[];
  learnerAssignments: AssignmentEntity[];
  mentorAssignments: AssignmentEntity[];
  helpRequests: any[];
  skills: CachedSkillCandidate[];
}

export interface OfflineAiReply {
  content: string;
  actions: AiActionCard[];
}

export interface OfflineStreamHandlers {
  onToken: (text: string) => void;
  onActions?: (actions: AiActionCard[]) => void;
  onDone?: () => void;
}

const ACTIVE_APPOINTMENT_STATUSES = new Set([
  'PENDING',
  'CONFIRMED',
  'UPCOMING',
  'IN_PROGRESS',
  'RESCHEDULED',
]);

const APPT_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Chờ xác nhận',
  CONFIRMED: 'Đã xác nhận',
  UPCOMING: 'Sắp diễn ra',
  IN_PROGRESS: 'Đang diễn ra',
  RESCHEDULED: 'Đề xuất đổi lịch',
  COMPLETED: 'Hoàn thành',
  CANCELLED: 'Đã hủy',
  DISPUTED: 'Đang tranh chấp',
};

function formatTc(value: unknown): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return '0.0';
  return num.toFixed(1);
}

function includesAny(normText: string, keywords: string[]): boolean {
  const padded = ` ${normText} `;
  return keywords.some((kw) =>
    kw.includes(' ') ? normText.includes(kw) : padded.includes(` ${kw} `),
  );
}

/**
 * Nạp ngữ cảnh thật từ bộ nhớ ngoại tuyến — an toàn tuyệt đối (không bao giờ throw).
 */
export async function loadOfflineAiContext(
  user?: { id?: string; fullName?: string } | null,
): Promise<OfflineAiContext> {
  const [
    walletRes,
    txRes,
    apptRes,
    learnerRes,
    mentorRes,
    reqRes,
    skillRes,
  ] = await Promise.allSettled([
    getLocalWalletSummary(),
    getLocalWalletTransactions(10),
    getLocalAppointments(),
    getLocalAssignments('LEARNER'),
    getLocalAssignments('MENTOR'),
    getLocalHelpRequests(),
    getLocalSkills(),
  ]);

  return {
    userName: user?.fullName ?? null,
    userId: user?.id ?? null,
    wallet: walletRes.status === 'fulfilled' ? walletRes.value.data : null,
    walletUpdatedAt: walletRes.status === 'fulfilled' ? walletRes.value.updatedAt : null,
    transactions: txRes.status === 'fulfilled' ? txRes.value.items : [],
    appointments: apptRes.status === 'fulfilled' ? apptRes.value : [],
    learnerAssignments: learnerRes.status === 'fulfilled' ? learnerRes.value.items : [],
    mentorAssignments: mentorRes.status === 'fulfilled' ? mentorRes.value.items : [],
    helpRequests: reqRes.status === 'fulfilled' ? reqRes.value : [],
    skills: skillRes.status === 'fulfilled' ? skillRes.value.items : [],
  };
}

function buildWalletReply(ctx: OfflineAiContext): OfflineAiReply {
  const action: AiActionCard = {
    type: 'WALLET',
    label: 'Mở Ví Time Credit',
    subtitle: 'Xem số dư & tối đa 50 giao dịch đã lưu',
    route: '/profile/wallet',
  };

  if (!ctx.wallet) {
    return {
      content: [
        'Mình chưa thấy dữ liệu **Ví Time Credit** được lưu trên máy.',
        '- Hãy mở màn **Ví Time Credit** một lần khi có mạng để ứng dụng lưu bản sao ngoại tuyến.',
        '- Khi mất mạng, mình vẫn đọc lại được số dư và 50 giao dịch gần nhất ngay lập tức.',
      ].join('\n'),
      actions: [action],
    };
  }

  const lines = [
    `**Số dư Ví Time Credit (dữ liệu đã lưu cục bộ)**`,
    `- Khả dụng: **${formatTc(ctx.wallet.balance)} TC**`,
    `- Đang tạm giữ (Escrow): **${formatTc(ctx.wallet.heldAmount)} TC**`,
    `- Tổng đã kiếm được: **${formatTc(ctx.wallet.totalEarned)} TC**`,
    `- Tổng đã sử dụng: **${formatTc(ctx.wallet.totalUsed)} TC**`,
    `- Mốc dữ liệu: ${formatCacheUpdatedAtVi(ctx.walletUpdatedAt)}`,
  ];

  const recent = ctx.transactions.slice(0, 3);
  if (recent.length > 0) {
    lines.push('\n**Giao dịch gần nhất:**');
    for (const tx of recent) {
      const sign = Number(tx.amount) >= 0 ? '+' : '';
      const desc = tx.description || tx.type || 'Giao dịch TC';
      lines.push(`- ${sign}${formatTc(tx.amount)} TC · ${desc}`);
    }
  }

  return { content: lines.join('\n'), actions: [action] };
}

function buildScheduleAndAssignmentReply(ctx: OfflineAiContext): OfflineAiReply {
  const activeAppts = (ctx.appointments || []).filter((a) =>
    ACTIVE_APPOINTMENT_STATUSES.has(String(a?.status || '').toUpperCase()),
  );
  const summary = deriveOfflineDashboardSummary(
    ctx.learnerAssignments || [],
    ctx.mentorAssignments || [],
  );

  const lines: string[] = ['**Tóm tắt lịch hẹn & bài tập (dữ liệu ngoại tuyến)**'];

  if (activeAppts.length > 0) {
    lines.push(`\nLịch hẹn đang mở/sắp tới (**${activeAppts.length}**):`);
    for (const appt of activeAppts.slice(0, 4)) {
      const title = appt.title || appt.skillName || 'Buổi trao đổi kỹ năng';
      const dateStr = appt.appointmentDate || '';
      const timeStr = typeof appt.startTime === 'string' ? appt.startTime.slice(0, 5) : '';
      const statusVi = APPT_STATUS_LABEL[String(appt.status || '').toUpperCase()] || appt.status || '';
      lines.push(`- **${title}**${dateStr ? ` · ${dateStr}` : ''}${timeStr ? ` ${timeStr}` : ''}${statusVi ? ` (${statusVi})` : ''}`);
    }
  } else {
    lines.push('\n- Hiện chưa có lịch hẹn sắp tới nào trong bộ nhớ ngoại tuyến.');
  }

  const totalAssignments =
    (ctx.learnerAssignments?.length || 0) + (ctx.mentorAssignments?.length || 0);
  if (totalAssignments > 0) {
    lines.push('\n**Tiến độ bài tập:**');
    lines.push(`- Cần làm (Học viên): **${summary.learnerTodoCount}** · Chờ chấm: **${summary.learnerWaitingCount}**`);
    lines.push(`- Cần chấm (Mentor): **${summary.mentorToGradeCount}** · Đang giao: **${summary.mentorActiveCount}**`);

    const urgentLearner = (ctx.learnerAssignments || [])
      .filter((a) => a.status === 'ASSIGNED' || a.status === 'NEEDS_REVISION')
      .slice(0, 2);
    const urgentMentor = (ctx.mentorAssignments || [])
      .filter((a) => a.status === 'SUBMITTED')
      .slice(0, 2);

    for (const item of urgentLearner) {
      lines.push(`- Bài cần làm: **${item.title}**${item.dueAt ? ` (Hạn: ${item.dueAt.slice(0, 10)})` : ''}`);
    }
    for (const item of urgentMentor) {
      lines.push(`- Bài chờ chấm: **${item.title}**`);
    }
  } else {
    lines.push('\n- Chưa có dữ liệu bài tập được lưu trên máy.');
  }

  return {
    content: lines.join('\n'),
    actions: [
      {
        type: 'APPOINTMENT',
        label: 'Xem lịch hẹn của tôi',
        subtitle: `${activeAppts.length} lịch hẹn đang mở / sắp tới`,
        route: '/(tabs)/appointments',
      },
      {
        type: 'ASSIGNMENT',
        label: 'Mở danh sách bài tập',
        subtitle: `Cần xử lý: ${summary.totalActionNeeded} mục`,
        route: '/assignments',
      },
    ],
  };
}

function isGenericMentorPrompt(norm: string): boolean {
  const genericTokens = new Set([
    'goi', 'y', 'mentor', 'nguoi', 'ho', 'tro', 'phu', 'hop', 'voi', 'ky', 'nang',
    'toi', 'minh', 'muon', 'hoc', 'tim', 'ai', 'day', 'giup', 'cho', 'tot', 'nhat',
  ]);
  const meaningful = norm.split(' ').filter((tok) => tok.length >= 2 && !genericTokens.has(tok));
  return meaningful.length === 0;
}

function buildMentorReply(question: string, norm: string, ctx: OfflineAiContext): OfflineAiReply {
  const openReq = (ctx.helpRequests || []).find(
    (r) => String(r?.status || '').toUpperCase() === 'SEARCHING' || String(r?.status || '').toUpperCase() === 'OPEN',
  ) ?? ctx.helpRequests?.[0];

  const actions: AiActionCard[] = [];
  if (openReq?.id) {
    actions.push({
      type: 'MENTOR',
      label: 'Mở AI gợi ý người hỗ trợ',
      subtitle: openReq.title || 'Xem xếp hạng chi tiết',
      route: '/profile/ai-suggest',
      params: { helpRequestId: String(openReq.id) },
    });
  }
  actions.push({
    type: 'EXPLORE',
    label: 'Khám phá Mentor (Offline)',
    subtitle: `${ctx.skills.length} kỹ năng đã lưu trên máy`,
    route: '/(tabs)/explore',
  });

  if (!ctx.skills || ctx.skills.length === 0) {
    return {
      content: [
        'Mình chưa thấy danh sách **Mentor / Kỹ năng** được lưu trên thiết bị.',
        '- Hãy mở tab **Khám phá** một lần khi có mạng để ứng dụng tải bộ dữ liệu về máy.',
        '- Sau đó, AI cục bộ có thể chấm điểm và gợi ý Top Mentor ngay cả khi tắt mạng.',
      ].join('\n'),
      actions,
    };
  }

  const useOpenRequest = isGenericMentorPrompt(norm) && Boolean(openReq);
  const queryReq = useOpenRequest
    ? {
        id: openReq.id,
        title: openReq.title,
        description: openReq.description,
        categoryId: openReq.categoryId,
        categoryName: openReq.categoryName,
        format: openReq.format,
        desiredTime: openReq.desiredTime,
        region: openReq.region,
      }
    : {
        title: question,
        description: question,
      };

  const recs = recommendHelpersOnDevice(queryReq, ctx.skills, ctx.userId, 3);
  if (recs.length === 0) {
    return {
      content: 'Trong dữ liệu đã lưu trên máy hiện chưa có Mentor khác phù hợp với yêu cầu này.',
      actions,
    };
  }

  const lines: string[] = [
    useOpenRequest
      ? `**Top Mentor gợi ý theo yêu cầu "${openReq.title}" (AI cục bộ)**`
      : '**Top Mentor gợi ý từ dữ liệu đã lưu (AI cục bộ)**',
  ];

  recs.forEach((rec, idx) => {
    const name = rec.helper.fullName || 'Người hỗ trợ';
    const skillName = rec.skill.name || 'Kỹ năng cộng đồng';
    const rating = rec.helper.reputationScore ? ` · ${rec.helper.reputationScore.toFixed(1)}★` : '';
    const reason = rec.reasons[0] ? ` — ${rec.reasons[0]}` : '';
    lines.push(`- **#${idx + 1} ${name}** (${skillName}) · Khớp **${rec.matchPercentage}%**${rating}${reason}`);
  });

  lines.push('\n*Xếp hạng tính ngay trên thiết bị: 60% kỹ năng · 20% lịch rảnh · 20% uy tín.*');
  return { content: lines.join('\n'), actions };
}

function buildRequestsReply(ctx: OfflineAiContext): OfflineAiReply {
  const list = ctx.helpRequests || [];
  const lines: string[] = ['**Yêu cầu hỗ trợ của bạn (lưu trên máy)**'];

  if (list.length === 0) {
    lines.push('- Chưa có yêu cầu hỗ trợ nào được lưu ngoại tuyến.');
    lines.push('- Bạn vẫn có thể soạn và **Đăng yêu cầu mới** — app sẽ lưu vào hàng đợi và tự gửi khi có mạng.');
  } else {
    for (const r of list.slice(0, 3)) {
      const title = r.title || 'Yêu cầu hỗ trợ';
      const status = r.status === 'COMPLETED' ? 'Đã hoàn thành' : r.status === 'ASSIGNED' ? 'Đã kết nối' : 'Đang tìm';
      lines.push(`- **${title}** (${status})`);
    }
  }

  return {
    content: lines.join('\n'),
    actions: [
      {
        type: 'POST',
        label: 'Đăng yêu cầu / Kỹ năng',
        subtitle: 'Hỗ trợ AI phân loại cục bộ & lưu hàng đợi',
        route: '/(tabs)/post',
      },
      {
        type: 'EXPLORE',
        label: 'Khám phá Mentor (Offline)',
        subtitle: 'Tìm kiếm & lọc trực tiếp trên máy',
        route: '/(tabs)/explore',
      },
    ],
  };
}

function buildFaqReply(norm: string): OfflineAiReply | null {
  if (includesAny(norm, ['escrow', 'tam giu', 'bao ve', 'time credit la gi'])) {
    return {
      content: [
        '**Cơ chế Time Credit & Escrow trên HourLink**',
        '- 1 giờ trao đổi kỹ năng = **1.0 TC**, không dùng tiền mặt.',
        '- Khi đặt lịch, hệ thống **tạm giữ (Escrow)** số TC tương ứng để đảm bảo công bằng.',
        '- Chỉ khi cả hai xác thực hoàn tất (QR/OTP) thì TC mới giải phóng cho người hỗ trợ.',
      ].join('\n'),
      actions: [
        { type: 'WALLET', label: 'Xem Ví Time Credit', subtitle: 'Kiểm tra số dư khả dụng & tạm giữ', route: '/profile/wallet' },
      ],
    };
  }
  if (includesAny(norm, ['qr', 'otp', 'check in', 'checkin', 'xac thuc'])) {
    return {
      content: [
        '**Xác thực buổi học 2 chiều (QR / OTP)**',
        '- Người hỗ trợ mở mã QR/OTP trong Chi tiết lịch hẹn khi bắt đầu buổi học.',
        '- Người học quét QR hoặc nhập mã OTP để xác nhận có mặt thực tế (yêu cầu kết nối mạng).',
        '- Sau khi hoàn tất, hệ thống tự giải phóng Time Credit Escrow và cho phép đánh giá.',
      ].join('\n'),
      actions: [
        { type: 'APPOINTMENT', label: 'Mở danh sách lịch hẹn', subtitle: 'Xem chi tiết buổi học', route: '/(tabs)/appointments' },
      ],
    };
  }
  if (includesAny(norm, ['tranh chap', 'disputed', 'khieu nai', 'hoan tc'])) {
    return {
      content: [
        '**Phân xử tranh chấp (DISPUTED)**',
        '- Nếu đối phương vắng mặt hoặc không đúng thỏa thuận, bạn mở tranh chấp ngay trong Chi tiết lịch hẹn.',
        '- Quản trị viên kiểm tra bằng chứng và chọn phương án: Hoàn 100% cho học viên, Trả cho mentor, hoặc Chia đôi Escrow (`SPLIT_ESCROW`).',
      ].join('\n'),
      actions: [
        { type: 'APPOINTMENT', label: 'Kiểm tra lịch hẹn', subtitle: 'Theo dõi trạng thái tranh chấp', route: '/(tabs)/appointments' },
      ],
    };
  }
  if (includesAny(norm, ['offline', 'mat mang', 'ngoai tuyen', 'ai cuc bo'])) {
    return {
      content: [
        '**Tính năng hoạt động khi mất mạng (Offline-First)**',
        '- Đọc được: Trang chủ, Lịch hẹn, Bài tập, Ví (50 giao dịch), Thông báo, Khám phá Mentor đã lưu.',
        '- **AI cục bộ:** Trợ lý AI nổi, phân loại kỹ năng khi đăng bài, gợi ý Mentor & chấm ảnh minh chứng.',
        '- **Hàng đợi tự đồng bộ:** Đăng yêu cầu, Gửi lời mời và Đánh giá buổi học.',
        '- Cần mạng: Giao dịch TC Escrow, Check-in QR/OTP, Chat 1-1 realtime, Video Jitsi Meet.',
      ].join('\n'),
      actions: [
        { type: 'EXPLORE', label: 'Mở Khám phá (Offline)', subtitle: 'Dùng bộ lọc cục bộ ngay', route: '/(tabs)/explore' },
      ],
    };
  }
  return null;
}

/**
 * Sinh câu trả lời hoàn toàn thuần túy (pure function) — unit-test trực tiếp bằng Jest.
 */
export function generateOfflineAiReply(
  question: string,
  ctx: OfflineAiContext,
): OfflineAiReply {
  const norm = normalizeVi(question);
  const greetingName = ctx.userName ? ` ${ctx.userName.split(' ').slice(-1)[0]}` : '';

  const faq = buildFaqReply(norm);
  if (faq) return faq;

  const isWallet = includesAny(norm, ['vi', 'so du', 'time credit', 'tc', 'giao dich', 'da cho', 'da nhan', 'dang giu']);
  const isScheduleOrAssignment = includesAny(norm, [
    'lich', 'hen', 'buoi hoc', 'tuan nay', 'hom nay', 'ngay mai',
    'bai tap', 'han nop', 'tien do', 'cham bai', 'can lam', 'diem',
  ]);
  const isMentor = includesAny(norm, ['mentor', 'nguoi ho tro', 'goi y', 'tim nguoi', 'ai day', 'muon hoc', 'hoc gi']);
  const isRequest = includesAny(norm, ['yeu cau', 'dang bai', 'can ho tro']);
  const isGreeting = includesAny(norm, ['xin chao', 'chao', 'hello', 'hi', 'ban lam duoc gi', 'giup gi']);

  if (isWallet && !isScheduleOrAssignment) {
    return buildWalletReply(ctx);
  }
  if (isScheduleOrAssignment) {
    return buildScheduleAndAssignmentReply(ctx);
  }
  if (isMentor) {
    return buildMentorReply(question, norm, ctx);
  }
  if (isRequest) {
    return buildRequestsReply(ctx);
  }

  if (isGreeting) {
    return {
      content: [
        `Chào${greetingName}! Mình đang chạy ở chế độ **AI cục bộ (Offline)** nên vẫn đọc nhanh được dữ liệu đã lưu trên máy:`,
        `- Lịch hẹn đã lưu: **${ctx.appointments.length}**`,
        `- Bài tập đã lưu: **${ctx.learnerAssignments.length + ctx.mentorAssignments.length}**`,
        `- Mentor / Kỹ năng đã lưu: **${ctx.skills.length}**`,
        ctx.wallet ? `- Số dư Ví đã lưu: **${formatTc(ctx.wallet.balance)} TC**` : '- Ví Time Credit: chưa có bản lưu cục bộ',
        '\nBạn hãy thử hỏi về **số dư ví**, **lịch hẹn & bài tập**, hoặc **gợi ý mentor** nhé!',
      ].join('\n'),
      actions: [
        { type: 'WALLET', label: 'Ví Time Credit', subtitle: 'Xem số dư & lịch sử', route: '/profile/wallet' },
        { type: 'APPOINTMENT', label: 'Lịch hẹn của tôi', subtitle: 'Xem các buổi sắp tới', route: '/(tabs)/appointments' },
        { type: 'EXPLORE', label: 'Khám phá Mentor', subtitle: 'Lọc trực tiếp ngoại tuyến', route: '/(tabs)/explore' },
      ],
    };
  }

  return {
    content: [
      'Hiện thiết bị đang **mất mạng / không kết nối được Gemini Cloud**, nên mình chưa thể giải đáp câu hỏi kiến thức mở rộng.',
      'Tuy nhiên, ở chế độ **AI cục bộ (Offline)** mình vẫn hỗ trợ ngay lập tức:',
      '- Hỏi **"Số dư ví của tôi"** để đọc ví & giao dịch đã lưu.',
      '- Hỏi **"Lịch hẹn và bài tập tuần này"** để xem việc cần làm.',
      '- Hỏi **"Gợi ý mentor học React / IELTS..."** để xếp hạng Mentor từ bộ nhớ máy.',
      '- Hỏi về **Escrow, QR/OTP, tranh chấp, chế độ offline** của HourLink.',
    ].join('\n'),
    actions: [
      { type: 'WALLET', label: 'Xem Ví Time Credit', subtitle: 'Số dư đã lưu trên máy', route: '/profile/wallet' },
      { type: 'ASSIGNMENT', label: 'Xem Bài tập', subtitle: 'Đọc đề bài & điểm đã lưu', route: '/assignments' },
      { type: 'EXPLORE', label: 'Khám phá Mentor', subtitle: 'Lọc danh sách ngoại tuyến', route: '/(tabs)/explore' },
    ],
  };
}

/**
 * Phát câu trả lời cục bộ dạng gõ từng đoạn mượt mà như streaming SSE, hỗ trợ hủy qua AbortSignal.
 */
export async function streamOfflineAiReply(
  question: string,
  handlers: OfflineStreamHandlers,
  signal?: AbortSignal,
  user?: { id?: string; fullName?: string } | null,
): Promise<void> {
  const ctx = await loadOfflineAiContext(user);
  if (signal?.aborted) {
    handlers.onDone?.();
    return;
  }

  const reply = generateOfflineAiReply(question, ctx);
  const fullText = reply.content;
  const chunkSize = 22;

  await new Promise<void>((resolve) => {
    let cursor = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      signal?.removeEventListener('abort', onAbort);
    };

    const finish = () => {
      if (settled) return;
      settled = true;
      cleanup();
      handlers.onDone?.();
      resolve();
    };

    const onAbort = () => {
      finish();
    };

    if (signal?.aborted) {
      finish();
      return;
    }

    signal?.addEventListener('abort', onAbort, { once: true });

    const pump = () => {
      if (settled || signal?.aborted) {
        finish();
        return;
      }
      const next = fullText.slice(cursor, cursor + chunkSize);
      if (next) {
        handlers.onToken(next);
        cursor += chunkSize;
      }
      if (cursor >= fullText.length) {
        if (reply.actions.length > 0) {
          handlers.onActions?.(reply.actions);
        }
        finish();
        return;
      }
      timer = setTimeout(pump, 16);
    };

    pump();
  });
}
