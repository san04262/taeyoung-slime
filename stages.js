// 5개 테마 월드 × 10스테이지 = 총 50스테이지 구성
// 고도 스케일: 1~20층(지상 하늘) -> 21~40층(대기권·성층권) -> 41층+(깊은 우주)
const StageSystem = (() => {
  const SLIME_H = 36;

  const WORLDS = [
    {
      id: 1,
      name: '초록 잔디 숲 (지상)',
      emoji: '🌿',
      range: [1, 10],
      groundTop: '#9ef01a',
      groundMid: '#52b788',
      groundBot: '#1b4332',
      skyLowTop: '#4cc9f0',
      skyLowBot: '#d8f3dc'
    },
    {
      id: 2,
      name: '쿵쿵 공룡 사막 (상공)',
      emoji: '🏜️',
      range: [11, 20],
      groundTop: '#ffd166',
      groundMid: '#f4a261',
      groundBot: '#bc6c25',
      skyLowTop: '#48cae4',
      skyLowBot: '#ffedd8'
    },
    {
      id: 3,
      name: '뭉게 구름 산맥 (높은 하늘)',
      emoji: '☁️',
      range: [21, 30],
      groundTop: '#caf0f8',
      groundMid: '#90e0ef',
      groundBot: '#0077b6',
      skyLowTop: '#3a86ff',
      skyLowBot: '#e0fbfc'
    },
    {
      id: 4,
      name: '성층권 얼음 봉우리 (대기권)',
      emoji: '❄️',
      range: [31, 40],
      groundTop: '#ffffff',
      groundMid: '#a2d2ff',
      groundBot: '#3a5a9b',
      skyLowTop: '#4361ee',
      skyLowBot: '#edf6f9'
    },
    {
      id: 5,
      name: '우주 엘리베이터 기지 (우주)',
      emoji: '🚀',
      range: [41, 50],
      groundTop: '#adb5bd',
      groundMid: '#6c757d',
      groundBot: '#2b2d42',
      skyLowTop: '#2b5876',
      skyLowBot: '#b5c6e0'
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

  // 높은 고도 스테이지용 등반 가능한 계단식 기지 언덕 생성 (아이가 40개씩 직접 안 쌓아도 대기권·우주 구간에서 놀 수 있게!)
  function buildSteppedMountain(heightLevels, kind, alignMode = 'pyramid') {
    const arr = [];
    const step = 10; // MIN_LEDGE(8) 이상이라 캐릭터가 한 칸씩 밟고 올라갈 수 있음
    for (let lv = 0; lv < heightLevels; lv++) {
      if (alignMode === 'left') {
        arr.push(block(45, 645 - lv * (step + 3), lv, kind));
      } else if (alignMode === 'right') {
        arr.push(block(55 + lv * (step + 3), 655, lv, kind));
      } else {
        arr.push(block(36 + lv * step, 664 - lv * step, lv, kind));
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
      // 월드 1 (1~10): 지상 하늘 (목표 3층 -> 10층)
      const goals = [3, 4, 4, 5, 5, 6, 7, 8, 9, 10];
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
        terrain = buildSteppedMountain(2, 'stump');
        tip = '언덕 위에서 9층 골인 깃발까지 계단을 이어 보세요!';
      }
    } else if (world.id === 2) {
      // 월드 2 (11~20): 높은 상공 하늘 (목표 8층 -> 18층)
      const baseH = Math.floor(inWorld * 0.7); // 0 ~ 7층 바위 언덕
      goalFloors = baseH + 6 + Math.floor(inWorld / 3); // 약 6~10칸 직접 조립 -> 최고 17층
      terrain = buildSteppedMountain(baseH, 'rock', inWorld % 2 === 0 ? 'left' : 'pyramid');
      if (inWorld % 3 === 1 && baseH >= 1) {
        const topYIdx = baseH;
        terrain.push(block(210, 300, topYIdx, 'rock'), block(400, 490, topYIdx, 'rock'));
        tip = '두 바위 기둥 사이에 슬라임 다리를 놓아 더 높이 올라가요!';
      } else {
        tip = '사막 바위 언덕 위에서 높은 구름 하늘까지 쌓아 올려요!';
      }
    } else if (world.id === 3) {
      // 월드 3 (21~30): 구름 산맥 -> 대기권 진입! (목표 18층 -> 29층)
      const baseH = 11 + inWorld; // 12 ~ 21층 구름 산맥 기지
      goalFloors = baseH + 6 + (inWorld % 3); // 19 ~ 29층 (20층 넘어 대기권 진입!)
      terrain = buildSteppedMountain(baseH, 'cloud', inWorld % 3 === 0 ? 'right' : 'pyramid');
      tip = '☁️ 20층을 넘으면 하늘이 점점 깊어지며 대기권으로 들어가요!';
    } else if (world.id === 4) {
      // 월드 4 (31~40): 성층권 얼음 봉우리 (21~40층 대기권 구간! 목표 28층 -> 40층)
      const baseH = 20 + inWorld; // 21 ~ 30층 얼음 봉우리
      goalFloors = baseH + 7 + (inWorld % 3); // 29 ~ 40층 (40층 지구의 푸른 대기권 경계선!)
      terrain = buildSteppedMountain(baseH, 'ice', inWorld % 2 === 0 ? 'left' : 'pyramid');
      tip = '❄️ 성층권 대기권이에요! 40층 푸른 대기권 빛띠를 향해 쌓아보세요!';
    } else {
      // 월드 5 (41~50): 우주 엘리베이터 기지 (41층+ 깊은 우주 구간! 목표 42층 -> 55층)
      const baseH = 33 + inWorld; // 34 ~ 43층 우주 엘리베이터 발사 기지 (넓은 스텝 사용)
      goalFloors = baseH + 8 + Math.floor(inWorld / 3); // 42 ~ 54층 (별·행성·별똥별 우주!)
      // 40층 이상에서도 정상 폭이 넉넉하도록 완만한 좌/우 교차 계단 기지 생성
      const arr = [];
      for (let lv = 0; lv < baseH; lv++) {
        const shrink = Math.min(220, lv * 5.2);
        // 홀짝 층마다 좌우 10px 단차를 두어 폭을 넓게 유지하면서도 100% 등반 가능하게 구성!
        const shift = (lv % 2 === 0) ? -6 : 6;
        arr.push(block(45 + shrink + shift, 655 - shrink + shift, lv, 'pad'));
      }
      terrain = arr;
      tip = '🚀 대기권을 넘어 별과 행성·별똥별이 반짝이는 진짜 우주에 도착했어요!';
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
        tip: '1~20층 하늘 → 21~40층 대기권 → 41층+ 우주까지 마음껏 쌓고 [🚀 출발!]을 눌러보세요!'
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
