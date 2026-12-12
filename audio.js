// Web Audio API 기반 효과음 신디사이저 (외부 오디오 파일 없이 모든 브라우저/태블릿에서 즉시 재생)
const SoundFX = (() => {
  let ctx = null;
  let enabled = true;
  let lastStretchTime = 0;

  const RAINBOW_NOTES = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77]; // 도레미파솔라시

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = val;
    if (enabled) ensureContext();
  }

  function isEnabled() {
    return enabled;
  }

  // 계단 한 칸 오를 때마다 나는 경쾌한 코인 소리 ("띠링!")
  function playCoin(stepIndex = 0) {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    // 층이 올라갈수록 아주 살짝씩 음이 높아져서 등반 쾌감 상승
    const pitchBoost = 1 + Math.min(stepIndex, 20) * 0.018;
    const f1 = 987.77 * pitchBoost;  // B5
    const f2 = 1318.51 * pitchBoost; // E6

    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.setValueAtTime(f2, now + 0.07);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.012);
    gain.gain.setValueAtTime(0.32, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    // 반짝이는 배음 추가
    const osc2 = ac.createOscillator();
    const gain2 = ac.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(f1 * 2, now);
    osc2.frequency.setValueAtTime(f2 * 2, now + 0.07);
    gain2.gain.setValueAtTime(0.1, now);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(gain);
    gain.connect(ac.destination);
    osc2.connect(gain2);
    gain2.connect(ac.destination);

    osc.start(now);
    osc.stop(now + 0.38);
    osc2.start(now);
    osc2.stop(now + 0.3);
  }

  // 무지개 색상 선택 시 물방울 도레미파솔라시 사운드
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

  // 마우스/터치로 슬라임을 놓아 착지할 때 나는 말랑한 슬라임 사운드 ("철퍽~ 물컹!")
  function playSlimeDrop(intensity = 0.75) {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const power = Math.min(Math.max(intensity, 0.35), 1.0);

    // 1. 묵직하고 말랑한 바디 착지음
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(175 * (0.85 + power * 0.25), now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.065);
    osc.frequency.exponentialRampToValueAtTime(195, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(135, now + 0.23);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28 * power, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    // 2. 물방울 같은 젤리 고음 방울 소리
    const osc2 = ac.createOscillator();
    const gain2 = ac.createGain();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(340, now + 0.03);
    osc2.frequency.exponentialRampToValueAtTime(560, now + 0.12);

    gain2.gain.setValueAtTime(0.001, now);
    gain2.gain.setValueAtTime(0.11 * power, now + 0.03);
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

  // 슬라임 확인(놓기) 시 말랑한 착지음 ("철퍽~ 통!")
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

  // 슬라임 늘리기/줄이기 시 부드러운 고무/젤리 사운드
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

  // 한쪽이 막혀 반대 방향으로 돌아갈 때 ("뿅!")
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

  // 양쪽 다 막혀 못 올라갈 때 ("띠로리~")
  function playBlocked() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const notes = [392, 349.23, 293.66];
    notes.forEach((freq, idx) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const t = now + idx * 0.16;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.94, t + 0.14);

      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.19);
    });
  }

  // 무게중심이 무너져 슬라임 탑이 쓰러질 때 ("우와앙~ 물컹")
  function playCollapse() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.55);

    // 로우패스 필터로 부드럽고 익살스러운 슬라임 느낌
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(750, now);

    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  // 되돌리기 효과음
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

  // 스테이지 클리어 팡파르!
  function playFanfare() {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime;
    const melody = [
      { f: 523.25, t: 0.0, d: 0.14 },  // 도
      { f: 659.25, t: 0.14, d: 0.14 }, // 미
      { f: 783.99, t: 0.28, d: 0.14 }, // 솔
      { f: 1046.5, t: 0.43, d: 0.45 }  // 높은 도!
    ];

    melody.forEach((n) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.f, now + n.t);

      gain.gain.setValueAtTime(0.001, now + n.t);
      gain.gain.linearRampToValueAtTime(0.3, now + n.t + 0.015);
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
    playFanfare
  };
})();
