import type { VideoConfig } from '../engine';
import type { Orientation } from '../overlay/geometry';

export type QualityId = '480p30' | '720p30' | '1080p30';

export type QualityPreset = {
  id: QualityId;
  label: string;
  hint: string;
  width: number;
  height: number;
  fps: 30;
  bitrateKbps: number;
};

/** Landscape sizes; portrait swaps width and height. */
export const QUALITY_PRESETS: Record<QualityId, QualityPreset> = {
  '480p30': {
    id: '480p30',
    label: '480p',
    hint: 'Weak 4G · 1.2 Mbps',
    width: 854,
    height: 480,
    fps: 30,
    bitrateKbps: 1200,
  },
  '720p30': {
    id: '720p30',
    label: '720p',
    hint: 'Default · 2.5 Mbps',
    width: 1280,
    height: 720,
    fps: 30,
    bitrateKbps: 2500,
  },
  '1080p30': {
    id: '1080p30',
    label: '1080p',
    hint: 'Good Wi-Fi · 4.5 Mbps',
    width: 1920,
    height: 1080,
    fps: 30,
    bitrateKbps: 4500,
  },
};

export const QUALITY_IDS = Object.keys(QUALITY_PRESETS) as QualityId[];

export function videoConfigFor(
  quality: QualityId,
  orientation: Orientation,
  source: VideoConfig['source'],
): VideoConfig {
  const q = QUALITY_PRESETS[quality];
  const landscape = orientation === 'landscape';
  return {
    width: landscape ? q.width : q.height,
    height: landscape ? q.height : q.width,
    fps: q.fps,
    bitrateKbps: q.bitrateKbps,
    orientation,
    source,
  };
}
