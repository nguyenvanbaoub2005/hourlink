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
  onInviteSkill?: (skill: T) => void;
}

interface LeafletMentorPinPayload {
  id: string;
  lat: number;
  lng: number;
  name: string;
  initial: string;
  avatarUrl: string;
  rating: string;
  skillCount: number;
  primarySkill: string;
  categoryColor: string;
  hasSchedule: boolean;
  region: string;
}

function escapeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function safeAvatarUrl(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed) || /^data:image\//i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function buildLeafletHtml(
  pins: LeafletMentorPinPayload[],
  selectedId: string | null,
  focusCenter: { lat: number; lng: number; zoom: number },
  isDark: boolean,
): string {
  const safePins = escapeJsonForScript(pins);
  const safeSelected = escapeJsonForScript(selectedId);
  const safeCenter = escapeJsonForScript(focusCenter);
  const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const tileFilter = isDark
    ? 'filter: invert(100%) hue-rotate(180deg) saturate(0.6) brightness(0.88) contrast(0.92);'
    : 'filter: saturate(0.55) brightness(1.04) contrast(0.92);';
  const bg = isDark ? '#0f172a' : '#f1f5f9';
  const badgeBg = isDark ? '#1e293b' : '#0f172a';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: ${bg}; font-family: system-ui, -apple-system, BlinkMacSystemFont, sans-serif; }
    .leaflet-tile-pane { ${tileFilter} }
    .leaflet-control-zoom { border: 1px solid ${isDark ? '#334155' : '#e2e8f0'} !important; border-radius: 12px !important; overflow: hidden; box-shadow: 0 4px 12px rgba(0,0,0,0.12) !important; }
    .leaflet-control-zoom a { background: ${isDark ? '#1e293b' : '#ffffff'} !important; color: ${isDark ? '#e2e8f0' : '#0f172a'} !important; border-color: ${isDark ? '#334155' : '#e2e8f0'} !important; }
    .hl-pin-wrap { position: relative; width: 52px; height: 56px; display: flex; flex-direction: column; align-items: center; cursor: pointer; transition: transform 0.16s ease; }
    .hl-pin-wrap.active { transform: scale(1.16) translateY(-3px); z-index: 999 !important; }
    .hl-avatar-ring {
      position: relative; width: 40px; height: 40px; border-radius: 50%;
      border: 3px solid var(--cat-color, #0d9488);
      background: var(--cat-color, #0d9488);
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.28);
      overflow: hidden; display: flex; align-items: center; justify-content: center;
    }
    .hl-pin-wrap.active .hl-avatar-ring {
      box-shadow: 0 0 0 3px rgba(250, 204, 21, 0.9), 0 8px 18px rgba(13, 148, 136, 0.45);
    }
    .hl-avatar-ring img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .hl-avatar-initial { color: #ffffff; font-size: 16px; font-weight: 800; line-height: 1; display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; }
    .hl-avail-dot {
      position: absolute; top: 0; right: 5px; width: 12px; height: 12px;
      border-radius: 50%; background: #10b981; border: 2px solid #ffffff;
      box-shadow: 0 1px 4px rgba(0,0,0,0.28);
    }
    .hl-skill-pill {
      margin-top: -7px; z-index: 2;
      padding: 1.5px 6px; border-radius: 999px;
      background: ${badgeBg}; color: #f8fafc;
      font-size: 10px; font-weight: 800; letter-spacing: 0.1px;
      border: 1.5px solid #ffffff;
      box-shadow: 0 2px 6px rgba(0,0,0,0.22);
      white-space: nowrap;
    }
    .hl-pin-wrap.active .hl-skill-pill { background: #0d9488; }
    .leaflet-tooltip.hl-tooltip {
      background: ${isDark ? '#1e293b' : '#0f172a'}; color: #f8fafc;
      border: none; border-radius: 8px; padding: 5px 8px;
      font-size: 11px; font-weight: 600; box-shadow: 0 4px 12px rgba(0,0,0,0.24);
    }
    .leaflet-tooltip.hl-tooltip::before { border-top-color: ${isDark ? '#1e293b' : '#0f172a'}; }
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

      L.tileLayer('${tileUrl}', {
        attribution: '&copy; OpenStreetMap',
        maxZoom: 18
      }).addTo(map);

      function escHtml(str) {
        return String(str || '').replace(/[&<>"']/g, function(ch) {
          return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch];
        });
      }

      var bounds = [];
      pins.forEach(function(p) {
        var isSelected = p.id === selectedId;
        var avatarInner = p.avatarUrl
          ? '<img src="' + escHtml(p.avatarUrl) + '" alt="' + escHtml(p.initial) + '" onerror="this.style.display=\\'none\\';this.nextElementSibling.style.display=\\'flex\\';" /><span class="hl-avatar-initial" style="display:none;">' + escHtml(p.initial) + '</span>'
          : '<span class="hl-avatar-initial">' + escHtml(p.initial) + '</span>';
        var availDot = p.hasSchedule ? '<span class="hl-avail-dot"></span>' : '';
        var html =
          '<div class="hl-pin-wrap' + (isSelected ? ' active' : '') + '" style="--cat-color:' + escHtml(p.categoryColor) + ';">' +
            '<div class="hl-avatar-ring">' + avatarInner + '</div>' +
            availDot +
            '<div class="hl-skill-pill">★ ' + escHtml(p.rating) + '</div>' +
          '</div>';

        var icon = L.divIcon({
          className: '',
          html: html,
          iconSize: [52, 56],
          iconAnchor: [26, 28]
        });

        var marker = L.marker([p.lat, p.lng], {
          icon: icon,
          zIndexOffset: isSelected ? 1000 : 100
        }).addTo(map);

        if (isSelected) {
          L.circle([p.lat, p.lng], {
            radius: 1000,
            color: p.categoryColor,
            fillColor: p.categoryColor,
            fillOpacity: 0.14,
            weight: 1.5,
            dashArray: '5,5'
          }).addTo(map);
        }

        var tipText = escHtml(p.name) + ' · ' + escHtml(p.primarySkill) + (p.skillCount > 1 ? ' (+' + (p.skillCount - 1) + ' môn)' : '');
        marker.bindTooltip(tipText, { direction: 'top', offset: [0, -24], className: 'hl-tooltip' });
        marker.on('click', function() {
          window.parent.postMessage({ type: 'HOURLINK_EXPLORE_MAP_SELECT', mentorId: p.id }, '*');
        });
        bounds.push([p.lat, p.lng]);
      });

      function fitToPins() {
        map.invalidateSize(false);
        if (bounds.length > 1) {
          map.fitBounds(bounds, { padding: [56, 56], maxZoom: 14, animate: false });
        } else if (bounds.length === 1) {
          map.setView(bounds[0], 14, { animate: false });
        }
      }

      fitToPins();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(fitToPins);
      }
      window.addEventListener('load', fitToPins);
      window.addEventListener('resize', fitToPins);
      setTimeout(fitToPins, 120);
    })();
  </script>
