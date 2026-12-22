import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TextInput, ScrollView, TouchableOpacity, Image, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Spacing, Radius } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import UserApi from '@api/user';
import type { UserResponse, ProfileUpdateRequest } from '@types';
import RegionPickerModal from '@components/RegionPickerModal';
import { safeGoBack } from '@utils/navigation';

export default function EditProfileScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<ProfileUpdateRequest>({
    fullName: '',
    bio: '',
    region: '',
    phone: '',
    email: '',
    occupation: '',
    languages: '',
    avatarUrl: ''
  });

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    try {
      const res = await UserApi.getMyProfile();
      const user = res.data.data;
      setProfile({
        fullName: user.fullName || '',
        bio: user.bio || '',
        region: user.region || '',
        phone: user.phone || '',
        email: user.email || '',
        occupation: user.occupation || '',
        languages: user.languages || '',
        avatarUrl: user.avatarUrl || ''
      });
    } catch (error) {
      Alert.alert('Lỗi', 'Không thể tải thông tin hồ sơ.');
    } finally {
      setLoading(false);
    }
  };

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1, // Chất lượng gốc, để ImageManipulator xử lý
        // Không lấy base64 ở đây để tiết kiệm bộ nhớ
      });

      if (!result.canceled && result.assets[0]) {
        const uri = result.assets[0].uri;

        // Nén & Resize ảnh avatar về 400x400 JPEG (Giải pháp 1)
        const manipResult = await ImageManipulator.manipulateAsync(
          uri,
          [{ resize: { width: 400, height: 400 } }], // Thu nhỏ về 400x400px
          {
            compress: 0.7,                              // Nén 70% chất lượng
            format: ImageManipulator.SaveFormat.JPEG,   // Xuất ra định dạng JPEG
            base64: true,                               // Lấy chuỗi base64 từ ảnh đã nén
          }
        );

        if (manipResult.base64) {
          const base64Img = `data:image/jpeg;base64,${manipResult.base64}`;
          setProfile({ ...profile, avatarUrl: base64Img });
        }
      }
    } catch (error) {
      console.warn('Không thể xử lý ảnh đại diện:', error);
      Alert.alert('Lỗi', 'Không thể xử lý ảnh này. Vui lòng thử chọn ảnh JPG/PNG khác.');
    }
  };

  const handleSave = async () => {
    if (!profile.fullName.trim()) {
      Alert.alert('Lỗi', 'Họ và tên không được để trống.');
      return;
    }

    setSaving(true);
    try {
      await UserApi.updateMyProfile(profile);
      Alert.alert('Thành công', 'Hồ sơ đã được cập nhật!', [
        { text: 'OK', onPress: () => safeGoBack(router, '/(tabs)/profile') }
      ]);
    } catch (error) {
      Alert.alert('Lỗi', 'Có lỗi xảy ra khi cập nhật hồ sơ.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)/profile')} style={styles.backButton}>
          <Ionicons name="chevron-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Chỉnh sửa hồ sơ</Text>
        <TouchableOpacity onPress={handleSave} disabled={saving}>
          <Text style={[styles.saveText, saving && { opacity: 0.5 }]}>
            {saving ? 'Đang lưu...' : 'Lưu'}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.avatarSection}>
          <TouchableOpacity onPress={handlePickImage} style={styles.avatarWrapper}>
            {profile.avatarUrl ? (
              <Image source={{ uri: profile.avatarUrl }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Text style={styles.avatarInitial}>
                  {profile.fullName ? profile.fullName.charAt(0).toUpperCase() : '?'}
                </Text>
              </View>
            )}
            <View style={styles.editIconBadge}>
              <Ionicons name="pencil" size={14} color="#fff" />
            </View>
          </TouchableOpacity>
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Họ và tên</Text>
          <TextInput
            style={styles.input}
            value={profile.fullName}
            onChangeText={(text) => setProfile({ ...profile, fullName: text })}
            placeholder="Nhập họ và tên"
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Giới thiệu</Text>
          <TextInput
            style={[styles.input, styles.textArea]}
            value={profile.bio}
            onChangeText={(text) => setProfile({ ...profile, bio: text })}
            placeholder="Viết vài dòng giới thiệu về bản thân..."
            placeholderTextColor={colors.textMuted}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Nghề nghiệp</Text>
          <TextInput
            style={styles.input}
            value={profile.occupation}
            onChangeText={(text) => setProfile({ ...profile, occupation: text })}
            placeholder="Sinh viên, Kỹ sư, Lập trình viên..."
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Khu vực</Text>
          <RegionPickerModal
            value={profile.region}
            onSelect={(text) => setProfile({ ...profile, region: text })}
          />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Ngôn ngữ</Text>
          <TextInput
            style={styles.input}
            value={profile.languages}
            onChangeText={(text) => setProfile({ ...profile, languages: text })}
            placeholder="Tiếng Việt, Tiếng Anh..."
            placeholderTextColor={colors.textMuted}
          />
        </View>

        <View style={styles.formGroup}>
          <Text style={styles.label}>Số điện thoại</Text>
          <TextInput
            style={styles.input}
            value={profile.phone}
            onChangeText={(text) => setProfile({ ...profile, phone: text })}
            placeholder="Số điện thoại liên lạc"
            placeholderTextColor={colors.textMuted}
            keyboardType="phone-pad"
          />
        </View>
        
        <View style={styles.formGroup}>
          <Text style={styles.label}>Email đăng nhập</Text>
          <TextInput
            style={[styles.input, styles.readOnlyInput]}
            value={profile.email}
            placeholder="Địa chỉ email"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            editable={false}
          />
          <Text style={styles.fieldHint}>Email không thể đổi trực tiếp để bảo vệ tài khoản.</Text>
        </View>
        
        <View style={{ height: Spacing.xl }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  loadingContainer: { flex: 1, backgroundColor: colors.bgScreen, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1, backgroundColor: colors.bgScreen },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 18, fontWeight: '600', color: colors.textPrimary },
  saveText: { color: colors.primary, fontSize: 16, fontWeight: '600', padding: 4 },
  content: { padding: Spacing.md },
  avatarSection: { alignItems: 'center', marginBottom: Spacing.xl, marginTop: Spacing.sm },
  avatarWrapper: { position: 'relative' },
  avatar: { width: 100, height: 100, borderRadius: 50 },
  avatarPlaceholder: { backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' },
  avatarInitial: { color: colors.onPrimary, fontSize: 40, fontWeight: 'bold' },
  editIconBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: colors.primary,
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.bgScreen,
  },
  formGroup: { marginBottom: Spacing.md },
  label: { fontSize: 14, color: colors.textSecondary, marginBottom: Spacing.xs, fontWeight: '500' },
  input: {
    backgroundColor: colors.surfaceCard,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: Radius.md,
    padding: Spacing.md,
    fontSize: 16,
    color: colors.textPrimary,
  },
  readOnlyInput: {
    backgroundColor: isDark ? colors.surfaceContainer : '#F1F5F9',
    color: colors.textSecondary,
  },
  fieldHint: { color: colors.textMuted, fontSize: 12, marginTop: 6 },
  textArea: { minHeight: 100 },
});
