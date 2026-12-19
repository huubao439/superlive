import { maskKey, validateDestination, type DestinationDraft } from '../destinations';
import { videoConfigFor } from '../quality';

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
    expect(videoConfigFor('720p30', 'landscape', 'camera')).toEqual({
      width: 1280,
      height: 720,
      fps: 30,
      bitrateKbps: 2500,
      orientation: 'landscape',
      source: 'camera',
    });
    const p = videoConfigFor('1080p30', 'portrait', 'testPattern');
    expect([p.width, p.height, p.bitrateKbps]).toEqual([1080, 1920, 4500]);
  });
});
