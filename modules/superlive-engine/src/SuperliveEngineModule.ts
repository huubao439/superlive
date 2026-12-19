import { NativeModule, requireNativeModule } from 'expo';

import type { SuperliveEngineEvents } from './SuperliveEngine.types';

declare class SuperliveEngineModule extends NativeModule<SuperliveEngineEvents> {
  /** Synchronous smoke test: "hello from Kotlin" / "hello from Swift". */
  hello(): string;
  /** Async smoke test: resolves "pong" and emits onStreamStatus { status: 'idle' }. */
  ping(): Promise<string>;
}

// Loads the native module object through JSI. On web, Metro picks SuperliveEngineModule.web.ts instead.
export default requireNativeModule<SuperliveEngineModule>('SuperliveEngine');
