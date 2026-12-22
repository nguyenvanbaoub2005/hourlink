export interface RegionCenter {
  key: string;
  label: string;
  lat: number;
  lng: number;
}

export interface MappableSkillLike {
  id: string;
  name: string;
  region?: string | null;
  userId?: string;
  userFullName?: string;
  userAvatarUrl?: string;
  userReputationScore?: number;
  userCompletedSessions?: number;
  userRegion?: string | null;
  userOccupation?: string;
  format?: string;
  categoryName?: string;
  availableDays?: number[];
  availabilitySummary?: string | null;
}

export interface RegionPin<T extends MappableSkillLike = MappableSkillLike> {
  id: string;
  skill: T;
  regionKey: string;
  regionLabel: string;
  lat: number;
  lng: number;
}

export interface RegionCluster {
  key: string;
  label: string;
  lat: number;
  lng: number;
  count: number;
  supporterCount: number;
}

export interface RegionMapData<T extends MappableSkillLike = MappableSkillLike> {
  clusters: RegionCluster[];
  pins: RegionPin<T>[];
  mentorPins: RegionMentorPin<T>[];
  totalMentorCount: number;
  totalSkillCount: number;
  unmappedCount: number;
}

export interface RegionMentorPin<T extends MappableSkillLike = MappableSkillLike> {
  id: string;
  primarySkill: T;
  skills: T[];
  mentorName: string;
  avatarUrl?: string;
  reputationScore: number;
  completedSessions: number;
  regionKey: string;
  regionLabel: string;
  categoryColor: string;
  categoryName: string;
  availableDays: number[];
  availabilitySummary?: string | null;
  lat: number;
  lng: number;
}

export function getCategoryAccentColor(categoryName?: string | null): string {
  const lower = (categoryName ?? '').trim().toLocaleLowerCase('vi-VN');
  if (lower.includes('lập trình') || lower.includes('công nghệ')) return '#2563EB';
  if (lower.includes('ngôn ngữ')) return '#7C3AED';
  if (lower.includes('thiết kế')) return '#DB2777';
  if (lower.includes('kinh doanh') || lower.includes('tài chính')) return '#D97706';
  if (lower.includes('giáo dục')) return '#059669';
  if (lower.includes('sức khỏe') || lower.includes('thể thao')) return '#DC2626';
  if (lower.includes('nghệ thuật') || lower.includes('âm nhạc')) return '#4F46E5';
  if (lower.includes('ẩm thực') || lower.includes('nấu ăn')) return '#C2410C';
  if (lower.includes('khoa học')) return '#0F766E';
  return '#0D9488';
}

export const DAY_OF_WEEK_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: 'Mọi ngày', value: null },
  { label: 'T2', value: 1 },
  { label: 'T3', value: 2 },
  { label: 'T4', value: 3 },
  { label: 'T5', value: 4 },
  { label: 'T6', value: 5 },
  { label: 'T7', value: 6 },
  { label: 'CN', value: 7 },
];

export const VIETNAM_DEFAULT_CENTER = { lat: 15.8700, lng: 106.8500 };

