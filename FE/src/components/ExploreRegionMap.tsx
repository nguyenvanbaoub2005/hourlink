import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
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
  onInviteSkill?: (skill: T) => void;
}

export default function ExploreRegionMap<T extends MappableSkillLike>({
  skills,
  selectedRegion,
  onSelectRegion,
  onSelectSkill,
  onInviteSkill,
}: ExploreRegionMapProps<T>) {
  const { colors, isDark } = useTheme();
  const mapRef = useRef<MapView | null>(null);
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

  const initialRegion: Region = useMemo(() => {
    if (selectedRegion.trim()) {
      const center = resolveRegionCenter(selectedRegion);
      if (center) {
        return { latitude: center.lat, longitude: center.lng, latitudeDelta: 0.045, longitudeDelta: 0.045 };
      }
    }
    if (mapData.clusters.length === 1) {
      return {
        latitude: mapData.clusters[0].lat,
        longitude: mapData.clusters[0].lng,
        latitudeDelta: 0.045,
        longitudeDelta: 0.045,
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

  const selectedMentor = useMemo(
    () => mapData.mentorPins.find((m) => m.id === selectedMentorId) ?? mapData.mentorPins[0] ?? null,
    [mapData.mentorPins, selectedMentorId]
  );

  const activeSkill = useMemo(() => {
    if (!selectedMentor) return null;
    return selectedMentor.skills.find((s) => s.id === selectedSkillId) ?? selectedMentor.primarySkill;
  }, [selectedMentor, selectedSkillId]);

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
                onPress={() => {
                  onSelectRegion(active ? '' : cluster.label);
                  mapRef.current?.animateToRegion(
                    { latitude: cluster.lat, longitude: cluster.lng, latitudeDelta: 0.045, longitudeDelta: 0.045 },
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
          {mapData.mentorPins.map((mentor) => {
            const isSelected = selectedMentor?.id === mentor.id;
            const initial = (mentor.mentorName.trim().charAt(0) || 'H').toUpperCase();
            const ratingLabel = mentor.reputationScore > 0 ? mentor.reputationScore.toFixed(1) : 'Mới';
            return (
              <Marker
                key={mentor.id}
                coordinate={{ latitude: mentor.lat, longitude: mentor.lng }}
                tracksViewChanges={false}
                zIndex={isSelected ? 10 : 1}
                onPress={() => setSelectedMentorId(mentor.id)}
              >
                <View style={styles.markerWrap}>
                  <View
                    style={[
                      styles.markerAvatarRing,
                      { borderColor: isSelected ? '#FACC15' : mentor.categoryColor, backgroundColor: mentor.categoryColor },
                    ]}
                  >
                    {mentor.avatarUrl ? (
                      <Image source={{ uri: mentor.avatarUrl }} style={styles.markerAvatarImg} />
                    ) : (
                      <Text style={styles.markerAvatarInitial}>{initial}</Text>
                    )}
                  </View>
                  {mentor.availableDays.length > 0 && <View style={styles.markerAvailDot} />}
                  <View style={[styles.markerRatingPill, { backgroundColor: isSelected ? '#0D9488' : '#0F172A' }]}>
                    <Text style={styles.markerRatingText}>★ {ratingLabel}</Text>
                  </View>
                </View>
              </Marker>
            );
          })}
          {selectedMentor && (
            <Circle
              center={{ latitude: selectedMentor.lat, longitude: selectedMentor.lng }}
              radius={1000}
              strokeColor={selectedMentor.categoryColor}
              fillColor="rgba(20, 184, 166, 0.14)"
              strokeWidth={1.5}
            />
          )}
        </MapView>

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
  mapWrap: {
    height: 380,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  map: { flex: 1 },
  markerWrap: { alignItems: 'center', width: 52, height: 56, position: 'relative' },
  markerAvatarRing: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 2.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerAvatarImg: { width: '100%', height: '100%' },
  markerAvatarInitial: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  markerAvailDot: {
    position: 'absolute',
    top: 0,
    right: 6,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#10B981',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  markerRatingPill: {
    marginTop: -6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  markerRatingText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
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
