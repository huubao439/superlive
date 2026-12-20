import { create } from 'zustand';

import type { BoardState } from '../engine';
import type { LayerImage, LayerImages } from '../overlay/layers';
import { sameBoard } from '../overlay/otsv';

type OverlayImageState = {
  /** Latest captured PNG per overlay id (not persisted: re-captured on launch). */
  images: LayerImages;
  /** Last render error per overlay id (HTML overlays), shown in the editor. */
  errors: Record<string, string | undefined>;
  setImage: (id: string, image: LayerImage) => void;
  setError: (id: string, error: string | undefined) => void;
  /** Live state of engine-drawn scoreboards (OTSV), per item id. */
  boards: Record<string, BoardState | undefined>;
  setBoard: (id: string, board: BoardState) => void;
};

export const useOverlayImageStore = create<OverlayImageState>()((set) => ({
  images: {},
  errors: {},
  boards: {},
  setBoard: (id, board) =>
    set((s) => (sameBoard(s.boards[id], board) ? s : { boards: { ...s.boards, [id]: board } })),
  setImage: (id, image) =>
    set((s) => ({
      images: { ...s.images, [id]: image },
      errors: { ...s.errors, [id]: undefined },
    })),
  setError: (id, error) => set((s) => ({ errors: { ...s.errors, [id]: error } })),
}));
