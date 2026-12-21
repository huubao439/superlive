import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, type } from '../theme';
import { Glass } from './Glass';
import { useT } from '../i18n';

export type IconName = keyof typeof Ionicons.glyphMap;

/** Back arrow, then a large left-aligned title (or a centred one), with optional actions on the right. */
export function ScreenHeader({
  title,
  centered,
  back = true,
  onBack,
  right,
  large = true,
  leading,
}: {
  /** Shown at the left of the bar on a screen without Back (e.g. the logo); the title moves below. */
  leading?: ReactNode;
  title?: string;
  centered?: boolean;
  back?: boolean;
  onBack?: () => void;
  right?: ReactNode;
  large?: boolean;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));
  // Short screens (small iPhones, any phone on its side) get a smaller title so pages fit.
  const { height } = useWindowDimensions();
  const short = height < 500;
  const bigTitle = short ? styles.title : height < 740 ? styles.midTitle : styles.largeTitle;
  return (
    <View
      style={[
        styles.header,
        { paddingTop: insets.top + (short ? spacing.xs : spacing.sm) },
        short && styles.headerShort,
      ]}
    >
      <View style={styles.headerBar}>
        {!back && leading ? (
          leading
        ) : !back && !centered && title ? (
          <Text style={bigTitle} numberOfLines={1} role="heading">
            {title}
          </Text>
        ) : back ? (
          <Pressable
            onPress={goBack}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('Back')}
            testID="header-back"
          >
            <Ionicons name="arrow-back" size={28} color={colors.text} />
          </Pressable>
        ) : (
          <View />
        )}
        {centered && title ? (
          <Text style={styles.centerTitle} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
        <View style={styles.headerRight}>{right}</View>
      </View>
      {(back || leading) && !centered && title ? (
        <Text style={large ? bigTitle : styles.title} numberOfLines={short ? 1 : 2} role="heading">
          {title}
        </Text>
      ) : null}
    </View>
  );
}

/** A black page: header, scrolling content (max width on tablets / web), optional fixed footer. */
export function Page({
  header,
  children,
  footer,
  scroll = true,
  maxWidth = 640,
  contentStyle,
  refreshControl,
  background,
  fill,
}: {
  /** Content stretches to the screen height (children can use flex to fill it, no scrolling). */
  fill?: boolean;
  background?: string;
  header?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  maxWidth?: number;
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: React.ComponentProps<typeof ScrollView>['refreshControl'];
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const short = height < 500;
  const inner = [styles.content, { maxWidth }, short && { gap: spacing.sm }, contentStyle];
  return (
    <View style={[styles.page, background ? { backgroundColor: background } : null]}>
      <View style={[styles.column, { maxWidth }]}>{header}</View>
      {scroll ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            inner,
            fill && { flexGrow: 1 },
            {
              paddingBottom: footer
                ? insets.bottom + (short ? 80 : 100)
                : insets.bottom + (fill ? spacing.md : 40),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          refreshControl={refreshControl}
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, inner]}>{children}</View>
      )}
      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: insets.bottom + (short ? spacing.sm : spacing.md) },
            short && { paddingTop: spacing.sm },
          ]}
        >
          <View style={[styles.column, { maxWidth }]}>{footer}</View>
        </View>
      ) : null}
    </View>
  );
}

/** The big red full-width action ("Next", "Create Event"). */
export function RedButton({
  label,
  onPress,
  disabled,
  busy,
  color = colors.accent,
  testID,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  color?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [
        styles.red,
        { backgroundColor: color },
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.8 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.redText}>{label}</Text>}
    </Pressable>
  );
}

/** Round tinted icon well (as on the sign-in choices and the source list). */
export function IconWell({
  icon,
  color,
  size = 76,
  children,
}: {
  icon?: IconName;
  color: string;
  size?: number;
  children?: ReactNode;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: hexAlpha(color, 0.14),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children ?? (icon ? <Ionicons name={icon} size={size * 0.46} color={color} /> : null)}
    </View>
  );
}

