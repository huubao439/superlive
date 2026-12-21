import { NativeModule, requireNativeModule } from 'expo';

import type { SuperliveEngineApi, SuperliveEngineEvents } from './SuperliveEngine.types';

declare class SuperliveEngineModule
  extends NativeModule<SuperliveEngineEvents>
  implements SuperliveEngineApi
{
  /** Synchronous smoke test: "hello from Swift". */
  hello(): string;
  /** Async smoke test: resolves "pong" and emits onStreamStatus { status: 'idle' }. */
  ping(): Promise<string>;

  // Implemented natively in M3 (iOS). Until then `src/engine` replaces missing ones with no-ops.
  startPreview: SuperliveEngineApi['startPreview'];
  stopPreview: SuperliveEngineApi['stopPreview'];
  restartPreview: SuperliveEngineApi['restartPreview'];
  startStream: SuperliveEngineApi['startStream'];
  stopStream: SuperliveEngineApi['stopStream'];
  switchCamera: SuperliveEngineApi['switchCamera'];
  setMicMuted: SuperliveEngineApi['setMicMuted'];
  setZoom: SuperliveEngineApi['setZoom'];
  setFocusPoint: SuperliveEngineApi['setFocusPoint'];
  setTorch: SuperliveEngineApi['setTorch'];
  requestPermissions: SuperliveEngineApi['requestPermissions'];
  setBitrate: SuperliveEngineApi['setBitrate'];
  setOverlayLayers: SuperliveEngineApi['setOverlayLayers'];
  updateOverlayImage: SuperliveEngineApi['updateOverlayImage'];
  updateOverlayBoard: SuperliveEngineApi['updateOverlayBoard'];
  renderBoardImage: SuperliveEngineApi['renderBoardImage'];
}

// Loads the native module object through JSI. On web, Metro picks SuperliveEngineModule.web.ts instead.
export default requireNativeModule<SuperliveEngineModule>('SuperliveEngine');
