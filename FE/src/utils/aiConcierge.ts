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
