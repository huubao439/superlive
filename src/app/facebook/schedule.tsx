import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { safePickImage } from '../../components/ImageRow';
import { ErrorNote, Page, RedButton, ScreenHeader, kitStyles } from '../../components/kit';
import { Button, Field } from '../../components/ui';
import { FacebookSchedulingOffError } from '../../facebook/api';
import {
  getFacebookMatch,
  scheduleFacebookMatch,
  updateFacebookMatch,
} from '../../facebook/controller';
import { matchTitle } from '../../facebook/match';
import { SwitchGroup } from '../../features/platforms/components';
import { EventTextFields, ThumbPicker } from '../../features/platforms/EventFields';
import { ScheduleFields } from '../../features/platforms/ScheduleFields';
import { useT } from '../../i18n';
import { useFacebookStore } from '../../store/facebookStore';
import { useMatchStore } from '../../store/matchStore';
import { spacing } from '../../theme';

const MINUTE = 60_000;
const SEVEN_DAYS = 7 * 24 * 60 * MINUTE;

/** Schedule a match on a Page as a Facebook live video event, or edit one (`?id=`). */
export default function ScheduleMatchScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const target = useFacebookStore((s) => s.target);
  const teams = useMatchStore((s) => s.setup);
  const [saved] = useState(() => (id ? useFacebookStore.getState().events[id] : undefined));
  const [home, setHome] = useState(saved?.match?.home ?? (id ? '' : teams.home.name));
  const [away, setAway] = useState(saved?.match?.away ?? (id ? '' : teams.away.name));
  const [round, setRound] = useState(saved?.match?.round ?? '');
  const [venue, setVenue] = useState(saved?.match?.venue ?? '');
  const [startsAt, setStartsAt] = useState<number | null>(saved?.startsAt ?? null);
  /** null: follows the teams and round. */
  const [ownTitle, setOwnTitle] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [useCover, setUseCover] = useState(false);
  const [cover, setCover] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(!id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [schedulingOff, setSchedulingOff] = useState(false);
  const [timeError, setTimeError] = useState<string | undefined>();
  const title = ownTitle ?? matchTitle({ home, away, round });

  useEffect(() => {
    if (!id || !target) return;
    let on = true;
    getFacebookMatch(target, id).then(
      (v) => {
        if (!on) return;
        setOwnTitle(v.title);
        setDescription(v.description);
        setLoaded(true);
      },
      (e: unknown) => on && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      on = false;
    };
  }, [id, target]);

  const heading = id ? t('Edit match') : t('Schedule match');
  if (target?.kind !== 'page') {
    return (
      <Page header={<ScreenHeader title={heading} centered />}>
        <Text style={kitStyles.muted}>{t('Sign in and choose a Page first.')}</Text>
      </Page>
    );
  }

  const pickCover = () =>
    void safePickImage({ maxSize: 1920, format: 'jpeg' }).then((img) => img && setCover(img.uri));

  const onSave = async () => {
    setError(null);
    setSchedulingOff(false);
    setTimeError(undefined);
    if (!title.trim() || (!id && (!home.trim() || !away.trim()))) {
      setError(t('Fill in both teams and the title.'));
      return;
    }
    const coverUri = useCover && cover ? cover : undefined;
    if (startsAt === null && (!id || coverUri)) {
      setTimeError(t('Choose the kick-off date and time.'));
      return;
    }
    if (startsAt !== null && startsAt !== saved?.startsAt) {
      if (startsAt < Date.now() + 10 * MINUTE) {
        setTimeError(t('Pick a time at least 10 minutes from now.'));
        return;
      }
      if (startsAt > Date.now() + SEVEN_DAYS) {
        setTimeError(
          t(
            'Facebook lets apps schedule at most 7 days ahead. For a later match, create the event in Facebook Live Producer: it then shows in the list here.',
          ),
        );
        return;
      }
    }
    setBusy(true);
    try {
      const match = { home, away, round, venue };
      let matchId = id;
      let coverError: string | undefined;
      if (id) {
        ({ coverError } = await updateFacebookMatch(target, id, {
          title: title.trim(),
          description: description.trim(),
          startsAt: startsAt ?? undefined,
          coverUri,
          match,
        }));
      } else {
        const made = await scheduleFacebookMatch(target, {
          title: title.trim(),
          description: description.trim(),
          startsAt: startsAt!,
          coverUri,
          match,
        });
        matchId = made.id;
        coverError = made.coverError;
      }
      const params = { id: matchId!, ...(coverError ? { coverError } : {}) };
      if (id) router.dismissTo({ pathname: '/facebook/match', params });
      else router.replace({ pathname: '/facebook/match', params });
    } catch (e) {
      setSchedulingOff(e instanceof FacebookSchedulingOffError);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      header={<ScreenHeader title={heading} centered />}
      footer={
        <RedButton
          label={id ? t('Save changes') : t('Schedule match')}
          busy={busy}
          disabled={!loaded}
          onPress={() => void onSave()}
          testID="match-save"
        />
      }
    >
      <Text style={kitStyles.muted}>{target.name}</Text>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field label={t('Home team')} value={home} onChangeText={setHome} testID="match-home" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label={t('Away team')} value={away} onChangeText={setAway} testID="match-away" />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <Field
            label={t('Round')}
            value={round}
            onChangeText={setRound}
            placeholder="MATCHDAY 2"
            testID="match-round"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label={t('Stadium / pitch')}
            value={venue}
            onChangeText={setVenue}
            testID="match-venue"
          />
        </View>
      </View>
      <Text style={kitStyles.muted}>{t('Kick-off (Vietnam time)')}</Text>
      <ScheduleFields value={startsAt} onChange={setStartsAt} error={timeError} always vietnam />
      <EventTextFields
        title={title}
        setTitle={setOwnTitle}
        description={description}
        setDescription={setDescription}
        maxTitle={254}
      />
      <SwitchGroup
        label={id ? t('New cover photo') : t('Event cover photo')}
        value={useCover}
        onChange={(on) => {
          setUseCover(on);
          if (on && !cover) pickCover();
        }}
        testID="event-cover"
      >
        <ThumbPicker uri={cover} onPress={pickCover} />
      </SwitchGroup>
      {error ? <ErrorNote text={error} testID="event-error" /> : null}
      {schedulingOff ? (
        <Button
          label={t('Open Live Producer')}
          onPress={() => void Linking.openURL('https://www.facebook.com/live/producer')}
          testID="open-live-producer"
        />
      ) : null}
    </Page>
  );
}
