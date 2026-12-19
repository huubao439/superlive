import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { ViewProps } from 'react-native';

import type { EnginePreviewProps } from './SuperliveEngine.types';

// HaishinKit's Metal view (EnginePreviewView.swift). It attaches itself to the engine when it
// appears on screen and shows the composited frame (camera/test signal + overlays) being encoded.
const NativePreview: ComponentType<ViewProps> = requireNativeView('SuperliveEngine');

export default function EnginePreview({ style }: EnginePreviewProps) {
  return <NativePreview style={style} testID="engine-preview" />;
}
