'use strict';

importScripts('./vendor/lame-1.2.1.min.js', './mp3-core.js');

const core = self.Mp3CompressorCore;

const errorMessage = error => String(error?.message || error || '音频编码失败，请检查文件后重试。');

self.addEventListener('message', (event) => {
  const data = event.data || {};
  const id = data.id;

  try {
    if (!core || typeof core.encodePcmToMp3Buffer !== 'function') {
      throw new Error('本地编码核心未能加载，请刷新页面后重试。');
    }
    if (!self.lamejs || typeof self.lamejs.Mp3Encoder !== 'function') {
      throw new Error('本地 lamejs 依赖未能加载，请刷新页面后重试。');
    }

    const leftPcm = new Int16Array(data.leftBuffer);
    const rightPcm = data.rightBuffer ? new Int16Array(data.rightBuffer) : null;
    let lastPostedAt = 0;

    const mp3Bytes = core.encodePcmToMp3Buffer(self.lamejs, {
      channels: data.channels,
      kbps: data.kbps,
      leftPcm,
      rightPcm,
      sampleRate: data.sampleRate,
      onProgress: (progress) => {
        const now = Date.now();
        if (progress >= 1 || now - lastPostedAt >= 50) {
          lastPostedAt = now;
          self.postMessage({
            id,
            progress,
            type: 'progress',
          });
        }
      },
    });

    self.postMessage(
      {
        id,
        mp3Buffer: mp3Bytes.buffer,
        type: 'result',
      },
      [mp3Bytes.buffer],
    );
  } catch (error) {
    self.postMessage({
      id,
      message: errorMessage(error),
      type: 'error',
    });
  }
});
