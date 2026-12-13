// 실제 녹음된 동물·공룡·로봇 오디오 샘플(sounds/) + Web Audio API 하이브리드 사운드 엔진
const SoundFX = (() => {
  let ctx = null;
  let masterGain = null;
  let enabled = true;
  let masterVolume = 0.75;
  try {
    const savedVol = localStorage.getItem('ty_slime_volume');
    if (savedVol !== null) {
      const parsed = Number(savedVol);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
        masterVolume = parsed;
      }
    }
  } catch (_) {}

  let lastStretchTime = 0;
  let lastStepVoiceMs = 0;
  let lastFootThumpMs = 0;
  let charVoiceBusyUntilMs = 0;
  let activeCharSources = [];
  let activeCharHtmlAudios = [];
  let activeCharTimers = [];

  const TARGET_SAMPLE_RMS = 0.24;
  const sampleTrimStart = {};
  const sampleNormGain = {
    buzz_whir: 1.45,
    connect: 0.48,
    disconnect: 0.48,
    dog1: 0.95,
    dog2: 0.7,
    growl: 0.46,
    grunt: 0.46,
    magic: 0.44,
    meow1: 0.9,
    meow2: 0.92,
    oops: 0.42,
    robot_beep: 0.44,
    space_flyby: 0.45,
    teleport2: 0.44,
    dino_roar: 1.15,
    lion_roar: 1.05,
    cat_plead: 1.0
  };

  const RAINBOW_NOTES = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77];

  const SOUND_FILES = {
    dog1: 'sounds/dog1.wav',
    dog2: 'sounds/dog2.wav',
    meow1: 'sounds/meow1.wav',
    meow2: 'sounds/meow2.wav',
    cat_plead: 'sounds/cat_plead.mp3',
    dino_roar: 'sounds/dino_roar.mp3',
    lion_roar: 'sounds/lion_roar.mp3',
    growl: 'sounds/growl.wav',
    grunt: 'sounds/grunt.wav',
    magic: 'sounds/magic.wav',
    robot_beep: 'sounds/robot_beep.wav',
    buzz_whir: 'sounds/buzz_whir.wav',
    space_flyby: 'sounds/space_flyby.wav',
    teleport2: 'sounds/teleport2.wav',
    connect: 'sounds/connect.wav',
    disconnect: 'sounds/disconnect.wav',
    oops: 'sounds/oops.wav'
  };

  const rawArrayBuffers = {};
  const decodedBuffers = {};
  const htmlAudioPool = {};
  let preloadStarted = false;
  let decodeStarted = false;

  // 페이지 로드 시 오디오 데이터 백그라운드 프리로드 (HTTP 환경에서는 fetch, 로컬 file:// 환경에서는 Audio 태그 폴백)
  function startPreload() {
    if (preloadStarted) return;
    preloadStarted = true;

    const canFetch = typeof window !== 'undefined' &&
      typeof window.fetch === 'function' &&
      window.location &&
      window.location.protocol !== 'file:';

    Object.keys(SOUND_FILES).forEach((key) => {
      const url = SOUND_FILES[key];
      if (canFetch) {
        window.fetch(url)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((ab) => {
            if (ab) {
              rawArrayBuffers[key] = ab;
              if (ctx) decodeSingle(key);
            }
          })
          .catch(() => {});
      }
      if (typeof window !== 'undefined' && typeof window.Audio === 'function') {
        try {
          const aud = new window.Audio(url);
          aud.preload = 'auto';
          htmlAudioPool[key] = aud;
        } catch (_) {}
      }
    });
  }

  // 디코딩된 오디오 버퍼에서 앞쪽 무음 구간을 자동 건너뛰고(trimStart),
  // 모든 캐릭터 음성이 일반 효과음과 균일한 크기로 들리도록 RMS 정규화 게인 계산!
  function analyzeBuffer(key, buf) {
    try {
      const data = buf.getChannelData(0);
      if (!data || data.length === 0) return;
      const sr = buf.sampleRate || 22050;

      let peak = 0;
      for (let i = 0; i < data.length; i += 4) {
        const a = Math.abs(data[i]);
        if (a > peak) peak = a;
      }
      if (peak < 0.005) return;

      // 40ms 창 단위로 스캔해 실제 소리가 뚜렷하게 시작되는 지점(trimStart) 탐색
      const winSize = Math.max(256, Math.floor(sr * 0.04));
      const thresh = peak * 0.22;
      let onsetIdx = 0;
      for (let start = 0; start < data.length; start += winSize) {
        let sumSq = 0;
        const end = Math.min(data.length, start + winSize);
        for (let i = start; i < end; i++) {
          sumSq += data[i] * data[i];
        }
        const winRms = Math.sqrt(sumSq / Math.max(1, end - start));
        if (winRms >= thresh * 0.45) {
          onsetIdx = Math.max(0, start - Math.floor(sr * 0.02));
          break;
        }
      }
      sampleTrimStart[key] = onsetIdx / sr;

      // 활성 구간(최대 1.2초)의 RMS 측정 후 목표 음량(TARGET_SAMPLE_RMS)으로 보정
      const activeEnd = Math.min(data.length, onsetIdx + Math.floor(sr * 1.2));
      let sumSq = 0;
      let count = 0;
      for (let i = onsetIdx; i < activeEnd; i += 2) {
        sumSq += data[i] * data[i];
        count++;
      }
      const activeRms = Math.sqrt(sumSq / Math.max(1, count));
      if (activeRms > 0.005) {
        const norm = TARGET_SAMPLE_RMS / activeRms;
        sampleNormGain[key] = Math.min(2.2, Math.max(0.28, norm));
      }
    } catch (_) {}
  }

  function decodeSingle(key) {
    if (!ctx || decodedBuffers[key] || !rawArrayBuffers[key] || !ctx.decodeAudioData) return;
    try {
      const copy = rawArrayBuffers[key].slice(0);
      ctx.decodeAudioData(
        copy,
        (buf) => {
          decodedBuffers[key] = buf;
          analyzeBuffer(key, buf);
        },
        () => {}
      );
    } catch (_) {}
  }

  function getOutputNode(ac) {
    if (!masterGain && ac && ac.createGain) {
      masterGain = ac.createGain();
      masterGain.gain.setValueAtTime(enabled ? masterVolume : 0, ac.currentTime);
      masterGain.connect(ac.destination);
    }
    return masterGain || ac.destination;
  }

  function syncMasterGain() {
    if (ctx && masterGain && masterGain.gain) {
      masterGain.gain.setValueAtTime(enabled ? masterVolume : 0, ctx.currentTime);
    }
  }

  function ensureContext() {
    startPreload();
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    getOutputNode(ctx);
    syncMasterGain();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!decodeStarted) {
      decodeStarted = true;
      Object.keys(rawArrayBuffers).forEach(decodeSingle);
    }
    return ctx;
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('DOMContentLoaded', startPreload);
  }

  function stopCharVoice() {
    activeCharTimers.forEach((id) => clearTimeout(id));
    activeCharTimers = [];

    const ac = ctx;
    activeCharSources.forEach(({ src, gain }) => {
      try {
        if (ac && gain && gain.gain) {
          const t = ac.currentTime;
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(Math.max(0.01, gain.gain.value || 0.5), t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.018);
          src.stop(t + 0.022);
        } else {
          src.stop();
        }
      } catch (_) {}
    });
    activeCharSources = [];

    activeCharHtmlAudios.forEach((aud) => {
      try {
        aud.pause();
        aud.currentTime = 0;
      } catch (_) {}
    });
    activeCharHtmlAudios = [];
    charVoiceBusyUntilMs = 0;
  }

  function setEnabled(val) {
    enabled = val;
    if (!enabled) stopCharVoice();
    syncMasterGain();
    if (enabled) ensureContext();
  }

  function isEnabled() {
    return enabled;
  }

  function setVolume(val) {
    const clamped = Math.min(1, Math.max(0, Number(val)));
    if (!Number.isFinite(clamped)) return;
    masterVolume = clamped;
    try {
      localStorage.setItem('ty_slime_volume', String(masterVolume));
    } catch (_) {}
    if (masterVolume > 0 && !enabled) {
      enabled = true;
    }
    syncMasterGain();
  }

  function getVolume() {
    return masterVolume;
  }

  /**
   * 실제 녹음 샘플 재생 헬퍼
   * opts: { volume, rate, offset, duration, delay, isCharVoice }
   */
  function playSample(key, opts = {}) {
    if (!enabled || masterVolume <= 0.001) return false;
    const ac = ensureContext();
    const norm = sampleNormGain[key] !== undefined ? sampleNormGain[key] : 0.75;
    const vol = (opts.volume !== undefined ? opts.volume : 1.0) * norm;
    const rate = opts.rate !== undefined ? opts.rate : 1.0;
    const trimBase = sampleTrimStart[key] || 0;
    const offset = trimBase + (opts.offset || 0);
    const delay = opts.delay || 0;
    const isCharVoice = Boolean(opts.isCharVoice);

    // 1. Web Audio 디코딩된 버퍼로 무지연 고음질 재생 (masterGain 경유)
    if (ac && decodedBuffers[key] && ac.createBufferSource) {
      const src = ac.createBufferSource();
      const gain = ac.createGain();
      src.buffer = decodedBuffers[key];
      src.playbackRate.setValueAtTime(rate, ac.currentTime + delay);

      const safeOffset = Math.min(offset, Math.max(0, decodedBuffers[key].duration - 0.12));
      const startT = ac.currentTime + delay;
      const maxDur = Math.max(0.05, (decodedBuffers[key].duration - safeOffset) / rate);
      const playDur = opts.duration ? Math.min(opts.duration, maxDur) : maxDur;

      gain.gain.setValueAtTime(vol, startT);
      // 끝부분이 뚝 끊기지 않도록 자연스러운 페이드아웃
      if (opts.duration && playDur > 0.06) {
        gain.gain.setValueAtTime(vol, startT + playDur - 0.045);
        gain.gain.exponentialRampToValueAtTime(0.01, startT + playDur);
      }

      src.connect(gain);
      gain.connect(getOutputNode(ac));
      src.start(startT, safeOffset, opts.duration ? opts.duration * rate : undefined);

      if (isCharVoice) {
        const entry = { src, gain };
        activeCharSources.push(entry);
        src.onended = () => {
          activeCharSources = activeCharSources.filter((item) => item !== entry);
        };
        const endAtMs = performance.now() + (delay + playDur) * 1000 + 60;
        if (endAtMs > charVoiceBusyUntilMs) charVoiceBusyUntilMs = endAtMs;
      }
      return true;
    }

    // 2. 로컬 file:// 실행이거나 아직 디코딩 전일 때 HTMLAudioElement 폴백 재생
    if (htmlAudioPool[key]) {
      const estDur = opts.duration || 0.45;
      if (isCharVoice) {
        const endAtMs = performance.now() + (delay + estDur) * 1000 + 60;
        if (endAtMs > charVoiceBusyUntilMs) charVoiceBusyUntilMs = endAtMs;
      }

      const runHtmlAudio = () => {
        try {
          const clone = htmlAudioPool[key].cloneNode();
          clone.volume = Math.min(1, Math.max(0, vol * masterVolume));
          clone.playbackRate = rate;
          if (offset > 0) clone.currentTime = offset;
          if (isCharVoice) {
            activeCharHtmlAudios.push(clone);
            clone.addEventListener('ended', () => {
              activeCharHtmlAudios = activeCharHtmlAudios.filter((a) => a !== clone);
            });
          }
          const p = clone.play();
          if (p && p.catch) p.catch(() => {});
          if (opts.duration) {
            const stopId = setTimeout(() => {
              try { clone.pause(); } catch (_) {}
              activeCharHtmlAudios = activeCharHtmlAudios.filter((a) => a !== clone);
            }, opts.duration * 1000);
            if (isCharVoice) activeCharTimers.push(stopId);
          }
        } catch (_) {}
      };
      if (delay > 0) {
        const delayId = setTimeout(runHtmlAudio, delay * 1000);
        if (isCharVoice) activeCharTimers.push(delayId);
      } else {
        runHtmlAudio();
      }
      return true;
    }

    return false;
  }

  // 보조 발구름 임팩트 (동물/공룡 걸음걸이 무게감 보강용)
  function playFootThump(freqStart, freqEnd, dur, vol) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, now + dur);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.01);
    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + dur + 0.015);
  }

  // 공룡 MP3 로딩 전에도 즉각 들리는 귀여운 아기공룡 "크앙!" 합성 폴백
  function playDinoSynthRoar(dur = 0.42, baseFreq = 190) {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const filter = ac.createBiquadFilter();
    const gain = ac.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq * 1.15, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.68, now + dur);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + dur);
    filter.Q.value = 2.4;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + dur + 0.02);
    charVoiceBusyUntilMs = performance.now() + dur * 1000 + 60;
  }

  // ---------------- 캐릭터 고유 음성 4종 (이동 / 점프 / 성공 / 실패) ----------------
  // 단일 음성 채널(Monophonic)을 사용해 이동·점프 음성이 절대 겹치지 않고,
  // 각 캐릭터마다 일관된 고유 목소리 1종만 깔끔하게 재생되도록 관리합니다.

  // 1) 이동할 때 (발걸음 리듬 + 이전 음성이 완전히 끝난 뒤에만 깔끔하게 한 번씩 재생!)
  function playCharStep(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;

    const perfNow = performance.now();
    if (perfNow - lastFootThumpMs < 210) return;
    lastFootThumpMs = perfNow;

    // 가벼운 발걸음 소리는 매 걸음마다 리듬감 있게 재생
    if (charId === 'dino' || charId === 'dragon') {
      playFootThump(135, 48, 0.085, 0.34);
    } else if (charId === 'lion' || charId === 'robot_tank') {
      playFootThump(165, 75, 0.065, 0.26);
    } else if (charId === 'cat') {
      playFootThump(280, 175, 0.04, 0.16);
    } else {
      playFootThump(210, 105, 0.05, 0.2);
    }

    // 캐릭터 음성이 아직 재생 중이거나 직전 음성으로부터 480ms 이내라면 절대 중복 재생하지 않음!
    if (perfNow < charVoiceBusyUntilMs || (perfNow - lastStepVoiceMs) < 480) {
      return;
    }
    lastStepVoiceMs = perfNow;

    switch (charId) {
      case 'dog':
        // 강아지: 귀여운 작은 강아지 소리(dog2)로 통일!
        playSample('dog2', { volume: 0.72, rate: 1.26, isCharVoice: true });
        break;

      case 'cat':
        // 고양이: 일관된 귀여운 고양이 소리(meow2) 하나만 깔끔하게 재생 (중복 겹침 방지!)
        playSample('meow2', { volume: 0.68, rate: 1.08, duration: 0.26, isCharVoice: true });
        break;

      case 'dino':
        // 공룡: 앞무음이 자동 제거된 진짜 공룡 포효(짧은 "크앙!") 재생, 로딩 전이면 growl/합성음 폴백!
        if (decodedBuffers.dino_roar) {
          playSample('dino_roar', { volume: 0.9, rate: 1.25, duration: 0.34, isCharVoice: true });
        } else if (!playSample('growl', { volume: 0.88, rate: 0.82, duration: 0.3, isCharVoice: true })) {
          playDinoSynthRoar(0.32, 200);
        }
        break;

      case 'lion':
        playSample('growl', { volume: 0.72, rate: 1.08, duration: 0.24, isCharVoice: true });
        break;

      case 'dragon':
        playSample('magic', { volume: 0.62, rate: 1.28, duration: 0.22, isCharVoice: true });
        break;

      case 'robot_mini':
        playSample('robot_beep', { volume: 0.72, rate: 1.12, duration: 0.18, isCharVoice: true });
        break;

      case 'robot_tank':
        playSample('buzz_whir', { volume: 0.75, rate: 1.0, duration: 0.22, isCharVoice: true });
        break;

      case 'robot_jet':
        playSample('space_flyby', { volume: 0.76, rate: 1.28, offset: 0.08, duration: 0.22, isCharVoice: true });
        break;

      case 'robot_ufo':
        playSample('teleport2', { volume: 0.72, rate: 1.18, duration: 0.2, isCharVoice: true });
        break;

      default:
        break;
    }
  }

  // 2) 점프할 때 (캐릭터 선택 시 인사 소리로도 사용! 이전 이동 음성을 깔끔히 멈춘 뒤 단일 재생)
  function playCharJump(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;

    stopCharVoice();

    switch (charId) {
      case 'dog':
        if (!playSample('dog2', { volume: 0.94, rate: 1.22, isCharVoice: true })) {
          playFootThump(350, 580, 0.12, 0.3);
        }
        break;

      case 'cat':
        if (!playSample('meow2', { volume: 0.95, rate: 1.02, duration: 0.42, isCharVoice: true })) {
          playFootThump(520, 820, 0.16, 0.3);
        }
        break;

      case 'dino':
        if (decodedBuffers.dino_roar) {
          playSample('dino_roar', { volume: 1.0, rate: 1.15, duration: 0.62, isCharVoice: true });
        } else if (!playSample('growl', { volume: 0.96, rate: 0.76, duration: 0.45, isCharVoice: true })) {
          playDinoSynthRoar(0.48, 185);
        }
        break;

      case 'lion':
        if (!playSample('lion_roar', { volume: 0.96, rate: 1.12, offset: 0.05, duration: 0.5, isCharVoice: true })) {
          playSample('growl', { volume: 0.95, rate: 1.05, isCharVoice: true });
        }
        break;

      case 'dragon':
        if (!playSample('dino_roar', { volume: 0.92, rate: 0.94, offset: 0.05, duration: 0.5, isCharVoice: true })) {
          playSample('magic', { volume: 0.85, rate: 1.15, duration: 0.45, isCharVoice: true });
        }
        break;

      case 'robot_mini':
        if (!playSample('robot_beep', { volume: 0.92, rate: 1.08, duration: 0.4, isCharVoice: true })) {
          playFootThump(660, 1200, 0.12, 0.25);
        }
        break;

      case 'robot_tank':
        if (!playSample('buzz_whir', { volume: 0.95, rate: 1.05, duration: 0.42, isCharVoice: true })) {
          playFootThump(150, 360, 0.16, 0.28);
        }
        break;

      case 'robot_jet':
        if (!playSample('space_flyby', { volume: 0.95, rate: 1.08, duration: 0.55, isCharVoice: true })) {
          playFootThump(280, 820, 0.18, 0.28);
        }
        break;

      case 'robot_ufo':
        if (!playSample('teleport2', { volume: 0.95, rate: 1.0, duration: 0.45, isCharVoice: true })) {
          playFootThump(540, 980, 0.18, 0.26);
        }
        break;

      default:
        playFootThump(350, 600, 0.12, 0.25);
        break;
    }
  }

  // 3) 성공(스테이지 클리어!)했을 때 캐릭터 고유 환호/울음소리!
  function playCharWin(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;

    stopCharVoice();

    switch (charId) {
      case 'dog':
        // 귀여운 작은 강아지(dog2)가 신나서 멍! 멍! (겹치지 않도록 0.24초 간격 순차 재생)
        playSample('dog2', { volume: 0.96, rate: 1.24, delay: 0.04, isCharVoice: true });
        playSample('dog2', { volume: 0.96, rate: 1.36, delay: 0.26, isCharVoice: true });
        break;

      case 'cat':
        // 같은 고양이(meow2)가 기분 좋게 야옹~! 냐앙~! (겹치지 않도록 순차 재생)
        playSample('meow2', { volume: 1.0, rate: 1.02, duration: 0.46, delay: 0.04, isCharVoice: true });
        playSample('meow2', { volume: 1.0, rate: 1.14, duration: 0.5, delay: 0.56, isCharVoice: true });
        break;

      case 'dino':
        // 우렁찬 승리 공룡 포효!
        if (decodedBuffers.dino_roar) {
          playSample('dino_roar', { volume: 1.05, rate: 1.05, duration: 1.35, delay: 0.05, isCharVoice: true });
        } else {
          playSample('growl', { volume: 1.0, rate: 0.72, delay: 0.04, isCharVoice: true });
          playDinoSynthRoar(0.6, 170);
        }
        break;

      case 'lion':
        // 멋진 백수의 왕 승리 포효!
        playSample('lion_roar', { volume: 1.0, rate: 1.0, offset: 0.02, duration: 1.35, delay: 0.05, isCharVoice: true });
        break;

      case 'dragon':
        // 황금 마법 축포 후 드래곤 승리 포효!
        playSample('magic', { volume: 0.9, rate: 1.05, duration: 0.35, delay: 0.02, isCharVoice: true });
        playSample('dino_roar', { volume: 0.95, rate: 0.88, offset: 0.02, duration: 1.25, delay: 0.38, isCharVoice: true });
        break;

      case 'robot_mini':
        playSample('connect', { volume: 1.0, rate: 1.05, duration: 0.28, delay: 0.04, isCharVoice: true });
        playSample('robot_beep', { volume: 0.95, rate: 1.22, duration: 0.42, delay: 0.36, isCharVoice: true });
        break;

      case 'robot_tank':
        playSample('connect', { volume: 1.0, rate: 0.95, duration: 0.28, delay: 0.04, isCharVoice: true });
        playSample('buzz_whir', { volume: 0.95, rate: 1.22, duration: 0.45, delay: 0.36, isCharVoice: true });
        break;

      case 'robot_jet':
        playSample('space_flyby', { volume: 1.0, rate: 1.0, duration: 0.45, delay: 0.02, isCharVoice: true });
        playSample('connect', { volume: 0.95, rate: 1.15, duration: 0.35, delay: 0.5, isCharVoice: true });
        break;

      case 'robot_ufo':
        playSample('teleport2', { volume: 1.0, rate: 1.15, duration: 0.35, delay: 0.03, isCharVoice: true });
        playSample('magic', { volume: 0.9, rate: 1.2, duration: 0.45, delay: 0.42, isCharVoice: true });
        break;
    }
  }

  // 4) 실패(막히거나 무너졌을 때) 캐릭터 고유 아쉬워하는 소리!
  function playCharFail(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;

    stopCharVoice();

    switch (charId) {
      case 'dog':
        // 귀여운 작은 강아지(dog2) 시무룩 "멍..." 후 띠용
        playSample('dog2', { volume: 0.9, rate: 1.04, delay: 0.02, isCharVoice: true });
        playSample('oops', { volume: 0.72, rate: 1.05, delay: 0.24, isCharVoice: true });
        break;

      case 'cat':
        // 실제 애절한 고양이 "미야아옹..."
        if (!playSample('cat_plead', { volume: 1.0, rate: 0.94, duration: 1.1, isCharVoice: true })) {
          playSample('meow2', { volume: 0.95, rate: 0.78, isCharVoice: true });
        }
        break;

      case 'dino':
        // 힘 빠지는 공룡 "크르르..."
        if (decodedBuffers.dino_roar) {
          playSample('dino_roar', { volume: 0.95, rate: 0.8, duration: 0.5, isCharVoice: true });
        } else {
          playSample('growl', { volume: 0.95, rate: 0.65, duration: 0.35, isCharVoice: true });
        }
        playSample('oops', { volume: 0.75, rate: 0.92, delay: 0.42, isCharVoice: true });
        break;

      case 'lion':
        // 아쉬운 사자 "으응..."
        playSample('growl', { volume: 1.0, rate: 0.68, duration: 0.3, isCharVoice: true });
        playSample('oops', { volume: 0.7, rate: 0.95, delay: 0.34, isCharVoice: true });
        break;

      case 'dragon':
        playSample('disconnect', { volume: 0.9, rate: 0.9, duration: 0.28, isCharVoice: true });
        playSample('grunt', { volume: 0.9, rate: 0.62, delay: 0.32, isCharVoice: true });
        break;

      case 'robot_mini':
      case 'robot_tank':
      case 'robot_jet':
      case 'robot_ufo':
        // 로봇 배터리 다운 / 신호 끊김 사운드!
        playSample('disconnect', {
          volume: 1.0,
          rate: charId === 'robot_tank' ? 0.82 : (charId === 'robot_ufo' ? 1.15 : 1.0),
          isCharVoice: true
        });
        break;
    }
  }

  // 목표 층수 도달 시 아이가 바로 알아차리는 "딩동댕~!" 출발 유도 알림음
  function playGoalReady() {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;
    const notes = [659.25, 880.0, 1174.66]; // 미 - 라 - 높은 레!
    notes.forEach((f, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const t = now + idx * 0.1;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.32, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(gain);
      gain.connect(getOutputNode(ac));
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  // 계단 한 칸 오를 때마다 나는 경쾌한 코인 소리 ("띠링!")
  function playCoin(stepIndex = 0) {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const pitchBoost = 1 + Math.min(stepIndex, 24) * 0.015;
    const f1 = 987.77 * pitchBoost;
    const f2 = 1318.51 * pitchBoost;

    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.setValueAtTime(f2, now + 0.065);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.3, now + 0.012);
    gain.gain.setValueAtTime(0.3, now + 0.065);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

    const osc2 = ac.createOscillator();
    const gain2 = ac.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(f1 * 2, now);
    osc2.frequency.setValueAtTime(f2 * 2, now + 0.065);
    gain2.gain.setValueAtTime(0.09, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc2.connect(gain2);
    gain2.connect(getOutputNode(ac));

    osc.start(now);
    osc.stop(now + 0.36);
    osc2.start(now);
    osc2.stop(now + 0.28);
  }

  function playColorPop(colorIndex = 0) {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const baseFreq = RAINBOW_NOTES[colorIndex % RAINBOW_NOTES.length];
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.75, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.06);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + 0.22);
  }

  function playSlimeDrop(intensity = 0.75) {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const power = Math.min(Math.max(intensity, 0.35), 1.0);

    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175 * (0.85 + power * 0.25), now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.23);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.3 * power, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    const osc2 = ac.createOscillator();
    const gain2 = ac.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(340, now + 0.03);
    osc2.frequency.exponentialRampToValueAtTime(560, now + 0.12);

    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.setValueAtTime(0.12 * power, now + 0.03);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc2.connect(gain2);
    gain2.connect(getOutputNode(ac));

    osc.start(now);
    osc.stop(now + 0.25);
    osc2.start(now + 0.03);
    osc2.stop(now + 0.16);
  }

  function playSlimeConfirm() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.18);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.26);

    gain.gain.setValueAtTime(0.34, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + 0.3);
  }

  function playStretch(widthRatio = 0.5) {
    const ac = ensureContext();
    if (!ac) return;

    const perfNow = performance.now();
    if (perfNow - lastStretchTime < 65) return;
    lastStretchTime = perfNow;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    const freq = 220 + (1 - Math.min(Math.max(widthRatio, 0), 1)) * 240;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.linearRampToValueAtTime(freq * 1.08, now + 0.05);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + 0.065);
  }

  function playTurnAround() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(380, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.11);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + 0.17);
  }

  function playBlocked() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const notes = [392, 349.23, 293.66];
    notes.forEach((freq, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const t = now + idx * 0.15;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.94, t + 0.13);

      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);

      osc.connect(gain);
      gain.connect(getOutputNode(ac));
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  function playCollapse() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.55);

    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + 0.6);
  }

  function playUndo() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.12);

    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + 0.15);
  }

  function playFanfare() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const melody = [
      { f: 523.25, t: 0.0, d: 0.14 },
      { f: 659.25, t: 0.14, d: 0.14 },
      { f: 783.99, t: 0.28, d: 0.14 },
      { f: 1046.5, t: 0.43, d: 0.45 }
    ];

    melody.forEach((n) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);

      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.32, now + n.t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);

      osc.connect(gain);
      gain.connect(getOutputNode(ac));
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  return {
    ensureContext,
    setEnabled,
    isEnabled,
    setVolume,
    getVolume,
    playCoin,
    playColorPop,
    playSlimeDrop,
    playSlimeConfirm,
    playStretch,
    playTurnAround,
    playBlocked,
    playCollapse,
    playUndo,
    playFanfare,
    playGoalReady,
    playCharStep,
    playCharJump,
    playCharWin,
    playCharFail
  };
})();
