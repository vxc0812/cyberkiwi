import { Capacitor } from '@capacitor/core';

export interface SecureValuePort {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** The platform's secure key-value port, or null on the web and when unavailable. */
export async function getSecureValuePort(): Promise<SecureValuePort | null> {
  if (!Capacitor.isNativePlatform()) return null;
  try {
    const { SecureStoragePlugin } = await import('capacitor-secure-storage-plugin');
    return {
      get: async (key) => (await SecureStoragePlugin.get({ key })).value ?? null,
      set: async (key, value) => {
        await SecureStoragePlugin.set({ key, value });
      },
      remove: async (key) => {
        await SecureStoragePlugin.remove({ key });
      },
    };
  } catch {
    return null;
  }
}
