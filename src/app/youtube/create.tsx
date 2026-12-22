import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { safePickImage } from '../../components/ImageRow';
import { ErrorNote, Page, RedButton, ScreenHeader } from '../../components/kit';
import { ChipsRow, SwitchGroup } from '../../features/platforms/components';
import { ScheduleFields } from '../../features/platforms/ScheduleFields';
import { EventTextFields, ThumbPicker } from '../../features/platforms/EventFields';
import { useLiveTargetStore } from '../../store/liveTargetStore';
import { useMatchStore } from '../../store/matchStore';
import { useYouTubeStore } from '../../store/youtubeStore';
import { colors, spacing } from '../../theme';
import type { Privacy } from '../../youtube/api';
import { youtubeApi } from '../../youtube/controller';
import { createYouTubeEvent, defaultBroadcastTitle } from '../../youtube/session';
import { mark, useT } from '../../i18n';

const PRIVACY: { value: Privacy; label: string }[] = [
  { value: 'public', label: mark('Public') },
  { value: 'unlisted', label: mark('Unlisted') },
  { value: 'private', label: mark('Private') },
];

/** New YouTube event: title, description, thumbnail, made for kids, privacy, schedule. */
export default function CreateYouTubeEventScreen() {
  const t = useT();
  const setup = useMatchStore((s) => s.setup);
  const privacy = useYouTubeStore((s) => s.privacy);
  const setPrivacy = useYouTubeStore((s) => s.setPrivacy);
  const [title, setTitle] = useState(() => defaultBroadcastTitle(setup.home.name, setup.away.name));
  const [description, setDescription] = useState('');
  const [forKids, setForKids] = useState(false);
  const [scheduledAt, setScheduledAt] = useState<number | null>(null);
  const [useThumb, setUseThumb] = useState(false);
  const [thumbnail, setThumbnail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | undefined>();

  const pickThumb = () =>
    void safePickImage({ maxSize: 1280, format: 'jpeg' }).then(
      (img) => img && setThumbnail(img.uri),
    );

  const onCreate = async () => {
    setError(null);
    setScheduleError(undefined);
    if (!title.trim()) {
      setError(t('Give the event a title.'));
      return;
    }
    if (scheduledAt !== null && (scheduledAt < 0 || scheduledAt < Date.now())) {
      setScheduleError(t('Pick a valid time in the future.'));
      return;
    }
    setBusy(true);
    try {
      const event = await createYouTubeEvent(youtubeApi, {
        title: title.trim(),
        description: description.trim(),
        privacy,
        madeForKids: forKids,
        scheduledStartTime: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      });
      // Straight on to setup with the new event (Back returns to the list).
      const toSetup = () => {
        useLiveTargetStore.getState().setTarget({
          kind: 'youtube',
          broadcastId: event.id,
          title: event.title,
          boundStreamId: event.boundStreamId,
          privacy: event.privacy,
          scheduledStartTime: event.scheduledStartTime,
        });
        router.replace('/setup');
      };
      if (useThumb && thumbnail) {
        try {
          const blob = await (await fetch(thumbnail)).blob();
          await youtubeApi.setThumbnail(event.id, blob);
        } catch (e) {
          // The event exists; only the picture failed (e.g. channel not verified for thumbnails).
          setError(
            t('Event created, but the thumbnail was not set: {reason}', {
              reason: e instanceof Error ? e.message : String(e),
            }),
          );
          // Stay long enough to read it (busy, so the event isn't created twice).
          await new Promise((r) => setTimeout(r, 2500));
          toSetup();
          return;
        }
      }
      toSetup();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      header={<ScreenHeader title={t('Create Event')} centered />}
      footer={
        <RedButton
          label={t('Create Event')}
          busy={busy}
          onPress={() => void onCreate()}
          testID="event-create"
        />
      }
    >
      <EventTextFields
        title={title}
        setTitle={setTitle}
        description={description}
        setDescription={setDescription}
        maxTitle={100}
      />
      <View style={styles.rule} />
      <SwitchGroup
        label={t('Custom thumbnail')}
        value={useThumb}
        onChange={(on) => {
          setUseThumb(on);
          if (on && !thumbnail) pickThumb();
        }}
        testID="event-thumbnail"
      >
        <ThumbPicker uri={thumbnail} onPress={pickThumb} />
      </SwitchGroup>
      <SwitchGroup label={t('For Kid')} value={forKids} onChange={setForKids} testID="event-kids" />
      <ChipsRow
        label={t('Privacy')}
        options={PRIVACY}
        value={privacy}
        onChange={setPrivacy}
        testIDPrefix="event-privacy"
      />
      <ScheduleFields value={scheduledAt} onChange={setScheduledAt} error={scheduleError} />
      {error ? <ErrorNote text={error} testID="event-error" /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  rule: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
});
