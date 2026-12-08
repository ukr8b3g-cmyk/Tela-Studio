import {locale, runName} from './locale.js';

const labels = {
  start: ['動画を比較', 'Compare Videos'],
  compare: ['左右で比較', 'Compare Side by Side'],
  cancel: ['選択をやめる', 'Cancel Selection'],
  select: ['動画を2本選択', 'Select two videos'],
  left: ['左', 'Left'],
  right: ['右', 'Right'],
  add: ['比較に選ぶ', 'Select for Comparison'],
  remove: ['選択を解除', 'Deselect'],
  close: ['閉じる', 'Close'],
  play: ['再生', 'Play'],
  pause: ['一時停止', 'Pause'],
  seek: ['再生位置', 'Playback Position'],
  audio: ['音声', 'Audio'],
  muted: ['消音', 'Muted'],
  frameCount: ['フレーム数', 'Frame Count'],
  mean: ['RGB画素差の平均（0–255）', 'Mean RGB Difference (0–255)'],
  total: ['RGB差の合計', 'Total RGB Difference'],
  checking: ['フレームを計測中…', 'Measuring frames…'],
  mediaError: ['動画を再生できませんでした。', 'Could not play the video.'],
  '比較する動画を2本選んでください。': ['比較する動画を2本選んでください。', 'Select two videos to compare.'],
  '保存済みの動画を選んでください。': ['保存済みの動画を選んでください。', 'Choose two saved videos.'],
  '保存された動画が見つかりません。': ['保存された動画が見つかりません。', 'The saved video was not found.'],
  '動画比較ツールが見つかりません。': ['動画比較ツールが見つかりません。', 'The video comparison tool was not found.'],
  '動画の解像度が異なるため、画素差を計測できません。': ['動画の解像度が異なるため、画素差を計測できません。', 'Pixel differences require matching video resolutions.'],
  '動画のフレーム数が異なるため、画素差を計測できません。': ['動画のフレーム数が異なるため、画素差を計測できません。', 'Pixel differences require matching frame counts.'],
  '動画の画素差を計測できませんでした。': ['動画の画素差を計測できませんでした。', 'Could not measure the pixel differences.'],
  '動画比較ツールの出力を読み取れませんでした。': ['動画比較ツールの出力を読み取れませんでした。', 'Could not read the comparison results.'],
};
const text = key => labels[key]?.[locale() === 'ja' ? 0 : 1] ?? key;
const modes = new Set(['fl', 'ref', 'sequence']);
const canCompare = job => job.state === 'done' && job.outputAvailable !== false && modes.has(job.mode);

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function button(label, handler) {
  const node = element('button', '', text(label));
  node.type = 'button';
  node.onclick = handler;
  return node;
}

function time(value) {
  const hundredths = Math.round(value * 100);
  return Math.floor(hundredths / 6000) + ':' + (hundredths % 6000 / 100).toFixed(2).padStart(5, '0');
}

