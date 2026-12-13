'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const core = require('../tools/20261213_mp3-compressor/mp3-core.js');

const loadLameApi = () => {
  const lamePath = path.join(
    __dirname,
    '../tools/20261213_mp3-compressor/vendor/lame-1.2.1.min.js',
  );
  const context = vm.createContext({
    Float32Array,
    Int8Array,
    Int16Array,
    Int32Array,
    Math,
    Uint8Array,
  });
  vm.runInContext(fs.readFileSync(lamePath, 'utf8'), context);
  return context.lamejs;
};

test('resolveEncodingParams clamps channels, sample rate, and MPEG-2 bitrates', () => {
  assert.deepEqual(
    core.resolveEncodingParams(
      { channels: 6, sampleRate: 96000 },
      { channels: 'auto', kbps: 128, sampleRate: 'auto' },
    ),
    {
      targetChannels: 2,
      targetKbps: 128,
      targetSampleRate: 48000,
    },
  );

  assert.deepEqual(
    core.resolveEncodingParams(
      { channels: 2, sampleRate: 44100 },
      { channels: '1', kbps: 256, sampleRate: '22050' },
    ),
    {
      targetChannels: 1,
      targetKbps: 160,
      targetSampleRate: 22050,
    },
  );

  assert.equal(core.nearestMpegSampleRate(88200), 44100);
  assert.equal(core.nearestMpegSampleRate(23500), 24000);
});

test('buildOutputFilename substitutes kbps token and strips unsafe path characters', () => {
  assert.equal(
    core.buildOutputFilename('meeting-record.mp3', '_{kbps}k', 64),
    'meeting-record_64k.mp3',
  );
  assert.equal(
    core.buildOutputFilename('voice/demo:01?.wav', '_out*<>', 128),
    'voice_demo_01__out___.mp3',
  );
});

test('floatTo16BitPCM clamps out-of-range and NaN samples safely', () => {
  const input = new Float32Array([-1.5, -1, 0, 1, 1.8, Number.NaN]);
  const pcm = core.floatTo16BitPCM(input);
  assert.deepEqual([...pcm], [-32768, -32768, 0, 32767, 32767, 0]);
});

test('estimateCompressedBytes and calculateSizeChange reflect bitrate changes', () => {
  const est128 = core.estimateCompressedBytes(60, 128);
  const est64 = core.estimateCompressedBytes(60, 64);
  assert.ok(est128 > est64);

  const change = core.calculateSizeChange(1000000, 400000);
  assert.equal(change.shrunk, true);
  assert.equal(change.diffBytes, 600000);
  assert.equal(Math.round(change.percent), 60);
});

test('sniffAudioHeaderBuffer detects WAV fmt header accurately', () => {
  const buffer = new ArrayBuffer(44);
  const view = new DataView(buffer);
  const writeAscii = (offset, text) => {
    for (let i = 0; i < text.length; i += 1) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };
  writeAscii(0, 'RIFF');
  view.setUint32(4, 36, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, 24000, true); // 24kHz
  writeAscii(36, 'data');
  view.setUint32(40, 0, true);

  assert.deepEqual(core.sniffAudioHeaderBuffer(buffer), {
    channels: 1,
    format: 'wav',
    headerBitrateKbps: null,
    sampleRate: 24000,
  });
});

test('encodePcmToMp3Buffer compresses 320 kbps audio down to smaller 128k and 64k MP3s', () => {
  const lameApi = loadLameApi();
  const { leftPcm, rightPcm, sampleRate } = core.synthesizeDemoPcm(44100, 1.5);

  let lastProgress = 0;
  const mp3High = core.encodePcmToMp3Buffer(lameApi, {
    channels: 2,
    kbps: 320,
    leftPcm,
    onProgress: (p) => { lastProgress = p; },
    rightPcm,
    sampleRate,
  });
  assert.equal(lastProgress, 1);

  const mp3Standard = core.encodePcmToMp3Buffer(lameApi, {
    channels: 2,
    kbps: 128,
    leftPcm,
    rightPcm,
    sampleRate,
  });

  const mp3Voice = core.encodePcmToMp3Buffer(lameApi, {
    channels: 1,
    kbps: 64,
    leftPcm,
    sampleRate,
  });

  assert.ok(mp3High.byteLength > mp3Standard.byteLength * 2, '128 kbps should be less than half of 320 kbps');
  assert.ok(mp3Standard.byteLength > mp3Voice.byteLength * 1.8, '64 kbps mono should be ~half of 128 kbps');

  // Verify header sniffer parses generated MP3 and skips synthetic ID3v2 header
  const id3Header = new Uint8Array([
    0x49, 0x44, 0x33, 0x03, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x04,
    0x00, 0x00, 0x00, 0x00,
  ]);
  const withId3 = core.mergeByteChunks([id3Header, mp3Voice]);
  const sniffed = core.sniffAudioHeaderBuffer(withId3.buffer);
  assert.deepEqual(sniffed, {
    channels: 1,
    format: 'mp3',
    headerBitrateKbps: 64,
    sampleRate: 44100,
  });
});
