// 5개 테마 월드 × 10스테이지 = 총 50스테이지 구성 (별 등급 스트레스 없이 클리어 도장 방식!)
const StageSystem = (() => {
  const SLIME_H = 36;

  const WORLDS = [
    {
      id: 1,
      name: '초록 잔디 숲',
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
      name: '쿵쿵 공룡 사막',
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
      name: '뭉게 구름 하늘',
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
      name: '반짝 얼음 왕국',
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
      name: '성층권 로켓 기지',
      emoji: '🚀',
      range: [41, 50],
      groundTop: '#adb5bd',
      groundMid: '#6c757d',
      groundBot: '#2b2d42',
      skyLowTop: '#2b5876',
      skyLowBot: '#b5c6e0'
    }
  ];

  // 지형 블록 생성 헬퍼: floorLevel(0=바닥 위 1층 높이 차지, 1=2층 높이 위치...)
  function block(left, right, floorLevel, kind) {
    return {
      left,
      right,
      bottomY: floorLevel * SLIME_H,
      topY: (floorLevel + 1) * SLIME_H,
      kind, // 'stump' | 'rock' | 'cloud' | 'ice' | 'pad'
      isTerrain: true
    };
  }

  // 1 ~ 50 스테이지 정의 생성
  const STAGES = [];

  for (let s = 1; s <= 50; s++) {
    const worldIdx = Math.floor((s - 1) / 10);
    const world = WORLDS[worldIdx];
    const inWorld = ((s - 1) % 10) + 1; // 1..10
    let goalFloors = 4;
    let terrain = [];
    let tip = '';

    if (world.id === 1) {
      // 월드 1 (1~10): 초록 잔디 숲 - 기초부터 차근차근 (3층 -> 9층)
      const goals = [3, 4, 4, 5, 5, 6, 6, 7, 8, 9];
      goalFloors = goals[inWorld - 1];
      if (inWorld === 3) {
        terrain = [block(280, 420, 0, 'stump')];
        tip = '나무 그루터기 위나 옆에 슬라임을 자유롭게 쌓아보세요!';
      } else if (inWorld === 6) {
        terrain = [block(200, 310, 0, 'stump'), block(390, 500, 0, 'stump')];
        tip = '두 그루터기 사이에 긴 슬라임 다리를 놓아도 돼요!';
      } else if (inWorld === 9) {
        terrain = [block(260, 440, 0, 'stump'), block(310, 390, 1, 'stump')];
        tip = '계단 언덕을 디딤돌 삼아 높이 올라가 보세요!';
      }
    } else if (world.id === 2) {
      // 월드 2 (11~20): 공룡 사막 - 바위 기둥 & 다리 연결 (5층 -> 11층)
      const goals = [5, 6, 6, 7, 8, 8, 9, 10, 10, 11];
      goalFloors = goals[inWorld - 1];
      if (inWorld % 3 === 1) {
        terrain = [block(170, 270, 0, 'rock'), block(430, 530, 0, 'rock')];
        tip = '양쪽 바위 기둥을 활용해서 튼튼한 계단을 만들어 보세요!';
      } else if (inWorld % 3 === 2) {
        terrain = [block(300, 410, 0, 'rock'), block(320, 390, 1, 'rock')];
        tip = '사막 바위 옆에 보조 슬라임 계단을 붙여주면 쉽게 올라가요!';
      } else {
        terrain = [
          block(150, 240, 0, 'rock'),
          block(150, 220, 1, 'rock'),
          block(460, 550, 0, 'rock')
        ];
        tip = '막힌 바위 옆에 슬라임을 쌓아 다리와 계단을 만들어 주세요!';
      }
    } else if (world.id === 3) {
      // 월드 3 (21~30): 구름 하늘 - 공중 구름 발판 징검다리 (7층 -> 13층, 대기권 진입!)
      const goals = [7, 8, 8, 9, 9, 10, 11, 11, 12, 13];
      goalFloors = goals[inWorld - 1];
      if (inWorld % 2 === 1) {
        terrain = [
          block(210, 350, 2, 'cloud'),
          block(360, 500, 4, 'cloud')
        ];
        tip = '☁️ 떠 있는 구름 발판까지 계단을 잇고, 구름 위에도 슬라임을 쌓아보세요!';
      } else {
        terrain = [
          block(150, 280, 2, 'cloud'),
          block(420, 550, 3, 'cloud'),
          block(270, 430, 5, 'cloud')
        ];
        tip = '구름 섬들을 징검다리처럼 연결하면 성층권 하늘까지 올라갈 수 있어요!';
      }
    } else if (world.id === 4) {
      // 월드 4 (31~40): 얼음 왕국 - 얼음 계단과 높은 성층권 도전 (8층 -> 14층)
      const goals = [8, 9, 9, 10, 10, 11, 12, 13, 13, 14];
      goalFloors = goals[inWorld - 1];
      if (inWorld % 3 === 1) {
        terrain = [
          block(250, 450, 0, 'ice'),
          block(250, 450, 1, 'ice')
        ];
        tip = '❄️ 2층짜리 얼음 벽은 바로 못 올라가요! 옆에 1층 보조 슬라임을 놓아주세요!';
      } else if (inWorld % 3 === 2) {
        terrain = [
          block(140, 250, 1, 'ice'),
          block(300, 410, 3, 'ice'),
          block(450, 560, 5, 'ice')
        ];
        tip = '얼음 발판 사이사이에 슬라임 계단을 놓아 길을 이어보세요!';
      } else {
        terrain = [
          block(180, 270, 0, 'ice'),
          block(430, 520, 0, 'ice'),
          block(260, 440, 3, 'ice')
        ];
        tip = '기둥과 공중 얼음 섬을 활용해 대기권 높이까지 올라가 봐요!';
      }
    } else {
      // 월드 5 (41~50): 성층권 로켓 기지 -> 대기권을 뚫고 별빛 우주로! (11층 -> 16층)
      const goals = [11, 12, 12, 13, 13, 14, 14, 15, 15, 16];
      goalFloors = goals[inWorld - 1];
      if (inWorld % 2 === 1) {
        terrain = [
          block(200, 500, 0, 'pad'),
          block(250, 420, 4, 'cloud'),
          block(310, 460, 8, 'cloud')
        ];
        tip = '🚀 발사대에서 출발해 대기권을 넘어 별이 반짝이는 우주까지 쌓아 올려요!';
      } else {
        terrain = [
          block(150, 270, 0, 'pad'),
          block(430, 550, 0, 'pad'),
          block(230, 470, 4, 'pad'),
          block(270, 430, 8, 'cloud')
        ];
        tip = '🌌 조금만 더 높이 쌓으면 별똥별과 행성이 있는 우주에 도착해요!';
      }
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
      // 자유 놀이터 모드
      return {
        num: 0,
        worldId: 1,
        worldName: '자유 놀이터',
        worldEmoji: '🌈',
        goalFloors: Infinity,
        terrain: [],
        tip: '슬라임 개수 제한 없이 하늘·대기권·우주까지 마음껏 쌓고 [🚀 출발!]을 눌러보세요!'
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
