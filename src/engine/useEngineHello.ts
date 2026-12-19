import { useEffect } from 'react';

import { useEngineStore } from '../store/engineStore';
import { SuperliveEngine } from './index';

/** M0 smoke test: calls hello() and ping() and listens for onStreamStatus. */
export function useEngineHello(): void {
  const setGreeting = useEngineStore((s) => s.setGreeting);
  const setGreetingError = useEngineStore((s) => s.setGreetingError);
  const setStatus = useEngineStore((s) => s.setStatus);

  useEffect(() => {
    try {
      setGreeting(SuperliveEngine.hello());
    } catch (e) {
      // Happens in Expo Go or a stale build without the native module.
      setGreetingError(e instanceof Error ? e.message : String(e));
      return;
    }

    const sub = SuperliveEngine.addListener('onStreamStatus', setStatus);
    SuperliveEngine.ping().catch((e: unknown) => setGreetingError(String(e)));
    return () => sub.remove();
  }, [setGreeting, setGreetingError, setStatus]);
}
