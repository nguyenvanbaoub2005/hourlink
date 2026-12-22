import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MapView, { Circle, Marker, type Region } from 'react-native-maps';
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

export default function ExploreRegionMap<T extends MappableSkillLike>({
  skills,
  selectedRegion,
  onSelectRegion,
  onSelectSkill,
}: ExploreRegionMapProps<T>) {
  const { colors, isDark } = useTheme();
  const mapRef = useRef<MapView | null>(null);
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

  const initialRegion: Region = useMemo(() => {
    if (selectedRegion.trim()) {
      const center = resolveRegionCenter(selectedRegion);
      if (center) {
        return { latitude: center.lat, longitude: center.lng, latitudeDelta: 0.12, longitudeDelta: 0.12 };
      }
    }
    if (mapData.clusters.length === 1) {
      return {
        latitude: mapData.clusters[0].lat,
        longitude: mapData.clusters[0].lng,
        latitudeDelta: 0.12,
        longitudeDelta: 0.12,
      };
    }
    return {
      latitude: VIETNAM_DEFAULT_CENTER.lat,
      longitude: VIETNAM_DEFAULT_CENTER.lng,
      latitudeDelta: 12.0,
      longitudeDelta: 8.0,
    };
  }, [selectedRegion, mapData.clusters]);

  useEffect(() => {
    mapRef.current?.animateToRegion(initialRegion, 350);
  }, [initialRegion]);

  const selectedPin = useMemo(
    () => mapData.pins.find((p) => p.id === selectedPinId) ?? mapData.pins[0] ?? null,
    [mapData.pins, selectedPinId]
  );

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
                onPress={() => {
                  onSelectRegion(active ? '' : cluster.label);
                  mapRef.current?.animateToRegion(
                    { latitude: cluster.lat, longitude: cluster.lng, latitudeDelta: 0.12, longitudeDelta: 0.12 },
                    350
                  );
                }}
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

      <View style={[styles.mapWrap, { borderColor: colors.outline, backgroundColor: colors.surfaceCard }]}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={initialRegion}
          userInterfaceStyle={isDark ? 'dark' : 'light'}
        >
          {mapData.pins.map((pin) => {
            const isSelected = selectedPin?.id === pin.id;
            return (
              <Marker
                key={pin.id}
                coordinate={{ latitude: pin.lat, longitude: pin.lng }}
                title={pin.skill.userFullName || 'Thành viên'}
                description={pin.skill.name}
                pinColor={isSelected ? '#0F766E' : '#14B8A6'}
                onPress={() => setSelectedPinId(pin.id)}
              />
            );
          })}
          {selectedPin && (
            <Circle
              center={{ latitude: selectedPin.lat, longitude: selectedPin.lng }}
              radius={1000}
              strokeColor="#0D9488"
              fillColor="rgba(20, 184, 166, 0.18)"
              strokeWidth={1.5}
            />
          )}
        </MapView>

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
  mapWrap: {
    height: 360,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  map: { flex: 1 },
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
