import { useEngineStore } from '../engineStore';

describe('engineStore', () => {
  beforeEach(() => {
    useEngineStore.setState({ greeting: null, greetingError: null, status: { status: 'idle' } });
  });

  it('stores the engine greeting and clears any error', () => {
    useEngineStore.getState().setGreetingError('boom');
    useEngineStore.getState().setGreeting('hello from web');

    const { greeting, greetingError } = useEngineStore.getState();
    expect(greeting).toBe('hello from web');
    expect(greetingError).toBeNull();
  });

  it('records the latest stream status', () => {
    useEngineStore.getState().setStatus({ status: 'connecting', message: 'dialing' });
    expect(useEngineStore.getState().status).toEqual({ status: 'connecting', message: 'dialing' });
  });
});

describe('estimated upload', () => {
  it('adds bitrate × time and restarts with a new stream', () => {
    const s = useEngineStore.getState();
    const stats = (durationSec: number, bitrateKbps: number) => ({
      bitrateKbps,
      targetBitrateKbps: bitrateKbps,
      fps: 30,
      droppedFrames: 0,
      durationSec,
    });
    s.setStats(null);
    s.setStats(stats(1, 8000));
    s.setStats(stats(2, 8000));
    expect(useEngineStore.getState().sentBytes).toBe(2_000_000);
    s.setStats(stats(1, 8000));
    expect(useEngineStore.getState().sentBytes).toBe(1_000_000);
  });
});
