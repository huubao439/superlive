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
import type { YouTubeEvent } from '../../youtube/api';
import { signOutYouTube, youtubeApi } from '../../youtube/controller';
import { SignInRequiredError } from '../../youtube/tokens';
import { useYouTubeSignIn } from '../../youtube/useYouTubeSignIn';
import { useT } from '../../i18n';

const PRIVACY_LABEL: Record<string, string> = {
  public: 'Public',
  unlisted: 'Unlisted',
  private: 'Private',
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
      {events?.map((e) => (
        <EventRow
          key={e.id}
          title={e.title}
          when={formatWhen(
            e.scheduledStartTime ? Date.parse(e.scheduledStartTime) : undefined,
            'Now',
          )}
          badge={e.lifeCycleStatus === 'live' ? t('Live') : (PRIVACY_LABEL[e.privacy] ?? e.privacy)}
          live={e.lifeCycleStatus === 'live'}
          thumbnailUrl={e.thumbnailUrl}
          onPress={() => choose(e)}
          onDelete={e.lifeCycleStatus === 'live' ? undefined : () => void onDelete(e)}
          testID={`yt-event-${e.title}`}
        />
      ))}
    </EventsPage>
  );
}
