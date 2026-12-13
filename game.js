// 태영이의 무지개 슬라임 계단 쌓기 - v6
// - 목표 층수 도달 시 새 슬라임 등장 멈춤 & [🚀 출발!] 집중 유도
// - 이미 쌓은 이전 슬라임 다시 선택해 잡기 & 빼낼 때 위쪽 슬라임 중력 낙하 물리
// - 20층 단위(1~20층 하늘 -> 21~40층 대기권 -> 41층+ 우주) 배경 전환
// - 실제 동물·공룡·로봇 이동/점프/성공/실패 사운드 연동
(() => {
  const WORLD_W = 700;
  const GROUND_H = 68;
  const SLIME_H = 36; // 20층 = 720px, 40층 = 1440px, 60층 = 2160px
  const EDGE_HANDLE_MARGIN = 36;
  const MIN_SLIME_W = 46;
  const DEFAULT_FIRST_W = 220;
  const GRAVITY = 1650;
  const MIN_CONTACT_OVERLAP = 8;
  const MIN_LEDGE = 8;
  const PLATFORM_MERGE_GAP = 14;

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
  const goClimbTextEl = document.getElementById('goClimbText');
  const undoBtn = document.getElementById('undoBtn');
  const resetBtn = document.getElementById('resetBtn');
  const soundBtn = document.getElementById('soundBtn');
  const openCharModalBtn = document.getElementById('openCharModalBtn');
  const selectedCharEmojiEl = document.getElementById('selectedCharEmoji');
  const openOptionsBtn = document.getElementById('openOptionsBtn');
  const optionsModal = document.getElementById('optionsModal');
  const closeOptionsBtn = document.getElementById('closeOptionsBtn');
  const volumeSlider = document.getElementById('volumeSlider');
  const volumeValueText = document.getElementById('volumeValueText');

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

  // 클리어 저장 데이터 로드
  const clearedSet = new Set();
  try {
    const savedJson = localStorage.getItem('ty_slime_cleared_stages');
    if (savedJson) {
      JSON.parse(savedJson).forEach((n) => clearedSet.add(Number(n)));
    }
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
  let currentStage = 1;
  let stageConfig = StageSystem.getStage(1);
  let selectedColorIdx = 0;
  let selectedCharId = 'dog';
  let phase = 'STACKING'; // 'STACKING' | 'CLIMBING' | 'COLLAPSING' | 'DONE'

  let terrainBlocks = [];
  let slimeBlocks = [];
  let nextBlockUid = 1;
  let nextOrderNum = 1;
  let activeSlime = null;
  let goalAlertPlayed = false;
  let waitCharHopTimer = 0;
  let cascadeLandSoundCooldown = 0;

  // 물리/붕괴 상태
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

  function getVisibleLeft() {
    return -offsetX / (renderScale || 1);
  }

  function getVisibleRight() {
    return WORLD_W + offsetX / (renderScale || 1);
  }

  function getPlayLeft() {
    return getVisibleLeft() + EDGE_HANDLE_MARGIN;
  }

  function getPlayRight() {
    return getVisibleRight() - EDGE_HANDLE_MARGIN;
  }

  function getMaxSlimeW() {
    return Math.max(590, getPlayRight() - getPlayLeft());
  }

  let dragState = null;

  // 등반 캐릭터 상태
  let climber = null;
  let paradeFriends = [];

  // 이펙트 & 고도 구간별(1~10층 지상과 하늘 -> 20~40층 하늘 -> 40~60층 대기권 -> 60층+ 우주) 배경 요소들
  let coins = [];
  let confetti = [];
  const spaceStars = [];
  const shootingStars = [];
  let nextMeteorTimer = 2.0;

  // 대기권 상부(52층 = 고도 1872px)부터 깊은 우주(108층 = 고도 3888px)까지 별 185개 배치
  for (let i = 0; i < 185; i++) {
    const isCrossStar = i % 3 === 0;
    spaceStars.push({
      x: -180 + Math.random() * (WORLD_W + 360),
      y: 1860 + Math.random() * 2050,
      r: isCrossStar ? (2.4 + Math.random() * 2.8) : (1.1 + Math.random() * 2.0),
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

  function getTerrainMaxFloor() {
    let maxT = 0;
    for (const t of terrainBlocks) {
      if (t.topY > maxT) maxT = t.topY;
    }
    return Math.round(maxT / SLIME_H);
  }

  function getPlayerMaxFloor() {
    let maxS = 0;
    for (const b of slimeBlocks) {
      if (!b.isFalling && b.topY > maxS) maxS = b.topY;
    }
    return Math.round(maxS / SLIME_H);
  }

  function getCurrentMaxFloor() {
    const pMax = getPlayerMaxFloor();
    if (pMax > 0) return Math.max(pMax, getTerrainMaxFloor());
    return getTerrainMaxFloor();
  }

  // 플레이어가 직접 놓은 슬라임이 스테이지 목표 높이에 도달했는지 확인
  function hasReachedStageGoal() {
    if (!Number.isFinite(stageConfig.goalFloors)) return false;
    return getPlayerMaxFloor() >= stageConfig.goalFloors;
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
    nextOrderNum = 1;
    coins = [];
    confetti = [];
    paradeFriends = [];
    climber = null;
    lastCollapseUndoable = false;
    goalAlertPlayed = false;
    waitCharHopTimer = 0;

    collapseClusterIds = new Set();
    warningLevel = 0;
    collapseAngle = 0;
    collapseVel = 0;
    phase = 'STACKING';

    // 지형 기지가 높은 스테이지(후반 월드)는 시작 카메라를 기지 상단에 바로 맞춤
    const baseTopY = getTerrainMaxFloor() * SLIME_H;
    const visibleWorldH = viewH / renderScale - GROUND_H;
    cameraY = Math.max(0, baseTopY + SLIME_H * 2 - visibleWorldH * 0.56);
    targetCameraY = cameraY;

    resultModal.classList.add('hidden');
    stageMapModal.classList.add('hidden');
    tiltWarning.classList.add('hidden');

    selectColor(0, false);
    spawnNextActiveSlime();
    updateHintText();
    updateHUD();
  }

  function getAllPlacedBlocks() {
    return [...terrainBlocks, ...slimeBlocks];
  }

  // 2D 착지 높이 계산 (excludeUid를 지정하면 자기 자신 제외, includeActive가 true면 현재 손에 든 activeSlime도 장애물로 고려)
  function findLandingY(left, right, currentY = Infinity, excludeUid = null, includeActive = false) {
    const all = [];
    for (const t of terrainBlocks) all.push(t);
    for (const s of slimeBlocks) {
      if (s.uid !== excludeUid) all.push(s);
    }
    if (includeActive && activeSlime) {
      all.push({
        left: activeSlime.left,
        right: activeSlime.right,
        bottomY: activeSlime.y,
        topY: activeSlime.y + SLIME_H
      });
    }

    let surfaceY = 0;
    for (const b of all) {
      const overlap = Math.min(right, b.right) - Math.max(left, b.left);
      if (overlap >= MIN_CONTACT_OVERLAP && b.topY <= currentY + SLIME_H * 0.48) {
        if (b.topY > surfaceY) {
          surfaceY = b.topY;
        }
      }
    }

    let guard = 0;
    while (guard++ < 45) {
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
    const playLeft = getPlayLeft();
    const playRight = getPlayRight();
    const w = clamp(right - left, MIN_SLIME_W, getMaxSlimeW());
    let l = left;
    let r = left + w;
    if (l < playLeft) {
      l = playLeft;
      r = l + w;
    }
    if (r > playRight) {
      r = playRight;
      l = r - w;
    }
    return { left: l, right: r };
  }

  // 새 슬라임 등장 (단, 스테이지 목표 높이에 이미 도달했다면 새 슬라임을 자동 생성하지 않고 [🚀 출발!]로 유도!)
  function spawnNextActiveSlime(customWidth = null, customCenter = null, customRestY = null, skipDrop = false) {
    if (hasReachedStageGoal()) {
      activeSlime = null;
      if (!goalAlertPlayed) {
        goalAlertPlayed = true;
        waitCharHopTimer = 1.2;
        SoundFX.playGoalReady();
        SoundFX.playCharJump(selectedCharId);
      }
      return;
    }
    goalAlertPlayed = false;

    const lastSlime = slimeBlocks.length > 0 ? slimeBlocks[slimeBlocks.length - 1] : null;
    const topTerrain = terrainBlocks.length > 0 ? terrainBlocks[terrainBlocks.length - 1] : null;

    let defaultW = DEFAULT_FIRST_W;
    if (lastSlime) {
      defaultW = clamp(lastSlime.right - lastSlime.left, 86, 250);
    } else if (topTerrain) {
      defaultW = clamp((topTerrain.right - topTerrain.left) - 26, 86, 230);
    }
    const width = clamp(customWidth !== null ? customWidth : defaultW, MIN_SLIME_W, getMaxSlimeW());

    let center = WORLD_W / 2;
    if (customCenter !== null) {
      center = customCenter;
    } else if (lastSlime) {
      center = (lastSlime.left + lastSlime.right) / 2;
    } else if (topTerrain) {
      center = (topTerrain.left + topTerrain.right) / 2;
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
      orderNum: nextOrderNum,
      isRegrabbed: false,
      pulse: 1,
      squish: 0,
      squishVel: 0
    };
  }

  // ---------------- 2D 다중 블록 접지면 물리 (수직 접촉 하중 전달 & 평평한 바닥 0도 유지) ----------------
  function evaluate2DStability(slimes, terrains) {
    const settledSlimes = slimes.filter((s) => !s.isFalling);
    if (settledSlimes.length === 0) {
      return {
        collapsed: false,
        clusterIds: new Set(),
        pivotX: WORLD_W / 2,
        pivotY: 0,
        dir: 1
      };
    }

    const allBlocks = [...terrains, ...settledSlimes];
    const sortedSlimes = [...settledSlimes].sort((a, b) => b.bottomY - a.bottomY);
    const accMass = new Map();
    const accWeightedX = new Map();
    const soleClusterMap = new Map();

    for (const s of sortedSlimes) {
      const w = s.right - s.left;
      const c = (s.left + s.right) / 2;
      accMass.set(s.uid, w);
      accWeightedX.set(s.uid, w * c);
      soleClusterMap.set(s.uid, new Set([s.uid]));
    }

    for (const s of sortedSlimes) {
      if (s.bottomY <= 1) continue;

      const supports = [];
      for (const cand of allBlocks) {
        if (cand.uid === s.uid) continue;
        if (Math.abs(cand.topY - s.bottomY) <= 2) {
          const cL = Math.max(s.left, cand.left);
          const cR = Math.min(s.right, cand.right);
          const ov = cR - cL;
          if (ov >= MIN_CONTACT_OVERLAP) {
            supports.push({ block: cand, cL, cR, overlap: ov });
          }
        }
      }

      const myCluster = soleClusterMap.get(s.uid);
      const totalM = accMass.get(s.uid);
      const comX = accWeightedX.get(s.uid) / totalM;

      if (supports.length === 0) {
        return {
          collapsed: true,
          clusterIds: myCluster,
          pivotX: (s.left + s.right) / 2,
          pivotY: s.bottomY,
          dir: 1
        };
      }

      let spanLeft = Infinity;
      let spanRight = -Infinity;
      for (const sup of supports) {
        if (sup.cL < spanLeft) spanLeft = sup.cL;
        if (sup.cR > spanRight) spanRight = sup.cR;
      }

      const collapseGrace = 4;
      if (s.right > spanRight + 1 && comX > spanRight + collapseGrace) {
        return {
          collapsed: true,
          clusterIds: myCluster,
          pivotX: spanRight,
          pivotY: s.bottomY,
          dir: 1
        };
      }
      if (s.left < spanLeft - 1 && comX < spanLeft - collapseGrace) {
        return {
          collapsed: true,
          clusterIds: myCluster,
          pivotX: spanLeft,
          pivotY: s.bottomY,
          dir: -1
        };
      }

      if (supports.length === 1) {
        const sup = supports[0];
        if (!sup.block.isTerrain && accMass.has(sup.block.uid)) {
          const pressureX = clamp(comX, sup.cL, sup.cR);
          accMass.set(sup.block.uid, accMass.get(sup.block.uid) + totalM);
          accWeightedX.set(sup.block.uid, accWeightedX.get(sup.block.uid) + totalM * pressureX);
          const parentCluster = soleClusterMap.get(sup.block.uid);
          myCluster.forEach((id) => parentCluster.add(id));
        }
      } else if (supports.length === 2) {
        supports.sort((a, b) => (a.cL + a.cR) - (b.cL + b.cR));
        const supL = supports[0];
        const supR = supports[1];
        const pL = clamp(comX, supL.cL, supL.cR);
        const pR = clamp(comX, supR.cL, supR.cR);
        const shareR = (pR - pL) < 1 ? 0.5 : clamp((comX - pL) / (pR - pL), 0, 1);
        const shareL = 1 - shareR;

        if (!supL.block.isTerrain && accMass.has(supL.block.uid)) {
          const mL = totalM * shareL;
          accMass.set(supL.block.uid, accMass.get(supL.block.uid) + mL);
          accWeightedX.set(supL.block.uid, accWeightedX.get(supL.block.uid) + mL * pL);
        }
        if (!supR.block.isTerrain && accMass.has(supR.block.uid)) {
          const mR = totalM * shareR;
          accMass.set(supR.block.uid, accMass.get(supR.block.uid) + mR);
          accWeightedX.set(supR.block.uid, accWeightedX.get(supR.block.uid) + mR * pR);
        }
      } else {
        const weights = supports.map((sup) => {
          const px = clamp(comX, sup.cL, sup.cR);
          return { sup, px, w: 1 / (Math.abs(comX - px) + 10) };
        });
        let wSum = 0;
        for (const item of weights) wSum += item.w;
        for (const item of weights) {
          if (!item.sup.block.isTerrain && accMass.has(item.sup.block.uid)) {
            const mShare = totalM * (item.w / wSum);
            accMass.set(item.sup.block.uid, accMass.get(item.sup.block.uid) + mShare);
            accWeightedX.set(item.sup.block.uid, accWeightedX.get(item.sup.block.uid) + mShare * item.px);
          }
        }
      }
    }

    return {
      collapsed: false,
      clusterIds: new Set(),
      pivotX: WORLD_W / 2,
      pivotY: 0,
      dir: 1
    };
  }

  // ---------------- 슬라임 놓기 확정 ----------------
  function confirmActiveSlime() {
    if (phase !== 'STACKING' || !activeSlime) return;
    SoundFX.ensureContext();

    const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
    const assignedOrder = activeSlime.isRegrabbed ? activeSlime.orderNum : nextOrderNum++;

    const newBlock = {
      uid: `S_${nextBlockUid++}`,
      orderNum: assignedOrder,
      left: activeSlime.left,
      right: activeSlime.right,
      bottomY: landingY,
      topY: landingY + SLIME_H,
      vy: 0,
      isFalling: false,
      colorIdx: activeSlime.colorIdx,
      squish: -0.26,
      squishVel: 0,
      isTerrain: false
    };

    slimeBlocks.push(newBlock);
    activeSlime = null;
    SoundFX.playSlimeConfirm();

    const stability = evaluate2DStability(slimeBlocks, terrainBlocks);
    warningLevel = stability.collapsed ? 2 : 0;

    if (stability.collapsed) {
      triggerCollapse(stability);
      return;
    }

    const nextColor = (selectedColorIdx + 1) % RAINBOW_COLORS.length;
    selectColor(nextColor, false);
    // 목표 층수 이상 도달하면 spawnNextActiveSlime 내부에서 새 슬라임 생성을 멈추고 [🚀 출발!] 유도!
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
    collapseAngle = 0;
    collapseVel = collapseDir * 0.65;
    lastCollapseUndoable = true;
    tiltWarning.classList.add('hidden');
    hintPill.textContent = '앗! 허공으로 너무 많이 삐져나와서 슬라임이 떨어졌어요!';
    SoundFX.playCollapse();
    SoundFX.playCharFail(selectedCharId);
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

  // ---------------- 이미 놓인 슬라임들 중력 낙하 처리 (중간 슬라임을 빼냈을 때 위 슬라임들이 아래로 툭 떨어짐!) ----------------
  function updatePlacedSlimesGravity(dt) {
    if (slimeBlocks.length === 0) return;

    let anyMoved = false;
    // 아래층부터 순서대로 지지면 확인
    const bottomUp = [...slimeBlocks].sort((a, b) => a.bottomY - b.bottomY);
    for (const sb of bottomUp) {
      // 아직 자리에서 빼내지 않은(pulledOut === false) 상태일 때만 activeSlime이 받침 역할을 유지하고, 조금이라도 끌어서 빼내면 즉시 위 슬라임이 아래로 낙하!
      const activeIsUnder = Boolean(
        activeSlime &&
        !activeSlime.pulledOut &&
        activeSlime.y + SLIME_H <= sb.bottomY + 6 &&
        sb.bottomY - (activeSlime.y + SLIME_H) < SLIME_H * 0.55
      );
      const targetY = findLandingY(sb.left, sb.right, sb.bottomY, sb.uid, activeIsUnder);

      if (sb.bottomY > targetY + 0.5) {
        anyMoved = true;
        sb.isFalling = true;
        sb.vy = (sb.vy || 0) - GRAVITY * dt;
        sb.bottomY += sb.vy * dt;
        if (sb.bottomY <= targetY) {
          sb.bottomY = targetY;
          sb.vy = 0;
          sb.isFalling = false;
          sb.squish = -0.22;
          if (cascadeLandSoundCooldown <= 0) {
            SoundFX.playSlimeDrop(0.7);
            cascadeLandSoundCooldown = 0.08;
          }
        }
        sb.topY = sb.bottomY + SLIME_H;
      } else {
        if (Math.abs(sb.bottomY - targetY) > 0.01 || sb.isFalling) anyMoved = true;
        sb.bottomY = targetY;
        sb.topY = targetY + SLIME_H;
        sb.vy = 0;
        sb.isFalling = false;
      }
    }

    if (anyMoved) {
      updateHUD();
    }

    // 위 슬라임들이 떨어져서 최고 높이가 목표 아래로 내려갔고 현재 손에 든 슬라임도 없다면 새 슬라임 다시 공급
    if (phase === 'STACKING' && !activeSlime && !hasReachedStageGoal()) {
      goalAlertPlayed = false;
      spawnNextActiveSlime();
      updateHintText();
      updateHUD();
    }
  }

  // ---------------- 2D 다중 플랫폼 캐릭터 등반 엔진 ----------------
  function buildPlatformsGraph() {
    const all = getAllPlacedBlocks();
    let maxLevel = 0;
    for (const b of all) {
      const lv = Math.round(b.topY / SLIME_H);
      if (lv > maxLevel) maxLevel = lv;
    }

    const byLevel = [];
    byLevel[0] = [{
      id: 'P_0_0',
      level: 0,
      topY: 0,
      left: getVisibleLeft() + 10,
      right: getVisibleRight() - 10,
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

  function canClimbPlatformSide(P, Q, side, byLevel) {
    if (Q.left > P.right + 12 || Q.right < P.left - 12) return false;
    const upperPlatforms = byLevel[Q.level + 1] || [];
    const goalLv = stageConfig.goalFloors;

    if (side === 'left') {
      if (P.level === 0) {
        if (Q.left < getPlayLeft() - 6) return false;
      } else {
        if ((Q.left - P.left) < MIN_LEDGE) return false;
      }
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
        if (Q.right > getPlayRight() + 6) return false;
      } else {
        if ((P.right - Q.right) < MIN_LEDGE) return false;
      }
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

  // 대기 중인 캐릭터 위치 계산 (후반 고지대 스테이지에서는 기지 상단 발판에서 대기!)
  function getWaitingCharacterPos() {
    const tMax = getTerrainMaxFloor();
    if (tMax >= 5 && terrainBlocks.length > 0) {
      const campLv = Math.max(1, tMax - 1);
      const campBlock = terrainBlocks.find((b) => Math.round(b.topY / SLIME_H) === campLv) || terrainBlocks[terrainBlocks.length - 1];
      return {
        x: campBlock.left + 14,
        y: campBlock.topY,
        campLevel: Math.round(campBlock.topY / SLIME_H)
      };
    }
    const firstBlock = slimeBlocks[0] || terrainBlocks[0];
    return {
      x: firstBlock ? clamp(firstBlock.left - 30, getVisibleLeft() + 18, 140) : 95,
      y: 0,
      campLevel: 0
    };
  }

  function startClimbing() {
    // 혹시 손에 잡은 채 아직 확정 안 한 슬라임이 있으면 제자리에 안착 후 출발!
    if (activeSlime) {
      confirmActiveSlime();
      if (phase === 'COLLAPSING') return;
    }
    if (slimeBlocks.length === 0 && terrainBlocks.length === 0) return;

    phase = 'CLIMBING';
    activeSlime = null;
    tiltWarning.classList.add('hidden');
    updateHUD();

    const graph = buildPlatformsGraph();
    const waitPos = getWaitingCharacterPos();
    let startPlat = graph.byLevel[0][0];

    if (waitPos.campLevel > 0 && graph.byLevel[waitPos.campLevel] && graph.byLevel[waitPos.campLevel][0]) {
      startPlat = graph.byLevel[waitPos.campLevel][0];
    }

    const nextLv = graph.byLevel[startPlat.level + 1] || [];
    const firstLeft = nextLv.length > 0 ? nextLv[0].left : 240;
    const minGroundX = getVisibleLeft() + 16;
    const startX = startPlat.level === 0 ? Math.max(minGroundX, firstLeft - 34) : startPlat.left + 12;
    const firstGoalX = startPlat.level === 0
      ? Math.max(minGroundX, firstLeft - 14)
      : clamp(firstLeft - 10, startPlat.left + 5, startPlat.right - 5);

    climber = {
      charId: selectedCharId,
      graph,
      currentPlatform: startPlat,
      x: startX,
      y: startPlat.topY,
      dir: 1,
      side: 'left',
      triedOpposite: false,
      action: 'APPROACH_FIRST',
      timer: 0,
      firstGoalX,
      jumpStartX: startX,
      jumpStartY: startPlat.topY,
      jumpEndX: firstLeft + 14,
      jumpEndY: (startPlat.level + 1) * SLIME_H,
      jumpProgress: 0,
      nextPlatform: null,
      targetX: startX,
      mood: 'walk',
      bubble: '',
      stepsClimbed: 0,
      stepSoundTimer: 0.04,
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

  function tickWalkStepSound(dt) {
    if (!climber) return;
    climber.stepSoundTimer = (climber.stepSoundTimer || 0) - dt;
    if (climber.stepSoundTimer <= 0) {
      climber.stepSoundTimer = 0.24;
      SoundFX.playCharStep(climber.charId);
    }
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
          tickWalkStepSound(dt);
        }
        break;
      }

      case 'JUMP': {
        climber.mood = 'jump';
        climber.jumpProgress += dt / 0.33;
        const p = Math.min(1, climber.jumpProgress);
        climber.x = lerp(climber.jumpStartX, climber.jumpEndX, p);
        const arc = Math.sin(p * Math.PI) * 26;
        climber.y = lerp(climber.jumpStartY, climber.jumpEndY, p) + arc;

        if (p >= 1) {
          climber.x = climber.jumpEndX;
          climber.y = climber.jumpEndY;
          climber.currentPlatform = climber.nextPlatform;
          climber.stepsClimbed++;

          for (const sb of slimeBlocks) {
            if (
              Math.abs(sb.topY - climber.y) < 3 &&
              climber.x >= sb.left - 8 &&
              climber.x <= sb.right + 8
            ) {
              sb.squish = -0.22;
            }
          }
          SoundFX.playCoin(climber.stepsClimbed - 1);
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

        if (currP.level >= goalFloors) {
          climber.targetX = (currP.left + currP.right) / 2;
          climber.action = 'WALK_TO_TOP_CENTER';
          break;
        }

        const oppSide = climber.side === 'left' ? 'right' : 'left';
        const bestSame = pickBestNextPlatform(currP, climber.side, climber.graph.byLevel);
        const bestOpp = pickBestNextPlatform(currP, oppSide, climber.graph.byLevel);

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
              ? Math.max(getVisibleLeft() + 14, Q.left - 14)
              : clamp(Q.left - 10, currP.left + 5, currP.right - 5);
            climber.pendingLandX = Q.level >= goalFloors
              ? Math.min((Q.left + Q.right) / 2, Q.left + 24)
              : Math.min(Q.right - 10, Q.left + 14);
          } else {
            climber.jumpTakeOffX = currP.level === 0
              ? Math.min(getVisibleRight() - 14, Q.right + 14)
              : clamp(Q.right + 10, currP.left + 5, currP.right - 5);
            climber.pendingLandX = Q.level >= goalFloors
              ? Math.max((Q.left + Q.right) / 2, Q.right - 24)
              : Math.max(Q.left + 10, Q.right - 14);
          }
          climber.nextPlatform = Q;
          climber.action = 'WALK_TO_TAKEOFF';
        } else if (!climber.triedOpposite) {
          climber.triedOpposite = true;
          climber.bubble = '!';
          climber.action = 'TURN_PAUSE';
          climber.timer = 0.28;
          SoundFX.playTurnAround();
          const oppName = climber.side === 'left' ? '오른쪽(반대편)' : '왼쪽(반대편)';
          hintPill.textContent = `❗ 이쪽은 못 올라가네요! ${oppName}으로 가서 확인해 볼게요!`;
        } else {
          climber.bubble = '?';
          climber.mood = 'confused';
          climber.dir = inwardDirForSide(climber.side);
          climber.action = 'BLOCKED_END';
          climber.timer = 1.25;
          SoundFX.playBlocked();
          SoundFX.playCharFail(climber.charId);
          hintPill.textContent = '❓ 못 올라갔어요! 이미 놓은 슬라임을 클릭해 옮기거나 이어서 더 놓아봐요!';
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
          tickWalkStepSound(dt);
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
              ? Math.max(getVisibleLeft() + 16, minL - 14)
              : Math.min(getVisibleRight() - 16, maxR + 14);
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
          tickWalkStepSound(dt);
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
          climber.timer = 1.5;
          onClimbSuccess();
        } else {
          climber.dir = diff >= 0 ? 1 : -1;
          climber.x += Math.sign(diff) * walkSpeed * dt;
          tickWalkStepSound(dt);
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
    SoundFX.playCharJump(climber.charId);
  }

  function onClimbSuccess() {
    SoundFX.playFanfare();
    SoundFX.playCharWin(climber.charId);

    const reachedLv = climber.currentPlatform.level;
    hintPill.textContent = `🎊 야호!! ${reachedLv}층 골인 도착 성공!!`;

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

    if (currentStage > 0 && currentStage % 10 === 0) {
      const highest = getHighestClearedStage();
      const unlockedChars = CharacterSystem.getCharacters().filter(
        (c) => c.unlockStage <= highest && c.id !== selectedCharId
      );
      const baseY = climber.currentPlatform.topY;
      paradeFriends = unlockedChars.slice(0, 4).map((ch, idx) => ({
        charId: ch.id,
        x: clamp(climber.x - 90 + idx * 60, 40, WORLD_W - 40),
        y: Math.max(0, baseY - (idx + 1) * SLIME_H),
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
      resultDesc.textContent = `슬라임 ${slimeBlocks.length}개로 멋진 계단을 만들어 골인했어요!`;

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
        resultDesc.textContent = `${opts.reachedLv}층까지 잘 올라갔어요! ${opts.goalFloors}층 골인 깃발까지 슬라임을 더 쌓아보세요!`;
      } else {
        resultTitle.textContent = '앗! 중간에 길이 막혔어요!';
        resultDesc.textContent = `이미 놓은 슬라임을 마우스·손가락으로 클릭하면 다시 잡아서 계단 턱이 생기게 옮길 수 있어요!`;
      }
      fixRetryBtn.classList.remove('hidden');
      fixRetryBtn.textContent = '🔧 슬라임 고쳐서 다시 출발';
    }

    resultModal.classList.remove('hidden');
  }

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
    warningLevel = 0;

    phase = 'STACKING';
    if (restored) {
      selectColor(restored.colorIdx, false);
      activeSlime = {
        left: restored.left,
        right: restored.right,
        y: restored.bottomY + SLIME_H * 1.5,
        vy: 0,
        isFalling: true,
        hasBounced: false,
        playSoundOnLand: true,
        colorIdx: restored.colorIdx,
        orderNum: restored.orderNum,
        isRegrabbed: true,
        pulse: 1,
        squish: 0,
        squishVel: 0
      };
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
    goalAlertPlayed = false;
    selectColor(popped.colorIdx, false);
    activeSlime = {
      left: popped.left,
      right: popped.right,
      y: popped.bottomY,
      vy: 0,
      isFalling: false,
      hasBounced: false,
      playSoundOnLand: false,
      colorIdx: popped.colorIdx,
      orderNum: popped.orderNum,
      isRegrabbed: true,
      pulse: 1,
      squish: -0.14,
      squishVel: 0
    };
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

    const reachedGoal = hasReachedStageGoal();
    counterBadgeEl.classList.toggle('goal-reached', reachedGoal);

    const isStacking = phase === 'STACKING';

    // 목표 높이에 도달해 새 슬라임이 더 이상 없으면 [슬라임 놓기] 버튼을 숨기고 [🚀 출발!] 버튼만 큼직하게 강조! (슬라임 더 쓰기 버튼 없음)
    if (isStacking && !activeSlime && reachedGoal) {
      confirmBtn.classList.add('hidden');
      goClimbTextEl.textContent = '다 쌓았어요! 출발!!';
    } else {
      confirmBtn.classList.remove('hidden');
      confirmBtn.disabled = !isStacking || !activeSlime;
      goClimbTextEl.textContent = '출발!';
    }

    goClimbBtn.disabled = !isStacking || (slimeBlocks.length === 0 && !activeSlime);
    goClimbBtn.classList.toggle('ready-pulse', isStacking && reachedGoal && !activeSlime);
    undoBtn.disabled = !isStacking || slimeBlocks.length === 0;

    const ch = CharacterSystem.getById(selectedCharId);
    selectedCharEmojiEl.textContent = ch.emoji;
  }

  function updateHintText() {
    if (phase !== 'STACKING') return;
    const goal = stageConfig.goalFloors;

    if (hasReachedStageGoal() && !activeSlime) {
      hintPill.textContent = '🎉 골인 높이에 도착! [🚀 출발!!]을 눌러요! (놓은 슬라임을 클릭해 고칠 수도 있어요)';
    } else if (activeSlime && activeSlime.isRegrabbed) {
      hintPill.textContent = `✋ ${activeSlime.orderNum}번 슬라임을 다시 잡았어요! 옮기거나 늘린 뒤 [✔ 슬라임 놓기]를 눌러요!`;
    } else if (slimeBlocks.length === 0 && stageConfig.tip) {
      hintPill.textContent = stageConfig.tip;
    } else if (Number.isFinite(goal)) {
      hintPill.textContent = `🏁 ${goal}층 골인 깃발까지 쌓아보세요! (이미 놓은 슬라임도 클릭하면 다시 잡을 수 있어요)`;
    } else {
      hintPill.textContent = '🌈 우주까지 마음껏 쌓고 [🚀 출발!]을 눌러보세요!';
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
          SoundFX.playCharJump(ch.id);
          updateHUD();
          openCharacterModal();
        });
      }
      charGrid.appendChild(card);
    });

    charModal.classList.remove('hidden');
  }

  // ---------------- 입력 처리 (새 슬라임 조작 + 이미 놓은 이전 슬라임 다시 선택해 잡기!) ----------------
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
      worldY >= bottomY - 12 &&
      worldY <= topY + 18
    ) {
      return 'body';
    }
    return null;
  }

  // 이미 쌓아 놓은 슬라임(1번, 2번, 3번...) 중 클릭한 위치에 있는 슬라임 찾기
  function findPlacedSlimeIndexAt(worldX, worldY) {
    if (phase !== 'STACKING') return -1;
    for (let i = slimeBlocks.length - 1; i >= 0; i--) {
      const sb = slimeBlocks[i];
      if (
        worldX >= sb.left - 4 &&
        worldX <= sb.right + 4 &&
        worldY >= sb.bottomY - 2 &&
        worldY <= sb.topY + 2
      ) {
        return i;
      }
    }
    return -1;
  }

  // 이미 놓은 슬라임을 다시 선택해 손에 잡기!
  function regrabPlacedSlime(index, pointerId, pt) {
    // 만약 이전에 다시 잡아둔 슬라임(isRegrabbed)을 아직 확정 안 한 상태였다면 먼저 제자리에 안전하게 내려놓아 증발 방지!
    if (activeSlime && activeSlime.isRegrabbed) {
      const settleY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
      slimeBlocks.push({
        uid: `S_${nextBlockUid++}`,
        orderNum: activeSlime.orderNum,
        left: activeSlime.left,
        right: activeSlime.right,
        bottomY: settleY,
        topY: settleY + SLIME_H,
        vy: 0,
        isFalling: false,
        colorIdx: activeSlime.colorIdx,
        squish: -0.15,
        squishVel: 0,
        isTerrain: false
      });
    }

    const [picked] = slimeBlocks.splice(index, 1);
    if (!picked) return;

    selectColor(picked.colorIdx, false);
    activeSlime = {
      left: picked.left,
      right: picked.right,
      y: picked.bottomY,
      vy: 0,
      isFalling: false,
      hasBounced: false,
      playSoundOnLand: false,
      colorIdx: picked.colorIdx,
      orderNum: picked.orderNum,
      isRegrabbed: true,
      pulse: 1,
      squish: -0.14,
      squishVel: 0
    };

    SoundFX.playColorPop(picked.colorIdx);
    canvas.setPointerCapture(pointerId);
    dragState = {
      mode: 'body',
      pointerId,
      startWorldX: pt.x,
      startWorldY: pt.y,
      origLeft: activeSlime.left,
      origRight: activeSlime.right,
      origY: activeSlime.y
    };

    updateHintText();
    updateHUD();
  }

  function onPointerDown(e) {
    if (phase !== 'STACKING') return;
    SoundFX.ensureContext();
    e.preventDefault();

    const pt = screenToWorld(e.clientX, e.clientY);

    // 1순위: 현재 조작 중인 activeSlime(양옆 손잡이 또는 몸통) 터치 여부 확인
    const zone = getActiveSlimeHitZone(pt.x, pt.y);
    if (zone && activeSlime) {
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
      return;
    }

    // 2순위: 이미 놓아둔 이전 슬라임(예: 2번 슬라임)을 클릭했는지 확인 -> 해당 슬라임 다시 잡기!
    const placedIdx = findPlacedSlimeIndexAt(pt.x, pt.y);
    if (placedIdx !== -1) {
      regrabPlacedSlime(placedIdx, e.pointerId, pt);
      return;
    }

    // 3순위: 대기 중인 캐릭터를 톡 건드리면 캐릭터가 반갑게 인사 소리!
    const waitPos = getWaitingCharacterPos();
    if (Math.abs(pt.x - waitPos.x) <= 24 && pt.y >= waitPos.y - 6 && pt.y <= waitPos.y + 46) {
      waitCharHopTimer = 0.6;
      SoundFX.playCharJump(selectedCharId);
      return;
    }

    // 4순위: 빈 허공을 클릭하면 현재 activeSlime(있을 때만!)을 그 허공 위치로 이동
    if (activeSlime) {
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
      } else if (zone === 'body' || findPlacedSlimeIndexAt(pt.x, pt.y) !== -1) {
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
        getPlayLeft(),
        dragState.origRight - MIN_SLIME_W
      );
      checkActiveSlimeDropIfUnsupported();
      SoundFX.playStretch((activeSlime.right - activeSlime.left) / getMaxSlimeW());
    } else if (dragState.mode === 'right') {
      activeSlime.right = clamp(
        dragState.origRight + dx,
        dragState.origLeft + MIN_SLIME_W,
        getPlayRight()
      );
      checkActiveSlimeDropIfUnsupported();
      SoundFX.playStretch((activeSlime.right - activeSlime.left) / getMaxSlimeW());
    } else if (dragState.mode === 'body') {
      canvas.style.cursor = 'grabbing';
      if (Math.hypot(dx, dy) > 6) {
        activeSlime.pulledOut = true;
      }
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
      if (phase === 'STACKING' && (slimeBlocks.length > 0 || activeSlime)) {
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

    function syncSoundUI() {
      const on = SoundFX.isEnabled();
      const pct = Math.round(SoundFX.getVolume() * 100);
      soundBtn.textContent = on && pct > 0 ? '🔊 켜짐' : '🔇 꺼짐';
      soundBtn.classList.toggle('is-off', !on || pct === 0);
      if (volumeSlider) volumeSlider.value = String(on ? pct : 0);
      if (volumeValueText) volumeValueText.textContent = `${on ? pct : 0}%`;
    }

    soundBtn.addEventListener('click', () => {
      const next = !SoundFX.isEnabled();
      SoundFX.setEnabled(next);
      if (next && SoundFX.getVolume() <= 0) {
        SoundFX.setVolume(0.75);
      }
      syncSoundUI();
      if (next) SoundFX.playColorPop(0);
    });

    if (volumeSlider) {
      volumeSlider.addEventListener('input', () => {
        const pct = Number(volumeSlider.value);
        SoundFX.setVolume(pct / 100);
        if (pct === 0) {
          SoundFX.setEnabled(false);
        } else if (!SoundFX.isEnabled()) {
          SoundFX.setEnabled(true);
        }
        syncSoundUI();
      });
      volumeSlider.addEventListener('change', () => {
        if (SoundFX.isEnabled() && SoundFX.getVolume() > 0) {
          SoundFX.playColorPop(4);
        }
      });
    }

    if (openOptionsBtn && optionsModal) {
      openOptionsBtn.addEventListener('click', () => {
        SoundFX.ensureContext();
        SoundFX.playColorPop(2);
        syncSoundUI();
        optionsModal.classList.remove('hidden');
      });
      if (closeOptionsBtn) {
        closeOptionsBtn.addEventListener('click', () => {
          optionsModal.classList.add('hidden');
        });
      }
      optionsModal.addEventListener('click', (e) => {
        if (e.target === optionsModal) {
          optionsModal.classList.add('hidden');
        }
      });
    }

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
    if (cascadeLandSoundCooldown > 0) {
      cascadeLandSoundCooldown = Math.max(0, cascadeLandSoundCooldown - dt);
    }
    if (waitCharHopTimer > 0) {
      waitCharHopTimer = Math.max(0, waitCharHopTimer - dt);
    }

    for (const sb of slimeBlocks) {
      const force = -sb.squish * 140;
      sb.squishVel = (sb.squishVel + force * dt) * Math.pow(0.05, dt);
      sb.squish += sb.squishVel * dt;
    }

    // 중간 슬라임을 빼냈을 때 위쪽 슬라임들이 중력을 받아 아래로 떨어지는 물리 업데이트!
    if (phase === 'STACKING') {
      updatePlacedSlimesGravity(dt);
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
            isFalling: false,
            isTerrain: false
          }]
        : slimeBlocks;

      const stability = evaluate2DStability(evalSlimes, terrainBlocks);
      warningLevel = (isSettled && stability.collapsed) ? 2 : 0;

      if (warningLevel >= 2 && (slimeBlocks.length >= 1 || terrainBlocks.length >= 1)) {
        tiltWarning.classList.remove('hidden');
      } else {
        tiltWarning.classList.add('hidden');
      }
    }

    if (phase === 'COLLAPSING') {
      collapseVel += collapseDir * 2.8 * dt;
      collapseAngle = clamp(collapseAngle + collapseVel * dt, -1.4, 1.4);
    }

    if (phase === 'CLIMBING' || phase === 'DONE') {
      updateClimber(dt);
    }

    // 카메라 고도 추적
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

    // 56층 이상(우주 경계~깊은 우주, cameraY > 1780)에서 별똥별(유성) 등장!
    if (cameraY > 1780) {
      nextMeteorTimer -= dt;
      if (nextMeteorTimer <= 0) {
        nextMeteorTimer = 2.2 + Math.random() * 2.8;
        const baseAlt = Math.max(2160, cameraY + 240 + Math.random() * 220);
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

  // ---------------- 렌더링 (1~10층 지상과 하늘 -> 20~40층 하늘 -> 40~60층 대기권 -> 60층+ 우주) ----------------
  function render(timeSec) {
    ctx.clearRect(0, 0, viewW, viewH);

    drawSkyAtmosphereSpace();

    const groundScreenY = viewH - GROUND_H * renderScale + cameraY * renderScale;

    ctx.save();
    ctx.translate(offsetX, groundScreenY);
    ctx.scale(renderScale, renderScale);

    drawAltitudeWorldScenery(timeSec);

    for (const tb of terrainBlocks) {
      drawTerrainBlock(tb);
    }

    const collapsingIds = phase === 'COLLAPSING' ? collapseClusterIds : new Set();

    for (let i = 0; i < slimeBlocks.length; i++) {
      const sb = slimeBlocks[i];
      if (!collapsingIds.has(sb.uid)) {
        drawSlimeBlock(sb, sb.bottomY, sb.orderNum, false, timeSec, false);
      }
    }

    if (collapsingIds.size > 0 && phase === 'COLLAPSING') {
      ctx.save();
      ctx.translate(collapsePivotX, -collapsePivotY);
      ctx.rotate(collapseAngle);
      ctx.translate(-collapsePivotX, collapsePivotY);
      for (let i = 0; i < slimeBlocks.length; i++) {
        const sb = slimeBlocks[i];
        if (collapsingIds.has(sb.uid)) {
          drawSlimeBlock(sb, sb.bottomY, sb.orderNum, false, timeSec, true);
        }
      }
      ctx.restore();
    }

    if (phase === 'STACKING' && activeSlime) {
      drawDropGuideShadow();
      drawStepPawHints(timeSec);
      drawSlimeBlock(activeSlime, activeSlime.y, activeSlime.orderNum, true, timeSec, warningLevel >= 2);
      drawActiveHandles(activeSlime, timeSec);
    }

    if (phase === 'STACKING') {
      const waitPos = getWaitingCharacterPos();
      const readyGoal = hasReachedStageGoal() && !activeSlime;
      const excited = readyGoal || waitCharHopTimer > 0;
      CharacterSystem.drawCharacter(ctx, selectedCharId, waitPos.x, -waitPos.y, {
        dir: 1,
        animTime: timeSec,
        mood: excited ? 'happy' : 'idle',
        bubble: readyGoal ? '!' : ''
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

  // 고도 구간별로 확실히 구분되는 배경색:
  // [1~10층 지상과 낮은 하늘] -> [20~40층 밝고 푸른 하늘] -> [40~60층 대기권·성층권] -> [60층+ 깊은 우주]
  function drawSkyAtmosphereSpace() {
    const world = StageSystem.getWorldForStage(currentStage);

    // cameraY 0 ~ 500      (1~10층 지상과 하늘 -> 20층 하늘 진입): 따스한 지상 수평선 하늘 -> 상쾌한 하늘색
    // cameraY 500 ~ 1240   (20~40층 하늘 구간): 어두워지지 않고 맑고 밝은 푸른 낮 하늘 유지!
    // cameraY 1240 ~ 1960  (40~60층 대기권·성층권 구간): 푸른 하늘 -> 코발트 블루 -> 성층권 남색
    // cameraY 1960 ~ 2680+ (60층+ 우주 구간): 대기권 경계 너머 칠흑 같은 별빛 우주
    let topCol, midCol, botCol;

    if (cameraY <= 500) {
      const t = clamp(cameraY / 500, 0, 1);
      topCol = lerpColor(world.skyLowTop, '#2ea8e6', t);
      midCol = lerpColor(lerpColor(world.skyLowTop, world.skyLowBot, 0.52), '#7fd8ff', t);
      botCol = lerpColor(world.skyLowBot, '#d6f3ff', t);
    } else if (cameraY <= 1240) {
      const t = clamp((cameraY - 500) / 740, 0, 1);
      topCol = lerpColor('#2ea8e6', '#1b6ca8', t);
      midCol = lerpColor('#7fd8ff', '#4ea8de', t);
      botCol = lerpColor('#d6f3ff', '#9dd9f3', t);
    } else if (cameraY <= 1960) {
      const t = clamp((cameraY - 1240) / 720, 0, 1);
      topCol = lerpColor('#1b6ca8', '#09102e', t);
      midCol = lerpColor('#4ea8de', '#163268', t);
      botCol = lerpColor('#9dd9f3', '#2b5f98', t);
    } else {
      const t = clamp((cameraY - 1960) / 700, 0, 1);
      topCol = lerpColor('#09102e', '#02030a', t);
      midCol = lerpColor('#163268', '#070b22', t);
      botCol = lerpColor('#2b5f98', '#11173b', t);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, topCol);
    grad.addColorStop(0.52, midCol);
    grad.addColorStop(1, botCol);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  function drawAltitudeWorldScenery(timeSec) {
    const world = StageSystem.getWorldForStage(currentStage);

    // --- Zone 1: 1 ~ 10층 지상과 하늘 (고도 0 ~ 360px, 10~20층에서 하늘로 자연스럽게 연결) ---
    drawBrightSun(605, -330, timeSec);
    drawFluffyCloud(115 + Math.sin(timeSec * 0.35) * 10, -215, 0.85, 0.82);
    drawFluffyCloud(465 - Math.sin(timeSec * 0.32) * 12, -310, 0.92, 0.84);
    drawFluffyCloud(195 + Math.cos(timeSec * 0.28) * 12, -455, 0.88, 0.82);
    drawGroundLandscape(world);

    // --- Zone 2: 20 ~ 40층 푸른 하늘 (고도 720 ~ 1440px) ---
    drawFluffyCloud(540 + Math.sin(timeSec * 0.3) * 15, -620, 0.98, 0.88);
    drawFluffyCloud(125 - Math.cos(timeSec * 0.34) * 16, -755, 1.08, 0.9);
    drawFluffyCloud(515 + Math.sin(timeSec * 0.27) * 16, -910, 1.02, 0.86);
    drawFluffyCloud(160 + Math.cos(timeSec * 0.31) * 15, -1085, 0.96, 0.82);
    drawFluffyCloud(495 - Math.sin(timeSec * 0.29) * 15, -1275, 0.9, 0.78);
    drawFluffyCloud(145 + Math.sin(timeSec * 0.26) * 14, -1390, 0.82, 0.72);

    // 하늘을 나는 새 떼 (18층, 24층)
    drawFlyingBirds(250 + Math.sin(timeSec * 0.7) * 18, -660, timeSec);
    drawFlyingBirds(420 - Math.cos(timeSec * 0.6) * 20, -855, timeSec + 1.2);

    // 27층 부근 두둥실 알록달록 열기구 & 34층 부근 귀여운 여객기
    drawHotAirBalloon(575, -965 + Math.sin(timeSec * 1.4) * 8);
    drawCuteAirplane(210 + Math.sin(timeSec * 0.55) * 36, -1215 + Math.cos(timeSec * 1.1) * 5);

    // --- Zone 3: 40 ~ 60층 대기권·성층권 (고도 1440 ~ 2160px) ---
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(75, -1540);
    ctx.quadraticCurveTo(185, -1554, 290, -1538);
    ctx.moveTo(410, -1720);
    ctx.quadraticCurveTo(535, -1736, 635, -1718);
    ctx.moveTo(105, -1910);
    ctx.quadraticCurveTo(220, -1924, 325, -1908);
    ctx.stroke();
    ctx.restore();

    // 51층 부근 성층권 기상관측 기구
    drawWeatherBalloon(565, -1840 + Math.sin(timeSec * 1.8) * 7);

    // 60층(고도 2150px) 지구의 둥근 푸른 대기권/오존층 경계 빛띠 아크!
    ctx.save();
    ctx.beginPath();
    ctx.arc(WORLD_W / 2, -865, 1285, -Math.PI * 0.65, -Math.PI * 0.35);
    ctx.strokeStyle = 'rgba(114, 239, 221, 0.38)';
    ctx.lineWidth = 30;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(WORLD_W / 2, -865, 1298, -Math.PI * 0.65, -Math.PI * 0.35);
    ctx.strokeStyle = 'rgba(72, 202, 228, 0.25)';
    ctx.lineWidth = 16;
    ctx.stroke();
    ctx.restore();

    // --- Zone 4: 60층+ 깊은 우주 (고도 2160px 이상) ---
    drawNebulaGlow(190, -2380, 195, 'rgba(155, 93, 229, 0.24)');
    drawNebulaGlow(510, -2720, 215, 'rgba(0, 187, 249, 0.22)');
    drawNebulaGlow(235, -3120, 235, 'rgba(241, 91, 181, 0.2)');

    // 대기권 상부(52층~, cameraY > 1600)부터 별이 서서히 나타나 60층 이상 우주에서 선명하게 반짝임!
    const starVis = clamp((cameraY - 1600) / 400, 0, 1);
    if (starVis > 0.02) {
      for (const s of spaceStars) {
        const altFactor = clamp((s.y - 1850) / 320, 0.2, 1);
        const twinkle = 0.45 + 0.55 * Math.sin(timeSec * s.speed + s.phase);
        const alpha = starVis * altFactor * twinkle;
        if (alpha <= 0.03) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.hue;

        if (s.isCross) {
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

    // 63층 ~ 88층 우주 천체들
    drawCrescentMoon(115, -2280);
    drawCuteSatellite(555 + Math.sin(timeSec * 0.9) * 14, -2410, timeSec);
    drawPlanetMars(145, -2630);
    drawRingedSaturn(570, -2880);
    drawIcePlanet(210, -3160);

    // --- 목표 층수 골인 라인 & 직관적인 황금 트로피 배너 (6살 아이가 한눈에 목표 높이를 인지!) ---
    const goal = stageConfig.goalFloors;
    if (Number.isFinite(goal)) {
      const goalY = -goal * SLIME_H;
      const reached = hasReachedStageGoal();
      ctx.save();
      ctx.setLineDash([10, 7]);
      ctx.strokeStyle = reached ? '#4ade80' : (cameraY > 1550 ? '#fde047' : '#ffffff');
      ctx.lineWidth = reached ? 4 : 3;
      const playL = getPlayLeft();
      const playR = getPlayRight();
      ctx.beginPath();
      ctx.moveTo(playL, goalY);
      ctx.lineTo(playR, goalY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 왼쪽 & 오른쪽 양쪽에 눈에 확 띄는 골인 깃발·트로피 표시!
      const badgeW = reached ? 176 : 126;
      const badgeX = playR - badgeW - 4;
      const bob = Math.sin(timeSec * 5) * 3;

      ctx.fillStyle = reached ? '#22c55e' : '#ffb703';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      roundRectPath(ctx, badgeX, goalY - 30 + bob, badgeW, 28, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = reached ? '#ffffff' : '#4a2c00';
      ctx.font = '900 13.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        reached ? '🏆 골인! 🚀출발 눌러요!' : `🏁🏆 골인 ${goal}층`,
        badgeX + badgeW / 2,
        goalY - 16 + bob
      );
      ctx.restore();
    }

    // --- 테마 월드별 바닥 지면 ---
    const groundGrad = ctx.createLinearGradient(0, 0, 0, GROUND_H + 60);
    groundGrad.addColorStop(0, world.groundTop);
    groundGrad.addColorStop(0.3, world.groundMid);
    groundGrad.addColorStop(1, world.groundBot);
    ctx.fillStyle = groundGrad;
    ctx.fillRect(-500, 0, WORLD_W + 1000, GROUND_H + 120);

    ctx.fillStyle = world.groundTop;
    ctx.fillRect(-500, 0, WORLD_W + 1000, 6);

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

  // 1 ~ 10층(고도 0 ~ 360px) 구간을 '지상과 하늘'로 확실히 느끼게 해주는 원경 산맥·언덕·나무 풍경
  function drawGroundLandscape(world) {
    ctx.save();

    let farMtColor = 'rgba(116, 198, 157, 0.42)';
    let midHillColor = 'rgba(82, 183, 136, 0.55)';
    let nearHillColor = 'rgba(64, 145, 108, 0.45)';

    if (world.id === 2) {
      farMtColor = 'rgba(233, 196, 106, 0.48)';
      midHillColor = 'rgba(244, 162, 97, 0.52)';
      nearHillColor = 'rgba(231, 111, 81, 0.38)';
    } else if (world.id === 3) {
      farMtColor = 'rgba(144, 224, 239, 0.45)';
      midHillColor = 'rgba(168, 218, 220, 0.5)';
      nearHillColor = 'rgba(116, 198, 157, 0.4)';
    } else if (world.id === 4) {
      farMtColor = 'rgba(148, 163, 184, 0.5)';
      midHillColor = 'rgba(203, 213, 225, 0.6)';
      nearHillColor = 'rgba(148, 163, 184, 0.45)';
    } else if (world.id === 5) {
      farMtColor = 'rgba(100, 116, 139, 0.46)';
      midHillColor = 'rgba(71, 85, 105, 0.5)';
      nearHillColor = 'rgba(51, 65, 85, 0.45)';
    }

    // 1) 원경 산맥 (7 ~ 9.5층 높이: y = -250 ~ -340)
    ctx.fillStyle = farMtColor;
    ctx.beginPath();
    ctx.moveTo(-360, 0);
    ctx.lineTo(-175, -265);
    ctx.lineTo(-40, -240);
    ctx.lineTo(115, -335);
    ctx.lineTo(265, -210);
    ctx.lineTo(430, -345);
    ctx.lineTo(590, -230);
    ctx.lineTo(745, -315);
    ctx.lineTo(890, -225);
    ctx.lineTo(1060, 0);
    ctx.closePath();
    ctx.fill();

    // 만년설 봉우리 하이라이트 (산 정상 부분에 하얀 눈모자)
    if (world.id === 1 || world.id === 4) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      const peaks = [
        { x: 115, y: -335, lx: -40, ly: -240, rx: 265, ry: -210 },
        { x: 430, y: -345, lx: 265, ly: -210, rx: 590, ry: -230 },
        { x: 745, y: -315, lx: 590, ly: -230, rx: 890, ry: 0 }
      ];
      for (const pk of peaks) {
        const t = 0.28;
        ctx.beginPath();
        ctx.moveTo(pk.x, pk.y);
        ctx.lineTo(lerp(pk.x, pk.lx, t), lerp(pk.y, pk.ly, t));
        ctx.lineTo(pk.x, pk.y + 42);
        ctx.lineTo(lerp(pk.x, pk.rx, t), lerp(pk.y, pk.ry, t));
        ctx.closePath();
        ctx.fill();
      }
    }

    // 월드 2 사막 피라미드 원경 (5~7층 높이)
    if (world.id === 2) {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.38)';
      ctx.beginPath();
      ctx.moveTo(470, 0);
      ctx.lineTo(560, -215);
      ctx.lineTo(650, 0);
      ctx.closePath();
      ctx.fill();
    }

    // 2) 중경 둥근 언덕 (3.5 ~ 5층 높이: y = -125 ~ -185)
    ctx.fillStyle = midHillColor;
    ctx.beginPath();
    ctx.moveTo(-360, 0);
    ctx.quadraticCurveTo(30, -210, 250, -130);
    ctx.quadraticCurveTo(470, -55, 680, -185);
    ctx.quadraticCurveTo(860, -230, 1060, 0);
    ctx.closePath();
    ctx.fill();

    // 3) 근경 낮은 동산 (1.5 ~ 3층 높이: y = -65 ~ -110)
    ctx.fillStyle = nearHillColor;
    ctx.beginPath();
    ctx.moveTo(-360, 0);
    ctx.quadraticCurveTo(150, -95, 360, -115);
    ctx.quadraticCurveTo(620, -135, 1060, 0);
    ctx.closePath();
    ctx.fill();

    // 4) 지상 나무·선인장 실루엣 (1~2.5층 높이, 플레이 영역 양옆 위주로 아기자기하게 배치)
    if (world.id === 2) {
      // 귀여운 사막 선인장
      ctx.fillStyle = 'rgba(42, 157, 143, 0.75)';
      [58, 638].forEach((cx) => {
        roundRectPath(ctx, cx - 5, -54, 10, 54, 5);
        ctx.fill();
        roundRectPath(ctx, cx - 16, -40, 12, 7, 3.5);
        ctx.fill();
        roundRectPath(ctx, cx - 16, -50, 7, 15, 3.5);
        ctx.fill();
        roundRectPath(ctx, cx + 4, -34, 12, 7, 3.5);
        ctx.fill();
        roundRectPath(ctx, cx + 9, -46, 7, 17, 3.5);
        ctx.fill();
      });
    } else if (world.id === 4) {
      // 눈 덮인 전나무
      [52, 92, 615, 655].forEach((tx, idx) => {
        const s = idx % 2 === 0 ? 1 : 0.82;
        ctx.fillStyle = 'rgba(100, 116, 139, 0.7)';
        ctx.fillRect(tx - 3 * s, -18 * s, 6 * s, 18 * s);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.beginPath();
        ctx.moveTo(tx, -68 * s);
        ctx.lineTo(tx - 20 * s, -18 * s);
        ctx.lineTo(tx + 20 * s, -18 * s);
        ctx.closePath();
        ctx.fill();
      });
    } else {
      // 동글동글 귀여운 초원 나무들
      [48, 88, 618, 658].forEach((tx, idx) => {
        const s = idx % 2 === 0 ? 1.0 : 0.8;
        ctx.fillStyle = 'rgba(127, 79, 36, 0.68)';
        ctx.fillRect(tx - 4 * s, -24 * s, 8 * s, 24 * s);
        ctx.fillStyle = idx % 2 === 0 ? 'rgba(64, 145, 108, 0.76)' : 'rgba(82, 183, 136, 0.76)';
        ctx.beginPath();
        ctx.arc(tx, -38 * s, 18 * s, 0, Math.PI * 2);
        ctx.arc(tx - 11 * s, -29 * s, 13 * s, 0, Math.PI * 2);
        ctx.arc(tx + 11 * s, -29 * s, 13 * s, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    ctx.restore();
  }

  function drawBrightSun(x, y, timeSec) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = 1 + Math.sin(timeSec * 2.2) * 0.05;
    const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, 58 * pulse);
    glow.addColorStop(0, 'rgba(255, 243, 176, 0.95)');
    glow.addColorStop(0.45, 'rgba(255, 209, 102, 0.45)');
    glow.addColorStop(1, 'rgba(255, 209, 102, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 58 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawFlyingBirds(x, y, timeSec) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = 'rgba(30, 58, 138, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    const flap = Math.sin(timeSec * 6) * 4;
    const offsets = [
      { dx: 0, dy: 0, s: 1 },
      { dx: 22, dy: -10, s: 0.82 },
      { dx: -18, dy: -12, s: 0.76 }
    ];
    for (const b of offsets) {
      ctx.beginPath();
      ctx.moveTo(b.dx - 9 * b.s, b.dy - flap * b.s);
      ctx.quadraticCurveTo(b.dx - 4 * b.s, b.dy - 6 * b.s, b.dx, b.dy);
      ctx.quadraticCurveTo(b.dx + 4 * b.s, b.dy - 6 * b.s, b.dx + 9 * b.s, b.dy - flap * b.s);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCuteAirplane(x, y) {
    ctx.save();
    ctx.translate(x, y);
    // 비행운(구름 꼬리)
    const trail = ctx.createLinearGradient(-95, 0, -24, 0);
    trail.addColorStop(0, 'rgba(255, 255, 255, 0)');
    trail.addColorStop(1, 'rgba(255, 255, 255, 0.72)');
    ctx.strokeStyle = trail;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-95, 2);
    ctx.lineTo(-24, 2);
    ctx.stroke();

    // 꼬리 날개
    ctx.fillStyle = '#ef476f';
    ctx.beginPath();
    ctx.moveTo(-22, -2);
    ctx.lineTo(-30, -15);
    ctx.lineTo(-15, -2);
    ctx.closePath();
    ctx.fill();

    // 동체
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, -25, -7, 50, 14, 7);
    ctx.fill();

    // 주날개
    ctx.fillStyle = '#118ab2';
    ctx.beginPath();
    ctx.moveTo(-4, 2);
    ctx.lineTo(-13, 14);
    ctx.lineTo(4, 2);
    ctx.closePath();
    ctx.fill();

    // 창문들
    ctx.fillStyle = '#38bdf8';
    [-10, -2, 6, 14].forEach((wx) => {
      ctx.beginPath();
      ctx.arc(wx, -1, 2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawHotAirBalloon(x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#7f4f24';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, 16);
    ctx.lineTo(-4, 25);
    ctx.moveTo(6, 16);
    ctx.lineTo(4, 25);
    ctx.stroke();

    ctx.fillStyle = '#ff595e';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffca3a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9c6644';
    ctx.fillRect(-6, 25, 12, 8);
    ctx.restore();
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
    ctx.fillStyle = '#4895ef';
    ctx.strokeStyle = '#e0fbfc';
    ctx.lineWidth = 1.5;
    ctx.fillRect(-26, -5, 16, 10);
    ctx.strokeRect(-26, -5, 16, 10);
    ctx.fillRect(10, -5, 16, 10);
    ctx.strokeRect(10, -5, 16, 10);
    ctx.fillStyle = '#dee2e6';
    roundRectPath(ctx, -8, -8, 16, 16, 4);
    ctx.fill();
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
      ctx.fillStyle = '#d4a373';
      ctx.strokeStyle = '#8d5b4c';
      ctx.lineWidth = 2.2;
      roundRectPath(ctx, x, y, w, h, 8);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSlimeBlock(slime, bottomAltitude, labelNumber, isActive, timeSec, showWorriedFace) {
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

    drawSlimeFace(centerX, y + drawH * 0.54, labelNumber || 1, isActive, timeSec, showWorriedFace);

    // 슬라임 순번(1번, 2번, 3번...) 표시로 아이가 이전 슬라임을 구별해 다시 집기 편하게 함
    if (drawW >= 68 && labelNumber) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.font = '900 11.5px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`#${labelNumber}`, x + 9, y + drawH * 0.58);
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

  function drawStepPawHints(timeSec) {
    if (!activeSlime) return;
    const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
    if (landingY <= 0) return;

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
