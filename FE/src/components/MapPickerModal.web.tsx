import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';

interface MapPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (address: string) => void;
}

interface NominatimItem {
  place_id: number;
  display_name: string;
}

/**
 * Bản Web cho MapPickerModal — tránh import `react-native-maps` (thư viện native chỉ hỗ trợ iOS/Android).
 * Sử dụng trực tiếp API OpenStreetMap Nominatim thật và Geolocation của trình duyệt.
 */
export default function MapPickerModal({ visible, onClose, onSelect }: MapPickerModalProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [query, setQuery] = useState('');
  const [selectedAddress, setSelectedAddress] = useState('');
  const [results, setResults] = useState<NominatimItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!visible) return null;

  const searchAddress = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&accept-language=vi&q=${encodeURIComponent(trimmed)}`
      );
      const data: NominatimItem[] = await res.json();
      setResults(Array.isArray(data) ? data : []);
      if (!data?.length) {
        setErrorMsg('Không tìm thấy địa chỉ phù hợp. Bạn vẫn có thể xác nhận địa chỉ đã nhập.');
      }
    } catch {
      setErrorMsg('Không thể tra cứu bản đồ lúc này. Bạn có thể nhập tay địa chỉ và xác nhận.');
    } finally {
      setLoading(false);
    }
  };

  const locateCurrentPosition = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('Trình duyệt không hỗ trợ định vị. Vui lòng nhập địa chỉ thủ công.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=18&accept-language=vi`
          );
          const data = await res.json();
          if (data?.display_name) {
            setSelectedAddress(data.display_name);
            setQuery(data.display_name);
            setResults([]);
          } else {
            setErrorMsg('Không xác định được tên địa chỉ từ tọa độ hiện tại.');
          }
        } catch {
          setErrorMsg('Lỗi khi lấy địa chỉ từ tọa độ hiện tại.');
        } finally {
          setLoading(false);
        }
      },
      () => {
        setLoading(false);
        setErrorMsg('Trình duyệt chưa cấp quyền vị trí. Vui lòng nhập địa chỉ thủ công.');
      }
    );
  };

  const finalAddress = (selectedAddress || query).trim();

  return (
    <View style={[StyleSheet.absoluteFill, styles.backdrop]}>
      <View style={styles.card}>
        <View style={styles.header}>
          <Text style={styles.title}>Chọn địa điểm gặp mặt</Text>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={22} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <Text style={styles.note}>
          Bản đồ kéo ghim tương tác hỗ trợ trên ứng dụng iOS/Android. Trên Web, bạn có thể tìm địa chỉ qua OpenStreetMap hoặc lấy vị trí hiện tại.
        </Text>

        <View style={styles.searchRow}>
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              setSelectedAddress(text);
            }}
            onSubmitEditing={searchAddress}
            placeholder="Nhập tên đường, quán cà phê, địa điểm..."
            placeholderTextColor={colors.textMuted}
          />
          <TouchableOpacity style={styles.searchBtn} onPress={searchAddress} disabled={loading}>
            <Ionicons name="search" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.locateBtn} onPress={locateCurrentPosition} disabled={loading}>
          <Ionicons name="locate-outline" size={18} color={colors.secondary} />
          <Text style={styles.locateText}>Lấy vị trí hiện tại của trình duyệt</Text>
        </TouchableOpacity>

        {loading && <ActivityIndicator size="small" color={colors.secondary} style={{ marginVertical: 10 }} />}
        {!!errorMsg && <Text style={styles.errorText}>{errorMsg}</Text>}

        {results.length > 0 && (
          <ScrollView style={styles.resultList}>
            {results.map((item) => (
              <TouchableOpacity
                key={item.place_id}
                style={styles.resultRow}
                onPress={() => {
                  setSelectedAddress(item.display_name);
                  setQuery(item.display_name);
                  setResults([]);
                }}
              >
                <Ionicons name="location-outline" size={18} color={colors.secondary} />
                <Text style={styles.resultText} numberOfLines={2}>
                  {item.display_name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        <TouchableOpacity
          style={[styles.confirmBtn, !finalAddress && styles.confirmBtnDisabled]}
          disabled={!finalAddress || loading}
          onPress={() => {
            onSelect(finalAddress);
            onClose();
          }}
        >
          <Text style={styles.confirmText}>Xác nhận địa điểm</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  backdrop: {
    zIndex: 99999,
    backgroundColor: isDark ? 'rgba(0,0,0,0.72)' : 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: colors.surfaceCard,
    borderRadius: 18,
    padding: 18,
    borderWidth: isDark ? 1 : 0,
    borderColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: { fontSize: 17, fontWeight: '700', color: colors.textPrimary },
  closeBtn: { padding: 4 },
  note: { fontSize: 12.5, color: colors.textMuted, lineHeight: 18, marginBottom: 12 },
  searchRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.textPrimary,
    backgroundColor: isDark ? colors.surfaceContainer : colors.surfaceCard,
  },
  searchBtn: {
    backgroundColor: '#0D9488',
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  locateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    marginBottom: 8,
  },
  locateText: { color: colors.secondary, fontSize: 13.5, fontWeight: '600' },
  errorText: { color: isDark ? '#FBBF24' : '#D97706', fontSize: 12.5, marginBottom: 8 },
  resultList: { maxHeight: 180, marginBottom: 10 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  resultText: { flex: 1, fontSize: 13, color: colors.textPrimary },
  confirmBtn: {
    backgroundColor: '#0D9488',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  confirmBtnDisabled: { opacity: 0.45 },
  confirmText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
});
