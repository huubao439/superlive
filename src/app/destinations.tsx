import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Page, ScreenHeader } from '../components/kit';

import { Button, Card, Field, SectionTitle, Segmented } from '../components/ui';
import { confirm } from '../lib/confirm';
import { useDestinationStore } from '../store/destinationStore';
import { useLiveTargetStore } from '../store/liveTargetStore';
import {
  PLATFORM_LABELS,
  PLATFORM_SERVERS,
  validateDestination,
  type Destination,
  type DestinationDraft,
  type DestinationErrors,
  type Platform,
} from '../stream/destinations';
import { colors, spacing } from '../theme';
import { useT } from '../i18n';

const PLATFORM_OPTIONS = (Object.keys(PLATFORM_LABELS) as Platform[]).map((p) => ({
  value: p,
  label: PLATFORM_LABELS[p],
}));

/** Saved stream-key destinations (YouTube / Facebook / any RTMP server). ?platform= filters the list. */
export default function DestinationsScreen() {
  const t = useT();
  const params = useLocalSearchParams<{ platform?: Platform }>();
  const filter =
    params.platform && params.platform in PLATFORM_LABELS ? params.platform : undefined;
  const all = useDestinationStore((s) => s.destinations);
  const destinations = filter ? all.filter((d) => d.platform === filter) : all;
  const selectedId = useDestinationStore((s) => s.selectedId);
  const select = useDestinationStore((s) => s.select);
  const remove = useDestinationStore((s) => s.remove);
  const [editing, setEditing] = useState<Destination | 'new' | null>(
    destinations.length ? null : 'new',
  );

  const onDelete = async (d: Destination) => {
    if (
      await confirm(
        t('Delete destination?'),
        t('"{name}" and its saved stream key will be removed.', { name: d.name }),
        'Delete',
      )
    ) {
      await remove(d.id);
    }
  };

  return (
    <Page
      header={
        <ScreenHeader
          title={
            filter
              ? t('{platform} stream key', {
                  platform: filter === 'custom' ? 'RTMP' : PLATFORM_LABELS[filter],
                })
              : t('Stream keys')
          }
        />
      }
    >
      {editing ? (
        <DestinationForm
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          defaultPlatform={filter ?? 'youtube'}
          onDone={() => setEditing(null)}
        />
      ) : (
        <Button
          label={t('+ Add destination')}
          variant="primary"
          size="lg"
          onPress={() => setEditing('new')}
          testID="dest-add"
        />
      )}

      {destinations.length > 0 && (
        <SectionTitle>{t('Saved ({n})', { n: destinations.length })}</SectionTitle>
      )}
      {destinations.map((d) => {
        const selected = d.id === selectedId;
        return (
          <Pressable
            key={d.id}
            onPress={() => select(d.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
          >
            <Card style={selected ? styles.selectedCard : undefined}>
              <View style={styles.cardHeader}>
                <View style={[styles.radio, selected && styles.radioOn]} />
                <Text style={styles.name} numberOfLines={1}>
                  {d.name}
                </Text>
                <Text style={styles.platform}>{t(PLATFORM_LABELS[d.platform])}</Text>
              </View>
              <Text style={styles.url} numberOfLines={1}>
                {d.serverUrl}
              </Text>
              <Text style={[styles.key, !d.hasKey && { color: colors.warn }]}>
                {d.hasKey ? t('Stream key saved securely') : t('No stream key')}
              </Text>
              <View style={styles.actions}>
                <Button
                  label={t('Use for this stream')}
                  size="sm"
                  variant="danger"
                  onPress={() => {
                    select(d.id);
                    useLiveTargetStore.getState().setTarget({
                      kind: 'key',
                      destinationId: d.id,
                      name: d.name,
                      platform: d.platform,
                    });
                    router.push('/setup');
                  }}
                  testID={`dest-use-${d.name}`}
                />
                <Button label={t('Edit')} size="sm" onPress={() => setEditing(d)} />
                <Button
                  label={t('Delete')}
                  size="sm"
                  variant="ghost"
                  onPress={() => void onDelete(d)}
                />
              </View>
            </Card>
          </Pressable>
        );
      })}
    </Page>
  );
}

function DestinationForm({
  initial,
  defaultPlatform,
  onDone,
}: {
  initial: Destination | null;
  defaultPlatform: Platform;
  onDone: () => void;
}) {
  const t = useT();
  const save = useDestinationStore((s) => s.save);
  const [draft, setDraft] = useState<DestinationDraft>({
    name: initial?.name ?? (defaultPlatform === 'custom' ? '' : PLATFORM_LABELS[defaultPlatform]),
    platform: initial?.platform ?? defaultPlatform,
    serverUrl: initial?.serverUrl ?? PLATFORM_SERVERS[defaultPlatform][0] ?? '',
    streamKey: '',
  });
  const [errors, setErrors] = useState<DestinationErrors>({});
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const servers = PLATFORM_SERVERS[draft.platform];

  const update = (patch: Partial<DestinationDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const onPlatform = (platform: Platform) =>
    update({
      platform,
      serverUrl: PLATFORM_SERVERS[platform][0] ?? '',
      name: draft.name || (platform === 'custom' ? 'MediaMTX (PC)' : PLATFORM_LABELS[platform]),
    });

  const onSave = async () => {
    const errs = validateDestination(draft, Boolean(initial?.hasKey));
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      await save(draft, initial?.id);
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <SectionTitle>{initial ? t('Edit destination') : t('New destination')}</SectionTitle>
      <Segmented
        options={PLATFORM_OPTIONS}
        value={draft.platform}
        onChange={onPlatform}
        testIDPrefix="dest-platform"
      />
      <Field
        label={t('Name')}
        value={draft.name}
        onChangeText={(name) => update({ name })}
        placeholder={t('e.g. My YouTube')}
        error={errors.name}
        testID="dest-name"
      />
      <Field
        label={t('Server URL')}
        value={draft.serverUrl}
        onChangeText={(serverUrl) => update({ serverUrl })}
        autoCapitalize="none"
        keyboardType="url"
        error={errors.serverUrl}
        hint={
          draft.platform === 'facebook'
            ? t('Facebook requires RTMPS. Copy the key from Facebook Live Producer.')
            : draft.platform === 'custom'
              ? t('Android emulator: rtmp://10.0.2.2:1935/live · iPhone: rtmp://<PC-IP>:1935/live')
              : undefined
        }
        testID="dest-url"
      />
      {servers.length > 1 && (
        <View style={styles.serverChips}>
          {servers.map((s) => (
            <Button
              key={s}
              label={s.startsWith('rtmps') ? t('Use RTMPS') : t('Use RTMP')}
              size="sm"
              variant={draft.serverUrl === s ? 'primary' : 'secondary'}
              onPress={() => update({ serverUrl: s })}
            />
          ))}
        </View>
      )}
      <Field
        label={t('Stream key')}
        value={draft.streamKey}
        onChangeText={(streamKey) => update({ streamKey })}
        autoCapitalize="none"
        secureTextEntry={!showKey}
        placeholder={
          initial?.hasKey ? t('Saved (leave empty to keep it)') : t('Paste the stream key')
        }
        error={errors.streamKey}
        hint={t('Stored only in secure storage on this device.')}
        testID="dest-key"
      />
      <Button
        label={showKey ? t('Hide key') : t('Show key')}
        size="sm"
        variant="ghost"
        onPress={() => setShowKey((v) => !v)}
        style={{ alignSelf: 'flex-start' }}
      />
      <View style={styles.actions}>
        <Button label={t('Cancel')} onPress={onDone} style={{ flex: 1 }} />
        <Button
          label={saving ? t('Saving…') : t('Save')}
          variant="primary"
          onPress={() => void onSave()}
          disabled={saving}
          style={{ flex: 1 }}
          testID="dest-save"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  selectedCard: { borderColor: colors.accent },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.textMuted },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  name: { color: colors.text, fontSize: 17, fontWeight: '700', flex: 1 },
  platform: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  url: { color: colors.textMuted, fontSize: 13, fontFamily: 'monospace' },
  key: { color: colors.ok, fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  serverChips: { flexDirection: 'row', gap: spacing.sm },
});
