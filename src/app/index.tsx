import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Network from 'expo-network';

import { isDeviceCaptureSupported, VBAN_DEFAULT_PORT } from '@parastud/react-native-vban';

import { LevelMeter } from '../components/LevelMeter';
import { useVbanEngine } from '../hooks/useVbanEngine';
import { useSettings } from '../hooks/useSettings';
import type { SendSource } from '../engine/VbanEngine';

const SAMPLE_RATES = [44100, 48000, 96000];

export default function Index() {
  const {
    state,
    networkEpoch,
    startReceive,
    stopReceive,
    startSend,
    stopSend,
    setAutoReconnect,
  } = useVbanEngine();

  const { settings, loaded, patch } = useSettings();
  const {
    rxPort,
    txHost,
    txPort,
    streamName,
    sampleRate,
    channels,
    source,
    autoReconnect,
  } = settings;

  // This device's own LAN IP (what to point Voicemeeter at when receiving).
  // Re-fetched whenever the network changes so it stays accurate after a switch.
  const [myIp, setMyIp] = useState<string | null>(null);
  useEffect(() => {
    Network.getIpAddressAsync()
      .then(setMyIp)
      .catch(() => setMyIp(null));
  }, [networkEpoch]);

  const [sendBusy, setSendBusy] = useState(false);

  const deviceAudioSupported = isDeviceCaptureSupported();

  // Keep the engine's auto-reconnect gate in sync with the saved preference.
  useEffect(() => {
    setAutoReconnect(autoReconnect);
  }, [autoReconnect, setAutoReconnect]);

  const doStartReceive = () =>
    startReceive({ port: parseInt(rxPort, 10) || VBAN_DEFAULT_PORT });

  const doStartSend = () =>
    startSend({
      host: txHost.trim(),
      port: parseInt(txPort, 10) || VBAN_DEFAULT_PORT,
      streamName: streamName.slice(0, 16),
      sampleRate,
      channels,
      source,
    });

  // Auto-resume on launch: restore whatever was running when the app was last
  // closed. Receiving resumes freely (inbound only). Sending resumes only for
  // the mic source — device-audio capture needs an intrusive per-launch
  // screen-capture consent that must not fire unattended.
  const resumedRef = useRef(false);
  useEffect(() => {
    if (!loaded || resumedRef.current) return;
    resumedRef.current = true;
    if (settings.rxWasOn) doStartReceive();
    if (settings.txWasOn && settings.source === 'mic') {
      setSendBusy(true);
      doStartSend()
        .catch(() => {})
        .finally(() => setSendBusy(false));
    }
    // Run once after settings load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  const toggleReceive = () => {
    if (state.receiving) {
      stopReceive();
      patch({ rxWasOn: false });
    } else {
      doStartReceive();
      patch({ rxWasOn: true });
    }
  };

  const toggleSend = async () => {
    if (state.sending) {
      await stopSend();
      patch({ txWasOn: false });
      return;
    }
    setSendBusy(true);
    try {
      await doStartSend();
      patch({ txWasOn: true });
    } catch {
      // error surfaced via state.lastError
    } finally {
      setSendBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>VBAN</Text>
        <Text style={styles.subtitle}>Audio over IP · UDP · no server</Text>

        <View style={styles.toggleRow}>
          <View style={styles.flex1}>
            <Text style={styles.toggleLabel}>Auto-reconnect</Text>
            <Text style={styles.toggleHint}>
              Re-establish streams automatically when the network changes.
            </Text>
          </View>
          <Switch
            value={autoReconnect}
            onValueChange={(v) => patch({ autoReconnect: v })}
            trackColor={{ false: '#3a3a3c', true: '#0a84ff' }}
            thumbColor="#fff"
          />
        </View>

        {state.lastError ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{state.lastError}</Text>
          </View>
        ) : null}

        {/* ---------------- RECEIVE ---------------- */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Receive</Text>
            <View style={[styles.dot, state.receiving && styles.dotOn]} />
          </View>
          <Text style={styles.hint}>
            Point Voicemeeter's VBAN outgoing stream at this phone's IP on this port.
          </Text>

          <View style={styles.ipBox}>
            <Text style={styles.ipLabel}>THIS DEVICE&apos;S IP</Text>
            <Text style={styles.ipValue} selectable>
              {myIp ?? 'Unavailable (check Wi-Fi)'}
            </Text>
          </View>

          <Field label="Listen port">
            <TextInput
              style={styles.input}
              value={rxPort}
              onChangeText={(v) => patch({ rxPort: v })}
              keyboardType="number-pad"
              editable={!state.receiving}
              placeholderTextColor="#6e6e73"
            />
          </Field>

          <Pressable
            style={[styles.button, state.receiving ? styles.buttonStop : styles.buttonGo]}
            onPress={toggleReceive}
          >
            <Text style={styles.buttonText}>
              {state.receiving ? 'Stop Receiving' : 'Start Receiving'}
            </Text>
          </Pressable>

          {state.receiving ? (
            <>
              <View style={styles.meterRow}>
                <Text style={styles.meterLabel}>IN</Text>
                <View style={styles.meterFlex}>
                  <LevelMeter level={state.rxLevel} />
                </View>
              </View>
              <Text style={styles.stat}>
                {state.rxSampleRate
                  ? `${state.rxSampleRate} Hz · ${state.rxChannels} ch · ${state.rxDropped} dropped`
                  : 'Waiting for packets…'}
              </Text>

              {state.streams.length > 0 ? (
                <View style={styles.streamList}>
                  <Text style={styles.streamHeader}>Incoming streams</Text>
                  {state.streams.map((s) => (
                    <View key={s.key} style={styles.streamRow}>
                      <Text style={styles.streamName}>{s.streamName || '(unnamed)'}</Text>
                      <Text style={styles.streamMeta}>
                        {s.address} · {s.sampleRate}Hz · {s.channels}ch
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : null}
        </View>

        {/* ---------------- SEND ---------------- */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Send (Microphone)</Text>
            <View style={[styles.dot, state.sending && styles.dotOn]} />
          </View>
          <Text style={styles.hint}>
            Stream the phone&apos;s mic or its own playback audio to the PC. In
            Voicemeeter, add a VBAN incoming stream with the matching name.
          </Text>

          <Field label="Audio source">
            <View style={styles.segment}>
              {([
                { key: 'mic', label: 'Microphone' },
                { key: 'device', label: 'Device audio' },
              ] as const).map((opt) => {
                const disabled =
                  state.sending || (opt.key === 'device' && !deviceAudioSupported);
                return (
                  <Pressable
                    key={opt.key}
                    disabled={disabled}
                    onPress={() => patch({ source: opt.key })}
                    style={[
                      styles.segItem,
                      source === opt.key && styles.segItemOn,
                      disabled && opt.key === 'device' && styles.segItemDisabled,
                    ]}
                  >
                    <Text style={[styles.segText, source === opt.key && styles.segTextOn]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Field>
          {source === 'device' ? (
            <Text style={styles.note}>
              Device audio uses screen-capture; Android will ask for permission and
              show a capture indicator. Some apps (e.g. DRM-protected) can opt out
              of being captured.
            </Text>
          ) : null}

          <Field label="Destination IP (PC)">
            <TextInput
              style={styles.input}
              value={txHost}
              onChangeText={(v) => patch({ txHost: v })}
              keyboardType="numbers-and-punctuation"
              autoCapitalize="none"
              editable={!state.sending}
              placeholder="192.168.1.100"
              placeholderTextColor="#6e6e73"
            />
          </Field>

          <View style={styles.row}>
            <Field label="Port" style={styles.flex1}>
              <TextInput
                style={styles.input}
                value={txPort}
                onChangeText={(v) => patch({ txPort: v })}
                keyboardType="number-pad"
                editable={!state.sending}
                placeholderTextColor="#6e6e73"
              />
            </Field>
            <View style={styles.gap} />
            <Field label="Stream name" style={styles.flex1}>
              <TextInput
                style={styles.input}
                value={streamName}
                onChangeText={(v) => patch({ streamName: v })}
                maxLength={16}
                autoCapitalize="none"
                editable={!state.sending}
                placeholderTextColor="#6e6e73"
              />
            </Field>
          </View>

          <Field label="Sample rate">
            <View style={styles.segment}>
              {SAMPLE_RATES.map((sr) => (
                <Pressable
                  key={sr}
                  disabled={state.sending}
                  onPress={() => patch({ sampleRate: sr })}
                  style={[styles.segItem, sampleRate === sr && styles.segItemOn]}
                >
                  <Text style={[styles.segText, sampleRate === sr && styles.segTextOn]}>
                    {sr / 1000}k
                  </Text>
                </Pressable>
              ))}
            </View>
          </Field>

          <Field label="Channels">
            <View style={styles.segment}>
              {[1, 2].map((ch) => (
                <Pressable
                  key={ch}
                  disabled={state.sending}
                  onPress={() => patch({ channels: ch })}
                  style={[styles.segItem, channels === ch && styles.segItemOn]}
                >
                  <Text style={[styles.segText, channels === ch && styles.segTextOn]}>
                    {ch === 1 ? 'Mono' : 'Stereo'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </Field>

          <Pressable
            style={[
              styles.button,
              state.sending ? styles.buttonStop : styles.buttonGo,
              sendBusy && styles.buttonBusy,
            ]}
            onPress={toggleSend}
            disabled={sendBusy}
          >
            <Text style={styles.buttonText}>
              {sendBusy ? 'Starting…' : state.sending ? 'Stop Sending' : 'Start Sending'}
            </Text>
          </Pressable>

          {state.sending ? (
            <>
              <View style={styles.meterRow}>
                <Text style={styles.meterLabel}>{source === 'device' ? 'DEV' : 'MIC'}</Text>
                <View style={styles.meterFlex}>
                  <LevelMeter level={state.txLevel} />
                </View>
              </View>
              <Text style={styles.stat}>
                {state.txSampleRate
                  ? `${state.txSampleRate} Hz · ${state.txChannels} ch → ${txHost}`
                  : 'Starting mic…'}
              </Text>
            </>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({
  label,
  children,
  style,
}: {
  label: string;
  children: React.ReactNode;
  style?: object;
}) {
  return (
    <View style={[styles.field, style]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  content: { padding: 16, paddingBottom: 48 },
  title: { color: '#fff', fontSize: 34, fontWeight: '800', letterSpacing: 2 },
  subtitle: { color: '#8e8e93', fontSize: 13, marginBottom: 16 },

  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1c1c1e',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 16,
    gap: 12,
  },
  toggleLabel: { color: '#fff', fontSize: 15, fontWeight: '600' },
  toggleHint: { color: '#8e8e93', fontSize: 11, marginTop: 2 },

  errorBanner: {
    backgroundColor: '#3a1512',
    borderColor: '#ff453a',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { color: '#ff6961', fontSize: 13 },

  card: {
    backgroundColor: '#1c1c1e',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: { color: '#fff', fontSize: 20, fontWeight: '700' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#48484a' },
  dotOn: { backgroundColor: '#30d158' },
  hint: { color: '#8e8e93', fontSize: 12, marginTop: 4, marginBottom: 12 },

  field: { marginBottom: 12 },
  fieldLabel: { color: '#aeaeb2', fontSize: 12, marginBottom: 6, textTransform: 'uppercase' },
  input: {
    backgroundColor: '#2c2c2e',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    color: '#fff',
    fontSize: 16,
  },
  row: { flexDirection: 'row' },
  flex1: { flex: 1 },
  gap: { width: 12 },

  segment: {
    flexDirection: 'row',
    backgroundColor: '#2c2c2e',
    borderRadius: 10,
    padding: 3,
  },
  segItem: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  segItemOn: { backgroundColor: '#0a84ff' },
  segItemDisabled: { opacity: 0.4 },
  segText: { color: '#aeaeb2', fontSize: 14, fontWeight: '600' },
  segTextOn: { color: '#fff' },
  note: { color: '#ffd60a', fontSize: 11, marginTop: 8, lineHeight: 15 },

  ipBox: {
    backgroundColor: '#0a2a1a',
    borderColor: '#30d158',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  ipLabel: { color: '#8e8e93', fontSize: 10, fontWeight: '700', marginBottom: 2 },
  ipValue: { color: '#30d158', fontSize: 18, fontWeight: '700' },

  button: { borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 4 },
  buttonGo: { backgroundColor: '#0a84ff' },
  buttonStop: { backgroundColor: '#ff453a' },
  buttonBusy: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  meterRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 },
  meterLabel: { color: '#8e8e93', fontSize: 11, width: 34, fontWeight: '700' },
  meterFlex: { flex: 1 },
  stat: { color: '#8e8e93', fontSize: 12, marginTop: 8 },

  streamList: { marginTop: 16, borderTopColor: '#3a3a3c', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12 },
  streamHeader: { color: '#aeaeb2', fontSize: 12, textTransform: 'uppercase', marginBottom: 8 },
  streamRow: { paddingVertical: 6 },
  streamName: { color: '#fff', fontSize: 15, fontWeight: '600' },
  streamMeta: { color: '#8e8e93', fontSize: 12 },
});
