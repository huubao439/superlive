import { NativeModule, registerWebModule } from 'expo';

import type { SuperliveEngineEvents } from './SuperliveEngine.types';

/**
 * Web mock engine. In M1 this will show the webcam (getUserMedia) with overlay
 * layers on top and log every engine call on screen. It never streams for real.
 */
class SuperliveEngineModule extends NativeModule<SuperliveEngineEvents> {
  hello(): string {
    return 'hello from web';
  }

  async ping(): Promise<string> {
    this.emit('onStreamStatus', { status: 'idle', message: 'pong from web' });
    return 'pong';
  }
}

export default registerWebModule(SuperliveEngineModule, 'SuperliveEngine');
