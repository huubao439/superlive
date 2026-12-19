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
