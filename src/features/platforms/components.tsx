import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform as RNPlatform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChoiceCard, Fab, Page, RedSwitch, ScreenHeader, kitStyles } from '../../components/kit';
import { Button, Field } from '../../components/ui';
import type { Platform } from '../../stream/destinations';
import { colors, radius, spacing } from '../../theme';
import { t, useT } from '../../i18n';

export const PLATFORM_COLORS: Record<Platform, string> = {
  youtube: '#FF0000',
  facebook: '#1877F2',
  custom: '#8E8E93',
};

const PLATFORM_ICONS: Record<Platform, keyof typeof Ionicons.glyphMap> = {
  youtube: 'logo-youtube',
  facebook: 'logo-facebook',
  custom: 'videocam-outline',
};

export function PlatformIcon({
  platform,
  size = 22,
  color = '#fff',
}: {
  platform: Platform;
  size?: number;
  color?: string;
}) {
  return <Ionicons name={PLATFORM_ICONS[platform]} size={size} color={color} />;
}

/**
 * Signed-out screen for a platform: "Login to …" and "Stream with Stream Key" cards, with a
 * footnote and a red link underneath.
 */
export function SignInChoices({
  platform,
  title,
  configured,
  ready,
  busy,
  onSignIn,
  onStreamKey,
  notConfiguredText,
  note,
  linkLabel,
  onLink,
  error,
  testIDPrefix,
}: {
  platform: Platform;
  title: string;
  configured: boolean;
  ready: boolean;
  busy: boolean;
  onSignIn: () => void;
  onStreamKey: () => void;
  notConfiguredText: string;
  note?: string;
  linkLabel?: string;
  onLink?: () => void;
  error?: string | null;
  testIDPrefix: string;
}) {
  const t = useT();
  // Fits without scrolling: compact cards on short screens, side by side on its side.
  const win = useWindowDimensions();
  const wide = win.width > win.height && win.width >= 560;
  const short = win.height < 740;
  return (
    <Page maxWidth={wide ? 900 : 640} header={<ScreenHeader title={title} />}>
      {short ? null : <View style={{ height: spacing.md }} />}
      <View style={wide ? styles.choicesRow : styles.choices}>
        <ChoiceCard
          compact={short}
          style={wide ? { flex: 1 } : undefined}
          label={busy ? t('Signing in…') : t('Login to {title}', { title })}
          icon={PLATFORM_ICONS[platform]}
          color={PLATFORM_COLORS[platform]}
          onPress={onSignIn}
          disabled={!configured || !ready}
          busy={busy}
          testID={`${testIDPrefix}-signin`}
        />
        <ChoiceCard
          compact={short}
          style={wide ? { flex: 1 } : undefined}
          label={t('Stream with Stream Key')}
          icon="key-outline"
          color="#3B82F6"
          onPress={onStreamKey}
          testID={`${testIDPrefix}-use-key`}
        />
      </View>
      {!configured ? (
        <Text style={[kitStyles.muted, styles.center]} testID={`${testIDPrefix}-not-configured`}>
          {notConfiguredText}
        </Text>
      ) : null}
      {note ? (
        <Text
          style={[styles.note, styles.center, short && { marginTop: spacing.sm, fontSize: 14 }]}
        >
          {note}
        </Text>
      ) : null}
      {linkLabel && onLink ? (
        <Pressable onPress={onLink} hitSlop={8}>
          <Text style={[styles.link, styles.center, short && { marginTop: 0 }]}>{linkLabel}</Text>
        </Pressable>
      ) : null}
      {error ? (
        <Text style={styles.error} testID={`${testIDPrefix}-error`}>
          {error}
        </Text>
      ) : null}
    </Page>
  );
}

