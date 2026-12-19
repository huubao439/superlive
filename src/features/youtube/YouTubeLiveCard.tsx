import { useState } from 'react';
import { Linking, Share, StyleSheet, Text, View } from 'react-native';

import { Button, Card } from '../../components/ui';
import { confirm } from '../../lib/confirm';
import { useYouTubeStore } from '../../store/youtubeStore';
import { colors, spacing } from '../../theme';
import {
  canRetryYouTubeStream,
  endYouTubeBroadcast,
  retryYouTubeStream,
} from '../../youtube/controller';

const PHASE_LABEL = {
  starting: 'Starting on YouTube…',
  live: '● Live on YouTube',
  waiting: 'Not live on YouTube yet',
  ending: 'Ending broadcast…',
} as const;

/**
 * Live Control panel for a broadcast created through the YouTube account: the watch link to share,
 * whether YouTube is live yet and, after a failed stream, retry on the same broadcast or end it.
 */
export function YouTubeLiveCard({ streamActive }: { streamActive: boolean }) {
  const current = useYouTubeStore((s) => s.current);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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
        'End the YouTube broadcast?',
        'Viewers see that the stream has ended. The recording stays on your channel.',
        'End broadcast',
      )
    )
      await run(endYouTubeBroadcast);
  };

  const share = () =>
    Share.share({ message: `${current.title}\n${current.watchUrl}`, url: current.watchUrl }).catch(
      () => undefined,
    );

  return (
    <Card style={current.phase === 'live' ? styles.liveCard : undefined}>
      <Text style={styles.phase} testID="yt-live-phase">
        {!streamActive && current.phase !== 'ending'
          ? 'YouTube broadcast still open · no video'
          : PHASE_LABEL[current.phase]}
      </Text>
      <Text style={styles.title} numberOfLines={2}>
        {current.title}
      </Text>
      <Text style={styles.url} selectable testID="yt-watch-url">
        {current.watchUrl}
      </Text>
      {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
      <View style={styles.row}>
        <Button
          label="Open"
          size="sm"
          onPress={() => void Linking.openURL(current.watchUrl)}
          style={{ flex: 1 }}
        />
        <Button label="Share link" size="sm" onPress={() => void share()} style={{ flex: 1 }} />
      </View>
      {!streamActive && current.phase !== 'ending' ? (
        <View style={styles.row}>
          {canRetryYouTubeStream() ? (
            <Button
              label={busy ? 'Connecting…' : 'Retry on this broadcast'}
              variant="ok"
              size="lg"
              disabled={busy}
              onPress={() => void run(retryYouTubeStream)}
              style={{ flex: 1 }}
              testID="yt-retry"
            />
          ) : null}
          <Button
            label="End broadcast"
            variant="danger"
            size="lg"
            disabled={busy}
            onPress={() => void onEnd()}
            style={{ flex: 1 }}
            testID="yt-end"
          />
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  liveCard: { borderColor: colors.accent },
  phase: { color: colors.text, fontSize: 16, fontWeight: '800' },
  title: { color: colors.text, fontSize: 15 },
  url: { color: colors.primary, fontSize: 15, fontWeight: '600' },
  message: { color: colors.warn, fontSize: 14 },
  row: { flexDirection: 'row', gap: spacing.sm },
  error: {
    color: '#fff',
    backgroundColor: colors.accent,
    padding: spacing.sm,
    borderRadius: 8,
    fontSize: 14,
  },
});
