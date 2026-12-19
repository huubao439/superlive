import { newId } from '../lib/id';
import type { LayerId, LayerLayout, OverlayPreset } from './types';

export const DEFAULT_LAYOUT: Record<LayerId, LayerLayout> = {
  scoreboard: { x: 0.05, y: 0.05, scale: 1, visible: true },
  logo: { x: 0.85, y: 0.05, scale: 0.6, visible: false },
  banner: { x: 0.05, y: 0.72, scale: 1, visible: false },
  ticker: { x: 0, y: 0.94, scale: 1, visible: false, widthFrac: 1 },
  poster: { x: 0, y: 0, scale: 1, visible: false },
};

export function createPreset(name: string): OverlayPreset {
  return {
    id: newId(),
    name,
    updatedAt: Date.now(),
    scoreboard: {
      style: 'compact',
      tournament: '',
      halfLengthMin: 45,
      home: { name: 'Home', code: 'HOM', color: '#E5243B', logoUri: null },
      away: { name: 'Away', code: 'AWY', color: '#1E6BD6', logoUri: null },
    },
    logo: { uri: null, opacity: 0.9 },
    banner: {
      title: 'Welcome to the match',
      subtitle: 'Live on SuperLive',
      bgColor: '#0B1220',
      textColor: '#FFFFFF',
    },
    ticker: {
      text: 'Thanks for watching · Follow us for the next match',
      bgColor: '#E5243B',
      textColor: '#FFFFFF',
      speed: 0.08,
    },
    poster: { uri: null, caption: '' },
    layout: structuredCloneLayout(DEFAULT_LAYOUT),
  };
}

/** First-run preset so the app is usable straight away. */
export function createDemoPreset(): OverlayPreset {
  const p = createPreset('Demo match');
  p.scoreboard.tournament = 'OTSV League';
  p.scoreboard.home = { name: 'OTSV FC', code: 'OTS', color: '#E5243B', logoUri: null };
  p.scoreboard.away = { name: 'Dưỡng Sinh', code: 'DSC', color: '#1E6BD6', logoUri: null };
  return p;
}

export function structuredCloneLayout(
  l: Record<LayerId, LayerLayout>,
): Record<LayerId, LayerLayout> {
  return JSON.parse(JSON.stringify(l)) as Record<LayerId, LayerLayout>;
}
