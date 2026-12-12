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

  // 노이즈 버퍼 헬퍼 (제트 분사 / 날개 퍼덕임 사운드용)
  let noiseBuf = null;
  function getNoiseBuffer(ac) {
    if (noiseBuf) return noiseBuf;
    if (!ac.createBuffer || !ac.sampleRate) return null;
    const len = Math.floor(ac.sampleRate * 0.3);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noiseBuf = buf;
    return buf;
  }

  let stepAlt = false;
  let lastStepSoundMs = 0;

  // 캐릭터별 이동(걸음/구동) 효과음
  function playCharStep(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;

    const perfNow = performance.now();
    if (perfNow - lastStepSoundMs < 110) return;
    lastStepSoundMs = perfNow;

    stepAlt = !stepAlt;
    const altMul = stepAlt ? 1.0 : 0.91;
    const now = ac.currentTime;

    if (charId === 'robot_mini') {
      // 미니로봇: 귀여운 서보모터 "위잉-틱"
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(440 * altMul, now);
      osc.frequency.linearRampToValueAtTime(550 * altMul, now + 0.038);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (charId === 'robot_tank') {
      // 네모로봇: 궤도 바퀴 "드르륵-철컥"
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(105 * altMul, now);
      osc.frequency.linearRampToValueAtTime(145 * altMul, now + 0.05);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (charId === 'robot_jet') {
      // 제트로봇: 호버 추진 "슈욱"
      const buf = getNoiseBuffer(ac);
      if (buf && ac.createBufferSource) {
        const src = ac.createBufferSource();
        src.buffer = buf;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(750 * altMul, now);
        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ac.destination);
        src.start(now);
        src.stop(now + 0.065);
      } else {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340 * altMul, now);
        osc.frequency.linearRampToValueAtTime(460 * altMul, now + 0.05);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.06);
      }
    } else if (charId === 'robot_ufo') {
      // 우주로봇: 반중력 비행접시 "윙~"
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(580 * altMul, now);
      osc.frequency.exponentialRampToValueAtTime(690 * altMul, now + 0.055);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } else if (charId === 'dino') {
      // 아기공룡: 묵직하고 귀여운 발구름 "쿵! 쿵!"
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(130 * altMul, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.075);
      gain.gain.setValueAtTime(0.24, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (charId === 'cat') {
      // 고양이: 사뿐사뿐 부드러운 젤리 발소리
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(290 * altMul, now);
      osc.frequency.exponentialRampToValueAtTime(185, now + 0.04);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    } else if (charId === 'dragon') {
      // 황금드래곤: 날개 발걸음 + 반짝임
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(980 * altMul, now);
      osc.frequency.exponentialRampToValueAtTime(1320 * altMul, now + 0.05);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.065);
    } else {
      // 강아지(dog) & 아기사자(lion): 총총총 경쾌한 동물 발걸음
      const baseF = charId === 'lion' ? 165 : 210;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseF * altMul, now);
      osc.frequency.exponentialRampToValueAtTime(95, now + 0.048);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  }

  // 캐릭터별 점프 / 인사 특징 효과음 (강아지 "멍!", 고양이 "야옹~", 로봇 전자음/부스터 등!)
  function playCharJump(charId = 'dog') {
    const ac = ensureContext();
    if (!ac) return;
    const now = ac.currentTime;

    if (charId === 'dog') {
      // 강아지: 귀엽고 경쾌한 "멍!" (Bark!)
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(590, now + 0.038);
      osc.frequency.exponentialRampToValueAtTime(230, now + 0.125);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(880, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.28, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.135);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.145);
    } else if (charId === 'cat') {
      // 고양이: 애교 섞인 "야옹~" (Meow!)
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(510, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.075);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.21);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1150, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.26, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (charId === 'robot_mini') {
      // 미니로봇: 귀여운 디지털 전자음 "삐리릿!"
      const notes = [680, 960, 1340];
      notes.forEach((f, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        const t = now + idx * 0.042;
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.11, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.05);
      });
    } else if (charId === 'robot_tank') {
      // 네모로봇: 묵직한 유압 스프링 점프 "철컥-부우웅!"
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.17);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(720, now);

      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (charId === 'dino') {
      // 아기공룡: 씩씩한 "크앙~!"
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(370, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(150, now + 0.19);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.25, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.21);
    } else if (charId === 'robot_jet') {
      // 제트로봇: 제트 부스터 점화 "슈우우웅!"
      const buf = getNoiseBuffer(ac);
      if (buf && ac.createBufferSource) {
        const src = ac.createBufferSource();
        src.buffer = buf;
        const filter = ac.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(450, now);
        filter.frequency.exponentialRampToValueAtTime(1750, now + 0.2);
        const gain = ac.createGain();
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ac.destination);
        src.start(now);
        src.stop(now + 0.23);
      }
      const osc = ac.createOscillator();
      const gain2 = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(790, now + 0.2);
      gain2.gain.setValueAtTime(0.14, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
      osc.connect(gain2);
      gain2.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (charId === 'lion') {
      // 아기사자: 당찬 "어-흥!"
      const osc = ac.createOscillator();
      const filter = ac.createBiquadFilter();
      const gain = ac.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(195, now);
      osc.frequency.exponentialRampToValueAtTime(330, now + 0.055);
      osc.frequency.exponentialRampToValueAtTime(250, now + 0.1);
      osc.frequency.exponentialRampToValueAtTime(380, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.22);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(860, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.25, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } else if (charId === 'robot_ufo') {
      // 우주로봇: UFO 비행접시 워블 "우워어엉~!"
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.linearRampToValueAtTime(880, now + 0.06);
      osc.frequency.linearRampToValueAtTime(610, now + 0.12);
      osc.frequency.linearRampToValueAtTime(1020, now + 0.18);
      osc.frequency.linearRampToValueAtTime(740, now + 0.22);

      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);

      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      // 황금드래곤: 신비로운 날개 도약 + 황금 차임 "샤라랑~!"
      const notes = [880, 1174.66, 1567.98];
      notes.forEach((f, idx) => {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        const t = now + idx * 0.045;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.15, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    }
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
    playCharStep,
    playCharJump
  };
})();
