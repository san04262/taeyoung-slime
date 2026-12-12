// 동물들과 로봇들 캐릭터 데이터 및 귀여운 Canvas 2D 벡터 렌더러
const CharacterSystem = (() => {
  const CHARACTERS = [
    {
      id: 'dog',
      name: '멍멍 강아지',
      emoji: '🐶',
      kind: '동물',
      unlockStage: 0,
      primary: '#f4a261',
      secondary: '#7f4f24',
      accent: '#ff6b6b'
    },
    {
      id: 'robot_mini',
      name: '삐뽀 미니로봇',
      emoji: '🤖',
      kind: '로봇',
      unlockStage: 0,
      primary: '#56cfe1',
      secondary: '#2b59c3',
      accent: '#ffe66d'
    },
    {
      id: 'cat',
      name: '야옹 고양이',
      emoji: '🐱',
      kind: '동물',
      unlockStage: 0,
      primary: '#ffd166',
      secondary: '#f77f00',
      accent: '#ff8fab'
    },
    {
      id: 'robot_tank',
      name: '튼튼 네모로봇',
      emoji: '🦾',
      kind: '로봇',
      unlockStage: 0,
      primary: '#90be6d',
      secondary: '#2d6a4f',
      accent: '#ff9f1c'
    },
    {
      id: 'dino',
      name: '쿵쿵 아기공룡',
      emoji: '🦖',
      kind: 'STAGE 5 보상',
      unlockStage: 5,
      primary: '#52b788',
      secondary: '#1b4332',
      accent: '#ffd166'
    },
    {
      id: 'robot_jet',
      name: '슈웅 제트로봇',
      emoji: '🚀',
      kind: 'STAGE 10 보상',
      unlockStage: 10,
      primary: '#ff5d8f',
      secondary: '#5e60ce',
      accent: '#00f5d4'
    },
    {
      id: 'lion',
      name: '어흥 아기사자',
      emoji: '🦁',
      kind: 'STAGE 20 보상',
      unlockStage: 20,
      primary: '#ffb703',
      secondary: '#ca6702',
      accent: '#fb8500'
    },
    {
      id: 'robot_ufo',
      name: '윙윙 우주로봇',
      emoji: '🛸',
      kind: 'STAGE 30 보상',
      unlockStage: 30,
      primary: '#9b5de5',
      secondary: '#3a0ca3',
      accent: '#00bbf9'
    },
    {
      id: 'dragon',
      name: '반짝 황금드래곤',
      emoji: '🐉',
      kind: 'STAGE 40 보상',
      unlockStage: 40,
      primary: '#ffd60a',
      secondary: '#ff8500',
      accent: '#ff006e'
    }
  ];

  function getCharacters() {
    return CHARACTERS;
  }

  function getById(id) {
    return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /**
   * 캐릭터 그리기 (발바닥 기준 좌표 x, y)
   * state: { dir: 1|-1, animTime, mood: 'idle'|'walk'|'jump'|'happy'|'confused', bubble: ''|'!'|'?', scaleX, scaleY }
   */
  function drawCharacter(ctx, charId, x, y, state = {}) {
    const ch = getById(charId);
    const dir = state.dir || 1;
    const t = state.animTime || 0;
    const mood = state.mood || 'idle';
    const sx = state.scaleX || 1;
    const sy = state.scaleY || 1;

    ctx.save();
    ctx.translate(x, y);

    // 그림자
    ctx.fillStyle = 'rgba(0, 25, 60, 0.18)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 16 * sx, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 걸을 때 통통거림
    const walkBob = mood === 'walk' ? Math.abs(Math.sin(t * 14)) * 4 : (mood === 'happy' ? Math.abs(Math.sin(t * 12)) * 8 : Math.sin(t * 4) * 1.2);
    ctx.translate(0, -walkBob);
    ctx.scale(dir * sx, sy);

    const legSwing = mood === 'walk' ? Math.sin(t * 16) * 5 : 0;

    if (ch.id.startsWith('robot')) {
      drawRobot(ctx, ch, t, mood, legSwing);
    } else if (ch.id === 'dino' || ch.id === 'dragon') {
      drawDinoOrDragon(ctx, ch, t, mood, legSwing);
    } else {
      drawAnimal(ctx, ch, t, mood, legSwing);
    }

    ctx.restore();

    // 말풍선 (! 또는 ?) - 좌우 반전 안 되도록 바깥에서 그림
    if (state.bubble) {
      drawSpeechBubble(ctx, x, y - 54 - walkBob, state.bubble);
    }
  }

  function drawAnimal(ctx, ch, t, mood, legSwing) {
    // 꼬리 살랑살랑
    ctx.save();
    ctx.translate(-12, -14);
    ctx.rotate(Math.sin(t * 12) * 0.35 - 0.4);
    ctx.fillStyle = ch.secondary;
    drawRoundRect(ctx, -10, -3, 12, 6, 3);
    ctx.fill();
    ctx.restore();

    // 다리 2개
    ctx.fillStyle = ch.secondary;
    drawRoundRect(ctx, -9 + legSwing, -9, 7, 10, 3.5);
    ctx.fill();
    drawRoundRect(ctx, 3 - legSwing, -9, 7, 10, 3.5);
    ctx.fill();

    // 아기사자 갈기
    if (ch.id === 'lion') {
      ctx.fillStyle = ch.secondary;
      ctx.strokeStyle = '#2b2d42';
      ctx.lineWidth = 2;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * 14, -24 + Math.sin(ang) * 13, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // 통통한 몸통 & 머리
    ctx.fillStyle = ch.primary;
    ctx.strokeStyle = '#2b2d42';
    ctx.lineWidth = 2.2;
    drawRoundRect(ctx, -15, -36, 30, 29, 13);
    ctx.fill();
    ctx.stroke();

    // 배 무늬
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.ellipse(2, -16, 9, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // 귀 (강아지는 축 처진 귀, 고양이는 뾰족 귀)
    if (ch.id === 'cat') {
      ctx.fillStyle = ch.primary;
      // 왼쪽 귀
      ctx.beginPath();
      ctx.moveTo(-12, -33);
      ctx.lineTo(-15, -45);
      ctx.lineTo(-4, -36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // 오른쪽 귀
      ctx.beginPath();
      ctx.moveTo(4, -36);
      ctx.lineTo(13, -45);
      ctx.lineTo(13, -33);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = ch.secondary;
      drawRoundRect(ctx, -17, -36, 8, 15, 4);
      ctx.fill();
      ctx.stroke();
      drawRoundRect(ctx, 8, -36, 7, 13, 3.5);
      ctx.fill();
      ctx.stroke();
    }

    // 얼굴 표정
    drawCuteFace(ctx, 4, -25, mood, ch.accent);
  }

  function drawRobot(ctx, ch, t, mood, legSwing) {
    // 제트로봇 부스터 불꽃
    if (ch.id === 'robot_jet' && (mood === 'jump' || mood === 'happy' || mood === 'walk')) {
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(-16, -15);
      ctx.lineTo(-24 - Math.random() * 6, -11);
      ctx.lineTo(-15, -7);
      ctx.closePath();
      ctx.fill();
    }

    // 바퀴 또는 다리
    ctx.fillStyle = '#343a40';
    if (ch.id === 'robot_tank') {
      drawRoundRect(ctx, -15, -9, 30, 9, 4.5);
      ctx.fill();
      ctx.fillStyle = '#adb5bd';
      for (let i = -10; i <= 10; i += 10) {
        ctx.beginPath();
        ctx.arc(i, -4.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      drawRoundRect(ctx, -9 + legSwing, -9, 6, 9, 2);
      ctx.fill();
      drawRoundRect(ctx, 3 - legSwing, -9, 6, 9, 2);
      ctx.fill();
    }

    // 로봇 몸통
    ctx.fillStyle = ch.primary;
    ctx.strokeStyle = '#1d3557';
    ctx.lineWidth = 2.2;
    drawRoundRect(ctx, -15, -36, 30, 28, 7);
    ctx.fill();
    ctx.stroke();

    if (ch.id === 'robot_ufo') {
      ctx.fillStyle = ch.accent;
      ctx.beginPath();
      ctx.ellipse(0, -13, 21, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 안테나 반짝임
    ctx.strokeStyle = '#1d3557';
    ctx.beginPath();
    ctx.moveTo(0, -36);
    ctx.lineTo(0, -44);
    ctx.stroke();

    ctx.fillStyle = Math.sin(t * 10) > 0 ? ch.accent : '#ff4d6d';
    ctx.beginPath();
    ctx.arc(0, -46, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 로봇 디지털 스크린 얼굴
    ctx.fillStyle = '#14213d';
    drawRoundRect(ctx, -10, -31, 22, 14, 4);
    ctx.fill();

    // LED 눈
    ctx.fillStyle = ch.accent;
    if (mood === 'confused') {
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('x x', -6, -21);
    } else if (mood === 'happy') {
      ctx.lineWidth = 2;
      ctx.strokeStyle = ch.accent;
      ctx.beginPath();
      ctx.arc(-3, -23, 3, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(6, -23, 3, Math.PI, 0);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-3, -24, 2.6, 0, Math.PI * 2);
      ctx.arc(6, -24, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 가슴 코어 램프
    ctx.fillStyle = ch.accent;
    ctx.beginPath();
    ctx.arc(1, -13, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDinoOrDragon(ctx, ch, t, mood, legSwing) {
    // 뾰족 등갈퀴 & 꼬리
    ctx.fillStyle = ch.accent;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-13, -32 + i * 7);
      ctx.lineTo(-21, -29 + i * 7);
      ctx.lineTo(-13, -25 + i * 7);
      ctx.closePath();
      ctx.fill();
    }

    // 황금 드래곤 날개
    if (ch.id === 'dragon') {
      ctx.save();
      ctx.translate(-8, -24);
      ctx.rotate(Math.sin(t * 14) * 0.25);
      ctx.fillStyle = '#ff006e';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-14, -12);
      ctx.lineTo(-10, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 통통한 꼬리
    ctx.fillStyle = ch.primary;
    ctx.strokeStyle = '#2b2d42';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-12, -18);
    ctx.lineTo(-24, -12);
    ctx.lineTo(-11, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 다리
    ctx.fillStyle = ch.secondary;
    drawRoundRect(ctx, -9 + legSwing, -9, 7, 10, 3);
    ctx.fill();
    drawRoundRect(ctx, 3 - legSwing, -9, 7, 10, 3);
    ctx.fill();

    // 몸통 + 공룡 주둥이
    ctx.fillStyle = ch.primary;
    drawRoundRect(ctx, -14, -37, 27, 29, 12);
    ctx.fill();
    ctx.stroke();

    drawRoundRect(ctx, 2, -33, 16, 13, 6);
    ctx.fill();
    ctx.stroke();

    // 눈 & 볼터치
    drawCuteFace(ctx, 4, -27, mood, '#ff758f');
  }

  function drawCuteFace(ctx, cx, cy, mood, cheekColor) {
    // 볼터치
    ctx.fillStyle = cheekColor;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(cx - 7, cy + 4, 3, 0, Math.PI * 2);
    ctx.arc(cx + 8, cy + 4, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#1d1e2c';
    ctx.strokeStyle = '#1d1e2c';
    ctx.lineWidth = 2;

    if (mood === 'happy') {
      // ^ ^ 웃는 눈
      ctx.beginPath();
      ctx.arc(cx - 4, cy, 3, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 5, cy, 3, Math.PI, 0);
      ctx.stroke();
    } else if (mood === 'confused') {
      // > < 당황한 눈
      ctx.beginPath();
      ctx.arc(cx - 4, cy, 2.8, 0, Math.PI * 2);
      ctx.arc(cx + 5, cy, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(cx - 4, cy, 2.7, 0, Math.PI * 2);
      ctx.arc(cx + 5, cy, 2.7, 0, Math.PI * 2);
      ctx.fill();
      // 눈동자 하이라이트
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 3.2, cy - 0.8, 1, 0, Math.PI * 2);
      ctx.arc(cx + 5.8, cy - 0.8, 1, 0, Math.PI * 2);
      ctx.fill();
    }

    // 입
    ctx.strokeStyle = '#1d1e2c';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    if (mood === 'confused') {
      ctx.arc(cx + 1, cy + 6, 2.5, 0, Math.PI * 2);
    } else {
      ctx.arc(cx + 1, cy + 3.5, 3, 0.1 * Math.PI, 0.9 * Math.PI);
    }
    ctx.stroke();
  }

  function drawSpeechBubble(ctx, x, y, text) {
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = text === '!' ? '#ff9f1c' : (text === '👀' ? '#3a86ff' : '#ef476f');
    ctx.lineWidth = 3;

    drawRoundRect(ctx, -17, -25, 34, 25, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = text === '!' ? '#ff6b00' : (text === '👀' ? '#1d53b8' : '#d90429');
    ctx.font = '900 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, -12);

    ctx.restore();
  }

  return {
    getCharacters,
    getById,
    drawCharacter
  };
})();
