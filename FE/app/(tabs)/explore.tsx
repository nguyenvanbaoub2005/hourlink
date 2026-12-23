import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, ActivityIndicator, RefreshControl, Image, Modal,
  useWindowDimensions, Pressable
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { Colors, Spacing, Radius } from '@constants/Colors';
import { useTheme } from '@theme';
import SkillApi from '@api/skill';
import RatingApi from '@api/rating';
import { openChatWithUser } from '@utils/chatNav';
import type { BadgeResponse, RatingResponse } from '@types';
import Avatar from '@components/Avatar';
import ExploreRegionMap from '@components/ExploreRegionMap';
import OfflineCacheNotice from '@components/OfflineCacheNotice';
import {
  getLocalCategories,
  getLocalSkills,
  saveCategoriesToLocal,
  saveSkillsToLocal,
  useNetwork,
} from '@offline';
import { filterLocalSkills } from '@/ai/onDeviceAi';
import { shouldFallbackToOfflineCache } from '@utils/offlineCache';
import { getBadgeVisual } from '@utils/badgeVisual';
import {
  DAY_OF_WEEK_OPTIONS,
  EXPLORE_SORT_OPTIONS,
  countActiveExploreFilters,
  formatAvailableDays,
  sortExploreSkills,
  type ExploreSortBy,
} from '@utils/regionalMap';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

// Types
type CategoryItem = {
  id: string;
  name: string;
  description?: string;
  supporterCount: number;
  skillCount: number;
};
type SkillItem = {
  id: string;
  name: string;
  description: string;
  level: string;
  format: string;
  duration?: number;
  freeTime?: string;
  region?: string;
  categoryId: string;
  categoryName: string;
  userId: string;
  userFullName?: string;
  userAvatarUrl?: string;
  userReputationScore?: number;
  userCompletedSessions?: number;
  userRegion?: string;
  userOccupation?: string;
  availableDays?: number[];
  availabilitySummary?: string | null;
};

type CategoryVisual = { icon: IoniconName; color: string; background: string };

const FALLBACK_CATEGORY_VISUALS: CategoryVisual[] = [
  { icon: 'bulb-outline', color: '#0891B2', background: '#CFFAFE' },
  { icon: 'construct-outline', color: '#EA580C', background: '#FFEDD5' },
  { icon: 'earth-outline', color: '#16A34A', background: '#DCFCE7' },
  { icon: 'sparkles-outline', color: '#9333EA', background: '#F3E8FF' },
  { icon: 'shapes-outline', color: '#E11D48', background: '#FFE4E6' },
  { icon: 'compass-outline', color: '#0284C7', background: '#E0F2FE' },
];

const stableTextHash = (value: string) => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
};

const getCategoryVisual = (name: string, id: string): CategoryVisual => {
  const lower = name.trim().toLocaleLowerCase('vi-VN');
  if (lower.includes('lập trình') || lower.includes('công nghệ')) return { icon: 'code-slash-outline', color: '#2563EB', background: '#DBEAFE' };
  if (lower.includes('ngôn ngữ')) return { icon: 'language-outline', color: '#7C3AED', background: '#EDE9FE' };
  if (lower.includes('thiết kế')) return { icon: 'color-palette-outline', color: '#DB2777', background: '#FCE7F3' };
  if (lower.includes('kinh doanh') || lower.includes('tài chính')) return { icon: 'bar-chart-outline', color: '#D97706', background: '#FEF3C7' };
  if (lower.includes('giáo dục')) return { icon: 'book-outline', color: '#059669', background: '#D1FAE5' };
  if (lower.includes('sức khỏe') || lower.includes('thể thao')) return { icon: 'fitness-outline', color: '#DC2626', background: '#FEE2E2' };
  if (lower.includes('nghệ thuật') || lower.includes('âm nhạc')) return { icon: 'musical-notes-outline', color: '#4F46E5', background: '#E0E7FF' };
  if (lower.includes('ẩm thực') || lower.includes('nấu ăn')) return { icon: 'restaurant-outline', color: '#C2410C', background: '#FFEDD5' };
  if (lower.includes('khoa học')) return { icon: 'flask-outline', color: '#0F766E', background: '#CCFBF1' };
  if (lower === 'khác') return { icon: 'grid-outline', color: '#475569', background: '#F1F5F9' };

  return FALLBACK_CATEGORY_VISUALS[stableTextHash(`${id}:${lower}`) % FALLBACK_CATEGORY_VISUALS.length];
};

const normalizeCategory = (value: unknown): CategoryItem | null => {
  if (!value || typeof value !== 'object') return null;

  const raw = value as Record<string, unknown>;
  const id = String(raw.id ?? '').trim();
  const name = String(raw.name ?? '').trim();
  if (!id || !name) return null;

  const normalizeCount = (count: unknown) => {
    const parsed = Number(count);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  };

  return {
    id,
    name,
    description: typeof raw.description === 'string' ? raw.description : undefined,
    supporterCount: normalizeCount(raw.supporterCount ?? raw.supporter_count),
    skillCount: normalizeCount(raw.skillCount ?? raw.skill_count),
  };
};

