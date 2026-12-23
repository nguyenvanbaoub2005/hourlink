import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Modal, FlatList, ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@constants/Colors';
import { useTheme } from '@theme';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import SkillApi from '@api/skill';
import HelpRequestApi from '@api/helprequest';
import AiMatchingApi from '@api/aimatching';
import RegionPickerModal from '@components/RegionPickerModal';
import { showAppAlert } from '@components/AppAlertModal';
import {
  executeOfflineMutation,
  getLocalCategories,
  saveCategoriesToLocal,
  useNetwork,
} from '@offline';
import { classifySkillOnDevice, normalizeVi } from '@/ai/onDeviceAi';
import { safeGoBack } from '@utils/navigation';

// ─── Types ─────────────────────────────────────────────────
type Category = { id: string; name: string };
type DurOption = { label: string; minutes: number; credit: number };

const DURATION_OPTIONS: DurOption[] = [
  { label: '30 phút',  minutes: 30,  credit: 0.5 },
  { label: '1 giờ',   minutes: 60,  credit: 1   },
  { label: '1,5 giờ', minutes: 90,  credit: 1.5 },
  { label: '2 giờ',   minutes: 120, credit: 2   },
];

const LEVELS = [
  { value: 'BEGINNER',     label: 'Mới bắt đầu' },
  { value: 'INTERMEDIATE', label: 'Trung bình' },
  { value: 'ADVANCED',     label: 'Nâng cao' },
  { value: 'EXPERT',       label: 'Chuyên gia' },
];

const FORMAT_MAP = {
  'Online':    'ONLINE',
  'Trực tiếp': 'OFFLINE',
  'Cả hai':   'BOTH',
};

