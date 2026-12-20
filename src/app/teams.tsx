import { useState } from 'react';
import { useWindowDimensions } from 'react-native';

import { Page, ScreenHeader } from '../components/kit';
import { Button, Card, Field, SectionTitle, Segmented, Stepper } from '../components/ui';
import { TeamFields } from '../features/teams/TeamFields';
import { confirm } from '../lib/confirm';
import { useMatchStore } from '../store/matchStore';

type Tab = 'home' | 'away' | 'match';

/**
 * Teams and match settings used by every scoreboard and HTML overlay. One tab per team and one
 * for the match, so each fits the screen without scrolling.
 */
export default function TeamsScreen() {
  const setup = useMatchStore((s) => s.setup);
  const updateSetup = useMatchStore((s) => s.updateSetup);
  const [tab, setTab] = useState<Tab>('home');
  const win = useWindowDimensions();
  const wide = win.width > win.height && win.width >= 560;

  const onNewMatch = async () => {
    if (
      await confirm('Start a new match?', 'Score, clock and period are reset. Teams stay.', 'Reset')
    ) {
      useMatchStore.getState().newMatch();
    }
  };

  return (
    <Page maxWidth={wide ? 900 : 640} header={<ScreenHeader title="Teams" />}>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'home', label: setup.home.code || 'Home' },
          { value: 'away', label: setup.away.code || 'Away' },
          { value: 'match', label: 'Match' },
        ]}
        testIDPrefix="teams-tab"
        oneRow
      />
      {tab === 'match' ? (
        <Card>
          <SectionTitle>Match</SectionTitle>
          <Field
            label="Tournament (optional)"
            value={setup.tournament}
            onChangeText={(tournament) => updateSetup({ tournament })}
            placeholder="e.g. Sunday League"
            testID="setup-tournament"
          />
          <Stepper
            label="Half length"
            value={setup.halfLengthMin}
            min={5}
            max={60}
            format={(v) => `${v} min`}
            onChange={(halfLengthMin) => updateSetup({ halfLengthMin })}
          />
          <Button
            label="New match (reset score & clock)"
            size="sm"
            variant="ghost"
            onPress={() => void onNewMatch()}
            testID="new-match"
          />
        </Card>
      ) : (
        <Card style={wide ? { paddingVertical: 10 } : undefined}>
          <TeamFields key={tab} side={tab} team={setup[tab]} wide={wide} hideTitle />
        </Card>
      )}
    </Page>
  );
}
