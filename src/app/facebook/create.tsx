import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ErrorNote, Page, RedButton, ScreenHeader, kitStyles } from '../../components/kit';
import type { FacebookPrivacy } from '../../facebook/api';
import { createFacebookEvent } from '../../facebook/controller';
import { Avatar, ChipsRow } from '../../features/platforms/components';
import { ScheduleFields } from '../../features/platforms/ScheduleFields';
import { EventTextFields } from '../../features/platforms/EventFields';
import { useFacebookStore } from '../../store/facebookStore';
import { useLiveTargetStore } from '../../store/liveTargetStore';
import { useMatchStore } from '../../store/matchStore';
import { colors, radius, spacing } from '../../theme';
import { defaultBroadcastTitle } from '../../youtube/session';
import { mark, useT } from '../../i18n';

const PRIVACY: { value: FacebookPrivacy; label: string }[] = [
  { value: 'EVERYONE', label: mark('Public') },
  { value: 'ALL_FRIENDS', label: mark('Friends') },
  { value: 'SELF', label: mark('Only me') },
];

const SEVEN_DAYS = 7 * 24 * 60 * 60_000;

/** New Facebook live video on the chosen profile or Page (scheduling up to 7 days ahead). */
export default function CreateFacebookEventScreen() {
  const t = useT();
  const setup = useMatchStore((s) => s.setup);
  const target = useFacebookStore((s) => s.target);
  const privacy = useFacebookStore((s) => s.privacy);
  const setPrivacy = useFacebookStore((s) => s.setPrivacy);
  const [title, setTitle] = useState(() => defaultBroadcastTitle(setup.home.name, setup.away.name));
  const [description, setDescription] = useState('');
  const [scheduledAt, setScheduledAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | undefined>();

  if (!target) {
    return (
      <Page header={<ScreenHeader title={t('Create Live')} centered />}>
        <Text style={kitStyles.muted}>{t('Sign in and choose a profile or Page first.')}</Text>
      </Page>
    );
  }

  const onCreate = async () => {
    setError(null);
    setScheduleError(undefined);
    if (!title.trim()) {
      setError(t('Give the live video a title.'));
      return;
    }
    if (scheduledAt !== null) {
      // Facebook wants at least ~10 minutes' notice and at most 7 days.
      if (scheduledAt < Date.now() + 10 * 60_000) {
        setScheduleError(t('Pick a time at least 10 minutes from now.'));
        return;
      }
      if (scheduledAt > Date.now() + SEVEN_DAYS) {
        setScheduleError(t('Facebook allows scheduling up to 7 days ahead.'));
        return;
      }
    }
    setBusy(true);
    try {
      const video = await createFacebookEvent(target, {
        title: title.trim(),
        description: description.trim(),
        privacy: target.kind === 'profile' ? privacy : undefined,
        scheduledAt: scheduledAt ?? undefined,
      });
      // Straight on to setup with the new live video (Back returns to the list).
      useLiveTargetStore.getState().setTarget({
        kind: 'facebook',
        liveVideoId: video.id,
        title: video.title,
        target,
        plannedStartTime: video.plannedStartTime,
      });
      router.replace('/setup');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      header={<ScreenHeader title={t('Create Live')} centered />}
      footer={
        <RedButton
          label={t('Create Live')}
          busy={busy}
          onPress={() => void onCreate()}
          testID="event-create"
        />
      }
    >
      <View style={styles.postTo}>
        <Avatar uri={target.pictureUrl} name={target.name} size={40} />
        <View style={{ flex: 1 }}>
          <Text style={styles.postName}>{target.name}</Text>
          <Text style={kitStyles.muted}>
            {target.kind === 'page' ? t('Facebook Page') : t('Your profile')}
          </Text>
        </View>
      </View>
      <EventTextFields
        title={title}
        setTitle={setTitle}
        description={description}
        setDescription={setDescription}
        maxTitle={254}
      />
      {target.kind === 'profile' ? (
        <ChipsRow
          label={t('Who can watch')}
          options={PRIVACY}
          value={privacy}
          onChange={setPrivacy}
          testIDPrefix="event-privacy"
        />
      ) : null}
      <ScheduleFields value={scheduledAt} onChange={setScheduledAt} error={scheduleError} />
      {error ? <ErrorNote text={error} testID="event-error" /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  postTo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  postName: { color: colors.text, fontSize: 17, fontWeight: '700' },
});
