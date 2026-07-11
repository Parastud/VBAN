import {
  NativeVbanReceiver,
  NativeVbanSender,
  VBAN_DEFAULT_PORT,
  VbanDataType,
  isNativeReceiverAvailable,
  isNativeSenderAvailable,
  type DiscoveredStream,
  type SendSource,
  type VbanStatsEvent,
} from '@parastud/react-native-vban';

export type { SendSource };

export interface RxConfig {
  port: number;
  streamNameFilter?: string;
}

export interface TxConfig {
  host: string;
  port: number;
  streamName: string;
  sampleRate: number;
  channels: number;
  dataType?: VbanDataType;
  source: SendSource;
}

export interface VbanState {
  receiving: boolean;
  sending: boolean;
  streams: DiscoveredStream[];
  rxLevel: number;
  txLevel: number;
  rxSampleRate: number;
  rxChannels: number;
  rxDropped: number;
  txSampleRate: number;
  txChannels: number;
  lastError: string | null;
}

export const DEFAULT_RX: RxConfig = { port: VBAN_DEFAULT_PORT };
export const DEFAULT_TX: TxConfig = {
  host: '192.168.1.100',
  port: VBAN_DEFAULT_PORT,
  streamName: 'Stream1',
  sampleRate: 48000,
  channels: 2,
  dataType: VbanDataType.Int16,
  source: 'mic',
};

export class VbanEngine {
  private nativeRx: NativeVbanReceiver | null = null;
  private nativeTx: NativeVbanSender | null = null;
  private nativeStreams = new Map<string, DiscoveredStream>();

  // Last-used configs, kept so we can transparently re-establish the stream
  // after a network switch without the caller having to remember them.
  private lastRxConfig: RxConfig | null = null;
  private lastTxConfig: TxConfig | null = null;

  private state: VbanState = {
    receiving: false,
    sending: false,
    streams: [],
    rxLevel: 0,
    txLevel: 0,
    rxSampleRate: 0,
    rxChannels: 0,
    rxDropped: 0,
    txSampleRate: 0,
    txChannels: 0,
    lastError: null,
  };

  getState(): VbanState {
    // Return a shallow copy so React sees a new reference.
    return { ...this.state, streams: Array.from(this.nativeStreams.values()) };
  }

  // --- Receive ---------------------------------------------------------------

  startReceive(config: RxConfig): void {
    this.lastRxConfig = config;
    if (this.nativeRx) return;
    if (!isNativeReceiverAvailable()) {
      this.state.lastError = 'RX: native receiver not available in this build';
      return;
    }

    const rx = new NativeVbanReceiver();
    this.nativeRx = rx;
    this.nativeStreams.clear();
    this.state.rxDropped = 0;

    rx.start(
      { port: config.port, streamNameFilter: config.streamNameFilter },
      (s: VbanStatsEvent) => {
        this.state.rxLevel = s.level;
        this.state.rxSampleRate = s.sampleRate;
        this.state.rxChannels = s.channels;
        this.state.rxDropped = s.dropped;
        const key = `${s.address}#${s.streamName}`;
        this.nativeStreams.set(key, {
          key,
          streamName: s.streamName,
          address: s.address,
          port: config.port,
          sampleRate: s.sampleRate,
          channels: s.channels,
          dataType: 1,
          level: s.level,
          packets: s.packets,
          dropped: s.dropped,
        });
      },
      (message) => {
        this.state.lastError = `RX: ${message}`;
      },
    ).catch((err: Error) => {
      this.state.lastError = `RX: ${err.message}`;
    });

    this.state.receiving = true;
    this.state.lastError = null;
  }

  stopReceive(): void {
    this.lastRxConfig = null;
    this.stopReceiveInternal();
  }

  /** Tear down the native receiver without forgetting the config (for reconnect). */
  private stopReceiveInternal(): void {
    void this.nativeRx?.stop();
    this.nativeRx = null;
    this.nativeStreams.clear();
    this.state.receiving = false;
    this.state.rxLevel = 0;
  }

  /** Volume control isn't wired to the native player yet; kept for API compat. */
  setVolume(_volume: number): void {
    // no-op
  }

  // --- Send ------------------------------------------------------------------

  async startSend(config: TxConfig): Promise<void> {
    this.lastTxConfig = config;
    if (this.nativeTx) return;
    if (!isNativeSenderAvailable()) {
      this.state.lastError = 'TX: native sender not available in this build';
      return;
    }

    const tx = new NativeVbanSender();
    this.nativeTx = tx;
    try {
      await tx.start(
        {
          host: config.host,
          port: config.port,
          streamName: config.streamName,
          sampleRate: config.sampleRate,
          channels: config.channels,
          source: config.source,
        },
        (level) => {
          this.state.txLevel = level;
          this.state.txSampleRate = config.sampleRate;
          this.state.txChannels = config.channels;
        },
        (message) => {
          this.state.lastError = `TX: ${message}`;
        },
      );
      this.state.sending = true;
      this.state.lastError = null;
    } catch (err) {
      await this.stopSend();
      this.state.lastError = `TX: ${(err as Error).message}`;
      throw err;
    }
  }

  async stopSend(): Promise<void> {
    this.lastTxConfig = null;
    await this.stopSendInternal();
  }

  /** Tear down the native sender without forgetting the config (for reconnect). */
  private async stopSendInternal(): Promise<void> {
    await this.nativeTx?.stop();
    this.nativeTx = null;
    this.state.sending = false;
    this.state.txLevel = 0;
  }

  // --- Reconnect -------------------------------------------------------------

  /** Whether anything is currently meant to be running. */
  get isActive(): boolean {
    return this.lastRxConfig !== null || this.lastTxConfig !== null;
  }

  /**
   * Re-establish whatever was running against the current network. Called after
   * a connectivity change (e.g. Wi-Fi switch) so the native sockets rebind to
   * the new interface. Restarts only the paths that were active.
   */
  async reconnect(): Promise<void> {
    const rx = this.lastRxConfig;
    const tx = this.lastTxConfig;

    if (rx) {
      this.stopReceiveInternal();
      this.startReceive(rx);
    }

    if (tx) {
      await this.stopSendInternal();
      try {
        await this.startSend(tx);
      } catch {
        // error already surfaced via state.lastError
      }
    }
  }

  async dispose(): Promise<void> {
    this.stopReceive();
    await this.stopSend();
  }
}
