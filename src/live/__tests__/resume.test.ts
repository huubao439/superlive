import type { CurrentFacebookLive } from '../../store/facebookStore';
import type { LiveTarget } from '../../store/liveTargetStore';
import type { CurrentBroadcast } from '../../store/youtubeStore';
import { interruptedLive } from '../resume';

const yt: CurrentBroadcast = {
  broadcastId: 'b1',
  streamId: 's1',
  watchUrl: 'https://youtu.be/b1',
  title: 'Cup final',
  phase: 'live',
};
const fb: CurrentFacebookLive = {
  liveVideoId: 'v1',
  target: { kind: 'page', id: 'p1', name: 'Club Page' },
  title: 'Derby',
  phase: 'live',
};
const key: LiveTarget = { kind: 'key', destinationId: 'd1', name: 'MediaMTX', platform: 'custom' };
const savedYt: LiveTarget = {
  kind: 'youtube',
  broadcastId: 'b1',
  title: 'Cup final',
  boundStreamId: 's1',
  privacy: 'unlisted',
};

describe('a live cut short by the app closing', () => {
  it('is nothing while a stream is running', () => {
    expect(
      interruptedLive({ streaming: true, saved: key, youtube: yt, facebook: null }),
    ).toBeNull();
  });

  it('is nothing after a normal stop (nothing saved, nothing open)', () => {
    expect(
      interruptedLive({ streaming: false, saved: null, youtube: null, facebook: null }),
    ).toBeNull();
  });

  it('resumes a stream key from what was saved', () => {
    expect(interruptedLive({ streaming: false, saved: key, youtube: null, facebook: null })).toBe(
      key,
    );
  });

  it('resumes a saved YouTube event only while its broadcast is still open', () => {
    expect(interruptedLive({ streaming: false, saved: savedYt, youtube: yt, facebook: null })).toBe(
      savedYt,
    );
    // Ended elsewhere (e.g. in YouTube Studio): nothing to resume.
    expect(
      interruptedLive({ streaming: false, saved: savedYt, youtube: null, facebook: null }),
    ).toBeNull();
  });

  it('falls back to the open broadcast, with its stream id so the key can be fetched again', () => {
    expect(interruptedLive({ streaming: false, saved: null, youtube: yt, facebook: null })).toEqual(
      {
        kind: 'youtube',
        broadcastId: 'b1',
        title: 'Cup final',
        boundStreamId: 's1',
        privacy: '',
      },
    );
    expect(interruptedLive({ streaming: false, saved: null, youtube: null, facebook: fb })).toEqual(
      {
        kind: 'facebook',
        liveVideoId: 'v1',
        title: 'Derby',
        target: fb.target,
      },
    );
  });
});
