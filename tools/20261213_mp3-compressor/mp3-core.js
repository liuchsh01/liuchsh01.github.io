(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.Mp3CompressorCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';

  const VALID_MPEG_SAMPLE_RATES = Object.freeze([16000, 22050, 24000, 32000, 44100, 48000]);
  const MPEG1_BITRATES = Object.freeze([32, 48, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]);
  const MPEG2_BITRATES = Object.freeze([16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]);
  const ENCODE_BLOCK_SAMPLES = 1152 * 16;

  const PRESETS = Object.freeze([
    { id: 'high', label: '高品质 192k', kbps: 192, channels: 'auto', sampleRate: 'auto' },
    { id: 'standard', label: '标准 128k', kbps: 128, channels: 'auto', sampleRate: '44100' },
    { id: 'compact', label: '轻量 96k', kbps: 96, channels: 'auto', sampleRate: '44100' },
    { id: 'voice', label: '人声 64k', kbps: 64, channels: '1', sampleRate: '24000' },
    { id: 'extreme', label: '极限 32k', kbps: 32, channels: '1', sampleRate: '16000' },
  ]);

  const nearestMpegSampleRate = (sampleRate) => {
    const rate = Number(sampleRate);
    if (!Number.isFinite(rate) || rate <= 0) return 44100;
    if (rate === 88200 || rate === 176400) return 44100;
    if (rate >= 48000) return 48000;

    let best = 44100;
    let minDiff = Infinity;
    for (const candidate of VALID_MPEG_SAMPLE_RATES) {
      const diff = Math.abs(candidate - rate);
      if (diff < minDiff) {
        minDiff = diff;
        best = candidate;
      }
    }
    return best;
  };

  const clampBitrateForSampleRate = (kbps, sampleRate) => {
    const target = Number(kbps) || 128;
    const table = Number(sampleRate) >= 32000 ? MPEG1_BITRATES : MPEG2_BITRATES;
    let best = table[0];
    let minDiff = Infinity;
    for (const candidate of table) {
      const diff = Math.abs(candidate - target);
      if (diff < minDiff) {
        minDiff = diff;
        best = candidate;
      }
    }
    return best;
  };

  const resolveEncodingParams = (sourceMeta = {}, settings = {}) => {
    const sourceSampleRate = Number(sourceMeta.sampleRate) || 44100;
    const sourceChannels = Number(sourceMeta.channels) || 2;

    const requestedSr = settings.sampleRate === 'auto' || !settings.sampleRate
      ? sourceSampleRate
      : Number(settings.sampleRate);
    const targetSampleRate = nearestMpegSampleRate(requestedSr);

    const requestedCh = settings.channels === 'auto' || !settings.channels
      ? sourceChannels
      : Number(settings.channels);
    const targetChannels = Math.min(2, Math.max(1, Math.round(requestedCh) || 2));

    const targetKbps = clampBitrateForSampleRate(settings.kbps, targetSampleRate);
    return {
      targetChannels,
      targetKbps,
      targetSampleRate,
    };
  };

  const estimateCompressedBytes = (durationSeconds, targetKbps) => {
    const duration = Number(durationSeconds);
    const kbps = Number(targetKbps);
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(kbps) || kbps <= 0) {
      return null;
    }
    return Math.round(((kbps * 1000) / 8) * duration) + 1024;
  };

  const calculateSizeChange = (originalBytes, outputBytes) => {
    const orig = Number(originalBytes);
    const out = Number(outputBytes);
    if (!Number.isFinite(orig) || orig <= 0 || !Number.isFinite(out) || out < 0) {
      return { diffBytes: 0, percent: 0, shrunk: false };
    }
    const diffBytes = orig - out;
    const percent = (diffBytes / orig) * 100;
    return {
      diffBytes,
      percent,
      shrunk: diffBytes >= 0,
    };
  };

  const formatBytes = (bytes) => {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value < 0) return '--';
    if (value < 1024) return `${Math.round(value)} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${(value / (1024 * 1024)).toFixed(2)} MB`;
  };

  const formatDuration = (seconds) => {
    const value = Number(seconds);
    if (!Number.isFinite(value) || value <= 0) return '--:--';
    const totalSeconds = Math.max(1, Math.round(value));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hours > 0) {
      return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const formatSampleRate = (sampleRate) => {
    const rate = Number(sampleRate);
    if (!Number.isFinite(rate) || rate <= 0) return '-- kHz';
    const khz = rate / 1000;
    return `${rate % 1000 === 0 ? khz.toFixed(0) : khz.toFixed(2).replace(/0$/, '')} kHz`;
  };

  const buildOutputFilename = (originalName, suffixTemplate, targetKbps) => {
    const safeOrig = String(originalName || 'audio').trim() || 'audio';
    const dotIndex = safeOrig.lastIndexOf('.');
    const baseName = dotIndex > 0 ? safeOrig.slice(0, dotIndex) : safeOrig;
    const rawSuffix = String(suffixTemplate ?? '_{kbps}k').replace(/\{kbps\}/gi, String(targetKbps || 128));
    const cleanBase = baseName.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_');
    const cleanSuffix = rawSuffix.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 40);
    return `${cleanBase}${cleanSuffix}.mp3`;
  };

  const matchPresetId = (settings = {}) => {
    const kbps = Number(settings.kbps);
    const channels = String(settings.channels || 'auto');
    const sampleRate = String(settings.sampleRate || 'auto');
    const found = PRESETS.find(
      preset => preset.kbps === kbps && preset.channels === channels && preset.sampleRate === sampleRate,
    );
    return found ? found.id : '';
  };

  const floatTo16BitPCM = (float32Array) => {
    const length = float32Array.length;
    const output = new Int16Array(length);
    for (let index = 0; index < length; index += 1) {
      const raw = float32Array[index];
      const sample = raw >= 1 ? 1 : (raw <= -1 ? -1 : (raw || 0));
      output[index] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
    }
    return output;
  };

  const sniffAudioHeaderBuffer = (arrayBuffer) => {
    if (!arrayBuffer || arrayBuffer.byteLength < 16) return null;
    const view = new DataView(arrayBuffer);
    const length = view.byteLength;

    // 1. RIFF / WAVE fmt chunk
    if (
      view.getUint8(0) === 0x52 && view.getUint8(1) === 0x49 &&
      view.getUint8(2) === 0x46 && view.getUint8(3) === 0x46 &&
      view.getUint8(8) === 0x57 && view.getUint8(9) === 0x41 &&
      view.getUint8(10) === 0x56 && view.getUint8(11) === 0x45
    ) {
      let offset = 12;
      while (offset + 8 <= length) {
        const id0 = view.getUint8(offset);
        const id1 = view.getUint8(offset + 1);
        const id2 = view.getUint8(offset + 2);
        const id3 = view.getUint8(offset + 3);
        const chunkSize = view.getUint32(offset + 4, true);
        if (id0 === 0x66 && id1 === 0x6d && id2 === 0x74 && id3 === 0x20 && offset + 16 <= length) {
          const channels = view.getUint16(offset + 10, true);
          const sampleRate = view.getUint32(offset + 12, true);
          if (channels >= 1 && sampleRate >= 8000) {
            return { channels, format: 'wav', headerBitrateKbps: null, sampleRate };
          }
        }
        offset += 8 + chunkSize + (chunkSize % 2);
      }
    }

    // 2. MP3 (skip optional ID3v2 tag)
    let startOffset = 0;
    if (
      view.getUint8(0) === 0x49 &&
      view.getUint8(1) === 0x44 &&
      view.getUint8(2) === 0x33 &&
      length >= 10
    ) {
      const flags = view.getUint8(5);
      const id3Size =
        ((view.getUint8(6) & 0x7f) << 21) |
        ((view.getUint8(7) & 0x7f) << 14) |
        ((view.getUint8(8) & 0x7f) << 7) |
        (view.getUint8(9) & 0x7f);
      startOffset = 10 + id3Size + (flags & 0x10 ? 10 : 0);
    }

    const srTable = {
      0: [11025, 12000, 8000],
      2: [22050, 24000, 16000],
      3: [44100, 48000, 32000],
    };
    const brMpeg1Layer3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
    const brMpeg2Layer3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];

    const limit = length - 4;
    for (let pos = Math.max(0, startOffset); pos < limit; pos += 1) {
      if (view.getUint8(pos) !== 0xff) continue;
      const b1 = view.getUint8(pos + 1);
      if ((b1 & 0xe0) !== 0xe0) continue;

      const version = (b1 >> 3) & 0x03;
      const layer = (b1 >> 1) & 0x03;
      if (version === 1 || layer !== 1) continue;

      const b2 = view.getUint8(pos + 2);
      const bitrateIndex = (b2 >> 4) & 0x0f;
      const srIndex = (b2 >> 2) & 0x03;
      const padding = (b2 >> 1) & 0x01;
      if (bitrateIndex === 0 || bitrateIndex === 15 || srIndex === 3) continue;

      const sampleRate = srTable[version][srIndex];
      const bitrate = version === 3 ? brMpeg1Layer3[bitrateIndex] : brMpeg2Layer3[bitrateIndex];
      if (!sampleRate || !bitrate) continue;

      const coeff = version === 3 ? 144 : 72;
      const frameLength = Math.floor((coeff * bitrate * 1000) / sampleRate) + padding;
      if (frameLength < 24) continue;

      if (pos + frameLength + 1 < length) {
        if (
          view.getUint8(pos + frameLength) !== 0xff ||
          (view.getUint8(pos + frameLength + 1) & 0xe0) !== 0xe0
        ) {
          continue;
        }
      }

      const b3 = view.getUint8(pos + 3);
      const channelMode = (b3 >> 6) & 0x03;
      return {
        channels: channelMode === 3 ? 1 : 2,
        format: 'mp3',
        headerBitrateKbps: bitrate,
        sampleRate,
      };
    }

    return null;
  };

  const mergeByteChunks = (chunks) => {
    let totalLength = 0;
    for (let index = 0; index < chunks.length; index += 1) {
      totalLength += chunks[index].byteLength;
    }
    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (let index = 0; index < chunks.length; index += 1) {
      merged.set(chunks[index], offset);
      offset += chunks[index].byteLength;
    }
    return merged;
  };

  const encodePcmToMp3Buffer = (lameApi, options) => {
    if (!lameApi || typeof lameApi.Mp3Encoder !== 'function') {
      throw new Error('本地 LAME 编码组件未能加载，请刷新页面后重试。');
    }
    const {
      channels,
      kbps,
      leftPcm,
      onProgress,
      rightPcm,
      sampleRate,
    } = options;

    if (!leftPcm || leftPcm.length === 0) {
      throw new Error('音频采样数据为空，无法编码。');
    }

    const encoder = new lameApi.Mp3Encoder(channels, sampleRate, kbps);
    const totalSamples = leftPcm.length;
    const chunks = [];

    for (let offset = 0; offset < totalSamples; offset += ENCODE_BLOCK_SAMPLES) {
      const end = Math.min(offset + ENCODE_BLOCK_SAMPLES, totalSamples);
      const leftChunk = leftPcm.subarray(offset, end);
      let encoded;
      if (channels === 2 && rightPcm) {
        const rightChunk = rightPcm.subarray(offset, end);
        encoded = encoder.encodeBuffer(leftChunk, rightChunk);
      } else {
        encoded = encoder.encodeBuffer(leftChunk);
      }
      if (encoded && encoded.length > 0) {
        chunks.push(new Uint8Array(encoded.buffer, encoded.byteOffset, encoded.byteLength));
      }
      if (typeof onProgress === 'function') {
        onProgress(Math.min(0.99, end / totalSamples));
      }
    }

    const tail = encoder.flush();
    if (tail && tail.length > 0) {
      chunks.push(new Uint8Array(tail.buffer, tail.byteOffset, tail.byteLength));
    }
    if (typeof onProgress === 'function') {
      onProgress(1);
    }
    return mergeByteChunks(chunks);
  };

  const synthesizeDemoPcm = (sampleRate = 44100, durationSeconds = 4.5) => {
    const totalSamples = Math.max(1, Math.floor(sampleRate * durationSeconds));
    const leftPcm = new Int16Array(totalSamples);
    const rightPcm = new Int16Array(totalSamples);

    const chords = [
      { start: 0, freqs: [261.63, 329.63, 392.0, 493.88, 587.33] },
      { start: durationSeconds / 2, freqs: [220.0, 261.63, 329.63, 392.0, 440.0] },
    ];
    const notes = [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 659.25, 440.0];

    for (let i = 0; i < totalSamples; i += 1) {
      const t = i / sampleRate;
      const chord = t < chords[1].start ? chords[0] : chords[1];
      const localT = t - chord.start;
      const env = Math.min(1, localT / 0.08) * Math.exp(-localT * 0.55);

      let padL = 0;
      let padR = 0;
      for (let k = 0; k < chord.freqs.length; k += 1) {
        const freq = chord.freqs[k];
        const pan = (k / (chord.freqs.length - 1)) * 0.7 + 0.15;
        const wave = Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t);
        padL += wave * (1 - pan);
        padR += wave * pan;
      }

      const noteIdx = Math.min(notes.length - 1, Math.floor(t / 0.5));
      const noteT = t - noteIdx * 0.5;
      const bellEnv = Math.min(1, noteT / 0.012) * Math.exp(-noteT * 5.2);
      const bell = Math.sin(2 * Math.PI * notes[noteIdx] * t) * bellEnv * 0.32;
      const bellPan = noteIdx % 2 === 0 ? 0.3 : 0.7;

      const fadeOut = t > durationSeconds - 0.35 ? Math.max(0, (durationSeconds - t) / 0.35) : 1;
      const sL = Math.max(-1, Math.min(1, (padL * env * 0.16 + bell * (1 - bellPan)) * fadeOut));
      const sR = Math.max(-1, Math.min(1, (padR * env * 0.16 + bell * bellPan) * fadeOut));

      leftPcm[i] = sL < 0 ? Math.round(sL * 0x8000) : Math.round(sL * 0x7fff);
      rightPcm[i] = sR < 0 ? Math.round(sR * 0x8000) : Math.round(sR * 0x7fff);
    }

    return { leftPcm, rightPcm, sampleRate };
  };

  return Object.freeze({
    ENCODE_BLOCK_SAMPLES,
    MPEG1_BITRATES,
    MPEG2_BITRATES,
    PRESETS,
    VALID_MPEG_SAMPLE_RATES,
    buildOutputFilename,
    calculateSizeChange,
    clampBitrateForSampleRate,
    encodePcmToMp3Buffer,
    estimateCompressedBytes,
    floatTo16BitPCM,
    formatBytes,
    formatDuration,
    formatSampleRate,
    matchPresetId,
    mergeByteChunks,
    nearestMpegSampleRate,
    resolveEncodingParams,
    sniffAudioHeaderBuffer,
    synthesizeDemoPcm,
  });
});
