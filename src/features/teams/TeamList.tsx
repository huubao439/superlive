import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { ImageRow, safePickImage } from '../../components/ImageRow';
import { kitStyles, RedButton } from '../../components/kit';
import { Button, ColorPicker, Field } from '../../components/ui';
import { confirm } from '../../lib/confirm';
import type { Team } from '../../overlay/types';
import { useTeamStore } from '../../store/teamStore';
import {
  CODE_MAX,
  findTeams,
  readableOn,
  suggestCode,
  type SavedTeam,
} from '../../teams/savedTeams';
import { colors, radius, spacing, SWATCHES } from '../../theme';
import { useT } from '../../i18n';

/** A team's logo, or its short name on its colour. */
export function TeamBadge({ team, size = 44 }: { team: Team; size?: number }) {
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size },
        team.logoUri ? null : { backgroundColor: team.color },
      ]}
    >
      {team.logoUri ? (
        <Image
          source={{ uri: team.logoUri }}
          style={{ width: size - 6, height: size - 6 }}
          resizeMode="contain"
        />
      ) : (
        <Text
          style={[styles.badgeText, { color: readableOn(team.color), fontSize: size * 0.27 }]}
          numberOfLines={1}
        >
          {team.code}
        </Text>
      )}
    </View>
  );
}

/** The saved teams with a search box once there are many; `onPress` picks or edits. */
export function TeamList({
  onPress,
  icon,
}: {
  onPress: (team: SavedTeam) => void;
  icon: 'pencil' | 'chevron-forward';
}) {
  const t = useT();
  const teams = useTeamStore((s) => s.teams);
  const [query, setQuery] = useState('');
  const shown = findTeams(teams, query);
  return (
    <View style={{ gap: spacing.sm }}>
      {teams.length > 6 ? (
        <Field label={t('Search')} value={query} onChangeText={setQuery} testID="team-search" />
      ) : null}
      {shown.map((team) => (
        <Pressable
          key={team.id}
          onPress={() => onPress(team)}
          accessibilityRole="button"
          accessibilityLabel={team.name}
          testID={`team-row-${team.name}`}
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
        >
          <TeamBadge team={team} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name} numberOfLines={1}>
              {team.name}
            </Text>
            <Text style={kitStyles.muted}>{team.code}</Text>
          </View>
          <View style={[styles.dot, { backgroundColor: team.color }]} />
          <Ionicons name={icon} size={20} color={colors.textMuted} />
        </Pressable>
      ))}
      {teams.length > 0 && shown.length === 0 ? (
        <Text style={kitStyles.muted}>{t('No team found.')}</Text>
      ) : null}
    </View>
  );
}

/** Add or edit a team. Nothing is stored until Save. */
export function TeamForm({
  team,
  onSaved,
  onDeleted,
}: {
  team?: SavedTeam;
  onSaved: (team: SavedTeam) => void;
  onDeleted?: () => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState<Team>(
    team ?? { name: '', code: '', color: SWATCHES[0], logoUri: null },
  );
  const set = (patch: Partial<Team>) => setDraft((d) => ({ ...d, ...patch }));
  const colourOk = /^#[0-9a-f]{6}$/i.test(draft.color);

  const pickLogo = async () => {
    // Web keeps pictures in the browser's small storage: use less of it per team.
    const img = await safePickImage({ maxSize: Platform.OS === 'web' ? 256 : 512, format: 'png' });
    if (img) set({ logoUri: img.uri });
  };
  const remove = async () => {
    if (!team) return;
    const ok = await confirm(
      t('Delete this team?'),
      t('"{name}" is removed from your list. Scoreboards already using it stay as they are.', {
        name: team.name,
      }),
      t('Delete'),
    );
    if (!ok) return;
    useTeamStore.getState().remove(team.id);
    onDeleted?.();
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.fields}>
        <View style={{ flex: 3 }}>
          <Field
            label={t('Team Name')}
            value={draft.name}
            onChangeText={(name) => set({ name })}
            testID="team-form-name"
          />
        </View>
        <View style={{ flex: 1, minWidth: 96 }}>
          <Field
            label={t('Short Name')}
            value={draft.code}
            placeholder={suggestCode(draft.name)}
            maxLength={CODE_MAX}
            autoCapitalize="characters"
            onChangeText={(code) => set({ code: code.toUpperCase() })}
            testID="team-form-code"
          />
        </View>
      </View>
      <ImageRow
        uri={draft.logoUri}
        label={t('Team logo')}
        onPick={() => void pickLogo()}
        onClear={() => set({ logoUri: null })}
        testID="team-form-logo"
      />
      <ColorPicker
        label={t('Colour')}
        value={draft.color}
        onChange={(color) => set({ color: color.toUpperCase() })}
      />
      <RedButton
        label={t('Save')}
        disabled={!draft.name.trim() || !colourOk}
        onPress={() => onSaved(useTeamStore.getState().save(draft, team?.id))}
        testID="team-form-save"
      />
      {team ? (
        <Button
          label={t('Delete team')}
          variant="ghost"
          onPress={() => void remove()}
          testID="team-form-delete"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  badgeText: { fontWeight: '900' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.07)',
  },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
  },
  fields: { flexDirection: 'row', gap: spacing.sm },
});
