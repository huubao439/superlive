import { Page, ScreenHeader } from '../components/kit';
import { Button, Card, Field, SectionTitle, Stepper } from '../components/ui';
import { TeamFields } from '../features/teams/TeamFields';
import { confirm } from '../lib/confirm';
import { useMatchStore } from '../store/matchStore';

/** Teams and match settings used by every scoreboard and HTML overlay. */
export default function TeamsScreen() {
  const setup = useMatchStore((s) => s.setup);
  const updateSetup = useMatchStore((s) => s.updateSetup);

  const onNewMatch = async () => {
    if (
      await confirm('Start a new match?', 'Score, clock and period are reset. Teams stay.', 'Reset')
    ) {
      useMatchStore.getState().newMatch();
    }
  };

  return (
    <Page header={<ScreenHeader title="Teams" />}>
      <Card>
        <SectionTitle>Match</SectionTitle>
        <Field
          label="Tournament (optional)"
          value={setup.tournament}
          onChangeText={(tournament) => updateSetup({ tournament })}
          placeholder="e.g. OTSV League"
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
      <Card>
        <TeamFields side="home" team={setup.home} />
      </Card>
      <Card>
        <TeamFields side="away" team={setup.away} />
      </Card>
    </Page>
  );
}
