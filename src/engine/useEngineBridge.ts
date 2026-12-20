import { useEffect } from 'react';

import { useEngineStore } from '../store/engineStore';
import { SuperliveEngineModule } from './index';

/**
 * Mounted once in the root layout: runs the hello() smoke test and forwards the engine's
 * status, stats and device events into the engine store.
 */
export function useEngineBridge(): void {
  useEffect(() => {
    const store = useEngineStore.getState();
    try {
      store.setGreeting(SuperliveEngineModule.hello());
    } catch (e) {
      // Happens in Expo Go or a stale build without the native module.
      store.setGreetingError(e instanceof Error ? e.message : String(e));
      return;
    }

    const subs = [
      SuperliveEngineModule.addListener('onStreamStatus', (e) =>
        useEngineStore.getState().setStatus(e),
      ),
      SuperliveEngineModule.addListener('onStreamStats', (e) =>
        useEngineStore.getState().setStats(e),
      ),
      SuperliveEngineModule.addListener('onDeviceStatus', (e) =>
        useEngineStore.getState().setDevice(e),
      ),
      SuperliveEngineModule.addListener('onPreviewStatus', (e) =>
        useEngineStore.getState().setPreview(e),
      ),
      SuperliveEngineModule.addListener('onAudioLevel', (e) =>
        useEngineStore.getState().setAudioLevel(e.level),
      ),
    ];
    SuperliveEngineModule.ping().catch((e: unknown) =>
      useEngineStore.getState().setGreetingError(String(e)),
    );
    return () => subs.forEach((s) => s.remove());
  }, []);
}
