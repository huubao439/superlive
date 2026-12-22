import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ErrorNote, kitStyles } from '../../components/kit';
import type { FacebookLiveVideo, FacebookPage, FacebookTarget } from '../../facebook/api';
import {
  cancelFacebookMatch,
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
import { formatVn } from '../../lib/vnTime';
import { Button } from '../../components/ui';
import { useFacebookStore } from '../../store/facebookStore';
import { useLiveTargetStore } from '../../store/liveTargetStore';
import { colors, radius, spacing } from '../../theme';
import { mark, useT } from '../../i18n';

const STATUS_LABEL: Record<string, string> = {
  UNPUBLISHED: mark('Ready'),
  SCHEDULED_UNPUBLISHED: mark('Scheduled'),
  SCHEDULED_LIVE: mark('Scheduled'),
  LIVE: mark('Live now'),
};

/** Facebook: "Login to Facebook" or a stream key; then profile/Page, your live videos and "+ Create". */
export default function FacebookScreen() {
  const t = useT();
  const account = useFacebookStore((s) => s.account);
  const target = useFacebookStore((s) => s.target);
  const declined = useFacebookStore((s) => s.declined);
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
      const chosen = useFacebookStore.getState().target;
      setVideos(chosen ? await listFacebookEvents(chosen) : []);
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
        title={t('Facebook')}
        configured={configured}
        ready={ready}
        busy={busy}
        onSignIn={() => void signIn()}
        onStreamKey={streamKey}
        notConfiguredText={t(
          "Facebook sign-in isn't set up in this build (README §10). You can still stream with a key from Live Producer. Redirect URI: {redirectUri}",
          { redirectUri },
        )}
        note={t(
          'Facebook only allows live video from accounts at least 60 days old, on a profile or Page with at least 100 followers.',
        )}
        error={signInError ?? error}
        testIDPrefix="fb"
      />
    );
  }

  const pickTarget = async (picked: FacebookTarget) => {
    useFacebookStore.getState().setTarget(picked);
    setVideos(null);
    setError(null);
    try {
      setVideos(await listFacebookEvents(picked));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const choose = (v: FacebookLiveVideo) => {
    if (!target) return;
    if (v.status.startsWith('SCHEDULED')) {
      router.push({ pathname: '/facebook/match', params: { id: v.id } });
      return;
    }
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
    const scheduled = v.status.startsWith('SCHEDULED');
    const title = v.title || t('Untitled');
    if (
      !(await confirm(
        scheduled ? t('Cancel this match?') : t('Delete live video?'),
        scheduled
          ? t('"{title}" is cancelled on Facebook. This can’t be undone.', { title })
          : t('"{title}" is removed from Facebook.', { title }),
        scheduled ? t('Cancel match') : t('Delete'),
      ))
    )
      return;
    try {
      await (scheduled ? cancelFacebookMatch : deleteFacebookEvent)(target, v.id);
      setVideos(await listFacebookEvents(target));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const onAccount = async () => {
    if (
      await confirm(
        account.name,
        t('Sign out of Facebook? You can sign in again any time.'),
        t('Sign out'),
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
      createLabel={t('Create Live')}
      onCreate={() => router.push('/facebook/create')}
      createDisabled={!target}
      testIDPrefix="fb"
      above={
        <View style={{ gap: spacing.sm }}>
          <Text style={kitStyles.sectionLabel}>{t('Post to')}</Text>
          <View style={styles.targets}>
            {targets.map((tg) => {
              const on = target?.id === tg.id;
              return (
                <Pressable
                  key={tg.id}
                  onPress={() => void pickTarget(tg)}
                  style={[styles.target, on && styles.targetOn]}
                  accessibilityState={{ selected: on }}
                  testID={`fb-target-${tg.name}`}
                >
                  <Avatar uri={tg.pictureUrl} name={tg.name} size={32} />
                  <View>
                    <Text style={styles.targetName} numberOfLines={1}>
                      {tg.name}
                    </Text>
                    <Text style={kitStyles.muted}>
                      {tg.kind === 'page' ? t('Page') : t('Your profile')}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          {target?.kind === 'page' ? (
            <Button
              label={t('Schedule match')}
              onPress={() => router.push('/facebook/schedule')}
              testID="fb-schedule"
            />
          ) : null}
        </View>
      }
    >
      {error ? <ErrorNote text={error} testID="fb-error" /> : null}
      {declined.length ? (
        <ErrorNote
          text={t(
            'You did not allow everything SuperLive needs ({permissions}). Sign out, sign in again and allow it.',
            { permissions: declined.join(', ') },
          )}
          testID="fb-declined"
        />
      ) : null}
      {!target ? (
        <Text style={kitStyles.muted}>{t('Choose your profile or a Page above.')}</Text>
      ) : null}
      {videos && videos.length === 0 ? (
        <Text style={kitStyles.muted} testID="fb-no-events">
          {t('No upcoming live videos on {name}. Tap “Create Live” to make one, or', {
            name: target?.name ?? '',
          })}{' '}
          <Text style={{ textDecorationLine: 'underline' }} onPress={streamKey}>
            {t('stream with a stream key')}
          </Text>
          .
        </Text>
      ) : null}
      {videos?.map((v) => (
        <EventRow
          key={v.id}
          title={v.title}
          when={
            v.plannedStartTime
              ? formatVn(v.plannedStartTime)
              : v.status.startsWith('SCHEDULED')
                ? t('Time on Facebook')
                : formatWhen(v.creationTime, t('Now'))
          }
          thumbnailUrl={v.coverUrl}
          badge={t(STATUS_LABEL[v.status] ?? v.status)}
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
  targets: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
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
