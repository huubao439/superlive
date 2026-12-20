import { maskKey, validateDestination, type DestinationDraft } from '../destinations';
import {
  effectiveFps,
  migrateQualityId,
  qualityLabel,
  qualityRequirement,
  videoConfigFor,
} from '../quality';

const draft = (patch: Partial<DestinationDraft> = {}): DestinationDraft => ({
  name: 'YT',
  platform: 'youtube',
  serverUrl: 'rtmp://a.rtmp.youtube.com/live2',
  streamKey: 'abcd-efgh-ijkl',
  ...patch,
});

describe('destination validation', () => {
  it('accepts valid YouTube, Facebook and custom destinations', () => {
    expect(validateDestination(draft(), false)).toEqual({});
    expect(
      validateDestination(draft({ serverUrl: 'rtmps://a.rtmps.youtube.com/live2' }), false),
    ).toEqual({});
    expect(
      validateDestination(
        draft({ platform: 'facebook', serverUrl: 'rtmps://live-api-s.facebook.com:443/rtmp/' }),
        false,
      ),
    ).toEqual({});
    expect(
      validateDestination(
        draft({ platform: 'custom', serverUrl: 'rtmp://10.0.2.2:1935/live' }),
        false,
      ),
    ).toEqual({});
  });

  it('rejects bad input with readable messages', () => {
    const errs = validateDestination(
      draft({ name: ' ', serverUrl: 'https://youtube.com', streamKey: '' }),
      false,
    );
    expect(Object.keys(errs).sort()).toEqual(['name', 'serverUrl', 'streamKey']);
    expect(validateDestination(draft({ streamKey: 'has space' }), false).streamKey).toBeDefined();
  });

  it('requires RTMPS for Facebook', () => {
    const errs = validateDestination(
      draft({ platform: 'facebook', serverUrl: 'rtmp://live-api-s.facebook.com/rtmp/' }),
      false,
    );
    expect(errs.serverUrl).toMatch(/RTMPS/);
  });

  it('lets an edit keep the saved key', () => {
    expect(validateDestination(draft({ streamKey: '' }), true)).toEqual({});
  });

  it('masks keys', () => {
    expect(maskKey('abcd-efgh-1234')).toBe('••••1234');
    expect(maskKey('ab')).toBe('••••');
  });
});

describe('quality presets', () => {
  it('builds landscape and portrait configs', () => {
    expect(videoConfigFor('720p', 30, 'landscape', 'camera')).toEqual({
      width: 1280,
      height: 720,
      fps: 30,
      bitrateKbps: 2500,
      orientation: 'landscape',
      source: 'camera',
    });
    const p = videoConfigFor('1080p', 30, 'portrait', 'testPattern');
    expect([p.width, p.height, p.bitrateKbps]).toEqual([1080, 1920, 4500]);
  });

  it('raises the bitrate for 50/60 fps and 1440p', () => {
    expect(videoConfigFor('1080p', 60, 'landscape', 'camera').bitrateKbps).toBe(6750);
    expect(videoConfigFor('1080p', 25, 'landscape', 'camera').bitrateKbps).toBe(4500);
    const q = videoConfigFor('1440p', 30, 'landscape', 'camera');
    expect([q.width, q.height, q.bitrateKbps]).toEqual([2560, 1440, 9000]);
  });

  it('caps 2K at 30 fps (60 froze the iPhone) and keeps 60 for 1080p', () => {
    const q = videoConfigFor('1440p', 60, 'landscape', 'camera');
    expect([q.fps, q.bitrateKbps]).toEqual([30, 9000]);
    expect(effectiveFps('1440p', 25)).toBe(25);
    expect(effectiveFps('1080p', 60)).toBe(60);
    expect(qualityLabel('1440p', 60)).toBe('1440p30');
  });

  it('states the upload needed and data used per hour', () => {
    // 2500 video + 128 audio kbps: x1.6 headroom = 4.2 Mbps; 2628 kbps for an hour = 1.18 GB.
    expect(qualityRequirement('720p', 30)).toEqual({ uploadMbps: 4.2, gbPerHour: 1.18 });
  });

  it('migrates old saved ids', () => {
    expect(migrateQualityId('1080p30')).toBe('1080p');
    expect(migrateQualityId('nonsense')).toBe('720p');
  });
});