/** "Events" list screen frame: large title, account avatar, list, red "+ Create" pill. */
export function EventsPage({
  avatarUrl,
  accountName,
  onAccount,
  onRefresh,
  loading,
  createLabel,
  onCreate,
  createDisabled,
  above,
  children,
  testIDPrefix,
}: {
  avatarUrl?: string;
  accountName: string;
  onAccount: () => void;
  onRefresh: () => void;
  loading: boolean;
  createLabel: string;
  onCreate: () => void;
  createDisabled?: boolean;
  above?: React.ReactNode;
  children: React.ReactNode;
  testIDPrefix: string;
}) {
  const t = useT();
  return (
    <View style={{ flex: 1 }}>
      <Page
        header={
          <ScreenHeader
            title={t('Events')}
            right={
              <>
                <Pressable
                  onPress={onRefresh}
                  hitSlop={10}
                  accessibilityLabel={t('Refresh')}
                  testID={`${testIDPrefix}-refresh`}
                >
                  {loading ? (
                    <ActivityIndicator color={colors.text} />
                  ) : (
                    <Ionicons name="refresh" size={24} color={colors.text} />
                  )}
                </Pressable>
                <Pressable
                  onPress={onAccount}
                  accessibilityLabel={`${accountName}: account`}
                  testID={`${testIDPrefix}-account`}
                >
                  <Avatar uri={avatarUrl} name={accountName} size={48} />
                </Pressable>
              </>
            }
          />
        }
      >
        {above}
        {children}
        <View style={{ height: 80 }} />
      </Page>
      <Fab
        label={createLabel}
        onPress={onCreate}
        disabled={createDisabled}
        testID={`${testIDPrefix}-create`}
      />
    </View>
  );
}

export function Avatar({ uri, name, size = 44 }: { uri?: string; name: string; size?: number }) {
  const s = { width: size, height: size, borderRadius: size / 2 };
  return uri ? (
    <Image source={{ uri }} style={[s, { backgroundColor: colors.surfaceHigh }]} />
  ) : (
    <View style={[s, styles.avatarEmpty]}>
      <Text style={[styles.avatarText, { fontSize: size * 0.42 }]}>
        {(name.trim()[0] ?? '?').toUpperCase()}
      </Text>
    </View>
  );
}

