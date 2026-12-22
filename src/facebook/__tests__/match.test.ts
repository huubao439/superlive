import { fromVnWall, toVnWall, vnParts } from '../../lib/vnTime';
import { matchTitle, zaloMessage } from '../match';

const at = Date.UTC(2026, 11, 25, 12, 30); // 19:30 in Vietnam

describe('match texts', () => {
  it('fills the title', () => {
    expect(matchTitle({ home: 'OTSV', away: 'DEC', round: 'MATCHDAY 2' })).toBe(
      '🔥 MATCHDAY 2 – OTSV vs DEC 🔥',
    );
    expect(matchTitle({ home: 'OTSV', away: 'DEC', round: ' ' })).toBe('🔥 OTSV vs DEC 🔥');
  });

  it('writes the Zalo message, leaving out what is unknown', () => {
    const match = { home: 'OTSV', away: 'DEC', round: 'MATCHDAY 2', venue: 'Sân Tao Đàn' };
    const link = 'https://www.facebook.com/events/1';
    expect(zaloMessage({ title: 'x', match, startsAt: at, link })).toBe(
      `🔥 MATCHDAY 2: OTSV vs DEC – 19:30 ngày 25/12/2026 tại Sân Tao Đàn. Xem trực tiếp: ${link}`,
    );
    expect(zaloMessage({ title: 'Cúp Tết' })).toBe('Cúp Tết.');
  });

  it('uses Vietnam time whatever the phone’s time zone', () => {
    expect(vnParts(at)).toEqual({ time: '19:30', date: '25/12/2026' });
    expect(new Date(toVnWall(at)).getHours()).toBe(19);
    expect(fromVnWall(toVnWall(at))).toBe(at);
  });
});
