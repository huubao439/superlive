/**
 * Single import point for the streaming engine. Screens import from '@/engine',
 * never from the module folder directly, so the engine can be swapped or mocked in one place.
 */
import { Platform } from 'react-native';

import SuperliveEngineModule, {
  EnginePreview,
  type SuperliveEngineApi,
} from '../../modules/superlive-engine';

const API_METHODS = [
  'startPreview',
  'stopPreview',
  'restartPreview',
  'startStream',
  'stopStream',
  'switchCamera',
  'setMicMuted',
  'setZoom',
  'setFocusPoint',
  'setTorch',
  'requestPermissions',
  'setBitrate',
  'setOverlayLayers',
  'updateOverlayImage',
  'updateOverlayBoard',
  'renderBoardImage',
] as const satisfies readonly (keyof SuperliveEngineApi)[];

/**
 * The engine API. A method the native module lacks (Android stub, stale dev build) becomes a no-op
 * that warns once instead of crashing the app.
 */
export const engine: SuperliveEngineApi = (() => {
  const mod = SuperliveEngineModule as unknown as Record<string, unknown>;
  const api: Record<string, unknown> = {};
  const warned = new Set<string>();
  for (const name of API_METHODS) {
    const fn = mod[name];
    api[name] =
      typeof fn === 'function'
        ? (fn as (...args: unknown[]) => unknown).bind(SuperliveEngineModule)
        : (..._args: unknown[]) => {
            if (!warned.has(name)) {
              warned.add(name);
              console.warn(`[engine] ${name} is not implemented on ${Platform.OS} yet`);
            }
            return name.startsWith('set') || name.startsWith('update')
              ? undefined
              : Promise.resolve();
          };
  }
  return api as unknown as SuperliveEngineApi;
})();

/** The raw module, for the hello()/ping() smoke test and event listeners. */
export { SuperliveEngineModule, EnginePreview };
export { adaptiveFloorKbps, RECONNECT_WINDOW_MS } from '../../modules/superlive-engine';
export { BOARD_ASPECT } from '../../modules/superlive-engine';
export type {
  BoardState,
  DeviceStatusEvent,
  EnginePreviewProps,
  ThermalState,
  OverlayLayer,
  PermissionResult,
  PreviewStatusEvent,
  StreamStatsEvent,
  StreamStatus,
  StreamStatusEvent,
  SuperliveEngineApi,
  VideoConfig,
} from '../../modules/superlive-engine';
