import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getFacebookViewers } from '../../facebook/controller';
import { useT } from '../../i18n';
import { useFacebookStore } from '../../store/facebookStore';
import { useYouTubeStore } from '../../store/youtubeStore';
import { formatViewers } from './formatViewers';
import { youtubeApi } from '../../youtube/controller';

/** YouTube and Facebook update their own numbers only every so often; this keeps quota use low. */
const POLL_MS = 15_000;

/** People watching right now on the live event; null until known. Asks only while it is live. */
function useViewerCount(): { live: boolean; count: number | null } {
  const youtubeId = useYouTubeStore((s) =>
    s.current?.phase === 'live' ? s.current.broadcastId : null,
  );
  const facebookId = useFacebookStore((s) =>
    s.current?.phase === 'live' ? s.current.liveVideoId : null,
  );
  const id = youtubeId ?? facebookId;
  const [seen, setSeen] = useState<{ id: string; count: number } | null>(null);

  useEffect(() => {
    if (!id) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const count = youtubeId ? await youtubeApi.getViewers(id) : await getFacebookViewers();
        if (!stopped && count !== null) setSeen({ id, count });
      } catch {
        // Only a number on screen: keep the last one and try again next time.
      }
      if (!stopped) timer = setTimeout(() => void poll(), POLL_MS);
    };
    void poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [id, youtubeId]);

  return { live: id !== null, count: seen && seen.id === id ? seen.count : null };
}

/** Eye icon with the number of people watching (YouTube / Facebook events only). */
export function ViewerCount() {
  const t = useT();
  const { live, count } = useViewerCount();
  if (!live) return null;
  const text = count === null ? '–' : formatViewers(count);
  return (
    <View
      style={styles.box}
      accessible
      accessibilityLabel={t('{n} watching', { n: text })}
      testID="live-viewers"
    >
      <Ionicons name="eye" size={14} color="#fff" />
      <Text style={styles.text} numberOfLines={1}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  text: { color: '#fff', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
