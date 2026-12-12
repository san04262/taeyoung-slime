// 태영이의 무지개 슬라임 계단 쌓기 - 50 스테이지 & 2D 자유 조립 엔진
(() => {
  const WORLD_W = 700;
  const GROUND_H = 68;
  const SLIME_H = 36;
  const PLAY_LEFT = 30;
  const PLAY_RIGHT = 670;
  const MIN_SLIME_W = 46;
  const MAX_SLIME_W = 590;
  const DEFAULT_FIRST_W = 220;
  const GRAVITY = 1650;
  const MIN_CONTACT_OVERLAP = 8;
  const MIN_LEDGE = 8;
  const PLATFORM_MERGE_GAP = 14; // 같은 층에 나란히 놓은 슬라임끼리 걸어 건널 수 있는 간격

  const RAINBOW_COLORS = [
    { name: '빨강', main: '#ff595e', dark: '#c92a2a', light: '#ffadb0' },
    { name: '주황', main: '#ff924c', dark: '#d95d1e', light: '#ffd0b0' },
    { name: '노랑', main: '#ffca3a', dark: '#cc9200', light: '#fff0a8' },
    { name: '초록', main: '#7ae582', dark: '#2b9348', light: '#c8f7cc' },
    { name: '파랑', main: '#38b6ff', dark: '#0077b6', light: '#ade4ff' },
    { name: '남색', main: '#6c63ff', dark: '#3f37c9', light: '#b8b5ff' },
    { name: '보라', main: '#d946ef', dark: '#9319a8', light: '#f5b8ff' }
  ];

  // DOM 요소
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const canvasWrap = document.getElementById('canvasWrap');

  const openStageMapBtn = document.getElementById('openStageMapBtn');
  const stageWorldEmojiEl = document.getElementById('stageWorldEmoji');
  const stageLabelTextEl = document.getElementById('stageLabelText');
  const counterBadgeEl = document.getElementById('counterBadge');
  const currentHeightEl = document.getElementById('currentHeight');
  const targetHeightEl = document.getElementById('targetHeight');
  const usedSlimeCountEl = document.getElementById('usedSlimeCount');

  const rainbowPaletteEl = document.getElementById('rainbowPalette');
  const hintPill = document.getElementById('hintPill');
  const tiltWarning = document.getElementById('tiltWarning');
  const confirmBtn = document.getElementById('confirmBtn');
  const goClimbBtn = document.getElementById('goClimbBtn');
  const undoBtn = document.getElementById('undoBtn');
  const resetBtn = document.getElementById('resetBtn');
  const soundBtn = document.getElementById('soundBtn');
  const openCharModalBtn = document.getElementById('openCharModalBtn');
  const selectedCharEmojiEl = document.getElementById('selectedCharEmoji');

  const stageMapModal = document.getElementById('stageMapModal');
  const closeStageMapBtn = document.getElementById('closeStageMapBtn');
  const selectFreePlayBtn = document.getElementById('selectFreePlayBtn');
  const worldsContainer = document.getElementById('worldsContainer');

  const charModal = document.getElementById('charModal');
  const charGrid = document.getElementById('charGrid');
  const closeCharModalBtn = document.getElementById('closeCharModalBtn');

  const resultModal = document.getElementById('resultModal');
  const resultEmoji = document.getElementById('resultEmoji');
  const resultTitle = document.getElementById('resultTitle');
  const resultDesc = document.getElementById('resultDesc');
  const unlockBox = document.getElementById('unlockBox');
  const unlockCharInfo = document.getElementById('unlockCharInfo');
  const fixRetryBtn = document.getElementById('fixRetryBtn');
  const restartStageBtn = document.getElementById('restartStageBtn');
  const nextStageBtn = document.getElementById('nextStageBtn');

  // 클리어 진행도 로드 (별 등급 없이 클리어한 스테이지 번호 목록만 깔끔하게 저장)
  const clearedSet = new Set();
  try {
    const savedJson = localStorage.getItem('ty_slime_cleared_stages');
    if (savedJson) {
      JSON.parse(savedJson).forEach((n) => clearedSet.add(Number(n)));
    }
    // 이전 버전 진행도 호환
    const legacy = Number(localStorage.getItem('rainbow_slime_cleared_stage') || 0);
    for (let i = 1; i <= legacy; i++) clearedSet.add(i);
  } catch (_) {}

  function saveProgress() {
    try {
      localStorage.setItem('ty_slime_cleared_stages', JSON.stringify([...clearedSet]));
    } catch (_) {}
  }

  function getHighestClearedStage() {
    let maxS = 0;
    clearedSet.forEach((s) => {
      if (s > maxS) maxS = s;
    });
    return maxS;
  }

  function getMaxUnlockedStage() {
    return Math.min(50, Math.max(1, getHighestClearedStage() + 1));
  }

  // 게임 상태
  let currentStage = 1; // 1..50 스테이지, 0 = 자유 놀이터
  let stageConfig = StageSystem.getStage(1);
  let selectedColorIdx = 0;
  let selectedCharId = 'dog';
  let phase = 'STACKING'; // 'STACKING' | 'CLIMBING' | 'COLLAPSING' | 'DONE'

  // 지형 블록(고정) 및 플레이어가 놓은 슬라임 블록 배열 (개수 제한 없음!)
  let terrainBlocks = [];
  let slimeBlocks = [];
  let nextBlockUid = 1;
  let activeSlime = null;

  // 물리/기울기/붕괴 상태
  let currentTilt = 0;
  let targetTilt = 0;
  let unstableClusterIds = new Set();
  let tiltPivotX = 350;
  let tiltPivotY = 0;
  let warningLevel = 0;

  let collapseAngle = 0;
  let collapseVel = 0;
  let collapseClusterIds = new Set();
  let collapsePivotX = 350;
  let collapsePivotY = 0;
  let collapseDir = 1;
  let lastCollapseUndoable = false;

  // 뷰포트 & 카메라
  let viewW = 700;
  let viewH = 540;
  let renderScale = 1;
  let offsetX = 0;
  let cameraY = 0;
  let targetCameraY = 0;

  let dragState = null;

  // 등반 캐릭터 상태
  let climber = null;
  let paradeFriends = [];

  // 이펙트 & 우주 배경 요소들
  let coins = [];
  let confetti = [];
  const spaceStars = [];
  const shootingStars = [];
  let nextMeteorTimer = 2.2;

  // 성층권 상부(고도 290+)부터 깊은 우주(고도 1400+)까지 별 분포 생성
  for (let i = 0; i < 110; i++) {
    const isCrossStar = i % 4 === 0;
    spaceStars.push({
      x: 18 + Math.random() * (WORLD_W - 36),
      y: 290 + Math.random() * 1250,
      r: isCrossStar ? (2.2 + Math.random() * 2.6) : (1.0 + Math.random() * 1.9),
      isCross: isCrossStar,
      phase: Math.random() * Math.PI * 2,
      speed: 2.0 + Math.random() * 3.0,
      hue: i % 5 === 0 ? '#bae6fd' : (i % 7 === 0 ? '#fde68a' : '#ffffff')
    });
  }

  // ---------------- 초기화 ----------------
  function init() {
    buildRainbowPalette();
    bindEvents();
    handleResize();
    startStage(getMaxUnlockedStage());
    requestAnimationFrame(loop);
  }

  function buildRainbowPalette() {
    rainbowPaletteEl.innerHTML = '';
    RAINBOW_COLORS.forEach((c, idx) => {
      const btn = document.createElement('button');
      btn.className = 'color-swatch' + (idx === selectedColorIdx ? ' selected' : '');
      btn.style.background = `radial-gradient(circle at 35% 30%, ${c.light}, ${c.main} 62%, ${c.dark})`;
      btn.title = `${c.name} 슬라임`;
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        SoundFX.ensureContext();
        selectColor(idx, true);
      });
      rainbowPaletteEl.appendChild(btn);
    });
  }

  function selectColor(idx, playSound = false) {
    selectedColorIdx = idx;
    const swatches = rainbowPaletteEl.querySelectorAll('.color-swatch');
    swatches.forEach((el, i) => {
      el.classList.toggle('selected', i === idx);
    });
    if (activeSlime) {
      activeSlime.colorIdx = idx;
      activeSlime.pulse = 1;
    }
    if (playSound) {
      SoundFX.playColorPop(idx);
    }
  }

  function startStage(stageNum) {
    currentStage = stageNum;
    stageConfig = StageSystem.getStage(stageNum);

    terrainBlocks = stageConfig.terrain.map((t, i) => ({
      ...t,
      uid: `T_${i}`
    }));
    slimeBlocks = [];
    nextBlockUid = 1;
    coins = [];
    confetti = [];
    paradeFriends = [];
    climber = null;
    lastCollapseUndoable = false;

    currentTilt = 0;
    targetTilt = 0;
    unstableClusterIds = new Set();
    collapseClusterIds = new Set();
    warningLevel = 0;
    collapseAngle = 0;
    collapseVel = 0;
    cameraY = 0;
    targetCameraY = 0;
    phase = 'STACKING';

    resultModal.classList.add('hidden');
    stageMapModal.classList.add('hidden');
    tiltWarning.classList.add('hidden');

    selectColor(0, false);
    spawnNextActiveSlime();
    updateHintText();
    updateHUD();
  }

  // 현재 쌓인 구조물(지형 + 슬라임)의 최고 층수 계산
  function getCurrentMaxFloor() {
    let maxTop = 0;
    for (const b of slimeBlocks) {
      if (b.topY > maxTop) maxTop = b.topY;
    }
    if (slimeBlocks.length > 0) {
      for (const t of terrainBlocks) {
        if (t.topY > maxTop) maxTop = t.topY;
      }
    }
    return Math.round(maxTop / SLIME_H);
  }

  function getAllPlacedBlocks() {
    return [...terrainBlocks, ...slimeBlocks];
  }

  // 2D 충돌 없는 착지 높이 계산: [left, right] 구간에서 currentY 아래 가장 높은 블록 위(없으면 바닥 0)에 안착
  function findLandingY(left, right, currentY = Infinity) {
    const all = getAllPlacedBlocks();
    let surfaceY = 0;

    for (const b of all) {
      const overlap = Math.min(right, b.right) - Math.max(left, b.left);
      if (overlap >= MIN_CONTACT_OVERLAP && b.topY <= currentY + SLIME_H * 0.48) {
        if (b.topY > surfaceY) {
          surfaceY = b.topY;
        }
      }
    }

    // 혹시 다른 기존 블록과 몸통이 겹치면 겹치지 않는 위쪽 표면까지 자연스럽게 올림
    let guard = 0;
    while (guard++ < 40) {
      let bumped = false;
      for (const b of all) {
        const overlap = Math.min(right, b.right) - Math.max(left, b.left);
        const vertOverlap = surfaceY < b.topY - 1 && (surfaceY + SLIME_H) > b.bottomY + 1;
        if (overlap >= MIN_CONTACT_OVERLAP && vertOverlap) {
          surfaceY = b.topY;
          bumped = true;
        }
      }
      if (!bumped) break;
    }

    return surfaceY;
  }

  function clampHorizontalBounds(left, right) {
    const w = clamp(right - left, MIN_SLIME_W, MAX_SLIME_W);
    let l = left;
    let r = left + w;
    if (l < PLAY_LEFT) {
      l = PLAY_LEFT;
      r = l + w;
    }
    if (r > PLAY_RIGHT) {
      r = PLAY_RIGHT;
      l = r - w;
    }
    return { left: l, right: r };
  }

  // 새 슬라임 등장: 착지면보다 2층 높이 위에서 중력으로 툭 떨어지며 등장!
  function spawnNextActiveSlime(customWidth = null, customCenter = null, customRestY = null, skipDrop = false) {
    const lastSlime = slimeBlocks.length > 0 ? slimeBlocks[slimeBlocks.length - 1] : null;
    const defaultW = lastSlime
      ? clamp(lastSlime.right - lastSlime.left, 90, 260)
      : DEFAULT_FIRST_W;
    const width = clamp(customWidth !== null ? customWidth : defaultW, MIN_SLIME_W, MAX_SLIME_W);

    let center = WORLD_W / 2;
    if (customCenter !== null) {
      center = customCenter;
    } else if (lastSlime) {
      center = (lastSlime.left + lastSlime.right) / 2;
    }

    const clamped = clampHorizontalBounds(center - width / 2, center + width / 2);
    const restY = customRestY !== null
      ? customRestY
      : findLandingY(clamped.left, clamped.right, Infinity);
    const startY = skipDrop ? restY : restY + SLIME_H * 2;

    activeSlime = {
      left: clamped.left,
      right: clamped.right,
      y: startY,
      vy: 0,
      isFalling: !skipDrop,
      hasBounced: false,
      playSoundOnLand: !skipDrop,
      colorIdx: selectedColorIdx,
      pulse: 1,
      squish: 0,
      squishVel: 0
    };
  }

  // ---------------- 2D 다중 블록 접지면 물리 (다리·보조계단·바닥면 완전 지지 지원) ----------------
  function evaluate2DStability(slimes, terrains) {
    if (slimes.length === 0) {
      return {
        collapsed: false,
        tiltRad: 0,
        warningLevel: 0,
        clusterIds: new Set(),
        pivotX: WORLD_W / 2,
        pivotY: 0,
        dir: 1
      };
    }

    const allBlocks = [...terrains, ...slimes];

    // 위에서 아래로 질량 및 상부 연결 클러스터 누적
    const sortedSlimes = [...slimes].sort((a, b) => b.bottomY - a.bottomY);
    const accMass = new Map();
    const accWeightedX = new Map();
    const clusterMap = new Map();

    for (const s of sortedSlimes) {
      const w = s.right - s.left;
      const c = (s.left + s.right) / 2;
      accMass.set(s.uid, w);
      accWeightedX.set(s.uid, w * c);
      clusterMap.set(s.uid, new Set([s.uid]));
    }

    let worstTiltRad = 0;
    let worstWarn = 0;
    let worstCluster = new Set();
    let worstPivotX = WORLD_W / 2;
    let worstPivotY = 0;
    let worstDir = 1;

    for (const s of sortedSlimes) {
      // 바닥(bottomY === 0)에 놓인 블록은 평평한 땅이 받쳐주므로 스스로는 절대 기울지 않음
      if (s.bottomY <= 1) continue;

      // 바로 아래에서 s를 받치고 있는 모든 블록(지형 + 슬라임) 찾기 -> 양쪽 두 기둥 위 다리도 완벽 지지!
      const supports = [];
      for (const cand of allBlocks) {
        if (cand.uid === s.uid) continue;
        if (Math.abs(cand.topY - s.bottomY) <= 2) {
          const ov = Math.min(s.right, cand.right) - Math.max(s.left, cand.left);
          if (ov >= MIN_CONTACT_OVERLAP) {
            supports.push({ block: cand, overlap: ov });
          }
        }
      }

      const myCluster = clusterMap.get(s.uid);
      const totalM = accMass.get(s.uid);
      const comX = accWeightedX.get(s.uid) / totalM;

      if (supports.length === 0) {
        return {
          collapsed: true,
          tiltRad: 0.22,
          warningLevel: 2,
          clusterIds: myCluster,
          pivotX: (s.left + s.right) / 2,
          pivotY: s.bottomY,
          dir: 1
        };
      }

      // 다중 지지대의 전체 유효 받침 스팬 [spanLeft, spanRight]
      let spanLeft = Infinity;
      let spanRight = -Infinity;
      for (const sup of supports) {
        spanLeft = Math.min(spanLeft, Math.max(s.left, sup.block.left));
        spanRight = Math.max(spanRight, Math.min(s.right, sup.block.right));
      }

      // 클러스터 내 좌우 최대 돌출 확인
      let clusterMinL = s.left;
      let clusterMaxR = s.right;
      for (const sl of slimes) {
        if (myCluster.has(sl.uid)) {
          clusterMinL = Math.min(clusterMinL, sl.left);
          clusterMaxR = Math.max(clusterMaxR, sl.right);
        }
      }

      const rightOverhang = clusterMaxR - spanRight;
      const leftOverhang = spanLeft - clusterMinL;

      const collapseGrace = 4;
      if (rightOverhang > 1 && comX > spanRight + collapseGrace) {
        return {
          collapsed: true,
          tiltRad: 0.22,
          warningLevel: 2,
          clusterIds: myCluster,
          pivotX: spanRight,
          pivotY: s.bottomY,
          dir: 1
        };
      }
      if (leftOverhang > 1 && comX < spanLeft - collapseGrace) {
        return {
          collapsed: true,
          tiltRad: -0.22,
          warningLevel: 2,
          clusterIds: myCluster,
          pivotX: spanLeft,
          pivotY: s.bottomY,
          dir: -1
        };
      }

      // 아슬아슬 돌출 경고 체크 (바닥면이 받침 스팬 안에 다 닿아 있으면 0도!)
      const spanW = Math.max(10, spanRight - spanLeft);
      const edgeZone = Math.min(20, spanW * 0.3);
      if (rightOverhang > 1 && comX > spanRight - edgeZone) {
        const ratio = clamp((comX - (spanRight - edgeZone)) / (edgeZone + collapseGrace), 0, 1);
        const rad = ratio * 0.15;
        const warn = ratio > 0.55 ? 2 : 1;
        if (Math.abs(rad) > Math.abs(worstTiltRad)) {
          worstTiltRad = rad;
          worstWarn = warn;
          worstCluster = new Set(myCluster);
          worstPivotX = spanRight;
          worstPivotY = s.bottomY;
          worstDir = 1;
        }
      } else if (leftOverhang > 1 && comX < spanLeft + edgeZone) {
        const ratio = clamp(((spanLeft + edgeZone) - comX) / (edgeZone + collapseGrace), 0, 1);
        const rad = -ratio * 0.15;
        const warn = ratio > 0.55 ? 2 : 1;
        if (Math.abs(rad) > Math.abs(worstTiltRad)) {
          worstTiltRad = rad;
          worstWarn = warn;
          worstCluster = new Set(myCluster);
          worstPivotX = spanLeft;
          worstPivotY = s.bottomY;
          worstDir = -1;
        }
      }

      // 아래 받침 슬라임들에게 하중 분배 전달
      let totalOverlap = 0;
      for (const sup of supports) totalOverlap += sup.overlap;
      for (const sup of supports) {
        if (!sup.block.isTerrain && accMass.has(sup.block.uid)) {
          const share = sup.overlap / totalOverlap;
          accMass.set(sup.block.uid, accMass.get(sup.block.uid) + totalM * share);
          accWeightedX.set(sup.block.uid, accWeightedX.get(sup.block.uid) + accWeightedX.get(s.uid) * share);
          const parentSet = clusterMap.get(sup.block.uid);
          myCluster.forEach((id) => parentSet.add(id));
        }
      }
    }

    return {
      collapsed: false,
      tiltRad: worstTiltRad,
      warningLevel: worstWarn,
      clusterIds: worstCluster,
      pivotX: worstPivotX,
      pivotY: worstPivotY,
      dir: worstDir
    };
  }

  // ---------------- 슬라임 놓기 확정 (어디든 자유 배치, 개수 무제한!) ----------------
  function confirmActiveSlime() {
    if (phase !== 'STACKING' || !activeSlime) return;
    SoundFX.ensureContext();

    const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
    const newBlock = {
      uid: `S_${nextBlockUid++}`,
      left: activeSlime.left,
      right: activeSlime.right,
      bottomY: landingY,
      topY: landingY + SLIME_H,
      colorIdx: activeSlime.colorIdx,
      squish: -0.26,
      squishVel: 0,
      isTerrain: false
    };

    slimeBlocks.push(newBlock);
    activeSlime = null;
    SoundFX.playSlimeConfirm();

    const stability = evaluate2DStability(slimeBlocks, terrainBlocks);
    targetTilt = stability.tiltRad;
    unstableClusterIds = stability.clusterIds;
    tiltPivotX = stability.pivotX;
    tiltPivotY = stability.pivotY;
    warningLevel = stability.warningLevel;

    if (stability.collapsed) {
      triggerCollapse(stability);
      return;
    }

    const nextColor = (selectedColorIdx + 1) % RAINBOW_COLORS.length;
    selectColor(nextColor, false);
    spawnNextActiveSlime();
    updateHintText();
    updateHUD();
  }

  function triggerCollapse(stability) {
    phase = 'COLLAPSING';
    collapseDir = stability.dir || 1;
    collapseClusterIds = stability.clusterIds;
    collapsePivotX = stability.pivotX;
    collapsePivotY = stability.pivotY;
    collapseAngle = currentTilt;
    collapseVel = collapseDir * 0.55;
    lastCollapseUndoable = true;
    tiltWarning.classList.add('hidden');
    hintPill.textContent = '앗! 허공으로 너무 많이 삐져나와서 슬라임이 떨어졌어요!';
    SoundFX.playCollapse();
    updateHUD();

    setTimeout(() => {
      if (phase === 'COLLAPSING') {
        showResultModal({
          success: false,
          reason: 'collapse'
        });
      }
    }, 1050);
  }

  // ---------------- 2D 다중 플랫폼 캐릭터 등반 엔진 ----------------
  // 같은 층 높이에 인접하게 놓인 블록들을 하나의 걸어 다닐 수 있는 발판(Platform)으로 병합
  function buildPlatformsGraph() {
    const all = getAllPlacedBlocks();
    let maxLevel = 0;
    for (const b of all) {
      const lv = Math.round(b.topY / SLIME_H);
      if (lv > maxLevel) maxLevel = lv;
    }

    const byLevel = [];
    // Level 0 = 바닥
    byLevel[0] = [{
      id: 'P_0_0',
      level: 0,
      topY: 0,
      left: 12,
      right: WORLD_W - 12,
      bestReach: 0
    }];

    for (let lv = 1; lv <= maxLevel; lv++) {
      const segs = all
        .filter((b) => Math.round(b.topY / SLIME_H) === lv)
        .map((b) => ({ left: b.left, right: b.right }))
        .sort((a, b) => a.left - b.left);

      const merged = [];
      for (const seg of segs) {
        if (merged.length === 0) {
          merged.push({ ...seg });
        } else {
          const prev = merged[merged.length - 1];
          if (seg.left <= prev.right + PLATFORM_MERGE_GAP) {
            prev.right = Math.max(prev.right, seg.right);
          } else {
            merged.push({ ...seg });
          }
        }
      }

      byLevel[lv] = merged.map((m, idx) => ({
        id: `P_${lv}_${idx}`,
        level: lv,
        topY: lv * SLIME_H,
        left: m.left,
        right: m.right,
        bestReach: lv
      }));
    }

    // 위에서 아래로 역방향 도달 가능 최고 층수(bestReach) 계산 -> 갈림길에서 더 높이 올라갈 수 있는 계단을 똑똑하게 선택!
    for (let lv = maxLevel - 1; lv >= 0; lv--) {
      for (const p of byLevel[lv]) {
        let best = p.level;
        for (const q of (byLevel[lv + 1] || [])) {
          if (canClimbPlatformSide(p, q, 'left', byLevel) || canClimbPlatformSide(p, q, 'right', byLevel)) {
            if (q.bestReach > best) best = q.bestReach;
          }
        }
        p.bestReach = best;
      }
    }

    return { byLevel, maxLevel };
  }

  // 플랫폼 P(층 L)에서 플랫폼 Q(층 L+1)로 해당 면(side: 'left'|'right')에서 오를 수 있는지 판정
  function canClimbPlatformSide(P, Q, side, byLevel) {
    // 가로로 점프해 닿을 수 있는 범위인지 확인
    if (Q.left > P.right + 12 || Q.right < P.left - 12) return false;

    const upperPlatforms = byLevel[Q.level + 1] || [];

    if (side === 'left') {
      // 1) 아랫단(P)의 왼쪽에 딛고 뛸 단차(발판)가 있어야 함
      if (P.level === 0) {
        if (Q.left < PLAY_LEFT - 4) return false;
      } else {
        if ((Q.left - P.left) < MIN_LEDGE) return false;
      }
      // 2) Q 위에 바로 L+2 벽이 왼쪽 끝까지 덮고 있어서 착지 공간조차 없는지 체크 (바닥->1층 수직벽 우회용, 단 Q가 목표 층 이상이면 통과)
      const goalLv = stageConfig.goalFloors;
      if (P.level === 0 && Q.level < goalLv) {
        for (const r of upperPlatforms) {
          if (r.left <= Q.left + MIN_LEDGE - 1 && r.right >= Q.left + MIN_LEDGE) {
            return false;
          }
        }
      }
      return true;
    } else {
      if (P.level === 0) {
        if (Q.right > PLAY_RIGHT + 4) return false;
      } else {
        if ((P.right - Q.right) < MIN_LEDGE) return false;
      }
      const goalLv = stageConfig.goalFloors;
      if (P.level === 0 && Q.level < goalLv) {
        for (const r of upperPlatforms) {
          if (r.right >= Q.right - MIN_LEDGE + 1 && r.left <= Q.right - MIN_LEDGE) {
            return false;
          }
        }
      }
      return true;
    }
  }

  function inwardDirForSide(side) {
    return side === 'left' ? 1 : -1;
  }

  function startClimbing() {
    if (slimeBlocks.length === 0 && terrainBlocks.length === 0) return;
    phase = 'CLIMBING';
    activeSlime = null;
    tiltWarning.classList.add('hidden');
    updateHUD();

    const graph = buildPlatformsGraph();
    const lv1 = graph.byLevel[1] || [];
    const firstLeft = lv1.length > 0 ? lv1[0].left : 240;
    const startX = Math.max(16, firstLeft - 34);

    climber = {
      charId: selectedCharId,
      graph,
      currentPlatform: graph.byLevel[0][0],
      x: startX,
      y: 0,
      dir: 1,
      side: 'left',
      triedOpposite: false,
      action: 'APPROACH_FIRST',
      timer: 0,
      firstGoalX: Math.max(16, firstLeft - 14),
      jumpStartX: startX,
      jumpStartY: 0,
      jumpEndX: firstLeft + 14,
      jumpEndY: SLIME_H,
      jumpProgress: 0,
      nextPlatform: null,
      targetX: startX,
      mood: 'walk',
      bubble: '',
      stepsClimbed: 0,
      animTime: 0
    };

    hintPill.textContent = `${CharacterSystem.getById(selectedCharId).emoji} 영차영차! 만든 계단을 타고 올라가요!`;
  }

  function pickBestNextPlatform(P, side, byLevel) {
    const candidates = (byLevel[P.level + 1] || []).filter((q) =>
      canClimbPlatformSide(P, q, side, byLevel)
    );
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => b.bestReach - a.bestReach);
    return candidates[0];
  }

  function updateClimber(dt) {
    if (!climber) return;
    climber.animTime += dt;
    const walkSpeed = 245;
    const goalFloors = Number.isFinite(stageConfig.goalFloors)
      ? stageConfig.goalFloors
      : Math.max(1, climber.graph.maxLevel);

    switch (climber.action) {
      case 'APPROACH_FIRST': {
        const goalX = climber.firstGoalX;
        climber.mood = 'walk';
        climber.dir = goalX >= climber.x ? 1 : -1;
        if (Math.abs(goalX - climber.x) <= walkSpeed * dt) {
          climber.x = goalX;
          climber.dir = 1;
          climber.action = 'DECIDE';
          climber.timer = 0.08;
        } else {
          climber.x += Math.sign(goalX - climber.x) * walkSpeed * dt;
        }
        break;
      }

      case 'JUMP': {
        climber.mood = 'jump';
        climber.jumpProgress += dt / 0.34;
        const p = Math.min(1, climber.jumpProgress);
        climber.x = lerp(climber.jumpStartX, climber.jumpEndX, p);
        const arc = Math.sin(p * Math.PI) * 26;
        climber.y = lerp(climber.jumpStartY, climber.jumpEndY, p) + arc;

        if (p >= 1) {
          climber.x = climber.jumpEndX;
          climber.y = climber.jumpEndY;
          climber.currentPlatform = climber.nextPlatform;
          climber.stepsClimbed++;

          // 착지한 위치의 슬라임 출렁임 + 코인 먹는 소리 ("띠링!")
          for (const sb of slimeBlocks) {
            if (
              Math.abs(sb.topY - climber.y) < 3 &&
              climber.x >= sb.left - 8 &&
              climber.x <= sb.right + 8
            ) {
              sb.squish = -0.22;
            }
          }
          SoundFX.playCoin(climber.currentPlatform.level - 1);
          spawnCoinEffect(climber.x, climber.y + 34, climber.currentPlatform.level);

          climber.triedOpposite = false;
          climber.dir = inwardDirForSide(climber.side);
          climber.action = 'DECIDE';
          climber.timer = 0.08;
        }
        break;
      }

      case 'DECIDE': {
        climber.mood = 'idle';
        climber.dir = inwardDirForSide(climber.side);
        climber.timer -= dt;
        if (climber.timer > 0) break;

        const currP = climber.currentPlatform;

        // 목표 높이(결승선) 도달 성공!!
        if (currP.level >= goalFloors) {
          climber.targetX = (currP.left + currP.right) / 2;
          climber.action = 'WALK_TO_TOP_CENTER';
          break;
        }

        const oppSide = climber.side === 'left' ? 'right' : 'left';
        const bestSame = pickBestNextPlatform(currP, climber.side, climber.graph.byLevel);
        const bestOpp = pickBestNextPlatform(currP, oppSide, climber.graph.byLevel);

        // 현재 면에서 오를 수 있고, (반대편만 결승선에 닿는 막다른 함정이 아닌 경우) 현재 면으로 등반!
        const sameIsGood = bestSame && (
          bestSame.bestReach >= goalFloors ||
          !bestOpp ||
          bestSame.bestReach >= bestOpp.bestReach ||
          climber.triedOpposite
        );

        if (sameIsGood) {
          climber.bubble = '';
          const Q = bestSame;
          if (climber.side === 'left') {
            climber.jumpTakeOffX = currP.level === 0
              ? Math.max(14, Q.left - 14)
              : clamp(Q.left - 10, currP.left + 5, currP.right - 5);
            climber.pendingLandX = Q.level >= goalFloors
              ? Math.min((Q.left + Q.right) / 2, Q.left + 24)
              : Math.min(Q.right - 10, Q.left + 14);
          } else {
            climber.jumpTakeOffX = currP.level === 0
              ? Math.min(WORLD_W - 14, Q.right + 14)
              : clamp(Q.right + 10, currP.left + 5, currP.right - 5);
            climber.pendingLandX = Q.level >= goalFloors
              ? Math.max((Q.left + Q.right) / 2, Q.right - 24)
              : Math.max(Q.left + 10, Q.right - 14);
          }
          climber.nextPlatform = Q;
          climber.action = 'WALK_TO_TAKEOFF';
        } else if (!climber.triedOpposite) {
          // 왼쪽면(현재 면)에서 못 오르면 '!'를 띄우고 반대편(오른쪽)으로 이동!
          climber.triedOpposite = true;
          climber.bubble = '!';
          climber.action = 'TURN_PAUSE';
          climber.timer = 0.28;
          SoundFX.playTurnAround();
          const oppName = climber.side === 'left' ? '오른쪽(반대편)' : '왼쪽(반대편)';
          hintPill.textContent = `❗ 이쪽은 못 올라가네요! ${oppName}으로 가서 확인해 볼게요!`;
        } else {
          // 반대편 끝으로 가서 돌아보며 체크했는데도 더 올라갈 길이 없음 -> '?' 표시 후 안내!
          climber.bubble = '?';
          climber.mood = 'confused';
          climber.dir = inwardDirForSide(climber.side);
          climber.action = 'BLOCKED_END';
          climber.timer = 1.1;
          SoundFX.playBlocked();
          hintPill.textContent = '❓ 더 올라갈 계단이 없어요! 슬라임을 이어서 더 놓아볼까요?';
        }
        break;
      }

      case 'WALK_TO_TAKEOFF': {
        climber.mood = 'walk';
        const diff = climber.jumpTakeOffX - climber.x;
        if (Math.abs(diff) <= walkSpeed * dt) {
          climber.x = climber.jumpTakeOffX;
          climber.dir = inwardDirForSide(climber.side);
          beginJump(climber.pendingLandX, climber.nextPlatform.topY);
        } else {
          climber.dir = diff >= 0 ? 1 : -1;
          climber.x += Math.sign(diff) * walkSpeed * dt;
        }
        break;
      }

      case 'TURN_PAUSE': {
        climber.timer -= dt;
        if (climber.timer <= 0) {
          climber.side = climber.side === 'left' ? 'right' : 'left';
          const currP = climber.currentPlatform;
          if (currP.level === 0) {
            const lv1 = climber.graph.byLevel[1] || [];
            const minL = lv1.length > 0 ? Math.min(...lv1.map((p) => p.left)) : 200;
            const maxR = lv1.length > 0 ? Math.max(...lv1.map((p) => p.right)) : 500;
            climber.targetX = climber.side === 'left'
              ? Math.max(16, minL - 14)
              : Math.min(WORLD_W - 16, maxR + 14);
          } else {
            climber.targetX = climber.side === 'left'
              ? currP.left + 5
              : currP.right - 5;
          }
          climber.dir = climber.targetX >= climber.x ? 1 : -1;
          climber.action = 'CROSS_TO_OPPOSITE';
        }
        break;
      }

      case 'CROSS_TO_OPPOSITE': {
        climber.mood = 'walk';
        const diff = climber.targetX - climber.x;
        if (Math.abs(diff) <= walkSpeed * dt) {
          climber.x = climber.targetX;
          // 반대편 도착! 계단 쪽(오른쪽 끝이면 왼쪽 dir = -1)으로 휙 돌아보며 오를 수 있는지 확인·체크!
          climber.dir = inwardDirForSide(climber.side);
          climber.mood = 'idle';
          climber.bubble = '👀';
          climber.action = 'INSPECT_OPPOSITE';
          climber.timer = 0.42;
          const lookText = climber.side === 'right' ? '왼쪽으로 돌아보며' : '오른쪽으로 돌아보며';
          hintPill.textContent = `👀 반대편에서 ${lookText} 오를 수 있는지 체크 중...`;
        } else {
          climber.dir = diff >= 0 ? 1 : -1;
          climber.x += Math.sign(diff) * walkSpeed * dt;
        }
        break;
      }

      case 'INSPECT_OPPOSITE': {
        climber.mood = 'idle';
        climber.dir = inwardDirForSide(climber.side);
        climber.timer -= dt;
        if (climber.timer <= 0) {
          climber.bubble = '';
          climber.action = 'DECIDE';
          climber.timer = 0;
        }
        break;
      }

      case 'WALK_TO_TOP_CENTER': {
        climber.mood = 'walk';
        const diff = climber.targetX - climber.x;
        if (Math.abs(diff) <= walkSpeed * dt) {
          climber.x = climber.targetX;
          climber.dir = 1;
          climber.mood = 'happy';
          climber.bubble = '';
          climber.action = 'CELEBRATE';
          climber.timer = 1.35;
          onClimbSuccess();
        } else {
          climber.dir = diff >= 0 ? 1 : -1;
          climber.x += Math.sign(diff) * walkSpeed * dt;
        }
        break;
      }

      case 'CELEBRATE': {
        climber.mood = 'happy';
        climber.timer -= dt;
        if (climber.timer <= 0 && phase === 'CLIMBING') {
          phase = 'DONE';
          showStageClearModal();
        }
        break;
      }

      case 'BLOCKED_END': {
        climber.mood = 'confused';
        climber.dir = inwardDirForSide(climber.side);
        climber.timer -= dt;
        if (climber.timer <= 0 && phase === 'CLIMBING') {
          phase = 'DONE';
          const reachedLv = climber.currentPlatform.level;
          showResultModal({
            success: false,
            reason: 'blocked',
            reachedLv,
            goalFloors
          });
        }
        break;
      }
    }
  }

  function beginJump(endX, endY) {
    climber.jumpStartX = climber.x;
    climber.jumpStartY = climber.y;
    climber.jumpEndX = endX;
    climber.jumpEndY = endY;
    climber.jumpProgress = 0;
    climber.dir = endX >= climber.x ? 1 : -1;
    climber.action = 'JUMP';
  }

  function onClimbSuccess() {
    SoundFX.playFanfare();
    const reachedLv = climber.currentPlatform.level;
    hintPill.textContent = `🎊 야호!! ${reachedLv}층 꼭대기 도착 성공!!`;

    for (let i = 0; i < 65; i++) {
      const c = RAINBOW_COLORS[i % RAINBOW_COLORS.length].main;
      confetti.push({
        x: climber.x + (Math.random() - 0.5) * 140,
        y: climber.y + 30 + Math.random() * 40,
        vx: (Math.random() - 0.5) * 280,
        vy: 120 + Math.random() * 240,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 10,
        color: c,
        life: 2.2
      });
    }

    let newlyUnlocked = null;
    if (currentStage > 0) {
      const prevHighest = getHighestClearedStage();
      clearedSet.add(currentStage);
      saveProgress();
      const newHighest = getHighestClearedStage();
      if (newHighest > prevHighest) {
        newlyUnlocked = CharacterSystem.getCharacters().find(
          (ch) => ch.unlockStage > prevHighest && ch.unlockStage <= newHighest
        ) || null;
      }
    }
    climber.newlyUnlocked = newlyUnlocked;

    // 10단위 월드 보스 스테이지(10, 20, 30, 40, 50) 클리어 시 친구들 축하 등장!
    if (currentStage > 0 && currentStage % 10 === 0) {
      const highest = getHighestClearedStage();
      const unlockedChars = CharacterSystem.getCharacters().filter(
        (c) => c.unlockStage <= highest && c.id !== selectedCharId
      );
      paradeFriends = unlockedChars.slice(0, 5).map((ch, idx) => ({
        charId: ch.id,
        x: 110 + idx * 115,
        y: 0,
        dir: idx % 2 === 0 ? 1 : -1
      }));
    }
  }

  function showStageClearModal() {
    showResultModal({
      success: true,
      unlocked: climber && climber.newlyUnlocked
    });
  }

  function showResultModal(opts) {
    unlockBox.classList.add('hidden');
    fixRetryBtn.classList.add('hidden');
    nextStageBtn.classList.add('hidden');

    if (opts.success) {
      resultEmoji.textContent = '👑';
      resultTitle.textContent = currentStage > 0
        ? `STAGE ${currentStage} 클리어!!`
        : '우와! 꼭대기 도착!!';
      resultDesc.textContent = `슬라임 ${slimeBlocks.length}개로 멋진 계단을 만들어 올라갔어요!`;

      if (opts.unlocked) {
        unlockBox.classList.remove('hidden');
        unlockCharInfo.textContent = `${opts.unlocked.emoji} ${opts.unlocked.name}`;
      }

      if (currentStage >= 1 && currentStage < 50) {
        nextStageBtn.classList.remove('hidden');
        nextStageBtn.textContent = `▶ STAGE ${currentStage + 1} 가기!`;
      } else if (currentStage === 0) {
        fixRetryBtn.classList.remove('hidden');
        fixRetryBtn.textContent = '🔧 이어서 더 높이 쌓기';
      }
    } else if (opts.reason === 'collapse') {
      resultEmoji.textContent = '🫠';
      resultTitle.textContent = '앗! 슬라임이 떨어졌어요!';
      resultDesc.textContent = '아래 받침대를 넓히거나 옆에 보조 기둥을 세워보세요!';
      if (slimeBlocks.length >= 1) {
        fixRetryBtn.classList.remove('hidden');
        fixRetryBtn.textContent = '🔧 방금 슬라임 고쳐서 이어하기';
      }
    } else if (opts.reason === 'blocked') {
      resultEmoji.textContent = '🐾';
      if (opts.reachedLv < opts.goalFloors && getCurrentMaxFloor() < opts.goalFloors) {
        resultTitle.textContent = '조금만 더 높이 쌓아볼까요?';
        resultDesc.textContent = `${opts.reachedLv}층까지 잘 올라갔어요! 목표인 ${opts.goalFloors}층 결승선까지 슬라임을 더 쌓아보세요!`;
      } else {
        resultTitle.textContent = '앗! 중간에 길이 막혔어요!';
        resultDesc.textContent = `${opts.reachedLv}층에서 더 올라갈 계단 턱이 없어요. 옆에 보조 슬라임 계단을 놓거나 ↩️ 버튼으로 고쳐보세요!`;
      }
      fixRetryBtn.classList.remove('hidden');
      fixRetryBtn.textContent = '🔧 이어서 더 쌓기';
    }

    resultModal.classList.remove('hidden');
  }

  // 기존에 쌓은 탑을 날리지 않고 그대로 이어서 보조 계단을 더 놓거나 수정할 수 있게 복귀!
  function continueBuilding() {
    resultModal.classList.add('hidden');
    const wasCollapse = phase === 'COLLAPSING' || lastCollapseUndoable;
    climber = null;
    paradeFriends = [];
    collapseAngle = 0;
    collapseVel = 0;
    collapseClusterIds = new Set();

    let restored = null;
    if (wasCollapse && slimeBlocks.length > 0) {
      restored = slimeBlocks.pop();
    }
    lastCollapseUndoable = false;

    const stability = evaluate2DStability(slimeBlocks, terrainBlocks);
    currentTilt = stability.tiltRad;
    targetTilt = stability.tiltRad;
    unstableClusterIds = stability.clusterIds;
    tiltPivotX = stability.pivotX;
    tiltPivotY = stability.pivotY;
    warningLevel = stability.warningLevel;

    phase = 'STACKING';
    if (restored) {
      selectColor(restored.colorIdx, false);
      spawnNextActiveSlime(restored.right - restored.left, (restored.left + restored.right) / 2);
    } else {
      spawnNextActiveSlime();
    }

    SoundFX.playUndo();
    updateHintText();
    updateHUD();
  }

  function undoLastSlime() {
    if (phase !== 'STACKING' || slimeBlocks.length === 0) return;
    SoundFX.ensureContext();
    const popped = slimeBlocks.pop();
    selectColor(popped.colorIdx, false);
    spawnNextActiveSlime(popped.right - popped.left, (popped.left + popped.right) / 2);
    SoundFX.playUndo();
    updateHintText();
    updateHUD();
  }

  // ---------------- HUD & 50 스테이지 월드 맵 모달 ----------------
  function updateHUD() {
    stageWorldEmojiEl.textContent = stageConfig.worldEmoji;
    stageLabelTextEl.textContent = currentStage > 0 ? `STAGE ${currentStage}` : '자유 놀이터';

    const maxLv = getCurrentMaxFloor();
    const goal = stageConfig.goalFloors;
    currentHeightEl.textContent = String(maxLv);
    targetHeightEl.textContent = Number.isFinite(goal) ? String(goal) : '∞';
    usedSlimeCountEl.textContent = String(slimeBlocks.length);

    const reachedGoalHeight = Number.isFinite(goal) && maxLv >= goal && slimeBlocks.length > 0;
    counterBadgeEl.classList.toggle('goal-reached', reachedGoalHeight);

    const isStacking = phase === 'STACKING';
    confirmBtn.disabled = !isStacking || !activeSlime;
    goClimbBtn.disabled = !isStacking || slimeBlocks.length === 0;
    goClimbBtn.classList.toggle('ready-pulse', isStacking && reachedGoalHeight);
    undoBtn.disabled = !isStacking || slimeBlocks.length === 0;

    const ch = CharacterSystem.getById(selectedCharId);
    selectedCharEmojiEl.textContent = ch.emoji;
  }

  function updateHintText() {
    if (phase !== 'STACKING') return;
    const maxLv = getCurrentMaxFloor();
    const goal = stageConfig.goalFloors;

    if (slimeBlocks.length === 0 && stageConfig.tip) {
      hintPill.textContent = stageConfig.tip;
    } else if (Number.isFinite(goal) && maxLv >= goal) {
      hintPill.textContent = '🏁 목표 높이에 닿았어요! 더 보강하거나 [🚀 출발!]을 눌러보세요!';
    } else if (slimeBlocks.length === 0) {
      hintPill.textContent = '원하는 위치에 슬라임을 자유롭게 놓고 ◀ ▶ 로 늘려보세요!';
    } else if (Number.isFinite(goal)) {
      hintPill.textContent = `옆에 보조 계단을 놓아도 돼요! ${goal}층 결승선까지 길을 만들고 [🚀 출발!]`;
    } else {
      hintPill.textContent = '하늘 → 대기권 → 별빛 우주까지 마음껏 쌓고 [🚀 출발!]을 눌러보세요!';
    }
  }

  function openStageMapModal() {
    SoundFX.ensureContext();
    SoundFX.playColorPop(3);
    worldsContainer.innerHTML = '';

    const maxUnlocked = getMaxUnlockedStage();
    const worlds = StageSystem.getWorlds();
    let activeNodeEl = null;

    worlds.forEach((w) => {
      const sec = document.createElement('div');
      sec.className = 'world-section';

      let clearedInWorld = 0;
      for (let s = w.range[0]; s <= w.range[1]; s++) {
        if (clearedSet.has(s)) clearedInWorld++;
      }

      sec.innerHTML = `
        <div class="world-header">
          <span>${w.emoji} 월드 ${w.id}. ${w.name}</span>
          <span class="world-progress">👑 ${clearedInWorld} / 10</span>
        </div>
      `;

      const grid = document.createElement('div');
      grid.className = 'stage-nodes-grid';

      for (let s = w.range[0]; s <= w.range[1]; s++) {
        const isCleared = clearedSet.has(s);
        const isUnlocked = s <= maxUnlocked || isCleared;
        const isCurrent = s === currentStage;

        const btn = document.createElement('button');
        btn.className = 'stage-node' +
          (isCleared ? ' cleared' : '') +
          (isCurrent ? ' current' : '') +
          (!isUnlocked ? ' locked' : '');

        const stamp = isCleared ? '👑' : (isUnlocked ? '▶' : '🔒');
        btn.innerHTML = `
          <span class="num">${s}</span>
          <span class="stamp">${stamp}</span>
        `;

        if (isUnlocked) {
          btn.addEventListener('click', () => {
            SoundFX.playColorPop(4);
            startStage(s);
          });
        }

        if (isCurrent) activeNodeEl = btn;
        grid.appendChild(btn);
      }

      sec.appendChild(grid);
      worldsContainer.appendChild(sec);
    });

    stageMapModal.classList.remove('hidden');
    if (activeNodeEl && activeNodeEl.scrollIntoView) {
      setTimeout(() => {
        activeNodeEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 40);
    }
  }

  function openCharacterModal() {
    SoundFX.ensureContext();
    charGrid.innerHTML = '';
    const highest = getHighestClearedStage();
    const list = CharacterSystem.getCharacters();

    list.forEach((ch) => {
      const unlocked = ch.unlockStage <= highest;
      const card = document.createElement('button');
      card.className = 'char-card' +
        (ch.id === selectedCharId ? ' selected' : '') +
        (!unlocked ? ' locked' : '');

      card.innerHTML = `
        <div class="emoji">${unlocked ? ch.emoji : '🔒'}</div>
        <div class="name">${unlocked ? ch.name : '비밀 친구'}</div>
        <div class="tag">${unlocked ? ch.kind : `STAGE ${ch.unlockStage} 클리어 보상`}</div>
      `;

      if (unlocked) {
        card.addEventListener('click', () => {
          selectedCharId = ch.id;
          SoundFX.playColorPop(2);
          updateHUD();
          openCharacterModal();
        });
      }
      charGrid.appendChild(card);
    });

    charModal.classList.remove('hidden');
  }

  // ---------------- 입력 처리 (허공 X, Y 자유 이동 + 양옆 손잡이 드래그) ----------------
  function screenToWorld(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    const groundScreenY = viewH - GROUND_H * renderScale + cameraY * renderScale;
    const worldX = (sx - offsetX) / renderScale;
    const worldAltitude = (groundScreenY - sy) / renderScale;
    return { x: worldX, y: worldAltitude };
  }

  function getActiveSlimeHitZone(worldX, worldY) {
    if (phase !== 'STACKING' || !activeSlime) return null;
    const bottomY = activeSlime.y;
    const topY = bottomY + SLIME_H;
    const midY = (bottomY + topY) / 2;

    const leftHandleX = activeSlime.left - 19;
    const rightHandleX = activeSlime.right + 19;
    const handleHitR = 30;

    if (Math.hypot(worldX - leftHandleX, worldY - midY) <= handleHitR) return 'left';
    if (Math.hypot(worldX - rightHandleX, worldY - midY) <= handleHitR) return 'right';

    if (
      worldX >= activeSlime.left - 12 &&
      worldX <= activeSlime.right + 12 &&
      worldY >= bottomY - 18 &&
      worldY <= topY + 24
    ) {
      return 'body';
    }
    return null;
  }

  function onPointerDown(e) {
    if (phase !== 'STACKING' || !activeSlime) return;
    SoundFX.ensureContext();
    e.preventDefault();

    const pt = screenToWorld(e.clientX, e.clientY);
    const zone = getActiveSlimeHitZone(pt.x, pt.y);

    if (zone) {
      canvas.setPointerCapture(e.pointerId);
      if (zone === 'body') {
        activeSlime.isFalling = false;
        activeSlime.vy = 0;
      }
      dragState = {
        mode: zone,
        pointerId: e.pointerId,
        startWorldX: pt.x,
        startWorldY: pt.y,
        origLeft: activeSlime.left,
        origRight: activeSlime.right,
        origY: activeSlime.y
      };
    } else {
      const w = activeSlime.right - activeSlime.left;
      const clamped = clampHorizontalBounds(pt.x - w / 2, pt.x + w / 2);
      const newY = Math.max(0, pt.y - SLIME_H / 2);
      activeSlime.left = clamped.left;
      activeSlime.right = clamped.right;
      activeSlime.y = newY;
      activeSlime.isFalling = false;
      activeSlime.vy = 0;

      canvas.setPointerCapture(e.pointerId);
      dragState = {
        mode: 'body',
        pointerId: e.pointerId,
        startWorldX: pt.x,
        startWorldY: pt.y,
        origLeft: activeSlime.left,
        origRight: activeSlime.right,
        origY: activeSlime.y
      };
    }
  }

  function onPointerMove(e) {
    const pt = screenToWorld(e.clientX, e.clientY);

    if (!dragState) {
      const zone = getActiveSlimeHitZone(pt.x, pt.y);
      if (zone === 'left' || zone === 'right') {
        canvas.style.cursor = 'ew-resize';
      } else if (zone === 'body') {
        canvas.style.cursor = 'grab';
      } else {
        canvas.style.cursor = 'pointer';
      }
      return;
    }

    if (e.pointerId !== dragState.pointerId || !activeSlime) return;
    e.preventDefault();

    const dx = pt.x - dragState.startWorldX;
    const dy = pt.y - dragState.startWorldY;

    if (dragState.mode === 'left') {
      activeSlime.left = clamp(
        dragState.origLeft + dx,
        Math.max(PLAY_LEFT, dragState.origRight - MAX_SLIME_W),
        dragState.origRight - MIN_SLIME_W
      );
      checkActiveSlimeDropIfUnsupported();
      SoundFX.playStretch((activeSlime.right - activeSlime.left) / MAX_SLIME_W);
    } else if (dragState.mode === 'right') {
      activeSlime.right = clamp(
        dragState.origRight + dx,
        dragState.origLeft + MIN_SLIME_W,
        Math.min(PLAY_RIGHT, dragState.origLeft + MAX_SLIME_W)
      );
      checkActiveSlimeDropIfUnsupported();
      SoundFX.playStretch((activeSlime.right - activeSlime.left) / MAX_SLIME_W);
    } else if (dragState.mode === 'body') {
      canvas.style.cursor = 'grabbing';
      const clamped = clampHorizontalBounds(
        dragState.origLeft + dx,
        dragState.origRight + dx
      );
      activeSlime.left = clamped.left;
      activeSlime.right = clamped.right;
      activeSlime.y = Math.max(0, dragState.origY + dy);
      activeSlime.isFalling = false;
      activeSlime.vy = 0;
    }
  }

  function onPointerUp(e) {
    if (dragState && e.pointerId === dragState.pointerId) {
      const wasMode = dragState.mode;
      dragState = null;
      canvas.style.cursor = 'grab';

      if (activeSlime && wasMode === 'body') {
        const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
        if (activeSlime.y > landingY + 1) {
          activeSlime.isFalling = true;
          activeSlime.hasBounced = false;
          activeSlime.playSoundOnLand = true;
        } else {
          activeSlime.y = landingY;
          activeSlime.isFalling = false;
          activeSlime.vy = 0;
          activeSlime.squish = -0.16;
          SoundFX.playSlimeDrop(0.65);
        }
      }
    }
  }

  function checkActiveSlimeDropIfUnsupported() {
    if (!activeSlime) return;
    const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
    if (activeSlime.y > landingY + 0.5) {
      if (!activeSlime.isFalling) {
        activeSlime.hasBounced = false;
        activeSlime.playSoundOnLand = true;
      }
      activeSlime.isFalling = true;
    } else {
      activeSlime.y = landingY;
      activeSlime.isFalling = false;
      activeSlime.vy = 0;
    }
  }

  function bindEvents() {
    window.addEventListener('resize', handleResize);

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);

    openStageMapBtn.addEventListener('click', openStageMapModal);
    closeStageMapBtn.addEventListener('click', () => {
      stageMapModal.classList.add('hidden');
    });
    selectFreePlayBtn.addEventListener('click', () => {
      SoundFX.playColorPop(6);
      startStage(0);
    });

    confirmBtn.addEventListener('click', confirmActiveSlime);
    goClimbBtn.addEventListener('click', () => {
      if (phase === 'STACKING' && slimeBlocks.length > 0) {
        SoundFX.ensureContext();
        startClimbing();
      }
    });

    undoBtn.addEventListener('click', undoLastSlime);
    resetBtn.addEventListener('click', () => {
      SoundFX.ensureContext();
      SoundFX.playUndo();
      startStage(currentStage);
    });

    soundBtn.addEventListener('click', () => {
      const next = !SoundFX.isEnabled();
      SoundFX.setEnabled(next);
      soundBtn.textContent = next ? '🔊' : '🔇';
      if (next) SoundFX.playColorPop(0);
    });

    openCharModalBtn.addEventListener('click', openCharacterModal);
    closeCharModalBtn.addEventListener('click', () => {
      charModal.classList.add('hidden');
    });

    fixRetryBtn.addEventListener('click', continueBuilding);
    restartStageBtn.addEventListener('click', () => {
      SoundFX.playColorPop(1);
      startStage(currentStage);
    });
    nextStageBtn.addEventListener('click', () => {
      SoundFX.playColorPop(5);
      if (currentStage >= 1 && currentStage < 50) {
        startStage(currentStage + 1);
      }
    });
  }

  function handleResize() {
    const rect = canvasWrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = Math.max(300, rect.width);
    viewH = Math.max(260, rect.height);

    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    renderScale = Math.min(viewW / WORLD_W, viewH / 460);
    offsetX = (viewW - WORLD_W * renderScale) / 2;
  }

  // ---------------- 메인 업데이트 루프 ----------------
  let lastTime = performance.now();

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt, now / 1000);
    render(now / 1000);

    requestAnimationFrame(loop);
  }

  function update(dt, timeSec) {
    for (const sb of slimeBlocks) {
      const force = -sb.squish * 140;
      sb.squishVel = (sb.squishVel + force * dt) * Math.pow(0.05, dt);
      sb.squish += sb.squishVel * dt;
    }

    if (activeSlime) {
      if (activeSlime.pulse > 0) {
        activeSlime.pulse = Math.max(0, activeSlime.pulse - dt * 4);
      }

      const force = -(activeSlime.squish || 0) * 150;
      activeSlime.squishVel = ((activeSlime.squishVel || 0) + force * dt) * Math.pow(0.05, dt);
      activeSlime.squish = (activeSlime.squish || 0) + activeSlime.squishVel * dt;

      if (activeSlime.isFalling && (!dragState || dragState.mode !== 'body')) {
        const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
        activeSlime.vy -= GRAVITY * dt;
        activeSlime.y += activeSlime.vy * dt;

        if (activeSlime.y <= landingY) {
          activeSlime.y = landingY;
          const impactSpeed = Math.abs(activeSlime.vy);
          if (activeSlime.playSoundOnLand) {
            activeSlime.playSoundOnLand = false;
            SoundFX.playSlimeDrop(clamp(impactSpeed / 550, 0.5, 1.0));
          }
          if (impactSpeed > 150 && !activeSlime.hasBounced) {
            activeSlime.vy = impactSpeed * 0.24;
            activeSlime.hasBounced = true;
            activeSlime.squish = -clamp(impactSpeed / 1200, 0.14, 0.32);
            for (const sb of slimeBlocks) {
              if (
                Math.abs(sb.topY - landingY) < 3 &&
                Math.min(activeSlime.right, sb.right) - Math.max(activeSlime.left, sb.left) >= MIN_CONTACT_OVERLAP
              ) {
                sb.squish = -0.14;
              }
            }
          } else {
            activeSlime.vy = 0;
            activeSlime.isFalling = false;
            activeSlime.hasBounced = false;
            if (impactSpeed > 60) {
              activeSlime.squish = -0.12;
            }
          }
        }
      }
    }

    // 실시간 균형 미리보기
    if (phase === 'STACKING') {
      const isSettled = activeSlime &&
        (!dragState || dragState.mode !== 'body') &&
        !activeSlime.isFalling;

      const evalSlimes = isSettled
        ? [...slimeBlocks, {
            uid: '__ACTIVE__',
            left: activeSlime.left,
            right: activeSlime.right,
            bottomY: activeSlime.y,
            topY: activeSlime.y + SLIME_H,
            isTerrain: false
          }]
        : slimeBlocks;

      const stability = evaluate2DStability(evalSlimes, terrainBlocks);
      targetTilt = stability.tiltRad;
      unstableClusterIds = stability.clusterIds;
      tiltPivotX = stability.pivotX;
      tiltPivotY = stability.pivotY;
      warningLevel = stability.collapsed ? 2 : stability.warningLevel;

      if (warningLevel >= 2 && slimeBlocks.length >= 1) {
        tiltWarning.classList.remove('hidden');
      } else {
        tiltWarning.classList.add('hidden');
      }
    }

    const wobble = warningLevel >= 1 && phase === 'STACKING'
      ? Math.sin(timeSec * (warningLevel === 2 ? 9 : 5)) * (warningLevel === 2 ? 0.014 : 0.006)
      : 0;
    currentTilt = lerp(currentTilt, targetTilt + wobble, Math.min(1, dt * 10));

    if (phase === 'COLLAPSING') {
      collapseVel += collapseDir * 2.8 * dt;
      collapseAngle = clamp(collapseAngle + collapseVel * dt, -1.4, 1.4);
    }

    if (phase === 'CLIMBING' || phase === 'DONE') {
      updateClimber(dt);
    }

    // 카메라 추적
    const visibleWorldH = viewH / renderScale - GROUND_H;
    if (phase === 'CLIMBING' && climber) {
      targetCameraY = Math.max(0, climber.y - visibleWorldH * 0.44);
    } else if (phase === 'STACKING') {
      const maxBuiltY = getCurrentMaxFloor() * SLIME_H;
      const activeTop = activeSlime ? activeSlime.y + SLIME_H : maxBuiltY;
      const focusAltitude = Math.max(maxBuiltY + SLIME_H, Math.min(activeTop + SLIME_H * 0.5, maxBuiltY + SLIME_H * 4));
      targetCameraY = Math.max(0, focusAltitude - visibleWorldH * 0.56);
    }
    cameraY = lerp(cameraY, targetCameraY, Math.min(1, dt * 6.5));

    // 우주 고도일 때 별똥별(유성) 생성 및 이동
    if (cameraY > 110) {
      nextMeteorTimer -= dt;
      if (nextMeteorTimer <= 0) {
        nextMeteorTimer = 2.4 + Math.random() * 3.0;
        const baseAlt = Math.max(410, cameraY + 230 + Math.random() * 210);
        shootingStars.push({
          x: 120 + Math.random() * 520,
          y: baseAlt,
          vx: -260 - Math.random() * 140,
          vy: -110 - Math.random() * 70,
          life: 0.95,
          maxLife: 0.95
        });
      }
    }
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const m = shootingStars[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt;
      if (m.life <= 0) shootingStars.splice(i, 1);
    }

    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.y += c.vy * dt;
      c.vy -= 180 * dt;
      c.life -= dt;
      if (c.life <= 0) coins.splice(i, 1);
    }

    for (let i = confetti.length - 1; i >= 0; i--) {
      const p = confetti[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy -= 380 * dt;
      p.rot += p.vRot * dt;
      p.life -= dt;
      if (p.life <= 0) confetti.splice(i, 1);
    }
  }

  function spawnCoinEffect(worldX, worldY, countNum) {
    coins.push({
      x: worldX,
      y: worldY,
      vy: 115,
      num: countNum,
      life: 0.85,
      maxLife: 0.85
    });
  }

  // ---------------- 렌더링 (하늘 -> 대기권 -> 우주 연속 전환!) ----------------
  function render(timeSec) {
    ctx.clearRect(0, 0, viewW, viewH);

    // 1. 고도에 따라 끊김 없이 이어지는 [지구 하늘 -> 성층권 대기권 -> 깊은 우주] 배경
    drawSkyAtmosphereSpace(timeSec);

    const groundScreenY = viewH - GROUND_H * renderScale + cameraY * renderScale;

    ctx.save();
    ctx.translate(offsetX, groundScreenY);
    ctx.scale(renderScale, renderScale);

    // 2. 고도별 월드 오브젝트 (구름 -> 대기권 푸른 빛띠 & 관측기구 -> 우주 행성·성운·별·별똥별)
    drawAltitudeWorldScenery(timeSec);

    // 3. 고정 지형 블록 그리기 (그루터기, 사막 바위, 구름 섬, 얼음 블록, 로켓 발사대)
    for (const tb of terrainBlocks) {
      drawTerrainBlock(tb, timeSec);
    }

    // 4. 플레이어가 놓은 슬라임 블록 그리기 (안정된 블록은 0도 평평하게, 돌출된 클러스터만 모서리 회전!)
    const activeCluster = phase === 'COLLAPSING' ? collapseClusterIds : unstableClusterIds;
    const rotAngle = phase === 'COLLAPSING' ? collapseAngle : currentTilt;
    const pivX = phase === 'COLLAPSING' ? collapsePivotX : tiltPivotX;
    const pivY = phase === 'COLLAPSING' ? collapsePivotY : tiltPivotY;

    for (let i = 0; i < slimeBlocks.length; i++) {
      const sb = slimeBlocks[i];
      if (!activeCluster.has(sb.uid) || Math.abs(rotAngle) < 0.001) {
        drawSlimeBlock(sb, sb.bottomY, Math.round(sb.topY / SLIME_H), false, timeSec, false);
      }
    }

    if (activeCluster.size > 0 && Math.abs(rotAngle) >= 0.001) {
      ctx.save();
      ctx.translate(pivX, -pivY);
      ctx.rotate(rotAngle);
      ctx.translate(-pivX, pivY);
      for (let i = 0; i < slimeBlocks.length; i++) {
        const sb = slimeBlocks[i];
        if (activeCluster.has(sb.uid)) {
          drawSlimeBlock(
            sb,
            sb.bottomY,
            Math.round(sb.topY / SLIME_H),
            false,
            timeSec,
            warningLevel >= 2 || phase === 'COLLAPSING'
          );
        }
      }
      ctx.restore();
    }

    // 5. 현재 조작 중인 슬라임
    if (phase === 'STACKING' && activeSlime) {
      drawDropGuideShadow();
      drawStepPawHints(timeSec);
      const previewLevel = Math.round((findLandingY(activeSlime.left, activeSlime.right, activeSlime.y) + SLIME_H) / SLIME_H);
      drawSlimeBlock(activeSlime, activeSlime.y, previewLevel, true, timeSec, warningLevel >= 2);
      drawActiveHandles(activeSlime, timeSec);
    }

    // 6. 캐릭터 그리기
    if (phase === 'STACKING') {
      const firstBlock = slimeBlocks[0] || terrainBlocks[0];
      const waitX = firstBlock ? clamp(firstBlock.left - 30, 20, 140) : 95;
      CharacterSystem.drawCharacter(ctx, selectedCharId, waitX, 0, {
        dir: 1,
        animTime: timeSec,
        mood: 'idle'
      });
    } else if (climber) {
      for (const fr of paradeFriends) {
        CharacterSystem.drawCharacter(ctx, fr.charId, fr.x, -fr.y, {
          dir: fr.dir,
          animTime: timeSec,
          mood: 'happy'
        });
      }
      CharacterSystem.drawCharacter(ctx, climber.charId, climber.x, -climber.y, {
        dir: climber.dir,
        animTime: climber.animTime,
        mood: climber.mood,
        bubble: climber.bubble
      });
    }

    drawCoins();
    drawConfetti();

    ctx.restore();
  }

  // [1단계: 맑은 하늘] -> [2단계: 성층권 대기권] -> [3단계: 깊은 우주] 3단 연속 배경 그라데이션
  function drawSkyAtmosphereSpace() {
    const world = StageSystem.getWorldForStage(currentStage);

    // cameraY 0 ~ 130: 낮 하늘 -> 성층권 진입
    // cameraY 130 ~ 270: 성층권 코발트 블루 -> 열권/우주 경계
    // cameraY 270+: 깊은 우주 밤하늘
    let topCol, midCol, botCol;

    if (cameraY <= 130) {
      const t = clamp(cameraY / 130, 0, 1);
      topCol = lerpColor(world.skyLowTop, '#164e87', t);
      midCol = lerpColor(lerpColor(world.skyLowTop, world.skyLowBot, 0.5), '#3887be', t);
      botCol = lerpColor(world.skyLowBot, '#8ecae6', t);
    } else if (cameraY <= 270) {
      const t = clamp((cameraY - 130) / 140, 0, 1);
      topCol = lerpColor('#164e87', '#070b24', t);
      midCol = lerpColor('#3887be', '#142858', t);
      botCol = lerpColor('#8ecae6', '#2b588f', t);
    } else {
      const t = clamp((cameraY - 270) / 170, 0, 1);
      topCol = lerpColor('#070b24', '#02030a', t);
      midCol = lerpColor('#142858', '#090d26', t);
      botCol = lerpColor('#2b588f', '#13183d', t);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, topCol);
    grad.addColorStop(0.52, midCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  // 월드 좌표계에 고정되어 고도가 올라갈수록 차례대로 지나가는 [하늘 구름 -> 대기권 오존 빛띠 -> 우주 성운·별·행성]
  function drawAltitudeWorldScenery(timeSec) {
    // --- A. 낮은 하늘 구름층 (고도 120 ~ 280px, 약 3~8층) ---
    drawFluffyCloud(105 + Math.sin(timeSec * 0.4) * 14, -135, 0.92, 0.85);
    drawFluffyCloud(560 - Math.sin(timeSec * 0.35) * 16, -185, 1.05, 0.82);
    drawFluffyCloud(185 + Math.cos(timeSec * 0.3) * 14, -245, 0.8, 0.65);

    // --- B. 대기권 / 성층권 구간 (고도 270 ~ 390px, 약 8~11층) ---
    // 얇은 고층 권운
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(80, -295);
    ctx.quadraticCurveTo(180, -305, 270, -292);
    ctx.moveTo(430, -325);
    ctx.quadraticCurveTo(530, -335, 620, -322);
    ctx.stroke();
    ctx.restore();

    // 성층권 기상관측 기구 (풍선) - 고도 315px
    drawWeatherBalloon(565, -315 + Math.sin(timeSec * 1.8) * 6);

    // 지구의 둥근 푸른 대기권 경계 아크(오존층 빛띠, 고도 ~365px = 약 10층!)
    ctx.save();
    ctx.beginPath();
    ctx.arc(WORLD_W / 2, 920, 1285, -Math.PI * 0.65, -Math.PI * 0.35);
    ctx.strokeStyle = 'rgba(114, 239, 221, 0.34)';
    ctx.lineWidth = 26;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(WORLD_W / 2, 920, 1296, -Math.PI * 0.65, -Math.PI * 0.35);
    ctx.strokeStyle = 'rgba(72, 202, 228, 0.22)';
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.restore();

    // --- C. 우주 구간 (고도 380px 이상, 약 11층~무한!) ---
    // 1) 은하수 성운(Nebula) 은은한 빛구름
    drawNebulaGlow(190, -520, 170, 'rgba(155, 93, 229, 0.22)');
    drawNebulaGlow(510, -640, 190, 'rgba(0, 187, 249, 0.2)');
    drawNebulaGlow(260, -820, 210, 'rgba(241, 91, 181, 0.18)');

    // 2) 반짝이는 우주 별들 & 십자 별(✦) (성층권 상부부터 서서히 밝아져 우주에서 만개!)
    const starVis = clamp((cameraY - 75) / 140, 0, 1);
    if (starVis > 0.02) {
      for (const s of spaceStars) {
        // 별의 실제 고도가 높을수록 더 선명하게
        const altFactor = clamp((s.y - 280) / 110, 0.2, 1);
        const twinkle = 0.45 + 0.55 * Math.sin(timeSec * s.speed + s.phase);
        const alpha = starVis * altFactor * twinkle;
        if (alpha <= 0.03) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.hue;

        if (s.isCross) {
          // 반짝이는 십자 별 (✦)
          const len = s.r * (1.8 + twinkle * 0.7);
          ctx.translate(s.x, -s.y);
          ctx.beginPath();
          ctx.moveTo(0, -len);
          ctx.quadraticCurveTo(0.8, -0.8, len, 0);
          ctx.quadraticCurveTo(0.8, 0.8, 0, len);
          ctx.quadraticCurveTo(-0.8, 0.8, -len, 0);
          ctx.quadraticCurveTo(-0.8, -0.8, 0, -len);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(s.x, -s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 3) 슈웅 지나가는 별똥별(유성)
    for (const m of shootingStars) {
      const a = clamp(m.life / m.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      const tailX = m.x - m.vx * 0.16;
      const tailY = m.y - m.vy * 0.16;
      const mg = ctx.createLinearGradient(m.x, -m.y, tailX, -tailY);
      mg.addColorStop(0, '#ffffff');
      mg.addColorStop(0.4, '#90e0ef');
      mg.addColorStop(1, 'rgba(144, 224, 239, 0)');
      ctx.strokeStyle = mg;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(m.x, -m.y);
      ctx.lineTo(tailX, -tailY);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(m.x, -m.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4) 우주 천체들 (초승달, 인공위성, 화성, 고리 달린 토성, 푸른 얼음행성)
    drawCrescentMoon(115, -435);
    drawCuteSatellite(555 + Math.sin(timeSec * 0.9) * 14, -455, timeSec);
    drawPlanetMars(145, -565);
    drawRingedSaturn(575, -625);
    drawIcePlanet(210, -760);

    // --- D. 목표 층수 결승선 가이드 ---
    const goal = stageConfig.goalFloors;
    if (Number.isFinite(goal)) {
      const goalY = -goal * SLIME_H;
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = cameraY > 170 ? 'rgba(255, 240, 130, 0.85)' : 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(PLAY_LEFT, goalY);
      ctx.lineTo(PLAY_RIGHT, goalY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffb703';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, PLAY_RIGHT - 96, goalY - 26, 94, 24, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#4a2c00';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🏁 목표 ${goal}층`, PLAY_RIGHT - 49, goalY - 14);
      ctx.restore();
    }

    // --- E. 테마 월드별 바닥 지면 ---
    const world = StageSystem.getWorldForStage(currentStage);
    const groundGrad = ctx.createLinearGradient(0, 0, 0, GROUND_H + 60);
    groundGrad.addColorStop(0, world.groundTop);
    groundGrad.addColorStop(0.3, world.groundMid);
    groundGrad.addColorStop(1, world.groundBot);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(-300, 0, WORLD_W + 600, GROUND_H + 120);

    ctx.fillStyle = world.groundTop;
    ctx.fillRect(-300, 0, WORLD_W + 600, 6);

    if (world.id === 1) {
      [65, 165, 520, 625].forEach((fx, i) => {
        ctx.fillStyle = i % 2 === 0 ? '#fff3b0' : '#ffccd5';
        ctx.beginPath();
        ctx.arc(fx, 18, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        ctx.arc(fx, 18, 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  function drawFluffyCloud(x, y, scale, alpha = 0.8) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.arc(22, -6, 28, 0, Math.PI * 2);
    ctx.arc(48, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWeatherBalloon(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(0, 26);
    ctx.stroke();

    ctx.fillStyle = '#f8f9fa';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ff6b6b';
    ctx.fillRect(-5, 26, 10, 7);
    ctx.restore();
  }

  function drawNebulaGlow(x, y, radius, rgbaColor) {
    const g = ctx.createRadialGradient(x, y, 8, x, y, radius);
    g.addColorStop(0, rgbaColor);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrescentMoon(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0.32 * Math.PI, 1.62 * Math.PI, false);
    ctx.arc(9, -3, 18, 1.52 * Math.PI, 0.42 * Math.PI, true);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCuteSatellite(x, y, timeSec) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.2 + Math.sin(timeSec * 1.5) * 0.06);
    // 태양광 날개
    ctx.fillStyle = '#4895ef';
    ctx.strokeStyle = '#e0fbfc';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-26, -5, 16, 10);
    ctx.strokeRect(-26, -5, 16, 10);
    ctx.fillRect(10, -5, 16, 10);
    ctx.strokeRect(10, -5, 16, 10);
    // 본체
    ctx.fillStyle = '#dee2e6';
    roundRectPath(ctx, -8, -8, 16, 16, 4);
    ctx.fill();
    // 안테나 불빛
    ctx.fillStyle = Math.sin(timeSec * 8) > 0 ? '#ff4d6d' : '#ffd166';
    ctx.beginPath();
    ctx.arc(0, -12, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPlanetMars(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#e76f51';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(157, 2, 8, 0.32)';
    ctx.beginPath();
    ctx.arc(-5, -4, 4.5, 0, Math.PI * 2);
    ctx.arc(6, 5, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRingedSaturn(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.24);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 235, 180, 0.8)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 48, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawIcePlanet(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0.2, 2.3);
    ctx.stroke();
    ctx.restore();
  }

  // 스테이지 고정 지형 블록 렌더링
  function drawTerrainBlock(tb) {
    const w = tb.right - tb.left;
    const h = SLIME_H;
    const x = tb.left;
    const y = -tb.topY;

    ctx.save();
    if (tb.kind === 'cloud') {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#90e0ef';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, x, y + 3, w, h - 3, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e0fbfc';
      roundRectPath(ctx, x + 8, y + 7, Math.max(12, w - 16), 8, 4);
      ctx.fill();
    } else if (tb.kind === 'ice') {
      const ig = ctx.createLinearGradient(x, y, x, y + h);
      ig.addColorStop(0, '#e0fbfc');
      ig.addColorStop(1, '#72efdd');
      ctx.fillStyle = ig;
      ctx.strokeStyle = '#0096c7';
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, x, y, w, h, 8);
      ctx.fill();
      ctx.stroke();
    } else if (tb.kind === 'stump') {
      ctx.fillStyle = '#9c6644';
      ctx.strokeStyle = '#582f0e';
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, x, y, w, h, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ddb892';
      ctx.fillRect(x + 6, y + 4, Math.max(8, w - 12), 5);
    } else if (tb.kind === 'pad') {
      ctx.fillStyle = '#495057';
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, x, y, w, h, 6);
      ctx.fill();
      ctx.stroke();
    } else {
      // 사막 바위 ('rock')
      ctx.fillStyle = '#d4a373';
      ctx.strokeStyle = '#8d5b4c';
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, x, y, w, h, 8);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSlimeBlock(slime, bottomAltitude, floorNumber, isActive, timeSec, showWorriedFace) {
    const color = RAINBOW_COLORS[slime.colorIdx % RAINBOW_COLORS.length];
    const baseBottomY = -bottomAltitude;
    const rawW = slime.right - slime.left;
    const centerX = (slime.left + slime.right) / 2;

    const squish = slime.squish || 0;
    const pulse = isActive ? Math.sin(timeSec * 6) * 0.02 + (slime.pulse || 0) * 0.08 : 0;
    const scaleY = 1 + squish + pulse;
    const scaleX = 1 - squish * 0.45 + pulse * 0.3;

    const drawW = rawW * scaleX;
    const drawH = SLIME_H * scaleY;
    const x = centerX - drawW / 2;
    const y = baseBottomY - drawH;

    ctx.save();
    if (isActive) ctx.globalAlpha = 0.95;

    const topR = Math.min(18, drawH * 0.55, drawW * 0.25);
    const botR = 6;
    ctx.beginPath();
    ctx.moveTo(x + topR, y);
    ctx.lineTo(x + drawW - topR, y);
    ctx.quadraticCurveTo(x + drawW, y, x + drawW, y + topR);
    ctx.lineTo(x + drawW, y + drawH - botR);
    ctx.quadraticCurveTo(x + drawW, y + drawH, x + drawW - botR, y + drawH);
    ctx.lineTo(x + botR, y + drawH);
    ctx.quadraticCurveTo(x, y + drawH, x, y + drawH - botR);
    ctx.lineTo(x, y + topR);
    ctx.quadraticCurveTo(x, y, x + topR, y);
    ctx.closePath();

    const grad = ctx.createLinearGradient(x, y, x, y + drawH);
    grad.addColorStop(0, color.light);
    grad.addColorStop(0.32, color.main);
    grad.addColorStop(1, color.dark);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = isActive ? 3 : 2.2;
    ctx.strokeStyle = isActive ? '#ffffff' : color.dark;
    if (isActive) ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    roundRectPath(ctx, x + 10, y + 4, Math.max(12, Math.min(42, drawW * 0.28)), 6, 3);
    ctx.fill();

    drawSlimeFace(centerX, y + drawH * 0.54, floorNumber, isActive, timeSec, showWorriedFace);

    if (drawW >= 76) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.font = '900 11.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${floorNumber}층`, x + 9, y + drawH * 0.58);
    }

    ctx.restore();
  }

  function drawSlimeFace(cx, cy, seed, isActive, timeSec, showWorriedFace) {
    ctx.save();
    ctx.translate(cx, cy);

    const isBlinking = !isActive && Math.sin(timeSec * 2.3 + seed * 1.7) > 0.96;
    ctx.fillStyle = '#22263a';
    ctx.strokeStyle = '#22263a';
    ctx.lineWidth = 2;

    if (showWorriedFace) {
      ctx.beginPath();
      ctx.arc(-9, -2, 3.2, 0, Math.PI * 2);
      ctx.arc(9, -2, 3.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 5, 3.5, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#ade8f4';
      ctx.beginPath();
      ctx.arc(16, -5, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (isBlinking) {
      ctx.beginPath();
      ctx.moveTo(-11, -2);
      ctx.lineTo(-6, -2);
      ctx.moveTo(6, -2);
      ctx.lineTo(11, -2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 2, 3.5, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-8, -2, 2.7, 0, Math.PI * 2);
      ctx.arc(8, -2, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-7.2, -3, 1, 0, Math.PI * 2);
      ctx.arc(8.8, -3, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 2, 3.8, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawActiveHandles(slime, timeSec) {
    const midY = -(slime.y + SLIME_H / 2);
    const bounce = Math.sin(timeSec * 5) * 2.5;

    const drawKnob = (hx, arrowText) => {
      ctx.save();
      ctx.translate(hx, midY);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#2f73ee';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1d53b8';
      ctx.font = '900 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrowText, 0, 0.5);
      ctx.restore();
    };

    drawKnob(slime.left - 19 - bounce, '◀');
    drawKnob(slime.right + 19 + bounce, '▶');
  }

  function drawDropGuideShadow() {
    if (!activeSlime) return;
    const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
    if (activeSlime.y - landingY < 6) return;

    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(activeSlime.left + 4, -activeSlime.y);
    ctx.lineTo(activeSlime.left + 4, -landingY);
    ctx.moveTo(activeSlime.right - 4, -activeSlime.y);
    ctx.lineTo(activeSlime.right - 4, -landingY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(0, 30, 70, 0.18)';
    ctx.beginPath();
    const midX = (activeSlime.left + activeSlime.right) / 2;
    const halfW = (activeSlime.right - activeSlime.left) / 2;
    ctx.ellipse(midX, -landingY, Math.max(10, halfW - 4), 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 바로 아래 받침 블록 위에 발바닥(🐾) 단차 힌트 표시
  function drawStepPawHints(timeSec) {
    if (!activeSlime) return;
    const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
    if (landingY <= 0) return;

    // 착지할 층(landingY)에 있는 받침 구간 찾기
    const supports = getAllPlacedBlocks().filter(
      (b) => Math.abs(b.topY - landingY) < 3 &&
        Math.min(activeSlime.right, b.right) - Math.max(activeSlime.left, b.left) >= MIN_CONTACT_OVERLAP
    );
    if (supports.length === 0) return;

    const supLeft = Math.min(...supports.map((s) => s.left));
    const supRight = Math.max(...supports.map((s) => s.right));
    const leftSpace = activeSlime.left - supLeft;
    const rightSpace = supRight - activeSlime.right;
    const bob = Math.sin(timeSec * 6) * 2;

    ctx.save();
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    if (leftSpace >= MIN_LEDGE) {
      ctx.fillText('🐾', supLeft + Math.min(leftSpace / 2, 16), -landingY - 3 + bob);
    }
    if (rightSpace >= MIN_LEDGE) {
      ctx.fillText('🐾', supRight - Math.min(rightSpace / 2, 16), -landingY - 3 + bob);
    }
    ctx.restore();
  }

  function drawCoins() {
    for (const c of coins) {
      const alpha = clamp(c.life / c.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(c.x, -c.y);

      ctx.fillStyle = '#ffd60a';
      ctx.strokeStyle = '#e85d04';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#9d0208';
      ctx.font = '900 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${c.num}`, 0, 0.5);
      ctx.restore();
    }
  }

  function drawConfetti() {
    for (const p of confetti) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life, 0, 1);
      ctx.translate(p.x, -p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      ctx.restore();
    }
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function roundRectPath(context, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + rad, y);
    context.arcTo(x + w, y, x + w, y + h, rad);
    context.arcTo(x + w, y + h, x, y + h, rad);
    context.arcTo(x, y + h, x, y, rad);
    context.arcTo(x, y, x + w, y, rad);
    context.closePath();
  }

  function lerpColor(hex1, hex2, t) {
    const c1 = parseInt(hex1.slice(1), 16);
    const c2 = parseInt(hex2.slice(1), 16);
    const r = Math.round(lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t));
    const g = Math.round(lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t));
    const b = Math.round(lerp(c1 & 255, c2 & 255, t));
    return `rgb(${r}, ${g}, ${b})`;
  }

  init();
})();
