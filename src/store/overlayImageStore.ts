import { create } from 'zustand';

import type { LayerImage, LayerImages } from '../overlay/layers';
import type { LayerId } from '../overlay/types';

type OverlayImageState = {
  /** Latest captured PNG per layer (not persisted: re-captured on launch). */
  images: LayerImages;
  setImage: (id: LayerId, image: LayerImage) => void;
};

export const useOverlayImageStore = create<OverlayImageState>()((set) => ({
  images: {},
  setImage: (id, image) => set((s) => ({ images: { ...s.images, [id]: image } })),
}));
