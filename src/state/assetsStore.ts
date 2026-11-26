import { create } from "zustand";
import { newId } from "@/domain/id";
import type { StorageProvider, StoredAsset } from "@/storage";

interface AssetsState {
  assets: StoredAsset[];
  ready: boolean;

  bootstrap(storage: StorageProvider): Promise<void>;
  addAsset(init: { name: string; mime: string; dataUrl: string }): Promise<StoredAsset>;
  removeAsset(id: string): Promise<void>;
  byId(id: string | null | undefined): StoredAsset | undefined;
}

let storageRef: StorageProvider | null = null;

export const useAssets = create<AssetsState>((set, get) => ({
  assets: [],
  ready: false,

  async bootstrap(storage) {
    storageRef = storage;
    set({ assets: await storage.listAssets(), ready: true });
  },

  async addAsset(init) {
    const asset: StoredAsset = {
      id: newId("asset"),
      name: init.name,
      mime: init.mime,
      dataUrl: init.dataUrl,
      createdAt: Date.now(),
    };
    set({ assets: [...get().assets, asset] });
    await storageRef?.saveAsset(asset);
    return asset;
  },

  async removeAsset(id) {
    set({ assets: get().assets.filter((a) => a.id !== id) });
    await storageRef?.removeAsset(id);
  },

  byId(id) {
    return get().assets.find((a) => a.id === id);
  },
}));