// Tọa độ trung tâm 63 tỉnh/thành Việt Nam (WGS84)
const PROVINCE_CENTERS: RegionCenter[] = [
  { key: 'ha noi', label: 'Hà Nội', lat: 21.0285, lng: 105.8542 },
  { key: 'tp ho chi minh', label: 'TP. Hồ Chí Minh', lat: 10.7769, lng: 106.7009 },
  { key: 'da nang', label: 'Đà Nẵng', lat: 16.0544, lng: 108.2022 },
  { key: 'hai phong', label: 'Hải Phòng', lat: 20.8449, lng: 106.6881 },
  { key: 'can tho', label: 'Cần Thơ', lat: 10.0452, lng: 105.7469 },
  { key: 'an giang', label: 'An Giang', lat: 10.5216, lng: 105.1259 },
  { key: 'ba ria vung tau', label: 'Bà Rịa - Vũng Tàu', lat: 10.4114, lng: 107.1362 },
  { key: 'bac giang', label: 'Bắc Giang', lat: 21.2819, lng: 106.1975 },
  { key: 'bac kan', label: 'Bắc Kạn', lat: 22.1470, lng: 105.8348 },
  { key: 'bac lieu', label: 'Bạc Liêu', lat: 9.2940, lng: 105.7216 },
  { key: 'bac ninh', label: 'Bắc Ninh', lat: 21.1861, lng: 106.0763 },
  { key: 'ben tre', label: 'Bến Tre', lat: 10.2434, lng: 106.3756 },
  { key: 'binh dinh', label: 'Bình Định', lat: 13.7820, lng: 109.2197 },
  { key: 'binh duong', label: 'Bình Dương', lat: 10.9805, lng: 106.6519 },
  { key: 'binh phuoc', label: 'Bình Phước', lat: 11.7512, lng: 106.7235 },
  { key: 'binh thuan', label: 'Bình Thuận', lat: 10.9289, lng: 108.1021 },
  { key: 'ca mau', label: 'Cà Mau', lat: 9.1768, lng: 105.1524 },
  { key: 'cao bang', label: 'Cao Bằng', lat: 22.6666, lng: 106.2579 },
  { key: 'dak lak', label: 'Đắk Lắk', lat: 12.6667, lng: 108.0500 },
  { key: 'dak nong', label: 'Đắk Nông', lat: 12.0033, lng: 107.6907 },
  { key: 'dien bien', label: 'Điện Biên', lat: 21.3860, lng: 103.0230 },
  { key: 'dong nai', label: 'Đồng Nai', lat: 10.9453, lng: 106.8243 },
  { key: 'dong thap', label: 'Đồng Tháp', lat: 10.4596, lng: 105.6327 },
  { key: 'gia lai', label: 'Gia Lai', lat: 13.9833, lng: 108.0000 },
  { key: 'ha giang', label: 'Hà Giang', lat: 22.8233, lng: 104.9836 },
  { key: 'ha nam', label: 'Hà Nam', lat: 20.5411, lng: 105.9139 },
  { key: 'ha tinh', label: 'Hà Tĩnh', lat: 18.3428, lng: 105.9057 },
  { key: 'hai duong', label: 'Hải Dương', lat: 20.9373, lng: 106.3146 },
  { key: 'hau giang', label: 'Hậu Giang', lat: 9.7845, lng: 105.4701 },
  { key: 'hoa binh', label: 'Hòa Bình', lat: 20.8172, lng: 105.3376 },
  { key: 'hung yen', label: 'Hưng Yên', lat: 20.6464, lng: 106.0511 },
  { key: 'khanh hoa', label: 'Khánh Hòa', lat: 12.2388, lng: 109.1967 },
  { key: 'kien giang', label: 'Kiên Giang', lat: 10.0125, lng: 105.0809 },
  { key: 'kon tum', label: 'Kon Tum', lat: 14.3497, lng: 108.0005 },
  { key: 'lai chau', label: 'Lai Châu', lat: 22.3964, lng: 103.4582 },
  { key: 'lam dong', label: 'Lâm Đồng', lat: 11.9404, lng: 108.4583 },
  { key: 'lang son', label: 'Lạng Sơn', lat: 21.8537, lng: 106.7615 },
  { key: 'lao cai', label: 'Lào Cai', lat: 22.4856, lng: 103.9707 },
  { key: 'long an', label: 'Long An', lat: 10.5359, lng: 106.4137 },
  { key: 'nam dinh', label: 'Nam Định', lat: 20.4388, lng: 106.1621 },
  { key: 'nghe an', label: 'Nghệ An', lat: 18.6796, lng: 105.6813 },
  { key: 'ninh binh', label: 'Ninh Bình', lat: 20.2506, lng: 105.9745 },
  { key: 'ninh thuan', label: 'Ninh Thuận', lat: 11.5643, lng: 108.9886 },
  { key: 'phu tho', label: 'Phú Thọ', lat: 21.3227, lng: 105.4020 },
  { key: 'phu yen', label: 'Phú Yên', lat: 13.0955, lng: 109.3209 },
  { key: 'quang binh', label: 'Quảng Bình', lat: 17.4689, lng: 106.6223 },
  { key: 'quang nam', label: 'Quảng Nam', lat: 15.5736, lng: 108.4740 },
  { key: 'quang ngai', label: 'Quảng Ngãi', lat: 15.1214, lng: 108.8044 },
  { key: 'quang ninh', label: 'Quảng Ninh', lat: 20.9599, lng: 107.0425 },
  { key: 'quang tri', label: 'Quảng Trị', lat: 16.7504, lng: 107.2000 },
  { key: 'soc trang', label: 'Sóc Trăng', lat: 9.6025, lng: 105.9739 },
  { key: 'son la', label: 'Sơn La', lat: 21.3256, lng: 103.9188 },
  { key: 'tay ninh', label: 'Tây Ninh', lat: 11.3100, lng: 106.0983 },
  { key: 'thai binh', label: 'Thái Bình', lat: 20.4463, lng: 106.3366 },
  { key: 'thai nguyen', label: 'Thái Nguyên', lat: 21.5942, lng: 105.8482 },
  { key: 'thanh hoa', label: 'Thanh Hóa', lat: 19.8067, lng: 105.7852 },
  { key: 'thua thien hue', label: 'Huế', lat: 16.4637, lng: 107.5909 },
  { key: 'tien giang', label: 'Tiền Giang', lat: 10.3600, lng: 106.3600 },
  { key: 'tra vinh', label: 'Trà Vinh', lat: 9.9477, lng: 106.3423 },
  { key: 'tuyen quang', label: 'Tuyên Quang', lat: 21.8233, lng: 105.2142 },
  { key: 'vinh long', label: 'Vĩnh Long', lat: 10.2537, lng: 105.9722 },
  { key: 'vinh phuc', label: 'Vĩnh Phúc', lat: 21.3089, lng: 105.6049 },
  { key: 'yen bai', label: 'Yên Bái', lat: 21.7168, lng: 104.8986 },
];

