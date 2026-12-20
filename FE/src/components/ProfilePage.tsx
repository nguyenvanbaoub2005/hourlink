import { useMemo, type ComponentProps, type ReactNode } from 'react';
import {
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme, type ColorScheme } from '@theme';
import { safeGoBack } from '@utils/navigation';

type IconName = ComponentProps<typeof Ionicons>['name'];

type ProfilePageProps = {
  title: string;
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  scroll?: boolean;
};

export function ProfilePage({
  title,
  children,
  contentStyle,
  scroll = true,
}: ProfilePageProps) {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const content = scroll ? (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, contentStyle]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, styles.flexContent, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => safeGoBack(router, '/(tabs)/profile')}
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
        <View style={styles.headerButton} />
      </View>
      {content}
    </SafeAreaView>
  );
}

type SettingsGroupProps = {
  title?: string;
  children: ReactNode;
};

export function SettingsGroup({ title, children }: SettingsGroupProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.groupWrap}>
      {title ? <Text style={styles.groupTitle}>{title}</Text> : null}
      <View style={styles.group}>{children}</View>
    </View>
  );
}

type SettingsRowProps = {
  icon: IconName;
  iconColor?: string;
  iconBackground?: string;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  danger?: boolean;
  showChevron?: boolean;
  trailing?: ReactNode;
};

export function SettingsRow({
  icon,
  iconColor,
  iconBackground = '#ECFDF5',
  title,
  subtitle,
  onPress,
  danger = false,
  showChevron = true,
  trailing,
}: SettingsRowProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const resolvedIconColor = danger
    ? colors.danger
    : iconColor
      ? isDark && iconColor === '#475569'
        ? '#94A3B8'
        : iconColor
      : colors.secondary;
  const resolvedIconBg = isDark
    ? `${resolvedIconColor.startsWith('#') && resolvedIconColor.length === 7 ? resolvedIconColor : '#10B981'}26`
    : iconBackground;

  const body = (
    <>
      <View style={[styles.rowIcon, { backgroundColor: resolvedIconBg }]}>
        <Ionicons name={icon} size={21} color={resolvedIconColor} />
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, danger && styles.dangerText]}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {trailing}
      {showChevron && onPress ? (
        <Ionicons name="chevron-forward" size={19} color={colors.textMuted} />
      ) : null}
    </>
  );

  if (!onPress) return <View style={styles.row}>{body}</View>;

  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      {body}
    </TouchableOpacity>
  );
}

type InfoCardProps = {
  icon: IconName;
  title: string;
  children: ReactNode;
  tone?: 'green' | 'blue' | 'amber';
};

const INFO_TONES = {
  green: {
    light: { background: '#ECFDF5', border: '#A7F3D0', icon: '#059669' },
    dark: { background: 'rgba(16, 185, 129, 0.14)', border: 'rgba(52, 211, 153, 0.35)', icon: '#34D399' },
  },
  blue: {
    light: { background: '#EFF6FF', border: '#BFDBFE', icon: '#2563EB' },
    dark: { background: 'rgba(59, 130, 246, 0.14)', border: 'rgba(96, 165, 250, 0.35)', icon: '#60A5FA' },
  },
  amber: {
    light: { background: '#FFFBEB', border: '#FDE68A', icon: '#D97706' },
    dark: { background: 'rgba(245, 158, 11, 0.14)', border: 'rgba(251, 191, 36, 0.35)', icon: '#FBBF24' },
  },
};

export function InfoCard({ icon, title, children, tone = 'green' }: InfoCardProps) {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const toneColors = isDark ? INFO_TONES[tone].dark : INFO_TONES[tone].light;
  return (
    <View style={[styles.infoCard, { backgroundColor: toneColors.background, borderColor: toneColors.border }]}>
      <View style={styles.infoHeading}>
        <Ionicons name={icon} size={22} color={toneColors.icon} />
        <Text style={styles.infoTitle}>{title}</Text>
      </View>
      <Text style={styles.infoText}>{children}</Text>
    </View>
  );
}

const createStyles = (colors: ColorScheme) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen },
  header: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: Spacing.sm,
  },
  headerButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  scroll: { flex: 1 },
  content: { padding: Spacing.md, paddingBottom: 40 },
  flexContent: { flex: 1 },
  groupWrap: { marginBottom: Spacing.lg },
  groupTitle: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
    marginBottom: Spacing.sm,
    marginLeft: 4,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  group: {
    backgroundColor: colors.surfaceCard,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowBody: { flex: 1, paddingRight: Spacing.sm },
  rowTitle: { color: colors.textPrimary, fontSize: 15, fontWeight: '600' },
  rowSubtitle: { color: colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 3 },
  dangerText: { color: colors.danger },
  infoCard: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  infoHeading: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm, gap: 8 },
  infoTitle: { color: colors.textPrimary, fontSize: 16, fontWeight: '700', flex: 1 },
  infoText: { color: colors.textSecondary, fontSize: 14, lineHeight: 21 },
});
