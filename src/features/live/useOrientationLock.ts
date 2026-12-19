import * as ScreenOrientation from 'expo-screen-orientation';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import type { VideoConfig } from '../../engine';

/**
 * Locks the UI to the stream's orientation while the screen is focused, so turning the phone
 * mid-match can't flip the operator's layout. The video orientation itself is fixed by the
 * engine. Locking can be refused (desktop browsers outside fullscreen, iOS 27+ multitasking):
 * that is harmless, so errors are ignored.
 */
export function useOrientationLock(orientation: VideoConfig['orientation']): void {
  useFocusEffect(
    useCallback(() => {
      const lock =
        orientation === 'landscape'
          ? ScreenOrientation.OrientationLock.LANDSCAPE
          : ScreenOrientation.OrientationLock.PORTRAIT_UP;
      ScreenOrientation.lockAsync(lock).catch(() => undefined);
      return () => {
        ScreenOrientation.unlockAsync().catch(() => undefined);
      };
    }, [orientation]),
  );
}
