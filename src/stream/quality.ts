import type { VideoConfig } from '../engine';
import type { Orientation } from '../overlay/geometry';

export type QualityId = '480p' | '720p' | '1080p' | '1440p';
export type Fps = VideoConfig['fps'];

export const FPS_OPTIONS: readonly Fps[] = [24, 25, 30, 50, 60];

export type QualityPreset = {
  id: QualityId;
  /** Short name shown on chips, e.g. "FHD". */
  badge: string;
  description: string;
  /** Landscape size; portrait swaps width and height. */
  width: number;
  height: number;
  /** Video bitrate at 30 fps or less. */
  bitrateKbps: number;
};

/** Highest quality first, as listed in the Video Quality sheet. */
export const QUALITY_PRESETS: Record<QualityId, QualityPreset> = {
  '1440p': {
    id: '1440p',
    badge: '2K',
    description: 'Super quality',
    width: 2560,
    height: 1440,
    bitrateKbps: 9000,
  },
  '1080p': {
    id: '1080p',
    badge: 'FHD',
    description: 'Perfect quality',
    width: 1920,
    height: 1080,
    bitrateKbps: 4500,
  },
  '720p': {
    id: '720p',
    badge: 'HD',
    description: 'High quality',
    width: 1280,
    height: 720,
    bitrateKbps: 2500,
  },
  '480p': {
    id: '480p',
    badge: 'SD',
    description: 'Fastest but low quality',
    width: 854,
    height: 480,
    bitrateKbps: 1200,
  },
};

export const QUALITY_IDS = Object.keys(QUALITY_PRESETS) as QualityId[];

const AUDIO_KBPS = 128;
/** Upload headroom: the connection should carry about 1.6x the stream so it survives dips. */
const HEADROOM = 1.6;

/** 50/60 fps needs about half again as many bits for the same picture quality. */
export function bitrateFor(quality: QualityId, fps: Fps): number {
  const base = QUALITY_PRESETS[quality].bitrateKbps;
  return fps > 30 ? Math.round(base * 1.5) : base;
}

/** "Requires 4.0 Mbps upload speed (consumes about 1.18 GB/hour)". */
export function qualityRequirement(
  quality: QualityId,
  fps: Fps,
): {
  uploadMbps: number;
  gbPerHour: number;
} {
  const kbps = bitrateFor(quality, fps) + AUDIO_KBPS;
  return {
    uploadMbps: Math.round(((kbps * HEADROOM) / 1000) * 10) / 10,
    gbPerHour: Math.round(((kbps * 3600) / 8 / 1e6) * 100) / 100,
  };
}

export function qualityLabel(quality: QualityId, fps: Fps): string {
  return `${quality}${fps}`;
}

export function videoConfigFor(
  quality: QualityId,
  fps: Fps,
  orientation: Orientation,
  source: VideoConfig['source'],
): VideoConfig {
  const q = QUALITY_PRESETS[quality];
  const landscape = orientation === 'landscape';
  return {
    width: landscape ? q.width : q.height,
    height: landscape ? q.height : q.width,
    fps,
    bitrateKbps: bitrateFor(quality, fps),
    orientation,
    source,
  };
}

/** Old saved ids ("720p30") → the new resolution ids. */
export function migrateQualityId(value: unknown): QualityId {
  const id = typeof value === 'string' ? value.replace(/30$/, '') : '';
  return (QUALITY_IDS as string[]).includes(id) ? (id as QualityId) : '720p';
}
