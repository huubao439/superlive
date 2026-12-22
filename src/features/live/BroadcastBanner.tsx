import { useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '../../components/ui';
import {
  canRetryFacebookLive,
  endFacebookBroadcast,
  retryFacebookLive,
} from '../../facebook/controller';
import { confirm } from '../../lib/confirm';
import { useFacebookStore } from '../../store/facebookStore';
import { useYouTubeStore } from '../../store/youtubeStore';
import { spacing } from '../../theme';
import {
  canRetryYouTubeStream,
  endYouTubeBroadcast,
  retryYouTubeStream,
} from '../../youtube/controller';
import { mark, useT } from '../../i18n';

const PHASE = {
  starting: mark('Starting…'),
  preview: mark('Private preview'),
  live: mark('● Live'),
  waiting: mark('Not live yet'),
  ending: mark('Ending…'),
};

/**
 * The platform side of the stream (YouTube event / Facebook live video): whether it is live yet,
 * the link to share and, after a failed stream, Retry on the same event or End it.
 */
export function BroadcastBanner({
  streamActive,
  compact,
  pill,
  onPress,
}: {
  /** Pill only: opens the details (Facebook). */
  onPress?: () => void;
  streamActive: boolean;
  compact?: boolean;
  /** Just a small status label (platform logo + phase), for the live screen's top row. */
  pill?: boolean;
}) {
  const t = useT();
  const yt = useYouTubeStore((s) => s.current);
  const fb = useFacebookStore((s) => s.current);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = yt
    ? {
        platform: 'YouTube',
        title: yt.title,
        url: yt.watchUrl,
        phase: yt.phase,
        message: yt.message,
        retry: retryYouTubeStream,
        canRetry: canRetryYouTubeStream(),
        end: endYouTubeBroadcast,
      }
    : fb
      ? {
          platform: 'Facebook',
          title: fb.title,
          url: fb.permalinkUrl,
          phase: fb.phase,
          message: fb.message,
          retry: retryFacebookLive,
          canRetry: canRetryFacebookLive(),
          end: endFacebookBroadcast,
        }
      : null;
  if (!current) return null;

  const run = async (fn: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const onEnd = async () => {
    if (
      await confirm(
        t('End the {platform} broadcast?', { platform: current.platform }),
        t('Viewers see that the stream has ended.'),
        t('End broadcast'),
      )
    ) {
      await run(current.end);
    }
  };

  const failed = !streamActive && current.phase !== 'ending';
  if (pill) {
    if (failed) return null;
    return (
      <Pressable
        onPress={current.platform === 'Facebook' ? onPress : undefined}
        disabled={!onPress || current.platform !== 'Facebook'}
        hitSlop={8}
        accessibilityRole="button"
        style={[styles.pill, current.phase === 'live' && styles.pillLive]}
        testID="broadcast-banner"
      >
        <Ionicons
          name={current.platform === 'YouTube' ? 'logo-youtube' : 'logo-facebook'}
          size={13}
          color="#fff"
        />
        <Text style={styles.pillText} numberOfLines={1} testID="broadcast-phase">
          {t(PHASE[current.phase])}
        </Text>
      </Pressable>
    );
  }
  const label = failed
    ? t('{platform}: stream stopped, broadcast still open', { platform: current.platform })
    : `${current.platform}: ${t(PHASE[current.phase])}`;

  return (
    <View
      style={[
        styles.box,
        current.phase === 'live' && !failed && styles.live,
        failed && styles.failed,
      ]}
      testID="broadcast-banner"
    >
      <Text style={styles.label} testID="broadcast-phase">
        {label}
      </Text>
      {!compact || failed ? (
        <>
          {current.url ? (
            <Text
              style={styles.url}
              numberOfLines={1}
              onPress={() => void Linking.openURL(current.url!)}
            >
              {current.url}
            </Text>
          ) : null}
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          {error ? <Text style={styles.message}>{error}</Text> : null}
          <View style={styles.row}>
            {current.url ? (
              <Button
                label={t('Share link')}
                size="sm"
                onPress={() =>
                  void Share.share({
                    message: `${current.title}\n${current.url}`,
                    url: current.url,
                  }).catch(() => undefined)
                }
              />
            ) : null}
            {failed && current.canRetry ? (
              <Button
                label={t('Retry stream')}
                size="sm"
                variant="ok"
                disabled={busy}
                onPress={() => void run(current.retry)}
                testID="broadcast-retry"
              />
            ) : null}
            {failed ? (
              <Button
                label={t('End broadcast')}
                size="sm"
                variant="danger"
                disabled={busy}
                onPress={() => void onEnd()}
                testID="broadcast-end"
              />
            ) : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: 'rgba(22,33,58,0.92)',
    borderRadius: 10,
    padding: spacing.sm,
    gap: 4,
    maxWidth: 460,
  },
  live: { backgroundColor: 'rgba(47,191,113,0.9)' },
  failed: { backgroundColor: 'rgba(139,30,43,0.95)' },
  label: { color: '#fff', fontWeight: '800', fontSize: 14 },
  url: { color: '#fff', textDecorationLine: 'underline', fontSize: 13 },
  message: { color: '#fff', fontSize: 13 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.45)',
    maxWidth: 140,
  },
  pillLive: { backgroundColor: 'rgba(47,191,113,0.6)' },
  pillText: { color: '#fff', fontSize: 12, fontWeight: '800' },
});
