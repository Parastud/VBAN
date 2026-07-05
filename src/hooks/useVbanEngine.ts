import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  VbanEngine,
  type RxConfig,
  type TxConfig,
  type VbanState,
} from '../engine/VbanEngine';

/**
 * React binding for the VBAN engine. Owns a single engine instance for the
 * component's lifetime, polls its state for live meters/stream discovery, and
 * exposes stable action callbacks.
 */
export function useVbanEngine() {
  const engineRef = useRef<VbanEngine | null>(null);
  if (engineRef.current === null) engineRef.current = new VbanEngine();
  const engine = engineRef.current;

  const [state, setState] = useState<VbanState>(() => engine.getState());

  useEffect(() => {
    const id = setInterval(() => setState(engine.getState()), 100);
    return () => {
      clearInterval(id);
      void engine.dispose();
    };
  }, [engine]);

  const startReceive = useCallback((config: RxConfig) => engine.startReceive(config), [engine]);
  const stopReceive = useCallback(() => engine.stopReceive(), [engine]);
  const startSend = useCallback((config: TxConfig) => engine.startSend(config), [engine]);
  const stopSend = useCallback(() => engine.stopSend(), [engine]);
  const setVolume = useCallback((v: number) => engine.setVolume(v), [engine]);

  return useMemo(
    () => ({ state, startReceive, stopReceive, startSend, stopSend, setVolume }),
    [state, startReceive, stopReceive, startSend, stopSend, setVolume],
  );
}
