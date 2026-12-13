(() => {
  'use strict';

  const core = window.Mp3CompressorCore;
  const MAX_FILES = 20;
  const MAX_FILE_SIZE = 150 * 1024 * 1024;
  const MAX_TOTAL_SIZE = 400 * 1024 * 1024;
  const ACCEPTED_EXTENSIONS = /\.(?:mp3|wav|flac|m4a|aac|ogg|opus|webm)$/i;

  const audioInput = document.getElementById('audioInput');
  const audioDropZone = document.getElementById('audioDropZone');
  const demoAudioButton = document.getElementById('demoAudioButton');
  const audioFileList = document.getElementById('audioFileList');
  const fileCount = document.getElementById('fileCount');
  const clearFilesButton = document.getElementById('clearFiles');

  const presetGroup = document.getElementById('presetGroup');
  const presetButtons = [...presetGroup.querySelectorAll('button[data-preset]')];
  const bitrateSelect = document.getElementById('bitrateSelect');
  const channelSelect = document.getElementById('channelSelect');
  const sampleRateSelect = document.getElementById('sampleRateSelect');
  const suffixInput = document.getElementById('suffixInput');

  const progressPanel = document.getElementById('progressPanel');
  const progressLabel = document.getElementById('progressLabel');
  const progressPercent = document.getElementById('progressPercent');
  const progressBar = document.getElementById('progressBar');

  const compressButton = document.getElementById('compressButton');
  const cancelButton = document.getElementById('cancelButton');
  const compressionStatus = document.getElementById('compressionStatus');

  const resultSummary = document.getElementById('resultSummary');
  const downloadAllButton = document.getElementById('downloadAll');
  const emptyState = document.getElementById('emptyState');
  const resultList = document.getElementById('resultList');

  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const OfflineContextClass = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const engineAvailable = Boolean(
    core &&
    window.lamejs &&
    typeof window.lamejs.Mp3Encoder === 'function' &&
    AudioContextClass &&
    OfflineContextClass,
  );

  let selectedFiles = [];
  let compressionResults = [];
  let isBusy = false;
  let cancelRequested = false;
  let activeWorker = null;
  let activeWorkerReject = null;
  let workerAvailable = typeof window.Worker === 'function' && window.location.protocol !== 'file:';
  let nextFileId = 1;
  let nextJobId = 1;

  const makeText = (tagName, className, value) => {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    element.textContent = value;
    return element;
  };

  const setStatus = (message, state = '') => {
    compressionStatus.textContent = message;
    compressionStatus.className = `status${state ? ` is-${state}` : ''}`;
  };

  const getCurrentSettings = () => ({
    channels: channelSelect.value,
    kbps: Number(bitrateSelect.value) || 128,
    sampleRate: sampleRateSelect.value,
    suffix: suffixInput.value,
  });

  const syncBitrateOptionsForSampleRate = () => {
    const srVal = sampleRateSelect.value;
    const isLowSampleRate = srVal !== 'auto' && Number(srVal) < 32000;
    [...bitrateSelect.options].forEach((option) => {
      option.disabled = isLowSampleRate && Number(option.value) > 160;
    });
    if (isLowSampleRate && Number(bitrateSelect.value) > 160) {
      bitrateSelect.value = '160';
    }
  };

  const syncPresetPressedState = () => {
    const activeId = core ? core.matchPresetId(getCurrentSettings()) : '';
    presetButtons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.preset === activeId));
    });
  };

  const getFileKey = file => `${file.name}\u0000${file.size}\u0000${file.lastModified}`;
  const isAcceptedAudio = file => file.type.startsWith('audio/') || ACCEPTED_EXTENSIONS.test(file.name);

  const probeAudioDuration = objectUrl => new Promise((resolve) => {
    const audio = new Audio();
    let settled = false;
    const finish = (duration) => {
      if (settled) return;
      settled = true;
      audio.removeAttribute('src');
      audio.load();
      resolve(Number.isFinite(duration) && duration > 0 ? duration : null);
    };
    const timer = window.setTimeout(() => finish(null), 3500);
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      window.clearTimeout(timer);
      finish(audio.duration);
    };
    audio.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    audio.src = objectUrl;
  });

  const sniffFileHeader = async (file) => {
    try {
      const sliceBuffer = await file.slice(0, 262144).arrayBuffer();
      return core.sniffAudioHeaderBuffer(sliceBuffer);
    } catch (error) {
      return null;
    }
  };

  const revokeResults = () => {
    compressionResults.forEach((result) => {
      if (result.url) URL.revokeObjectURL(result.url);
    });
    compressionResults = [];
  };

  const resetResults = () => {
    revokeResults();
    resultList.replaceChildren();
    resultList.hidden = true;
    emptyState.hidden = false;
    resultSummary.textContent = '0 项';
    downloadAllButton.disabled = true;
  };

  const invalidateResults = (message) => {
    if (!compressionResults.length) return;
    resetResults();
    setStatus(message);
  };

  const buildFileMetaText = (item) => {
    const parts = [core.formatBytes(item.file.size)];
    if (item.duration) parts.push(`时长 ${core.formatDuration(item.duration)}`);
    if (item.sampleRate) {
      parts.push(`${core.formatSampleRate(item.sampleRate)} · ${item.channels === 1 ? '单声道' : '立体声'}`);
    }
    if (item.duration) {
      const avgKbps = Math.round((item.file.size * 8) / item.duration / 1000);
      if (avgKbps > 0) parts.push(`约 ${avgKbps} kbps`);
    }
    return parts.join(' · ');
  };

  const buildEstimateInfo = (item, settings) => {
    const { targetChannels, targetKbps, targetSampleRate } = core.resolveEncodingParams(item, settings);
    const specText = `${targetKbps} kbps · ${core.formatSampleRate(targetSampleRate)} · ${targetChannels === 1 ? '单声道' : '立体声'}`;
    if (!item.duration) {
      return { text: `目标：${specText}`, warning: false };
    }
    const estBytes = core.estimateCompressedBytes(item.duration, targetKbps);
    if (!estBytes) {
      return { text: `目标：${specText}`, warning: false };
    }
    const change = core.calculateSizeChange(item.file.size, estBytes);
    if (estBytes >= item.file.size * 0.97) {
      return {
        text: `预计输出约 ${core.formatBytes(estBytes)}（目标码率接近或高于原均码率，建议调低码率）`,
        warning: true,
      };
    }
    return {
      text: `预计输出约 ${core.formatBytes(estBytes)}（预计减小约 ${Math.max(1, Math.round(change.percent))}% · ${specText}）`,
      warning: false,
    };
  };

  const renderFiles = () => {
    audioFileList.replaceChildren();
    fileCount.textContent = `${selectedFiles.length} 个`;
    const settings = getCurrentSettings();

    if (!selectedFiles.length) {
      audioFileList.append(makeText('li', 'file-list-empty', '尚未选择音频文件。'));
    } else {
      selectedFiles.forEach((item) => {
        const row = document.createElement('li');
        row.className = 'audio-file-item';

        const copy = document.createElement('div');
        copy.className = 'file-copy';
        const name = makeText('span', 'file-name', item.file.name);
        name.title = item.file.name;

        const meta = makeText('span', 'file-meta', buildFileMetaText(item));
        const estimateInfo = buildEstimateInfo(item, settings);
        const estimate = makeText(
          'span',
          `file-estimate${estimateInfo.warning ? ' is-warning' : ''}`,
          estimateInfo.text,
        );
        copy.append(name, meta, estimate);

        const remove = makeText('button', 'remove-audio', '移除');
        remove.type = 'button';
        remove.dataset.audioId = String(item.id);
        remove.setAttribute('aria-label', `移除音频 ${item.file.name}`);
        remove.disabled = isBusy;

        row.append(copy, remove);
        audioFileList.append(row);
      });
    }

    clearFilesButton.disabled = isBusy || selectedFiles.length === 0 || !engineAvailable;
    compressButton.disabled = isBusy || selectedFiles.length === 0 || !engineAvailable;
    demoAudioButton.disabled = isBusy || !engineAvailable;
  };

  const addFiles = async (fileList) => {
    if (isBusy || !engineAvailable) return;
    const files = [...fileList];
    if (!files.length) return;

    const existingKeys = new Set(selectedFiles.map(item => getFileKey(item.file)));
    const rejected = [];
    let totalSize = selectedFiles.reduce((sum, item) => sum + item.file.size, 0);
    const addedItems = [];

    for (const file of files) {
      if (selectedFiles.length >= MAX_FILES) {
        rejected.push(`${file.name}：单次最多选择 ${MAX_FILES} 个音频`);
        continue;
      }
      if (!isAcceptedAudio(file)) {
        rejected.push(`${file.name}：不是支持的音频格式`);
        continue;
      }
      if (file.size === 0) {
        rejected.push(`${file.name}：文件内容为空`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        rejected.push(`${file.name}：单文件不能超过 150 MB`);
        continue;
      }
      if (totalSize + file.size > MAX_TOTAL_SIZE) {
        rejected.push(`${file.name}：音频总大小不能超过 400 MB`);
        continue;
      }

      const key = getFileKey(file);
      if (existingKeys.has(key)) continue;

      const url = URL.createObjectURL(file);
      const item = {
        channels: null,
        duration: null,
        file,
        id: nextFileId,
        sampleRate: null,
        url,
      };
      nextFileId += 1;
      selectedFiles.push(item);
      addedItems.push(item);
      existingKeys.add(key);
      totalSize += file.size;
    }

    invalidateResults('音频列表已更新，请重新开始压缩。');
    renderFiles();

    if (rejected.length) {
      setStatus(`已加入 ${selectedFiles.length} 个音频；${rejected.length} 个未加入。${rejected[0]}`, 'error');
    } else if (addedItems.length) {
      setStatus(`已选择 ${selectedFiles.length} 个音频，正在读取时长与采样信息…`);
    }

    await Promise.all(
      addedItems.map(async (item) => {
        const [header, duration] = await Promise.all([
          sniffFileHeader(item.file),
          probeAudioDuration(item.url),
        ]);
        if (header) {
          item.sampleRate = header.sampleRate;
          item.channels = header.channels;
        }
        if (duration) {
          item.duration = duration;
        }
      }),
    );

    renderFiles();
    if (!rejected.length && selectedFiles.length) {
      setStatus(`已就绪 ${selectedFiles.length} 个音频，设置参数后点击“开始压缩”。`, 'success');
    }
  };

  const generateDemoMp3 = async () => {
    if (isBusy || !engineAvailable) return;
    demoAudioButton.disabled = true;
    setStatus('正在本地合成 320 kbps 示例 MP3…');

    try {
      await new Promise(resolve => window.setTimeout(resolve, 16));
      const { leftPcm, rightPcm, sampleRate } = core.synthesizeDemoPcm(44100, 4.5);
      const mp3Bytes = core.encodePcmToMp3Buffer(window.lamejs, {
        channels: 2,
        kbps: 320,
        leftPcm,
        rightPcm,
        sampleRate,
      });
      const demoFile = new File([mp3Bytes], '示例音乐片段_320kbps.mp3', {
        lastModified: Date.now(),
        type: 'audio/mpeg',
      });
      await addFiles([demoFile]);
      window.Toolbox.showToast('已生成 320 kbps 示例 MP3');
    } catch (error) {
      setStatus(error?.message || '生成示例音频失败，请直接选择本地音频文件。', 'error');
    } finally {
      demoAudioButton.disabled = isBusy || !engineAvailable;
    }
  };

  const updateProgressDisplay = (label, ratio) => {
    const clamped = Number.isFinite(ratio) ? Math.max(0, Math.min(1, ratio)) : 0;
    const pctText = `${Math.round(clamped * 100)}%`;
    progressLabel.textContent = label;
    progressBar.value = clamped;
    progressBar.textContent = pctText;
    progressPercent.textContent = pctText;
  };

  const terminateActiveWorker = () => {
    if (activeWorker) {
      activeWorker.onmessage = null;
      activeWorker.onerror = null;
      activeWorker.onmessageerror = null;
      activeWorker.terminate();
      activeWorker = null;
    }
  };

  const decodeAndPreparePcm = async (item, settings) => {
    const arrayBuffer = await item.file.arrayBuffer();
    if (cancelRequested) throw new Error('已取消');

    let audioContext;
    try {
      const preferredRate = settings.sampleRate !== 'auto'
        ? Number(settings.sampleRate)
        : (item.sampleRate ? core.nearestMpegSampleRate(item.sampleRate) : undefined);
      audioContext = preferredRate ? new AudioContextClass({ sampleRate: preferredRate }) : new AudioContextClass();
    } catch (error) {
      audioContext = new AudioContextClass();
    }

    let decodedBuffer;
    try {
      decodedBuffer = await audioContext.decodeAudioData(arrayBuffer);
    } catch (error) {
      throw new Error('浏览器无法解码此音频文件，请确认文件未损坏且编码受浏览器支持。');
    } finally {
      try {
        await audioContext.close();
      } catch (closeError) {
        // 忽略关闭上下文时的兼容异常
      }
    }

    if (!decodedBuffer || decodedBuffer.length === 0) {
      throw new Error('解码后的音频采样为空。');
    }

    item.duration = decodedBuffer.duration;
    if (!item.sampleRate) item.sampleRate = decodedBuffer.sampleRate;
    if (!item.channels) item.channels = decodedBuffer.numberOfChannels;

    const { targetChannels, targetKbps, targetSampleRate } = core.resolveEncodingParams(item, settings);

    let renderedBuffer = decodedBuffer;
    if (decodedBuffer.sampleRate !== targetSampleRate || decodedBuffer.numberOfChannels !== targetChannels) {
      const frameCount = Math.max(1, Math.round(decodedBuffer.duration * targetSampleRate));
      const offlineContext = new OfflineContextClass(targetChannels, frameCount, targetSampleRate);
      const bufferSource = offlineContext.createBufferSource();
      bufferSource.buffer = decodedBuffer;
      bufferSource.connect(offlineContext.destination);
      bufferSource.start(0);
      renderedBuffer = await offlineContext.startRendering();
    }

    const leftPcm = core.floatTo16BitPCM(renderedBuffer.getChannelData(0));
    const rightPcm = targetChannels === 2
      ? core.floatTo16BitPCM(
        renderedBuffer.numberOfChannels > 1 ? renderedBuffer.getChannelData(1) : renderedBuffer.getChannelData(0),
      )
      : null;

    return { leftPcm, rightPcm, targetChannels, targetKbps, targetSampleRate };
  };

  const encodeOnMainThreadAsync = async (options, onProgress) => {
    const { channels, kbps, leftPcm, rightPcm, sampleRate } = options;
    const encoder = new window.lamejs.Mp3Encoder(channels, sampleRate, kbps);
    const blockSize = core.ENCODE_BLOCK_SAMPLES;
    const totalSamples = leftPcm.length;
    const chunks = [];
    let lastYield = performance.now();

    for (let offset = 0; offset < totalSamples; offset += blockSize) {
      if (cancelRequested) throw new Error('已取消');
      const end = Math.min(offset + blockSize, totalSamples);
      const leftChunk = leftPcm.subarray(offset, end);
      const encoded = channels === 2 && rightPcm
        ? encoder.encodeBuffer(leftChunk, rightPcm.subarray(offset, end))
        : encoder.encodeBuffer(leftChunk);

      if (encoded && encoded.length > 0) {
        chunks.push(new Uint8Array(encoded.buffer, encoded.byteOffset, encoded.byteLength));
      }
      onProgress(Math.min(0.99, end / totalSamples));

      if (performance.now() - lastYield >= 14) {
        await new Promise(resolve => window.setTimeout(resolve, 0));
        lastYield = performance.now();
      }
    }

    const tail = encoder.flush();
    if (tail && tail.length > 0) {
      chunks.push(new Uint8Array(tail.buffer, tail.byteOffset, tail.byteLength));
    }
    onProgress(1);
    return new Blob([core.mergeByteChunks(chunks)], { type: 'audio/mpeg' });
  };

  const encodeWithWorkerOrFallback = (options, onProgress) => {
    if (!workerAvailable) {
      return encodeOnMainThreadAsync(options, onProgress);
    }

    return new Promise((resolve, reject) => {
      const jobId = nextJobId;
      nextJobId += 1;

      const leftCopyForFallback = () => options.leftPcm.slice(0);
      const rightCopyForFallback = () => (options.rightPcm ? options.rightPcm.slice(0) : null);
      let fallbackLeft = null;
      let fallbackRight = null;

      try {
        if (!activeWorker) {
          activeWorker = new Worker('./worker.js');
          // 首次启动 Worker 时保留一份副本以防环境拦截 Worker 加载后可无损回退主线程
          fallbackLeft = leftCopyForFallback();
          fallbackRight = rightCopyForFallback();
        }
      } catch (error) {
        workerAvailable = false;
        terminateActiveWorker();
        encodeOnMainThreadAsync(options, onProgress).then(resolve, reject);
        return;
      }

      activeWorkerReject = reject;

      const fallbackToMain = () => {
        activeWorkerReject = null;
        workerAvailable = false;
        terminateActiveWorker();
        if (fallbackLeft) {
          encodeOnMainThreadAsync(
            { ...options, leftPcm: fallbackLeft, rightPcm: fallbackRight },
            onProgress,
          ).then(resolve, reject);
        } else {
          reject(new Error('后台编码线程异常中断，请重试。'));
        }
      };

      activeWorker.onmessage = (event) => {
        const data = event.data;
        if (!data || data.id !== jobId) return;
        fallbackLeft = null;
        fallbackRight = null;

        if (data.type === 'progress') {
          onProgress(data.progress);
        } else if (data.type === 'result') {
          activeWorkerReject = null;
          resolve(new Blob([data.mp3Buffer], { type: 'audio/mpeg' }));
        } else if (data.type === 'error') {
          activeWorkerReject = null;
          reject(new Error(data.message || '音频编码失败。'));
        }
      };

      activeWorker.onerror = (event) => {
        event.preventDefault();
        fallbackToMain();
      };
      activeWorker.onmessageerror = fallbackToMain;

      const transferList = [options.leftPcm.buffer];
      if (options.rightPcm) transferList.push(options.rightPcm.buffer);

      activeWorker.postMessage(
        {
          channels: options.channels,
          id: jobId,
          kbps: options.kbps,
          leftBuffer: options.leftPcm.buffer,
          rightBuffer: options.rightPcm ? options.rightPcm.buffer : null,
          sampleRate: options.sampleRate,
        },
        transferList,
      );
    });
  };

  const renderResults = (results) => {
    compressionResults = results;
    resultList.replaceChildren();

    let totalOrigBytes = 0;
    let totalNewBytes = 0;
    let successCount = 0;

    results.forEach((result) => {
      const card = document.createElement('article');
      card.className = `audio-result-card${result.error ? ' is-error' : ''}`;

      const header = document.createElement('div');
      header.className = 'result-header';

      const titleGroup = document.createElement('div');
      titleGroup.className = 'result-title-group';
      const title = makeText('h3', '', result.error ? result.item.file.name : result.filename);
      title.title = title.textContent;
      titleGroup.append(title);

      if (result.error) {
        header.append(titleGroup);
        card.append(header, makeText('p', 'result-error', result.error));
        resultList.append(card);
        return;
      }

      successCount += 1;
      totalOrigBytes += result.item.file.size;
      totalNewBytes += result.blob.size;

      const sizeChange = core.calculateSizeChange(result.item.file.size, result.blob.size);
      const ratioText = sizeChange.shrunk
        ? `节省 ${sizeChange.percent.toFixed(1)}%`
        : `增大 ${Math.abs(sizeChange.percent).toFixed(1)}%`;

      const metaLine = makeText(
        'p',
        'result-meta-line',
        `原大小 ${core.formatBytes(result.item.file.size)} → 压缩后 ${core.formatBytes(result.blob.size)} · ` +
          `${result.kbps} kbps · ${core.formatSampleRate(result.sampleRate)} · ` +
          `${result.channels === 1 ? '单声道' : '立体声'} · 耗时 ${(result.elapsedMs / 1000).toFixed(2)} 秒`,
      );
      titleGroup.append(metaLine);

      const badges = document.createElement('div');
      badges.className = 'result-badges';
      const pill = makeText('span', `ratio-pill${sizeChange.shrunk ? '' : ' is-larger'}`, ratioText);
      badges.append(pill);
      header.append(titleGroup, badges);

      const playerRow = document.createElement('div');
      playerRow.className = 'result-player-row';

      const switchWrap = document.createElement('div');
      switchWrap.className = 'preview-switch';
      switchWrap.setAttribute('role', 'group');
      switchWrap.setAttribute('aria-label', `${result.filename} 试听音源切换`);

      const btnCompressed = makeText('button', 'preview-mode-button', '试听压缩后');
      btnCompressed.type = 'button';
      btnCompressed.setAttribute('aria-pressed', 'true');

      const btnOriginal = makeText('button', 'preview-mode-button', '对比原音频');
      btnOriginal.type = 'button';
      btnOriginal.setAttribute('aria-pressed', 'false');

      const audioEl = document.createElement('audio');
      audioEl.className = 'result-audio';
      audioEl.controls = true;
      audioEl.preload = 'metadata';
      audioEl.src = result.url;

      const switchAudioSource = (mode) => {
        const useOriginal = mode === 'original';
        const targetSrc = useOriginal ? result.item.url : result.url;
        if (btnOriginal.getAttribute('aria-pressed') === String(useOriginal)) return;

        btnCompressed.setAttribute('aria-pressed', String(!useOriginal));
        btnOriginal.setAttribute('aria-pressed', String(useOriginal));

        const wasPlaying = !audioEl.paused;
        const previousTime = audioEl.currentTime || 0;
        audioEl.src = targetSrc;
        audioEl.addEventListener(
          'loadedmetadata',
          () => {
            if (Number.isFinite(audioEl.duration)) {
              audioEl.currentTime = Math.min(previousTime, audioEl.duration);
            }
            if (wasPlaying) {
              audioEl.play().catch(() => {});
            }
          },
          { once: true },
        );
      };

      btnCompressed.addEventListener('click', () => switchAudioSource('compressed'));
      btnOriginal.addEventListener('click', () => switchAudioSource('original'));
      switchWrap.append(btnCompressed, btnOriginal);

      const downloadLink = makeText('a', 'button secondary-button download-audio', '下载 MP3');
      downloadLink.href = result.url;
      downloadLink.download = result.filename;

      playerRow.append(switchWrap, audioEl, downloadLink);
      card.append(header, playerRow);
      resultList.append(card);
    });

    resultList.hidden = results.length === 0;
    emptyState.hidden = results.length > 0;
    downloadAllButton.disabled = successCount === 0;

    if (successCount > 0) {
      const totalChange = core.calculateSizeChange(totalOrigBytes, totalNewBytes);
      const summarySaved = totalChange.shrunk
        ? ` · 共节省 ${core.formatBytes(totalChange.diffBytes)}（-${totalChange.percent.toFixed(1)}%）`
        : '';
      resultSummary.textContent = `${successCount} / ${results.length} 项成功${summarySaved}`;
    } else {
      resultSummary.textContent = `${results.length} 项`;
    }
  };

  const setBusy = (busy) => {
    isBusy = busy;
    audioInput.disabled = busy || !engineAvailable;
    bitrateSelect.disabled = busy || !engineAvailable;
    channelSelect.disabled = busy || !engineAvailable;
    sampleRateSelect.disabled = busy || !engineAvailable;
    suffixInput.disabled = busy || !engineAvailable;
    presetButtons.forEach((button) => {
      button.disabled = busy || !engineAvailable;
    });
    cancelButton.hidden = !busy;
    cancelButton.disabled = !busy;
    progressPanel.hidden = !busy;
    renderFiles();
  };

  const compressAll = async () => {
    if (isBusy || !engineAvailable || !selectedFiles.length) return;
    const settings = getCurrentSettings();

    resetResults();
    cancelRequested = false;
    setBusy(true);
    updateProgressDisplay('正在准备音频解码…', 0);

    const results = [];
    const totalCount = selectedFiles.length;

    try {
      for (let index = 0; index < totalCount; index += 1) {
        if (cancelRequested) break;
        const item = selectedFiles[index];
        const filePrefix = `[${index + 1}/${totalCount}] ${item.file.name}`;
        const startedAt = performance.now();

        setStatus(`正在处理 ${index + 1} / ${totalCount}：${item.file.name}`);
        updateProgressDisplay(`${filePrefix} · 解码重采样中…`, index / totalCount);

        try {
          const prepared = await decodeAndPreparePcm(item, settings);
          if (cancelRequested) break;

          const blob = await encodeWithWorkerOrFallback(
            {
              channels: prepared.targetChannels,
              kbps: prepared.targetKbps,
              leftPcm: prepared.leftPcm,
              rightPcm: prepared.rightPcm,
              sampleRate: prepared.targetSampleRate,
            },
            (fileProgress) => {
              const overall = (index + 0.1 + fileProgress * 0.9) / totalCount;
              updateProgressDisplay(
                `${filePrefix} · 编码 ${prepared.targetKbps} kbps…`,
                overall,
              );
            },
          );

          results.push({
            blob,
            channels: prepared.targetChannels,
            elapsedMs: Math.round(performance.now() - startedAt),
            filename: core.buildOutputFilename(item.file.name, settings.suffix, prepared.targetKbps),
            item,
            kbps: prepared.targetKbps,
            sampleRate: prepared.targetSampleRate,
            url: URL.createObjectURL(blob),
          });
        } catch (error) {
          if (cancelRequested || error?.message === '已取消') break;
          results.push({
            error: error?.message || '音频压缩失败。',
            item,
          });
        }
      }

      if (cancelRequested) {
        results.forEach((res) => {
          if (res.url) URL.revokeObjectURL(res.url);
        });
        setStatus('已取消本次压缩任务，可调整参数后重新开始。');
        return;
      }

      renderFiles();
      renderResults(results);
      const failedCount = results.filter(result => result.error).length;
      if (failedCount === results.length) {
        setStatus(`共处理 ${results.length} 个文件，全部失败，请检查文件格式是否受浏览器支持。`, 'error');
      } else if (failedCount > 0) {
        setStatus(`已处理 ${results.length} 个音频，其中 ${failedCount} 个失败。`, 'error');
      } else {
        setStatus(`已完成 ${results.length} 个音频压缩，可在下方对比试听或下载。`, 'success');
      }
    } finally {
      setBusy(false);
    }
  };

  audioInput.addEventListener('change', () => {
    addFiles(audioInput.files);
    audioInput.value = '';
  });

  demoAudioButton.addEventListener('click', generateDemoMp3);

  audioDropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    if (!isBusy && engineAvailable) audioDropZone.classList.add('is-dragging');
  });
  audioDropZone.addEventListener('dragleave', () => audioDropZone.classList.remove('is-dragging'));
  audioDropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    audioDropZone.classList.remove('is-dragging');
    if (event.dataTransfer?.files) {
      addFiles(event.dataTransfer.files);
    }
  });

  audioFileList.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-audio-id]');
    if (!button || isBusy) return;
    const id = Number(button.dataset.audioId);
    const target = selectedFiles.find(item => item.id === id);
    if (target) URL.revokeObjectURL(target.url);
    selectedFiles = selectedFiles.filter(item => item.id !== id);
    invalidateResults('音频列表已修改，请重新压缩。');
    renderFiles();
    setStatus(selectedFiles.length ? `剩余 ${selectedFiles.length} 个音频文件。` : '请先选择音频文件，或点击“生成示例 MP3”体验。');
  });

  clearFilesButton.addEventListener('click', () => {
    if (isBusy) return;
    selectedFiles.forEach(item => URL.revokeObjectURL(item.url));
    selectedFiles = [];
    audioInput.value = '';
    resetResults();
    renderFiles();
    setStatus('音频列表与压缩结果已清空。');
  });

  presetGroup.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-preset]');
    if (!button || isBusy || !core) return;
    const preset = core.PRESETS.find(entry => entry.id === button.dataset.preset);
    if (!preset) return;

    sampleRateSelect.value = preset.sampleRate;
    syncBitrateOptionsForSampleRate();
    bitrateSelect.value = String(preset.kbps);
    channelSelect.value = preset.channels;
    syncPresetPressedState();
    renderFiles();
    invalidateResults('压缩预设已切换，请重新开始压缩。');
  });

  [bitrateSelect, channelSelect, sampleRateSelect].forEach((control) => {
    control.addEventListener('change', () => {
      if (control === sampleRateSelect) syncBitrateOptionsForSampleRate();
      syncPresetPressedState();
      renderFiles();
      invalidateResults('压缩参数已更新，请重新开始压缩。');
    });
  });

  suffixInput.addEventListener('input', () => {
    if (!compressionResults.length) return;
    compressionResults.forEach((result) => {
      if (!result.error && result.kbps) {
        result.filename = core.buildOutputFilename(result.item.file.name, suffixInput.value, result.kbps);
      }
    });
    const links = resultList.querySelectorAll('a.download-audio');
    const validResults = compressionResults.filter(result => !result.error);
    links.forEach((link, idx) => {
      if (validResults[idx]) {
        link.download = validResults[idx].filename;
        const cardTitle = link.closest('.audio-result-card')?.querySelector('h3');
        if (cardTitle) {
          cardTitle.textContent = validResults[idx].filename;
          cardTitle.title = validResults[idx].filename;
        }
      }
    });
  });

  compressButton.addEventListener('click', compressAll);

  cancelButton.addEventListener('click', () => {
    if (!isBusy) return;
    cancelRequested = true;
    terminateActiveWorker();
    if (activeWorkerReject) {
      const rejectFn = activeWorkerReject;
      activeWorkerReject = null;
      rejectFn(new Error('已取消'));
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      if (!isBusy && engineAvailable && selectedFiles.length > 0) {
        event.preventDefault();
        compressAll();
      }
    }
  });

  downloadAllButton.addEventListener('click', async () => {
    const downloadable = compressionResults.filter(result => !result.error && result.url);
    if (!downloadable.length) return;
    for (let index = 0; index < downloadable.length; index += 1) {
      const result = downloadable[index];
      const link = document.createElement('a');
      link.href = result.url;
      link.download = result.filename;
      document.body.append(link);
      link.click();
      link.remove();
      if (index < downloadable.length - 1) {
        await new Promise(resolve => window.setTimeout(resolve, 180));
      }
    }
    window.Toolbox.showToast(`已请求下载 ${downloadable.length} 个 MP3 文件`);
  });

  const cleanupAllUrls = () => {
    terminateActiveWorker();
    selectedFiles.forEach(item => URL.revokeObjectURL(item.url));
    revokeResults();
  };

  window.addEventListener('pagehide', cleanupAllUrls);
  window.addEventListener('beforeunload', cleanupAllUrls);

  syncBitrateOptionsForSampleRate();
  syncPresetPressedState();
  renderFiles();

  if (!engineAvailable) {
    setBusy(false);
    setStatus('本地音频解码或 LAME 编码组件未能加载，请使用现代浏览器并确保本地依赖文件完整。', 'error');
  }
})();
