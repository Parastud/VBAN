import { useCallback, useEffect, useRef, useState } from 'react';

import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type PersistedSettings,
} from '../storage/settings';

/** Debounce disk writes so rapid edits (typing an IP) don't thrash storage. */
const SAVE_DEBOUNCE_MS = 400;

/**
 * Loads persisted settings once on mount and exposes an immediate in-memory
 * value plus a `patch` updater that persists (debounced) in the background.
 * `loaded` is false until the first read completes, so the UI can avoid
 * flashing defaults over saved values.
 */
export function useSettings() {
  const [settings, setSettings] = useState<PersistedSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadSettings().then((s) => {
      if (cancelled) return;
      setSettings(s);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const patch = useCallback((p: Partial<PersistedSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...p };
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void saveSettings(next), SAVE_DEBOUNCE_MS);
      return next;
    });
  }, []);

  // Flush any pending write on unmount.
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );

  return { settings, loaded, patch };
}
