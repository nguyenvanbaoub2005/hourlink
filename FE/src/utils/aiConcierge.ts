export type AiActionCardType =
  | 'APPOINTMENT'
  | 'ASSIGNMENT'
  | 'MENTOR'
  | 'WALLET'
  | 'ANALYTICS'
  | 'AVAILABILITY'
  | 'EXPLORE'
  | 'POST';

export interface AiActionCard {
  type: AiActionCardType | string;
  label: string;
  subtitle?: string | null;
  route: string;
  params?: Record<string, string> | null;
}

export interface ActionCardVisual {
  icon:
    | 'calendar-outline'
    | 'document-text-outline'
    | 'person-add-outline'
    | 'wallet-outline'
    | 'stats-chart-outline'
    | 'time-outline'
    | 'compass-outline'
    | 'add-circle-outline'
    | 'arrow-forward-circle-outline';
  color: string;
  lightBg: string;
  darkBg: string;
}

const MAX_ACTION_CARDS = 3;

export function parseAiActionCards(raw: string): AiActionCard[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cards: AiActionCard[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const label = typeof obj.label === 'string' ? obj.label.trim() : '';
      const route = typeof obj.route === 'string' ? obj.route.trim() : '';
      if (!label || !route.startsWith('/') || route.startsWith('//')) continue;

      const type = typeof obj.type === 'string' && obj.type.trim() ? obj.type.trim().toUpperCase() : 'EXPLORE';
      const subtitle =
        typeof obj.subtitle === 'string' && obj.subtitle.trim() ? obj.subtitle.trim() : undefined;

      let params: Record<string, string> | undefined;
      if (obj.params && typeof obj.params === 'object' && !Array.isArray(obj.params)) {
        const sanitized: Record<string, string> = {};
        for (const [k, v] of Object.entries(obj.params as Record<string, unknown>)) {
          if (typeof v === 'string' && v.trim()) {
            sanitized[k] = v;
          }
        }
        if (Object.keys(sanitized).length > 0) {
          params = sanitized;
        }
      }

      cards.push({ type, label, subtitle, route, params });
      if (cards.length >= MAX_ACTION_CARDS) break;
    }
    return cards;
  } catch {
    return [];
  }
}

export function getActionCardVisual(type: string): ActionCardVisual {
  switch (type.toUpperCase()) {
    case 'APPOINTMENT':
      return {
        icon: 'calendar-outline',
        color: '#0284C7',
        lightBg: '#E0F2FE',
        darkBg: 'rgba(2, 132, 199, 0.22)',
      };
    case 'ASSIGNMENT':
      return {
        icon: 'document-text-outline',
        color: '#2563EB',
        lightBg: '#DBEAFE',
        darkBg: 'rgba(37, 99, 235, 0.22)',
      };
    case 'MENTOR':
      return {
        icon: 'person-add-outline',
        color: '#0D9488',
        lightBg: '#CCFBF1',
        darkBg: 'rgba(13, 148, 136, 0.22)',
      };
    case 'WALLET':
      return {
        icon: 'wallet-outline',
        color: '#D97706',
        lightBg: '#FEF3C7',
        darkBg: 'rgba(217, 119, 6, 0.22)',
      };
    case 'ANALYTICS':
      return {
        icon: 'stats-chart-outline',
        color: '#7C3AED',
        lightBg: '#EDE9FE',
        darkBg: 'rgba(124, 58, 237, 0.22)',
      };
    case 'AVAILABILITY':
      return {
        icon: 'time-outline',
        color: '#059669',
        lightBg: '#D1FAE5',
        darkBg: 'rgba(5, 150, 105, 0.22)',
      };
    case 'POST':
      return {
        icon: 'add-circle-outline',
        color: '#EA580C',
        lightBg: '#FFEDD5',
        darkBg: 'rgba(234, 88, 12, 0.22)',
      };
    case 'EXPLORE':
      return {
        icon: 'compass-outline',
        color: '#0891B2',
        lightBg: '#CFFAFE',
        darkBg: 'rgba(8, 145, 178, 0.22)',
      };
    default:
      return {
        icon: 'arrow-forward-circle-outline',
        color: '#0D9488',
        lightBg: '#CCFBF1',
        darkBg: 'rgba(13, 148, 136, 0.22)',
      };
  }
}

