import {
  applyPrivacyBlur,
  buildRegionMapData,
  formatAvailableDays,
  normalizeRegionKey,
  resolveRegionCenter,
} from '../regionalMap';

describe('regionalMap utilities', () => {
  it('normalizes Vietnamese province names and resolves aliases', () => {
    expect(normalizeRegionKey('Đà Nẵng')).toBe('da nang');
    expect(normalizeRegionKey('TP. Hồ Chí Minh')).toBe('tp ho chi minh');
    expect(resolveRegionCenter('HCM')?.label).toBe('TP. Hồ Chí Minh');
    expect(resolveRegionCenter('Sài Gòn')?.key).toBe('tp ho chi minh');
    expect(resolveRegionCenter('Cần Thơ')?.label).toBe('Cần Thơ');
    expect(resolveRegionCenter('Huế')?.label).toBe('Huế');
    expect(resolveRegionCenter('Bà Rịa - Vũng Tàu')?.key).toBe('ba ria vung tau');
    expect(resolveRegionCenter('Bắc Kạn')?.key).toBe('bac kan');
    expect(resolveRegionCenter('Không xác định')).toBeNull();
  });

  it('applies deterministic ~0.4–1.1km privacy blur', () => {
    const base = { lat: 10.7769, lng: 106.7009 };
    const first = applyPrivacyBlur(base.lat, base.lng, 'user-a:skill-1');
    const repeated = applyPrivacyBlur(base.lat, base.lng, 'user-a:skill-1');
    const other = applyPrivacyBlur(base.lat, base.lng, 'user-b:skill-2');

    expect(first).toEqual(repeated);
    expect(first).not.toEqual(other);
    expect(first).not.toEqual(base);

    const dLatKm = (first.lat - base.lat) * 111.0;
    const dLngKm = (first.lng - base.lng) * 111.0 * Math.cos((base.lat * Math.PI) / 180);
    const distanceKm = Math.sqrt(dLatKm * dLatKm + dLngKm * dLngKm);
    expect(distanceKm).toBeGreaterThanOrEqual(0.35);
    expect(distanceKm).toBeLessThanOrEqual(1.2);
  });

  it('clusters skills by region, counts unique supporters, and tracks unmapped', () => {
    const data = buildRegionMapData([
      { id: 's1', name: 'ReactJS', userId: 'u1', userRegion: 'Đà Nẵng' },
      { id: 's2', name: 'NodeJS', userId: 'u1', userRegion: 'Đà Nẵng' },
      { id: 's3', name: 'IELTS', userId: 'u2', userRegion: 'Đà Nẵng' },
      { id: 's4', name: 'Figma', userId: 'u3', region: 'HCM' },
      { id: 's5', name: 'Unknown', userId: 'u4', region: 'Sao Hỏa' },
    ]);

    expect(data.unmappedCount).toBe(1);
    expect(data.pins).toHaveLength(4);
    expect(data.clusters).toHaveLength(2);
    expect(data.clusters[0].label).toBe('Đà Nẵng');
    expect(data.clusters[0].supporterCount).toBe(2);
    expect(data.clusters[0].count).toBe(3);
    expect(data.clusters[1].label).toBe('TP. Hồ Chí Minh');
    expect(data.clusters[1].supporterCount).toBe(1);
  });

  it('formats available ISO day numbers into concise Vietnamese labels', () => {
    expect(formatAvailableDays([7, 4, 2, 4])).toBe('T3, T5, CN');
    expect(formatAvailableDays([1, 6])).toBe('T2, T7');
    expect(formatAvailableDays([])).toBe('');
    expect(formatAvailableDays(undefined)).toBe('');
  });
});