export default function ExploreScreen() {
  const { colors, isDark } = useTheme();
  const { isOffline } = useNetwork();
  const { width: windowWidth } = useWindowDimensions();
  const router = useRouter();
  const catCols = windowWidth >= 640 ? 4 : 2;
  const categoryCardWidth = catCols === 4 ? '23.5%' : '48.5%';
  const [keyword, setKeyword] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedFormat, setSelectedFormat] = useState<string | null>(null); // null = Tất cả, 'ONLINE', 'OFFLINE', 'BOTH'
  const [selectedRegion, setSelectedRegion] = useState<string>(''); // '' = Toàn quốc
  const [selectedDayOfWeek, setSelectedDayOfWeek] = useState<number | null>(null); // 1 = T2 .. 7 = CN
  const [sortBy, setSortBy] = useState<ExploreSortBy>('default');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  // Modal Bộ lọc nâng cao (state nháp, chỉ áp dụng khi bấm "Áp dụng")
  const [filterModalVisible, setFilterModalVisible] = useState<boolean>(false);
  const [draftFormat, setDraftFormat] = useState<string | null>(null);
  const [draftDayOfWeek, setDraftDayOfWeek] = useState<number | null>(null);
  const [draftRegion, setDraftRegion] = useState<string>('');
  const [draftSortBy, setDraftSortBy] = useState<ExploreSortBy>('default');

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const resultsSectionY = useRef<number>(0);

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [isFromCache, setIsFromCache] = useState<boolean>(false);
  const [cacheUpdatedAt, setCacheUpdatedAt] = useState<number | null>(null);

  // Modal chi tiết kỹ năng / người hỗ trợ
  const [selectedSkill, setSelectedSkill] = useState<SkillItem | null>(null);
  const [modalVisible, setModalVisible] = useState<boolean>(false);
  const [modalTab, setModalTab] = useState<'intro' | 'skills' | 'reviews'>('intro');

  const [tutorRatings, setTutorRatings] = useState<RatingResponse[]>([]);
  const [loadingRatings, setLoadingRatings] = useState<boolean>(false);
  const [tutorBadges, setTutorBadges] = useState<BadgeResponse[]>([]);

  useEffect(() => {
    if (!selectedSkill || !modalVisible) {
      setTutorBadges([]);
      return;
    }

    let cancelled = false;
    setTutorBadges([]);
    RatingApi.getUserBadges(selectedSkill.userId)
      .then((res) => {
        if (!cancelled) setTutorBadges(res.data?.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setTutorBadges([]);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedSkill?.userId, modalVisible]);

  useEffect(() => {
    if (selectedSkill && modalVisible && modalTab === 'reviews') {
      fetchTutorRatings(selectedSkill.userId);
    }
  }, [selectedSkill, modalVisible, modalTab]);

  const fetchTutorRatings = async (userId: string) => {
    try {
      setLoadingRatings(true);
      const res = await RatingApi.getRatingsReceived(userId, 0, 10);
      setTutorRatings(res.data?.data?.content || []);
    } catch (error) {
      console.warn("Error fetching tutor ratings", error);
    } finally {
      setLoadingRatings(false);
    }
  };

  const fetchCategories = async () => {
    const applyNormalized = (rawCategories: unknown[]) => {
      const uniqueCategories = new Map<string, CategoryItem>();
      rawCategories.forEach((rawCategory: unknown) => {
        const category = normalizeCategory(rawCategory);
        if (category) uniqueCategories.set(category.id, category);
      });
      const nextCategories = Array.from(uniqueCategories.values());
      setCategories(nextCategories);
      setSelectedCategoryId((currentId) => (
        currentId && !uniqueCategories.has(currentId) ? null : currentId
      ));
      return nextCategories;
    };

    if (isOffline) {
      const cached = await getLocalCategories();
      applyNormalized(cached.items);
      return;
    }

    try {
      const res = await SkillApi.getCategories();
      const rawCategories = Array.isArray(res.data?.data) ? res.data.data : [];
      const nextCategories = applyNormalized(rawCategories);
      if (nextCategories.length > 0) {
        void saveCategoriesToLocal(nextCategories);
      }
    } catch (e) {
      console.warn('Lỗi tải danh mục, thử đọc cache ngoại tuyến:', e);
      const cached = await getLocalCategories();
      applyNormalized(cached.items);
    }
  };

  const fetchSkills = async (
    isRefresh = false,
    overrides?: {
      keyword?: string;
      format?: string | null;
      region?: string;
      dayOfWeek?: number | null;
    }
  ) => {
    if (!isRefresh) setLoading(true);
    const kw = overrides?.keyword !== undefined ? overrides.keyword : keyword;
    const fmt = overrides?.format !== undefined ? overrides.format : selectedFormat;
    const reg = overrides?.region !== undefined ? overrides.region : selectedRegion;
    const dow = overrides?.dayOfWeek !== undefined ? overrides.dayOfWeek : selectedDayOfWeek;
    const isUnfiltered = !kw.trim() && !selectedCategoryId && !fmt && !reg.trim() && dow === null;

    const loadSkillsFromLocalCache = async () => {
      const cached = await getLocalSkills();
      const filtered = filterLocalSkills(cached.items as SkillItem[], {
        keyword: kw,
        categoryId: selectedCategoryId,
        format: fmt,
        region: reg,
        dayOfWeek: dow,
      }) as SkillItem[];
      setSkills(filtered);
      setIsFromCache(true);
      setCacheUpdatedAt(cached.updatedAt);
    };

    if (isOffline) {
      try {
        await loadSkillsFromLocalCache();
      } finally {
        setLoading(false);
      }
      return;
    }

    try {
      const params: any = {};
      if (kw.trim()) params.keyword = kw.trim();
      if (selectedCategoryId) params.categoryId = selectedCategoryId;
      if (fmt) params.format = fmt;
      if (reg.trim()) params.region = reg.trim();
      if (dow !== null) params.availableDayOfWeek = dow;

      const res = await SkillApi.searchSkills(params);
      const list = Array.isArray(res.data?.data) ? (res.data.data as SkillItem[]) : [];
      setSkills(list);
      setIsFromCache(false);
      setCacheUpdatedAt(null);
      if (list.length > 0 || isUnfiltered) {
        void saveSkillsToLocal(list, isUnfiltered);
      }
    } catch (e) {
      console.warn('Lỗi tìm kiếm người hỗ trợ, kiểm tra cache ngoại tuyến:', e);
      if (shouldFallbackToOfflineCache(e, isOffline)) {
        await loadSkillsFromLocalCache();
      } else {
        setSkills([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      fetchSkills();
    }, [selectedCategoryId, selectedFormat, selectedRegion, selectedDayOfWeek, isOffline])
  );

  useFocusEffect(
    useCallback(() => {
      fetchCategories();
    }, [isOffline])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([fetchSkills(true), fetchCategories()]);
    } finally {
      setRefreshing(false);
    }
  };

  const scrollToResults = () => {
    scrollViewRef.current?.scrollTo({
      y: Math.max(0, resultsSectionY.current - 8),
      animated: true,
    });
  };

  const handleSearchSubmit = () => {
    void fetchSkills();
    scrollToResults();
  };

  const openFilterModal = () => {
    setDraftFormat(selectedFormat);
    setDraftDayOfWeek(selectedDayOfWeek);
    setDraftRegion(selectedRegion);
    setDraftSortBy(sortBy);
    setFilterModalVisible(true);
  };

  const applyFilters = () => {
    setSelectedFormat(draftFormat);
    setSelectedDayOfWeek(draftDayOfWeek);
    setSelectedRegion(draftRegion.trim());
    setSortBy(draftSortBy);
    setFilterModalVisible(false);
    setTimeout(() => scrollToResults(), 140);
  };

  const resetDraftFilters = () => {
    setDraftFormat(null);
    setDraftDayOfWeek(null);
    setDraftRegion('');
    setDraftSortBy('default');
  };

  const clearAllFilters = () => {
    const hadKeywordOnly =
      Boolean(keyword.trim()) &&
      !selectedCategoryId &&
      !selectedFormat &&
      !selectedRegion.trim() &&
      selectedDayOfWeek === null;
    setSelectedCategoryId(null);
    setSelectedFormat(null);
    setSelectedRegion('');
    setSelectedDayOfWeek(null);
    setSortBy('default');
    setKeyword('');
    if (hadKeywordOnly) {
      void fetchSkills(false, { keyword: '' });
    }
  };

  const openTutorProfile = (skill: SkillItem) => {
    setSelectedSkill(skill);
    setModalTab('intro');
    setModalVisible(true);
  };

  const openSkillEvidence = (skill: SkillItem) => {
    setModalVisible(false);
    router.push({
      pathname: '/profile/skill-evidence/[id]' as any,
      params: {
        id: skill.id,
        skillName: skill.name,
        ownerName: skill.userFullName ?? 'Người hỗ trợ',
      },
    });
  };

  const formatLabel = (fmt: string) => {
    switch (fmt) {
      case 'ONLINE': return 'Trực tuyến';
      case 'OFFLINE': return 'Trực tiếp';
      case 'BOTH': return 'Cả hai';
      default: return fmt;
    }
  };

  const levelLabel = (lvl: string) => {
    switch (lvl) {
      case 'BEGINNER': return 'Mới bắt đầu';
      case 'INTERMEDIATE': return 'Trung bình';
      case 'ADVANCED': return 'Nâng cao';
      case 'EXPERT': return 'Chuyên gia';
      default: return lvl || 'Cơ bản';
    }
  };

  const renderAvatar = (item: SkillItem) => {
    if (item.userAvatarUrl) {
      return <Image source={{ uri: item.userAvatarUrl }} style={styles.avatar} />;
    }
    const letter = item.userFullName ? item.userFullName.charAt(0).toUpperCase() : 'U';
    return (
      <View style={styles.avatarFallback}>
        <Text style={styles.avatarLetter}>{letter}</Text>
      </View>
    );
  };

  // Lấy danh sách kỹ năng nổi bật thực tế từ DB (không tạo dữ liệu giả lập)
  const displayedSkills = useMemo(() => sortExploreSkills(skills, sortBy), [skills, sortBy]);
  const trendingSkills = Array.from(new Set(skills.map(s => s.name))).slice(0, 10);
  const visibleSupportCount = new Set(displayedSkills.map((skill) => skill.userId || skill.id)).size;
  const activeFilterCount = countActiveExploreFilters({
    format: selectedFormat,
    dayOfWeek: selectedDayOfWeek,
    region: selectedRegion,
    sortBy,
  });
  const activeSortLabel = EXPLORE_SORT_OPTIONS.find((opt) => opt.value === sortBy)?.label ?? 'Mặc định';
  const activeDayChipLabel = DAY_OF_WEEK_OPTIONS.find((opt) => opt.value === selectedDayOfWeek)?.label ?? '';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <Text style={[styles.headerTitle, { color: colors.onBackground }]}>Khám phá</Text>
        <Text style={[styles.headerSub, { color: colors.onSurfaceVariant }]}>Tìm kiếm & lọc người hỗ trợ theo kỹ năng</Text>
      </View>

      {/* ── Search Bar ──────────────────────────────────────────────────── */}
      <View style={[styles.searchContainer, { backgroundColor: colors.surface, borderBottomColor: activeFilterCount > 0 ? 'transparent' : colors.outline }]}>
        <View style={[styles.searchBar, { backgroundColor: isDark ? colors.surfaceCard : '#F1F5F9', borderWidth: 1, borderColor: colors.outline }]}>
          <Ionicons name="search-outline" size={20} color={colors.onSurfaceVariant} style={{ marginRight: 8 }} />
          <TextInput
            style={[styles.searchInput, { color: colors.onSurface }]}
            placeholder="Tìm theo kỹ năng, tên người hỗ trợ..."
            placeholderTextColor={colors.textMuted}
            value={keyword}
            onChangeText={setKeyword}
            onSubmitEditing={handleSearchSubmit}
            returnKeyType="search"
          />
          {keyword.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setKeyword('');
                void fetchSkills(false, { keyword: '' });
              }}
              style={{ padding: 4 }}
              accessibilityRole="button"
              accessibilityLabel="Xóa từ khóa tìm kiếm"
            >
              <Ionicons name="close-circle" size={18} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          style={[styles.searchButton, { backgroundColor: colors.primary }]}
          onPress={openFilterModal}
          accessibilityRole="button"
          accessibilityLabel={
            activeFilterCount > 0
              ? `Mở bộ lọc nâng cao (${activeFilterCount} đang bật)`
              : 'Mở bộ lọc nâng cao'
          }
        >
          <Ionicons name="options-outline" size={20} color={colors.onPrimary} />
          {activeFilterCount > 0 && (
            <View
              style={[
                styles.filterBadge,
                { borderColor: colors.surface },
              ]}
            >
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* ── Chip tóm tắt bộ lọc đang bật ────────────────────────────────── */}
      {activeFilterCount > 0 && (
        <View style={[styles.activeFilterBar, { backgroundColor: colors.surface, borderBottomColor: colors.outline }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.activeFilterRow}>
            {selectedFormat && (
              <TouchableOpacity
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: isDark ? 'rgba(56,189,248,0.18)' : '#E0F2FE',
                    borderColor: isDark ? '#38BDF8' : '#7DD3FC',
                  },
                ]}
                onPress={() => setSelectedFormat(null)}
              >
                <Text style={[styles.activeChipText, { color: isDark ? '#BAE6FD' : '#0369A1' }]}>
                  {formatLabel(selectedFormat)}
                </Text>
                <Ionicons name="close" size={13} color={isDark ? '#BAE6FD' : '#0369A1'} />
              </TouchableOpacity>
            )}
            {selectedDayOfWeek !== null && (
              <TouchableOpacity
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#ECFDF5',
                    borderColor: isDark ? '#34D399' : '#6EE7B7',
                  },
                ]}
                onPress={() => setSelectedDayOfWeek(null)}
              >
                <Text style={[styles.activeChipText, { color: isDark ? '#A7F3D0' : '#047857' }]}>
                  Rảnh: {activeDayChipLabel}
                </Text>
                <Ionicons name="close" size={13} color={isDark ? '#A7F3D0' : '#047857'} />
              </TouchableOpacity>
            )}
            {selectedRegion.trim().length > 0 && (
              <TouchableOpacity
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: isDark ? 'rgba(148,163,184,0.2)' : '#F1F5F9',
                    borderColor: colors.outline,
                  },
                ]}
                onPress={() => setSelectedRegion('')}
              >
                <Ionicons name="location-outline" size={12} color={colors.onSurface} />
                <Text style={[styles.activeChipText, { color: colors.onSurface }]}>
                  {selectedRegion}
                </Text>
                <Ionicons name="close" size={13} color={colors.onSurface} />
              </TouchableOpacity>
            )}
            {sortBy !== 'default' && (
              <TouchableOpacity
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: isDark ? 'rgba(245,158,11,0.18)' : '#FEF3C7',
                    borderColor: isDark ? '#FBBF24' : '#FCD34D',
                  },
                ]}
                onPress={() => setSortBy('default')}
              >
                <Ionicons name="swap-vertical-outline" size={12} color={isDark ? '#FDE68A' : '#B45309'} />
                <Text style={[styles.activeChipText, { color: isDark ? '#FDE68A' : '#B45309' }]}>
                  {activeSortLabel}
                </Text>
                <Ionicons name="close" size={13} color={isDark ? '#FDE68A' : '#B45309'} />
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={clearAllFilters} style={styles.clearAllInlineBtn}>
              <Text style={[styles.clearFilterText, isDark && { color: '#F87171' }]}>Xóa tất cả</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      )}

      <ScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {/* ── Danh mục (Responsive 2 cột trên mobile, 4 cột trên màn rộng) ── */}
        <View style={styles.sectionContainer}>
          <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Danh mục</Text>
          <View style={styles.categoryGrid}>
            {categories.map((cat) => {
              const active = selectedCategoryId === cat.id;
              const categoryVisual = getCategoryVisual(cat.name, cat.id);
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.categoryCard,
                    {
                      width: categoryCardWidth,
                      backgroundColor: colors.surfaceCard,
                      borderColor: colors.outline,
                    },
                    active && styles.categoryCardActive,
                    active && {
                      backgroundColor: isDark ? `${categoryVisual.color}26` : categoryVisual.background,
                      borderColor: categoryVisual.color,
                    },
                  ]}
                  onPress={() => setSelectedCategoryId(active ? null : cat.id)}
                >
                  <View style={[
                    styles.catIconCircle,
                    {
                      backgroundColor: active
                        ? categoryVisual.color
                        : isDark ? `${categoryVisual.color}26` : categoryVisual.background,
                    },
                  ]}>
                    <Ionicons name={categoryVisual.icon} size={22} color={active ? '#FFFFFF' : categoryVisual.color} />
                  </View>
                  <Text
                    style={[
                      styles.catCardName,
                      { color: colors.onSurface },
                      active && styles.catCardNameActive,
                      active && { color: isDark ? '#F8FAFC' : categoryVisual.color },
                    ]}
                    numberOfLines={2}
                  >
                    {cat.name}
                  </Text>
                  <Text
                    style={[
                      styles.catStatText,
                      { color: colors.onSurfaceVariant },
                      active && styles.catStatTextActive,
                      active && { color: isDark ? '#E2E8F0' : categoryVisual.color },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                  >
                    {cat.supporterCount} người hỗ trợ
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* ── Kỹ năng hot / nổi bật (Chỉ hiển thị khi có dữ liệu thật) ───── */}
        {trendingSkills.length > 0 && (
          <View style={styles.sectionContainer}>
            <View style={styles.sectionTitleRow}>
              <Ionicons name="trending-up-outline" size={18} color={colors.onSurface} style={{ marginBottom: 8 }} />
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Kỹ năng nổi bật</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
              {trendingSkills.map((skName) => {
                const active = keyword.toLowerCase() === skName.toLowerCase();
                return (
                  <TouchableOpacity
                    key={skName}
                    style={[
                      styles.trendingPill,
                      isDark && { backgroundColor: 'rgba(234,88,12,0.16)', borderColor: 'rgba(251,146,60,0.35)' },
                      active && styles.trendingPillActive,
                    ]}
                    onPress={() => {
                      const nextKeyword = active ? '' : skName;
                      setKeyword(nextKeyword);
                      void fetchSkills(false, { keyword: nextKeyword });
                    }}
                  >
                    <Text
                      style={[
                        styles.trendingPillText,
                        isDark && { color: '#FDBA74' },
                        active && styles.trendingPillTextActive,
                      ]}
                    >
                      {skName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* ── Danh sách kết quả (Người hỗ trợ) ──────────────────────────── */}
        {isFromCache && (
          <OfflineCacheNotice
            updatedAt={cacheUpdatedAt}
            subtitle="Tìm kiếm & lọc đang chạy cục bộ trên danh sách đã lưu."
            onRetry={() => void fetchSkills(true)}
            retrying={refreshing}
            style={{ marginBottom: 12 }}
          />
        )}
        <View
          style={styles.resultHeader}
          onLayout={(event) => {
            resultsSectionY.current = event.nativeEvent.layout.y;
          }}
        >
          <View style={styles.resultTitleGroup}>
            <Text style={[styles.resultTitle, { color: colors.onSurface }]}>
              Người hỗ trợ ({visibleSupportCount})
            </Text>
            {(selectedCategoryId || activeFilterCount > 0 || keyword.trim()) ? (
              <TouchableOpacity onPress={clearAllFilters}>
                <Text style={[styles.clearFilterText, isDark && { color: '#F87171' }]}>Xóa bộ lọc</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <View style={[styles.viewToggle, { backgroundColor: isDark ? colors.surfaceCard : '#F1F5F9', borderColor: colors.outline }]}>
            <TouchableOpacity
              style={[
                styles.viewToggleBtn,
                viewMode === 'list' && { backgroundColor: colors.primary },
              ]}
              onPress={() => setViewMode('list')}
              accessibilityRole="button"
              accessibilityLabel="Xem dạng danh sách"
            >
              <Ionicons
                name="list-outline"
                size={15}
                color={viewMode === 'list' ? colors.onPrimary : colors.onSurfaceVariant}
              />
              <Text style={[styles.viewToggleText, { color: viewMode === 'list' ? colors.onPrimary : colors.onSurfaceVariant }]}>
                Danh sách
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.viewToggleBtn,
                viewMode === 'map' && { backgroundColor: colors.primary },
              ]}
              onPress={() => setViewMode('map')}
              accessibilityRole="button"
              accessibilityLabel="Xem trên bản đồ khu vực"
            >
              <Ionicons
                name="map-outline"
                size={15}
                color={viewMode === 'map' ? colors.onPrimary : colors.onSurfaceVariant}
              />
              <Text style={[styles.viewToggleText, { color: viewMode === 'map' ? colors.onPrimary : colors.onSurfaceVariant }]}>
                Bản đồ
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={{ marginTop: 8, color: colors.onSurfaceVariant }}>Đang tìm kiếm người hỗ trợ...</Text>
          </View>
        ) : displayedSkills.length === 0 ? (
          /* Không được tạo dữ liệu giả lập theo yêu cầu user */
          <View style={[styles.emptyBox, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
            <View style={[styles.emptyIconWrap, { backgroundColor: colors.surfaceVariant }]}>
              <Ionicons name="people-outline" size={40} color={colors.textMuted} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>Chưa có dữ liệu người hỗ trợ phù hợp</Text>
            <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant }]}>
              Hiện tại chưa có kỹ năng hoặc người hỗ trợ nào khớp với bộ lọc của bạn. Hãy thử đổi từ khóa hoặc chọn danh mục khác nhé!
            </Text>
          </View>
        ) : viewMode === 'map' ? (
          <ExploreRegionMap
            skills={displayedSkills}
            selectedRegion={selectedRegion}
            onSelectRegion={setSelectedRegion}
            onSelectSkill={openTutorProfile}
            onInviteSkill={(sk) => {
              router.push({
                pathname: '/profile/send-invitation' as any,
                params: {
                  receiverId: sk.userId,
                  receiverName: sk.userFullName ?? 'Thành viên',
                  skillId: sk.id,
                  skillName: sk.name,
                },
              });
            }}
          />
        ) : (
          displayedSkills.map((item, index) => {
            const availLabel = formatAvailableDays(item.availableDays);
            return (
            <View key={item.id} style={[styles.card, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
              {/* Top row: Avatar & Tutor Info */}
              <View style={styles.cardHeader}>
                <TouchableOpacity
                  onPress={() => openTutorProfile(item)}
                  activeOpacity={0.75}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Xem trang cá nhân của ${item.userFullName || 'người hỗ trợ'}`}
                >
                  {renderAvatar(item)}
                </TouchableOpacity>
                <View style={styles.tutorInfo}>
                  <View style={styles.tutorNameRow}>
                    <Text style={[styles.tutorName, { color: colors.onSurface }]}>{item.userFullName || 'Thành viên HourLink'}</Text>
                    <Ionicons name="checkmark-circle" size={16} color={colors.primary} style={{ marginLeft: 4 }} />
                  </View>
                  <Text style={[styles.tutorSub, { color: colors.onSurfaceVariant }]}>{item.userOccupation || 'Người hỗ trợ'}</Text>
                  <View style={styles.tutorLocationRow}>
                    <Ionicons name="location-outline" size={12} color={colors.onSurfaceVariant} />
                    <Text style={[styles.tutorLocationText, { color: colors.onSurfaceVariant }]}>{item.userRegion || item.region || 'Toàn quốc'}</Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.badgeIndex,
                    isDark && { backgroundColor: 'rgba(245,158,11,0.16)', borderColor: 'rgba(251,191,36,0.35)' },
                  ]}
                >
                  <Text style={[styles.badgeIndexText, isDark && { color: '#FBBF24' }]}>#{index + 1}</Text>
                </View>
              </View>

              {/* Middle row: Skill Info */}
              <View style={[styles.skillBox, { backgroundColor: isDark ? colors.surfaceVariant : '#F8FAFC', borderColor: colors.outline }]}>
                <View style={styles.skillTitleRow}>
                  <Text style={[styles.skillName, { color: colors.onSurface }]}>{item.name}</Text>
                  <View style={[styles.levelTag, isDark && { backgroundColor: 'rgba(56,189,248,0.18)' }]}>
                    <Text style={[styles.levelTagText, isDark && { color: '#7DD3FC' }]}>{levelLabel(item.level)}</Text>
                  </View>
                </View>

                {item.description ? (
                  <Text style={[styles.skillDesc, { color: colors.onSurfaceVariant }]} numberOfLines={2}>{item.description}</Text>
                ) : null}

                <View style={styles.tagRow}>
                  <View style={[styles.formatBadge, isDark && { backgroundColor: 'rgba(148,163,184,0.16)' }]}>
                    <Text style={[styles.formatBadgeText, isDark && { color: '#E2E8F0' }]}>{formatLabel(item.format)}</Text>
                  </View>
                  <View style={[styles.catBadge, isDark && { backgroundColor: 'rgba(168,85,247,0.2)' }]}>
                    <Text style={[styles.catBadgeText, isDark && { color: '#D8B4FE' }]}>{item.categoryName || 'Khác'}</Text>
                  </View>
                  {availLabel ? (
                    <View
                      style={[
                        styles.availBadge,
                        {
                          backgroundColor: isDark ? 'rgba(16,185,129,0.18)' : '#ECFDF5',
                          borderColor: isDark ? 'rgba(52,211,153,0.35)' : '#A7F3D0',
                        },
                      ]}
                    >
                      <Ionicons name="calendar-outline" size={11} color={isDark ? '#6EE7B7' : '#047857'} />
                      <Text style={[styles.availBadgeText, { color: isDark ? '#A7F3D0' : '#065F46' }]}>
                        Lịch rảnh: {availLabel}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              {/* Bottom footer: Stats & Action */}
              <View style={[styles.cardFooter, { borderTopColor: colors.outline }]}>
                <View style={styles.statsRow}>
                  <View style={styles.statItem}>
                    <Ionicons name="star" size={16} color="#F59E0B" />
                    <Text style={[styles.statScore, { color: colors.onSurface }]}>{item.userReputationScore ? item.userReputationScore.toFixed(1) : '0.0'}</Text>
                  </View>
                  <Text style={[styles.statDot, { color: colors.textMuted }]}>•</Text>
                  <Text style={[styles.statSessions, { color: colors.onSurfaceVariant }]}>{item.userCompletedSessions || 0} buổi hỗ trợ</Text>
                </View>
                <TouchableOpacity
                  style={[styles.connectBtn, { backgroundColor: colors.primary }]}
                  onPress={() => openTutorProfile(item)}
                >
                  <Text style={[styles.connectBtnText, { color: colors.onPrimary }]}>Kết nối</Text>
                  <Ionicons name="arrow-forward" size={16} color={colors.onPrimary} style={{ marginLeft: 4 }} />
                </TouchableOpacity>
              </View>
            </View>
            );
          })
        )}
      </ScrollView>

      {/* ── Modal Chi tiết Người hỗ trợ ────────── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { backgroundColor: colors.background }]}>
            {selectedSkill && (
              <>
                {/* Top Bar */}
                <View style={styles.modalTopBar}>
                  <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalTopBtn}>
                    <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
                  </TouchableOpacity>
                  <View style={[styles.modalHandle, { backgroundColor: colors.outlineVariant }]} />
                  <TouchableOpacity
                    onPress={() => {
                      if (!selectedSkill) return;
                      setModalVisible(false);
                      openChatWithUser(
                        router,
                        selectedSkill.userId,
                        selectedSkill.userFullName ?? 'Thành viên',
                        () =>
                          router.push({
                            pathname: '/profile/send-invitation' as any,
                            params: {
                              receiverId: selectedSkill.userId,
                              receiverName: selectedSkill.userFullName ?? 'Thành viên',
                              skillId: selectedSkill.id,
                              skillName: selectedSkill.name,
                            },
                          })
                      );
                    }}
                    style={styles.modalTopBtn}
                  >
                    <Ionicons name="chatbubble-ellipses-outline" size={24} color={colors.onSurface} />
                  </TouchableOpacity>
                </View>

                <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
                  {/* Header Profile Info */}
                  <View style={[styles.modalProfileHeader, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                    <View style={styles.modalAvatarWrap}>
                      {selectedSkill.userAvatarUrl ? (
                        <Image source={{ uri: selectedSkill.userAvatarUrl }} style={styles.modalAvatarImg} />
                      ) : (
                        <View style={styles.modalAvatarCircle}>
                          <Text style={styles.modalAvatarLetter}>
                            {selectedSkill.userFullName ? selectedSkill.userFullName.charAt(0).toUpperCase() : 'U'}
                          </Text>
                        </View>
                      )}
                      <View style={[styles.onlineDot, { borderColor: colors.surfaceCard }]} />
                    </View>
                    <View style={{ flex: 1, marginLeft: 14 }}>
                      <View style={styles.modalNameRow}>
                        <Text style={[styles.modalTutorName, { color: colors.onSurface }]} numberOfLines={1}>
                          {selectedSkill.userFullName || 'Thành viên'}
                        </Text>
                      </View>
                      <Text style={[styles.modalOccupation, { color: colors.onSurfaceVariant }]}>
                        {selectedSkill.userOccupation || selectedSkill.categoryName || 'Chuyên môn hỗ trợ'}
                      </Text>
                      <View style={styles.modalRatingRow}>
                        <View style={{ flexDirection: 'row', marginRight: 4 }}>
                          {[1, 2, 3, 4, 5].map((star) => (
                            <Ionicons
                              key={star}
                              name="star"
                              size={14}
                              color={selectedSkill.userReputationScore && star <= selectedSkill.userReputationScore ? "#F59E0B" : colors.outlineVariant}
                            />
                          ))}
                        </View>
                        <Text style={[styles.modalScoreText, { color: colors.onSurface }]}>
                          {selectedSkill.userReputationScore ? selectedSkill.userReputationScore.toFixed(1) : '0.0'}
                        </Text>
                        <Text style={[styles.modalSessionsText, { color: colors.onSurfaceVariant }]}>
                          ({selectedSkill.userCompletedSessions || 0} buổi)
                        </Text>
                      </View>
                      <View style={styles.modalLocRow}>
                        <Ionicons name="location-outline" size={13} color={colors.onSurfaceVariant} style={{ marginRight: 3 }} />
                        <Text style={[styles.modalLocText, { color: colors.onSurfaceVariant }]}>
                          {selectedSkill.userRegion || selectedSkill.region || 'Chưa cập nhật'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* 3-Column Summary Box */}
                  <View style={[styles.summaryCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                    <View style={styles.summaryCol}>
                      <Text style={[styles.summaryVal, { color: colors.onSurface }]}>{selectedSkill.userCompletedSessions || 0} buổi</Text>
                      <Text style={[styles.summaryLbl, { color: colors.onSurfaceVariant }]}>Hoàn thành</Text>
                    </View>
                    <View style={[styles.summaryDivider, { backgroundColor: colors.outline }]} />
                    <View style={styles.summaryCol}>
                      <View style={styles.summaryValueRow}>
                        <Text style={[styles.summaryVal, { color: colors.onSurface }]}>{selectedSkill.userReputationScore ? `${selectedSkill.userReputationScore.toFixed(1)}/5` : '—'}</Text>
                        {selectedSkill.userReputationScore ? <Ionicons name="star" size={14} color="#F59E0B" /> : null}
                      </View>
                      <Text style={[styles.summaryLbl, { color: colors.onSurfaceVariant }]}>Đánh giá</Text>
                    </View>
                    <View style={[styles.summaryDivider, { backgroundColor: colors.outline }]} />
                    <View style={styles.summaryCol}>
                      <Text style={[styles.summaryVal, { color: colors.onSurface }]}>—</Text>
                      <Text style={[styles.summaryLbl, { color: colors.onSurfaceVariant }]}>Phản hồi</Text>
                    </View>
                  </View>

                  {/* Tabs Row */}
                  <View style={[styles.modalTabsRow, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                    {[
                      { key: 'intro', label: 'Giới thiệu' },
                      { key: 'skills', label: 'Kỹ năng' },
                      { key: 'reviews', label: 'Đánh giá' },
                    ].map((tab) => {
                      const active = modalTab === tab.key;
                      return (
                        <TouchableOpacity
                          key={tab.key}
                          style={[styles.modalTabItem, active && { borderBottomColor: colors.primary }]}
                          onPress={() => setModalTab(tab.key as any)}
                        >
                          <Text style={[styles.modalTabText, { color: colors.onSurfaceVariant }, active && { color: colors.primary, fontWeight: 'bold' }]}>
                            {tab.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Tab Content Area */}
                  {modalTab === 'intro' && (
                    <View style={styles.tabContent}>
                      <View style={[styles.bioCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                        <Text style={[styles.bioText, { color: colors.onSurface }]}>
                          {selectedSkill.description || 'Chưa có lời giới thiệu chi tiết.'}
                        </Text>
                      </View>

                      <View style={[styles.tutorBadgeSection, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                        <View style={styles.tutorBadgeHeader}>
                          <Text style={[styles.tutorBadgeTitle, { color: colors.onSurface }]}>Huy hiệu đã đạt</Text>
                          <View style={[styles.tutorBadgeCount, isDark && { backgroundColor: 'rgba(139,92,246,0.22)' }]}>
                            <Text style={[styles.tutorBadgeCountText, isDark && { color: '#C4B5FD' }]}>{tutorBadges.length}</Text>
                          </View>
                        </View>
                        {tutorBadges.length > 0 ? (
                          <View style={styles.tutorBadgeGrid}>
                            {tutorBadges.map((badge) => {
                              const visual = getBadgeVisual(badge.code);
                              return (
                                <View key={badge.id} style={[styles.tutorBadgeCard, { backgroundColor: colors.surfaceVariant }]}>
                                  <View style={[styles.tutorBadgeIcon, { backgroundColor: isDark ? `${visual.color}26` : visual.background }]}>
                                    <Ionicons name={visual.icon} size={20} color={visual.color} />
                                  </View>
                                  <Text style={[styles.tutorBadgeName, { color: colors.onSurface }]} numberOfLines={2}>{badge.name}</Text>
                                </View>
                              );
                            })}
                          </View>
                        ) : (
                          <Text style={[styles.tutorBadgeEmpty, { color: colors.textMuted }]}>Người này chưa đạt huy hiệu nào.</Text>
                        )}
                      </View>

                      <View style={[styles.infoCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                        <View style={[styles.infoRowItem, { borderBottomColor: colors.outline }]}>
                          <Text style={[styles.infoRowLabel, { color: colors.onSurfaceVariant }]}>Khu vực</Text>
                          <Text style={[styles.infoRowValue, { color: colors.onSurface }]}>{selectedSkill.userRegion || selectedSkill.region || '—'}</Text>
                        </View>
                        <View style={[styles.infoRowItem, { borderBottomColor: colors.outline }]}>
                          <Text style={[styles.infoRowLabel, { color: colors.onSurfaceVariant }]}>Thời gian rảnh</Text>
                          <Text style={[styles.infoRowValue, { color: colors.onSurface }]}>
                            {selectedSkill.availabilitySummary || selectedSkill.freeTime || '—'}
                          </Text>
                        </View>
                        <View style={[styles.infoRowItem, { borderBottomColor: colors.outline }]}>
                          <Text style={[styles.infoRowLabel, { color: colors.onSurfaceVariant }]}>Hình thức</Text>
                          <Text style={[styles.infoRowValue, { color: colors.onSurface }]}>{formatLabel(selectedSkill.format) || '—'}</Text>
                        </View>
                        <View style={[styles.infoRowItem, { borderBottomWidth: 0, paddingBottom: 0 }]}>
                          <Text style={[styles.infoRowLabel, { color: colors.onSurfaceVariant }]}>Thời lượng</Text>
                          <Text style={[styles.infoRowValue, { color: colors.onSurface }]}>{selectedSkill.duration ? `${selectedSkill.duration} phút / buổi` : '—'}</Text>
                        </View>
                      </View>
                    </View>
                  )}

                  {modalTab === 'skills' && (
                    <View style={styles.tabContent}>
                      <View style={[styles.skillDetailCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                        <View style={styles.skillTitleHeader}>
                          <Text style={[styles.skillDetailTitle, { color: colors.onSurface }]}>{selectedSkill.name}</Text>
                          <View style={[styles.levelTag, isDark && { backgroundColor: 'rgba(56,189,248,0.18)' }]}>
                            <Text style={[styles.levelTagText, isDark && { color: '#7DD3FC' }]}>{levelLabel(selectedSkill.level)}</Text>
                          </View>
                        </View>
                        <View style={[styles.tagRow, { marginVertical: 8 }]}>
                          <View style={[styles.catBadge, isDark && { backgroundColor: 'rgba(168,85,247,0.2)' }]}>
                            <Text style={[styles.catBadgeText, isDark && { color: '#D8B4FE' }]}>{selectedSkill.categoryName || 'Chuyên môn'}</Text>
                          </View>
                          <View style={[styles.formatBadge, isDark && { backgroundColor: 'rgba(148,163,184,0.16)' }]}>
                            <Text style={[styles.formatBadgeText, isDark && { color: '#E2E8F0' }]}>{formatLabel(selectedSkill.format)}</Text>
                          </View>
                        </View>
                        <Text style={[styles.skillDetailDesc, { color: colors.onSurfaceVariant }]}>
                          {selectedSkill.description || 'Chưa có mô tả chi tiết cho kỹ năng này.'}
                        </Text>
                        {selectedSkill.freeTime ? (
                          <View style={[styles.skillFreeTimeBox, isDark && { backgroundColor: 'rgba(56,189,248,0.16)' }]}>
                            <Ionicons name="time-outline" size={16} color={isDark ? '#7DD3FC' : '#0284C7'} style={{ marginRight: 6 }} />
                            <Text style={[styles.skillFreeTimeText, isDark && { color: '#BAE6FD' }]}>Lịch rảnh: {selectedSkill.freeTime}</Text>
                          </View>
                        ) : null}
                      </View>

                      <TouchableOpacity
                        style={[
                          styles.evidenceButton,
                          isDark && { backgroundColor: 'rgba(16,185,129,0.14)', borderColor: 'rgba(52,211,153,0.35)' },
                        ]}
                        activeOpacity={0.82}
                        onPress={() => openSkillEvidence(selectedSkill)}
                        accessibilityRole="button"
                        accessibilityLabel={`Xem minh chứng kỹ năng ${selectedSkill.name}`}
                      >
                        <View style={[styles.evidenceButtonIcon, isDark && { backgroundColor: 'rgba(52,211,153,0.2)' }]}>
                          <Ionicons name="shield-checkmark-outline" size={21} color={isDark ? '#34D399' : '#047857'} />
                        </View>
                        <View style={styles.evidenceButtonTextWrap}>
                          <Text style={[styles.evidenceButtonTitle, isDark && { color: '#A7F3D0' }]}>Xem minh chứng kỹ năng</Text>
                          <Text style={[styles.evidenceButtonSubtitle, isDark && { color: '#6EE7B7' }]}>Ảnh, chứng chỉ và tài liệu người hỗ trợ đã đăng</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color={colors.primary} />
                      </TouchableOpacity>
                    </View>
                  )}

                  {modalTab === 'reviews' && (
                    <View style={styles.tabContent}>
                      <View style={[styles.reviewSummaryBox, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                        <Text style={[styles.reviewSummaryScore, { color: colors.onSurface }]}>{selectedSkill.userReputationScore ? selectedSkill.userReputationScore.toFixed(1) : '0.0'} / 5.0</Text>
                        <View style={{ flexDirection: 'row', marginVertical: 4 }}>
                          {[1, 2, 3, 4, 5].map((s) => (
                            <Ionicons
                              key={s}
                              name="star"
                              size={16}
                              color={selectedSkill.userReputationScore && s <= selectedSkill.userReputationScore ? "#F59E0B" : colors.outlineVariant}
                            />
                          ))}
                        </View>
                        <Text style={[styles.reviewSummaryCount, { color: colors.onSurfaceVariant }]}>Dựa trên {selectedSkill.userCompletedSessions || 0} buổi hỗ trợ</Text>
                      </View>

                      {loadingRatings ? (
                        <ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />
                      ) : tutorRatings.length > 0 ? (
                        tutorRatings.map(rating => (
                          <View key={rating.id} style={[styles.reviewCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}>
                            <View style={styles.reviewHeader}>
                              <Avatar uri={rating.reviewerAvatarUrl} name={rating.reviewerName} size={36} />
                              <View style={styles.reviewInfo}>
                                <Text style={[styles.reviewerName, { color: colors.onSurface }]}>{rating.reviewerName}</Text>
                                <Text style={[styles.reviewDate, { color: colors.onSurfaceVariant }]}>{new Date(rating.createdAt).toLocaleDateString('vi-VN')}</Text>
                              </View>
                              <View style={{ flexDirection: 'row' }}>
                                {[1, 2, 3, 4, 5].map(s => (
                                  <Ionicons key={s} name={s <= rating.overallStars ? 'star' : 'star-outline'} size={14} color="#F59E0B" />
                                ))}
                              </View>
                            </View>
                            {rating.comment ? (
                              <Text style={[styles.reviewComment, { color: colors.onSurfaceVariant }]}>{rating.comment}</Text>
                            ) : null}
                          </View>
                        ))
                      ) : (
                        <View style={{ paddingVertical: 24, alignItems: 'center', backgroundColor: colors.surfaceCard, borderRadius: Radius.lg, borderWidth: 1, borderColor: colors.outline }}>
                          <Ionicons name="chatbubbles-outline" size={32} color={colors.textMuted} style={{ marginBottom: 8 }} />
                          <Text style={{ color: colors.onSurfaceVariant, fontStyle: 'italic', fontSize: 13 }}>
                            Chưa có bài đánh giá chi tiết nào.
                          </Text>
                        </View>
                      )}
                    </View>
                  )}
                </ScrollView>

                {/* Fixed Footer Buttons */}
                <View style={[styles.modalBottomBar, { backgroundColor: colors.surface, borderTopColor: colors.outline }]}>
                  <TouchableOpacity
                    style={[styles.btnChat, { backgroundColor: colors.surfaceCard, borderColor: colors.secondary }]}
                    onPress={() => {
                      if (!selectedSkill) return;
                      setModalVisible(false);
                      openChatWithUser(
                        router,
                        selectedSkill.userId,
                        selectedSkill.userFullName ?? 'Thành viên',
                        () =>
                          router.push({
                            pathname: '/profile/send-invitation' as any,
                            params: {
                              receiverId: selectedSkill.userId,
                              receiverName: selectedSkill.userFullName ?? 'Thành viên',
                              skillId: selectedSkill.id,
                              skillName: selectedSkill.name,
                            },
                          })
                      );
                    }}
                  >
                    <Ionicons name="chatbubble-outline" size={18} color={colors.secondary} style={{ marginRight: 6 }} />
                    <Text style={[styles.btnChatText, { color: colors.secondary }]}>Nhắn tin</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.btnInvite}
                    onPress={() => {
                      setModalVisible(false);
                      if (selectedSkill) {
                        router.push({
                          pathname: '/profile/send-invitation' as any,
                          params: {
                            receiverId: selectedSkill.userId,
                            receiverName: selectedSkill.userFullName ?? 'Thành viên',
                            skillId: selectedSkill.id,
                            skillName: selectedSkill.name,
                          },
                        });
                      }
                    }}
                  >
                    <Ionicons name="calendar-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
                    <Text style={styles.btnInviteText}>Gửi lời mời</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>

      {/* ── Modal Bộ lọc nâng cao ───────────────────────────────────────── */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={filterModalVisible}
        onRequestClose={() => setFilterModalVisible(false)}
      >
        <View style={styles.filterModalOverlay}>
          <Pressable
            style={styles.filterModalBackdrop}
            onPress={() => setFilterModalVisible(false)}
          />
          <View style={[styles.filterModalSheet, { backgroundColor: colors.surface, borderColor: colors.outline }]}>
            <View style={[styles.filterModalHandle, { backgroundColor: colors.outlineVariant }]} />
            <View style={[styles.filterModalHeader, { borderBottomColor: colors.outline }]}>
              <Text style={[styles.filterModalTitle, { color: colors.onSurface }]}>Bộ lọc nâng cao</Text>
              <TouchableOpacity
                onPress={() => setFilterModalVisible(false)}
                style={[styles.filterCloseBtn, { backgroundColor: isDark ? colors.surfaceCard : '#F1F5F9' }]}
                accessibilityRole="button"
                accessibilityLabel="Đóng bộ lọc"
              >
                <Ionicons name="close" size={20} color={colors.onSurface} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.filterModalBody}>
              {/* Hình thức hỗ trợ */}
              <View style={styles.filterGroup}>
                <Text style={[styles.filterGroupTitle, { color: colors.onSurface }]}>Hình thức hỗ trợ</Text>
                <View style={styles.filterChipWrap}>
                  {[
                    { label: 'Tất cả', value: null, icon: 'apps-outline' as IoniconName },
                    { label: 'Trực tuyến', value: 'ONLINE', icon: 'videocam-outline' as IoniconName },
                    { label: 'Trực tiếp', value: 'OFFLINE', icon: 'people-outline' as IoniconName },
                    { label: 'Cả hai', value: 'BOTH', icon: 'git-compare-outline' as IoniconName },
                  ].map((item) => {
                    const active = draftFormat === item.value;
                    return (
                      <TouchableOpacity
                        key={item.label}
                        style={[
                          styles.formatPill,
                          { backgroundColor: isDark ? colors.surfaceCard : '#F1F5F9', borderWidth: 1, borderColor: colors.outline },
                          active && {
                            backgroundColor: isDark ? 'rgba(56,189,248,0.18)' : '#E0F2FE',
                            borderColor: isDark ? '#38BDF8' : '#0284C7',
                          },
                        ]}
                        onPress={() => setDraftFormat(active && item.value !== null ? null : item.value)}
                      >
                        <Ionicons name={item.icon} size={14} color={active ? (isDark ? '#7DD3FC' : '#0284C7') : colors.onSurfaceVariant} />
                        <Text
                          style={[
                            styles.formatPillText,
                            { color: colors.onSurfaceVariant },
                            active && { color: isDark ? '#7DD3FC' : '#0284C7', fontWeight: '700' },
                          ]}
                        >
                          {item.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Rảnh theo Thứ */}
              <View style={styles.filterGroup}>
                <Text style={[styles.filterGroupTitle, { color: colors.onSurface }]}>Rảnh theo Thứ</Text>
                <View style={styles.filterChipWrap}>
                  {DAY_OF_WEEK_OPTIONS.map((day) => {
                    const active = draftDayOfWeek === day.value;
                    return (
                      <TouchableOpacity
                        key={day.label}
                        style={[
                          styles.formatPill,
                          { backgroundColor: isDark ? colors.surfaceCard : '#F1F5F9', borderWidth: 1, borderColor: colors.outline },
                          active && {
                            backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#ECFDF5',
                            borderColor: isDark ? '#34D399' : '#059669',
                          },
                        ]}
                        onPress={() => setDraftDayOfWeek(active && day.value !== null ? null : day.value)}
                      >
                        <Ionicons
                          name="calendar-outline"
                          size={13}
                          color={active ? (isDark ? '#6EE7B7' : '#047857') : colors.onSurfaceVariant}
                        />
                        <Text
                          style={[
                            styles.formatPillText,
                            { color: colors.onSurfaceVariant },
                            active && { color: isDark ? '#6EE7B7' : '#047857', fontWeight: '700' },
                          ]}
                        >
                          {day.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Khu vực / Tỉnh thành */}
              <View style={styles.filterGroup}>
                <Text style={[styles.filterGroupTitle, { color: colors.onSurface }]}>Khu vực / Tỉnh thành</Text>
                <View style={styles.filterChipWrap}>
                  {[
                    { label: 'Toàn quốc', value: '' },
                    { label: 'TP. HCM', value: 'HCM' },
                    { label: 'Hà Nội', value: 'Hà Nội' },
                    { label: 'Đà Nẵng', value: 'Đà Nẵng' },
                    { label: 'Cần Thơ', value: 'Cần Thơ' },
                    { label: 'Hải Phòng', value: 'Hải Phòng' },
                    { label: 'Huế', value: 'Huế' },
                  ].map((reg) => {
                    const active = draftRegion.trim().toLowerCase() === reg.value.toLowerCase();
                    return (
                      <TouchableOpacity
                        key={reg.label}
                        style={[
                          styles.regionPill,
                          { backgroundColor: colors.surfaceCard, borderColor: colors.outline },
                          active && {
                            backgroundColor: isDark ? colors.primary : '#0F172A',
                            borderColor: isDark ? colors.primary : '#0F172A',
                          },
                        ]}
                        onPress={() => setDraftRegion(active && reg.value !== '' ? '' : reg.value)}
                      >
                        <Ionicons
                          name="location-outline"
                          size={14}
                          color={active ? (isDark ? colors.onPrimary : '#fff') : colors.onSurfaceVariant}
                          style={{ marginRight: 4 }}
                        />
                        <Text
                          style={[
                            styles.regionPillText,
                            { color: colors.onSurfaceVariant },
                            active && { color: isDark ? colors.onPrimary : '#fff', fontWeight: '700' },
                          ]}
                        >
                          {reg.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <View style={[styles.regionInputWrap, { backgroundColor: isDark ? colors.surfaceCard : '#F8FAFC', borderColor: colors.outline }]}>
                  <Ionicons name="search-outline" size={16} color={colors.onSurfaceVariant} />
                  <TextInput
                    style={[styles.regionInput, { color: colors.onSurface }]}
                    placeholder="Hoặc nhập tên tỉnh/thành khác..."
                    placeholderTextColor={colors.textMuted}
                    value={draftRegion}
                    onChangeText={setDraftRegion}
                  />
                  {draftRegion.length > 0 && (
                    <TouchableOpacity onPress={() => setDraftRegion('')}>
                      <Ionicons name="close-circle" size={16} color={colors.onSurfaceVariant} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Sắp xếp kết quả */}
              <View style={styles.filterGroup}>
                <Text style={[styles.filterGroupTitle, { color: colors.onSurface }]}>Sắp xếp kết quả</Text>
                <View style={styles.filterChipWrap}>
                  {EXPLORE_SORT_OPTIONS.map((opt) => {
                    const active = draftSortBy === opt.value;
                    return (
                      <TouchableOpacity
                        key={opt.value}
                        style={[
                          styles.formatPill,
                          { backgroundColor: isDark ? colors.surfaceCard : '#F1F5F9', borderWidth: 1, borderColor: colors.outline },
                          active && {
                            backgroundColor: isDark ? 'rgba(245,158,11,0.18)' : '#FEF3C7',
                            borderColor: isDark ? '#FBBF24' : '#D97706',
                          },
                        ]}
                        onPress={() => setDraftSortBy(opt.value)}
                      >
                        <Ionicons
                          name={opt.value === 'reputation_desc' ? 'star-outline' : opt.value === 'sessions_desc' ? 'checkmark-done-outline' : 'swap-vertical-outline'}
                          size={14}
                          color={active ? (isDark ? '#FDE68A' : '#B45309') : colors.onSurfaceVariant}
                        />
                        <Text
                          style={[
                            styles.formatPillText,
                            { color: colors.onSurfaceVariant },
                            active && { color: isDark ? '#FDE68A' : '#B45309', fontWeight: '700' },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <View style={[styles.filterModalFooter, { borderTopColor: colors.outline, backgroundColor: colors.surface }]}>
              <TouchableOpacity
                style={[styles.filterResetBtn, { backgroundColor: isDark ? colors.surfaceCard : '#F1F5F9', borderColor: colors.outline }]}
                onPress={resetDraftFilters}
              >
                <Text style={[styles.filterResetText, { color: colors.onSurface }]}>Đặt lại</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.filterApplyBtn, { backgroundColor: colors.primary }]}
                onPress={applyFilters}
              >
                <Ionicons name="checkmark" size={18} color={colors.onPrimary} />
                <Text style={[styles.filterApplyText, { color: colors.onPrimary }]}>Áp dụng</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: { paddingHorizontal: Spacing.md, paddingTop: Spacing.sm, paddingBottom: Spacing.sm, backgroundColor: '#fff' },
  headerTitle: { fontSize: 24, fontWeight: 'bold', color: Colors.textPrimary },
  headerSub: { fontSize: 13, color: Colors.textMuted, marginTop: 2 },

  // Search bar
  searchContainer: { flexDirection: 'row', paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Colors.border, gap: 8 },
  searchBar: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#F1F5F9', borderRadius: Radius.lg, paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, fontSize: 14, color: Colors.textPrimary },
  searchButton: { width: 42, height: 42, backgroundColor: Colors.primary, borderRadius: Radius.lg, justifyContent: 'center', alignItems: 'center', position: 'relative' },
  filterBadge: {
    position: 'absolute', top: -5, right: -5,
    minWidth: 18, height: 18, borderRadius: 9,
    paddingHorizontal: 4, backgroundColor: '#EF4444',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5,
  },
  filterBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  activeFilterBar: { borderBottomWidth: 1, paddingVertical: 8 },
  activeFilterRow: { paddingHorizontal: Spacing.md, gap: 8, alignItems: 'center' },
  activeChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: Radius.full, borderWidth: 1,
  },
  activeChipText: { fontSize: 12, fontWeight: '600' },
  clearAllInlineBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  filterModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  filterModalBackdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  filterModalSheet: {
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    maxHeight: '84%', borderTopWidth: 1,
    paddingTop: 10,
  },
  filterModalHandle: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 8 },
  filterModalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.md, paddingBottom: 12, borderBottomWidth: 1,
  },
  filterModalTitle: { fontSize: 17, fontWeight: '800' },
  filterCloseBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  filterModalBody: { padding: Spacing.md, gap: 18, paddingBottom: 20 },
  filterGroup: { gap: 10 },
  filterGroupTitle: { fontSize: 14, fontWeight: '700' },
  filterChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  regionInputWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderWidth: 1, borderRadius: Radius.lg,
    paddingHorizontal: 12, height: 40, marginTop: 4,
  },
  regionInput: { flex: 1, fontSize: 13.5 },
  filterModalFooter: {
    flexDirection: 'row', gap: 10,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
    borderTopWidth: 1,
  },
  filterResetBtn: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingVertical: 12, borderRadius: Radius.lg, borderWidth: 1,
  },
  filterResetText: { fontSize: 14, fontWeight: '700' },
  filterApplyBtn: {
    flex: 1.6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, borderRadius: Radius.lg,
  },
  filterApplyText: { fontSize: 14, fontWeight: '800' },

  scrollContent: { paddingBottom: 40 },

  sectionContainer: { marginTop: Spacing.md, paddingHorizontal: Spacing.md },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 8 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pillRow: { gap: 8, paddingBottom: 4 },

  // Category Grid (responsive percentage width immune to scrollbar / subpixel rounding)
  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 4 },
  categoryCard: {
    minHeight: 108,
    backgroundColor: '#fff',
    borderRadius: Radius.lg,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 3,
    elevation: 1,
  },
  categoryCardActive: { borderWidth: 1.5 },
  catIconCircle: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#F8FAFC', justifyContent: 'center', alignItems: 'center', marginBottom: 6 },
  catCardName: { minHeight: 30, fontSize: 12, lineHeight: 15, fontWeight: '600', color: '#334155', textAlign: 'center' },
  catCardNameActive: { fontWeight: '700' },
  catStatText: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  catStatTextActive: { fontWeight: '600' },

  // Trending pills
  trendingPill: { backgroundColor: '#FFF7ED', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, borderWidth: 1, borderColor: '#FFEDD5' },
  trendingPillActive: { backgroundColor: '#EA580C', borderColor: '#EA580C' },
  trendingPillText: { fontSize: 12, color: '#C2410C', fontWeight: '600' },
  trendingPillTextActive: { color: '#fff', fontWeight: '700' },

  formatPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#F1F5F9', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16 },
  formatPillActive: { backgroundColor: '#E0F2FE', borderWidth: 1, borderColor: '#0284C7' },
  formatPillText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' },
  formatPillTextActive: { color: '#0284C7', fontWeight: '700' },

  regionPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: Colors.border },
  regionPillActive: { backgroundColor: '#0F172A', borderColor: '#0F172A' },
  regionPillText: { fontSize: 12, color: Colors.textSecondary },
  regionPillTextActive: { color: '#fff', fontWeight: '600' },

  // Result header
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingHorizontal: Spacing.md, marginTop: Spacing.lg, marginBottom: Spacing.sm, flexWrap: 'wrap' },
  resultTitleGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  resultTitle: { fontSize: 16, fontWeight: 'bold', color: Colors.textPrimary },
  clearFilterText: { fontSize: 13, color: '#DC2626', fontWeight: '600' },
  viewToggle: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.full, padding: 3, borderWidth: 1, gap: 2 },
  viewToggleBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: Radius.full },
  viewToggleText: { fontSize: 12, fontWeight: '700' },
  availBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, borderWidth: 1 },
  availBadgeText: { fontSize: 11, fontWeight: '600' },

  // Loading & Empty
  loadingBox: { padding: 40, alignItems: 'center' },
  emptyBox: { margin: Spacing.md, padding: 32, backgroundColor: '#fff', borderRadius: Radius.xl, alignItems: 'center', borderWidth: 1, borderColor: Colors.border, borderStyle: 'dashed' },
  emptyIconWrap: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#F1F5F9', justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: 'bold', color: Colors.textPrimary, marginBottom: 6, textAlign: 'center' },
  emptyDesc: { fontSize: 13, color: Colors.textMuted, textAlign: 'center', lineHeight: 20 },

  // Tutor Cards
  card: { backgroundColor: '#fff', marginHorizontal: Spacing.md, marginBottom: Spacing.md, borderRadius: Radius.xl, padding: Spacing.md, borderWidth: 1, borderColor: Colors.border, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23 },
  avatarFallback: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#0284C7', justifyContent: 'center', alignItems: 'center' },
  avatarLetter: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  tutorInfo: { flex: 1, marginLeft: 12 },
  tutorNameRow: { flexDirection: 'row', alignItems: 'center' },
  tutorName: { fontSize: 16, fontWeight: 'bold', color: Colors.textPrimary },
  tutorSub: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  tutorLocationRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 3 },
  tutorLocationText: { fontSize: 12, color: Colors.textMuted },
  badgeIndex: { backgroundColor: '#FFF7ED', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, borderWidth: 1, borderColor: '#FFEDD5' },
  badgeIndexText: { fontSize: 12, fontWeight: 'bold', color: '#D97706' },

  skillBox: { backgroundColor: '#F8FAFC', padding: 12, borderRadius: Radius.lg, marginBottom: 12, borderWidth: 1, borderColor: '#F1F5F9' },
  skillTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  skillName: { fontSize: 16, fontWeight: '700', color: '#0F172A', flex: 1, marginRight: 8 },
  levelTag: { backgroundColor: '#E0F2FE', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  levelTagText: { fontSize: 11, fontWeight: '600', color: '#0369A1' },
  skillDesc: { fontSize: 13, color: '#475569', lineHeight: 18, marginBottom: 8 },

  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  formatBadge: { backgroundColor: '#F1F5F9', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  formatBadgeText: { fontSize: 11, color: '#334155', fontWeight: '500' },
  catBadge: { backgroundColor: '#F3E8FF', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 },
  catBadgeText: { fontSize: 11, color: '#6B21A8', fontWeight: '500' },

  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  statItem: { flexDirection: 'row', alignItems: 'center' },
  statScore: { fontSize: 14, fontWeight: 'bold', color: '#0F172A', marginLeft: 4 },
  statDot: { marginHorizontal: 6, color: Colors.textMuted },
  statSessions: { fontSize: 13, color: Colors.textMuted },

  connectBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.primary, paddingHorizontal: 16, paddingVertical: 8, borderRadius: Radius.lg },
  connectBtnText: { color: '#fff', fontSize: 13, fontWeight: '600' },

  // Modal (Giao diện mới theo ảnh tham khảo)
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalContainer: { backgroundColor: '#F8FAFC', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16, maxHeight: '92%', flex: 1 },
  modalTopBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingHorizontal: 4 },
  modalTopBtn: { padding: 4 },
  modalHandle: { width: 40, height: 5, borderRadius: 3, backgroundColor: '#CBD5E1' },

  modalProfileHeader: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 16, borderRadius: Radius.xl, borderWidth: 1, borderColor: '#F1F5F9', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.03, shadowRadius: 4, elevation: 1 },
  modalAvatarWrap: { position: 'relative' },
  modalAvatarImg: { width: 68, height: 68, borderRadius: 34 },
  modalAvatarCircle: { width: 68, height: 68, borderRadius: 34, backgroundColor: '#E0F2FE', justifyContent: 'center', alignItems: 'center' },
  modalAvatarLetter: { color: '#0284C7', fontSize: 26, fontWeight: 'bold' },
  onlineDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#10B981', borderWidth: 2, borderColor: '#fff', position: 'absolute', right: 2, bottom: 2 },

  modalNameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  modalTutorName: { fontSize: 18, fontWeight: 'bold', color: '#0F172A', flex: 1, marginRight: 8 },
  modalOccupation: { fontSize: 13, color: '#64748B', marginBottom: 6 },
  modalRatingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  modalScoreText: { fontSize: 13, fontWeight: 'bold', color: '#0F172A', marginRight: 4 },
  modalSessionsText: { fontSize: 12, color: '#64748B' },
  modalLocRow: { flexDirection: 'row', alignItems: 'center' },
  modalLocText: { fontSize: 12, color: '#64748B' },

  summaryCard: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: Radius.lg, paddingVertical: 14, marginVertical: 14, borderWidth: 1, borderColor: '#F1F5F9', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.02, shadowRadius: 3, elevation: 1 },
  summaryCol: { flex: 1, alignItems: 'center' },
  summaryVal: { fontSize: 15, fontWeight: 'bold', color: '#0F172A' },
  summaryValueRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  summaryLbl: { fontSize: 12, color: '#64748B', marginTop: 2 },
  summaryDivider: { width: 1, backgroundColor: '#E2E8F0', height: '70%', alignSelf: 'center' },

  modalTabsRow: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: Radius.lg, marginBottom: 14, borderWidth: 1, borderColor: '#F1F5F9' },
  modalTabItem: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  modalTabItemActive: { borderBottomColor: '#0D9488' },
  modalTabText: { fontSize: 14, color: '#64748B', fontWeight: '500' },
  modalTabTextActive: { color: '#0D9488', fontWeight: 'bold' },

  tabContent: { paddingBottom: 20 },
  bioCard: { backgroundColor: '#fff', borderRadius: Radius.lg, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#F1F5F9' },
  bioText: { fontSize: 14, color: '#334155', lineHeight: 22 },
  tutorBadgeSection: { backgroundColor: '#fff', borderRadius: Radius.lg, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#F1F5F9' },
  tutorBadgeHeader: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 },
  tutorBadgeTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  tutorBadgeCount: { minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDE9FE' },
  tutorBadgeCountText: { fontSize: 11, fontWeight: '700', color: '#7C3AED' },
  tutorBadgeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tutorBadgeCard: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9, borderRadius: Radius.md, backgroundColor: '#F8FAFC' },
  tutorBadgeIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tutorBadgeName: { flex: 1, fontSize: 12, fontWeight: '600', color: '#334155' },
  tutorBadgeEmpty: { fontSize: 12, color: Colors.textMuted, fontStyle: 'italic' },
  infoCard: { backgroundColor: '#fff', borderRadius: Radius.lg, padding: 16, borderWidth: 1, borderColor: '#F1F5F9' },
  infoRowItem: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  infoRowLabel: { fontSize: 13, color: '#64748B' },
  infoRowValue: { fontSize: 13, fontWeight: '600', color: '#0F172A', flex: 1, textAlign: 'right', marginLeft: 16 },

  skillDetailCard: { backgroundColor: '#fff', borderRadius: Radius.lg, padding: 16, borderWidth: 1, borderColor: '#F1F5F9' },
  skillTitleHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  skillDetailTitle: { fontSize: 16, fontWeight: 'bold', color: '#0F172A', flex: 1, marginRight: 8 },
  skillDetailDesc: { fontSize: 14, color: '#475569', lineHeight: 22, marginTop: 4 },
  skillFreeTimeBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E0F2FE', padding: 10, borderRadius: Radius.md, marginTop: 12 },
  skillFreeTimeText: { fontSize: 13, color: '#0369A1', fontWeight: '500' },
  evidenceButton: {
    flexDirection: 'row', alignItems: 'center', gap: 11, marginTop: 12,
    backgroundColor: '#ECFDF5', borderRadius: Radius.lg, padding: 13,
    borderWidth: 1, borderColor: '#A7F3D0',
  },
  evidenceButtonIcon: {
    width: 42, height: 42, borderRadius: 14, backgroundColor: '#D1FAE5',
    alignItems: 'center', justifyContent: 'center',
  },
  evidenceButtonTextWrap: { flex: 1 },
  evidenceButtonTitle: { fontSize: 13, fontWeight: '800', color: '#065F46' },
  evidenceButtonSubtitle: { fontSize: 11, lineHeight: 16, color: '#047857', marginTop: 2 },

  reviewSummaryBox: { backgroundColor: '#fff', borderRadius: Radius.lg, padding: 16, alignItems: 'center', marginBottom: 12, borderWidth: 1, borderColor: '#F1F5F9' },
  reviewSummaryScore: { fontSize: 24, fontWeight: 'bold', color: '#0F172A' },
  reviewSummaryCount: { fontSize: 12, color: '#64748B', marginTop: 2 },

  modalBottomBar: { flexDirection: 'row', gap: 12, paddingTop: 12, paddingBottom: 4, borderTopWidth: 1, borderTopColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  btnChat: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: Radius.lg, backgroundColor: '#fff', borderWidth: 1.5, borderColor: '#0D9488' },
  btnChatText: { fontSize: 15, fontWeight: 'bold', color: '#0D9488' },
  btnInvite: { flex: 1.2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 13, borderRadius: Radius.lg, backgroundColor: '#2563EB' },
  btnInviteText: { color: '#fff', fontWeight: '600', fontSize: 14 },

  // Review items
  reviewCard: {
    backgroundColor: '#fff',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.sm,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  reviewInfo: { flex: 1, marginLeft: 10 },
  reviewerName: { fontSize: 14, fontWeight: '700', color: Colors.textPrimary },
  reviewDate: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  reviewComment: { fontSize: 13, color: Colors.textSecondary, lineHeight: 18, marginTop: 4 },
});
