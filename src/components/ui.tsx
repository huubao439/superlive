import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';

import { colors, radius, spacing, SWATCHES } from '../theme';
import { RedSwitch } from './kit';
import { useT } from '../i18n';

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'ok';

export function Button({
  label,
  onPress,
  variant = 'secondary',
  size = 'md',
  disabled,
  style,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        styles[`btn_${size}`],
        { backgroundColor: BUTTON_BG[variant] },
        variant === 'ghost' && styles.ghost,
        (pressed || disabled) && { opacity: disabled ? 0.4 : 0.75 },
        style,
      ]}
    >
      <Text style={[styles.buttonText, styles[`txt_${size}`]]}>{label}</Text>
    </Pressable>
  );
}

const BUTTON_BG: Record<ButtonVariant, string> = {
  primary: colors.primary,
  secondary: colors.surfaceHigh,
  danger: colors.accent,
  ghost: 'transparent',
  ok: colors.ok,
};

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <Text style={styles.sectionTitle}>{children}</Text>
      {right}
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  testIDPrefix,
  oneRow,
}: {
  options: readonly { value: T; label: string; hint?: string }[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix?: string;
  /** Keep every option on one row (tab bars): equal widths, labels on one line. */
  oneRow?: boolean;
}) {
  // Option lists are defined outside components (marked with mark()), so they are translated here.
  const t = useT();
  return (
    <View style={[styles.segmented, oneRow && { flexWrap: 'nowrap' }]}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
            onPress={() => onChange(o.value)}
            style={[styles.segment, oneRow && styles.segmentOneRow, active && styles.segmentActive]}
          >
            <Text
              style={[styles.segmentText, active && styles.segmentTextActive]}
              numberOfLines={oneRow ? 1 : undefined}
              adjustsFontSizeToFit={oneRow}
            >
              {t(o.label)}
            </Text>
            {o.hint ? <Text style={styles.segmentHint}>{t(o.hint)}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function Field({
  label,
  error,
  hint,
  ...input
}: TextInputProps & { label: string; error?: string; hint?: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textMuted}
        autoCorrect={false}
        {...input}
        style={[styles.input, error ? { borderColor: colors.accent } : null, input.style]}
      />
      {error ? (
        <Text style={styles.fieldError}>{error}</Text>
      ) : hint ? (
        <Text style={styles.fieldHint}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Stepper({
  label,
  value,
  onChange,
  step = 1,
  min = -Infinity,
  max = Infinity,
  format = (v: number) => String(v),
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (v: number) => string;
}) {
  const set = (v: number) => onChange(Math.round(Math.min(max, Math.max(min, v)) * 1000) / 1000);
  return (
    <View style={styles.stepperRow}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.stepper}>
        <Button label="−" size="sm" onPress={() => set(value - step)} disabled={value <= min} />
        <Text style={styles.stepperValue}>{format(value)}</Text>
        <Button label="+" size="sm" onPress={() => set(value + step)} disabled={value >= max} />
      </View>
    </View>
  );
}

export function ToggleRow({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
}) {
  return (
    <View style={styles.stepperRow}>
      <Text style={styles.toggleLabel}>{label}</Text>
      <RedSwitch value={value} onChange={onChange} testID={testID} label={label} />
    </View>
  );
}

export function ColorPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (c: string) => void;
}) {
  const t = useT();
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.swatches}>
        {SWATCHES.map((c) => (
          <Pressable
            key={c}
            accessibilityLabel={t('colour {c}', { c })}
            onPress={() => onChange(c)}
            style={[
              styles.swatch,
              { backgroundColor: c },
              value.toUpperCase() === c && styles.swatchActive,
            ]}
          />
        ))}
        <TextInput
          value={value}
          onChangeText={(t) => {
            if (/^#[0-9a-f]{6}$/i.test(t) || t.length <= 7) onChange(t);
          }}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={7}
          style={[styles.input, styles.hexInput]}
        />
      </View>
    </View>
  );
}

export const styles = StyleSheet.create({
  button: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  ghost: { borderWidth: 1, borderColor: colors.border },
  btn_sm: { minHeight: 36, minWidth: 40, paddingHorizontal: 10 },
  btn_md: { minHeight: 44 },
  btn_lg: { minHeight: 56 },
  btn_xl: { minHeight: 72 },
  buttonText: { color: colors.text, fontWeight: '700' },
  txt_sm: { fontSize: 15 },
  txt_md: { fontSize: 15 },
  txt_lg: { fontSize: 18 },
  txt_xl: { fontSize: 24 },

  card: {
    backgroundColor: colors.bg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },

  segmented: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  segment: {
    flexGrow: 1,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: colors.fill,
    borderWidth: 1,
    borderColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentOneRow: { flex: 1, flexBasis: 0, paddingHorizontal: 4 },
  segmentActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  segmentText: { color: colors.textMuted, fontWeight: '700', fontSize: 14 },
  segmentTextActive: { color: '#fff' },
  segmentHint: { color: colors.textMuted, fontSize: 11, marginTop: 2 },

  field: { gap: spacing.sm },
  fieldLabel: { color: colors.text, fontSize: 16 },
  fieldError: { color: colors.accent, fontSize: 12 },
  fieldHint: { color: colors.textMuted, fontSize: 12 },
  input: {
    backgroundColor: colors.fill,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.fill,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 12,
    minHeight: 56,
    fontSize: 18,
  },

  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    minHeight: 44,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  stepperValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
    minWidth: 56,
    textAlign: 'center',
  },
  toggleLabel: { color: colors.text, fontSize: 18, flexShrink: 1 },

  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.border },
  swatchActive: { borderColor: colors.text, borderWidth: 3 },
  hexInput: { width: 104, minHeight: 36, fontSize: 14 },
});
