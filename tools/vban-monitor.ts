/**
 * VBAN monitor — a PC-side debugging tool.
 *
 * Binds a UDP port and prints a summary of every VBAN audio packet it receives,
 * using the app's own codec. Use it to confirm the phone is sending valid VBAN
 * (correct stream name, sample rate, channels, data type) before wiring up
 * Voicemeeter.
 *
 * Run:  npx tsx tools/vban-monitor.ts [port]
 * Note: if Voicemeeter's VBAN is already listening on this port, stop its
 *       incoming stream first (only one app can own the port reliably).
 */

import dgram from 'node:dgram';

import { VBAN_DEFAULT_PORT, VbanCodec, VbanDataType, VbanProtocol } from '../src/vban/constants';
import { decodeHeader } from '../src/vban/packet';
import { peakLevel, pcmToFloat32 } from '../src/vban/pcm';
import { DATA_TYPE_SIZE, VBAN_HEADER_SIZE } from '../src/vban/constants';

const port = Number(process.argv[2]) || VBAN_DEFAULT_PORT;
const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });

const seen = new Map<string, { packets: number; lastFrame: number; dropped: number }>();
let lastLogAt = 0;

socket.on('message', (msg, rinfo) => {
  const bytes = new Uint8Array(msg.buffer, msg.byteOffset, msg.byteLength);
  let header;
  try {
    header = decodeHeader(bytes, 0);
  } catch {
    return; // not VBAN
  }
  if (header.protocol !== VbanProtocol.Audio || header.codec !== VbanCodec.PCM) return;

  const key = `${rinfo.address}#${header.streamName}`;
  const prev = seen.get(key) ?? { packets: 0, lastFrame: header.frameCount - 1, dropped: 0 };
  const gap = header.frameCount - prev.lastFrame - 1;
  const state = {
    packets: prev.packets + 1,
    lastFrame: header.frameCount,
    dropped: prev.dropped + (gap > 0 && gap < 1000 ? gap : 0),
  };
  seen.set(key, state);

  // Throttle logging to ~5/sec so we don't flood the console.
  const now = Date.now();
  if (now - lastLogAt < 200) return;
  lastLogAt = now;

  const sampleSize = DATA_TYPE_SIZE[header.dataType];
  const payload = bytes.subarray(VBAN_HEADER_SIZE, VBAN_HEADER_SIZE + header.samplesPerFrame * header.channels * sampleSize);
  const level = payload.length ? peakLevel(pcmToFloat32(payload, header.dataType)) : 0;
  const bars = '█'.repeat(Math.round(level * 20)).padEnd(20, '·');

  console.log(
    `[${rinfo.address}] "${header.streamName}" ` +
      `${header.sampleRate}Hz ${header.channels}ch ${VbanDataType[header.dataType]} ` +
      `| ${header.samplesPerFrame} smp/pkt | #${header.frameCount} ` +
      `| pkts ${state.packets} drop ${state.dropped} | ${bars} ${(level * 100).toFixed(0)}%`,
  );
});

socket.on('error', (err) => {
  console.error('Socket error:', err.message);
  socket.close();
});

socket.on('listening', () => {
  const a = socket.address();
  console.log(`VBAN monitor listening on ${a.address}:${a.port}`);
  console.log('Point the phone app\'s "Destination IP" at THIS PC\'s LAN IP, same port.');
  console.log('Waiting for packets…\n');
});

socket.bind(port);