// ─── Component ─────────────────────────────────────────────
export default function PostScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const { isOffline } = useNetwork();
  const params = useLocalSearchParams<{ editId?: string; editType?: 'needHelp' | 'shareSkill'; initialData?: string }>();
  const { editId, editType, initialData } = params;

  const [activeTab, setActiveTab] = useState<'needHelp' | 'shareSkill'>('needHelp');
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // ── Shared ──────────────────────────────────────────────
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [format, setFormat] = useState('Online');
  const [selectedDur, setSelectedDur] = useState<DurOption>(DURATION_OPTIONS[1]);
  const [category, setCategory] = useState<Category | null>(null);
  const [isPredictingCat, setIsPredictingCat] = useState(false);
  const [offlineAiHint, setOfflineAiHint] = useState<string | null>(null);
  const [region, setRegion] = useState('');

  // ── Skill-only ─────────────────────────────────────────
  const [level, setLevel] = useState('');
  const [freeTime, setFreeTime] = useState('');   // Thời gian rảnh

  // ── HelpRequest-only ───────────────────────────────────
  const [currentLevel, setCurrentLevel] = useState('');
  const [desiredTime, setDesiredTime] = useState('');  // Thời gian mong muốn

  // ── Modals ─────────────────────────────────────────────
  const [showCatModal, setShowCatModal] = useState(false);
  const [showDurModal, setShowDurModal] = useState(false);
  const [showLevelModal, setShowLevelModal] = useState(false);

  // ── Fetch categories (có cache ngoại tuyến) ────────────
  useEffect(() => {
    const order = ['Lập trình', 'Ngôn ngữ', 'Thiết kế', 'Kinh doanh', 'Giáo dục', 'Sức khỏe', 'Nghệ thuật', 'Khác'];
    const sortCats = (list: Category[]) =>
      [...list].sort((a, b) => {
        const idxA = order.indexOf(a.name);
        const idxB = order.indexOf(b.name);
        if (idxA !== -1 && idxB !== -1) return idxA - idxB;
        if (a.name === 'Khác') return 1;
        if (b.name === 'Khác') return -1;
        return 0;
      });

    let active = true;
    const loadFromCache = async () => {
      const cached = await getLocalCategories();
      if (active && cached.items.length > 0) {
        setCategories(sortCats(cached.items as Category[]));
      }
    };

    if (isOffline) {
      void loadFromCache().finally(() => {
        if (active) setLoadingCats(false);
      });
      return () => { active = false; };
    }

    SkillApi.getCategories()
      .then(res => {
        const sorted = sortCats(res.data.data ?? []);
        if (active) setCategories(sorted);
        if (sorted.length > 0) void saveCategoriesToLocal(sorted);
      })
      .catch(() => {
        void loadFromCache();
      })
      .finally(() => {
        if (active) setLoadingCats(false);
      });

    return () => { active = false; };
  }, [isOffline]);

  useEffect(() => {
    if (editId && initialData) {
      try {
        const data = JSON.parse(initialData);
        if (editType) setActiveTab(editType);
        setTitle(data.name || data.title || '');
        setDescription(data.description || '');
        setFormat(data.format === 'OFFLINE' ? 'Trực tiếp' : 'Online');
        setRegion(data.region || '');
        setLevel(data.level || '');
        setCurrentLevel(data.currentLevel || '');
        setFreeTime(data.freeTime || '');
        setDesiredTime(data.desiredTime || '');
        const durVal = data.duration || (data.timeCreditAmount > 10 ? data.timeCreditAmount : (data.timeCreditAmount ? data.timeCreditAmount * 60 : 60));
        const durOpt = DURATION_OPTIONS.find(d => d.minutes === durVal) || DURATION_OPTIONS[1];
        setSelectedDur(durOpt);
      } catch (e) {
        console.warn('Error parsing initialData:', e);
      }
    }
  }, [editId, initialData]);

  useEffect(() => {
    if (editId && initialData && categories.length > 0 && !category) {
      try {
        const data = JSON.parse(initialData);
        const cat = categories.find(c => c.id === data.categoryId || c.name === data.categoryName);
        if (cat) setCategory(cat);
      } catch (e) {}
    }
  }, [categories, editId, initialData]);

  // ── AI Auto-Predict Category (Online AI + On-Device Offline fallback) ──
  const applyOnDeviceClassification = () => {
    const pred = classifySkillOnDevice(description.trim());
    const predNorm = normalizeVi(pred.categoryName);
    const matchedCat = categories.find((c) => {
      const dbNorm = normalizeVi(c.name);
      return (
        dbNorm === predNorm ||
        dbNorm.includes(predNorm) ||
        predNorm.includes(dbNorm) ||
        (predNorm.includes('lap trinh') && dbNorm.includes('lap trinh')) ||
        (predNorm.includes('ngoai ngu') && dbNorm.includes('ngon ngu')) ||
        (predNorm.includes('am nhac') && dbNorm.includes('nghe thuat'))
      );
    });
    if (matchedCat && !category) {
      setCategory(matchedCat);
    }
    if (pred.suggestedFormat === 'ONLINE') {
      setFormat('Online');
    } else if (pred.suggestedFormat === 'OFFLINE') {
      setFormat('Trực tiếp');
    }
    const pct = Math.round(pred.confidence * 100);
    setOfflineAiHint(`AI cục bộ (Offline) gợi ý: ${matchedCat?.name || pred.categoryName} (${pct}%)`);
  };

  const handleDescriptionBlur = async () => {
    if (editId) return; // Không tự đổi nếu đang edit
    if (!description || description.trim().length < 10) return; // Mô tả quá ngắn

    setIsPredictingCat(true);
    setOfflineAiHint(null);
    try {
      if (isOffline) {
        applyOnDeviceClassification();
        return;
      }
      const res = await AiMatchingApi.predictCategory({ description: description.trim() });
      if (res.data.data?.category_name) {
        // Tìm category khớp với tên hoặc ánh xạ
        const aiName = res.data.data.category_name.toLowerCase();
        const cat = categories.find(c => {
            const dbName = c.name.toLowerCase();
            return dbName === aiName || 
                   aiName.includes(dbName) || 
                   dbName.includes(aiName) ||
                   (aiName.includes('lập trình') && dbName.includes('lập trình')) ||
                   (aiName.includes('ngoại ngữ') && dbName.includes('ngôn ngữ')) ||
                   (aiName.includes('âm nhạc') && dbName.includes('nghệ thuật'));
        });
        // Tự động điền các trường còn trống dựa trên gợi ý của AI
        const aiData = res.data.data;
        let filledFields = [];
        
        if (cat && !category) {
          setCategory(cat);
          filledFields.push(`Danh mục: ${cat.name}`);
        }
        
        if (aiData.suggested_title && !title) {
          setTitle(aiData.suggested_title);
          filledFields.push(`Tiêu đề: ${aiData.suggested_title}`);
        }
        
        if (aiData.suggested_level && !currentLevel) {
          setCurrentLevel(aiData.suggested_level);
          filledFields.push(`Mức độ: ${aiData.suggested_level}`);
        }
        
        if (aiData.suggested_format && !format) {
          setFormat(aiData.suggested_format);
          filledFields.push(`Hình thức: ${aiData.suggested_format}`);
        }
        
        if (aiData.suggested_time && !desiredTime) {
          setDesiredTime(aiData.suggested_time);
          filledFields.push(`Thời gian: ${aiData.suggested_time}`);
        }
        
        if (filledFields.length > 0) {
          showAppAlert({
            type: 'info',
            title: 'AI Trợ lý',
            message: `Dựa vào mô tả của bạn, AI đã tự động điền:\n\n- ${filledFields.join('\n- ')}`,
          });
        }
      } else {
        applyOnDeviceClassification();
      }
    } catch {
      applyOnDeviceClassification();
    } finally {
      setIsPredictingCat(false);
    }
  };

  // ── Submit ─────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!title.trim()) {
      showAppAlert({ type: 'warning', title: 'Thiếu thông tin', message: 'Vui lòng nhập tiêu đề / tên kỹ năng.' });
      return;
    }
    if (!category) {
      showAppAlert({ type: 'warning', title: 'Thiếu thông tin', message: 'Vui lòng chọn danh mục.' });
      return;
    }

    setSubmitting(true);
    try {
      if (editId) {
        if (activeTab === 'shareSkill') {
          await SkillApi.updateSkill(editId, {
            name:        title,
            description,
            level,
            format:      FORMAT_MAP[format as keyof typeof FORMAT_MAP],
            duration:    selectedDur.minutes,
            freeTime,
            region,
            categoryId:  category.id,
          });
          showAppAlert({ type: 'success', title: 'Thành công', message: 'Kỹ năng của bạn đã được cập nhật!' });
        } else {
          await HelpRequestApi.updateRequest(editId, {
            title,
            description,
            currentLevel,
            format:      FORMAT_MAP[format as keyof typeof FORMAT_MAP],
            desiredTime,
            duration:    selectedDur.minutes,
            region,
            categoryId:  category.id,
          });
          showAppAlert({ type: 'success', title: 'Thành công', message: 'Yêu cầu hỗ trợ đã được cập nhật!' });
        }
      } else if (activeTab === 'shareSkill') {
        if (!level) {
          showAppAlert({ type: 'warning', title: 'Thiếu thông tin', message: 'Vui lòng chọn trình độ.' });
          return;
        }
        await SkillApi.createSkill({
          name:        title,
          description,
          level,
          format:      FORMAT_MAP[format as keyof typeof FORMAT_MAP],
          duration:    selectedDur.minutes,
          freeTime,
          region,
          categoryId:  category.id,
        });
        showAppAlert({ type: 'success', title: 'Thành công', message: 'Kỹ năng của bạn đã được đăng!' });
      } else {
        const payload = {
          title,
          description,
          currentLevel,
          format:      FORMAT_MAP[format as keyof typeof FORMAT_MAP],
          desiredTime,
          duration:    selectedDur.minutes,
          region,
          categoryId:  category.id,
        };
        // Offline-first: mất mạng thì lưu SQLite, tự gửi khi có mạng lại
        const result = await executeOfflineMutation({
          actionType: 'CREATE_HELP_REQUEST',
          endpoint:   '/help-request',
          method:     'POST',
          payload,
          isOffline,
          onlineAction: () => HelpRequestApi.createRequest(payload),
        });
        if (result.isQueuedOffline) {
          showAppAlert({
            type: 'offline',
            title: 'Đã lưu ngoại tuyến',
            message: result.message || 'Yêu cầu đã được lưu trong máy và sẽ tự đồng bộ khi có mạng.',
          });
        } else {
          showAppAlert({ type: 'success', title: 'Thành công', message: 'Yêu cầu của bạn đã được đăng. AI sẽ tìm người phù hợp!' });
        }
      }

      // Reset
      setTitle(''); setDescription(''); setRegion('');
      setCategory(null); setFreeTime(''); setDesiredTime('');
      setLevel(''); setCurrentLevel(''); setOfflineAiHint(null);
      safeGoBack(router, '/(tabs)/home');
    } catch (e: any) {
      const msg = e?.response?.data?.message ?? 'Có lỗi xảy ra, vui lòng thử lại.';
      showAppAlert({ type: 'error', title: 'Lỗi', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  // ── Reusable dropdown row ──────────────────────────────
  const inputThemeStyle = {
    backgroundColor: colors.surfaceCard,
    borderColor: colors.outline,
    color: colors.onSurface,
  };
  const labelThemeStyle = { color: colors.onSurface };

  const PickerRow = ({ label, value, onPress }: { label: string; value: string; onPress: () => void }) => (
    <>
      <Text style={[styles.label, labelThemeStyle]}>{label}</Text>
      <TouchableOpacity
        style={[styles.picker, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
        onPress={onPress}
      >
        <Text style={[styles.pickerText, { color: value ? colors.onSurface : colors.textMuted }]}>
          {value || `Chọn ${label.toLowerCase()}`}
        </Text>
        <Ionicons name="chevron-down" size={20} color={colors.onSurfaceVariant} />
      </TouchableOpacity>
    </>
  );

  const SelectModal = ({
    visible, title: modalTitle, data, selected, keyExtractor, labelExtractor, onSelect, onClose,
  }: {
    visible: boolean; title: string;
    data: any[]; selected: string;
    keyExtractor: (i: any) => string;
    labelExtractor: (i: any) => string;
    onSelect: (i: any) => void; onClose: () => void;
  }) => (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
        <View style={[styles.sheetHandle, { backgroundColor: colors.outlineVariant }]} />
        <Text style={[styles.sheetTitle, { color: colors.onSurface }]}>{modalTitle}</Text>
        <FlatList
          data={data}
          keyExtractor={keyExtractor}
          renderItem={({ item }) => {
            const lbl = labelExtractor(item);
            const isSelected = selected === keyExtractor(item) || selected === lbl;
            return (
              <TouchableOpacity
                style={[
                  styles.sheetItem,
                  { borderBottomColor: colors.outline },
                  isSelected && { backgroundColor: isDark ? colors.primaryContainer : '#ECFDF5', borderRadius: 8, paddingHorizontal: 8 },
                ]}
                onPress={() => { onSelect(item); onClose(); }}
              >
                <Text style={[styles.sheetItemText, { color: colors.onSurface }, isSelected && { color: isDark ? colors.onPrimaryContainer : colors.primary, fontWeight: 'bold' }]}>{lbl}</Text>
                {isSelected && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
              </TouchableOpacity>
            );
          }}
        />
      </View>
    </Modal>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface }]}>
        {editId ? (
          <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)/home')} style={{ marginRight: 12 }}>
            <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
          </TouchableOpacity>
        ) : null}
        <Text style={[styles.headerTitle, { color: colors.onBackground }]}>
          {editId ? (activeTab === 'needHelp' ? 'Chỉnh sửa yêu cầu' : 'Chỉnh sửa kỹ năng') : 'Đăng bài'}
        </Text>
      </View>

      {/* Tab Switch */}
      {!editId && (
        <View style={[styles.tabBar, { backgroundColor: colors.surface, borderBottomColor: colors.outline }]}>
          {(['needHelp', 'shareSkill'] as const).map(tab => (
            <TouchableOpacity
              key={tab}
              style={[
                styles.tab,
                { backgroundColor: isDark ? colors.surfaceVariant : '#F1F5F9' },
                activeTab === tab && { backgroundColor: colors.surfaceCard, borderColor: colors.primary },
              ]}
              onPress={() => setActiveTab(tab)}
            >
              <Ionicons
                name={tab === 'needHelp' ? 'help-buoy-outline' : 'school-outline'}
                size={17}
                color={activeTab === tab ? colors.primary : colors.onSurfaceVariant}
              />
              <Text style={[
                styles.tabText,
                { color: colors.onSurfaceVariant },
                activeTab === tab && { color: colors.primary, fontWeight: '700' },
              ]}>
                {tab === 'needHelp' ? 'Cần hỗ trợ' : 'Chia sẻ kỹ năng'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <ScrollView style={styles.form} showsVerticalScrollIndicator={false}>

        {/* Description */}
        <Text style={[styles.label, labelThemeStyle]}>Mô tả chi tiết</Text>
        <TextInput
          style={[styles.input, styles.textarea, inputThemeStyle]}
          placeholder={activeTab === 'needHelp'
            ? 'Mô tả vấn đề bạn đang gặp phải...\nVD: Tôi đã biết Java cơ bản nhưng chưa biết cách làm đăng nhập JWT.'
            : 'Mô tả nội dung, phương pháp dạy...\nVD: Biến & kiểu dữ liệu, OOP cơ bản, vòng lặp...'}
          placeholderTextColor={colors.textMuted}
          value={description} onChangeText={setDescription}
          onBlur={handleDescriptionBlur}
          multiline numberOfLines={4}
        />
        {!!offlineAiHint && (
          <View
            style={[
              styles.offlineHintPill,
              {
                backgroundColor: isDark ? 'rgba(245, 158, 11, 0.18)' : '#FFFBEB',
                borderColor: isDark ? 'rgba(251, 191, 36, 0.45)' : '#FCD34D',
              },
            ]}
          >
            <Ionicons
              name="hardware-chip-outline"
              size={14}
              color={isDark ? '#FBBF24' : '#D97706'}
            />
            <Text
              style={[
                styles.offlineHintText,
                { color: isDark ? '#FDE68A' : '#92400E' },
              ]}
            >
              {offlineAiHint}
            </Text>
          </View>
        )}

        {/* Category */}
        {loadingCats ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
        ) : (
          <View>
            <PickerRow label="Danh mục" value={category?.name ?? ''} onPress={() => setShowCatModal(true)} />
            {isPredictingCat && (
              <View style={styles.aiStatusRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.aiStatusText, { color: colors.primary }]}>AI đang phân tích danh mục...</Text>
              </View>
            )}
          </View>
        )}

        {/* Title */}
        <Text style={[styles.label, labelThemeStyle]}>{activeTab === 'needHelp' ? 'Tiêu đề' : 'Tên kỹ năng'}</Text>
        <TextInput
          style={[styles.input, inputThemeStyle]}
          placeholder={activeTab === 'needHelp' ? 'VD: Hướng dẫn Spring Boot JWT' : 'VD: Dạy tiếng Nhật N3'}
          placeholderTextColor={colors.textMuted}
          value={title} onChangeText={setTitle}
        />

        {/* Skill-only: Level + FreeTime */}
        {activeTab === 'shareSkill' && (
          <>
            <PickerRow label="Trình độ" value={LEVELS.find(l => l.value === level)?.label ?? ''} onPress={() => setShowLevelModal(true)} />

            <Text style={[styles.label, labelThemeStyle]}>Thời gian rảnh</Text>
            <TextInput
              style={[styles.input, inputThemeStyle]}
              placeholder="VD: Tối thứ Bảy, Chủ Nhật sau 18:00"
              placeholderTextColor={colors.textMuted}
              value={freeTime} onChangeText={setFreeTime}
            />
          </>
        )}

        {/* HelpRequest-only: CurrentLevel + DesiredTime */}
        {activeTab === 'needHelp' && (
          <>
            <Text style={[styles.label, labelThemeStyle]}>Mức độ hiện tại của bạn</Text>
            <TextInput
              style={[styles.input, inputThemeStyle]}
              placeholder="VD: Đã biết Java cơ bản, chưa làm API"
              placeholderTextColor={colors.textMuted}
              value={currentLevel} onChangeText={setCurrentLevel}
            />

            <Text style={[styles.label, labelThemeStyle]}>Thời gian mong muốn</Text>
            <TextInput
              style={[styles.input, inputThemeStyle]}
              placeholder="VD: Cuối tuần buổi tối, linh động"
              placeholderTextColor={colors.textMuted}
              value={desiredTime} onChangeText={setDesiredTime}
            />
          </>
        )}

        {/* Duration + Credit */}
        <View style={styles.row}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={[styles.label, labelThemeStyle]}>Thời lượng</Text>
            <TouchableOpacity
              style={[styles.picker, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
              onPress={() => setShowDurModal(true)}
            >
              <Text style={[styles.pickerText, { color: colors.onSurface }]}>{selectedDur.label}</Text>
              <Ionicons name="chevron-down" size={20} color={colors.onSurfaceVariant} />
            </TouchableOpacity>
          </View>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={[styles.label, labelThemeStyle]}>Time Credit</Text>
            <View
              style={[
                styles.picker,
                {
                  backgroundColor: isDark ? 'rgba(245,158,11,0.14)' : '#FFFBEB',
                  borderColor: isDark ? 'rgba(251,191,36,0.4)' : '#FDE68A',
                },
              ]}
            >
              <View style={styles.creditValueRow}>
                <Ionicons name="time-outline" size={17} color={isDark ? '#FBBF24' : '#B45309'} />
                <Text style={[styles.pickerText, { color: isDark ? '#FBBF24' : '#B45309', fontWeight: 'bold' }]}>{selectedDur.credit} TC</Text>
              </View>
              <Text style={{ fontSize: 11, color: isDark ? '#FDE68A' : '#92400E' }}>tự động</Text>
            </View>
          </View>
        </View>

        {/* Format */}
        <Text style={[styles.label, labelThemeStyle]}>Hình thức</Text>
        <View style={styles.formatRow}>
          {Object.keys(FORMAT_MAP).map(f => {
            const selectedFmt = format === f;
            const activeBg = activeTab === 'needHelp' ? colors.primary : '#0284C7';
            const activeFg = activeTab === 'needHelp' ? colors.onPrimary : '#FFFFFF';
            return (
              <TouchableOpacity
                key={f}
                style={[
                  styles.formatBtn,
                  { backgroundColor: colors.surfaceCard, borderColor: colors.outline },
                  selectedFmt && { backgroundColor: activeBg, borderColor: activeBg },
                ]}
                onPress={() => setFormat(f)}
              >
                <Text style={[styles.formatBtnText, { color: selectedFmt ? activeFg : colors.onSurfaceVariant, fontWeight: selectedFmt ? '700' : '500' }]}>
                  {f}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Region */}
        <Text style={[styles.label, labelThemeStyle]}>Khu vực</Text>
        <RegionPickerModal
          value={region}
          onSelect={setRegion}
        />

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Footer */}
      <View style={[styles.footer, { backgroundColor: colors.surface, borderTopColor: colors.outline }]}>
        <TouchableOpacity
          style={[styles.submitBtn,
            activeTab === 'needHelp' ? { backgroundColor: colors.primary } : { backgroundColor: '#0284C7' },
            submitting && { opacity: 0.6 }
          ]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting
            ? <ActivityIndicator color={activeTab === 'needHelp' ? colors.onPrimary : '#fff'} />
            : <View style={styles.submitContent}>
                <Ionicons
                  name={editId ? 'save-outline' : activeTab === 'needHelp' ? 'search-outline' : 'add-circle-outline'}
                  size={19}
                  color={activeTab === 'needHelp' ? colors.onPrimary : '#fff'}
                />
                <Text style={[styles.submitBtnText, { color: activeTab === 'needHelp' ? colors.onPrimary : '#fff' }]}>
                  {editId ? 'Lưu thay đổi' : activeTab === 'needHelp' ? 'Đăng yêu cầu · AI tìm người' : 'Đăng kỹ năng'}
                </Text>
              </View>
          }
        </TouchableOpacity>
      </View>

      {/* ── Modals ── */}
      <SelectModal
        visible={showCatModal} title="Chọn danh mục"
        data={categories} selected={category?.id ?? ''}
        keyExtractor={i => i.id} labelExtractor={i => i.name}
        onSelect={setCategory} onClose={() => setShowCatModal(false)}
      />
      <SelectModal
        visible={showDurModal} title="Chọn thời lượng"
        data={DURATION_OPTIONS} selected={selectedDur.label}
        keyExtractor={i => i.label} labelExtractor={i => i.label}
        onSelect={setSelectedDur} onClose={() => setShowDurModal(false)}
      />
      <SelectModal
        visible={showLevelModal} title="Chọn trình độ"
        data={LEVELS} selected={level}
        keyExtractor={i => i.value} labelExtractor={i => i.label}
        onSelect={i => setLevel(i.value)} onClose={() => setShowLevelModal(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:     { flex: 1, backgroundColor: '#fff' },
  header:        { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, backgroundColor: '#fff' },
  headerTitle:   { fontSize: 24, fontWeight: 'bold', color: Colors.textPrimary },

  tabBar:        { flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 12, gap: 8, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: Colors.border },
  tab:           { flex: 1, flexDirection: 'row', gap: 6, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: 'transparent' },
  tabActive:     { backgroundColor: '#fff', borderColor: Colors.border },
  tabText:       { fontSize: 13, fontWeight: '600', color: Colors.textMuted },
  tabTextActive: { color: Colors.primary },

  form:          { flex: 1, paddingHorizontal: 16 },
  label:         { fontSize: 14, fontWeight: '600', color: Colors.textPrimary, marginTop: 16, marginBottom: 6 },

  input:         { backgroundColor: '#fff', borderWidth: 1, borderColor: Colors.border, borderRadius: 10, padding: 12, fontSize: 15, color: Colors.textPrimary },
  textarea:      { height: 110, textAlignVertical: 'top' },

  picker:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderWidth: 1, borderColor: Colors.border, borderRadius: 10, padding: 12 },
  pickerText:    { fontSize: 15, color: Colors.textPrimary },
  creditValueRow:{ flexDirection: 'row', alignItems: 'center', gap: 5 },
  aiStatusRow:   { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 6 },
  aiStatusText:  { fontSize: 12, color: Colors.primary, fontStyle: 'italic' },
  offlineHintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  offlineHintText: { fontSize: 12, fontWeight: '600' },

  row:           { flexDirection: 'row', marginTop: 4 },

  formatRow:     { flexDirection: 'row', gap: 8 },
  formatBtn:     { flex: 1, paddingVertical: 11, alignItems: 'center', borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: Colors.border },
  formatBtnActiveHelp:  { backgroundColor: Colors.primary, borderColor: Colors.primary },
  formatBtnActiveSkill: { backgroundColor: '#38bdf8', borderColor: '#38bdf8' },
  formatBtnText: { fontSize: 14, fontWeight: '500', color: Colors.textMuted },

  footer:        { padding: 16, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: Colors.border },
  submitBtn:     { paddingVertical: 16, borderRadius: 14, alignItems: 'center' },
  submitContent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  // Modal bottom sheet
  overlay:       { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet:         { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16, paddingBottom: 32, maxHeight: '60%' },
  sheetHandle:   { width: 40, height: 4, backgroundColor: Colors.border, borderRadius: 2, alignSelf: 'center', marginVertical: 12 },
  sheetTitle:    { fontSize: 18, fontWeight: 'bold', color: Colors.textPrimary, marginBottom: 12, textAlign: 'center' },
  sheetItem:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.border },
  sheetItemActive:{ backgroundColor: '#F0FDF4', borderRadius: 8, paddingHorizontal: 8 },
  sheetItemText: { fontSize: 16, color: Colors.textPrimary },
});