const ALIAS_MAP: Array<[string, string]> = [
  ['tphcm', 'tp ho chi minh'],
  ['tp hcm', 'tp ho chi minh'],
  ['ho chi minh', 'tp ho chi minh'],
  ['sai gon', 'tp ho chi minh'],
  ['saigon', 'tp ho chi minh'],
  ['hcm', 'tp ho chi minh'],
  ['hn', 'ha noi'],
  ['hanoi', 'ha noi'],
  ['hue', 'thua thien hue'],
  ['vung tau', 'ba ria vung tau'],
  ['ba ria', 'ba ria vung tau'],
  ['nha trang', 'khanh hoa'],
  ['da lat', 'lam dong'],
  ['dalat', 'lam dong'],
  ['quy nhon', 'binh dinh'],
  ['bien hoa', 'dong nai'],
  ['thu dau mot', 'binh duong'],
  ['buon ma thuot', 'dak lak'],
  ['ha long', 'quang ninh'],
  ['vinh', 'nghe an'],
  ['phan thiet', 'binh thuan'],
  ['my tho', 'tien giang'],
  ['rach gia', 'kien giang'],
  ['phu quoc', 'kien giang'],
  ['long xuyen', 'an giang'],
  ['cao lanh', 'dong thap'],
  ['tam ky', 'quang nam'],
  ['hoi an', 'quang nam'],
  ['tuy hoa', 'phu yen'],
  ['dong hoi', 'quang binh'],
  ['viet tri', 'phu tho'],
  ['bac can', 'bac kan'],
  ['dac lac', 'dak lak'],
  ['dac nong', 'dak nong'],
];

const CENTER_BY_KEY = new Map<string, RegionCenter>(
  PROVINCE_CENTERS.map((center) => [center.key, center])
);

