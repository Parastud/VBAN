import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';

import {
  VbanEngine,
  type RxConfig,
  type TxConfig,
  type VbanState,
} from '../engine/VbanEngine';

/** Wait this long after a connectivity change before reconnecting, so the new
 *  interface has time to acquire an IP and settle. */
const RECONNECT_DEBOUNCE_MS = 1500;

/**
 * React binding for the VBAN engine. Owns a single engine instance for the
 * component's lifetime, polls its state for live meters/stream discovery, and
 * exposes stable action callbacks.
 *
 * Also watches the network: when connectivity is (re)gained after a switch —
 * e.g. moving between Wi-Fi networks or Wi-Fi⇄cellular — it transparently
 * re-establishes whatever was streaming so the sockets rebind to the new
 * interface. Gated by `autoReconnect`.
 */
export function useVbanEngine() {
  const engineRef = useRef<VbanEngine | null>(null);
  if (engineRef.current === null) engineRef.current = new VbanEngine();
  const engine = engineRef.current;

  const [state, setState] = useState<VbanState>(() => engine.getState());
  // Bumped on every connectivity change so consumers (e.g. "my IP") can refresh.
  const [networkEpoch, setNetworkEpoch] = useState(0);

  const autoReconnectRef = useRef(true);
  const setAutoReconnect = useCallback((enabled: boolean) => {
    autoReconnectRef.current = enabled;
  }, []);

  useEffect(() => {
    const id = setInterval(() => setState(engine.getState()), 100);
    return () => {
      clearInterval(id);
      void engine.dispose();
    };
  }, [engine]);

  // --- Auto-reconnect on network change --------------------------------------
  // A socket rebind is only needed when this device's IP actually changes
  // (Wi-Fi switch, Wi-Fi⇄cellular, DHCP renewal). We watch for that specific
  // event rather than reconnecting on every network blip or app resume, so a
  // healthy stream is never needlessly interrupted.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lastIp: string | null = null;
    let disposed = false;

    const scheduleReconnect = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        if (autoReconnectRef.current && engine.isActive) {
          void engine.reconnect();
        }
      }, RECONNECT_DEBOUNCE_MS);
    };

    const checkIp = async () => {
      let ip: string | null = null;
      try {
        ip = await Network.getIpAddressAsync();
      } catch {
        ip = null;
      }
      if (disposed) return;
      // Only act on a real change to a known IP; the first read just primes it.
      if (ip && lastIp && ip !== lastIp) scheduleReconnect();
      lastIp = ip;
    };

    const sub = Network.addNetworkStateListener(() => {
      setNetworkEpoch((n) => n + 1); // let the UI refresh "this device's IP"
      void checkIp();
    });

    // Android may move us to a different AP while backgrounded without the
    // listener firing; re-check the IP whenever the app returns to foreground.
    const appSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void checkIp();
    });

    void checkIp(); // prime lastIp

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      sub.remove();
      appSub.remove();
    };
  }, [engine]);

  const startReceive = useCallback((config: RxConfig) => engine.startReceive(config), [engine]);
  const stopReceive = useCallback(() => engine.stopReceive(), [engine]);
  const startSend = useCallback((config: TxConfig) => engine.startSend(config), [engine]);
  const stopSend = useCallback(() => engine.stopSend(), [engine]);
  const setVolume = useCallback((v: number) => engine.setVolume(v), [engine]);
  const reconnect = useCallback(() => engine.reconnect(), [engine]);

  return useMemo(
    () => ({
      state,
      networkEpoch,
      startReceive,
      stopReceive,
      startSend,
      stopSend,
      setVolume,
      setAutoReconnect,
      reconnect,
    }),
    [
      state,
      networkEpoch,
      startReceive,
      stopReceive,
      startSend,
      stopSend,
      setVolume,
      setAutoReconnect,
      reconnect,
    ],
  );
}