function openPlayer(pair, compare) {
  const dialog = element('dialog', 'videoCompareDialog');
  const title = element('h2', '', text('compare'));
  title.id = 'videoCompareTitle';
  dialog.setAttribute('aria-labelledby', title.id);
  const close = button('close', () => dialog.close());
  const header = element('div', 'section');
  header.append(title, close);
  const panels = element('div', 'videoComparePanels');
  const mediaError = element('p', 'videoCompareError');
  mediaError.setAttribute('role', 'alert');
  mediaError.hidden = true;
  const videos = pair.map((job, index) => {
    const side = index === 0 ? 'left' : 'right';
    const panel = element('section', 'videoComparePanel');
    const name = element('strong', '', text(side) + ' · ' + runName(job));
    name.title = name.textContent;
    const video = element('video');
    video.src = '/jobs/' + job.id + '/result';
    video.setAttribute('aria-label', name.textContent);
    video.playsInline = true;
    video.muted = index !== 0;
    video.preload = 'auto';
    panel.append(name, video);
    panels.append(panel);
    return video;
  });

  const slider = element('input');
  slider.type = 'range';
  slider.setAttribute('aria-label', text('seek'));
  slider.min = '0';
  slider.max = '0';
  slider.step = '0.01';
  slider.value = '0';
  slider.disabled = true;
  const clock = element('span', 'videoCompareClock', '—');
  const playButton = button('play', togglePlayback);
  playButton.disabled = true;
  const audioLabel = element('label', 'videoCompareAudio', text('audio'));
  const audio = element('select');
  for (const name of ['left', 'right', 'muted']) audio.add(new Option(text(name), name));
  audio.onchange = () => videos.forEach((video, i) => {video.muted = audio.value !== (i === 0 ? 'left' : 'right');});
  audioLabel.append(audio);
  const toolbar = element('div', 'videoCompareToolbar');
  toolbar.append(playButton, slider, clock, audioLabel);

  const status = element('p', 'videoCompareStatus', text('checking'));
  status.setAttribute('role', 'status');
  const metrics = element('dl', 'videoCompareMetrics');
  dialog.append(header, panels, toolbar, mediaError, status, metrics);
  document.body.append(dialog);

  let duration = 0;
  let playing = false;
  let animation;
  let playback = 0;
  const leader = videos[0];

  function showTime(value) {
    slider.value = String(value);
    clock.textContent = time(value) + ' / ' + time(duration);
  }

  function seek(value) {
    for (const video of videos) video.currentTime = value;
    showTime(value);
  }

  function stop() {
    playing = false;
    playback++;
    cancelAnimationFrame(animation);
    for (const video of videos) video.pause();
    playButton.textContent = text('play');
  }

  function tick() {
    if (!playing) return;
    const position = Math.min(leader.currentTime, duration);
    if (position >= duration || videos.some(video => video.ended)) {
      stop();
      showTime(position);
      return;
    }
    if (Math.abs(videos[1].currentTime - position) > 0.12) videos[1].currentTime = position;
    showTime(position);
    animation = requestAnimationFrame(tick);
  }

  async function togglePlayback() {
    if (playing) return stop();
    if (!duration || mediaError.textContent) return;
    const request = ++playback;
    if (leader.currentTime >= duration - 0.02 || videos.some(video => video.ended)) seek(0);
    playing = true;
    playButton.textContent = text('pause');
    try {
      await Promise.all(videos.map(video => video.play()));
      if (dialog.open && request === playback) tick();
    } catch {
      if (dialog.open && request === playback) {
        stop();
        mediaError.textContent = text('mediaError');
        mediaError.hidden = false;
      }
    }
  }

  function ready() {
    if (mediaError.textContent || !videos.every(video => Number.isFinite(video.duration) && video.duration > 0)) return;
    duration = Math.min(...videos.map(video => video.duration));
    slider.max = String(duration);
    slider.disabled = playButton.disabled = false;
    showTime(Math.min(leader.currentTime, duration));
  }

  slider.oninput = () => seek(Number(slider.value));
  for (const video of videos) {
    video.addEventListener('loadedmetadata', ready);
    video.addEventListener('ended', () => {
      stop();
      if (duration) seek(duration);
    });
    video.addEventListener('error', () => {
      stop();
      slider.disabled = playButton.disabled = true;
      mediaError.textContent = text('mediaError');
      mediaError.hidden = false;
    });
  }
  const controller = new AbortController();
  dialog.addEventListener('close', () => {
    stop();
    controller.abort();
    dialog.remove();
  }, {once: true});
  dialog.showModal();
  ready();
  compare({left: pair[0].id, right: pair[1].id}, controller.signal).then(result => {
    if (!dialog.open) return;
    const integer = new Intl.NumberFormat(locale());
    const decimal = new Intl.NumberFormat(locale(), {maximumFractionDigits: 6});
    status.textContent = result.width + ' × ' + result.height + ' px';
    for (const [label, value] of [
      ['frameCount', integer.format(result.frames)],
      ['mean', decimal.format(result.meanRgbDifference)],
      ['total', integer.format(BigInt(result.pixelAbsSum))],
    ]) metrics.append(element('dt', '', text(label)), element('dd', '', value));
  }).catch(error => {
    if (!dialog.open || controller.signal.aborted) return;
    status.textContent = text(error.message);
    status.classList.add('videoCompareError');
  });
}

export function createHistoryComparison(history, redraw, compare, pauseTimeline) {
  let selecting = false;
  const selected = [];
  const bar = element('div', 'historyCompareActions');
  const start = button('start', () => {
    if (!selecting) {
      selecting = true;
      redraw();
      history.querySelector('[data-compare-job]')?.focus();
    } else if (selected.length === 2) {
      pauseTimeline();
      openPlayer([...selected], compare);
    }
  });
  const cancel = button('cancel', () => {
    selecting = false;
    selected.length = 0;
    redraw();
    start.focus();
  });
  const counter = element('span');
  counter.setAttribute('role', 'status');
  bar.append(start, cancel, counter);
  history.querySelector('#scope').parentElement.append(bar);

  function sync() {
    start.textContent = text(selecting ? 'compare' : 'start');
    start.disabled = selecting && selected.length !== 2;
    cancel.textContent = text('cancel');
    cancel.hidden = counter.hidden = !selecting;
    counter.textContent = selected.length + '/2 · ' + text('select');
    for (const option of history.querySelectorAll('[data-compare-job]')) {
      const index = selected.findIndex(job => job.id === option.dataset.compareJob);
      const chosen = index !== -1;
      const side = text(index === 0 ? 'left' : 'right');
      option.textContent = chosen ? side + ' · ' + text('remove') : text('add');
      option.setAttribute('aria-pressed', String(chosen));
      option.disabled = !chosen && selected.length === 2;
    }
  }

  return {
    beforeDraw(jobs, visibleJobs) {
      for (let i = selected.length - 1; i >= 0; i--) {
        if (!jobs.some(job => job.id === selected[i].id && canCompare(job))) selected.splice(i, 1);
      }
      bar.hidden = !visibleJobs.some(canCompare);
    },
    add(job, card) {
      if (!selecting || !canCompare(job)) return;
      const option = button('add', () => {
        const index = selected.findIndex(item => item.id === job.id);
        if (index === -1 && selected.length < 2) selected.push(job);
        if (index !== -1) selected.splice(index, 1);
        sync();
      });
      option.dataset.compareJob = job.id;
      option.title = runName(job);
      card.append(option);
    },
    sync,
  };
}
