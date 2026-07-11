/**
 * Persisted user settings. Everything the user types (IP, port, stream name,
 * sample rate, …) is saved here so the app comes back exactly as they left it
 * across restarts. Persistence is best-effort: a storage failure never breaks
 * the UI, it just falls back to defaults.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { VBAN_DEFAULT_PORT } from '@parastud/react-native-vban';
import type { SendSource } from '../engine/VbanEngine';

const STORAGE_KEY = 'vban.settings.v1';

export interface PersistedSettings {
  // Receive
  rxPort: string;
  // Send
  txHost: string;
  txPort: string;
  streamName: string;
  sampleRate: number;
  channels: number;
  source: SendSource;
  // Behaviour
  autoReconnect: boolean;
  /** Auto-resume receiving on launch if it was on when the app was last closed. */
  rxWasOn: boolean;
  /** Auto-resume sending on launch if it was on when the app was last closed. */
  txWasOn: boolean;
}

export const DEFAULT_SETTINGS: PersistedSettings = {
  rxPort: String(VBAN_DEFAULT_PORT),
  txHost: '192.168.1.100',
  txPort: String(VBAN_DEFAULT_PORT),
  streamName: 'Stream1',
  sampleRate: 48000,
  channels: 2,
  source: 'mic',
  autoReconnect: true,
  rxWasOn: false,
  txWasOn: false,
};

/** Load saved settings, merged over defaults so new fields always have a value. */
export async function loadSettings(): Promise<PersistedSettings> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Persist settings. Fire-and-forget; failures are swallowed. */
export async function saveSettings(settings: PersistedSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // best-effort; ignore
  }
}
