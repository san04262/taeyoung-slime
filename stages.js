// 5개 테마 월드 × 10스테이지 = 총 50스테이지 구성
// 고도 구간:
// - 1 ~ 10층(→20층): 지상과 낮은 하늘 (산·언덕·나무 풍경)
// - 20 ~ 40층: 밝고 푸른 구름 하늘 (뭉게구름·열기구·비행기)
// - 40 ~ 60층: 대기권·성층권 (코발트 블루 -> 기상관측 기구 -> 60층 푸른 대기권 빛띠)
// - 60층 이상: 깊은 우주 (별·은하수 성운·별똥별·초승달·인공위성·행성)
const StageSystem = (() => {
  const SLIME_H = 36;

  const WORLDS = [
    {
      id: 1,
      name: '초록 잔디 숲 (지상과 하늘)',
      emoji: '🌿',
      range: [1, 10],
      groundTop: '#9ef01a',
      groundMid: '#52b788',
      groundBot: '#1b4332',
      skyLowTop: '#48bfe3',
      skyLowBot: '#e8f8f5'
    },
    {
      id: 2,
      name: '쿵쿵 공룡 사막 (지상 언덕)',
      emoji: '🏜️',
      range: [11, 20],
      groundTop: '#ffd166',
      groundMid: '#f4a261',
      groundBot: '#bc6c25',
      skyLowTop: '#4cc9f0',
      skyLowBot: '#fff3e0'
    },
    {
      id: 3,
      name: '뭉게 구름 상공 (20~40층 하늘)',
      emoji: '☁️',
      range: [21, 30],
      groundTop: '#caf0f8',
      groundMid: '#90e0ef',
      groundBot: '#0077b6',
      skyLowTop: '#38b6ff',
      skyLowBot: '#dff6ff'
    },
    {
      id: 4,
      name: '성층권 얼음 봉우리 (40~60층 대기권)',
      emoji: '❄️',
      range: [31, 40],
      groundTop: '#ffffff',
      groundMid: '#a2d2ff',
      groundBot: '#3a5a9b',
      skyLowTop: '#3a86ff',
      skyLowBot: '#edf6f9'
    },
    {
      id: 5,
      name: '우주 엘리베이터 기지 (60층+ 우주)',
      emoji: '🚀',
      range: [41, 50],
      groundTop: '#adb5bd',
      groundMid: '#6c757d',
      groundBot: '#2b2d42',
      skyLowTop: '#3a86ff',
      skyLowBot: '#dbeafe'
    }
  ];

  function block(left, right, floorLevel, kind) {
    return {
      left,
      right,
      bottomY: floorLevel * SLIME_H,
      topY: (floorLevel + 1) * SLIME_H,
      kind,
      isTerrain: true
    };
  }

  // 아무리 높은 고도(30~65층)까지 기지가 올라가도 상단 폭이 320px 이상 넓게 유지되며 100% 등반 가능한 기지 타워 생성
  function buildTallSteppedBase(heightLevels, kind) {
    const arr = [];
    for (let lv = 0; lv < heightLevels; lv++) {
      if (lv < 14) {
        // 1~14층까지는 완만하게 좁아지는 산 모양
        const inset = lv * 10;
        arr.push(block(40 + inset, 660 - inset, lv, kind));
      } else {
        // 15층 이상부터는 폭(330px)을 유지한 채 좌우 12px 지그재그 계단 단차 유지
        const shift = (lv % 2 === 0) ? -6 : 6;
        arr.push(block(185 + shift, 515 + shift, lv, kind));
      }
    }
    return arr;
  }

  const STAGES = [];

  for (let s = 1; s <= 50; s++) {
    const worldIdx = Math.floor((s - 1) / 10);
    const world = WORLDS[worldIdx];
    const inWorld = ((s - 1) % 10) + 1;
    let goalFloors = 3;
    let terrain = [];
    let tip = '';

    if (world.id === 1) {
      // 월드 1 (1~10): 1~10층 지상과 하늘 (목표 3층 -> 10층)
      const goals = [3, 4, 4, 5, 6, 6, 7, 8, 9, 10];
      goalFloors = goals[inWorld - 1];
      if (inWorld === 1) {
        tip = '🏁 3층 골인 깃발까지 슬라임을 쌓으면 [🚀 출발!] 버튼이 반짝여요!';
      } else if (inWorld === 3) {
        terrain = [block(270, 430, 0, 'stump')];
        tip = '그루터기 위나 옆에 슬라임을 쌓아 골인 깃발까지 올라가 보세요!';
      } else if (inWorld === 6) {
        terrain = [block(190, 300, 0, 'stump'), block(400, 510, 0, 'stump')];
        tip = '이미 놓은 슬라임도 다시 클릭하면 잡아서 옮길 수 있어요!';
      } else if (inWorld === 9) {
        terrain = buildTallSteppedBase(2, 'stump');
        tip = '언덕 위에서 9층 골인 깃발까지 계단을 이어 보세요!';
      }
    } else if (world.id === 2) {
      // 월드 2 (11~20): 지상 언덕에서 높은 하늘 초입으로 (목표 10층 -> 20층)
      const baseH = 2 + Math.floor(inWorld * 0.9); // 2 ~ 11층 사막 바위 언덕
      goalFloors = baseH + 6 + Math.floor(inWorld / 4); // 9 ~ 19층
      terrain = buildTallSteppedBase(baseH, 'rock');
      tip = '🏜️ 사막 바위산 꼭대기 위로 올라가 높은 하늘을 향해 쌓아보세요!';
    } else if (world.id === 3) {
      // 월드 3 (21~30): 20~40층 푸른 구름 하늘 구간! (기지 15~29층 -> 목표 22~38층)
      const baseH = 14 + Math.floor(inWorld * 1.5); // 15 ~ 29층 구름 기지
      goalFloors = baseH + 6 + (inWorld % 3);       // 22 ~ 37층 (푸른 구름·열기구·비행기 하늘!)
      terrain = buildTallSteppedBase(baseH, 'cloud');
      tip = '☁️ 여기는 20~40층 푸른 구름 하늘이에요! 열기구와 비행기가 지나가요!';
    } else if (world.id === 4) {
      // 월드 4 (31~40): 40~60층 대기권·성층권 구간! (기지 34~50층 -> 목표 42~59층)
      const baseH = 33 + Math.floor(inWorld * 1.7); // 34 ~ 50층 성층권 얼음 봉우리
      goalFloors = baseH + 7 + (inWorld % 3);       // 42 ~ 59층 (성층권 코발트 하늘 & 60층 대기권 빛띠!)
      terrain = buildTallSteppedBase(baseH, 'ice');
      tip = '❄️ 40~60층 대기권에 들어왔어요! 하늘빛이 점점 깊어지고 있어요!';
    } else {
      // 월드 5 (41~50): 60층 이상 깊은 우주 구간! (기지 53~67층 -> 목표 62~77층)
      const baseH = 52 + Math.floor(inWorld * 1.5); // 53 ~ 67층 우주 엘리베이터 기지
      goalFloors = baseH + 8 + Math.floor(inWorld / 4); // 61 ~ 77층 (60층 넘어 진짜 별빛 우주!)
      terrain = buildTallSteppedBase(baseH, 'pad');
      tip = '🚀 60층 대기권을 돌파해 별·은하수·행성이 반짝이는 우주에 도착했어요!';
    }

    STAGES.push({
      num: s,
      worldId: world.id,
      worldName: world.name,
      worldEmoji: world.emoji,
      goalFloors,
      terrain,
      tip
    });
  }

  function getWorlds() {
    return WORLDS;
  }

  function getWorldForStage(stageNum) {
    if (stageNum <= 0) return WORLDS[0];
    const idx = Math.min(WORLDS.length - 1, Math.max(0, Math.floor((stageNum - 1) / 10)));
    return WORLDS[idx];
  }

  function getStage(stageNum) {
    if (stageNum <= 0) {
      return {
        num: 0,
        worldId: 1,
        worldName: '자유 놀이터',
        worldEmoji: '🌈',
        goalFloors: Infinity,
        terrain: [],
        tip: '1~10층 지상 → 20~40층 하늘 → 40~60층 대기권 → 60층+ 우주까지 마음껏 쌓아보세요!'
      };
    }
    return STAGES[Math.min(STAGES.length, Math.max(1, stageNum)) - 1];
  }

  function getAllStages() {
    return STAGES;
  }

  return {
    getWorlds,
    getWorldForStage,
    getStage,
    getAllStages
  };
})();