export function normalizeRegionKey(text?: string | null): string {
  if (!text) return '';
  return text
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveRegionCenter(regionText?: string | null): RegionCenter | null {
  const norm = normalizeRegionKey(regionText);
  if (!norm) return null;

  const exact = CENTER_BY_KEY.get(norm);
  if (exact) return exact;

  for (const [alias, targetKey] of ALIAS_MAP) {
    if (norm === alias || new RegExp(`\\b${alias}\\b`).test(norm)) {
      return CENTER_BY_KEY.get(targetKey) ?? null;
    }
  }

  // Khớp chuỗi chứa tên tỉnh thành (ưu tiên key dài hơn để tránh bắt nhầm)
  const sorted = [...PROVINCE_CENTERS].sort((a, b) => b.key.length - a.key.length);
  for (const center of sorted) {
    if (norm.includes(center.key)) {
      return center;
    }
  }

  return null;
}

function stableHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Làm mờ tọa độ tất định ~0.4–1.1km quanh tâm tỉnh/thành theo seedId
 * để bảo vệ quyền riêng tư và không chồng khít các ghim lên nhau.
 */
export function applyPrivacyBlur(
  lat: number,
  lng: number,
  seedId: string
): { lat: number; lng: number } {
  const h1 = stableHash(`${seedId}:angle`);
  const h2 = stableHash(`${seedId}:radius`);
  const angle = ((h1 % 3600) / 3600) * Math.PI * 2;
  const radiusKm = 0.4 + ((h2 % 700) / 700) * 0.7; // 0.4km .. 1.1km
  const dLat = (radiusKm / 111.0) * Math.sin(angle);
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLng = (radiusKm / (111.0 * cosLat)) * Math.cos(angle);
  return {
    lat: Number((lat + dLat).toFixed(5)),
    lng: Number((lng + dLng).toFixed(5)),
  };
}

/**
 * Trải các ghim mentor trong cùng 1 tỉnh/thành theo vòng xoắn góc vàng tất định
 * (bán kính ~0.55–2.0km quanh tâm thành phố) để bảo vệ quyền riêng tư và chống chồng ghim.
 */
export function spreadMentorCoordinate(
  lat: number,
  lng: number,
  index: number,
  totalInCity: number,
  seedId: string
): { lat: number; lng: number } {
  if (totalInCity <= 1) {
    return applyPrivacyBlur(lat, lng, seedId);
  }
  const baseAngle = ((stableHash(`${seedId}:city`) % 3600) / 3600) * Math.PI * 2;
  const goldenAngle = 2.399963229728653;
  const angle = baseAngle + index * goldenAngle;
  const radiusKm = Math.min(2.0, 0.55 + Math.sqrt(index) * 0.52);
  const dLat = (radiusKm / 111.0) * Math.sin(angle);
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLng = (radiusKm / (111.0 * cosLat)) * Math.cos(angle);
  return {
    lat: Number((lat + dLat).toFixed(5)),
    lng: Number((lng + dLng).toFixed(5)),
  };
}

export function buildRegionMapData<T extends MappableSkillLike>(skills: T[]): RegionMapData<T> {
  const clusterMap = new Map<string, { center: RegionCenter; count: number; supporters: Set<string> }>();
  const pins: RegionPin<T>[] = [];
  const mentorGroups = new Map<
    string,
    {
      id: string;
      center: RegionCenter;
      skills: T[];
    }
  >();
  let unmappedCount = 0;

  for (const skill of skills) {
    const center = resolveRegionCenter(skill.userRegion || skill.region);
    if (!center) {
      unmappedCount += 1;
      continue;
    }

    const seed = `${skill.userId || skill.id}:${skill.id}`;
    const blurred = applyPrivacyBlur(center.lat, center.lng, seed);
    pins.push({
      id: skill.id,
      skill,
      regionKey: center.key,
      regionLabel: center.label,
      lat: blurred.lat,
      lng: blurred.lng,
    });

    const supporterKey = skill.userId || skill.id;
    const mentorGroup = mentorGroups.get(supporterKey);
    if (mentorGroup) {
      mentorGroup.skills.push(skill);
    } else {
      mentorGroups.set(supporterKey, {
        id: supporterKey,
        center,
        skills: [skill],
      });
    }

    const existing = clusterMap.get(center.key);
    if (existing) {
      existing.count += 1;
      existing.supporters.add(supporterKey);
    } else {
      clusterMap.set(center.key, {
        center,
        count: 1,
        supporters: new Set([supporterKey]),
      });
    }
  }

  // Nhóm mentor theo tỉnh/thành để trải tọa độ đều, tránh chồng ghim
  const groupsByCity = new Map<string, Array<{ id: string; center: RegionCenter; skills: T[] }>>();
  for (const group of mentorGroups.values()) {
    const list = groupsByCity.get(group.center.key);
    if (list) {
      list.push(group);
    } else {
      groupsByCity.set(group.center.key, [group]);
    }
  }

  const mentorPins: RegionMentorPin<T>[] = [];
  for (const [cityKey, cityGroups] of groupsByCity.entries()) {
    cityGroups.sort((a, b) => a.id.localeCompare(b.id));
    const totalInCity = cityGroups.length;
    cityGroups.forEach((group, idx) => {
      const primary = group.skills[0];
      const coord = spreadMentorCoordinate(
        group.center.lat,
        group.center.lng,
        idx,
        totalInCity,
        totalInCity === 1 ? group.id : cityKey
      );
      const mergedDays = Array.from(
        new Set(
          group.skills.flatMap((s) => (Array.isArray(s.availableDays) ? s.availableDays : []))
        )
      ).sort((a, b) => a - b);

      mentorPins.push({
        id: group.id,
        primarySkill: primary,
        skills: group.skills,
        mentorName: primary.userFullName || 'Thành viên HourLink',
        avatarUrl: primary.userAvatarUrl,
        reputationScore: Number(primary.userReputationScore ?? 0),
        completedSessions: Number(primary.userCompletedSessions ?? 0),
        regionKey: group.center.key,
        regionLabel: group.center.label,
        categoryColor: getCategoryAccentColor(primary.categoryName),
        categoryName: primary.categoryName || 'Khác',
        availableDays: mergedDays,
        availabilitySummary: primary.availabilitySummary ?? null,
        lat: coord.lat,
        lng: coord.lng,
      });
    });
  }

  const clusters: RegionCluster[] = Array.from(clusterMap.values())
    .map((entry) => ({
      key: entry.center.key,
      label: entry.center.label,
      lat: entry.center.lat,
      lng: entry.center.lng,
      count: entry.count,
      supporterCount: entry.supporters.size,
    }))
    .sort((a, b) => {
      if (b.supporterCount !== a.supporterCount) return b.supporterCount - a.supporterCount;
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label, 'vi');
    });

  return {
    clusters,
    pins,
    mentorPins,
    totalMentorCount: mentorPins.length,
    totalSkillCount: pins.length,
    unmappedCount,
  };
}

