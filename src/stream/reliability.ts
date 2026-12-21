import type { DeviceStatusEvent, StreamStatsEvent } from '../engine';
import { t } from '../i18n';

export type Warning = {
  id: 'thermal' | 'battery' | 'bitrate';
  level: 'warn' | 'danger';
  text: string;
};

/** Heat and battery warnings for the operator, most serious first. */
export function deviceWarnings(device: DeviceStatusEvent | null): Warning[] {
  if (!device) return [];
  const out: Warning[] = [];
  if (device.thermal === 'critical') {
    out.push({
      id: 'thermal',
      level: 'danger',
      text: t(
        'Phone is overheating. iOS may stop the camera: move it into shade or switch to 480p.',
      ),
    });
  } else if (device.thermal === 'serious') {
    out.push({
      id: 'thermal',
      level: 'warn',
      text: t('Phone is getting hot. Keep it out of direct sun; a lower quality helps.'),
    });
  }
  const level = device.batteryLevel;
  if (level !== null && !device.charging) {
    const pct = Math.round(level * 100);
    if (level <= 0.1) {
      out.push({
        id: 'battery',
        level: 'danger',
        text: t('Battery {pct}%: plug in a power bank now.', { pct }),
      });
    } else if (level <= 0.2) {
      out.push({
        id: 'battery',
        level: 'warn',
        text: t('Battery {pct}%: connect a power bank.', { pct }),
      });
    }
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'danger' ? -1 : 1));
}

/** Shown while adaptive bitrate has lowered quality noticeably below the preset. */
export function bitrateWarning(stats: StreamStatsEvent | null, presetKbps: number): Warning | null {
  if (!stats || stats.targetBitrateKbps >= presetKbps * 0.8) return null;
  return {
    id: 'bitrate',
    level: 'warn',
    text: t('Weak network: quality lowered to {targetBitrateKbps} kbps (of {presetKbps}).', {
      targetBitrateKbps: stats.targetBitrateKbps,
      presetKbps,
    }),
  };
}
