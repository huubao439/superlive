import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Text } from 'react-native';

import { Group, Page, Row, ScreenHeader, kitStyles } from '../components/kit';
import { signOutFacebook } from '../facebook/controller';
import { confirm } from '../lib/confirm';
import { useDestinationStore } from '../store/destinationStore';
import { useFacebookStore } from '../store/facebookStore';
import { useMatchStore } from '../store/matchStore';
import { useOverlayStore } from '../store/overlayStore';
import { useYouTubeStore } from '../store/youtubeStore';
import { colors } from '../theme';
import { signOutYouTube } from '../youtube/controller';

const chevron = <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />;

/** Settings: overlays, teams, saved stream keys and signed-in accounts. */
export default function SettingsScreen() {
  const overlays = useOverlayStore((s) => s.overlays);
  const setup = useMatchStore((s) => s.setup);
  const keys = useDestinationStore((s) => s.destinations.length);
  const yt = useYouTubeStore((s) => s.account);
  const fb = useFacebookStore((s) => s.account);

  return (
    <Page header={<ScreenHeader title="Settings" />}>
      <Group>
        <Row
          icon="layers-outline"
          label="Overlays"
          sub={`${overlays.length} in the library`}
          right={chevron}
          onPress={() => router.push('/overlays')}
          testID="settings-overlays"
        />
        <Row
          icon="people-outline"
          label="Teams & match"
          sub={`${setup.home.name} vs ${setup.away.name}`}
          right={chevron}
          divider
          onPress={() => router.push('/teams')}
          testID="settings-teams"
        />
        <Row
          icon="key-outline"
          label="Stream keys"
          sub={`${keys} saved`}
          right={chevron}
          divider
          onPress={() => router.push('/destinations')}
          testID="home-keys"
        />
      </Group>
      <Text style={kitStyles.sectionLabel}>Accounts</Text>
      <Group>
        <Row
          icon="logo-youtube"
          label="YouTube"
          sub={yt ? yt.title : 'Not signed in'}
          divider={false}
          right={yt ? <Text style={{ color: colors.link }}>Sign out</Text> : chevron}
          onPress={() =>
            yt
              ? void confirm('Sign out of YouTube?', '', 'Sign out').then(
                  (ok) => ok && void signOutYouTube(),
                )
              : router.push('/youtube')
          }
        />
        <Row
          icon="logo-facebook"
          label="Facebook"
          sub={fb ? fb.name : 'Not signed in'}
          divider
          right={fb ? <Text style={{ color: colors.link }}>Sign out</Text> : chevron}
          onPress={() =>
            fb
              ? void confirm('Sign out of Facebook?', '', 'Sign out').then(
                  (ok) => ok && void signOutFacebook(),
                )
              : router.push('/facebook')
          }
        />
      </Group>
    </Page>
  );
}