export interface InlineTextSegment {
  text: string;
  bold?: boolean;
  code?: boolean;
}

export interface FormattedBlock {
  type: 'paragraph' | 'bullet';
  segments: InlineTextSegment[];
}

export function extractTokenText(rawData: string): string {
  if (!rawData) return '';
  if (rawData.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(rawData);
      if (parsed && typeof parsed === 'object' && 'text' in parsed) {
        const text = (parsed as { text?: unknown }).text;
        if (typeof text === 'string') return text;
      }
    } catch {
      return rawData;
    }
  }
  return rawData;
}

export function parseInlineMarkdown(line: string): InlineTextSegment[] {
  if (!line) return [];
  // Strip unmatched trailing ** mid-stream so users never see raw ** while streaming
  let working = line;
  const segments: InlineTextSegment[] = [];
  const pattern = /(\*\*([^*]+?)\*\*|`([^`]+?)`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(working)) !== null) {
    if (match.index > lastIndex) {
      const plain = working.slice(lastIndex, match.index).replace(/\*\*/g, '');
      if (plain) segments.push({ text: plain });
    }
    if (match[2] !== undefined) {
      segments.push({ text: match[2], bold: true });
    } else if (match[3] !== undefined) {
      segments.push({ text: match[3], code: true });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < working.length) {
    const tail = working.slice(lastIndex).replace(/\*\*/g, '');
    if (tail) segments.push({ text: tail });
  }
  return segments;
}

export function parseAiMessageBlocks(content: string): FormattedBlock[] {
  if (!content) return [];
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: FormattedBlock[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: 'paragraph',
        segments: parseInlineMarkdown(headingMatch[1]).map((seg) => ({ ...seg, bold: true })),
      });
      continue;
    }

    const bulletMatch = /^\s*([-*•])\s+(.+)$/.exec(rawLine);
    if (bulletMatch) {
      blocks.push({
        type: 'bullet',
        segments: parseInlineMarkdown(bulletMatch[2]),
      });
      continue;
    }

    blocks.push({
      type: 'paragraph',
      segments: parseInlineMarkdown(rawLine),
    });
  }
  return blocks;
}

export function clampBubblePosition(
  x: number,
  y: number,
  screenW: number,
  screenH: number,
  bubbleSize = 56,
): { x: number; y: number } {
  const minX = 12;
  const maxX = Math.max(minX, screenW - bubbleSize - 12);
  const minY = 64;
  const maxY = Math.max(minY, screenH - bubbleSize - 78);
  return {
    x: Math.min(Math.max(x, minX), maxX),
    y: Math.min(Math.max(y, minY), maxY),
  };
}

export function snapBubbleToEdge(
  x: number,
  y: number,
  screenW: number,
  screenH: number,
  bubbleSize = 56,
): { x: number; y: number } {
  const clamped = clampBubblePosition(x, y, screenW, screenH, bubbleSize);
  const minX = 12;
  const maxX = Math.max(minX, screenW - bubbleSize - 12);
  const centerX = clamped.x + bubbleSize / 2;
  return {
    x: centerX < screenW / 2 ? minX : maxX,
    y: clamped.y,
  };
}

export function shouldShowFloatingAiBubble(
  isAuthenticated: boolean,
  segments: readonly string[],
): boolean {
  if (!isAuthenticated) return false;
  const s0 = String(segments[0] ?? '');
  const s1 = String(segments[1] ?? '');

  if (!s0 || s0 === '(auth)' || s0 === 'legal') return false;
  if (s0 === 'profile' && s1 === 'ai-assistant') return false;
  if (s0 === '(tabs)' && s1 === 'post') return false;
  if (s0 === 'chat' && s1 === '[id]') return false;
  if (s0 === 'appointment' && (s1 === 'qr' || s1 === 'otp')) return false;
  return true;
}

export function buildActionNavigationTarget(
  card: AiActionCard,
): { pathname: string; params?: Record<string, string> } | null {
  const route = card?.route?.trim() ?? '';
  if (!route.startsWith('/') || route.startsWith('//')) {
    return null;
  }
  if (card.params && Object.keys(card.params).length > 0) {
    return { pathname: route, params: card.params };
  }
  return { pathname: route };
}