export function formatAvailableDays(days?: number[] | null): string {
  if (!Array.isArray(days) || days.length === 0) return '';
  const unique = Array.from(new Set(days.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))).sort((a, b) => a - b);
  return unique.map((d) => (d === 7 ? 'CN' : `T${d + 1}`)).join(', ');
}

export type ExploreSortBy = 'default' | 'reputation_desc' | 'sessions_desc';

export const EXPLORE_SORT_OPTIONS: Array<{ value: ExploreSortBy; label: string }> = [
  { value: 'default', label: 'Mặc định' },
  { value: 'reputation_desc', label: 'Uy tín cao nhất' },
  { value: 'sessions_desc', label: 'Nhiều buổi nhất' },
];

export function sortExploreSkills<T extends MappableSkillLike>(
  skills: T[],
  sortBy: ExploreSortBy
): T[] {
  const copy = [...skills];
  if (sortBy === 'reputation_desc') {
    return copy.sort((a, b) => {
      const repDiff = (b.userReputationScore ?? 0) - (a.userReputationScore ?? 0);
      if (repDiff !== 0) return repDiff;
      return (b.userCompletedSessions ?? 0) - (a.userCompletedSessions ?? 0);
    });
  }
  if (sortBy === 'sessions_desc') {
    return copy.sort((a, b) => {
      const sesDiff = (b.userCompletedSessions ?? 0) - (a.userCompletedSessions ?? 0);
      if (sesDiff !== 0) return sesDiff;
      return (b.userReputationScore ?? 0) - (a.userReputationScore ?? 0);
    });
  }
  return copy;
}

export function countActiveExploreFilters(filters: {
  format?: string | null;
  dayOfWeek?: number | null;
  region?: string | null;
  sortBy?: ExploreSortBy;
}): number {
  let count = 0;
  if (filters.format) count += 1;
  if (filters.dayOfWeek !== null && filters.dayOfWeek !== undefined) count += 1;
  if (filters.region && filters.region.trim().length > 0) count += 1;
  if (filters.sortBy && filters.sortBy !== 'default') count += 1;
  return count;
}