</body>
</html>`;
}

/**
 * Bản đồ Mentor HourLink cho Web (CartoDB Voyager / Dark Matter qua Leaflet iframe).
 * Tuyệt đối không import `react-native-maps` trên Web.
 */
export default function ExploreRegionMap<T extends MappableSkillLike>({
  skills,
  selectedRegion,
  onSelectRegion,
  onSelectSkill,
  onInviteSkill,
}: ExploreRegionMapProps<T>) {
  const { colors, isDark } = useTheme();
  const mapData = useMemo(() => buildRegionMapData(skills), [skills]);
  const [selectedMentorId, setSelectedMentorId] = useState<string | null>(null);
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);

  useEffect(() => {
    if (mapData.mentorPins.length === 0) {
      setSelectedMentorId(null);
      setSelectedSkillId(null);
      return;
    }
    const existing = mapData.mentorPins.find((m) => m.id === selectedMentorId);
    if (!existing) {
      setSelectedMentorId(mapData.mentorPins[0].id);
      setSelectedSkillId(mapData.mentorPins[0].primarySkill.id);
    } else if (!existing.skills.some((s) => s.id === selectedSkillId)) {
      setSelectedSkillId(existing.primarySkill.id);
    }
  }, [mapData.mentorPins, selectedMentorId, selectedSkillId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleMessage = (event: MessageEvent) => {
      const payload = event.data;
      if (payload && payload.type === 'HOURLINK_EXPLORE_MAP_SELECT' && typeof payload.mentorId === 'string') {
        setSelectedMentorId(payload.mentorId);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const selectedMentor = useMemo(
    () => mapData.mentorPins.find((m) => m.id === selectedMentorId) ?? mapData.mentorPins[0] ?? null,
    [mapData.mentorPins, selectedMentorId]
  );

  const activeSkill = useMemo(() => {
    if (!selectedMentor) return null;
    return selectedMentor.skills.find((s) => s.id === selectedSkillId) ?? selectedMentor.primarySkill;
  }, [selectedMentor, selectedSkillId]);

  const focusCenter = useMemo(() => {
    if (selectedRegion.trim()) {
      const resolved = resolveRegionCenter(selectedRegion);
      if (resolved) return { lat: resolved.lat, lng: resolved.lng, zoom: 14 };
    }
    if (mapData.clusters.length === 1) {
      return { lat: mapData.clusters[0].lat, lng: mapData.clusters[0].lng, zoom: 14 };
    }
    return { lat: VIETNAM_DEFAULT_CENTER.lat, lng: VIETNAM_DEFAULT_CENTER.lng, zoom: 6 };
  }, [selectedRegion, mapData.clusters]);

  const iframeSrcDoc = useMemo(() => {
    const pinPayload: LeafletMentorPinPayload[] = mapData.mentorPins.map((m) => ({
      id: m.id,
      lat: m.lat,
      lng: m.lng,
      name: m.mentorName,
      initial: (m.mentorName.trim().charAt(0) || 'H').toUpperCase(),
      avatarUrl: safeAvatarUrl(m.avatarUrl),
      rating: m.reputationScore > 0 ? m.reputationScore.toFixed(1) : 'Mới',
      skillCount: m.skills.length,
      primarySkill: m.primarySkill.name,
      categoryColor: m.categoryColor,
      hasSchedule: m.availableDays.length > 0,
      region: m.regionLabel,
    }));
    return buildLeafletHtml(pinPayload, selectedMentor?.id ?? null, focusCenter, isDark);
  }, [mapData.mentorPins, selectedMentor?.id, focusCenter, isDark]);

  if (mapData.mentorPins.length === 0) {
    return (
      <View style={[styles.emptyCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
        <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceVariant }]}>
          <Ionicons name="map-outline" size={34} color={colors.textMuted} />
        </View>
        <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
          Chưa có ghim mentor phù hợp bộ lọc
        </Text>
        <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant }]}>
          Các kỹ năng hiện tại chưa cập nhật tỉnh/thành hợp lệ hoặc không khớp bộ lọc. Bạn có thể chuyển sang chế độ Danh sách để xem đầy đủ.
        </Text>
      </View>
    );
  }

  const normalizedSelectedRegion = normalizeRegionKey(selectedRegion);
  const activeDayText = formatAvailableDays(selectedMentor?.availableDays);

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
              Tất cả ({mapData.totalMentorCount})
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
          key: `${isDark ? 'd' : 'l'}-${selectedRegion}-${selectedMentor?.id ?? 'none'}-${mapData.totalMentorCount}`,
          title: 'Bản đồ Mentor HourLink theo khu vực',
          srcDoc: iframeSrcDoc,
          sandbox: 'allow-scripts allow-same-origin',
          style: { width: '100%', height: '100%', border: '0', display: 'block' },
        })}

        {/* Thanh HUD Time Bank đặc trưng HourLink */}
        <View
          style={[
            styles.hudPill,
            {
              backgroundColor: isDark ? 'rgba(15, 23, 42, 0.90)' : 'rgba(255, 255, 255, 0.94)',
              borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#CCFBF1',
            },
          ]}
        >
          <Ionicons name="time-outline" size={14} color={colors.primary} />
          <Text style={[styles.hudText, { color: colors.onSurface }]}>
            {mapData.totalMentorCount} Mentor · {mapData.totalSkillCount} Kỹ năng · 1 TC/giờ
          </Text>
        </View>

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
          <Text style={[styles.privacyText, { color: colors.onSurface }]} numberOfLines={1}>
            Vùng mờ ~1km · Chấm xanh là mentor có lịch tuần rảnh
          </Text>
        </View>
      </View>

      {selectedMentor && activeSkill && (
        <View
          style={[
            styles.previewCard,
            {
              backgroundColor: colors.surfaceCard,
              borderColor: selectedMentor.categoryColor,
              borderLeftWidth: 4,
            },
          ]}
        >
          <View style={styles.previewHeader}>
            <Avatar uri={selectedMentor.avatarUrl} name={selectedMentor.mentorName} size={46} />
            <View style={styles.previewInfo}>
              <Text style={[styles.previewName, { color: colors.onSurface }]} numberOfLines={1}>
                {selectedMentor.mentorName}
              </Text>
              <View style={styles.previewMeta}>
                <Ionicons name="star" size={13} color="#F59E0B" />
                <Text style={[styles.previewMetaText, { color: colors.onSurface }]}>
                  {selectedMentor.reputationScore > 0 ? selectedMentor.reputationScore.toFixed(1) : 'Mới'}
                </Text>
                <Text style={[styles.previewDot, { color: colors.textMuted }]}>•</Text>
                <Text style={[styles.previewMetaText, { color: colors.onSurfaceVariant }]}>
                  {selectedMentor.completedSessions} buổi
                </Text>
                <Text style={[styles.previewDot, { color: colors.textMuted }]}>•</Text>
                <Ionicons name="location-outline" size={13} color={colors.onSurfaceVariant} />
                <Text style={[styles.previewMetaText, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
                  {selectedMentor.regionLabel}
                </Text>
              </View>
            </View>
          </View>

          {selectedMentor.skills.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.skillChipRow}>
              {selectedMentor.skills.map((sk) => {
                const isActiveSkill = sk.id === activeSkill.id;
                return (
                  <TouchableOpacity
                    key={sk.id}
                    style={[
                      styles.skillSelectChip,
                      {
                        backgroundColor: isActiveSkill
                          ? selectedMentor.categoryColor
                          : isDark ? colors.surfaceVariant : '#F1F5F9',
                        borderColor: isActiveSkill ? selectedMentor.categoryColor : colors.outline,
                      },
                    ]}
                    onPress={() => setSelectedSkillId(sk.id)}
                  >
                    <Text
                      style={[
                        styles.skillSelectChipText,
                        { color: isActiveSkill ? '#FFFFFF' : colors.onSurface },
                      ]}
                      numberOfLines={1}
                    >
                      {sk.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : (
            <Text style={[styles.singleSkillText, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
              {activeSkill.name}
            </Text>
          )}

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

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[
                styles.secondaryActionBtn,
                { backgroundColor: isDark ? colors.surfaceVariant : '#F1F5F9', borderColor: colors.outline },
              ]}
              activeOpacity={0.82}
              onPress={() => onSelectSkill(activeSkill)}
            >
              <Ionicons name="person-outline" size={15} color={colors.onSurface} />
              <Text style={[styles.secondaryActionText, { color: colors.onSurface }]}>Xem hồ sơ</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.primaryActionBtn, { backgroundColor: colors.primary }]}
              activeOpacity={0.82}
              onPress={() => (onInviteSkill ? onInviteSkill(activeSkill) : onSelectSkill(activeSkill))}
            >
              <Ionicons name="calendar-outline" size={15} color={colors.onPrimary} />
              <Text style={[styles.primaryActionText, { color: colors.onPrimary }]}>Mời học (1 TC)</Text>
            </TouchableOpacity>
          </View>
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
    height: 380,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  hudPill: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  hudText: { fontSize: 11.5, fontWeight: '800' },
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
  previewName: { fontSize: 15.5, fontWeight: '800' },
  previewMeta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4, flexWrap: 'wrap' },
  previewMetaText: { fontSize: 12, fontWeight: '600' },
  previewDot: { fontSize: 12, marginHorizontal: 2 },
  singleSkillText: { fontSize: 13.5, fontWeight: '600' },
  skillChipRow: { gap: 7, paddingVertical: 2 },
  skillSelectChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
    maxWidth: 220,
  },
  skillSelectChipText: { fontSize: 12, fontWeight: '700' },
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
  actionRow: { flexDirection: 'row', gap: 10 },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  secondaryActionText: { fontSize: 13.5, fontWeight: '700' },
  primaryActionBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: Radius.lg,
  },
  primaryActionText: { fontSize: 13.5, fontWeight: '800' },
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
