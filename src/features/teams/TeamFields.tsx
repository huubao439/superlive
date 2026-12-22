import { StyleSheet, Text, View } from 'react-native';

import { ImageRow, safePickImage } from '../../components/ImageRow';
import { ColorPicker, Field } from '../../components/ui';
import type { Team } from '../../overlay/types';
import { useMatchStore, type Side } from '../../store/matchStore';
import { colors, spacing } from '../../theme';
import { useT } from '../../i18n';
import { TeamPicker } from './TeamPicker';

/**
 * One team's name, code, colour and logo; `wide` puts the colours in a second column. Edits go to
 * the Teams screen unless `onChange` takes them (a scoreboard's own copy).
 */
export function TeamFields({
  side,
  team,
  wide,
  hideTitle,
  onChange,
}: {
  side: Side;
  team: Team;
  wide?: boolean;
  /** The screen already says which team (a tab). */
  hideTitle?: boolean;
  /** Where edits go; default: the Teams screen (match setup). */
  onChange?: (patch: Partial<Team>) => void;
}) {
  const t = useT();
  const updateTeam = useMatchStore((s) => s.updateTeam);
  const set = (patch: Partial<Team>) => (onChange ? onChange(patch) : updateTeam(side, patch));
  const pickLogo = async () => {
    const img = await safePickImage({ maxSize: 512, format: 'png' });
    if (img) set({ logoUri: img.uri });
  };
  const colour = (
    <ColorPicker label={t('Colour')} value={team.color} onChange={(color) => set({ color })} />
  );
  const picker = <TeamPicker onPick={set} testID={`team-${side}-choose`} />;
  return (
    <View style={styles.team}>
      {hideTitle ? null : (
        <Text style={styles.teamTitle}>{side === 'home' ? t('Home team') : t('Away team')}</Text>
      )}
      {wide ? null : picker}
      <View style={wide ? styles.columns : styles.team}>
        <View style={wide ? styles.column : styles.team}>
          <View style={styles.row}>
            <View style={{ flex: 3 }}>
              <Field
                label={t('Name')}
                value={team.name}
                onChangeText={(name) => set({ name })}
                testID={`team-${side}-name`}
              />
            </View>
            {/* Room for 5 letters (e.g. STB2) on any phone width. */}
            <View style={{ flex: 1, minWidth: 96 }}>
              <Field
                label={t('Code')}
                value={team.code}
                maxLength={5}
                autoCapitalize="characters"
                onChangeText={(code) => set({ code: code.toUpperCase() })}
                testID={`team-${side}-code`}
              />
            </View>
          </View>
          {wide ? null : colour}
          <ImageRow
            uri={team.logoUri}
            onPick={() => void pickLogo()}
            onClear={() => set({ logoUri: null })}
            label={t('Team logo')}
            testID={`team-${side}-logo`}
          />
        </View>
        {wide ? (
          <View style={styles.column}>
            {picker}
            {colour}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  team: { gap: spacing.sm },
  teamTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  columns: { flexDirection: 'row', gap: spacing.lg },
  column: { flex: 1, gap: spacing.sm },
});
