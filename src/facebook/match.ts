import { vnParts } from '../lib/vnTime';

/** The match behind a scheduled Facebook live video (kept on the phone; Facebook has no such fields). */
export type MatchDetails = { home: string; away: string; round: string; venue: string };

/** "🔥 MATCHDAY 2 – OTSV vs DEC 🔥" */
export function matchTitle({ home, away, round }: Omit<MatchDetails, 'venue'>): string {
  const teams = `${home.trim()} vs ${away.trim()}`;
  return `🔥 ${round.trim() ? `${round.trim()} – ` : ''}${teams} 🔥`;
}

/** Ready-to-paste message for Zalo groups. Always Vietnamese; parts we don't know are left out. */
export function zaloMessage(m: {
  title: string;
  match?: Partial<MatchDetails>;
  startsAt?: number;
  link?: string;
}): string {
  const { home = '', away = '', round = '', venue = '' } = m.match ?? {};
  let text =
    home.trim() && away.trim()
      ? `🔥 ${round.trim() ? `${round.trim()}: ` : ''}${home.trim()} vs ${away.trim()}`
      : m.title.trim();
  if (m.startsAt) {
    const { time, date } = vnParts(m.startsAt);
    text += ` – ${time} ngày ${date}`;
  }
  if (venue.trim()) text += ` tại ${venue.trim()}`;
  return m.link ? `${text}. Xem trực tiếp: ${m.link}` : `${text}.`;
}

export const eventUrl = (eventId: string) => `https://www.facebook.com/events/${eventId}`;
