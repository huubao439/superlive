import { Image, StyleSheet, Text, View } from 'react-native';

import { Button, Card, SectionTitle } from '../../components/ui';
import { confirm } from '../../lib/confirm';
import { useDestinationStore } from '../../store/destinationStore';
import { useYouTubeStore, YOUTUBE_ACCOUNT_DESTINATION } from '../../store/youtubeStore';
import { colors, spacing } from '../../theme';
import { signOutYouTube } from '../../youtube/controller';
import { useYouTubeSignIn } from '../../youtube/useYouTubeSignIn';

/**
 * "YouTube account" card on the Destinations screen. Signed in, Go Live can create a new
 * broadcast on the channel each time, with no stream key to copy.
 */
export function YouTubeAccountCard() {
  const account = useYouTubeStore((s) => s.account);
  const { configured, ready, busy, error, signIn, redirectUri } = useYouTubeSignIn();

  const onSignOut = async () => {
    if (
      !(await confirm(
        'Sign out of YouTube?',
        'Go Live will no longer create broadcasts on this channel.',
        'Sign out',
      ))
    )
      return;
    await signOutYouTube();
    const dest = useDestinationStore.getState();
    if (dest.selectedId === YOUTUBE_ACCOUNT_DESTINATION) {
      dest.select(dest.destinations[0]?.id ?? '');
    }
  };

  return (
    <Card>
      <SectionTitle>YouTube account</SectionTitle>
      {account ? (
        <>
          <View style={styles.row} testID="yt-account">
            {account.thumbnailUrl ? (
              <Image source={{ uri: account.thumbnailUrl }} style={styles.avatar} />
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{account.title}</Text>
              <Text style={styles.hint}>
                Go Live creates a new broadcast on this channel. No stream key needed.
              </Text>
            </View>
          </View>
          <Button
            label="Sign out"
            variant="ghost"
            size="sm"
            onPress={() => void onSignOut()}
            testID="yt-signout"
          />
        </>
      ) : configured ? (
        <>
          <Text style={styles.hint}>
            Sign in with Google to stream to your channel without copying stream keys. SuperLive
            creates the broadcast, starts it and ends it for you.
          </Text>
          <Button
            label={busy ? 'Signing in…' : 'Sign in with Google'}
            variant="primary"
            size="lg"
            onPress={() => void signIn()}
            disabled={!ready || busy}
            testID="yt-signin"
          />
        </>
      ) : (
        <Text style={styles.hint} testID="yt-not-configured">
          YouTube sign-in isn&apos;t set up in this build. Add your Google OAuth client IDs to
          app.json (README §9). Until then, add YouTube as a destination with a stream key below.
          {'\n'}Redirect URI for this platform: {redirectUri}
        </Text>
      )}
      {error ? (
        <Text style={styles.error} testID="yt-error">
          {error}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' },
  hint: { color: colors.textMuted, fontSize: 14 },
  error: {
    color: '#fff',
    backgroundColor: colors.accent,
    padding: spacing.sm,
    borderRadius: 8,
    fontSize: 14,
  },
});
