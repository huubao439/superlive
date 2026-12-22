import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Share, StyleSheet, Text, View } from 'react-native';

import { CopyButton } from '../../components/CopyButton';
import { ErrorNote, Page, RedButton, ScreenHeader, kitStyles } from '../../components/kit';
import { Button } from '../../components/ui';
import type { FacebookLiveVideo } from '../../facebook/api';
import { cancelFacebookMatch, getFacebookMatch } from '../../facebook/controller';
import { eventUrl, zaloMessage } from '../../facebook/match';
import { useT } from '../../i18n';
import { confirm } from '../../lib/confirm';
import { formatVn } from '../../lib/vnTime';
import { useFacebookStore } from '../../store/facebookStore';
import { useLiveTargetStore } from '../../store/liveTargetStore';
import { colors, radius, spacing } from '../../theme';

/** One scheduled match: its link and Zalo message to share, Go live, edit and cancel. */
export default function FacebookMatchScreen() {
  const t = useT();
  const { id = '', coverError } = useLocalSearchParams<{ id: string; coverError?: string }>();
  const target = useFacebookStore((s) => s.target);
  const info = useFacebookStore((s) => s.events[id]);
  const [video, setVideo] = useState<FacebookLiveVideo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!target || !id) return;
      let on = true;
      getFacebookMatch(target, id).then(
        (v) => on && setVideo(v),
        (e: unknown) => on && setError(e instanceof Error ? e.message : String(e)),
      );
      return () => {
        on = false;
      };
    }, [target, id]),
  );

  const header = <ScreenHeader title={t('Match')} centered />;
  if (!target || !video) {
    return (
      <Page header={header}>
        {error ? <ErrorNote text={error} /> : <ActivityIndicator color={colors.text} />}
      </Page>
    );
  }

  const link = video.eventId ? eventUrl(video.eventId) : video.permalinkUrl;
  const message = zaloMessage({
    title: video.title,
    match: info?.match,
    startsAt: video.plannedStartTime,
    link,
  });

  const goLive = () => {
    useLiveTargetStore.getState().setTarget({
      kind: 'facebook',
      liveVideoId: video.id,
      title: video.title,
      target,
      plannedStartTime: video.plannedStartTime,
      scheduled: true,
    });
    router.push('/setup');
  };

  const onCancel = async () => {
    if (
      !(await confirm(
        t('Cancel this match?'),
        t('"{title}" is cancelled on Facebook. This can’t be undone.', { title: video.title }),
        t('Cancel match'),
      ))
    )
      return;
    setBusy(true);
    setError(null);
    try {
      await cancelFacebookMatch(target, video.id);
      router.dismissTo('/facebook');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page
      header={header}
      footer={<RedButton label={t('Go live')} onPress={goLive} testID="match-go" />}
    >
      {video.coverUrl ? (
        <Image source={{ uri: video.coverUrl }} style={styles.cover} resizeMode="cover" />
      ) : null}
      <Text style={styles.title}>{video.title || t('(untitled)')}</Text>
      <Text style={kitStyles.muted} testID="match-when">
        {video.plannedStartTime
          ? formatVn(video.plannedStartTime)
          : t('Kick-off time: see Facebook (it doesn’t tell the app)')}
        {info?.match?.venue ? ` · ${info.match.venue}` : ''}
      </Text>
      {coverError ? (
        <ErrorNote
          text={t('Saved, but without the cover photo: {reason}', { reason: coverError })}
          testID="match-cover-error"
        />
      ) : null}
      {link ? (
        <View style={styles.box}>
          <Text style={kitStyles.sectionLabel}>
            {video.eventId ? t('Event link') : t('Live video link')}
          </Text>
          <Text style={styles.link} selectable testID="match-link">
            {link}
          </Text>
          {video.eventId ? null : (
            <Text style={kitStyles.muted}>
              {t(
                'Facebook gave no event link. Open this one from another account first: it may only work once the match is live.',
              )}
            </Text>
          )}
          <View style={styles.row}>
            <CopyButton text={link} testID="match-copy-link" />
            <Button
              label={t('Share')}
              size="sm"
              onPress={() => void Share.share({ message: link, url: link }).catch(() => undefined)}
              testID="match-share-link"
            />
          </View>
        </View>
      ) : null}
      <View style={styles.box}>
        <Text style={kitStyles.sectionLabel}>{t('Message for Zalo')}</Text>
        <Text style={styles.message} selectable testID="match-zalo">
          {message}
        </Text>
        <View style={styles.row}>
          <CopyButton text={message} testID="match-copy-zalo" />
          <Button
            label={t('Share')}
            size="sm"
            onPress={() => void Share.share({ message }).catch(() => undefined)}
            testID="match-share-zalo"
          />
        </View>
      </View>
      <View style={styles.row}>
        <Button
          label={t('Edit match')}
          onPress={() => router.push({ pathname: '/facebook/schedule', params: { id: video.id } })}
          testID="match-edit"
        />
        <Button
          label={t('Cancel match')}
          disabled={busy}
          onPress={() => void onCancel()}
          testID="match-cancel"
        />
      </View>
      {error ? <ErrorNote text={error} testID="match-error" /> : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  cover: {
    width: '100%',
    aspectRatio: 16 / 9,
    maxHeight: 200,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '800' },
  box: {
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  link: { color: colors.link, fontSize: 15 },
  message: { color: colors.text, fontSize: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
