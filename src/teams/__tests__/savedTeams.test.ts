import { rebaseImageUris } from '../../lib/imageUris';
import { useTeamStore } from '../../store/teamStore';
import { findTeams, readableOn, suggestCode, type SavedTeam } from '../savedTeams';

const team = (id: string, name: string, code: string): SavedTeam => ({
  id,
  name,
  code,
  color: '#FFFFFF',
  logoUri: null,
});

describe('My Teams', () => {
  it('suggests a short name', () => {
    expect(suggestCode('Dưỡng Sinh')).toBe('DS');
    expect(suggestCode(' arsenal ')).toBe('ARSE');
    expect(suggestCode('a b c d e f g')).toBe('ABCDE');
    expect(suggestCode('')).toBe('');
  });

  it('finds teams without accents, sorted by name', () => {
    const all = [team('1', 'Đồng Tâm', 'DT'), team('2', 'Bình Dương', 'BD')];
    expect(findTeams(all).map((x) => x.id)).toEqual(['2', '1']);
    expect(findTeams(all, 'dong').map((x) => x.id)).toEqual(['1']);
    expect(findTeams(all, 'bd').map((x) => x.id)).toEqual(['2']);
  });

  it('picks a text colour that can be read', () => {
    expect(readableOn('#FFFFFF')).toBe('#000000');
    expect(readableOn('#0B1A3A')).toBe('#FFFFFF');
  });

  it('adds, edits and removes', () => {
    const { save, remove } = useTeamStore.getState();
    const id = save({ name: 'Lions', code: '', color: '#112233', logoUri: null }).id;
    expect(useTeamStore.getState().teams).toMatchObject([{ id, name: 'Lions', code: 'LION' }]);
    save({ name: 'Lions FC', code: 'LFC', color: '#112233', logoUri: 'x' }, id);
    expect(useTeamStore.getState().teams).toMatchObject([{ id, code: 'LFC', logoUri: 'x' }]);
    remove(id);
    expect(useTeamStore.getState().teams).toEqual([]);
  });
});

describe('saved image paths', () => {
  const now = 'file:///var/mobile/Containers/Data/Application/NEW/Documents/images/';
  it('follow the app folder after a reinstall', () => {
    const old =
      '{"a":"file:///var/mobile/Containers/Data/Application/OLD/Documents/images/1.png","b":"file:///x/y.png"}';
    expect(rebaseImageUris(old, now)).toBe(`{"a":"${now}1.png","b":"file:///x/y.png"}`);
  });
});
