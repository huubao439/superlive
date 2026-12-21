import { mark, t } from '../i18n';
export type Platform = 'youtube' | 'facebook' | 'custom';

export const PLATFORM_LABELS: Record<Platform, string> = {
  youtube: 'YouTube',
  facebook: 'Facebook',
  custom: mark('Custom RTMP'),
};

/** Known ingest servers. The first one is the default for new destinations. */
export const PLATFORM_SERVERS: Record<Platform, string[]> = {
  youtube: ['rtmp://a.rtmp.youtube.com/live2', 'rtmps://a.rtmps.youtube.com/live2'],
  facebook: ['rtmps://live-api-s.facebook.com:443/rtmp/'],
  custom: ['rtmp://localhost:1935/live'],
};

export type Destination = {
  id: string;
  name: string;
  platform: Platform;
  serverUrl: string;
  /** The key itself is in secure storage; this only records that one was saved. */
  hasKey: boolean;
  createdAt: number;
};

export type DestinationDraft = {
  name: string;
  platform: Platform;
  serverUrl: string;
  streamKey: string;
};

export type DestinationErrors = Partial<Record<keyof DestinationDraft, string>>;

/**
 * Validates the destination form. `hasExistingKey` lets an edit keep the saved key when the key
 * field is left empty.
 */
export function validateDestination(
  draft: DestinationDraft,
  hasExistingKey: boolean,
): DestinationErrors {
  const errors: DestinationErrors = {};
  if (!draft.name.trim()) errors.name = t('Give it a name');
  const url = draft.serverUrl.trim();
  if (!/^rtmps?:\/\/[^/\s:]+(:\d+)?(\/\S*)?$/i.test(url)) {
    errors.serverUrl = t('Must be an rtmp:// or rtmps:// URL');
  } else if (draft.platform === 'facebook' && !/^rtmps:\/\//i.test(url)) {
    errors.serverUrl = t('Facebook only accepts RTMPS (rtmps://)');
  }
  const key = draft.streamKey.trim();
  if (!key && !hasExistingKey) errors.streamKey = t('Paste the stream key');
  else if (/\s/.test(key)) errors.streamKey = t('Stream keys have no spaces');
  return errors;
}

/** Last 4 characters only, for showing which key is saved without revealing it. */
export function maskKey(key: string): string {
  return key.length <= 4 ? '••••' : `••••${key.slice(-4)}`;
}
