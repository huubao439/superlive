import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorNote, kitStyles } from '../../components/kit';
import type { FacebookLiveVideo, FacebookPage, FacebookTarget } from '../../facebook/api';
import {
  deleteFacebookEvent,
  facebookPages,
  listFacebookEvents,
  loadFacebookAccount,
  signOutFacebook,
} from '../../facebook/controller';
import { FacebookSignInRequiredError } from '../../facebook/tokens';
import { useFacebookSignIn } from '../../facebook/useFacebookSignIn';
import {
  Avatar,
  EventRow,
  EventsPage,
  formatWhen,
  SignInChoices,
} from '../../features/platforms/components';
import { confirm } from '../../lib/confirm';
import { useFacebookStore } from '../../store/facebookStore';
import { useLiveTargetStore } from '../../store/liveTargetStore';
import { colors, radius, spacing } from '../../theme';

const STATUS_LABEL: Record<string, string> = {
  UNPUBLISHED: 'Ready',
  SCHEDULED_UNPUBLISHED: 'Scheduled',
  LIVE: 'Live now',
};

/** Facebook: "Login to Facebook" or a stream key; then profile/Page, your live videos and "+ Create". */
export default function FacebookScreen() {
  const account = useFacebookStore((s) => s.account);
  const target = useFacebookStore((s) => s.target);
  const { configured, ready, busy, error: signInError, signIn, redirectUri } = useFacebookSignIn();
  const [pages, setPages] = useState<FacebookPage[]>(facebookPages());
  const [videos, setVideos] = useState<FacebookLiveVideo[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!useFacebookStore.getState().account) return;
    setLoading(true);
    setError(null);
    try {
      const { pages: list } = await loadFacebookAccount();
      setPages(list);
      const t = useFacebookStore.getState().target;
      setVideos(t ? await listFacebookEvents(t) : []);
    } catch (e) {
      if (e instanceof FacebookSignInRequiredError) useFacebookStore.getState().setAccount(null);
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
    router.push({ pathname: '/destinations', params: { platform: 'facebook' } });

  if (!account) {
    return (
      <SignInChoices
        platform="facebook"
        title="Facebook"
        configured={configured}
        ready={ready}
        busy={busy}
        onSignIn={() => void signIn()}
        onStreamKey={streamKey}
        notConfiguredText={`Facebook sign-in isn't set up in this build (README §10). You can still stream with a key from Live Producer. Redirect URI: ${redirectUri}`}
        note="Going live on a profile needs an account at least 60 days old with 100 followers. Pages have no limit."
        error={signInError ?? error}
        testIDPrefix="fb"
      />
    );
  }

  const pickTarget = async (t: FacebookTarget) => {
    useFacebookStore.getState().setTarget(t);
    setVideos(null);
    setError(null);
    try {
      setVideos(await listFacebookEvents(t));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const choose = (v: FacebookLiveVideo) => {
    if (!target) return;
    useLiveTargetStore.getState().setTarget({
      kind: 'facebook',
      liveVideoId: v.id,
      title: v.title,
      target,
      plannedStartTime: v.plannedStartTime,
    });
    router.push('/setup');
  };

  const onDelete = async (v: FacebookLiveVideo) => {
    if (!target) return;
    if (
      !(await confirm(
        'Delete live video?',
        `"${v.title || 'Untitled'}" is removed from Facebook.`,
        'Delete',
      ))
    )
      return;
    try {
      await deleteFacebookEvent(target, v.id);
      setVideos(await listFacebookEvents(target));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onAccount = async () => {
    if (
      await confirm(
        account.name,
        'Sign out of Facebook? You can sign in again any time.',
        'Sign out',
      )
    ) {
      await signOutFacebook();
      setVideos(null);
      setPages([]);
    }
  };

  const targets: FacebookTarget[] = [
    { kind: 'profile', id: account.id, name: account.name, pictureUrl: account.pictureUrl },
    ...pages.map((p) => ({
      kind: 'page' as const,
      id: p.id,
      name: p.name,
      pictureUrl: p.pictureUrl,
    })),
  ];

  return (
    <EventsPage
      avatarUrl={account.pictureUrl}
      accountName={account.name}
      onAccount={() => void onAccount()}
      onRefresh={() => void load()}
      loading={loading}
      createLabel="Create Live"
      onCreate={() => router.push('/facebook/create')}
      createDisabled={!target}
      testIDPrefix="fb"
      above={
        <View style={{ gap: spacing.sm }}>
          <Text style={kitStyles.sectionLabel}>Post to</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.targets}>
              {targets.map((t) => {
                const on = target?.id === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => void pickTarget(t)}
                    style={[styles.target, on && styles.targetOn]}
                    accessibilityState={{ selected: on }}
                    testID={`fb-target-${t.name}`}
                  >
                    <Avatar uri={t.pictureUrl} name={t.name} size={32} />
                    <View>
                      <Text style={styles.targetName} numberOfLines={1}>
                        {t.name}
                      </Text>
                      <Text style={kitStyles.muted}>
                        {t.kind === 'page' ? 'Page' : 'Your profile'}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      }
    >
      {error ? <ErrorNote text={error} testID="fb-error" /> : null}
      {!target ? <Text style={kitStyles.muted}>Choose your profile or a Page above.</Text> : null}
      {videos && videos.length === 0 ? (
        <Text style={kitStyles.muted} testID="fb-no-events">
          No upcoming live videos on {target?.name}. Tap “Create Live” to make one, or{' '}
          <Text style={{ textDecorationLine: 'underline' }} onPress={streamKey}>
            stream with a stream key
          </Text>
          .
        </Text>
      ) : null}
      {videos?.map((v) => (
        <EventRow
          key={v.id}
          title={v.title}
          when={formatWhen(v.plannedStartTime ?? v.creationTime, 'Now')}
          badge={STATUS_LABEL[v.status] ?? v.status}
          live={v.status === 'LIVE'}
          onPress={() => choose(v)}
          onDelete={v.status === 'LIVE' ? undefined : () => void onDelete(v)}
          testID={`fb-event-${v.title}`}
        />
      ))}
    </EventsPage>
  );
}

const styles = StyleSheet.create({
  targets: { flexDirection: 'row', gap: spacing.sm },
  target: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  targetOn: { borderColor: colors.facebook, backgroundColor: 'rgba(24,119,242,0.15)' },
  targetName: { color: colors.text, fontSize: 15, fontWeight: '700', maxWidth: 180 },
});
