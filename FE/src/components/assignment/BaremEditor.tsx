import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@theme';
import type { BaremTemplateEntity } from '@domain/entities/Assignment';
import {
  balanceBaremToTen,
  formatScore,
  parseDecimalInput,
  sumBaremScores,
} from '@utils/assignmentGrading';

export interface EditableCriterion {
  key: string;
  name: string;
  description: string;
  maxScoreText: string;
}

interface Props {
  criteria: EditableCriterion[];
  onChange: (next: EditableCriterion[]) => void;
  templates: BaremTemplateEntity[];
  onApplyTemplate: (template: BaremTemplateEntity) => void;
}

export default function BaremEditor({ criteria, onChange, templates, onApplyTemplate }: Props) {
  const { colors, isDark } = useTheme();

  const parsedScores = criteria.map((c) => parseDecimalInput(c.maxScoreText) ?? 0);
  const totalMax = sumBaremScores(parsedScores);
  const isValidTotal = totalMax >= 1 && totalMax <= 1000 && criteria.length >= 2 && criteria.length <= 6;

  const updateItem = (index: number, patch: Partial<EditableCriterion>) => {
    const next = criteria.map((item, i) => (i === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  const addCriterion = () => {
    if (criteria.length >= 6) return;
    onChange([
      ...criteria,
      {
        key: `crit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: '',
        description: '',
        maxScoreText: '2',
      },
    ]);
  };

  const removeCriterion = (index: number) => {
    if (criteria.length <= 2) return;
    onChange(criteria.filter((_, i) => i !== index));
  };

  const handleBalanceToTen = () => {
    const balanced = balanceBaremToTen(criteria.length);
    onChange(
      criteria.map((item, idx) => ({
        ...item,
        maxScoreText: String(balanced[idx] ?? 0),
      }))
    );
  };

  const inputBg = isDark ? colors.surfaceContainerHigh : '#F8FAFC';

  return (
    <View style={[styles.container, { backgroundColor: isDark ? colors.surfaceContainer : '#F8FAFC', borderColor: colors.outline }]}>
      {/* Thanh chọn mẫu barem theo danh mục */}
      {templates.length > 0 && (
        <View style={{ marginBottom: 12 }}>
          <Text style={[styles.subLabel, { color: colors.onSurfaceVariant }]}>
            Chọn nhanh mẫu barem theo danh mục (tự điền 10đ):
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templateRow}>
            {templates.map((tpl) => (
              <TouchableOpacity
                key={tpl.categoryKey}
                style={[styles.templateChip, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
                onPress={() => onApplyTemplate(tpl)}
              >
                <Ionicons name="list-outline" size={13} color={colors.primary} />
                <Text style={[styles.templateChipText, { color: colors.onSurface }]}>{tpl.categoryName}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* Header + nút Chia đều 10đ */}
      <View style={styles.headerRow}>
        <Text style={[styles.sectionLabel, { color: colors.onSurface }]}>
          Các mục điểm ({criteria.length}/6)
        </Text>
        <TouchableOpacity
          style={[styles.balanceBtn, { backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#D1FAE5' }]}
          onPress={handleBalanceToTen}
        >
          <Ionicons name="scale-outline" size={14} color={colors.primary} />
          <Text style={[styles.balanceBtnText, { color: isDark ? '#6EE7B7' : '#065F46' }]}>Chia đều 10đ</Text>
        </TouchableOpacity>
      </View>

      {/* Danh sách từng mục */}
      {criteria.map((item, idx) => (
        <View
          key={item.key}
          style={[styles.critCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }]}
        >
          <View style={styles.critTopRow}>
            <Text style={[styles.critIndex, { color: colors.primary }]}>Mục {idx + 1}</Text>
            {criteria.length > 2 && (
              <TouchableOpacity onPress={() => removeCriterion(idx)} hitSlop={8}>
                <Ionicons name="trash-outline" size={16} color={colors.error} />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.critInputRow}>
            <TextInput
              style={[styles.nameInput, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
              value={item.name}
              onChangeText={(v) => updateItem(idx, { name: v })}
              placeholder="Tên mục chấm (VD: Đúng yêu cầu)"
              placeholderTextColor={colors.textMuted}
              maxLength={120}
            />
            <View style={styles.scoreWrap}>
              <TextInput
                style={[styles.scoreInput, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
                value={item.maxScoreText}
                onChangeText={(v) => updateItem(idx, { maxScoreText: v })}
                keyboardType="decimal-pad"
                placeholder="Điểm"
                placeholderTextColor={colors.textMuted}
                maxLength={7}
              />
              <Text style={[styles.scoreUnit, { color: colors.onSurfaceVariant }]}>đ</Text>
            </View>
          </View>

          <TextInput
            style={[styles.descInput, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
            value={item.description}
            onChangeText={(v) => updateItem(idx, { description: v })}
            placeholder="Gợi ý tiêu chí (tùy chọn)"
            placeholderTextColor={colors.textMuted}
            maxLength={400}
          />
        </View>
      ))}

      {/* Footer: Thêm mục + Tổng điểm barem */}
      <View style={styles.footerRow}>
        {criteria.length < 6 ? (
          <TouchableOpacity
            style={[styles.addBtn, { borderColor: colors.primary }]}
            onPress={addCriterion}
          >
            <Ionicons name="add" size={16} color={colors.primary} />
            <Text style={[styles.addBtnText, { color: colors.primary }]}>Thêm mục</Text>
          </TouchableOpacity>
        ) : (
          <Text style={[styles.hintText, { color: colors.textMuted }]}>Đã đạt tối đa 6 mục</Text>
        )}

        <View style={[styles.totalBadge, { backgroundColor: isValidTotal ? (isDark ? 'rgba(16,185,129,0.2)' : '#DCFCE7') : '#FEE2E2' }]}>
          <Text style={[styles.totalText, { color: isValidTotal ? (isDark ? '#6EE7B7' : '#15803D') : '#DC2626' }]}>
            Tổng barem: {formatScore(totalMax)}đ
          </Text>
        </View>
      </View>

      {totalMax > 0 && Math.abs(totalMax - 10) > 0.001 && (
        <Text style={[styles.normalizeNote, { color: colors.onSurfaceVariant }]}>
          Tổng barem là {formatScore(totalMax)}đ — khi chấm hệ thống sẽ tự quy đổi chính xác về thang 10.
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 8,
  },
  subLabel: { fontSize: 12, marginBottom: 6, fontWeight: '500' },
  templateRow: { gap: 8, paddingRight: 8 },
  templateChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
  },
  templateChipText: { fontSize: 12, fontWeight: '600' },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionLabel: { fontSize: 13, fontWeight: '700' },
  balanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  balanceBtnText: { fontSize: 12, fontWeight: '700' },
  critCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    marginBottom: 8,
  },
  critTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  critIndex: { fontSize: 12, fontWeight: '700' },
  critInputRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  nameInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
  },
  scoreWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  scoreInput: {
    width: 64,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  scoreUnit: { fontSize: 13, fontWeight: '600' },
  descInput: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12.5,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  addBtnText: { fontSize: 13, fontWeight: '700' },
  hintText: { fontSize: 12 },
  totalBadge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  totalText: { fontSize: 12.5, fontWeight: '700' },
  normalizeNote: { fontSize: 11.5, marginTop: 8, fontStyle: 'italic' },
});
