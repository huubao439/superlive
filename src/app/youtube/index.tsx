import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Text } from 'react-native';

import { ErrorNote, kitStyles } from '../../components/kit';
import {
  EventRow,
  EventsPage,
  formatWhen,
  SignInChoices,
} from '../../features/platforms/components';
import { confirm } from '../../lib/confirm';
import { useLiveTargetStore } from '../../store/liveTargetStore';
import { useYouTubeStore } from '../../store/youtubeStore';
import { eventTime, type YouTubeEvent } from '../../youtube/api';
import { signOutYouTube, youtubeApi } from '../../youtube/controller';
import { createYouTubeEvent } from '../../youtube/session';
import { SignInRequiredError } from '../../youtube/tokens';
import { useYouTubeSignIn } from '../../youtube/useYouTubeSignIn';
import { mark, useT } from '../../i18n';

const PRIVACY_LABEL: Record<string, string> = {
  public: mark('Public'),
  unlisted: mark('Unlisted'),
  private: mark('Private'),
};

/** YouTube: "Login to YouTube" or a stream key; once signed in, your events and "+ Create Event". */
export default function YouTubeScreen() {
  const t = useT();
  const account = useYouTubeStore((s) => s.account);
  const { configured, ready, busy, error: signInError, signIn, redirectUri } = useYouTubeSignIn();
  const [events, setEvents] = useState<YouTubeEvent[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!useYouTubeStore.getState().account) return;
    setLoading(true);
    setError(null);
    try {
      setEvents(await youtubeApi.listEvents());
    } catch (e) {
      if (e instanceof SignInRequiredError) useYouTubeStore.getState().setAccount(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  // Load when the screen is focused and again right after signing in.
  const accountId = account?.id;
  useFocusEffect(
    useCallback(() => {
      if (accountId) void load();
    }, [load, accountId]),
  );

  const streamKey = () =>
    router.push({ pathname: '/destinations', params: { platform: 'youtube' } });

  if (!account) {
    return (
      <SignInChoices
        platform="youtube"
        title={t('YouTube')}
        configured={configured}
        ready={ready}
        busy={busy}
        onSignIn={() => void signIn()}
        onStreamKey={streamKey}
        notConfiguredText={t(
          "YouTube sign-in isn't set up in this build (README §9). Redirect URI: {redirectUri}",
          { redirectUri },
        )}
        note={t('To start live stream on YouTube, you must verify your account.')}
        linkLabel={t('Verify YouTube account now')}
        onLink={() => void Linking.openURL('https://www.youtube.com/verify')}
        error={signInError ?? error}
        testIDPrefix="yt"
      />
    );
  }

  const choose = (e: YouTubeEvent) => {
    useLiveTargetStore.getState().setTarget({
      kind: 'youtube',
      broadcastId: e.id,
      title: e.title,
      boundStreamId: e.boundStreamId,
      privacy: e.privacy,
      scheduledStartTime: e.scheduledStartTime,
    });
    router.push('/setup');
  };

  // YouTube can't go live again on an ended event: offer a new one with the same details.
  const reuse = async (e: YouTubeEvent) => {
    if (
      !(await confirm(
        t('This event has ended'),
        t(
          'YouTube can’t restart an event that has ended. Create a new event called “{title}” with the same settings?',
          { title: e.title },
        ),
        t('New event'),
      ))
    )
      return;
    setError(null);
    try {
      const next = await createYouTubeEvent(youtubeApi, {
        title: e.title,
        description: e.description,
        privacy: e.privacy,
      });
      choose(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const onDelete = async (e: YouTubeEvent) => {
    if (
      !(await confirm(
        t('Delete event?'),
        t('"{title}" is removed from your channel.', { title: e.title }),
        t('Delete'),
      ))
    )
      return;
    try {
      await youtubeApi.deleteBroadcast(e.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const onAccount = async () => {
    if (
      await confirm(
        account.title,
        t('Sign out of this YouTube channel? You can sign in again any time.'),
        t('Sign out'),
      )
    ) {
      await signOutYouTube();
      setEvents(null);
    }
  };

  return (
    <EventsPage
      avatarUrl={account.thumbnailUrl}
      accountName={account.title}
      onAccount={() => void onAccount()}
      onRefresh={() => void load()}
      loading={loading}
      createLabel={t('Create Event')}
      onCreate={() => router.push('/youtube/create')}
      testIDPrefix="yt"
    >
      {error ? <ErrorNote text={error} testID="yt-error" /> : null}
      {events && events.length === 0 ? (
        <Text style={kitStyles.muted} testID="yt-no-events">
          {t('No upcoming events. Tap “Create Event” to make one, or')}{' '}
          <Text style={{ textDecorationLine: 'underline' }} onPress={streamKey}>
            {t('stream with a stream key')}
          </Text>
          .
        </Text>
      ) : null}
      {events?.map((e) => {
        const ended = e.lifeCycleStatus === 'complete' || e.lifeCycleStatus === 'revoked';
        const live = e.lifeCycleStatus === 'live';
        return (
          <EventRow
            key={e.id}
            title={e.title}
            when={formatWhen(
              ended || live
                ? eventTime(e)
                : e.scheduledStartTime
                  ? Date.parse(e.scheduledStartTime)
                  : undefined,
              t('Now'),
            )}
            badge={live ? t('Live') : ended ? t('Ended') : t(PRIVACY_LABEL[e.privacy] ?? e.privacy)}
            live={live}
            ended={ended}
            thumbnailUrl={e.thumbnailUrl}
            onPress={() => (ended ? void reuse(e) : choose(e))}
            // Deleting an ended event would delete its recording too: not offered here.
            onDelete={live || ended ? undefined : () => void onDelete(e)}
            testID={`yt-event-${e.title}`}
          />
        );
      })}
    </EventsPage>
  );
}