/** Large outlined choice card: icon well above a label ("Login to YouTube"). */
export function ChoiceCard({
  label,
  icon,
  color,
  onPress,
  disabled,
  busy,
  testID,
  compact,
  style,
}: {
  label: string;
  icon: IconName;
  color: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
  /** Icon beside the label instead of above it (short screens). */
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [
        styles.choice,
        compact && styles.choiceCompact,
        style,
        pressed && { backgroundColor: colors.surface },
        disabled && { opacity: 0.45 },
      ]}
    >
      <IconWell icon={icon} color={color} size={compact ? 48 : undefined} />
      {busy ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <Text style={[styles.choiceLabel, compact && { fontSize: 18, flexShrink: 1 }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** Outlined group of rows. */
export function Group({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.group, style]}>{children}</View>;
}

/** A row inside a Group: label on the left, anything on the right; optional divider above. */
export function Row({
  label,
  right,
  onPress,
  divider,
  icon,
  sub,
  testID,
}: {
  label: string;
  right?: ReactNode;
  onPress?: () => void;
  divider?: boolean;
  icon?: IconName;
  sub?: string;
  testID?: string;
}) {
  const compact = useWindowDimensions().height < 740; // shorter rows so forms fit small phones
  const content = (
    <>
      {icon ? <Ionicons name={icon} size={24} color={colors.text} /> : null}
      <View style={styles.flex}>
        <Text style={[styles.rowLabel, compact && { fontSize: 17 }]}>{label}</Text>
        {sub ? (
          <Text style={styles.rowSub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
    </>
  );
  const style = [styles.row, compact && styles.rowCompact, divider && styles.rowDivider];
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={({ pressed }) => [style, pressed && { backgroundColor: colors.surface }]}
    >
      {content}
    </Pressable>
  ) : (
    <View style={style} testID={testID}>
      {content}
    </View>
  );
}

/** iOS-style red switch. */
export function RedSwitch({
  value,
  onChange,
  testID,
  label,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  testID?: string;
  label?: string;
}) {
  return (
    <Switch
      value={value}
      onValueChange={onChange}
      trackColor={{ false: '#39393D', true: colors.accent }}
      thumbColor="#fff"
      ios_backgroundColor="#39393D"
      {...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : null)}
      accessibilityLabel={label}
      testID={testID}
    />
  );
}

/** Label + red switch row, inside a Group. */
export function SwitchRow({
  label,
  value,
  onChange,
  divider,
  testID,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  divider?: boolean;
  testID?: string;
}) {
  return (
    <Row
      label={label}
      divider={divider}
      right={<RedSwitch value={value} onChange={onChange} testID={testID} label={label} />}
    />
  );
}

/** Floating red pill (e.g. "+ Create Event") pinned bottom-right. */
export function Fab({
  label,
  icon = 'add',
  onPress,
  disabled,
  testID,
  round,
}: {
  label?: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  testID?: string;
  round?: boolean;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label ?? t('Add')}
      testID={testID}
      style={({ pressed }) => [
        styles.fab,
        round && styles.fabRound,
        { bottom: insets.bottom + spacing.lg, right: insets.right + spacing.lg },
        (pressed || disabled) && { opacity: disabled ? 0.45 : 0.85 },
      ]}
    >
      <Ionicons name={icon} size={round ? 36 : 26} color="#fff" />
      {label && !round ? <Text style={styles.fabText}>{label}</Text> : null}
    </Pressable>
  );
}

/** Round glass icon button for headers and floating controls. */
export function GlassIcon({
  icon,
  label,
  onPress,
  size = 48,
  active,
  danger,
  badge,
  testID,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  active?: boolean;
  danger?: boolean;
  badge?: string;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => pressed && { opacity: 0.75, transform: [{ scale: 0.96 }] }}
    >
      <Glass
        interactive
        tint={danger ? 'rgba(255,31,31,0.75)' : active ? 'rgba(255,255,255,0.28)' : undefined}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={size * 0.46} color="#fff" />
      </Glass>
      {badge ? <Text style={styles.badge}>{badge}</Text> : null}
    </Pressable>
  );
}

/** Glass pill button with an optional icon ("Layer", "Save"). */
export function GlassPill({
  label,
  icon,
  onPress,
  strong,
  iconOnly,
  testID,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  strong?: boolean;
  /** Narrow screens: just the icon (the label stays as the accessibility label). */
  iconOnly?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}
      style={({ pressed }) => pressed && { opacity: 0.75 }}
    >
      <Glass
        interactive
        tint={strong ? 'rgba(255,255,255,0.85)' : undefined}
        style={[styles.pill, iconOnly && icon ? { paddingHorizontal: 12 } : null]}
      >
        {icon ? <Ionicons name={icon} size={20} color={strong ? '#000' : '#fff'} /> : null}
        {iconOnly && icon ? null : (
          <Text style={[styles.pillText, strong && { color: '#000' }]}>{label}</Text>
        )}
      </Glass>
    </Pressable>
  );
}

export function ErrorNote({ text, testID }: { text: string; testID?: string }) {
  return (
    <Text style={styles.error} testID={testID}>
      {text}
    </Text>
  );
}

export function hexAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1] ?? '0', 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

export const kitStyles = StyleSheet.create({
  muted: { color: colors.textMuted, ...type.caption },
  label: { color: colors.text, fontSize: 16, marginBottom: spacing.sm },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  page: { flex: 1, backgroundColor: colors.bg },
  column: { width: '100%', alignSelf: 'center' },
  content: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.lg },
  headerBar: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  centerTitle: {
    position: 'absolute',
    left: 56,
    right: 56,
    textAlign: 'center',
    color: colors.text,
    ...type.title,
  },
  largeTitle: { color: colors.text, ...type.largeTitle },
  midTitle: { color: colors.text, ...type.largeTitle, fontSize: 28 },
  headerShort: { paddingBottom: spacing.xs, gap: spacing.xs },
  title: { color: colors.text, ...type.title },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: 'rgba(0,0,0,0.92)',
  },
  red: {
    minHeight: 58,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  redText: { color: '#fff', fontSize: 19, fontWeight: '800' },
  choice: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingVertical: spacing.xl,
    alignItems: 'center',
    gap: spacing.lg,
  },
  choiceLabel: { color: colors.text, fontSize: 20, fontWeight: '500' },
  choiceCompact: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    gap: spacing.md,
  },
  group: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: '#3A3A3C' },
  rowCompact: { minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: 6 },
  rowLabel: { color: colors.text, fontSize: 19 },
  rowSub: { color: colors.textMuted, fontSize: 14, marginTop: 2 },
  fab: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    minHeight: 58,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  fabRound: {
    width: 76,
    height: 76,
    borderRadius: 38,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  fabText: { color: '#fff', fontSize: 19, fontWeight: '600' },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.ok,
    color: '#fff',
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'center',
    lineHeight: 18,
    overflow: 'hidden',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: 24,
  },
  pillText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  error: {
    color: '#fff',
    backgroundColor: 'rgba(255,31,31,0.18)',
    borderColor: 'rgba(255,31,31,0.5)',
    borderWidth: 1,
    padding: spacing.md,
    borderRadius: radius.sm,
    fontSize: 14,
  },
});
