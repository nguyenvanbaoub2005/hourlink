import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme';
import Avatar from '@components/Avatar';
import { Radius, Spacing } from '@constants/Colors';
import {
  buildRegionMapData,
  formatAvailableDays,
  normalizeRegionKey,
  resolveRegionCenter,
  VIETNAM_DEFAULT_CENTER,
  type MappableSkillLike,
} from '@utils/regionalMap';

export interface ExploreRegionMapProps<T extends MappableSkillLike = MappableSkillLike> {
  skills: T[];
  selectedRegion: string;
  onSelectRegion: (region: string) => void;
  onSelectSkill: (skill: T) => void;
}

function escapeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function buildLeafletHtml(
  pins: Array<{ id: string; lat: number; lng: number; title: string; subtitle: string; region: string }>,
  selectedId: string | null,
  focusCenter: { lat: number; lng: number; zoom: number },
  isDark: boolean,
): string {
  const safePins = escapeJsonForScript(pins);
  const safeSelected = escapeJsonForScript(selectedId);
  const safeCenter = escapeJsonForScript(focusCenter);
  const tileFilter = isDark
    ? 'filter: invert(100%) hue-rotate(180deg) brightness(92%) contrast(88%);'
    : '';
  const bg = isDark ? '#0f172a' : '#e2e8f0';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${bg}; font-family: system-ui, -apple-system, sans-serif; }
    .leaflet-tile-pane { ${tileFilter} }
    .hl-pin {
      width: 28px; height: 28px; border-radius: 50%;
      background: #0d9488; border: 3px solid #ffffff;
      box-shadow: 0 3px 10px rgba(0,0,0,0.28);
      display: flex; align-items: center; justify-content: center;
      color: #fff; font-size: 12px; font-weight: 800;
      transition: transform 0.15s ease;
    }
    .hl-pin.active {
      background: #0f766e; border-color: #fde047;
      transform: scale(1.22);
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function() {
      var pins = ${safePins};
      var selectedId = ${safeSelected};
      var center = ${safeCenter};
      var map = L.map('map', { zoomControl: true }).setView([center.lat, center.lng], center.zoom);

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 16
      }).addTo(map);

      var bounds = [];
      pins.forEach(function(p) {
        var isSelected = p.id === selectedId;
        var icon = L.divIcon({
          className: '',
          html: '<div class="hl-pin' + (isSelected ? ' active' : '') + '">•</div>',
          iconSize: [28, 28],
          iconAnchor: [14, 14]
        });
        var marker = L.marker([p.lat, p.lng], { icon: icon }).addTo(map);
        if (isSelected) {
          L.circle([p.lat, p.lng], {
            radius: 1000,
            color: '#0d9488',
            fillColor: '#14b8a6',
            fillOpacity: 0.18,
            weight: 1.5
          }).addTo(map);
        }
        marker.on('click', function() {
          window.parent.postMessage({ type: 'HOURLINK_EXPLORE_MAP_SELECT', skillId: p.id }, '*');
        });
        marker.bindTooltip(p.title + ' · ' + p.region, { direction: 'top', offset: [0, -10] });
        bounds.push([p.lat, p.lng]);
      });

      if (bounds.length > 1 && center.zoom <= 6) {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
      }
    })();
  </script>
