import { create } from 'zustand';

interface PendingPhotoState {
  requestId: string | null;
  uri: string | null;
  set: (requestId: string, uri: string) => void;
  clear: () => void;
}

export const usePendingPhoto = create<PendingPhotoState>((set) => ({
  requestId: null,
  uri: null,
  set: (requestId, uri) => set({ requestId, uri }),
  clear: () => set({ requestId: null, uri: null }),
}));
