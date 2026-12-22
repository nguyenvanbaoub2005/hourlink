import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme';
import { Radius } from '@constants/Colors';
import type { GamificationSummary } from '@api/gamification';
import { formatRewardTc, formatStreakHeadline, getQuestVisual } from '@utils/gamification';

interface GamificationHomeCardProps {
  summary: GamificationSummary;
  claimingCode: string | null;
  onClaim: (questCode: string) => void;
  onOpenLeaderboard: () => void;
  onOpenQuestRoute: (route: string) => void;
}

export default function GamificationHomeCard({
  summary,
  claimingCode,
  onClaim,
  onOpenLeaderboard,
  onOpenQuestRoute,
}: GamificationHomeCardProps) {
  const { colors, isDark } = useTheme();
  const totalQuests = Math.max(1, summary.quests.length);
  const progressPct = Math.min(100, Math.round((summary.completedQuestsCount / totalQuests) * 100));

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surfaceCard,
          borderColor: isDark ? 'rgba(251, 146, 60, 0.35)' : colors.outlineVariant,
        },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.streakLeft}>
          <View
            style={[
              styles.flameBadge,
              {
                backgroundColor: isDark ? 'rgba(234, 88, 12, 0.22)' : '#FFEDD5',
              },
            ]}
          >
            <Ionicons
              name={summary.currentStreakWeeks > 0 ? 'flame' : 'flame-outline'}
              size={20}
              color={isDark ? '#FB923C' : '#EA580C'}
            />
          </View>
          <View style={styles.headerTextCol}>
            <Text style={[styles.headline, { color: colors.onSurface }]} numberOfLines={1}>
              {formatStreakHeadline(summary.currentStreakWeeks, summary.activeThisWeek)}
            </Text>
            <Text style={[styles.subline, { color: colors.onSurfaceVariant }]} numberOfLines={1}>
              {`Kỷ lục: ${summary.longestStreakWeeks} tuần · ${summary.periodKey}`}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={[
            styles.leaderboardBtn,
            {
              backgroundColor: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
              borderColor: isDark ? 'rgba(251, 191, 36, 0.4)' : '#FCD34D',
            },
          ]}
          onPress={onOpenLeaderboard}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Mở Bảng vinh danh cộng đồng"
        >
          <Ionicons name="trophy-outline" size={14} color={isDark ? '#FBBF24' : '#B45309'} />
          <Text style={[styles.leaderboardBtnText, { color: isDark ? '#FDE68A' : '#B45309' }]}>
            Vinh danh
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.progressSection}>
        <View style={styles.progressMetaRow}>
          <Text style={[styles.progressLabel, { color: colors.onSurfaceVariant }]}>
            {`Nhiệm vụ tuần (${summary.completedQuestsCount}/${summary.quests.length})`}
          </Text>
          <Text style={[styles.progressTc, { color: isDark ? '#34D399' : '#059669' }]}>
            {`Đã nhận ${summary.earnedQuestTcThisWeek}/${summary.maxQuestTcThisWeek} TC`}
          </Text>
        </View>
        <View
          style={[
            styles.progressTrack,
            { backgroundColor: isDark ? colors.surfaceContainerHigh : '#E2E8F0' },
          ]}
        >
          <View
            style={[
              styles.progressFill,
              {
                width: `${progressPct}%`,
                backgroundColor: summary.completedQuestsCount === summary.quests.length ? '#10B981' : '#F59E0B',
              },
            ]}
          />
        </View>
      </View>

      <View style={styles.questList}>
        {summary.quests.map((quest, idx) => {
          const visual = getQuestVisual(quest.code);
          const isClaiming = claimingCode === quest.code;
          return (
            <View
              key={quest.code}
              style={[
                styles.questRow,
                idx > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.outlineVariant,
                },
              ]}
            >
              <View
                style={[
                  styles.questIcon,
                  { backgroundColor: isDark ? visual.darkBg : visual.lightBg },
                ]}
              >
                <Ionicons name={visual.icon} size={17} color={visual.color} />
              </View>

              <View style={styles.questTextCol}>
                <Text style={[styles.questTitle, { color: colors.onSurface }]} numberOfLines={1}>
                  {quest.title}
                </Text>
                <Text style={[styles.questProgress, { color: colors.onSurfaceVariant }]}>
                  {`${quest.progress}/${quest.target} · ${formatRewardTc(quest.rewardTc)}`}
                </Text>
              </View>

              {quest.claimed ? (
                <View
                  style={[
                    styles.claimedBadge,
                    { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.2)' : '#D1FAE5' },
                  ]}
                >
                  <Ionicons name="checkmark" size={13} color={isDark ? '#34D399' : '#059669'} />
                  <Text style={[styles.claimedText, { color: isDark ? '#6EE7B7' : '#047857' }]}>
                    Đã nhận
                  </Text>
                </View>
              ) : quest.completed ? (
                <TouchableOpacity
                  style={[styles.claimBtn, { backgroundColor: colors.primary }]}
                  onPress={() => onClaim(quest.code)}
                  disabled={claimingCode !== null}
                  accessibilityRole="button"
                  accessibilityLabel={`Nhận thưởng ${quest.title}`}
                >
                  {isClaiming ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <Text style={[styles.claimBtnText, { color: colors.onPrimary }]}>
                      {`Nhận ${formatRewardTc(quest.rewardTc)}`}
                    </Text>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.goBtn,
                    {
                      backgroundColor: colors.surfaceContainer,
                      borderColor: colors.outlineVariant,
                    },
                  ]}
                  onPress={() => onOpenQuestRoute(quest.actionRoute)}
                  accessibilityRole="button"
                  accessibilityLabel={`Đi tới ${quest.title}`}
                >
                  <Text style={[styles.goBtnText, { color: colors.onSurfaceVariant }]}>Làm ngay</Text>
                  <Ionicons name="chevron-forward" size={13} color={colors.onSurfaceVariant} />
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginTop: 10,
    marginBottom: 4,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  streakLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  flameBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextCol: {
    flex: 1,
  },
  headline: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  subline: {
    fontSize: 11.5,
    marginTop: 1,
  },
  leaderboardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  leaderboardBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  progressSection: {
    marginTop: 12,
  },
  progressMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  progressTc: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  questList: {
    marginTop: 8,
  },
  questRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
  },
  questIcon: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questTextCol: {
    flex: 1,
  },
  questTitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  questProgress: {
    fontSize: 11.5,
    marginTop: 1,
  },
  claimedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
  },
  claimedText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  claimBtn: {
    minWidth: 82,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  claimBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  goBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  goBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
});
