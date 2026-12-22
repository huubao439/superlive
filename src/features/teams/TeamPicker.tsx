import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { kitStyles } from '../../components/kit';
import { Button } from '../../components/ui';
import type { Team } from '../../overlay/types';
import { useTeamStore } from '../../store/teamStore';
import { teamDetails } from '../../teams/savedTeams';
import { colors, radius, spacing } from '../../theme';
import { useT } from '../../i18n';
import { GlassSheet } from '../platforms/components';
import { TeamForm, TeamList } from './TeamList';

/**
 * "Choose from my teams": opens the saved teams and hands over a copy of the one tapped. A team
 * that is not there yet can be added on the spot. A Modal, as it also opens from inside sheets.
 */
export function TeamPicker({
  onPick,
  logoUri,
  onClearLogo,
  testID,
}: {
  onPick: (team: Team) => void;
  /** Logo in use now, shown in the button with a bin to take it off. */
  logoUri?: string | null;
  onClearLogo?: () => void;
  testID?: string;
}) {
  const t = useT();
  const empty = useTeamStore((s) => s.teams.length === 0);
  const short = useWindowDimensions().height < 500;
  const [open, setOpen] = useState<'list' | 'add' | null>(null);
  const close = () => setOpen(null);
  const pick = (team: Team) => {
    onPick(teamDetails(team));
    close();
  };
  return (
    <>
      <View style={styles.line}>
        <Pressable
          onPress={() => setOpen('list')}
          accessibilityRole="button"
          testID={testID}
          style={({ pressed }) => [
            styles.button,
            short && { minHeight: 32 },
            pressed && { opacity: 0.75 },
          ]}
        >
          {logoUri ? (
            <Image source={{ uri: logoUri }} style={styles.logo} resizeMode="contain" />
          ) : (
            <Ionicons name="people" size={18} color={colors.teal} />
          )}
          <Text style={styles.label}>{t('Choose from my teams')}</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </Pressable>
        {logoUri && onClearLogo ? (
          <Pressable
            onPress={onClearLogo}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('Remove team logo')}
            testID={testID ? `${testID}-clear` : undefined}
          >
            <Ionicons name="trash-outline" size={22} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
      <Modal
        visible={open !== null}
        transparent
        animationType="fade"
        supportedOrientations={['portrait', 'landscape']}
        onRequestClose={close}
      >
        {open ? (
          <GlassSheet
            title={open === 'add' ? t('New team') : t('My Teams')}
            onClose={close}
            testID="sheet-teams"
          >
            {open === 'add' ? (
              <TeamForm onSaved={pick} />
            ) : (
              <>
                {empty ? (
                  <Text style={kitStyles.muted}>
                    {t('No teams yet. Add one here, or close this and type the name yourself.')}
                  </Text>
                ) : null}
                <TeamList onPress={pick} icon="chevron-forward" />
                <Button
                  label={t('Add a new team')}
                  onPress={() => setOpen('add')}
                  testID="team-picker-add"
                />
              </>
            )}
          </GlassSheet>
        ) : null}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: { width: 28, height: 28 },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  label: { flex: 1, color: colors.text, fontSize: 15, fontWeight: '700' },
});
