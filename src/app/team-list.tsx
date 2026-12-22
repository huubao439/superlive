import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Fab, Group, kitStyles, Page, Row, ScreenHeader } from '../components/kit';
import { GlassSheet } from '../features/platforms/components';
import { TeamForm, TeamList } from '../features/teams/TeamList';
import { useT } from '../i18n';
import { useMatchStore } from '../store/matchStore';
import { useTeamStore } from '../store/teamStore';
import type { SavedTeam } from '../teams/savedTeams';
import { colors } from '../theme';

/** "My Teams": register teams (name, short name, logo, colour) to pick them in scoreboards. */
export default function TeamListScreen() {
  const t = useT();
  const empty = useTeamStore((s) => s.teams.length === 0);
  const setup = useMatchStore((s) => s.setup);
  const [editing, setEditing] = useState<SavedTeam | 'new' | null>(null);
  const close = () => setEditing(null);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Page header={<ScreenHeader title={t('My Teams')} />} contentStyle={{ paddingBottom: 110 }}>
        <Group>
          <Row
            icon="football-outline"
            label={t('Teams & match')}
            sub={`${setup.home.name} vs ${setup.away.name}`}
            right={<Ionicons name="chevron-forward" size={20} color={colors.textMuted} />}
            onPress={() => router.push('/teams')}
            testID="team-list-match"
          />
        </Group>
        {empty ? (
          <Text style={kitStyles.muted} testID="team-list-empty">
            {t('No teams yet. Tap + to add a team with its logo, then pick it in any scoreboard.')}
          </Text>
        ) : (
          <TeamList onPress={setEditing} icon="pencil" />
        )}
      </Page>
      <Fab round label={t('Add a new team')} onPress={() => setEditing('new')} testID="team-add" />
      {editing ? (
        <GlassSheet
          title={editing === 'new' ? t('New team') : t('Edit team')}
          onClose={close}
          maxHeight="85%"
          testID="sheet-team"
        >
          <TeamForm
            team={editing === 'new' ? undefined : editing}
            onSaved={close}
            onDeleted={close}
          />
        </GlassSheet>
      ) : null}
    </View>
  );
}
