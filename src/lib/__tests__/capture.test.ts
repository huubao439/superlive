import { releaseCapture } from 'react-native-view-shot';

import { releaseLayerCapture, toFileUri } from '../capture';

jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(),
  releaseCapture: jest.fn(),
}));

describe('capture URIs', () => {
  const path = '/private/var/mobile/Containers/Data/Application/ABC/tmp/ReactNative/1F2E.png';

  it('turns view-shot iOS bare temp paths into file:// URIs (engine contract)', () => {
    expect(toFileUri(path)).toBe(`file://${path}`);
    expect(toFileUri('/tmp/with space.png')).toBe('file:///tmp/with%20space.png');
  });

  it('leaves URIs that already have a scheme alone', () => {
    expect(toFileUri('file:///tmp/a.png')).toBe('file:///tmp/a.png');
    expect(toFileUri('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  });

  it('releases the bare path view-shot expects', () => {
    releaseLayerCapture(toFileUri('/tmp/with space.png'));
    expect(releaseCapture).toHaveBeenCalledWith('/tmp/with space.png');
    releaseLayerCapture('data:image/png;base64,AAAA');
    expect(releaseCapture).toHaveBeenCalledTimes(1);
  });
});
