import { DEFAULT_SETUP } from '../defaults';
import { boardState, DEFAULT_OTSV } from '../otsv';
import { hasOwnTeams, ownTournament, scoreboardSetup, withTeamPatch } from '../scoreboardTeams';

const setup = DEFAULT_SETUP;

describe('scoreboard team overrides', () => {
  it('follows the Teams screen when the scoreboard has nothing of its own', () => {
    expect(scoreboardSetup(setup, {})).toBe(setup);
    expect(hasOwnTeams({})).toBe(false);
  });

  it('applies only the changed fields, on top of the Teams screen', () => {
    const teams = withTeamPatch(setup, {}, 'away', { code: 'XYZ', logoUri: 'file:///l.png' });
    const own = scoreboardSetup(setup, { teams });
    expect(own.away).toEqual({ ...setup.away, code: 'XYZ', logoUri: 'file:///l.png' });
    expect(own.home).toEqual(setup.home);
    expect(setup.away.code).toBe(DEFAULT_SETUP.away.code);
  });

  it('drops fields that equal the Teams screen, so they keep following it', () => {
    const teams = withTeamPatch(setup, {}, 'home', { name: setup.home.name, code: 'ABC' });
    expect(teams).toEqual({ home: { code: 'ABC' } });
    expect(withTeamPatch(setup, { teams }, 'home', { code: setup.home.code })).toBeUndefined();
  });

  it('keeps the other team when one is edited', () => {
    const a = withTeamPatch(setup, {}, 'home', { name: 'Mine' });
    const b = withTeamPatch(setup, { teams: a }, 'away', { color: '#00FF00' });
    expect(b).toEqual({ home: { name: 'Mine' }, away: { color: '#00FF00' } });
  });

  it('has its own tournament line only when it differs', () => {
    expect(ownTournament(setup, setup.tournament)).toBeUndefined();
    expect(ownTournament(setup, 'Cup')).toBe('Cup');
    expect(scoreboardSetup(setup, { tournament: 'Cup' }).tournament).toBe('Cup');
    expect(scoreboardSetup(setup, { tournament: '' }).tournament).toBe('');
  });

  it('feeds its own team 2 name to the Pro board; team 1 defaults to its short name', () => {
    const teams = withTeamPatch(setup, {}, 'away', { code: 'xyz' });
    const b = boardState(DEFAULT_OTSV, scoreboardSetup(setup, { teams }), 0, 0, '00:00');
    expect(b.awayName).toBe('XYZ');
    expect(b.homeName).toBe(setup.home.code.toUpperCase());
    expect(boardState({ ...DEFAULT_OTSV, homeName: 'own' }, setup, 0, 0, '00:00').homeName).toBe(
      'OWN',
    );
  });
});
