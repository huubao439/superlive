import { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { Button } from '../../components/ui';
import { RedButton } from '../../components/kit';
import { useT } from '../../i18n';
import { colors, radius, spacing } from '../../theme';
import { GlassSheet } from './components';

const ITEM = 40;
const pad2 = (n: number) => String(n).padStart(2, '0');

export const daysInMonth = (year: number, month0: number) =>
  new Date(year, month0 + 1, 0).getDate();

/**
 * One scrolling column of a wheel picker: the middle row is the selected one. Scrolling snaps to
 * a row (native snap on iOS; on web a short pause after scrolling settles it), and tapping a row
 * selects it. No keyboard, so nothing covers the form.
 */
function Wheel({
  items,
  index,
  onChange,
  rows,
  testID,
}: {
  items: string[];
  index: number;
  onChange: (i: number) => void;
  rows: number;
  testID: string;
}) {
  const ref = useRef<ScrollViewInstance>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = useRef(index);
  const [live, setLive] = useState(index);
  const edge = ITEM * Math.floor(rows / 2);

  const scrollTo = (i: number, animated: boolean) =>
    ref.current?.scrollTo({ y: i * ITEM, animated });

  // Follow changes made from outside (e.g. day 31 → 30 when the month changes).
  useEffect(() => {
    if (shown.current !== index) {
      shown.current = index;
      setLive(index);
      scrollTo(index, true);
    }
  }, [index]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const settle = (y: number) => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(y / ITEM)));
    if (Math.abs(y - i * ITEM) > 1) scrollTo(i, true);
    shown.current = i;
    setLive(i);
    if (i !== index) onChange(i);
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    setLive(Math.max(0, Math.min(items.length - 1, Math.round(y / ITEM))));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => settle(y), 150);
  };

  return (
    <ScrollView
      ref={ref}
      style={{ height: ITEM * rows, flex: 1 }}
      contentContainerStyle={{ paddingVertical: edge }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM}
      decelerationRate="fast"
      scrollEventThrottle={16}
      onScroll={onScroll}
      onMomentumScrollEnd={(e) => {
        if (timer.current) clearTimeout(timer.current);
        settle(e.nativeEvent.contentOffset.y);
      }}
      onLayout={() => scrollTo(index, false)}
      nestedScrollEnabled
      testID={testID}
    >
      {items.map((label, i) => {
        const away = Math.abs(i - live);
        return (
          <Pressable
            key={label}
            onPress={() => {
              scrollTo(i, true);
              shown.current = i;
              setLive(i);
              if (i !== index) onChange(i);
            }}
            style={styles.item}
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
            testID={`${testID}-${label}`}
          >
            <Text
              style={[
                styles.itemText,
                away === 0 && styles.itemOn,
                { opacity: away === 0 ? 1 : away === 1 ? 0.6 : 0.3 },
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Popup with wheel columns, column titles and Cancel / Set. */
function WheelSheet({
  title,
  columns,
  onCancel,
  onSet,
  testID,
}: {
  title: string;
  columns: {
    key: string;
    label: string;
    items: string[];
    index: number;
    onChange: (i: number) => void;
  }[];
  onCancel: () => void;
  onSet: () => void;
  testID: string;
}) {
  const t = useT();
  const win = useWindowDimensions();
  // A phone turned sideways has little height: 3 rows instead of 5.
  const rows = win.height < 520 ? 3 : 5;
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onCancel}>
      <GlassSheet title={title} onClose={onCancel} maxHeight="80%" testID={testID}>
        <View style={styles.heads}>
          {columns.map((c) => (
            <Text key={c.key} style={styles.head}>
              {c.label}
            </Text>
          ))}
        </View>
        <View>
          <View pointerEvents="none" style={[styles.band, { top: ITEM * Math.floor(rows / 2) }]} />
          <View style={styles.columns}>
            {columns.map((c) => (
              <Wheel
                key={c.key}
                items={c.items}
                index={c.index}
                onChange={c.onChange}
                rows={rows}
                testID={`wheel-${c.key}`}
              />
            ))}
          </View>
        </View>
        <View style={styles.buttons}>
          <Button label={t('Cancel')} onPress={onCancel} testID="picker-cancel" />
          <RedButton label={t('Set')} onPress={onSet} testID="picker-set" style={styles.set} />
        </View>
      </GlassSheet>
    </Modal>
  );
}

/** Year / Month / Day wheels. Keeps the time of day of `value`. */
export function DateWheelSheet({
  value,
  onSet,
  onCancel,
}: {
  value: number;
  onSet: (v: number) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const start = new Date(value);
  const firstYear = Math.min(new Date().getFullYear(), start.getFullYear());
  const years = Array.from({ length: 6 }, (_, i) => firstYear + i);
  const [y, setY] = useState(years.indexOf(start.getFullYear()));
  const [m, setM] = useState(start.getMonth());
  const [d, setD] = useState(start.getDate() - 1);
  const days = daysInMonth(years[y]!, m);
  const day = Math.min(d, days - 1);
  return (
    <WheelSheet
      title={t('Date')}
      testID="sheet-date"
      columns={[
        {
          key: 'year',
          label: t('Year'),
          items: years.map(String),
          index: y,
          onChange: setY,
        },
        {
          key: 'month',
          label: t('Month'),
          items: Array.from({ length: 12 }, (_, i) => pad2(i + 1)),
          index: m,
          onChange: setM,
        },
        {
          key: 'day',
          label: t('Day'),
          items: Array.from({ length: days }, (_, i) => pad2(i + 1)),
          index: day,
          onChange: setD,
        },
      ]}
      onCancel={onCancel}
      onSet={() => {
        const next = new Date(value);
        next.setFullYear(years[y]!, m, day + 1);
        onSet(next.getTime());
      }}
    />
  );
}

/** Hour / Minute wheels (24-hour). Keeps the date of `value`. */
export function TimeWheelSheet({
  value,
  onSet,
  onCancel,
}: {
  value: number;
  onSet: (v: number) => void;
  onCancel: () => void;
}) {
  const t = useT();
  const start = new Date(value);
  const [h, setH] = useState(start.getHours());
  const [min, setMin] = useState(start.getMinutes());
  return (
    <WheelSheet
      title={t('Time')}
      testID="sheet-time"
      columns={[
        {
          key: 'hour',
          label: t('Hour'),
          items: Array.from({ length: 24 }, (_, i) => pad2(i)),
          index: h,
          onChange: setH,
        },
        {
          key: 'minute',
          label: t('Minute'),
          items: Array.from({ length: 60 }, (_, i) => pad2(i)),
          index: min,
          onChange: setMin,
        },
      ]}
      onCancel={onCancel}
      onSet={() => {
        const next = new Date(value);
        next.setHours(h, min, 0, 0);
        onSet(next.getTime());
      }}
    />
  );
}

const styles = StyleSheet.create({
  heads: { flexDirection: 'row' },
  head: { flex: 1, textAlign: 'center', color: colors.textMuted, fontSize: 15, fontWeight: '600' },
  columns: { flexDirection: 'row' },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: ITEM,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  item: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  itemText: { color: colors.text, fontSize: 20, fontVariant: ['tabular-nums'] },
  itemOn: { fontWeight: '800' },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  set: { minWidth: 96 },
});