</body>
</html>`;
}

/**
 * Bản đồ Khu vực cho nền tảng Web (Leaflet/OpenStreetMap qua iframe).
 * Tuyệt đối không import `react-native-maps` trên Web.
 */
export default function ExploreRegionMap<T extends MappableSkillLike>({
  skills,
  selectedRegion,
  onSelectRegion,
  onSelectSkill,
}: ExploreRegionMapProps<T>) {
  const { colors, isDark } = useTheme();
  const mapData = useMemo(() => buildRegionMapData(skills), [skills]);
  const [selectedPinId, setSelectedPinId] = useState<string | null>(null);

  useEffect(() => {
    if (mapData.pins.length === 0) {
      setSelectedPinId(null);
      return;
    }
    if (!selectedPinId || !mapData.pins.some((p) => p.id === selectedPinId)) {
      setSelectedPinId(mapData.pins[0].id);
    }
  }, [mapData.pins, selectedPinId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      const payload = event.data;
      if (payload && payload.type === 'HOURLINK_EXPLORE_MAP_SELECT' && typeof payload.skillId === 'string') {
        setSelectedPinId(payload.skillId);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const selectedPin = useMemo(
    () => mapData.pins.find((p) => p.id === selectedPinId) ?? mapData.pins[0] ?? null,
    [mapData.pins, selectedPinId]
  );

  const focusCenter = useMemo(() => {
    if (selectedRegion.trim()) {
      const resolved = resolveRegionCenter(selectedRegion);
      if (resolved) return { lat: resolved.lat, lng: resolved.lng, zoom: 12 };
    }
    if (mapData.clusters.length === 1) {
      return { lat: mapData.clusters[0].lat, lng: mapData.clusters[0].lng, zoom: 12 };
    }
    return { lat: VIETNAM_DEFAULT_CENTER.lat, lng: VIETNAM_DEFAULT_CENTER.lng, zoom: 6 };
  }, [selectedRegion, mapData.clusters]);

  const iframeSrcDoc = useMemo(() => {
    const pinPayload = mapData.pins.map((p) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      title: p.skill.userFullName || 'Thành viên',
      subtitle: p.skill.name,
      region: p.regionLabel,
    }));
    return buildLeafletHtml(pinPayload, selectedPin?.id ?? null, focusCenter, isDark);
  }, [mapData.pins, selectedPin?.id, focusCenter, isDark]);

  if (mapData.pins.length === 0) {
    return (
      <View style={[styles.emptyCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
        <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceVariant }]}>
          <Ionicons name="map-outline" size={34} color={colors.textMuted} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
          Chưa có ghim khu vực khớp bộ lọc
        </Text>
        <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant }]}>
          Các kỹ năng hiện tại chưa cập nhật tỉnh/thành hợp lệ hoặc không khớp bộ lọc. Bạn có thể chuyển sang chế độ Danh sách để xem đầy đủ.
        </Text>
      </View>
    );
  }

  const normalizedSelectedRegion = normalizeRegionKey(selectedRegion);
  const activeDayText = formatAvailableDays(selectedPin?.skill.availableDays);

  return (
    <View style={styles.container}>
      {mapData.clusters.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.clusterRow}>
          <TouchableOpacity
            style={[
              styles.clusterChip,
              {
                backgroundColor: !selectedRegion ? colors.primary : colors.surfaceCard,
                borderColor: !selectedRegion ? colors.primary : colors.outline,
              },
            ]}
            onPress={() => onSelectRegion('')}
          >
            <Text style={[styles.clusterChipText, { color: !selectedRegion ? colors.onPrimary : colors.onSurface }]}>
              Tất cả ({mapData.pins.length})
            </Text>
          </TouchableOpacity>
          {mapData.clusters.map((cluster) => {
            const active =
              Boolean(normalizedSelectedRegion) &&
              (cluster.key === normalizedSelectedRegion ||
                cluster.key.includes(normalizedSelectedRegion) ||
                normalizeRegionKey(cluster.label) === normalizedSelectedRegion);
            return (
              <TouchableOpacity
                key={cluster.key}
                style={[
                  styles.clusterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceCard,
                    borderColor: active ? colors.primary : colors.outline,
                  },
                ]}
                onPress={() => onSelectRegion(active ? '' : cluster.label)}
              >
                <Ionicons
                  name="location"
                  size={12}
                  color={active ? colors.onPrimary : colors.primary}
                />
                <Text style={[styles.clusterChipText, { color: active ? colors.onPrimary : colors.onSurface }]}>
                  {cluster.label} ({cluster.supporterCount})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <View style={[styles.mapFrameWrap, { borderColor: colors.outline, backgroundColor: colors.surfaceCard }]}>
        {React.createElement('iframe' as any, {
          key: `${isDark ? 'd' : 'l'}-${selectedRegion}-${selectedPin?.id ?? 'none'}-${mapData.pins.length}`,
          title: 'Bản đồ khu vực người hỗ trợ',
          srcDoc: iframeSrcDoc,
          sandbox: 'allow-scripts allow-same-origin',
          style: { width: '100%', height: '100%', border: '0', display: 'block' },
        })}

        <View
          style={[
            styles.privacyBadge,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.92)',
              borderColor: colors.outline,
            },
          ]}
        >
          <Ionicons name="shield-checkmark-outline" size={13} color={colors.primary} />
          <Text style={[styles.privacyText, { color: colors.onSurface }]}>
            Vị trí làm mờ ~1km theo khu vực để bảo vệ quyền riêng tư
          </Text>
        </View>
      </View>

      {selectedPin && (
        <View style={[styles.previewCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
          <View style={styles.previewHeader}>
            <Avatar
              uri={selectedPin.skill.userAvatarUrl}
              name={selectedPin.skill.userFullName || 'Thành viên'}
              size={44}
            />
            <View style={styles.previewInfo}>
              <Text style={[styles.previewName, { color: colors.onSurface }]} numberOfLines={1}>
                {selectedPin.skill.userFullName || 'Thành viên HourLink'}
              </Text>
              <Text style={[styles.previewSkill, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                {selectedPin.skill.name}
              </Text>
              <View style={styles.previewMeta}>
                <Ionicons name="star" size={13} color="#F59E0B" />
                <Text style={[styles.previewMetaText, { color: colors.onSurface }]}>
                  {selectedPin.skill.userReputationScore
                    ? selectedPin.skill.userReputationScore.toFixed(1)
                    : '0.0'}
                </Text>
                <Text style={[styles.previewDot, { color: colors.textMuted }]}>•</Text>
                <Ionicons name="location-outline" size={13} color={colors.onSurfaceVariant} />
                <Text style={[styles.previewMetaText, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                  {selectedPin.regionLabel}
                </Text>
              </View>
            </View>
          </View>

          {activeDayText ? (
            <View
              style={[
                styles.scheduleChip,
                {
                  backgroundColor: isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5',
                  borderColor: isDark ? 'rgba(52,211,153,0.35)' : '#A7F3D0',
                },
              ]}
            >
              <Ionicons name="calendar-outline" size={13} color={isDark ? '#6EE7B7' : '#047857'} />
              <Text style={[styles.scheduleChipText, { color: isDark ? '#A7F3D0' : '#065F46' }]}>
                Lịch rảnh: {activeDayText}
              </Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.connectBtn, { backgroundColor: colors.primary }]}
            activeOpacity={0.82}
            onPress={() => onSelectSkill(selectedPin.skill)}
          >
            <Text style={[styles.connectBtnText, { color: colors.onPrimary }]}>
              Xem hồ sơ & Kết nối
            </Text>
            <Ionicons name="arrow-forward" size={16} color={colors.onPrimary} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: Spacing.md, gap: 10 },
  clusterRow: { gap: 8, paddingVertical: 2 },
  clusterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  clusterChipText: { fontSize: 12, fontWeight: '600' },
  mapFrameWrap: {
    height: 360,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  privacyBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  privacyText: { fontSize: 11, fontWeight: '600', flex: 1 },
  previewCard: {
    borderRadius: Radius.xl,
    padding: Spacing.md,
    borderWidth: 1,
    gap: 10,
  },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  previewInfo: { flex: 1 },
  previewName: { fontSize: 15, fontWeight: '700' },
  previewSkill: { fontSize: 13, marginTop: 2 },
  previewMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  previewMetaText: { fontSize: 12, fontWeight: '600' },
  previewDot: { fontSize: 12, marginHorizontal: 2 },
  scheduleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  scheduleChipText: { fontSize: 12, fontWeight: '600' },
  connectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: Radius.lg,
  },
  connectBtnText: { fontSize: 14, fontWeight: '700' },
  emptyCard: {
    marginHorizontal: Spacing.md,
    padding: 28,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', textAlign: 'center', marginBottom: 6 },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