/** One event (broadcast / live video): thumbnail, bold title, "date • privacy", divider. */
export function EventRow({
  title,
  when,
  badge,
  live,
  ended,
  thumbnailUrl,
  onPress,
  onDelete,
  testID,
}: {
  title: string;
  when: string;
  badge: string;
  live?: boolean;
  /** Finished event: shown dimmed. */
  ended?: boolean;
  thumbnailUrl?: string;
  onPress: () => void;
  onDelete?: () => void;
  testID?: string;
}) {
  const t = useT();
  return (
    <View style={styles.event}>
      <Pressable
        onPress={onPress}
        onLongPress={onDelete}
        style={({ pressed }) => [
          styles.eventMain,
          ended && { opacity: 0.55 },
          pressed && { opacity: 0.4 },
        ]}
        accessibilityRole="button"
        testID={testID}
      >
        <View style={styles.thumb}>
          {thumbnailUrl ? (
            <Image source={{ uri: thumbnailUrl }} style={StyleSheet.absoluteFill} />
          ) : (
            <Ionicons name="football-outline" size={30} color="#3A3A3C" />
          )}
          {live ? <Text style={styles.liveTag}>{t('LIVE')}</Text> : null}
        </View>
        <View style={styles.eventText}>
          <Text style={styles.eventTitle} numberOfLines={2}>
            {title || t('(untitled)')}
          </Text>
          <Text style={styles.eventMeta} numberOfLines={1}>
            {when} • {badge}
          </Text>
        </View>
      </Pressable>
      {onDelete ? (
        <Pressable
          onPress={onDelete}
          hitSlop={8}
          style={styles.delete}
          accessibilityLabel={`Delete ${title}`}
          testID={testID ? `${testID}-delete` : undefined}
        >
          <Ionicons name="trash-outline" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "14/12/26, 16:30" (day first). */
export function formatShort(epochMs: number): string {
  const d = new Date(epochMs);
  return `${d.getDate()}/${d.getMonth() + 1}/${String(d.getFullYear()).slice(2)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatWhen(epochMs: number | undefined, fallback = t('Starts when you go live')) {
  return epochMs ? formatShort(epochMs) : fallback;
}

/** "Dec 10 at 5:18 PM". */
export function formatLong(epochMs: number): string {
  const d = new Date(epochMs);
  const date = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${date} at ${time}`;
}

const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Parses local "YYYY-MM-DD" + "HH:MM"; null if invalid. */
export function parseLocalDateTime(date: string, time: string): number | null {
  const dm = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(date.trim());
  const tm = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!dm || !tm) return null;
  const d = new Date(Number(dm[1]), Number(dm[2]) - 1, Number(dm[3]), Number(tm[1]), Number(tm[2]));
  return Number.isNaN(d.getTime()) || Number(tm[1]) > 23 ? null : d.getTime();
}

/**
 * "Schedule" switch row with a "Start time" row underneath; tapping the time opens date and
 * time fields with quick picks.
 */
export function ScheduleFields({
  value,
  onChange,
  error,
}: {
  /** Epoch ms, or null for "start now". */
  value: number | null;
  onChange: (v: number | null) => void;
  error?: string;
}) {
  const t = useT();
  const [date, setDate] = useState(() => toDate(new Date(value ?? Date.now() + 60 * 60_000)));
  const [time, setTime] = useState(() => toTime(new Date(value ?? Date.now() + 60 * 60_000)));
  const [editing, setEditing] = useState(false);
  const apply = (d: string, tm: string) => {
    setDate(d);
    setTime(tm);
    onChange(parseLocalDateTime(d, tm) ?? -1);
  };
  const quick = (ms: number) => {
    const d = new Date(ms);
    apply(toDate(d), toTime(d));
  };
  const parsed = parseLocalDateTime(date, time);
  return (
    <View style={styles.group}>
      <View style={styles.groupRow}>
        <Text style={styles.groupLabel}>{t('Schedule')}</Text>
        <RedSwitch
          value={value !== null}
          onChange={(on) => {
            onChange(on ? (parseLocalDateTime(date, time) ?? -1) : null);
            setEditing(on);
          }}
          testID="event-schedule"
          label={t('Schedule')}
        />
      </View>
      {value !== null ? (
        <>
          <Pressable
            style={[styles.groupRow, styles.divider]}
            onPress={() => setEditing(!editing)}
            accessibilityRole="button"
          >
            <Text style={styles.groupLabel}>{t('Start time')}</Text>
            <Text style={styles.groupValue}>{parsed ? formatShort(parsed) : t('Invalid')}</Text>
          </Pressable>
          {editing ? (
            <View style={styles.schedule}>
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Field
                    label={t('Date (YYYY-MM-DD)')}
                    value={date}
                    onChangeText={(d) => apply(d, time)}
                    testID="event-date"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Field
                    label={t('Time (HH:MM)')}
                    value={time}
                    onChangeText={(v) => apply(date, v)}
                    testID="event-time"
                  />
                </View>
              </View>
              <View style={styles.row}>
                <Button
                  label={t('In 30 min')}
                  size="sm"
                  onPress={() => quick(Date.now() + 30 * 60_000)}
                />
                <Button
                  label={t('In 1 hour')}
                  size="sm"
                  onPress={() => quick(Date.now() + 60 * 60_000)}
                />
                <Button
                  label={t('Tomorrow')}
                  size="sm"
                  onPress={() => quick(Date.now() + 24 * 60 * 60_000)}
                />
              </View>
            </View>
          ) : null}
          {error ? <Text style={[styles.error, { margin: spacing.md }]}>{error}</Text> : null}
        </>
      ) : null}
    </View>
  );
}

/** Outlined group with a switch row; its content shows when on (e.g. Custom thumbnail). */
export function SwitchGroup({
  label,
  value,
  onChange,
  children,
  testID,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  children?: React.ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.group}>
      <View style={styles.groupRow}>
        <Text style={styles.groupLabel}>{label}</Text>
        <RedSwitch value={value} onChange={onChange} testID={testID} label={label} />
      </View>
      {value && children ? <View style={styles.divider}>{children}</View> : null}
    </View>
  );
}

/** Choice chips inside an outlined group (privacy). */
export function ChipsRow<T extends string>({
  label,
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  testIDPrefix?: string;
}) {
  return (
    <View style={[styles.group, { padding: spacing.lg, gap: spacing.md }]}>
      <Text style={styles.groupLabel}>{label}</Text>
      <View style={styles.row}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
              style={[styles.chip, on && styles.chipOn]}
            >
              <Text style={[styles.chipText, on && { color: '#fff' }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Bottom sheet with a liquid-glass surface (Add overlay, Edit, Layers). */
/**
 * Popup used everywhere (colour, layers, add overlay, quality…). Upright it slides up from the
 * bottom; on a phone turned sideways it is a centred card that may use nearly the full height, so
 * its content is never squeezed into a strip. Solid background, so nothing behind shows through.
 */
export function GlassSheet({
  title,
  onClose,
  children,
  maxHeight = '70%',
  testID,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxHeight?: `${number}%` | number;
  testID?: string;
}) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const win = useWindowDimensions();
  const landscape = win.width > win.height;
  const sheetStyle = landscape
    ? [
        styles.sheet,
        styles.sheetCard,
        {
          width: Math.min(620, win.width - insets.left - insets.right - 48),
          maxHeight: win.height - Math.max(insets.top, 12) - Math.max(insets.bottom, 12) - 16,
        },
      ]
    : [styles.sheet, { maxHeight, paddingBottom: insets.bottom + spacing.md }];
  return (
    <KeyboardAvoidingView
      style={StyleSheet.absoluteFill}
      behavior={RNPlatform.OS === 'ios' ? 'padding' : undefined}
      pointerEvents="box-none"
    >
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={t('Close')} />
      <View style={landscape ? styles.sheetCenter : styles.sheetWrap} pointerEvents="box-none">
        <View style={sheetStyle} testID={testID}>
          {landscape ? null : <View style={styles.sheetHandle} />}
          <View style={styles.sheetHeader}>
            <Text
              style={[styles.sheetTitle, landscape && styles.sheetTitleSmall]}
              numberOfLines={1}
            >
              {title}
            </Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel={t('Close sheet')}>
              <Ionicons name="close" size={landscape ? 22 : 26} color="#fff" />
            </Pressable>
          </View>
          <ScrollView
            style={styles.sheetScroll}
            contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.md }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  choices: { gap: spacing.md },
  choicesRow: { flexDirection: 'row', gap: spacing.md },
  note: { color: colors.textMuted, fontSize: 16, marginTop: spacing.xl },
  link: { color: colors.link, fontSize: 17, marginTop: spacing.md },
  error: {
    color: '#fff',
    backgroundColor: 'rgba(255,31,31,0.18)',
    borderColor: 'rgba(255,31,31,0.5)',
    borderWidth: 1,
    padding: spacing.md,
    borderRadius: radius.sm,
    fontSize: 14,
  },
  avatarEmpty: {
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.text, fontWeight: '700' },
  event: { flexDirection: 'row', alignItems: 'center' },
  eventMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  thumb: {
    width: 96,
    height: 72,
    borderRadius: 4,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveTag: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    backgroundColor: colors.accent,
    color: '#fff',
    fontSize: 10,
    fontWeight: '900',
    paddingHorizontal: 4,
    borderRadius: 3,
    overflow: 'hidden',
  },
  eventText: {
    flex: 1,
    gap: 6,
    paddingVertical: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: '#1F1F1F',
  },
  eventTitle: { color: colors.text, fontSize: 19, fontWeight: '700' },
  eventMeta: { color: colors.textMuted, fontSize: 15 },
  delete: { paddingLeft: spacing.sm, paddingVertical: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  group: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    paddingHorizontal: spacing.lg,
  },
  divider: { borderTopWidth: 1, borderTopColor: '#3A3A3C' },
  groupLabel: { color: colors.text, fontSize: 19 },
  groupValue: { color: colors.textMuted, fontSize: 17 },
  schedule: { padding: spacing.lg, paddingTop: 0, gap: spacing.md },
  chip: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.fill,
  },
  chipOn: { backgroundColor: colors.accent },
  chipText: { color: colors.textMuted, fontSize: 15, fontWeight: '700' },
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  sheetWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  sheetCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 760,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.sm,
    overflow: 'hidden',
    backgroundColor: '#1C1C1F',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  sheetCard: {
    borderRadius: 22,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  sheetScroll: { flexGrow: 0 },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sheetTitle: { color: '#fff', fontSize: 22, fontWeight: '800', flexShrink: 1 },
  sheetTitleSmall: { fontSize: 18 },
});
