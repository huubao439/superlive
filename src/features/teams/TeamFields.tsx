import { StyleSheet, Text, View } from 'react-native';

import { ImageRow, safePickImage } from '../../components/ImageRow';
import { ColorPicker, Field } from '../../components/ui';
import type { Team } from '../../overlay/types';
import { useMatchStore, type Side } from '../../store/matchStore';
import { colors, spacing } from '../../theme';

export function TeamFields({ side, team }: { side: Side; team: Team }) {
  const updateTeam = useMatchStore((s) => s.updateTeam);
  const set = (patch: Partial<Team>) => updateTeam(side, patch);
  const pickLogo = async () => {
    const img = await safePickImage({ maxSize: 512, format: 'png' });
    if (img) set({ logoUri: img.uri });
  };
  return (
    <View style={styles.team}>
      <Text style={styles.teamTitle}>{side === 'home' ? 'Home team' : 'Away team'}</Text>
      <View style={styles.row}>
        <View style={{ flex: 3 }}>
          <Field
            label="Name"
            value={team.name}
            onChangeText={(name) => set({ name })}
            testID={`team-${side}-name`}
          />
        </View>
        {/* Room for 5 letters (e.g. STB2) on any phone width. */}
        <View style={{ flex: 1, minWidth: 96 }}>
          <Field
            label="Code"
            value={team.code}
            maxLength={5}
            autoCapitalize="characters"
            onChangeText={(code) => set({ code: code.toUpperCase() })}
            testID={`team-${side}-code`}
          />
        </View>
      </View>
      <ColorPicker label="Colour" value={team.color} onChange={(color) => set({ color })} />
      <ImageRow
        uri={team.logoUri}
        onPick={() => void pickLogo()}
        onClear={() => set({ logoUri: null })}
        label="Team logo"
        testID={`team-${side}-logo`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  team: { gap: spacing.sm },
  teamTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
});
