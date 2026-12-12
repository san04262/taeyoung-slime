// 무지개 슬라임 계단 쌓기 - 메인 게임 엔진
(() => {
  const WORLD_W = 700;
  const GROUND_H = 68;
  const SLIME_H = 36;
  const PLAY_LEFT = 35;
  const PLAY_RIGHT = 665;
  const MIN_SLIME_W = 48;
  const MAX_SLIME_W = 590;
  const DEFAULT_FIRST_W = 240;
  const GRAVITY = 1650; // 슬라임 낙하 중력 가속도 (px/s^2)
  const MIN_CONTACT_OVERLAP = 8; // 아래 슬라임 위에 걸치기 위한 최소 겹침 폭
  // 캐릭터가 딛고 올라갈 수 있는 최소 단차(발판) 폭
  const MIN_LEDGE = 8;

  const RAINBOW_COLORS = [
    { name: '빨강', main: '#ff595e', dark: '#c92a2a', light: '#ffadb0' },
    { name: '주황', main: '#ff924c', dark: '#d95d1e', light: '#ffd0b0' },
    { name: '노랑', main: '#ffca3a', dark: '#cc9200', light: '#fff0a8' },
    { name: '초록', main: '#7ae582', dark: '#2b9348', light: '#c8f7cc' },
    { name: '파랑', main: '#38b6ff', dark: '#0077b6', light: '#ade4ff' },
    { name: '남색', main: '#6c63ff', dark: '#3f37c9', light: '#b8b5ff' },
    { name: '보라', main: '#d946ef', dark: '#9319a8', light: '#f5b8ff' }
  ];

  const STAGE_TARGETS = {
    1: 5,
    2: 10,
    3: 15,
    0: Infinity // 자유 모드
  };

  // DOM 요소
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const canvasWrap = document.getElementById('canvasWrap');
  const stageTabs = document.getElementById('stageTabs');
  const currentCountEl = document.getElementById('currentCount');
  const targetCountEl = document.getElementById('targetCount');
  const rainbowPaletteEl = document.getElementById('rainbowPalette');
  const hintPill = document.getElementById('hintPill');
  const tiltWarning = document.getElementById('tiltWarning');
  const confirmBtn = document.getElementById('confirmBtn');
  const freeClimbBtn = document.getElementById('freeClimbBtn');
  const undoBtn = document.getElementById('undoBtn');
  const resetBtn = document.getElementById('resetBtn');
  const soundBtn = document.getElementById('soundBtn');
  const openCharModalBtn = document.getElementById('openCharModalBtn');
  const selectedCharEmojiEl = document.getElementById('selectedCharEmoji');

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

  // 진행/저장 상태
  let highestClearedStage = 0;
  try {
    const saved = localStorage.getItem('rainbow_slime_cleared_stage');
    if (saved) highestClearedStage = Number(saved) || 0;
  } catch (_) {}

  // 게임 상태
  let currentStage = 1; // 1(5칸), 2(10칸), 3(15칸), 0(자유)
  let selectedColorIdx = 0;
  let selectedCharId = 'dog';
  let phase = 'STACKING'; // 'STACKING' | 'PRE_CLIMB' | 'CLIMBING' | 'COLLAPSING' | 'DONE'

  // 확정된 슬라임 층 배열: [{ left, right, colorIdx, squish, squishVel }]
  let layers = [];
  // 현재 조작 중인 슬라임: { left, right, y, vy, isFalling, colorIdx, pulse, squish, squishVel }
  let activeSlime = null;

  // 물리/기울기 상태 (특정 관절 pivotFloorIdx 위쪽만 기울거나 붕괴!)
  let currentTilt = 0;
  let targetTilt = 0;
  let tiltJointIdx = 0; // 이 인덱스 이상(>= tiltJointIdx)의 위층들만 모서리를 축으로 기울어짐
  let tiltPivotX = 350;
  let tiltPivotY = 0;
  let warningLevel = 0;

  let collapseAngle = 0;
  let collapseVel = 0;
  let collapseJointIdx = 1;
  let collapsePivotX = 350;
  let collapsePivotY = 0;
  let collapseDir = 1;
  let failedFixFloorIndex = null;

  // 카메라 & 뷰포트 변환
  let viewW = 700;
  let viewH = 540;
  let renderScale = 1;
  let offsetX = 0;
  let cameraY = 0;
  let targetCameraY = 0;

  // 드래그 상태: { mode: 'left'|'right'|'body', pointerId, startWorldX, startWorldY, origLeft, origRight, origY }
  let dragState = null;

  // 등반 캐릭터 상태
  let climber = null;
  let paradeFriends = [];

  // 코인 & 폭죽 파티클
  let coins = [];
  let confetti = [];
  let stars = [];

  for (let i = 0; i < 75; i++) {
    stars.push({
      x: Math.random() * WORLD_W,
      y: 420 + Math.random() * 900,
      r: 1 + Math.random() * 2.4,
      phase: Math.random() * Math.PI * 2
    });
  }

  // ---------------- 초기화 ----------------
  function init() {
    buildRainbowPalette();
    bindEvents();
    handleResize();
    startStage(1);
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
    stageTabs.querySelectorAll('.stage-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.stage) === stageNum);
    });

    layers = [];
    coins = [];
    confetti = [];
    paradeFriends = [];
    climber = null;
    failedFixFloorIndex = null;
    currentTilt = 0;
    targetTilt = 0;
    tiltJointIdx = 0;
    warningLevel = 0;
    collapseAngle = 0;
    collapseVel = 0;
    cameraY = 0;
    targetCameraY = 0;
    phase = 'STACKING';

    resultModal.classList.add('hidden');
    selectColor(0, false);
    spawnNextActiveSlime();
    updateHUD();
  }

  // 해당 가로 구간 [left, right]와 현재 높이 currentY 아래에서 착지할 바닥/슬라임 상단 높이를 계산
  function findLandingY(left, right, currentY = Infinity) {
    let maxSurfaceY = 0; // 기본 바닥 = 0
    for (let i = 0; i < layers.length; i++) {
      const lyr = layers[i];
      const topY = (i + 1) * SLIME_H;
      const overlap = Math.min(right, lyr.right) - Math.max(left, lyr.left);
      // 가로로 겹치고 슬라임 바닥이 해당 층 상단 근처 또는 그보다 위에 있을 때 그 위에 착지
      if (overlap >= MIN_CONTACT_OVERLAP && topY <= currentY + SLIME_H * 0.45) {
        if (topY > maxSurfaceY) {
          maxSurfaceY = topY;
        }
      }
    }
    return maxSurfaceY;
  }

  function clampHorizontalBounds(left, right) {
    let w = clamp(right - left, MIN_SLIME_W, MAX_SLIME_W);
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

  // 새 슬라임 생성: 착지 위치보다 '2층 높이(2 * SLIME_H)' 위에서 나타나 바닥(또는 아래 슬라임 위)으로 떨어지는 효과!
  function spawnNextActiveSlime(customWidth = null, customCenter = null, skipDrop = false) {
    const floorIdx = layers.length;
    const defaultW = floorIdx === 0
      ? DEFAULT_FIRST_W
      : (layers[floorIdx - 1].right - layers[floorIdx - 1].left);
    const width = clamp(customWidth !== null ? customWidth : defaultW, MIN_SLIME_W, MAX_SLIME_W);

    let center = WORLD_W / 2;
    if (customCenter !== null) {
      center = customCenter;
    } else if (floorIdx > 0) {
      const prev = layers[floorIdx - 1];
      center = (prev.left + prev.right) / 2;
    }

    const clamped = clampHorizontalBounds(center - width / 2, center + width / 2);
    const restY = floorIdx * SLIME_H;
    // 2층 높이 위에서 떨어지며 등장!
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

  // ---------------- 현실 접지면 기반 무게중심 & 기울기 물리 계산 ----------------
  /**
   * 핵심 물리 규칙:
   * 1) 평평한 바닥에 놓인 1층은 전체 탑(1층 포함!)의 무게중심이 1층 바닥면을 벗어나지 않는 한 절대 기울지 않음(0도).
   * 2) 위층 슬라임이 아래층 슬라임 안쪽에 바닥면이 다 닿아 있으면, 한쪽 끝으로 치우쳐 놓아도 전혀 기울지 않음(0도).
   * 3) 오직 위층(또는 상부 묶음)이 아래 받침 슬라임 모서리 바깥 '허공으로 삐져나와(Overhang)',
   *    상부 무게중심이 실제 닿아 있는 접지면(Contact Patch) 끝 모서리에 임박하거나 벗어날 때만 그 모서리를 축으로 위쪽이 기울거나 쓰러짐!
   */
  function evaluateTowerStability(stackList) {
    const n = stackList.length;
    if (n <= 1) {
      return {
        collapsed: false,
        tiltRad: 0,
        warningLevel: 0,
        jointIdx: 0,
        pivotX: WORLD_W / 2,
        pivotY: 0,
        dir: 1
      };
    }

    // 1. 먼저 바닥(k = -1, 지면과 1층 사이) 검사: 1층을 포함한 전체 탑의 합산 무게중심이 1층 바닥 [left_0, right_0] 밖으로 나갔는가?
    let totalMass = 0;
    let totalWeighted = 0;
    for (let j = 0; j < n; j++) {
      const w = stackList[j].right - stackList[j].left;
      const c = (stackList[j].left + stackList[j].right) / 2;
      totalMass += w;
      totalWeighted += w * c;
    }
    const totalCOM = totalWeighted / totalMass;
    const base0 = stackList[0];
    if (totalCOM < base0.left + 2 || totalCOM > base0.right - 2) {
      const dir = totalCOM > base0.right - 2 ? 1 : -1;
      return {
        collapsed: true,
        tiltRad: dir * 0.22,
        warningLevel: 2,
        jointIdx: 0,
        pivotX: dir > 0 ? base0.right : base0.left,
        pivotY: 0,
        dir
      };
    }

    // 2. 각 층 사이 접합면 k (받침층 k 와 그 위 상부 묶음 k+1 .. n-1) 검사
    let worstTiltRad = 0;
    let worstWarn = 0;
    let worstJointIdx = 1;
    let worstPivotX = (base0.left + base0.right) / 2;
    let worstPivotY = SLIME_H;
    let worstDir = 1;

    for (let k = 0; k < n - 1; k++) {
      const support = stackList[k];
      const directAbove = stackList[k + 1];

      // 실제 두 슬라임이 맞닿아 있는 평평한 접지면 [contactLeft, contactRight]
      const contactLeft = Math.max(support.left, directAbove.left);
      const contactRight = Math.min(support.right, directAbove.right);
      const contactW = contactRight - contactLeft;

      // 아예 안 닿아 있으면 즉시 붕괴
      if (contactW < MIN_CONTACT_OVERLAP) {
        const aboveC = (directAbove.left + directAbove.right) / 2;
        const supC = (support.left + support.right) / 2;
        const dir = aboveC >= supC ? 1 : -1;
        return {
          collapsed: true,
          tiltRad: dir * 0.22,
          warningLevel: 2,
          jointIdx: k + 1,
          pivotX: dir > 0 ? support.right : support.left,
          pivotY: (k + 1) * SLIME_H,
          dir
        };
      }

      // 상부 묶음(k+1 .. n-1)이 받침층 k 바깥 허공으로 얼마나 삐져나왔는지 확인
      let maxRightOverhang = 0;
      let maxLeftOverhang = 0;
      let massAbove = 0;
      let weightedSum = 0;

      for (let j = k + 1; j < n; j++) {
        const lyr = stackList[j];
        const w = lyr.right - lyr.left;
        const c = (lyr.left + lyr.right) / 2;
        massAbove += w;
        weightedSum += w * c;
        if (lyr.right > support.right) {
          maxRightOverhang = Math.max(maxRightOverhang, lyr.right - support.right);
        }
        if (lyr.left < support.left) {
          maxLeftOverhang = Math.max(maxLeftOverhang, support.left - lyr.left);
        }
      }

      // 바닥면이 아래 슬라임 안에 전부 다 닿아 있어 허공 돌출(Overhang)이 없으면 절대 기울지 않음! (0도)
      if (maxRightOverhang <= 1 && maxLeftOverhang <= 1) {
        continue;
      }

      const comAbove = weightedSum / massAbove;

      // 무게중심이 실제 접지면 [contactLeft, contactRight] 바깥 허공으로 넘어가면 그 모서리를 축으로 붕괴!
      // (슬라임 점성 덕분에 모서리 바깥 4px까지는 아슬아슬하게 버팀)
      const collapseGrace = 4;
      if (comAbove > contactRight + collapseGrace) {
        return {
          collapsed: true,
          tiltRad: 0.22,
          warningLevel: 2,
          jointIdx: k + 1,
          pivotX: contactRight,
          pivotY: (k + 1) * SLIME_H,
          dir: 1
        };
      }
      if (comAbove < contactLeft - collapseGrace) {
        return {
          collapsed: true,
          tiltRad: -0.22,
          warningLevel: 2,
          jointIdx: k + 1,
          pivotX: contactLeft,
          pivotY: (k + 1) * SLIME_H,
          dir: -1
        };
      }

      // 아슬아슬 경고 구간: 허공으로 삐져나온 상태에서 상부 무게중심이 접지면 끝 모서리 22px 안쪽까지 쏠렸을 때만 말랑하게 살짝 기울어 경고!
      const edgeZone = Math.min(22, contactW * 0.32);
      if (maxRightOverhang > 1 && comAbove > contactRight - edgeZone) {
        const ratio = clamp((comAbove - (contactRight - edgeZone)) / (edgeZone + collapseGrace), 0, 1);
        const rad = ratio * 0.16;
        const warn = ratio > 0.55 ? 2 : 1;
        if (Math.abs(rad) > Math.abs(worstTiltRad)) {
          worstTiltRad = rad;
          worstWarn = warn;
          worstJointIdx = k + 1;
          worstPivotX = contactRight;
          worstPivotY = (k + 1) * SLIME_H;
          worstDir = 1;
        }
      } else if (maxLeftOverhang > 1 && comAbove < contactLeft + edgeZone) {
        const ratio = clamp(((contactLeft + edgeZone) - comAbove) / (edgeZone + collapseGrace), 0, 1);
        const rad = -ratio * 0.16;
        const warn = ratio > 0.55 ? 2 : 1;
        if (Math.abs(rad) > Math.abs(worstTiltRad)) {
          worstTiltRad = rad;
          worstWarn = warn;
          worstJointIdx = k + 1;
          worstPivotX = contactLeft;
          worstPivotY = (k + 1) * SLIME_H;
          worstDir = -1;
        }
      }
    }

    return {
      collapsed: false,
      tiltRad: worstTiltRad,
      warningLevel: worstWarn,
      jointIdx: worstJointIdx,
      pivotX: worstPivotX,
      pivotY: worstPivotY,
      dir: worstDir
    };
  }

  // ---------------- 슬라임 확정 (확인 버튼) ----------------
  function confirmActiveSlime() {
    if (phase !== 'STACKING' || !activeSlime) return;
    SoundFX.ensureContext();

    // 만약 허공에 떠 있거나 낙하 중일 때 [확인!]을 눌렀다면 즉시 바로 아래 착지면으로 안착 계산
    const landingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);
    activeSlime.y = landingY;
    activeSlime.vy = 0;
    activeSlime.isFalling = false;

    const expectedTopY = layers.length * SLIME_H;

    // 2번째 슬라임 이상인데 맨 위 슬라임 위가 아니라 옆 바닥(또는 아래 단)에 내려놓았을 경우 친절하게 안내!
    if (layers.length > 0 && Math.abs(landingY - expectedTopY) > 2) {
      activeSlime.vy = 260;
      activeSlime.isFalling = true;
      SoundFX.playTurnAround();
      hintPill.textContent = '👆 슬라임을 마우스로 집어서 맨 위 슬라임 위에 올려주세요!';
      return;
    }

    const newLayer = {
      left: activeSlime.left,
      right: activeSlime.right,
      colorIdx: activeSlime.colorIdx,
      squish: -0.26,
      squishVel: 0
    };

    layers.push(newLayer);
    activeSlime = null;
    SoundFX.playSlimeConfirm();

    const stability = evaluateTowerStability(layers);
    targetTilt = stability.tiltRad;
    tiltJointIdx = stability.jointIdx;
    tiltPivotX = stability.pivotX;
    tiltPivotY = stability.pivotY;
    warningLevel = stability.warningLevel;

    updateHUD();

    if (stability.collapsed) {
      triggerCollapse(stability);
      return;
    }

    const target = STAGE_TARGETS[currentStage];
    if (layers.length >= target) {
      phase = 'PRE_CLIMB';
      tiltWarning.classList.add('hidden');
      hintPill.textContent = '🎉 다 쌓았어요! 친구가 계단을 올라갑니다!';
      updateHUD();
      setTimeout(() => {
        if (phase === 'PRE_CLIMB') {
          startClimbing();
        }
      }, 550);
    } else {
      const nextColor = (selectedColorIdx + 1) % RAINBOW_COLORS.length;
      selectColor(nextColor, false);
      spawnNextActiveSlime();
      updateHintText();
      updateHUD();
    }
  }

  function triggerCollapse(stability) {
    phase = 'COLLAPSING';
    collapseDir = stability.dir || 1;
    collapseJointIdx = stability.jointIdx;
    collapsePivotX = stability.pivotX;
    collapsePivotY = stability.pivotY;
    collapseAngle = currentTilt;
    collapseVel = collapseDir * 0.55;
    failedFixFloorIndex = Math.max(0, layers.length - 1);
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
    }, 1100);
  }

  // ---------------- 캐릭터 자동 등반 로직 ----------------
  // 바닥(-1) -> 1층(0) 또는 lowerIdx -> upperIdx 에서 해당 면(side: 'left'|'right')으로 오를 수 있는지 판정
  function canClimbOnSide(lowerIdx, upperIdx, side) {
    if (lowerIdx === -1) {
      // 바닥에서 1층(layers[0])으로 오를 때:
      // 2층(layers[1])이 있는 경우 1층의 해당 면 위에 발 디딜 발판이 열려 있어야 오를 수 있음
      if (layers.length <= 1) return true;
      const first = layers[0];
      const second = layers[1];
      if (side === 'left') {
        return (second.left - first.left) >= MIN_LEDGE;
      } else {
        return (first.right - second.right) >= MIN_LEDGE;
      }
    }

    const lower = layers[lowerIdx];
    const upper = layers[upperIdx];
    if (side === 'left') {
      return (upper.left - lower.left) >= MIN_LEDGE;
    } else {
      return (lower.right - upper.right) >= MIN_LEDGE;
    }
  }

  // 해당 면(side)에서 계단 안쪽을 바라보는 방향 ('left'면에서는 오른쪽 +1, 'right'면에서는 왼쪽 -1)
  function inwardDirForSide(side) {
    return side === 'left' ? 1 : -1;
  }

  function startClimbing() {
    if (layers.length === 0) return;
    phase = 'CLIMBING';
    activeSlime = null;
    tiltWarning.classList.add('hidden');
    updateHUD();

    const first = layers[0];
    const startX = Math.max(18, first.left - 34);

    climber = {
      charId: selectedCharId,
      x: startX,
      y: 0,
      dir: 1,
      side: 'left',
      currentFloor: -1,
      triedOpposite: false,
      action: 'APPROACH_FIRST',
      timer: 0,
      jumpStartX: startX,
      jumpStartY: 0,
      jumpEndX: first.left + 14,
      jumpEndY: SLIME_H,
      jumpProgress: 0,
      targetX: Math.max(16, first.left - 14),
      mood: 'walk',
      bubble: '',
      animTime: 0
    };

    hintPill.textContent = `${CharacterSystem.getById(selectedCharId).emoji} 영차영차! 한 칸씩 올라가요!`;
  }

  function updateClimber(dt) {
    if (!climber) return;
    climber.animTime += dt;

    const walkSpeed = 240;

    switch (climber.action) {
      case 'APPROACH_FIRST': {
        // 바닥에서 1층 왼쪽면 앞으로 걸어가서 오를 수 있는지 판정 시작
        const goalX = Math.max(16, layers[0].left - 14);
        climber.mood = 'walk';
        climber.dir = goalX >= climber.x ? 1 : -1;
        if (Math.abs(goalX - climber.x) <= walkSpeed * dt) {
          climber.x = goalX;
          climber.dir = 1; // 왼쪽면에서 오른쪽(계단 쪽)을 바라봄
          climber.action = 'DECIDE';
          climber.timer = 0.1;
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
          climber.currentFloor = climber.nextFloor;

          const landedLayer = layers[climber.currentFloor];
          if (landedLayer) {
            landedLayer.squish = -0.22;
          }
          SoundFX.playCoin(climber.currentFloor);
          spawnCoinEffect(climber.x, climber.y + 34, climber.currentFloor + 1);

          climber.triedOpposite = false;
          climber.dir = inwardDirForSide(climber.side);
          climber.action = 'DECIDE';
          climber.timer = 0.08;
        }
        break;
      }

      case 'DECIDE': {
        climber.mood = 'idle';
        // 항상 현재 서 있는 면에서 계단 안쪽을 바라보며 판정 (왼쪽면 -> 오른쪽 +1, 오른쪽면 -> 왼쪽 -1)
        climber.dir = inwardDirForSide(climber.side);
        climber.timer -= dt;
        if (climber.timer > 0) break;

        if (climber.currentFloor >= layers.length - 1) {
          const topLayer = layers[layers.length - 1];
          climber.targetX = (topLayer.left + topLayer.right) / 2;
          climber.action = 'WALK_TO_TOP_CENTER';
          break;
        }

        const currIdx = climber.currentFloor;
        const nextIdx = currIdx + 1;
        const nextLayer = layers[nextIdx];

        if (canClimbOnSide(currIdx, nextIdx, climber.side)) {
          climber.bubble = '';
          if (currIdx === -1) {
            // 바닥에서 1층으로 오르기
            if (climber.side === 'left') {
              climber.jumpTakeOffX = Math.max(16, nextLayer.left - 14);
              climber.pendingLandX = layers.length === 1
                ? (nextLayer.left + nextLayer.right) / 2
                : Math.min(nextLayer.right - 10, nextLayer.left + 14);
            } else {
              climber.jumpTakeOffX = Math.min(WORLD_W - 16, nextLayer.right + 14);
              climber.pendingLandX = layers.length === 1
                ? (nextLayer.left + nextLayer.right) / 2
                : Math.max(nextLayer.left + 10, nextLayer.right - 14);
            }
          } else {
            const currLayer = layers[currIdx];
            if (climber.side === 'left') {
              climber.jumpTakeOffX = clamp(nextLayer.left - 10, currLayer.left + 5, currLayer.right - 5);
              climber.pendingLandX = nextIdx === layers.length - 1
                ? Math.min((nextLayer.left + nextLayer.right) / 2, nextLayer.left + 24)
                : Math.min(nextLayer.right - 10, nextLayer.left + 14);
            } else {
              climber.jumpTakeOffX = clamp(nextLayer.right + 10, currLayer.left + 5, currLayer.right - 5);
              climber.pendingLandX = nextIdx === layers.length - 1
                ? Math.max((nextLayer.left + nextLayer.right) / 2, nextLayer.right - 24)
                : Math.max(nextLayer.left + 10, nextLayer.right - 14);
            }
          }
          climber.pendingNextIdx = nextIdx;
          climber.action = 'WALK_TO_TAKEOFF';
        } else if (!climber.triedOpposite) {
          // 현재 면에서 못 오르면 '!'를 띄운 뒤 반대편으로 이동 준비
          climber.triedOpposite = true;
          climber.bubble = '!';
          climber.action = 'TURN_PAUSE';
          climber.timer = 0.28;
          SoundFX.playTurnAround();
          const oppName = climber.side === 'left' ? '오른쪽(반대편)' : '왼쪽(반대편)';
          hintPill.textContent = `❗ 이쪽은 막혔네요! ${oppName}으로 이동해서 확인해 볼게요!`;
        } else {
          // 반대편으로 가서 돌아보며 체크했는데도 못 오르는 경우 -> 계단 쪽을 바라본 채로 '?' 표시 후 종료
          climber.bubble = '?';
          climber.mood = 'confused';
          climber.dir = inwardDirForSide(climber.side);
          climber.action = 'BLOCKED_END';
          climber.timer = 1.1;
          failedFixFloorIndex = currIdx === -1 ? 1 : nextIdx;
          SoundFX.playBlocked();
          hintPill.textContent = '❓ 반대편에서 돌아봐도 올라갈 계단 턱이 없어요!';
        }
        break;
      }

      case 'WALK_TO_TAKEOFF': {
        climber.mood = 'walk';
        const diff = climber.jumpTakeOffX - climber.x;
        if (Math.abs(diff) <= walkSpeed * dt) {
          climber.x = climber.jumpTakeOffX;
          climber.dir = inwardDirForSide(climber.side);
          beginJump(
            climber.pendingLandX,
            (climber.pendingNextIdx + 1) * SLIME_H,
            climber.pendingNextIdx
          );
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
          if (climber.currentFloor === -1) {
            const first = layers[0];
            climber.targetX = climber.side === 'left'
              ? Math.max(16, first.left - 14)
              : Math.min(WORLD_W - 16, first.right + 14);
          } else {
            const currLayer = layers[climber.currentFloor];
            // 반대편 끝으로 이동 (오른쪽 끝이면 currLayer.right - 5 로 이동해 왼쪽 계단을 마주볼 수 있게 함)
            climber.targetX = climber.side === 'left'
              ? currLayer.left + 5
              : currLayer.right - 5;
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
          // 반대편 도착! 이제 계단 쪽(오른쪽 끝이면 왼쪽 dir = -1, 왼쪽 끝이면 오른쪽 dir = +1)으로 휙 돌아보며 오를 수 있는지 확인·체크!
          climber.dir = inwardDirForSide(climber.side);
          climber.mood = 'idle';
          climber.bubble = '👀';
          climber.action = 'INSPECT_OPPOSITE';
          climber.timer = 0.42;
          const lookDirText = climber.side === 'right' ? '왼쪽으로 돌아보며' : '오른쪽으로 돌아보며';
          hintPill.textContent = `👀 반대편에서 ${lookDirText} 오를 수 있는지 확인 중...`;
        } else {
          climber.dir = diff >= 0 ? 1 : -1;
          climber.x += Math.sign(diff) * walkSpeed * dt;
        }
        break;
      }

      case 'INSPECT_OPPOSITE': {
        // 반대편 끝에서 계단 쪽(예: 오른쪽 끝에서 왼쪽)으로 돌아본 채 오를 수 있는지 체크하는 단계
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
        // 돌아본 방향(계단 쪽)을 그대로 바라보며 아쉬워함
        climber.dir = inwardDirForSide(climber.side);
        climber.timer -= dt;
        if (climber.timer <= 0 && phase === 'CLIMBING') {
          phase = 'DONE';
          const blockedFloorNum = climber.currentFloor === -1 ? 2 : climber.currentFloor + 2;
          showResultModal({
            success: false,
            reason: 'blocked',
            blockedFloor: blockedFloorNum
          });
        }
        break;
      }
    }
  }

  function beginJump(endX, endY, nextFloorIdx) {
    climber.jumpStartX = climber.x;
    climber.jumpStartY = climber.y;
    climber.jumpEndX = endX;
    climber.jumpEndY = endY;
    climber.jumpProgress = 0;
    climber.nextFloor = nextFloorIdx;
    climber.dir = endX >= climber.x ? 1 : -1;
    climber.action = 'JUMP';
  }

  function onClimbSuccess() {
    SoundFX.playFanfare();
    hintPill.textContent = `🎊 야호!! ${layers.length}칸 꼭대기까지 모두 올라갔어요!`;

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
    if (currentStage > 0 && currentStage > highestClearedStage) {
      highestClearedStage = currentStage;
      try {
        localStorage.setItem('rainbow_slime_cleared_stage', String(highestClearedStage));
      } catch (_) {}
      newlyUnlocked = CharacterSystem.getCharacters().find((ch) => ch.unlockStage === currentStage) || null;
    }
    climber.newlyUnlocked = newlyUnlocked;

    if (currentStage === 3 || layers.length >= 15) {
      const unlockedChars = CharacterSystem.getCharacters().filter(
        (c) => c.unlockStage <= highestClearedStage && c.id !== selectedCharId
      );
      paradeFriends = unlockedChars.map((ch, idx) => {
        const floorI = Math.max(0, layers.length - 2 - idx * 2);
        const lyr = layers[floorI];
        return {
          charId: ch.id,
          x: (lyr.left + lyr.right) / 2,
          y: (floorI + 1) * SLIME_H,
          dir: idx % 2 === 0 ? 1 : -1
        };
      });
    }
  }

  function showStageClearModal() {
    const unlocked = climber && climber.newlyUnlocked;
    showResultModal({
      success: true,
      unlocked
    });
  }

  function showResultModal(opts) {
    unlockBox.classList.add('hidden');
    fixRetryBtn.classList.add('hidden');
    nextStageBtn.classList.add('hidden');

    if (opts.success) {
      resultEmoji.textContent = currentStage === 3 ? '🏆' : '🎉';
      resultTitle.textContent = '우와! 꼭대기 도착!!';
      resultDesc.textContent = `${layers.length}칸 무지개 슬라임 계단을 모두 올라갔어요!`;

      if (opts.unlocked) {
        unlockBox.classList.remove('hidden');
        unlockCharInfo.textContent = `${opts.unlocked.emoji} ${opts.unlocked.name}`;
      }

      if (currentStage >= 1 && currentStage < 3) {
        nextStageBtn.classList.remove('hidden');
        const nextSteps = STAGE_TARGETS[currentStage + 1];
        nextStageBtn.textContent = `⭐ 다음 단계 (${nextSteps}칸) 도전!`;
      }
    } else if (opts.reason === 'collapse') {
      resultEmoji.textContent = '🫠';
      resultTitle.textContent = '앗! 허공으로 떨어졌어요!';
      resultDesc.textContent = '슬라임의 무게중심이 아래 슬라임 위에 잘 올라가도록 놓아보세요!';
      if (layers.length >= 1) {
        fixRetryBtn.classList.remove('hidden');
        fixRetryBtn.textContent = '🔧 방금 칸 고쳐서 계속하기';
      }
    } else if (opts.reason === 'blocked') {
      resultEmoji.textContent = '🐾';
      resultTitle.textContent = '앗! 더 올라갈 수가 없어요!';
      resultDesc.textContent = `${opts.blockedFloor}번째 칸에 밟고 올라갈 계단 턱이 없어요. 위 칸을 조금 줄이거나 옆으로 비켜 놓아보세요!`;
      if (failedFixFloorIndex !== null && failedFixFloorIndex < layers.length) {
        fixRetryBtn.classList.remove('hidden');
        fixRetryBtn.textContent = `🔧 ${opts.blockedFloor}번째 칸부터 고치기`;
      }
    }

    resultModal.classList.remove('hidden');
  }

  function fixAndContinue() {
    resultModal.classList.add('hidden');
    climber = null;
    paradeFriends = [];
    collapseAngle = 0;
    collapseVel = 0;

    let cutIdx = failedFixFloorIndex !== null ? failedFixFloorIndex : Math.max(0, layers.length - 1);
    cutIdx = clamp(cutIdx, 0, Math.max(0, layers.length - 1));

    const prevRemoved = layers[cutIdx];
    layers = layers.slice(0, cutIdx);

    const stability = evaluateTowerStability(layers);
    currentTilt = stability.tiltRad;
    targetTilt = stability.tiltRad;
    tiltJointIdx = stability.jointIdx;
    tiltPivotX = stability.pivotX;
    tiltPivotY = stability.pivotY;
    warningLevel = stability.warningLevel;

    phase = 'STACKING';
    if (prevRemoved) {
      selectColor(prevRemoved.colorIdx, false);
      spawnNextActiveSlime(
        prevRemoved.right - prevRemoved.left,
        (prevRemoved.left + prevRemoved.right) / 2
      );
    } else {
      spawnNextActiveSlime();
    }

    failedFixFloorIndex = null;
    SoundFX.playUndo();
    updateHintText();
    updateHUD();
  }

  function undoLastSlime() {
    if (phase !== 'STACKING' || layers.length === 0) return;
    SoundFX.ensureContext();
    const popped = layers.pop();
    selectColor(popped.colorIdx, false);
    spawnNextActiveSlime(popped.right - popped.left, (popped.left + popped.right) / 2);
    SoundFX.playUndo();
    updateHintText();
    updateHUD();
  }

  // ---------------- HUD & 힌트 업데이트 ----------------
  function updateHUD() {
    currentCountEl.textContent = String(layers.length);
    const target = STAGE_TARGETS[currentStage];
    targetCountEl.textContent = Number.isFinite(target) ? String(target) : '∞';

    const isStacking = phase === 'STACKING';
    confirmBtn.disabled = !isStacking || !activeSlime;
    undoBtn.disabled = !isStacking || layers.length === 0;

    if (currentStage === 0) {
      freeClimbBtn.classList.remove('hidden');
      freeClimbBtn.disabled = !isStacking || layers.length === 0;
    } else {
      freeClimbBtn.classList.add('hidden');
    }

    const ch = CharacterSystem.getById(selectedCharId);
    selectedCharEmojiEl.textContent = ch.emoji;
  }

  function updateHintText() {
    if (phase !== 'STACKING' || !activeSlime) return;
    if (layers.length === 0) {
      hintPill.textContent = '슬라임을 마우스로 자유롭게 옮기고 ◀ ▶ 로 늘린 뒤 [확인!]을 눌러요!';
    } else if (layers.length === 1) {
      hintPill.textContent = '🐾 발바닥이 보이게 슬라임을 놓거나 줄이고 [확인!]을 눌러요!';
    } else {
      const target = STAGE_TARGETS[currentStage];
      if (Number.isFinite(target)) {
        const remain = target - layers.length;
        hintPill.textContent = `영차! 목표까지 ${remain}칸 남았어요!`;
      } else {
        hintPill.textContent = '원하는 만큼 높이 쌓고 [🚀 출발!] 버튼을 눌러보세요!';
      }
    }
  }

  function openCharacterModal() {
    SoundFX.ensureContext();
    charGrid.innerHTML = '';
    const list = CharacterSystem.getCharacters();

    list.forEach((ch) => {
      const unlocked = ch.unlockStage <= highestClearedStage;
      const card = document.createElement('button');
      card.className = 'char-card' +
        (ch.id === selectedCharId ? ' selected' : '') +
        (!unlocked ? ' locked' : '');

      const needSteps = STAGE_TARGETS[ch.unlockStage];
      card.innerHTML = `
        <div class="emoji">${unlocked ? ch.emoji : '🔒'}</div>
        <div class="name">${unlocked ? ch.name : '비밀 친구'}</div>
        <div class="tag">${unlocked ? ch.kind : `${needSteps}칸 성공 시 등장!`}</div>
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

  // ---------------- 입력 처리 (허공 X, Y 2D 자유 이동 + 양옆 손잡이 늘리기) ----------------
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

    const distLeft = Math.hypot(worldX - leftHandleX, worldY - midY);
    const distRight = Math.hypot(worldX - rightHandleX, worldY - midY);

    if (distLeft <= handleHitR) return 'left';
    if (distRight <= handleHitR) return 'right';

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
        // 슬라임을 손으로 잡으면 낙하를 멈추고 허공 어디로든 자유롭게 들 수 있음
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
      // 허공 빈 곳을 클릭/터치하면 슬라임이 즉시 그 허공 위치(X, Y)로 따라와 자유롭게 드래그 가능!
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
      const newLeft = clamp(
        dragState.origLeft + dx,
        Math.max(PLAY_LEFT, dragState.origRight - MAX_SLIME_W),
        dragState.origRight - MIN_SLIME_W
      );
      activeSlime.left = newLeft;
      checkActiveSlimeDropIfUnsupported();
      SoundFX.playStretch((activeSlime.right - activeSlime.left) / MAX_SLIME_W);
    } else if (dragState.mode === 'right') {
      const newRight = clamp(
        dragState.origRight + dx,
        dragState.origLeft + MIN_SLIME_W,
        Math.min(PLAY_RIGHT, dragState.origLeft + MAX_SLIME_W)
      );
      activeSlime.right = newRight;
      checkActiveSlimeDropIfUnsupported();
      SoundFX.playStretch((activeSlime.right - activeSlime.left) / MAX_SLIME_W);
    } else if (dragState.mode === 'body') {
      // 바닥 고정이 아니라 마우스를 따라 허공(X, Y 모두!) 어디든 내 마음대로 이동!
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

      // 마우스/손가락을 놓았을 때: 허공이면 아래로 떨어져 닿을 때 사운드 재생, 이미 바닥/슬라임에 닿아 있으면 즉시 놓는 사운드 재생!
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

    stageTabs.querySelectorAll('.stage-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        SoundFX.ensureContext();
        SoundFX.playColorPop(4);
        startStage(Number(btn.dataset.stage));
      });
    });

    confirmBtn.addEventListener('click', confirmActiveSlime);
    freeClimbBtn.addEventListener('click', () => {
      if (phase === 'STACKING' && layers.length > 0) {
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

    fixRetryBtn.addEventListener('click', fixAndContinue);
    restartStageBtn.addEventListener('click', () => {
      SoundFX.playColorPop(1);
      startStage(currentStage);
    });
    nextStageBtn.addEventListener('click', () => {
      SoundFX.playColorPop(5);
      if (currentStage >= 1 && currentStage < 3) {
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

  // ---------------- 업데이트 루프 ----------------
  let lastTime = performance.now();

  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    update(dt, now / 1000);
    render(now / 1000);

    requestAnimationFrame(loop);
  }

  function update(dt, timeSec) {
    // 확정된 슬라임 젤리 탄성 업데이트
    for (const lyr of layers) {
      const force = -lyr.squish * 140;
      lyr.squishVel = (lyr.squishVel + force * dt) * Math.pow(0.05, dt);
      lyr.squish += lyr.squishVel * dt;
    }

    // 조작 중인 슬라임의 중력 낙하(2층 높이 등장 효과 & 허공 드롭) 및 젤리 탄성 업데이트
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
            // 말랑하게 한 번 통! 튀어 오르는 젤리 바운스
            activeSlime.vy = impactSpeed * 0.24;
            activeSlime.hasBounced = true;
            activeSlime.squish = -clamp(impactSpeed / 1200, 0.14, 0.32);
            // 아래 받침 슬라임도 같이 말랑 눌림
            const belowIdx = Math.round(landingY / SLIME_H) - 1;
            if (belowIdx >= 0 && layers[belowIdx]) {
              layers[belowIdx].squish = -0.14;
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

    // 쌓는 동안 균형도 계산 (바닥면이 다 닿아 있으면 0도 유지, 모서리 바깥으로 과하게 돌출될 때만 경고!)
    if (phase === 'STACKING') {
      const expectedTopY = layers.length * SLIME_H;
      const isRestingOnTop = activeSlime &&
        (!dragState || dragState.mode !== 'body') &&
        !activeSlime.isFalling &&
        Math.abs(activeSlime.y - expectedTopY) < 2;

      const evalStack = isRestingOnTop ? [...layers, activeSlime] : layers;
      const stability = evaluateTowerStability(evalStack);

      targetTilt = stability.tiltRad;
      tiltJointIdx = stability.jointIdx;
      tiltPivotX = stability.pivotX;
      tiltPivotY = stability.pivotY;
      warningLevel = stability.collapsed ? 2 : stability.warningLevel;

      if (warningLevel >= 2 && layers.length >= 1) {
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

    // 카메라 고도 추적 (허공으로 높이 들어 올리면 카메라도 부드럽게 위를 비춰줌)
    const visibleWorldH = viewH / renderScale - GROUND_H;
    if (phase === 'CLIMBING' && climber) {
      targetCameraY = Math.max(0, climber.y - visibleWorldH * 0.42);
    } else if (phase === 'STACKING' || phase === 'PRE_CLIMB') {
      const stackTop = (layers.length + 1) * SLIME_H;
      const activeTop = activeSlime ? activeSlime.y + SLIME_H : stackTop;
      const focusAltitude = Math.max(stackTop, Math.min(activeTop, stackTop + SLIME_H * 3));
      targetCameraY = Math.max(0, focusAltitude - visibleWorldH * 0.55);
    }
    cameraY = lerp(cameraY, targetCameraY, Math.min(1, dt * 6.5));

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

  // ---------------- 렌더링 ----------------
  function render(timeSec) {
    ctx.clearRect(0, 0, viewW, viewH);

    drawSkyBackground(timeSec);

    const groundScreenY = viewH - GROUND_H * renderScale + cameraY * renderScale;

    ctx.save();
    ctx.translate(offsetX, groundScreenY);
    ctx.scale(renderScale, renderScale);

    drawWorldDecorations(timeSec);

    // 확정된 슬라임 탑 그리기: 바닥에 닿은 아래층들은 평평하게 고정! 삐져나온 관절(jointIdx) 위쪽 층들만 모서리를 축으로 회전!
    const splitIdx = phase === 'COLLAPSING' ? collapseJointIdx : tiltJointIdx;
    const rotAngle = phase === 'COLLAPSING' ? collapseAngle : currentTilt;
    const pivX = phase === 'COLLAPSING' ? collapsePivotX : tiltPivotX;
    const pivY = phase === 'COLLAPSING' ? collapsePivotY : tiltPivotY;

    // 1) 안정적으로 받쳐진 하부 층들 (0 .. splitIdx - 1): 기울기 0도로 평평하게 렌더링
    const safeEnd = Math.min(layers.length, Math.max(0, splitIdx));
    for (let i = 0; i < safeEnd; i++) {
      drawSlimeBlock(layers[i], i * SLIME_H, i, false, timeSec, false);
    }

    // 2) 돌출되어 기울거나 무너지는 상부 층들 (splitIdx .. layers.length - 1)
    if (safeEnd < layers.length) {
      ctx.save();
      ctx.translate(pivX, -pivY);
      ctx.rotate(rotAngle);
      ctx.translate(-pivX, pivY);
      for (let i = safeEnd; i < layers.length; i++) {
        drawSlimeBlock(layers[i], i * SLIME_H, i, false, timeSec, warningLevel >= 2 || phase === 'COLLAPSING');
      }
      ctx.restore();
    }

    // 3) 현재 조작 중인 슬라임 + 허공 착지 가이드선 + 손잡이 + 발바닥(🐾) 단차 힌트
    if (phase === 'STACKING' && activeSlime) {
      drawDropGuideShadow();
      drawStepPawHints(timeSec);
      drawSlimeBlock(activeSlime, activeSlime.y, layers.length, true, timeSec, warningLevel >= 2);
      drawActiveHandles(activeSlime, timeSec);
    }

    // 4) 캐릭터 그리기
    if (phase === 'STACKING' || phase === 'PRE_CLIMB') {
      const waitX = layers.length > 0 ? Math.max(22, layers[0].left - 32) : 120;
      CharacterSystem.drawCharacter(ctx, selectedCharId, waitX, 0, {
        dir: 1,
        animTime: timeSec,
        mood: phase === 'PRE_CLIMB' ? 'happy' : 'idle'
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

  // 슬라임을 마우스로 허공에 들고 있을 때 어디로 떨어질지 보여주는 반투명 가이드선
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

    // 착지 예상 그림자
    ctx.fillStyle = 'rgba(0, 30, 70, 0.16)';
    ctx.beginPath();
    const midX = (activeSlime.left + activeSlime.right) / 2;
    const halfW = (activeSlime.right - activeSlime.left) / 2;
    ctx.ellipse(midX, -landingY, Math.max(10, halfW - 4), 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSkyBackground(timeSec) {
    const t1 = clamp(cameraY / 260, 0, 1);
    const t2 = clamp((cameraY - 260) / 280, 0, 1);

    let topColor, bottomColor;
    if (cameraY < 260) {
      topColor = lerpColor('#56ccf2', '#3a6073', t1 * 0.65);
      bottomColor = lerpColor('#d9f4ff', '#ffd89b', t1);
    } else {
      topColor = lerpColor('#314755', '#0b1026', t2);
      bottomColor = lerpColor('#ffd89b', '#2b1b54', t2);
    }

    const grad = ctx.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, viewH);

    if (cameraY > 140) {
      const alphaBase = clamp((cameraY - 140) / 240, 0, 1);
      ctx.save();
      const groundScreenY = viewH - GROUND_H * renderScale + cameraY * renderScale;
      ctx.translate(offsetX, groundScreenY);
      ctx.scale(renderScale, renderScale);
      for (const s of stars) {
        const twinkle = 0.45 + 0.55 * Math.sin(timeSec * 3.5 + s.phase);
        ctx.fillStyle = `rgba(255, 255, 220, ${alphaBase * twinkle})`;
        ctx.beginPath();
        ctx.arc(s.x, -s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawWorldDecorations(timeSec) {
    drawFluffyCloud(110 + Math.sin(timeSec * 0.4) * 14, -190, 0.9);
    drawFluffyCloud(560 - Math.sin(timeSec * 0.35) * 16, -260, 1.05);
    drawFluffyCloud(170 + Math.cos(timeSec * 0.3) * 15, -390, 0.85);
    drawFluffyCloud(530, -470, 0.75);

    ctx.save();
    ctx.translate(585, -560);
    ctx.rotate(-0.22);
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 46, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const target = STAGE_TARGETS[currentStage];
    if (Number.isFinite(target)) {
      const goalY = -target * SLIME_H;
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(PLAY_LEFT, goalY);
      ctx.lineTo(PLAY_RIGHT, goalY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffb703';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, PLAY_RIGHT - 92, goalY - 26, 90, 24, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#4a2c00';
      ctx.font = '900 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`🏁 목표 ${target}칸`, PLAY_RIGHT - 47, goalY - 14);
      ctx.restore();
    }

    const grassGrad = ctx.createLinearGradient(0, 0, 0, GROUND_H + 60);
    grassGrad.addColorStop(0, '#6ede5a');
    grassGrad.addColorStop(0.28, '#4ad66d');
    grassGrad.addColorStop(1, '#208b3a');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(-300, 0, WORLD_W + 600, GROUND_H + 120);

    ctx.fillStyle = '#9ef01a';
    ctx.fillRect(-300, 0, WORLD_W + 600, 7);

    const flowerPositions = [65, 165, 520, 625];
    flowerPositions.forEach((fx, i) => {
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

  function drawFluffyCloud(x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.arc(22, -6, 28, 0, Math.PI * 2);
    ctx.arc(48, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSlimeBlock(slime, bottomAltitude, floorIdx, isActive, timeSec, showWorriedFace) {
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
    if (isActive) {
      ctx.globalAlpha = 0.95;
    }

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
    roundRectPath(ctx, x + 10, y + 4, Math.max(14, Math.min(44, drawW * 0.28)), 6, 3);
    ctx.fill();

    drawSlimeFace(centerX, y + drawH * 0.54, floorIdx, isActive, timeSec, showWorriedFace);

    if (drawW >= 78) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.font = '900 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${floorIdx + 1}`, x + 10, y + drawH * 0.58);
    }

    ctx.restore();
  }

  function drawSlimeFace(cx, cy, floorIdx, isActive, timeSec, showWorriedFace) {
    ctx.save();
    ctx.translate(cx, cy);

    const isBlinking = !isActive && Math.sin(timeSec * 2.3 + floorIdx * 1.7) > 0.96;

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

  function drawStepPawHints(timeSec) {
    if (layers.length === 0 || !activeSlime) return;
    const prev = layers[layers.length - 1];
    const prevTopY = -layers.length * SLIME_H;
    const expectedLandingY = findLandingY(activeSlime.left, activeSlime.right, activeSlime.y);

    // 맨 위 슬라임 위에 올라갈 위치일 때만 발바닥 단차 힌트 표시
    if (Math.abs(expectedLandingY - layers.length * SLIME_H) > 2) return;

    const leftSpace = activeSlime.left - prev.left;
    const rightSpace = prev.right - activeSlime.right;
    const bob = Math.sin(timeSec * 6) * 2;

    ctx.save();
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    if (leftSpace >= MIN_LEDGE) {
      const px = prev.left + Math.min(leftSpace / 2, 16);
      ctx.fillText('🐾', px, prevTopY - 3 + bob);
    }
    if (rightSpace >= MIN_LEDGE) {
      const px = prev.right - Math.min(rightSpace / 2, 16);
      ctx.fillText('🐾', px, prevTopY - 3 + bob);
    }

    if (leftSpace < MIN_LEDGE && rightSpace < MIN_LEDGE && !activeSlime.isFalling) {
      const midX = (activeSlime.left + activeSlime.right) / 2;
      const topY = -(activeSlime.y + SLIME_H) - 12;
      ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
      roundRectPath(ctx, midX - 66, topY - 22, 132, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 11.5px sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillText('⚠️ 계단 턱이 없어요!', midX, topY - 11);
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
