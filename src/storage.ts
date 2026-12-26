import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Small values kept on the phone: encrypted on Android and iOS, localStorage on the web. */
export async function load(key: string): Promise<string | null> {
  try {
    return Platform.OS === 'web' ? localStorage.getItem(key) : await SecureStore.getItemAsync(key);
  } catch {
    return null; // Unreadable storage must not stop the app opening; the person signs in again.
  }
}

export async function save(key: string, value: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } else if (value === null) await SecureStore.deleteItemAsync(key);
    else await SecureStore.setItemAsync(key, value);
  } catch (error) {
    console.warn(`Could not save ${key}`, error);
  }
}

// Some iPhones refuse to keep more than about 2048 bytes in one place, and a sign-in is longer than that.
const PART = 1800;

export async function loadLong(key: string): Promise<string | null> {
  if (Platform.OS === 'web') return load(key);
  const count = Number(await load(key));
  if (!count) return null;
  const parts = await Promise.all(Array.from({ length: count }, (_, i) => load(`${key}.${i}`)));
  return parts.some((p) => p === null) ? null : parts.join('');
}

export async function saveLong(key: string, value: string | null): Promise<void> {
  if (Platform.OS === 'web') return save(key, value);
  const before = Number(await load(key));
  const parts = value?.match(new RegExp(`[^]{1,${PART}}`, 'g')) ?? [];
  await Promise.all(parts.map((part, i) => save(`${key}.${i}`, part)));
  // The count goes last, so a half-written sign-in is never used with the wrong length.
  await save(key, parts.length ? String(parts.length) : null);
  await Promise.all(Array.from({ length: Math.max(0, before - parts.length) }, (_, i) => save(`${key}.${parts.length + i}`, null)));
}
