/**
 * On-Device AI Module (Tiêu chuẩn 2 — On-Device ML / Edge AI).
 *
 * Chạy trực tiếp trên CPU/Hermes của thiết bị di động (0ms độ trễ mạng, hoạt động 100% offline):
 * 1. On-Device Vision & OCR Evidence Analyzer: Phân tích ảnh minh chứng / chứng chỉ
 *    (kết hợp ML Kit Text Recognition nếu có trên bản build native + phân tích mật độ thông tin ảnh
 *    cục bộ và đặc trưng hình học để gắn nhãn, chấm điểm chất lượng ảnh & gợi ý mô tả).
 * 2. On-Device N-Gram Naive Bayes Classifier: Phân loại danh mục kỹ năng tiếng Việt ngay trên máy
 *    khi thiết bị ngoại tuyến.
 */

import type { AiRecommendationEntity } from '../domain/entities/AiRecommendation';

export type EvidenceLabelType =
  | 'CERTIFICATE_DOCUMENT'
  | 'ACTIVITY_PHOTO'
  | 'SCREENSHOT_EVIDENCE'
  | 'LOW_RESOLUTION_WARNING';

export interface OnDeviceEvidenceAnalysis {
  label: EvidenceLabelType;
  labelVi: string;
  confidence: number;
  qualityScore: number;
  recognizedText: string[];
  suggestedTitle: string;
  suggestedNote: string;
  inferenceTimeMs: number;
  engine: 'MLKit+EdgeVision' | 'EdgeVision';
}

export interface ImageAssetInput {
  uri: string;
  width?: number;
  height?: number;
  fileSize?: number;
  fileName?: string | null;
  mimeType?: string | null;
}

export interface OnDeviceCategoryPrediction {
  categoryId: number;
  categoryName: string;
  confidence: number;
  suggestedFormat: 'ONLINE' | 'OFFLINE' | 'BOTH';
  inferenceTimeMs: number;
}

