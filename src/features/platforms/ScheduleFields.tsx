import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { RedSwitch } from '../../components/kit';
import { Button } from '../../components/ui';
import { useT } from '../../i18n';
import { fromVnWall, toVnWall } from '../../lib/vnTime';
import { colors, radius, spacing } from '../../theme';
import { DateWheelSheet, TimeWheelSheet } from './WheelPicker';

const pad = (n: number) => String(n).padStart(2, '0');
const showDate = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
const showTime = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * "Schedule" switch with Date and Time rows underneath. Each row opens a wheel picker (no typing,
 * so the keyboard never covers the form), plus quick picks.
 */
export function ScheduleFields({
  value,
  onChange,
  error,
  always,
  vietnam,
}: {
  /** No switch: a time is needed (null shows "Choose"). */
  always?: boolean;
  /** Show and pick Vietnam time whatever the phone's time zone is. */
  vietnam?: boolean;
  /** Epoch ms, or null for "start now". */
  value: number | null;
  onChange: (v: number | null) => void;
  error?: string;
}) {
  const t = useT();
  // The time shown when scheduling is switched on: an hour from now, on the minute.
  const [fallback] = useState(() => {
    const d = new Date(Date.now() + 60 * 60_000);
    d.setSeconds(0, 0);
    return d.getTime();
  });
  const when = value ?? fallback;
  const toWall = vietnam ? toVnWall : (ms: number) => ms;
  const fromWall = vietnam ? fromVnWall : (ms: number) => ms;
  const [open, setOpen] = useState<'date' | 'time' | null>(null);
  const quick = (ms: number) => {
    const d = new Date(ms);
    d.setSeconds(0, 0);
    onChange(d.getTime());
  };
  return (
    <View style={styles.group}>
      {always ? null : (
        <View style={styles.row}>
          <Text style={styles.label}>{t('Schedule')}</Text>
          <RedSwitch
            value={value !== null}
            onChange={(on) => onChange(on ? when : null)}
            testID="event-schedule"
            label={t('Schedule')}
          />
        </View>
      )}
      {value !== null || always ? (
        <>
          <Pressable
            style={[styles.row, styles.divider]}
            onPress={() => setOpen('date')}
            accessibilityRole="button"
            testID="event-date"
          >
            <Text style={styles.label}>{t('Date')}</Text>
            <View style={styles.pick}>
              <Text style={styles.pickText}>
                {value === null ? t('Choose') : showDate(toWall(value))}
              </Text>
              <Ionicons name="calendar-outline" size={18} color={colors.textMuted} />
            </View>
          </Pressable>
          <Pressable
            style={[styles.row, styles.divider]}
            onPress={() => setOpen('time')}
            accessibilityRole="button"
            testID="event-time"
          >
            <Text style={styles.label}>{t('Time')}</Text>
            <View style={styles.pick}>
              <Text style={styles.pickText}>
                {value === null ? t('Choose') : showTime(toWall(value))}
              </Text>
              <Ionicons name="time-outline" size={18} color={colors.textMuted} />
            </View>
          </Pressable>
          <View style={styles.quick}>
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
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </>
      ) : null}
      {open === 'date' ? (
        <DateWheelSheet
          value={toWall(when)}
          onCancel={() => setOpen(null)}
          onSet={(v) => {
            onChange(fromWall(v));
            setOpen(null);
          }}
        />
      ) : null}
      {open === 'time' ? (
        <TimeWheelSheet
          value={toWall(when)}
          onCancel={() => setOpen(null)}
          onSet={(v) => {
            onChange(fromWall(v));
            setOpen(null);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: spacing.lg,
  },
  divider: { borderTopWidth: 1, borderTopColor: '#3A3A3C' },
  label: { color: colors.text, fontSize: 19 },
  pick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.fill,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  pickText: { color: colors.text, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  quick: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    paddingTop: spacing.xs,
  },
  error: {
    color: '#fff',
    margin: spacing.md,
    marginTop: 0,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,31,31,0.18)',
  },
});
