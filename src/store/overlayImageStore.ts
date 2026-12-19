import { create } from 'zustand';

import type { LayerImage, LayerImages } from '../overlay/layers';

type OverlayImageState = {
  /** Latest captured PNG per overlay id (not persisted: re-captured on launch). */
  images: LayerImages;
  /** Last render error per overlay id (HTML overlays), shown in the editor. */
  errors: Record<string, string | undefined>;
  setImage: (id: string, image: LayerImage) => void;
  setError: (id: string, error: string | undefined) => void;
};

export const useOverlayImageStore = create<OverlayImageState>()((set) => ({
  images: {},
  errors: {},
  setImage: (id, image) =>
    set((s) => ({
      images: { ...s.images, [id]: image },
      errors: { ...s.errors, [id]: undefined },
    })),
  setError: (id, error) => set((s) => ({ errors: { ...s.errors, [id]: error } })),
}));