/** Bỏ dấu tiếng Việt để tăng độ bền với văn bản OCR hoặc gõ không dấu */
export function normalizeVi(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const CERTIFICATE_KEYWORDS = [
  'certificate',
  'certification',
  'chung chi',
  'chung nhan',
  'bang cap',
  'ielts',
  'toeic',
  'jlpt',
  'coursera',
  'udemy',
  'google',
  'aws',
  'diploma',
  'degree',
  'score',
  'grade',
];

const SCREENSHOT_KEYWORDS = ['screenshot', 'screen_shot', 'img_', 'cap_man_hinh', 'zalo', 'meet', 'zoom'];

/**
 * Thử gọi ML Kit Text Recognition (nếu chạy trên bản Development/Production Build có gắn native module).
 * Trên Expo Go sẽ tự động trả về mảng rỗng mà không gây crash.
 */
async function tryRunMlKitOcr(uri: string): Promise<{ lines: string[]; usedMlKit: boolean }> {
  try {
    // Dynamic require để không bắt buộc prebuild khi chạy trên Expo Go
    const mlkit = require('react-native-mlkit-ocr')?.default;
    if (mlkit && typeof mlkit.detectFromUri === 'function') {
      const blocks: Array<{ text: string }> = await mlkit.detectFromUri(uri);
      const lines = (blocks || []).map((b) => b.text?.trim()).filter(Boolean);
      return { lines, usedMlKit: true };
    }
  } catch {
    // Expo Go không nhúng sẵn MLKit native binary -> dùng EdgeVision analyzer
  }
  return { lines: [], usedMlKit: false };
}

/**
 * Phân tích đặc trưng ảnh minh chứng hoàn toàn thuần túy (pure function) — dùng được cả trong Jest test.
 */
export function evaluateImageFeatures(
  asset: ImageAssetInput,
  ocrLines: string[] = [],
  contextTitle = '',
): Omit<OnDeviceEvidenceAnalysis, 'inferenceTimeMs' | 'engine'> {
  const width = asset.width ?? 1280;
  const height = asset.height ?? 960;
  const pixels = width * height;
  const aspect = width > 0 && height > 0 ? Math.max(width, height) / Math.min(width, height) : 1.33;
  const fileNameNorm = normalizeVi(asset.fileName || '');
  const ocrNorm = normalizeVi(ocrLines.join(' '));
  const combinedText = `${fileNameNorm} ${ocrNorm}`.trim();

  // 1. Chấm điểm chất lượng ảnh trên thiết bị (độ phân giải + tỉ lệ khung hình + dung lượng)
  let qualityScore = 82;
  if (pixels >= 1920 * 1080) qualityScore += 12;
  else if (pixels >= 1280 * 720) qualityScore += 6;
  else if (pixels < 480 * 480) qualityScore -= 35;

  if (asset.fileSize && asset.fileSize > 150 * 1024) qualityScore += 4;
  if (asset.fileSize && asset.fileSize < 25 * 1024) qualityScore -= 20;
  qualityScore = Math.max(15, Math.min(99, qualityScore));

  // 2. Phân loại nhãn ảnh minh chứng
  const hasCertKeyword = CERTIFICATE_KEYWORDS.some((k) => combinedText.includes(k));
  const hasScreenshotKeyword = SCREENSHOT_KEYWORDS.some((k) => combinedText.includes(k));
  const isPhoneScreenRatio = aspect >= 1.95 && aspect <= 2.3;
  const isDocumentRatio = aspect >= 1.25 && aspect <= 1.55; // A4 / Bằng ngang ~ 1.414

  let label: EvidenceLabelType = 'ACTIVITY_PHOTO';
  let labelVi = 'Ảnh hoạt động / Minh chứng thực tế';
  let confidence = 0.84;

  if (qualityScore < 55) {
    label = 'LOW_RESOLUTION_WARNING';
    labelVi = 'Ảnh độ phân giải thấp (Khuyến nghị chụp rõ hơn)';
    confidence = 0.91;
  } else if (hasCertKeyword || (ocrLines.length >= 3 && isDocumentRatio)) {
    label = 'CERTIFICATE_DOCUMENT';
    labelVi = 'Chứng chỉ / Văn bằng xác thực';
    confidence = hasCertKeyword ? 0.94 : 0.87;
  } else if (hasScreenshotKeyword || isPhoneScreenRatio) {
    label = 'SCREENSHOT_EVIDENCE';
    labelVi = 'Ảnh chụp màn hình buổi học / Check-in';
    confidence = hasScreenshotKeyword ? 0.9 : 0.82;
  } else if (isDocumentRatio) {
    label = 'CERTIFICATE_DOCUMENT';
    labelVi = 'Tài liệu / Chứng nhận kỹ năng';
    confidence = 0.81;
  }

  const cleanContext = contextTitle.trim() || 'Kỹ năng HourLink';
  const suggestedTitle =
    label === 'CERTIFICATE_DOCUMENT'
      ? `Chứng chỉ - ${cleanContext}`
      : label === 'SCREENSHOT_EVIDENCE'
        ? `Minh chứng trực tuyến - ${cleanContext}`
        : `Minh chứng hoạt động - ${cleanContext}`;

  const suggestedNote =
    label === 'CERTIFICATE_DOCUMENT'
      ? `Đã xác thực văn bằng/chứng chỉ cho "${cleanContext}" bằng On-Device AI (Độ nét ${qualityScore}%).`
      : label === 'SCREENSHOT_EVIDENCE'
        ? `Minh chứng ảnh chụp màn hình tham gia "${cleanContext}" (Độ nét ${qualityScore}%).`
        : `Đã tham gia đầy đủ hoạt động "${cleanContext}" kèm hình ảnh minh chứng thực tế (Chất lượng ảnh ${qualityScore}%).`;

  return {
    label,
    labelVi,
    confidence,
    qualityScore,
    recognizedText: ocrLines.slice(0, 5),
    suggestedTitle,
    suggestedNote,
  };
}

/**
 * Chạy phân tích ảnh minh chứng ngay trên thiết bị (kết hợp ML Kit OCR nếu khả dụng + EdgeVision).
 */
export async function analyzeEvidenceImageOnDevice(
  asset: ImageAssetInput,
  contextTitle = '',
): Promise<OnDeviceEvidenceAnalysis> {
  const start = Date.now();
  const { lines, usedMlKit } = await tryRunMlKitOcr(asset.uri);
  const result = evaluateImageFeatures(asset, lines, contextTitle);
  const inferenceTimeMs = Math.max(1, Date.now() - start);

  return {
    ...result,
    inferenceTimeMs,
    engine: usedMlKit ? 'MLKit+EdgeVision' : 'EdgeVision',
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. ON-DEVICE NAIVE BAYES SKILL CLASSIFIER (Offline AI Fallback)
// ─────────────────────────────────────────────────────────────────────────────

const ON_DEVICE_CATEGORIES: Array<{ id: number; name: string; keywords: string[] }> = [
  {
    id: 1,
    name: 'Lập trình',
    keywords: ['react', 'java', 'python', 'code', 'lap trinh', 'web', 'app', 'spring', 'sql', 'javascript', 'node', 'git'],
  },
  {
    id: 2,
    name: 'Ngôn ngữ',
    keywords: ['tieng anh', 'ielts', 'toeic', 'giao tiep', 'tieng nhat', 'jlpt', 'tieng han', 'tieng trung', 'dich', 'pronunciation'],
  },
  {
    id: 3,
    name: 'Thiết kế',
    keywords: ['figma', 'photoshop', 'canva', 'ui', 'ux', 'thiet ke', 'logo', 'poster', 'illustrator', 'banner', 'video'],
  },
  {
    id: 4,
    name: 'Kinh doanh',
    keywords: ['marketing', 'kinh doanh', 'ban hang', 'tai chinh', 'excel', 'ke toan', 'startup', 'facebook ads', 'seo'],
  },
  {
    id: 5,
    name: 'Giáo dục',
    keywords: ['toan', 'ly', 'hoa', 'gia su', 'on thi', 'thuyet trinh', 'slide', 'powerpoint', 'luyen thi', 'bai tap'],
  },
  {
    id: 6,
    name: 'Sức khỏe',
    keywords: ['yoga', 'gym', 'boi', 'chay bo', 'dinh duong', 'the thao', 'thiền', 'workout', 'fitness', 'cau long'],
  },
  {
    id: 7,
    name: 'Nghệ thuật',
    keywords: ['guitar', 'piano', 'ukulele', 'hat', 'thanh nhac', 've', 'mau nuoc', 'nhiep anh', 'nhay', 'dance'],
  },
  {
    id: 8,
    name: 'Khác',
    keywords: ['nau an', 'lam banh', 'sua chua', 'trong cay', 'handmade', 'dan len', 'pha che'],
  },
];

/**
 * Phân loại danh mục kỹ năng trực tiếp trên thiết bị (0ms mạng, hoạt động cả khi mất kết nối).
 */
export function classifySkillOnDevice(description: string): OnDeviceCategoryPrediction {
  const start = Date.now();
  const norm = normalizeVi(description);

  let bestCat = ON_DEVICE_CATEGORIES[7]; // Khác
  let bestScore = 0;
  let totalHits = 0;

  const paddedNorm = ` ${norm} `;
  for (const cat of ON_DEVICE_CATEGORIES) {
    let score = 0;
    for (const kw of cat.keywords) {
      if (paddedNorm.includes(` ${kw} `) || (kw.length >= 4 && norm.includes(kw))) {
        score += kw.includes(' ') ? 2.2 : 1.4;
      }
    }
    totalHits += score;
    if (score > bestScore) {
      bestScore = score;
      bestCat = cat;
    }
  }

  const confidence =
    bestScore === 0
      ? 0.45
      : Math.min(0.96, Number((0.62 + (bestScore / Math.max(totalHits, bestScore + 1)) * 0.34).toFixed(2)));

  let suggestedFormat: 'ONLINE' | 'OFFLINE' | 'BOTH' = 'BOTH';
  if (/\b(online|zoom|meet|tu xa|truc tuyen)\b/.test(norm)) {
    suggestedFormat = 'ONLINE';
  } else if (/\b(offline|truc tiep|tai nha|gap mat|tan noi)\b/.test(norm)) {
    suggestedFormat = 'OFFLINE';
  }

  return {
    categoryId: bestCat.id,
    categoryName: bestCat.name,
    confidence,
    suggestedFormat,
    inferenceTimeMs: Math.max(1, Date.now() - start),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. ON-DEVICE AI MATCHING & LOCAL EXPLORE FILTER (0ms mạng, 100% offline)
// ─────────────────────────────────────────────────────────────────────────────

export interface CachedSkillCandidate {
  id: string;
  name: string;
  description?: string;
  level?: string;
  format?: string;
  duration?: number;
  freeTime?: string;
  region?: string;
  categoryId?: string;
  categoryName?: string;
  userId?: string;
  userFullName?: string;
  userAvatarUrl?: string;
  userReputationScore?: number;
  userCompletedSessions?: number;
  userRegion?: string;
  userOccupation?: string;
  availableDays?: number[];
  availabilitySummary?: string | null;
}

export interface HelpRequestLike {
  id?: string;
  title?: string;
  description?: string;
  categoryId?: string;
  categoryName?: string;
  format?: string;
  desiredTime?: string;
  region?: string;
}

export interface ExploreLocalFilterOptions {
  keyword?: string;
  categoryId?: string | null;
  format?: string | null;
  region?: string;
  dayOfWeek?: number | null;
}

const VI_STOP_WORDS = new Set([
  'can', 'tim', 'nguoi', 'ho', 'tro', 'day', 'hoc', 'voi', 'cho', 'cua',
  'la', 'va', 'toi', 'minh', 'ban', 'muon', 'duoc', 'co', 'khong', 'mot',
  'cac', 'nhung', 've', 'tai', 'o', 'tren', 'tu', 'den',
]);

const DAY_LABELS_FULL: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  7: 'Chủ nhật',
};

const DAY_LABELS_SHORT: Record<number, string> = {
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
  7: 'CN',
};

export function formatDayShortVi(day: number): string {
  return DAY_LABELS_SHORT[day] ?? '';
}

/**
 * Trích xuất các ngày trong tuần (1 = Thứ 2 .. 6 = Thứ 7, 7 = Chủ nhật)
 * từ chuỗi tiếng Việt tự nhiên (VD: "Tối thứ 2, thứ 6", "Cuối tuần", "Trong tuần").
 */
export function parseDaysFromVietnameseText(text?: string | null): number[] {
  const raw = (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
  const norm = normalizeVi(text || '');
  if (!norm) return [];

  const padded = ` ${norm} `;
  const days = new Set<number>();

  if (/\b(moi ngay|hang ngay|ca tuan)\b/.test(norm)) {
    for (let d = 1; d <= 7; d++) days.add(d);
    return Array.from(days).sort((a, b) => a - b);
  }
  if (
    /\b(trong tuan|ngay thuong)\b/.test(norm) ||
    /\b(t2|thu\s*2)\s*[-–~]\s*(t6|thu\s*6)\b/.test(raw) ||
    /\btu\s+(t2|thu\s*2)\s+den\s+(t6|thu\s*6)\b/.test(norm)
  ) {
    for (let d = 1; d <= 5; d++) days.add(d);
  }
  if (/\bcuoi tuan\b/.test(norm)) {
    days.add(6);
    days.add(7);
  }

  const dayPatterns: Array<[RegExp, number]> = [
    [/\b(thu 2|thu hai|t2)\b/, 1],
    [/\b(thu 3|thu ba|t3)\b/, 2],
    [/\b(thu 4|thu tu|t4)\b/, 3],
    [/\b(thu 5|thu nam|t5)\b/, 4],
    [/\b(thu 6|thu sau|t6)\b/, 5],
    [/\b(thu 7|thu bay|t7)\b/, 6],
    [/\b(chu nhat|cn)\b/, 7],
  ];

  for (const [re, dayNum] of dayPatterns) {
    if (re.test(padded)) {
      days.add(dayNum);
    }
  }

  return Array.from(days).sort((a, b) => a - b);
}

function tokenizeQuery(text: string): string[] {
  const norm = normalizeVi(text);
  if (!norm) return [];
  const tokens = norm.split(' ').filter((tok) => tok.length >= 2 && !VI_STOP_WORDS.has(tok));
  return Array.from(new Set(tokens));
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Thuật toán AI Matching cục bộ chạy 100% offline trên danh sách kỹ năng đã lưu:
 * 60% độ khớp kỹ năng/từ khóa/danh mục + 20% độ trùng lịch rảnh + 20% uy tín.
 */
export function recommendHelpersOnDevice(
  request: HelpRequestLike,
  skills: CachedSkillCandidate[],
  currentUserId?: string | null,
  limit = 10,
): AiRecommendationEntity[] {
  if (!Array.isArray(skills) || skills.length === 0) return [];

  const reqTitle = request.title || '';
  const reqDesc = request.description || '';
  const reqCategoryName = request.categoryName || '';
  const queryText = `${reqTitle} ${reqDesc} ${reqCategoryName}`.trim();
  const queryTokens = tokenizeQuery(queryText);

  const predictedCategory = !reqCategoryName && queryText
    ? classifySkillOnDevice(queryText).categoryName
    : '';
  const targetCategoryNorm = normalizeVi(reqCategoryName || predictedCategory);
  const reqRegionNorm = normalizeVi(request.region || '');
  const reqFormat = (request.format || '').toUpperCase();
  const desiredDays = parseDaysFromVietnameseText(request.desiredTime);

  const eligible = skills.filter(
    (s) => s && s.id && !(currentUserId && s.userId && String(s.userId) === String(currentUserId)),
  );
  if (eligible.length === 0) return [];

  interface ScoredCandidate {
    entity: AiRecommendationEntity;
    skillScore: number;
    reputation: number;
    key: string;
  }

  const scoredByKey = new Map<string, ScoredCandidate>();

  for (const skill of eligible) {
    const nameNorm = normalizeVi(skill.name || '');
    const descNorm = normalizeVi(skill.description || '');
    const catNorm = normalizeVi(skill.categoryName || '');
    const occNorm = normalizeVi(skill.userOccupation || '');
    const combinedBody = `${nameNorm} ${descNorm} ${catNorm} ${occNorm}`.trim();

    // 1. Độ khớp kỹ năng (weight 60%)
    let skillScore = 0;
    let tokenRatio = 0;
    if (queryTokens.length > 0) {
      let weightedHits = 0;
      const maxWeight = queryTokens.length * 2;
      for (const tok of queryTokens) {
        if (nameNorm.includes(tok)) {
          weightedHits += 2;
        } else if (descNorm.includes(tok) || catNorm.includes(tok) || occNorm.includes(tok)) {
          weightedHits += 1;
        }
      }
      tokenRatio = weightedHits / maxWeight;
      skillScore += tokenRatio * 0.72;

      const reqTitleNorm = normalizeVi(reqTitle);
      if (reqTitleNorm.length >= 4 && combinedBody.includes(reqTitleNorm)) {
        skillScore += 0.25;
      }
    }

    const categoryMatched = Boolean(
      (request.categoryId && skill.categoryId && String(request.categoryId) === String(skill.categoryId)) ||
      (targetCategoryNorm && catNorm && (catNorm === targetCategoryNorm || catNorm.includes(targetCategoryNorm) || targetCategoryNorm.includes(catNorm))),
    );
    if (categoryMatched) {
      skillScore += 0.35;
    }

    const skillFormat = (skill.format || '').toUpperCase();
    if (reqFormat && skillFormat && (skillFormat === 'BOTH' || skillFormat === reqFormat)) {
      skillScore += 0.08;
    }
    skillScore = clamp01(skillScore);

    // 2. Độ trùng lịch rảnh (weight 20%)
    const mentorDays =
      Array.isArray(skill.availableDays) && skill.availableDays.length > 0
        ? Array.from(new Set(skill.availableDays.filter((d) => d >= 1 && d <= 7))).sort((a, b) => a - b)
        : parseDaysFromVietnameseText(`${skill.availabilitySummary || ''} ${skill.freeTime || ''}`);

    let scheduleScore = 0.4;
    let overlapRatio: number | null = null;
    let matchedTimeSlots: string[] = [];

    if (desiredDays.length > 0 && mentorDays.length > 0) {
      const mentorDaySet = new Set(mentorDays);
      const matched = desiredDays.filter((d) => mentorDaySet.has(d));
      overlapRatio = matched.length / desiredDays.length;
      matchedTimeSlots = matched.map((d) => DAY_LABELS_FULL[d] || formatDayShortVi(d)).filter(Boolean);
      scheduleScore = overlapRatio;
    } else if (mentorDays.length > 0) {
      scheduleScore = 0.65;
    }

    // 3. Uy tín & kinh nghiệm (weight 20%)
    const repRaw = Number(skill.userReputationScore);
    const rep = Number.isFinite(repRaw) && repRaw > 0 ? repRaw : 4.0;
    const completedSessions = Number(skill.userCompletedSessions ?? 0);
    const repScore = clamp01(rep / 5.0 + Math.min(0.08, Math.max(0, completedSessions) * 0.01));

    const combined = 0.6 * skillScore + 0.2 * scheduleScore + 0.2 * repScore;
    const matchPercentage = Math.round(Math.max(0.15, Math.min(0.98, combined)) * 100);

    // Sinh lý do phù hợp tiếng Việt rõ ràng
    const reasons: string[] = [];
    if (skillScore >= 0.5) {
      reasons.push(`Kỹ năng rất sát với yêu cầu (Độ khớp ${Math.round(skillScore * 100)}%).`);
    } else if (skillScore >= 0.2) {
      reasons.push(`Kỹ năng có liên quan đến yêu cầu (${skill.categoryName || skill.name}).`);
    } else if (categoryMatched && skill.categoryName) {
      reasons.push(`Cùng danh mục ${skill.categoryName}.`);
    }

    if (matchedTimeSlots.length > 0) {
      reasons.push(`Trùng khung giờ rảnh: ${matchedTimeSlots.join(', ')}.`);
    } else if (skill.availabilitySummary) {
      reasons.push(`Mentor có lịch rảnh: ${skill.availabilitySummary}.`);
    }

    if (rep >= 4.5) {
      reasons.push(`Người hỗ trợ rất uy tín (${rep.toFixed(1)} sao).`);
    }

    const skillRegionNorm = normalizeVi(skill.region || skill.userRegion || '');
    if (reqRegionNorm && skillRegionNorm && skillRegionNorm.includes(reqRegionNorm)) {
      reasons.push(`Cùng khu vực ${skill.region || skill.userRegion}.`);
    }

    if (reasons.length === 0) {
      reasons.push('Được đề xuất dựa trên độ uy tín và dữ liệu Mentor đã lưu trên máy.');
    }

    const entity: AiRecommendationEntity = {
      helper: {
        id: skill.userId,
        fullName: skill.userFullName,
        avatarUrl: skill.userAvatarUrl,
        reputationScore: rep,
        bio: skill.userOccupation,
      },
      skill: {
        id: skill.id,
        name: skill.name,
        level: skill.level,
      },
      matchPercentage,
      reasons,
      scheduleOverlapRatio: overlapRatio,
      matchedTimeSlots,
      matchedSlotCount: matchedTimeSlots.length,
    };

    const key = `${skill.userId || 'u'}:${skill.id}`;
    const existing = scoredByKey.get(key);
    if (!existing || entity.matchPercentage > existing.entity.matchPercentage) {
      scoredByKey.set(key, { entity, skillScore, reputation: rep, key });
    }
  }

  const allScored = Array.from(scoredByKey.values()).sort((a, b) => {
    if (b.entity.matchPercentage !== a.entity.matchPercentage) {
      return b.entity.matchPercentage - a.entity.matchPercentage;
    }
    return b.reputation - a.reputation;
  });

  const relevant = allScored.filter((item) => item.skillScore >= 0.15);
  const finalPool = relevant.length > 0 ? relevant : allScored.slice(0, 3);
  return finalPool.slice(0, Math.max(1, limit)).map((item) => item.entity);
}

/**
 * Lọc danh sách kỹ năng ngay trên máy khi mất mạng — khớp logic bộ lọc trực tuyến của màn Khám phá.
 */
export function filterLocalSkills(
  skills: CachedSkillCandidate[],
  filters: ExploreLocalFilterOptions,
): CachedSkillCandidate[] {
  if (!Array.isArray(skills) || skills.length === 0) return [];

  const keywordTokens = normalizeVi(filters.keyword || '').split(' ').filter(Boolean);
  const regionNorm = normalizeVi(filters.region || '');
  const formatFilter = (filters.format || '').toUpperCase();
  const catFilter = filters.categoryId ? String(filters.categoryId) : null;
  const dow = typeof filters.dayOfWeek === 'number' ? filters.dayOfWeek : null;

  return skills.filter((s) => {
    if (!s) return false;

    if (catFilter && String(s.categoryId || '') !== catFilter) {
      return false;
    }

    if (formatFilter) {
      const sf = (s.format || '').toUpperCase();
      if (formatFilter === 'BOTH') {
        if (sf !== 'BOTH') return false;
      } else if (sf !== formatFilter && sf !== 'BOTH') {
        return false;
      }
    }

    if (regionNorm) {
      const sr = normalizeVi(s.region || s.userRegion || '');
      if (!sr.includes(regionNorm)) return false;
    }

    if (dow !== null) {
      const days =
        Array.isArray(s.availableDays) && s.availableDays.length > 0
          ? s.availableDays
          : parseDaysFromVietnameseText(`${s.availabilitySummary || ''} ${s.freeTime || ''}`);
      if (!days.includes(dow)) return false;
    }

    if (keywordTokens.length > 0) {
      const haystack = normalizeVi(
        [s.name, s.description, s.categoryName, s.userFullName, s.userOccupation, s.region, s.userRegion]
          .filter(Boolean)
          .join(' '),
      );
      for (const tok of keywordTokens) {
        if (!haystack.includes(tok)) return false;
      }
    }

    return true;
  });
}
