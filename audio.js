// 실제 녹음된 동물·공룡·로봇 오디오 샘플(sounds/) + Web Audio API 하이브리드 사운드 엔진
const SoundFX = (() => {
  let ctx = null;
  let enabled = true;
  let lastStretchTime = 0;
  let lastStepSoundMs = 0;
  let stepToggle = false;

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

  function decodeSingle(key) {
    if (!ctx || decodedBuffers[key] || !rawArrayBuffers[key] || !ctx.decodeAudioData) return;
    try {
      const copy = rawArrayBuffers[key].slice(0);
      ctx.decodeAudioData(
        copy,
        (buf) => {
          decodedBuffers[key] = buf;
        },
        () => {}
      );
    } catch (_) {}
  }

  function ensureContext() {
    startPreload();
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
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

  function setEnabled(val) {
    enabled = val;
    if (enabled) ensureContext();
  }

  function isEnabled() {
    return enabled;
  }

  /**
   * 실제 녹음 샘플 재생 헬퍼
   * opts: { volume, rate, offset, duration, delay }
   */
  function playSample(key, opts = {}) {
    if (!enabled) return false;
    const ac = ensureContext();
    const vol = opts.volume !== undefined ? opts.volume : 1.0;
    const rate = opts.rate !== undefined ? opts.rate : 1.0;
    const offset = opts.offset || 0;
    const delay = opts.delay || 0;

    // 1. Web Audio 디코딩된 버퍼로 무지연 고음질 재생
    if (ac && decodedBuffers[key] && ac.createBufferSource) {
      const src = ac.createBufferSource();
      const gain = ac.createGain();
      src.buffer = decodedBuffers[key];
      src.playbackRate.setValueAtTime(rate, ac.currentTime + delay);

      const startT = ac.currentTime + delay;
      const maxDur = Math.max(0.05, (decodedBuffers[key].duration - offset) / rate);
      const playDur = opts.duration ? Math.min(opts.duration, maxDur) : maxDur;

      gain.gain.setValueAtTime(vol, startT);
      // 끝부분이 뚝 끊기지 않도록 자연스러운 페이드아웃
      if (opts.duration && playDur > 0.06) {
        gain.gain.setValueAtTime(vol, startT + playDur - 0.04);
        gain.gain.exponentialRampToValueAtTime(0.01, startT + playDur);
      }

      src.connect(gain);
      gain.connect(ac.destination);
      src.start(startT, offset, opts.duration ? opts.duration * rate : undefined);
      return true;
    }

    // 2. 로컬 file:// 실행이거나 아직 디코딩 전일 때 HTMLAudioElement 폴백 재생
    if (htmlAudioPool[key]) {
      const runHtmlAudio = () => {
        try {
          const clone = htmlAudioPool[key].cloneNode();
          clone.volume = Math.min(1, Math.max(0, vol));
          clone.playbackRate = rate;
          if (offset > 0) clone.currentTime = offset;
          const p = clone.play();
          if (p && p.catch) p.catch(() => {});
          if (opts.duration) {
            setTimeout(() => {
              try { clone.pause(); } catch (_) {}
            }, opts.duration * 1000);
          }
        } catch (_) {}
      };
      if (delay > 0) setTimeout(runHtmlAudio, delay * 1000);
      else runHtmlAudio();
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
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + dur + 0.015);
  }

  // ---------------- 캐릭터 고유 음성 4종 (이동 / 점프 / 성공 / 실패) ----------------

  // 1) 이동할 때 (약하지 않고 캐릭터 특징이 확실히 들리도록 실제 울음/구동음 재생!)
  function playCharStep(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;

    const perfNow = performance.now();
    // 실제 동물 소리가 겹쳐서 시끄럽지 않으면서도 또렷하게 들리는 리듬 간격 (230ms)
    if (perfNow - lastStepSoundMs < 230) return;
    lastStepSoundMs = perfNow;

    stepToggle = !stepToggle;
    const rateVar = stepToggle ? 1.08 : 0.98;

    switch (charId) {
      case 'dog':
        // 강아지: 발걸음 + 실제 강아지 짧은 "멍! 왕!" 추임새
        playFootThump(220, 110, 0.055, 0.25);
        if (!playSample(stepToggle ? 'dog1' : 'dog2', { volume: 0.78, rate: 1.15 * rateVar })) {
          playFootThump(380, 210, 0.07, 0.25);
        }
        break;

      case 'cat':
        // 고양이: 사뿐 발걸음 + 실제 아기고양이 짧은 "냐! 냐!"
        playFootThump(290, 180, 0.045, 0.2);
        if (!playSample('meow2', { volume: 0.72, rate: 1.32 * rateVar, duration: 0.22 })) {
          playFootThump(620, 480, 0.08, 0.22);
        }
        break;

      case 'dino':
        // 공룡: 묵직한 "쿵!" 발구름 + 실제 공룡 숨소리/으르렁
        playFootThump(135, 44, 0.095, 0.42);
        playSample('grunt', { volume: 0.75, rate: 1.05 * rateVar, duration: 0.22 });
        break;

      case 'lion':
        // 사자: 탄력 있는 발걸음 + 실제 맹수 짧은 "으르렁"
        playFootThump(180, 85, 0.065, 0.3);
        playSample('growl', { volume: 0.75, rate: 1.15 * rateVar, duration: 0.22 });
        break;

      case 'dragon':
        // 황금드래곤: 웅장한 발걸음 + 마법 반짝이 스텝
        playFootThump(150, 60, 0.08, 0.32);
        playSample('magic', { volume: 0.65, rate: 1.4 * rateVar, duration: 0.2 });
        break;

      case 'robot_mini':
        // 미니로봇: 또렷한 실제 SF 로봇 전자 비프 스텝
        if (!playSample('robot_beep', { volume: 0.75, rate: 1.18 * rateVar, offset: stepToggle ? 0 : 0.18, duration: 0.16 })) {
          playFootThump(520, 660, 0.05, 0.22);
        }
        break;

      case 'robot_tank':
        // 네모로봇: 실제 서보모터·기어 구동음 "위잉-철컥!"
        playFootThump(120, 75, 0.06, 0.28);
        playSample('buzz_whir', { volume: 0.82, rate: 1.0 * rateVar, duration: 0.2 });
        break;

      case 'robot_jet':
        // 제트로봇: 실제 제트 추진 분사음 "슈욱! 슈욱!"
        if (!playSample('space_flyby', { volume: 0.82, rate: 1.35 * rateVar, offset: 0.08, duration: 0.2 })) {
          playFootThump(340, 520, 0.06, 0.24);
        }
        break;

      case 'robot_ufo':
        // 우주로봇: UFO 반중력 파동음 "띠용~"
        if (!playSample('teleport2', { volume: 0.78, rate: 1.25 * rateVar, duration: 0.18 })) {
          playFootThump(600, 760, 0.06, 0.22);
        }
        break;

      default:
        playFootThump(210, 100, 0.055, 0.25);
        break;
    }
  }

  // 2) 점프할 때 (캐릭터 선택 시 인사 소리로도 사용!)
  function playCharJump(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;

    switch (charId) {
      case 'dog':
        if (!playSample('dog1', { volume: 1.0, rate: 1.04 })) {
          playFootThump(350, 580, 0.12, 0.3);
        }
        break;

      case 'cat':
        if (!playSample('meow2', { volume: 1.0, rate: 1.02 })) {
          playFootThump(520, 820, 0.16, 0.3);
        }
        break;

      case 'dino':
        if (!playSample('dino_roar', { volume: 1.0, rate: 1.22, offset: 0.05, duration: 0.55 })) {
          playSample('growl', { volume: 1.0, rate: 0.95 });
        }
        break;

      case 'lion':
        if (!playSample('lion_roar', { volume: 1.0, rate: 1.12, offset: 0.05, duration: 0.55 })) {
          playSample('growl', { volume: 1.0, rate: 1.05 });
        }
        break;

      case 'dragon':
        playSample('magic', { volume: 0.85, rate: 1.15, duration: 0.5 });
        if (!playSample('dino_roar', { volume: 0.92, rate: 0.92, offset: 0.05, duration: 0.55 })) {
          playFootThump(440, 880, 0.18, 0.28);
        }
        break;

      case 'robot_mini':
        if (!playSample('robot_beep', { volume: 0.95, rate: 1.08, duration: 0.45 })) {
          playFootThump(660, 1200, 0.12, 0.25);
        }
        break;

      case 'robot_tank':
        if (!playSample('buzz_whir', { volume: 1.0, rate: 1.05 })) {
          playFootThump(150, 360, 0.16, 0.28);
        }
        break;

      case 'robot_jet':
        if (!playSample('space_flyby', { volume: 1.0, rate: 1.08, duration: 0.65 })) {
          playFootThump(280, 820, 0.18, 0.28);
        }
        break;

      case 'robot_ufo':
        if (!playSample('teleport2', { volume: 1.0, rate: 1.0 })) {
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

    switch (charId) {
      case 'dog':
        // 신나서 연속으로 멍! 왕! 멍!!
        playSample('dog1', { volume: 1.0, rate: 1.05, delay: 0.05 });
        playSample('dog2', { volume: 1.0, rate: 1.12, delay: 0.24 });
        playSample('dog1', { volume: 1.0, rate: 1.2, delay: 0.44 });
        break;

      case 'cat':
        // 기분 최고 야옹~! 냐앙~!
        playSample('meow1', { volume: 1.0, rate: 1.04, delay: 0.05 });
        playSample('meow2', { volume: 1.0, rate: 1.16, delay: 0.62 });
        break;

      case 'dino':
        // 우렁찬 승리 공룡 포효!
        playSample('dino_roar', { volume: 1.0, rate: 1.05, offset: 0.02, duration: 1.35, delay: 0.05 });
        break;

      case 'lion':
        // 멋진 백수의 왕 승리 포효!
        playSample('lion_roar', { volume: 1.0, rate: 1.0, offset: 0.02, duration: 1.35, delay: 0.05 });
        break;

      case 'dragon':
        // 황금 마법 축포 + 드래곤 승리 포효!
        playSample('magic', { volume: 1.0, rate: 1.0, delay: 0.02 });
        playSample('dino_roar', { volume: 0.95, rate: 0.88, offset: 0.02, duration: 1.3, delay: 0.12 });
        break;

      case 'robot_mini':
        playSample('connect', { volume: 1.0, rate: 1.05, delay: 0.04 });
        playSample('robot_beep', { volume: 0.95, rate: 1.22, delay: 0.32 });
        break;

      case 'robot_tank':
        playSample('connect', { volume: 1.0, rate: 0.95, delay: 0.04 });
        playSample('buzz_whir', { volume: 0.95, rate: 1.25, delay: 0.28 });
        break;

      case 'robot_jet':
        playSample('space_flyby', { volume: 1.0, rate: 1.0, delay: 0.02 });
        playSample('connect', { volume: 0.95, rate: 1.15, delay: 0.35 });
        break;

      case 'robot_ufo':
        playSample('teleport2', { volume: 1.0, rate: 1.15, delay: 0.03 });
        playSample('magic', { volume: 0.9, rate: 1.2, delay: 0.25 });
        break;
    }
  }

  // 4) 실패(막히거나 무너졌을 때) 캐릭터 고유 아쉬워하는 소리!
  function playCharFail(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;

    switch (charId) {
      case 'dog':
        // 시무룩한 강아지 "멍... 끼잉..."
        playSample('dog2', { volume: 0.95, rate: 0.72, delay: 0.02 });
        playSample('oops', { volume: 0.75, rate: 1.0, delay: 0.22 });
        break;

      case 'cat':
        // 실제 애절한 고양이 "미야아옹..."
        if (!playSample('cat_plead', { volume: 1.0, rate: 0.94, duration: 1.2 })) {
          playSample('meow1', { volume: 0.95, rate: 0.75 });
        }
        break;

      case 'dino':
        // 힘 빠지는 공룡 "크르르..."
        playSample('grunt', { volume: 1.0, rate: 0.72 });
        playSample('oops', { volume: 0.7, rate: 0.92, delay: 0.28 });
        break;

      case 'lion':
        // 아쉬운 사자 "으응..."
        playSample('growl', { volume: 1.0, rate: 0.68 });
        playSample('oops', { volume: 0.7, rate: 0.95, delay: 0.28 });
        break;

      case 'dragon':
        playSample('disconnect', { volume: 0.9, rate: 0.9 });
        playSample('grunt', { volume: 0.9, rate: 0.6, delay: 0.15 });
        break;

      case 'robot_mini':
      case 'robot_tank':
      case 'robot_jet':
      case 'robot_ufo':
        // 로봇 배터리 다운 / 신호 끊김 사운드!
        playSample('disconnect', {
          volume: 1.0,
          rate: charId === 'robot_tank' ? 0.82 : (charId === 'robot_ufo' ? 1.15 : 1.0)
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
      gain.connect(ac.destination);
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
    gain.connect(ac.destination);
    osc2.connect(gain2);
    gain2.connect(ac.destination);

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

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(gain);
    gain.connect(ac.destination);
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
    gain.connect(ac.destination);
    osc2.connect(gain2);
    gain2.connect(ac.destination);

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

    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(ac.destination);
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

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

    osc.connect(gain);
    gain.connect(ac.destination);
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

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(ac.destination);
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

      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17);

      osc.connect(gain);
      gain.connect(ac.destination);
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

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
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

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(ac.destination);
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
      gain.gain.linearRampToValueAtTime(0.28, now + n.t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + n.t);
      osc.stop(now + n.t + n.d + 0.02);
    });
  }

  return {
    ensureContext,
    setEnabled,
    isEnabled,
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
