(() => {
  "use strict";

  const LOGICAL_WIDTH = 1280;
  const LOGICAL_HEIGHT = 720;
  const MAX_RPM = 8000;
  const MIN_ANGLE = Math.PI * 0.75; // 135 deg (bottom-left)
  const MAX_ANGLE = Math.PI * 2.25; // 405 deg (bottom-right)
  const ANGLE_SPAN = MAX_ANGLE - MIN_ANGLE;

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const loadingScreen = document.getElementById("loading-screen");
  const loadingBar = document.getElementById("loading-bar");
  const loadingPercent = document.getElementById("loading-percent");

  // Ensure exact logical canvas resolution
  canvas.width = LOGICAL_WIDTH;
  canvas.height = LOGICAL_HEIGHT;

  // --- Audio Engine (procedural Web Audio SFX + ambient clockwork music) ---
  const audio = {
    ctx: null,
    enabled: true,
    volume: 0.75,
    musicTimer: null,
    musicStep: 0,
    unlock() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      this.startMusic();
    },
    startMusic() {
      if (this.musicTimer || !this.ctx) return;
      const melody = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 349.23];
      this.musicTimer = setInterval(() => {
        if (!this.enabled || !this.ctx || this.ctx.state !== "running" || state.mode === "paused") return;
        const now = this.ctx.currentTime;
        const freq = melody[this.musicStep % melody.length];
        this.musicStep += 1;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.025 * this.volume, now + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.58);
      }, 620);
    },
    playPendulumTick(isHigh = true) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(isHigh ? 740 : 560, now);
      gain.gain.setValueAtTime(0.03 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    },
    playCuckoo(combo = 1) {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const base = Math.min(720 + combo * 28, 1080);

      // First note: "cuck-"
      const osc1 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      osc1.type = "triangle";
      osc1.frequency.setValueAtTime(base, now);
      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.exponentialRampToValueAtTime(0.22, now + 0.02);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc1.connect(gain1).connect(this.ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.17);

      // Second note: "-oo"
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(base * 0.78, now + 0.17);
      gain2.gain.setValueAtTime(0.001, now + 0.17);
      gain2.gain.exponentialRampToValueAtTime(0.24, now + 0.2);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc2.connect(gain2).connect(this.ctx.destination);
      osc2.start(now + 0.17);
      osc2.stop(now + 0.39);
    },
    playMiss() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.24);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
    },
    playTick() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(980, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
    },
    playWarning() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(380, now + 0.08);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    },
    playWaveClear() {
      if (!this.enabled || !this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.001, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.16, now + i * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.25);
        osc.connect(gain).connect(this.ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.26);
      });
    },
  };

  // --- Game State ---
  const state = {
    mode: "loading", // loading | menu | playing | paused | gameover
    loadProgress: 0,
    time: 0,
    score: 0,
    highScore: 0,
    combo: 0,
    wave: 1,
    lives: 3,
    rpm: 0,
    rpmVelocity: 0,
    springTime: 30,
    maxSpringTime: 30,
    throttleHeld: false,
    brakeHeld: false,
    sequence: [],
    sequenceIndex: 0,
    targetWidth: 680,
    hazardZones: [],
    shakeTime: 0,
    shakeIntensity: 0,
    cuckooPop: 0, // 0..1 animation
    cuckooLabel: "",
    particles: [],
    floatingTexts: [],
    gears: [
      { x: 185, y: 185, r: 96, teeth: 14, speed: 0.36, angle: 0, metal: "brass" },
      { x: 288, y: 300, r: 58, teeth: 10, speed: -0.62, angle: 0.3, metal: "copper" },
      { x: 108, y: 318, r: 62, teeth: 10, speed: -0.56, angle: 0.2, metal: "copper" },
      { x: 1095, y: 195, r: 106, teeth: 16, speed: -0.32, angle: 0.1, metal: "brass" },
      { x: 992, y: 325, r: 64, teeth: 10, speed: 0.54, angle: 0.5, metal: "copper" },
      { x: 1185, y: 342, r: 56, teeth: 9, speed: 0.6, angle: 0.15, metal: "brass" },
      { x: 162, y: 558, r: 78, teeth: 12, speed: -0.44, angle: 0.2, metal: "brass" },
      { x: 1118, y: 545, r: 84, teeth: 12, speed: 0.4, angle: 0.4, metal: "copper" },
    ],
    pendulums: [
      { x: 355, y: 108, length: 420, bobR: 34, phase: 0, amp: 0.14, freq: 1.55 },
      { x: 925, y: 108, length: 445, bobR: 30, phase: Math.PI, amp: 0.125, freq: 1.48 },
    ],
    dustMotes: Array.from({ length: 42 }, () => ({
      x: Math.random() * LOGICAL_WIDTH,
      y: Math.random() * LOGICAL_HEIGHT,
      r: 1.2 + Math.random() * 2.4,
      vx: 8 + Math.random() * 14,
      vy: -6 - Math.random() * 12,
      alpha: 0.2 + Math.random() * 0.45,
      twinkle: Math.random() * Math.PI * 2,
    })),
    hitFeedback: null, // { text, color, timer }
    menuPanel: "main", // main | levels | howto | controls
    hoveredButton: null,
    selectedLevelId: 1,
    currentLevel: 1,
    progress: { unlockedLevel: 1, completed: [] },
    mechanical: {
      shaftRpm: 0,
      shaftAngle: 0,
      counterShaftRpm: 0,
      counterShaftAngle: 0,
      chimeStrike: 0,
      flywheelA: { x: 255, y: 405, r: 72, rpm: 0, angle: 0, ratio: 0.82, label: "FW-A", color: "#d4a44a" },
      flywheelB: { x: 1025, y: 405, r: 62, rpm: 0, angle: 0, ratio: -0.64, label: "FW-B", color: "#c97442" },
      redlineTimer: 0,
      redlineMaxGrace: 3.5,
      warningCooldown: 0,
      isRedline: false,
    },
    roomFrictionMode: "high", // "high" | "zero"
    roomTransition: 0, // 0 = high friction, 1 = zero friction
    roomFlash: 0,
    tutorialStep: 0, // Level 1 interactive tutorial: 0=accel, 1=brake, 2=chime, 3=done
    level1Timer: 45,
    level1Duration: 45,
    level1HadWarning: false,
    level1StableBanner: 0,
    level2SwitchTimer: 7,
    level2Timer: 60,
    level2Duration: 60,
    level3Timer: 75,
    level3Duration: 75,
    level3SwitchTimer: 8,
    level4Timer: 90,
    level4Duration: 90,
    level4SwitchTimer: 7.5,
    maxRpmReached: 0,
    lastEarnedStars: 3,
  };

  try {
    const saved = localStorage.getItem("cuckoo_tachometer_highscore");
    if (saved) state.highScore = parseInt(saved, 10) || 0;
  } catch {
    // Ignore storage errors in restricted environments
  }

  const DIAL = {
    x: LOGICAL_WIDTH / 2,
    y: 392,
    radius: 235,
  };

  const CHIME_COLORS = ["#45c486", "#f4d27a", "#5ec2f2", "#f59d56", "#c68bf2"];

  const PROGRESS_KEY = "cuckoo_tachometer_progress";

  const LEVELS = [
    {
      id: 1,
      title: "The Clockmaker's Apprentice",
      difficulty: "BEGINNER",
      diffColor: "#45c486",
      description: "Learn tachometer revving, braking, and coupled flywheel control.",
      targetWaves: 2,
      movingHazards: false,
      baseWidth: 780,
      hazardSpeed: 0,
    },
    {
      id: 2,
      title: "The Friction Chamber",
      difficulty: "BEGINNER",
      diffColor: "#5ec2f2",
      description: "Master switching between High and Zero Friction [F] to hold targets.",
      targetWaves: 3,
      movingHazards: true,
      baseWidth: 660,
      hazardSpeed: 680,
    },
    {
      id: 3,
      title: "The Cuckoo's Trap",
      difficulty: "ADVANCED",
      diffColor: "#f59d56",
      description: "Tighter chime zones and faster oscillating obstacle wedges.",
      targetWaves: 3,
      movingHazards: true,
      baseWidth: 550,
      hazardSpeed: 1020,
    },
    {
      id: 4,
      title: "The Final Rhythm",
      difficulty: "EXPERT",
      diffColor: "#e05a47",
      description: "Dual moving hazards, high tension, and peak pendulum timing.",
      targetWaves: 4,
      movingHazards: true,
      baseWidth: 470,
      hazardSpeed: 1320,
    },
  ];

  function loadProgress() {
    try {
      const raw = localStorage.getItem(PROGRESS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          unlockedLevel: Math.max(1, Math.min(LEVELS.length, Number(parsed.unlockedLevel) || 1)),
          completed: Array.isArray(parsed.completed) ? parsed.completed : [],
          stars: parsed.stars && typeof parsed.stars === "object" ? parsed.stars : {},
        };
      }
    } catch {
      // Ignore storage errors
    }
    return { unlockedLevel: 1, completed: [], stars: {} };
  }

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(state.progress));
    } catch {
      // Ignore storage errors
    }
  }

  // --- Helpers ---
  function rpmToAngle(rpm) {
    const clamped = Math.max(0, Math.min(MAX_RPM, rpm));
    return MIN_ANGLE + (clamped / MAX_RPM) * ANGLE_SPAN;
  }

  function spawnParticles(x, y, color, count = 18) {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const speed = 90 + Math.random() * 210;
      state.particles.push({
        x,
        y,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        size: 3 + Math.random() * 5,
        color,
      });
    }
  }

  function spawnFloatingText(x, y, text, color) {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      life: 0.95,
      maxLife: 0.95,
    });
  }

  function triggerShake(duration, intensity) {
    state.shakeTime = Math.max(state.shakeTime, duration);
    state.shakeIntensity = Math.max(state.shakeIntensity, intensity);
  }

  state.progress = loadProgress();
  state.selectedLevelId = 1;

  function completeCurrentLevel() {
    const levelCfg = LEVELS.find((l) => l.id === state.currentLevel) || LEVELS[0];
    const stars = state.lives >= 3 ? 3 : state.lives === 2 ? 2 : 1;
    state.lastEarnedStars = stars;
    if (!state.progress.completed.includes(levelCfg.id)) {
      state.progress.completed.push(levelCfg.id);
    }
    if (!state.progress.stars) state.progress.stars = {};
    state.progress.stars[levelCfg.id] = Math.max(state.progress.stars[levelCfg.id] || 0, stars);
    if (state.progress.unlockedLevel <= levelCfg.id && levelCfg.id < LEVELS.length) {
      state.progress.unlockedLevel = levelCfg.id + 1;
      state.selectedLevelId = levelCfg.id + 1;
    }
    saveProgress();
    audio.playWaveClear();
    state.mode = "victory";
  }

  function generateWaveSequence() {
    const levelCfg = LEVELS.find((l) => l.id === state.currentLevel) || LEVELS[0];
    const count = Math.min(3 + Math.floor((state.wave - 1) / 2), 6);
    const width = Math.max(340, levelCfg.baseWidth - (state.wave - 1) * 40);
    state.targetWidth = width;
    state.sequence = [];
    state.sequenceIndex = 0;

    let prev = -9999;
    for (let i = 0; i < count; i++) {
      let rpm = 1400 + Math.random() * 5400;
      let attempts = 0;
      while (Math.abs(rpm - prev) < 1200 && attempts < 20) {
        rpm = 1200 + Math.random() * 5600;
        attempts++;
      }
      prev = rpm;
      state.sequence.push({
        rpm: Math.round(rpm / 100) * 100,
        color: CHIME_COLORS[i % CHIME_COLORS.length],
        done: false,
      });
    }

    // Add static or moving obstacle hazard wedges depending on the level
    state.hazardZones = [];
    const hazardCount = levelCfg.id >= 4 ? 2 : levelCfg.id >= 2 ? 1 : 0;
    for (let i = 0; i < hazardCount; i++) {
      const center = 2000 + i * 3200 + Math.random() * 900;
      state.hazardZones.push({
        start: Math.max(600, center - 280),
        end: Math.min(7600, center + 280),
        speed: levelCfg.movingHazards ? (i % 2 === 0 ? 1 : -1) * levelCfg.hazardSpeed : 0,
      });
    }

    state.maxSpringTime = Math.max(18, 30 - (state.currentLevel - 1) * 2.5 - (state.wave - 1) * 1.1);
    state.springTime = state.maxSpringTime;
  }

  function startGame(levelId = state.selectedLevelId || 1) {
    audio.unlock();
    state.currentLevel = levelId;
    state.selectedLevelId = levelId;
    state.mode = "playing";
    state.score = 0;
    state.combo = 0;
    state.wave = 1;
    state.lives = 3;
    state.rpm = 0;
    state.rpmVelocity = 0;
    state.throttleHeld = false;
    state.brakeHeld = false;
    state.particles = [];
    state.floatingTexts = [];
    state.cuckooPop = 0;
    state.hitFeedback = null;
    state.mechanical.redlineTimer = 0;
    state.mechanical.warningCooldown = 0;
    state.mechanical.isRedline = false;
    state.tutorialStep = levelId === 1 ? 0 : 3;
    state.level1Timer = state.level1Duration;
    state.level1HadWarning = false;
    state.level1StableBanner = 0;
    state.level2SwitchTimer = 7;
    state.level2Timer = state.level2Duration;
    state.level3Timer = state.level3Duration;
    state.level3SwitchTimer = 8;
    state.level4Timer = state.level4Duration;
    state.level4SwitchTimer = 7.5;
    state.maxRpmReached = 0;
    generateWaveSequence();
    audio.playTick();
  }

  function togglePause() {
    if (state.mode === "playing") {
      state.mode = "paused";
    } else if (state.mode === "paused") {
      state.mode = "playing";
    }
  }

  function attemptChime() {
    if (state.mode !== "playing") return;
    audio.unlock();

    const current = state.sequence[state.sequenceIndex];
    if (!current) return;

    const halfWidth = state.targetWidth / 2;
    const dist = Math.abs(state.rpm - current.rpm);

    // Check hazard hit first
    const inHazard = state.hazardZones.some((hz) => state.rpm >= hz.start && state.rpm <= hz.end);
    if (inHazard) {
      handleMiss("JAMMED!", "#d94a38");
      return;
    }

    if (dist <= halfWidth) {
      const precision = 1 - dist / halfWidth;
      const isPerfect = precision > 0.65;
      state.combo += 1;
      const points = Math.round((isPerfect ? 250 : 150) * (1 + state.combo * 0.25) * state.wave);
      state.score += points;
      if (state.score > state.highScore) {
        state.highScore = state.score;
        try {
          localStorage.setItem("cuckoo_tachometer_highscore", String(state.highScore));
        } catch {
          // Ignore storage error
        }
      }

      current.done = true;
      state.sequenceIndex += 1;
      state.cuckooPop = 1;
      state.cuckooLabel = isPerfect ? "CUCKOO!" : "CHIME!";
      state.mechanical.chimeStrike = 1;
      state.springTime = Math.min(state.maxSpringTime, state.springTime + 2.8);

      const angle = rpmToAngle(state.rpm);
      const px = DIAL.x + Math.cos(angle) * (DIAL.radius - 28);
      const py = DIAL.y + Math.sin(angle) * (DIAL.radius - 28);
      spawnParticles(px, py, isPerfect ? "#f4d27a" : current.color, isPerfect ? 26 : 16);
      spawnFloatingText(px, py - 18, `+${points}`, isPerfect ? "#f4d27a" : "#45c486");
      audio.playCuckoo(state.combo);

      if (state.sequenceIndex >= state.sequence.length) {
        const levelCfg = LEVELS.find((l) => l.id === state.currentLevel) || LEVELS[0];
        if (state.wave >= levelCfg.targetWaves) {
          completeCurrentLevel();
          return;
        }
        state.wave += 1;
        state.score += 400;
        spawnFloatingText(DIAL.x, DIAL.y - 120, `WAVE ${state.wave}!`, "#f4d27a");
        audio.playWaveClear();
        generateWaveSequence();
      }
    } else {
      handleMiss("MISS!", "#e06c53");
    }
  }

  function handleMiss(label, color) {
    state.combo = 0;
    state.lives -= 1;
    state.hitFeedback = { text: label, color, timer: 0.55 };
    triggerShake(0.28, 10);
    spawnFloatingText(DIAL.x, DIAL.y - 60, label, color);
    audio.playMiss();

    if (state.lives <= 0) {
      state.mode = "gameover";
    }
  }

  // --- Input Handling ---
  window.addEventListener("keydown", (e) => {
    if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) {
      e.preventDefault();
    }

    if (state.mode === "menu" && (e.code === "Space" || e.code === "Enter")) {
      startGame();
      return;
    }

    if (state.mode === "victory" && (e.code === "Space" || e.code === "Enter")) {
      startGame(Math.min(LEVELS.length, state.currentLevel + 1));
      return;
    }

    if (state.mode === "gameover" && (e.code === "Space" || e.code === "Enter" || e.code === "KeyR")) {
      startGame(state.currentLevel);
      return;
    }

    if (e.code === "KeyP" || e.code === "Escape") {
      togglePause();
      return;
    }

    if (e.code === "KeyM") {
      audio.enabled = !audio.enabled;
      return;
    }

    if (e.code === "Minus" || e.code === "BracketLeft") {
      audio.volume = Math.max(0.1, Math.round((audio.volume - 0.15) * 100) / 100);
      audio.playTick();
      return;
    }

    if (e.code === "Equal" || e.code === "BracketRight") {
      audio.volume = Math.min(1, Math.round((audio.volume + 0.15) * 100) / 100);
      audio.playTick();
      return;
    }

    if (e.code === "KeyF" && !e.repeat && state.mode === "playing") {
      audio.unlock();
      state.roomFrictionMode = state.roomFrictionMode === "high" ? "zero" : "high";
      state.roomFlash = 1;
      const isZero = state.roomFrictionMode === "zero";
      spawnFloatingText(
        DIAL.x,
        DIAL.y - 115,
        isZero ? "ZERO FRICTION!" : "HIGH FRICTION!",
        isZero ? "#5ec2f2" : "#f59d56"
      );
      audio.playTick();
      return;
    }

    if (e.code === "ArrowRight" || e.code === "KeyD" || e.code === "ArrowUp" || e.code === "KeyW") {
      audio.unlock();
      state.throttleHeld = true;
    }

    if (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "ArrowDown" || e.code === "KeyS") {
      audio.unlock();
      state.brakeHeld = true;
    }

    if (e.code === "Space") {
      audio.unlock();
      if (state.mode === "playing" && !e.repeat) {
        state.brakeHeld = true;
        // Check pendulum rhythm timing window for bonus!
        const p = state.pendulums[0];
        const beat = Math.abs(Math.sin(state.time * p.freq + p.phase));
        if (beat < 0.28) {
          const bonus = 150 * state.wave;
          state.score += bonus;
          state.combo += 1;
          state.mechanical.chimeStrike = 0.8;
          spawnParticles(p.x, p.y + p.length * 0.5, "#45c486", 14);
          spawnFloatingText(DIAL.x, DIAL.y - 80, `RHYTHM BRAKE +${bonus}!`, "#45c486");
          audio.playTick();
        }
      }
    }

    if ((e.code === "Enter" || e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyE") && !e.repeat) {
      attemptChime();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowRight" || e.code === "KeyD" || e.code === "ArrowUp" || e.code === "KeyW") {
      state.throttleHeld = false;
    }
    if (e.code === "ArrowLeft" || e.code === "KeyA" || e.code === "ArrowDown" || e.code === "KeyS" || e.code === "Space") {
      state.brakeHeld = false;
    }
  });

  function getCanvasPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    };
  }

  function getMenuButtons() {
    const cx = LOGICAL_WIDTH / 2;
    if (state.menuPanel === "main") {
      return [
        { id: "play", label: "PLAY", x: cx - 150, y: 318, w: 300, h: 58, primary: true },
        { id: "howto", label: "HOW TO PLAY", x: cx - 150, y: 390, w: 300, h: 50 },
        { id: "controls", label: "CONTROLS", x: cx - 150, y: 454, w: 300, h: 50 },
        {
          id: "sound",
          label: `SOUND: ${audio.enabled ? "ON" : "OFF"}`,
          x: cx - 150,
          y: 518,
          w: 300,
          h: 50,
        },
      ];
    }
    if (state.menuPanel === "levels") {
      const cardW = 248;
      const cardH = 195;
      const gap = 22;
      const totalW = LEVELS.length * cardW + (LEVELS.length - 1) * gap;
      const startX = cx - totalW / 2;
      const cards = LEVELS.map((lvl, idx) => ({
        id: `level-${lvl.id}`,
        levelId: lvl.id,
        x: startX + idx * (cardW + gap),
        y: 292,
        w: cardW,
        h: cardH,
        isCard: true,
      }));
      cards.push({ id: "back", label: "BACK", x: cx - 235, y: 518, w: 200, h: 52 });
      cards.push({
        id: "start-selected",
        label: `PLAY LEVEL ${state.selectedLevelId}`,
        x: cx - 10,
        y: 518,
        w: 245,
        h: 52,
        primary: true,
      });
      return cards;
    }
    // Back button for How to Play / Controls panels
    return [{ id: "back", label: "BACK", x: cx - 110, y: 526, w: 220, h: 50, primary: true }];
  }

  function hitTestButton(pt, btn) {
    return pt.x >= btn.x && pt.x <= btn.x + btn.w && pt.y >= btn.y && pt.y <= btn.y + btn.h;
  }

  function getHudButtons() {
    if (state.mode !== "playing" && state.mode !== "paused") return [];
    return [
      { id: "hud-pause", label: state.mode === "paused" ? "RESUME" : "PAUSE", x: 1030, y: 146, w: 104, h: 34 },
      { id: "hud-restart", label: "RESTART", x: 1144, y: 146, w: 108, h: 34 },
    ];
  }

  function getStatusColor(ratio) {
    if (ratio >= 0.85) return "#d94a38"; // Danger (red)
    if (ratio >= 0.65) return "#f4c542"; // Warning (yellow)
    return "#45c486"; // Safe (green)
  }

  canvas.addEventListener("mousemove", (e) => {
    const pt = getCanvasPoint(e.clientX, e.clientY);
    if (state.mode === "menu") {
      const hit = getMenuButtons().find((b) => hitTestButton(pt, b));
      state.hoveredButton = hit ? hit.id : null;
      canvas.style.cursor = hit ? "pointer" : "default";
      return;
    }
    if (state.mode === "paused") {
      const cx = LOGICAL_WIDTH / 2;
      if (pt.x >= cx - 150 && pt.x <= cx + 150) {
        if (pt.y >= 300 && pt.y <= 346) {
          togglePause();
          audio.playTick();
          return;
        }
        if (pt.y >= 360 && pt.y <= 406) {
          startGame(state.currentLevel);
          return;
        }
        if (pt.y >= 420 && pt.y <= 466) {
          audio.enabled = !audio.enabled;
          if (audio.enabled) audio.playTick();
          return;
        }
        if (pt.y >= 480 && pt.y <= 526) {
          state.mode = "menu";
          state.menuPanel = "main";
          audio.playTick();
          return;
        }
      }
    }

    if (state.mode === "playing" || state.mode === "paused") {
      const hit = getHudButtons().find((b) => hitTestButton(pt, b));
      state.hoveredButton = hit ? hit.id : null;
      canvas.style.cursor = hit ? "pointer" : "pointer";
      return;
    }
    state.hoveredButton = null;
    canvas.style.cursor = "pointer";
  });

  canvas.addEventListener("mousedown", (e) => {
    audio.unlock();
    const pt = getCanvasPoint(e.clientX, e.clientY);

    if (state.mode === "menu") {
      const hit = getMenuButtons().find((b) => hitTestButton(pt, b));
      if (!hit) return;
      if (hit.id === "play") {
        state.menuPanel = "levels";
        audio.playTick();
      } else if (hit.id === "howto") {
        state.menuPanel = "howto";
        audio.playTick();
      } else if (hit.id === "controls") {
        state.menuPanel = "controls";
        audio.playTick();
      } else if (hit.id === "sound") {
        audio.enabled = !audio.enabled;
        if (audio.enabled) audio.playTick();
      } else if (hit.id === "back") {
        state.menuPanel = "main";
        audio.playTick();
      } else if (hit.isCard) {
        if (hit.levelId <= state.progress.unlockedLevel) {
          state.selectedLevelId = hit.levelId;
          audio.playTick();
        } else {
          audio.playMiss();
        }
      } else if (hit.id === "start-selected") {
        if (state.selectedLevelId <= state.progress.unlockedLevel) {
          startGame(state.selectedLevelId);
        }
      }
      return;
    }

    if (state.mode === "victory") {
      if (state.currentLevel === 4) {
        const cx = LOGICAL_WIDTH / 2;
        if (pt.x >= cx - 220 && pt.x <= cx - 10 && pt.y >= 518 && pt.y <= 570) {
          startGame(4);
        } else if (pt.x >= cx + 10 && pt.x <= cx + 220 && pt.y >= 518 && pt.y <= 570) {
          state.mode = "menu";
          state.menuPanel = "main";
        } else {
          startGame(4);
        }
      } else {
        startGame(Math.min(LEVELS.length, state.currentLevel + 1));
      }
      return;
    }

    if (state.mode === "gameover") {
      startGame(state.currentLevel);
      return;
    }

    if (state.mode === "paused") {
      const cx = LOGICAL_WIDTH / 2;
      if (pt.x >= cx - 150 && pt.x <= cx + 150) {
        if (pt.y >= 300 && pt.y <= 346) {
          togglePause();
          audio.playTick();
          return;
        }
        if (pt.y >= 360 && pt.y <= 406) {
          startGame(state.currentLevel);
          return;
        }
        if (pt.y >= 420 && pt.y <= 466) {
          audio.enabled = !audio.enabled;
          if (audio.enabled) audio.playTick();
          return;
        }
        if (pt.y >= 480 && pt.y <= 526) {
          state.mode = "menu";
          state.menuPanel = "main";
          audio.playTick();
          return;
        }
      }
    }

    if (state.mode === "playing" || state.mode === "paused") {
      const hudHit = getHudButtons().find((b) => hitTestButton(pt, b));
      if (hudHit) {
        if (hudHit.id === "hud-pause") {
          togglePause();
          audio.playTick();
        } else if (hudHit.id === "hud-restart") {
          startGame(state.currentLevel);
        }
        return;
      }
    }

    if (state.mode === "playing") {
      if (e.button === 2) {
        attemptChime();
      } else {
        // Clicking the bottom-right brass chime button triggers chime; elsewhere holds throttle
        const chimeDist = Math.hypot(pt.x - 1085, pt.y - 590);
        if (chimeDist < 84) {
          attemptChime();
        } else {
          state.throttleHeld = true;
        }
      }
    }
  });

  window.addEventListener("mouseup", () => {
    state.throttleHeld = false;
  });

  canvas.addEventListener("contextmenu", (e) => e.preventDefault());

  // --- Reusable Mechanical Tachometer Update (Coupled Flywheel Physics) ---
  function updateMechanicalSystem(dt) {
    const mech = state.mechanical;
    const fwA = mech.flywheelA;
    const fwB = mech.flywheelB;

    // Physical parameters (arcade-tuned for snappy, readable response)
    const isZero = state.roomFrictionMode === "zero";
    const inertiaA = 1.0;   // Primary brass flywheel (heavier drive side)
    const inertiaB = 0.72;  // Secondary copper flywheel (lighter counter side)
    const couplingK = isZero ? 6.2 : 5.4;  // Torque stiffness across the coupled shaft
    const frictionA = isZero ? 0.06 : 0.85 + (state.currentLevel - 1) * 0.1;
    const frictionB = isZero ? 0.08 : 1.02 + (state.currentLevel - 1) * 0.12;

    // Smooth room friction visual transition
    const targetTrans = isZero ? 1 : 0;
    state.roomTransition += (targetTrans - state.roomTransition) * Math.min(1, dt * 4.5);
    if (state.roomFlash > 0) state.roomFlash = Math.max(0, state.roomFlash - dt * 2.8);

    // 1. Drive shaft follows player throttle/brake tachometer RPM smoothly
    const shaftAccel = (state.rpm - mech.shaftRpm) * 7.5;
    mech.shaftRpm += shaftAccel * dt;
    if (state.mode === "playing" && state.rpm > state.maxRpmReached) {
      state.maxRpmReached = Math.round(state.rpm);
    }

    // 2. Compute coupled target speed ratio between flywheel A and flywheel B
    const ratioAB = Math.abs(fwB.ratio) / Math.max(0.01, Math.abs(fwA.ratio));
    const rpmDiff = fwA.rpm * ratioAB - fwB.rpm; // + when A is pulling ahead of B

    // 3. Input torque from main drive shaft + bidirectional coupling torque
    const driveTorqueA = (mech.shaftRpm * Math.abs(fwA.ratio) - fwA.rpm) * 3.8;
    const couplingTorque = rpmDiff * couplingK;

    // 4. Net acceleration / deceleration with friction damping (frame-independent dt)
    const netAccelA = (driveTorqueA - couplingTorque - fwA.rpm * frictionA) / inertiaA;
    const netAccelB = (couplingTorque - fwB.rpm * frictionB) / inertiaB;

    fwA.rpm = Math.max(0, fwA.rpm + netAccelA * dt);
    fwB.rpm = Math.max(0, fwB.rpm + netAccelB * dt);

    // 5. Coupled counter-shaft tracks Flywheel B back into the center assembly
    mech.counterShaftRpm += (fwB.rpm / Math.max(0.01, Math.abs(fwB.ratio)) - mech.counterShaftRpm) * Math.min(1, dt * 8);

    // 6. Rotation strictly proportional to RPM (rad/s) using delta time
    const radPerRpm = (Math.PI * 2) / 60 * 0.085;
    mech.shaftAngle += mech.shaftRpm * radPerRpm * dt;
    mech.counterShaftAngle -= mech.counterShaftRpm * radPerRpm * dt;
    fwA.angle += fwA.rpm * radPerRpm * Math.sign(fwA.ratio) * dt;
    fwB.angle += fwB.rpm * radPerRpm * Math.sign(fwB.ratio) * dt;

    if (mech.chimeStrike > 0) {
      mech.chimeStrike = Math.max(0, mech.chimeStrike - dt * 2.4);
    }

    // 7. Redline Danger System for both flywheels + grace period recovery
    if (state.mode === "playing") {
      const fwARatio = fwA.rpm / (MAX_RPM * Math.abs(fwA.ratio));
      const fwBRatio = fwB.rpm / (MAX_RPM * Math.abs(fwB.ratio) * 0.78);
      const shaftRatio = state.rpm / MAX_RPM;
      const maxRatio = Math.max(shaftRatio, fwARatio, fwBRatio);

      mech.isRedline = maxRatio >= 0.85;
      mech.warningCooldown = Math.max(0, mech.warningCooldown - dt);

      if (mech.isRedline) {
        mech.redlineTimer = Math.min(mech.redlineMaxGrace, mech.redlineTimer + dt);
        if (state.currentLevel === 1) {
          state.level1HadWarning = true;
          state.level1StableBanner = 0;
        }
        triggerShake(0.08, 3 + (mech.redlineTimer / mech.redlineMaxGrace) * 6);
        if (mech.warningCooldown <= 0) {
          audio.playWarning();
          mech.warningCooldown = 0.38;
        }
        if (mech.redlineTimer >= mech.redlineMaxGrace) {
          state.mode = "gameover";
          triggerShake(0.5, 14);
          spawnFloatingText(DIAL.x, DIAL.y - 80, "OVERREV MELTDOWN!", "#d94a38");
          audio.playMiss();
        }
      } else {
        if (state.currentLevel === 1 && state.level1HadWarning) {
          state.level1HadWarning = false;
          state.level1StableBanner = 3.2;
          spawnFloatingText(DIAL.x, DIAL.y - 105, "The clockwork is stable!", "#45c486");
          audio.playTick();
        }
        if (mech.redlineTimer > 0) {
          // Recover grace period faster when actively braking
          const recoverRate = state.brakeHeld ? 1.8 : 0.9;
          mech.redlineTimer = Math.max(0, mech.redlineTimer - dt * recoverRate);
        }
      }

      // Level 1: 45-second stability challenge
      if (state.currentLevel === 1 && state.mode === "playing") {
        if (state.level1StableBanner > 0) {
          state.level1StableBanner = Math.max(0, state.level1StableBanner - dt);
        }
        state.level1Timer = Math.max(0, state.level1Timer - dt);
        if (state.level1Timer <= 0) {
          completeCurrentLevel();
        }
      }

      // Level 2: 60s survival + alternating friction + increased speed instability
      if (state.currentLevel === 2 && state.mode === "playing") {
        // Subtle mechanical instability pulse pushes shaft RPM slightly faster over time
        const wobble = Math.sin(state.time * 2.4) * 340 + Math.cos(state.time * 5.1) * 180;
        state.rpm = Math.max(0, Math.min(MAX_RPM, state.rpm + (260 + wobble) * dt));

        state.level2SwitchTimer -= dt;
        if (state.level2SwitchTimer <= 0) {
          state.level2SwitchTimer = 7;
          state.roomFrictionMode = state.roomFrictionMode === "high" ? "zero" : "high";
          state.roomFlash = 1;
          const isZero = state.roomFrictionMode === "zero";
          spawnFloatingText(
            DIAL.x,
            DIAL.y - 115,
            isZero ? "CHAMBER: ZERO FRICTION!" : "CHAMBER: HIGH FRICTION!",
            isZero ? "#5ec2f2" : "#f59d56"
          );
          audio.playTick();
        }

        state.level2Timer = Math.max(0, state.level2Timer - dt);
        if (state.level2Timer <= 0) {
          completeCurrentLevel();
        }
      }

      // Level 3: 75s survival + progressive difficulty + alternating friction
      if (state.currentLevel === 3 && state.mode === "playing") {
        const progress = 1 - state.level3Timer / state.level3Duration;
        const wobble = (Math.sin(state.time * (2.6 + progress)) * 380 + Math.cos(state.time * 5.6) * 210);
        state.rpm = Math.max(0, Math.min(MAX_RPM, state.rpm + (290 + progress * 220 + wobble) * dt));

        state.level3SwitchTimer -= dt;
        if (state.level3SwitchTimer <= 0) {
          state.level3SwitchTimer = Math.max(4.5, 8 - progress * 3);
          state.roomFrictionMode = state.roomFrictionMode === "high" ? "zero" : "high";
          state.roomFlash = 1;
          const isZero = state.roomFrictionMode === "zero";
          spawnFloatingText(
            DIAL.x,
            DIAL.y - 115,
            isZero ? "TRAP: ZERO FRICTION!" : "TRAP: HIGH FRICTION!",
            isZero ? "#5ec2f2" : "#f59d56"
          );
          audio.playTick();
        }

        state.level3Timer = Math.max(0, state.level3Timer - dt);
        if (state.level3Timer <= 0) {
          completeCurrentLevel();
        }
      }

      // Level 4: Grand 90s final challenge combining every mechanic with progressive escalation
      if (state.currentLevel === 4 && state.mode === "playing") {
        const progress = 1 - state.level4Timer / state.level4Duration;
        const wobble =
          Math.sin(state.time * (3.0 + progress * 1.4)) * (420 + progress * 200) +
          Math.cos(state.time * 6.2) * 230;
        state.rpm = Math.max(0, Math.min(MAX_RPM, state.rpm + (320 + progress * 280 + wobble) * dt));

        state.level4SwitchTimer -= dt;
        if (state.level4SwitchTimer <= 0) {
          state.level4SwitchTimer = Math.max(3.8, 7.5 - progress * 3.7);
          state.roomFrictionMode = state.roomFrictionMode === "high" ? "zero" : "high";
          state.roomFlash = 1;
          const isZero = state.roomFrictionMode === "zero";
          spawnFloatingText(
            DIAL.x,
            DIAL.y - 115,
            isZero ? "FINAL: ZERO FRICTION!" : "FINAL: HIGH FRICTION!",
            isZero ? "#5ec2f2" : "#f59d56"
          );
          audio.playTick();
        }

        state.level4Timer = Math.max(0, state.level4Timer - dt);
        if (state.level4Timer <= 0) {
          completeCurrentLevel();
        }
      }
    } else {
      mech.isRedline = false;
    }
  }

  // --- Update Function ---
  function update(dt) {
    state.time += dt;
    updateMechanicalSystem(dt);

    // Background gears always gently rotate
    for (const g of state.gears) {
      const speedMult = state.mode === "playing" ? 0.6 + (state.rpm / MAX_RPM) * 2.2 : 0.45;
      g.angle += g.speed * speedMult * dt;
    }

    // Live ticking pendulum crossing sound during active gameplay
    if (state.mode === "playing" && state.pendulums[0]) {
      const p = state.pendulums[0];
      const prevSin = Math.sin((state.time - dt) * p.freq + p.phase);
      const currSin = Math.sin(state.time * p.freq + p.phase);
      if (prevSin * currSin <= 0) {
        audio.playPendulumTick(currSin >= 0);
      }
    }

    // Drift golden dust motes through attic light shafts
    for (const m of state.dustMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.twinkle += dt * 2.1;
      if (m.x > LOGICAL_WIDTH + 10) m.x = -10;
      if (m.y < -10) m.y = LOGICAL_HEIGHT + 10;
    }

    if (state.mode === "loading") {
      state.loadProgress = Math.min(100, state.loadProgress + dt * 95);
      loadingBar.style.width = `${Math.round(state.loadProgress)}%`;
      loadingPercent.textContent = `${Math.round(state.loadProgress)}%`;
      if (state.loadProgress >= 100) {
        state.mode = "menu";
        loadingScreen.classList.add("hidden");
      }
      return;
    }

    if (state.shakeTime > 0) {
      state.shakeTime = Math.max(0, state.shakeTime - dt);
    }

    if (state.cuckooPop > 0) {
      state.cuckooPop = Math.max(0, state.cuckooPop - dt * 1.45);
    }

    if (state.hitFeedback) {
      state.hitFeedback.timer -= dt;
      if (state.hitFeedback.timer <= 0) state.hitFeedback = null;
    }

    // Update particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // Update floating texts
    for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
      const t = state.floatingTexts[i];
      t.life -= dt;
      t.y -= 52 * dt;
      if (t.life <= 0) state.floatingTexts.splice(i, 1);
    }

    if (state.mode !== "playing") {
      // Gentle idle needle sway on menu
      if (state.mode === "menu") {
        state.rpm = 2400 + Math.sin(state.time * 1.15) * 1400;
      }
      return;
    }

    // Spring-throttle physics
    const accel = 5200;
    const gravity = 2900;
    const brakePower = 4800;

    if (state.throttleHeld) {
      state.rpmVelocity += accel * dt;
    } else if (state.brakeHeld) {
      state.rpmVelocity -= brakePower * dt;
    } else {
      state.rpmVelocity -= gravity * dt;
    }

    // Slight damping for crisp feel
    state.rpmVelocity *= Math.pow(0.28, dt);
    state.rpm += state.rpmVelocity * dt;

    if (state.rpm < 0) {
      state.rpm = 0;
      state.rpmVelocity = Math.max(0, state.rpmVelocity);
    } else if (state.rpm > MAX_RPM) {
      state.rpm = MAX_RPM;
      state.rpmVelocity = -state.rpmVelocity * 0.25;
      // Redline penalty tick if held too hard
      if (Math.random() < dt * 2.5) {
        triggerShake(0.08, 4);
      }
    }

    // Move oscillating obstacle hazards on Level 2+
    for (const hz of state.hazardZones) {
      if (!hz.speed) continue;
      hz.start += hz.speed * dt;
      hz.end += hz.speed * dt;
      if (hz.start < 500) {
        const shift = 500 - hz.start;
        hz.start += shift;
        hz.end += shift;
        hz.speed = Math.abs(hz.speed);
      } else if (hz.end > 7700) {
        const shift = hz.end - 7700;
        hz.start -= shift;
        hz.end -= shift;
        hz.speed = -Math.abs(hz.speed);
      }
    }

    // Advance Level 1 interactive tutorial steps as the player practices
    if (state.currentLevel === 1 && state.tutorialStep < 3) {
      if (state.tutorialStep === 0 && state.rpm >= 1500) {
        state.tutorialStep = 1;
        spawnFloatingText(DIAL.x, DIAL.y - 105, "GREAT! NOW BRAKE", "#45c486");
      } else if (state.tutorialStep === 1 && state.brakeHeld) {
        state.tutorialStep = 2;
        spawnFloatingText(DIAL.x, DIAL.y - 105, "NOW HIT CHIME!", "#f4d27a");
      } else if (state.tutorialStep === 2 && state.sequenceIndex > 0) {
        state.tutorialStep = 3;
        spawnFloatingText(DIAL.x, DIAL.y - 105, "TUTORIAL COMPLETE!", "#45c486");
      }
    }

    // Countdown spring tension timer
    state.springTime -= dt;
    if (state.springTime <= 0) {
      state.springTime = 0;
      state.mode = "gameover";
      audio.playMiss();
    }
  }

  // --- Cached Vintage Clockmaker Attic Backdrop ---
  const atticBackdrop = document.createElement("canvas");
  atticBackdrop.width = LOGICAL_WIDTH;
  atticBackdrop.height = LOGICAL_HEIGHT;

  function buildAtticBackdrop() {
    const bctx = atticBackdrop.getContext("2d");

    // 1. Base dark mahogany wall gradient
    const wallGrad = bctx.createRadialGradient(
      LOGICAL_WIDTH / 2,
      260,
      90,
      LOGICAL_WIDTH / 2,
      380,
      860
    );
    wallGrad.addColorStop(0, "#3d2618");
    wallGrad.addColorStop(0.45, "#26170e");
    wallGrad.addColorStop(1, "#0f0906");
    bctx.fillStyle = wallGrad;
    bctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // 2. Vertical dark wood planks with subtle grain and brass nailheads
    const plankW = 64;
    for (let x = 0; x < LOGICAL_WIDTH; x += plankW) {
      const shade = ((x / plankW) * 37) % 14;
      bctx.fillStyle = `rgba(${42 + shade}, ${24 + shade * 0.5}, ${13 + shade * 0.3}, 0.28)`;
      bctx.fillRect(x, 0, plankW - 2, LOGICAL_HEIGHT);

      // Plank seam
      bctx.fillStyle = "rgba(8, 4, 2, 0.55)";
      bctx.fillRect(x + plankW - 2, 0, 2, LOGICAL_HEIGHT);

      // Subtle wood grain streaks
      bctx.strokeStyle = "rgba(255, 200, 130, 0.035)";
      bctx.lineWidth = 1;
      for (let g = 0; g < 3; g++) {
        const gx = x + 10 + g * 18;
        bctx.beginPath();
        bctx.moveTo(gx, 0);
        bctx.bezierCurveTo(gx + 4, 240, gx - 4, 480, gx + 2, LOGICAL_HEIGHT);
        bctx.stroke();
      }
    }

    // 3. Arched antique attic window behind the cuckoo house
    bctx.save();
    const wx = LOGICAL_WIDTH / 2;
    const wy = 240;
    const wr = 185;
    bctx.beginPath();
    bctx.arc(wx, wy, wr, Math.PI, 0);
    bctx.lineTo(wx + wr, wy + 190);
    bctx.lineTo(wx - wr, wy + 190);
    bctx.closePath();

    const skyGrad = bctx.createRadialGradient(wx, wy - 30, 20, wx, wy + 30, 260);
    skyGrad.addColorStop(0, "rgba(255, 214, 128, 0.42)");
    skyGrad.addColorStop(0.55, "rgba(189, 118, 48, 0.2)");
    skyGrad.addColorStop(1, "rgba(32, 18, 10, 0.65)");
    bctx.fillStyle = skyGrad;
    bctx.fill();

    // Window frame & mullions
    bctx.strokeStyle = "#3a2213";
    bctx.lineWidth = 14;
    bctx.stroke();
    bctx.strokeStyle = "rgba(212, 164, 74, 0.22)";
    bctx.lineWidth = 2;
    bctx.stroke();

    bctx.strokeStyle = "#2b180d";
    bctx.lineWidth = 6;
    bctx.beginPath();
    bctx.moveTo(wx, wy - wr);
    bctx.lineTo(wx, wy + 190);
    bctx.moveTo(wx - wr, wy);
    bctx.lineTo(wx + wr, wy);
    bctx.stroke();
    bctx.restore();

    // 4. Copper machinery pipes & flanged joints (left & right walls)
    function drawCopperPipe(x1, y1, x2, y2, thickness) {
      const isVert = Math.abs(x1 - x2) < Math.abs(y1 - y2);
      const grad = isVert
        ? bctx.createLinearGradient(x1 - thickness / 2, y1, x1 + thickness / 2, y1)
        : bctx.createLinearGradient(x1, y1 - thickness / 2, x1, y1 + thickness / 2);
      grad.addColorStop(0, "#4a2515");
      grad.addColorStop(0.32, "#c67140");
      grad.addColorStop(0.52, "#e89c68");
      grad.addColorStop(0.8, "#7d3d20");
      grad.addColorStop(1, "#33170c");

      bctx.strokeStyle = grad;
      bctx.lineWidth = thickness;
      bctx.lineCap = "round";
      bctx.beginPath();
      bctx.moveTo(x1, y1);
      bctx.lineTo(x2, y2);
      bctx.stroke();

      // Brass flange collars at ends
      bctx.fillStyle = "#b58438";
      if (isVert) {
        bctx.fillRect(x1 - thickness * 0.72, y1 + 36, thickness * 1.44, 10);
        bctx.fillRect(x1 - thickness * 0.72, y2 - 46, thickness * 1.44, 10);
      } else {
        bctx.fillRect(x1 + 40, y1 - thickness * 0.72, 10, thickness * 1.44);
        bctx.fillRect(x2 - 50, y1 - thickness * 0.72, 10, thickness * 1.44);
      }
    }

    drawCopperPipe(66, 0, 66, 650, 26);
    drawCopperPipe(66, 462, 240, 462, 20);
    drawCopperPipe(1214, 0, 1214, 650, 26);
    drawCopperPipe(1040, 476, 1214, 476, 20);

    // 5. Sloped attic ceiling rafters & heavy horizontal beam
    bctx.fillStyle = "#1c1009";
    bctx.strokeStyle = "rgba(212, 164, 74, 0.16)";
    bctx.lineWidth = 2;

    // Left sloped rafter
    bctx.beginPath();
    bctx.moveTo(0, 0);
    bctx.lineTo(390, 0);
    bctx.lineTo(0, 245);
    bctx.closePath();
    bctx.fill();
    bctx.stroke();

    // Right sloped rafter
    bctx.beginPath();
    bctx.moveTo(LOGICAL_WIDTH, 0);
    bctx.lineTo(LOGICAL_WIDTH - 390, 0);
    bctx.lineTo(LOGICAL_WIDTH, 245);
    bctx.closePath();
    bctx.fill();
    bctx.stroke();

    // Heavy top crossbeam
    const beamGrad = bctx.createLinearGradient(0, 82, 0, 124);
    beamGrad.addColorStop(0, "#382113");
    beamGrad.addColorStop(0.5, "#26150b");
    beamGrad.addColorStop(1, "#120905");
    bctx.fillStyle = beamGrad;
    bctx.fillRect(0, 88, LOGICAL_WIDTH, 32);
    bctx.strokeStyle = "rgba(212, 164, 74, 0.2)";
    bctx.strokeRect(0, 88, LOGICAL_WIDTH, 32);

    // Iron bracket bolts along the crossbeam
    for (let bx = 120; bx < LOGICAL_WIDTH; bx += 208) {
      bctx.fillStyle = "#c99642";
      bctx.beginPath();
      bctx.arc(bx, 104, 4.5, 0, Math.PI * 2);
      bctx.fill();
    }

    // 6. Dark wooden workbench ledge along the bottom
    const benchGrad = bctx.createLinearGradient(0, 628, 0, LOGICAL_HEIGHT);
    benchGrad.addColorStop(0, "#4a2c1a");
    benchGrad.addColorStop(0.12, "#2e1a0f");
    benchGrad.addColorStop(1, "#120a05");
    bctx.fillStyle = benchGrad;
    bctx.fillRect(0, 628, LOGICAL_WIDTH, LOGICAL_HEIGHT - 628);

    bctx.fillStyle = "rgba(244, 210, 122, 0.22)";
    bctx.fillRect(0, 628, LOGICAL_WIDTH, 3);
  }

  buildAtticBackdrop();

  // --- Drawing Helpers ---
  function drawPendulum(p) {
    const swing = Math.sin(state.time * p.freq + p.phase) * p.amp;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(swing);

    // Brass rod
    const rodGrad = ctx.createLinearGradient(-4, 0, 4, 0);
    rodGrad.addColorStop(0, "#6e4b1c");
    rodGrad.addColorStop(0.5, "#f0c869");
    rodGrad.addColorStop(1, "#5c3c13");
    ctx.fillStyle = rodGrad;
    ctx.fillRect(-3.5, 0, 7, p.length);

    // Weighted antique brass bob
    const beat = Math.abs(Math.sin(state.time * p.freq + p.phase));
    const inRhythmWindow = beat < 0.28;
    if (inRhythmWindow && state.mode === "playing") {
      ctx.beginPath();
      ctx.arc(0, p.length, p.bobR + 12, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(69, 196, 134, 0.85)";
      ctx.lineWidth = 4;
      ctx.stroke();
    }

    const bobGrad = ctx.createRadialGradient(-8, p.length - 8, 4, 0, p.length, p.bobR);
    bobGrad.addColorStop(0, "#fae092");
    bobGrad.addColorStop(0.55, "#c9933c");
    bobGrad.addColorStop(1, "#593812");
    ctx.beginPath();
    ctx.arc(0, p.length, p.bobR, 0, Math.PI * 2);
    ctx.fillStyle = bobGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "rgba(255, 224, 146, 0.45)";
    ctx.stroke();

    // Decorative inner ring
    ctx.beginPath();
    ctx.arc(0, p.length, p.bobR * 0.58, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(59, 34, 22, 0.6)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }

  function drawGear(g) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);

    const isCopper = g.metal === "copper";
    const fill = isCopper ? "rgba(156, 82, 46, 0.48)" : "rgba(168, 122, 48, 0.42)";
    const stroke = isCopper ? "rgba(232, 156, 104, 0.42)" : "rgba(244, 210, 122, 0.36)";

    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;

    ctx.beginPath();
    for (let i = 0; i < g.teeth; i++) {
      const a0 = (i / g.teeth) * Math.PI * 2;
      const a1 = ((i + 0.35) / g.teeth) * Math.PI * 2;
      const a2 = ((i + 0.5) / g.teeth) * Math.PI * 2;
      const a3 = ((i + 0.85) / g.teeth) * Math.PI * 2;
      const rIn = g.r * 0.85;
      const rOut = g.r;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      else ctx.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
      ctx.lineTo(Math.cos(a1) * rOut, Math.sin(a1) * rOut);
      ctx.lineTo(Math.cos(a2) * rOut, Math.sin(a2) * rOut);
      ctx.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner cutout ring
    ctx.beginPath();
    ctx.arc(0, 0, g.r * 0.64, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(22, 13, 8, 0.72)";
    ctx.fill();
    ctx.stroke();

    // Spokes
    ctx.strokeStyle = fill;
    ctx.lineWidth = Math.max(6, g.r * 0.14);
    for (let s = 0; s < 4; s++) {
      const sa = (s * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(sa) * g.r * 0.22, Math.sin(sa) * g.r * 0.22);
      ctx.lineTo(Math.cos(sa) * g.r * 0.66, Math.sin(sa) * g.r * 0.66);
      ctx.stroke();
    }

    // Center brass hub
    ctx.beginPath();
    ctx.arc(0, 0, g.r * 0.24, 0, Math.PI * 2);
    ctx.fillStyle = isCopper ? "#b36136" : "#c99640";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    ctx.restore();
  }

  function drawWarmLighting() {
    ctx.save();

    // Diagonal golden sunbeams from the arched attic window
    const beamGrad = ctx.createLinearGradient(640, 120, 640, 660);
    beamGrad.addColorStop(0, "rgba(255, 214, 122, 0.14)");
    beamGrad.addColorStop(0.6, "rgba(244, 180, 78, 0.05)");
    beamGrad.addColorStop(1, "rgba(244, 180, 78, 0)");
    ctx.fillStyle = beamGrad;

    ctx.beginPath();
    ctx.moveTo(510, 100);
    ctx.lineTo(770, 100);
    ctx.lineTo(1010, 660);
    ctx.lineTo(270, 660);
    ctx.closePath();
    ctx.fill();

    // Floating golden dust motes
    for (const m of state.dustMotes) {
      const alpha = m.alpha * (0.55 + 0.45 * Math.sin(m.twinkle));
      ctx.fillStyle = `rgba(255, 224, 148, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft antique vignette framing
    const vig = ctx.createRadialGradient(
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2,
      360,
      LOGICAL_WIDTH / 2,
      LOGICAL_HEIGHT / 2,
      780
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(6, 3, 1, 0.56)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Room Friction state atmospheric tint (0 = warm copper/amber, 1 = cool cyan sheen)
    if (state.roomTransition > 0.01) {
      ctx.fillStyle = `rgba(72, 188, 232, ${(state.roomTransition * 0.14).toFixed(3)})`;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    // Crisp transition flash when toggling with [F]
    if (state.roomFlash > 0.01) {
      ctx.fillStyle =
        state.roomFrictionMode === "zero"
          ? `rgba(94, 194, 242, ${(state.roomFlash * 0.22).toFixed(3)})`
          : `rgba(245, 157, 86, ${(state.roomFlash * 0.22).toFixed(3)})`;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }

    ctx.restore();
  }

  function drawCuckooBird() {
    if (state.cuckooPop <= 0) return;
    const pop = Math.sin(state.cuckooPop * Math.PI);
    const doorX = DIAL.x;
    const doorY = DIAL.y - DIAL.radius - 34;
    const rise = pop * 64;

    ctx.save();
    ctx.translate(doorX, doorY - rise);

    // Little wings
    const flap = Math.sin(state.time * 28) * 0.35;
    ctx.fillStyle = "#c98b3c";
    ctx.save();
    ctx.rotate(-0.4 + flap);
    ctx.beginPath();
    ctx.ellipse(-20, 0, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.rotate(0.4 - flap);
    ctx.beginPath();
    ctx.ellipse(20, 0, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bird body
    ctx.fillStyle = "#8c542b";
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f4d27a";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Eyes
    ctx.fillStyle = "#f8eed8";
    ctx.beginPath();
    ctx.arc(-8, -5, 5, 0, Math.PI * 2);
    ctx.arc(8, -5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#140d08";
    ctx.beginPath();
    ctx.arc(-8, -5, 2.5, 0, Math.PI * 2);
    ctx.arc(8, -5, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Beak
    ctx.fillStyle = "#f4b942";
    ctx.beginPath();
    ctx.moveTo(-6, 4);
    ctx.lineTo(6, 4);
    ctx.lineTo(0, 15);
    ctx.closePath();
    ctx.fill();

    // Callout banner
    if (state.cuckooLabel) {
      ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText(state.cuckooLabel, 0, -34);
    }

    ctx.restore();
  }

  function drawDial() {
    const { x, y, radius } = DIAL;

    // Cuckoo roof house above dial
    ctx.save();
    ctx.translate(x, y - radius - 14);
    ctx.fillStyle = "#4d2c1b";
    ctx.strokeStyle = "#d4a44a";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-74, 24);
    ctx.lineTo(0, -56);
    ctx.lineTo(74, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Little wooden doorway
    ctx.fillStyle = "#170e09";
    ctx.fillRect(-26, -12, 52, 34);
    ctx.strokeStyle = "#c99b44";
    ctx.lineWidth = 2;
    ctx.strokeRect(-26, -12, 52, 34);
    ctx.restore();

    drawCuckooBird();

    // Outer brass bezel
    const bezelGrad = ctx.createRadialGradient(x, y, radius - 18, x, y, radius + 24);
    bezelGrad.addColorStop(0, "#755122");
    bezelGrad.addColorStop(0.55, "#e0b65c");
    bezelGrad.addColorStop(1, "#5e3d17");

    ctx.beginPath();
    ctx.arc(x, y, radius + 20, 0, Math.PI * 2);
    ctx.fillStyle = bezelGrad;
    ctx.fill();

    // Inner dial face
    const faceGrad = ctx.createRadialGradient(x, y - 35, 30, x, y, radius);
    faceGrad.addColorStop(0, "#2f2116");
    faceGrad.addColorStop(0.7, "#1b120c");
    faceGrad.addColorStop(1, "#100a07");
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = faceGrad;
    ctx.fill();

    // Redline backdrop
    ctx.beginPath();
    ctx.arc(x, y, radius - 22, rpmToAngle(6800), rpmToAngle(8000));
    ctx.strokeStyle = "rgba(217, 74, 56, 0.35)";
    ctx.lineWidth = 22;
    ctx.stroke();

    // Hazard zones
    for (const hz of state.hazardZones) {
      ctx.beginPath();
      ctx.arc(x, y, radius - 22, rpmToAngle(hz.start), rpmToAngle(hz.end));
      ctx.strokeStyle = "rgba(217, 74, 56, 0.9)";
      ctx.lineWidth = 24;
      ctx.stroke();
    }

    // Active target chime zone
    const active = state.sequence[state.sequenceIndex];
    if (active && state.mode === "playing") {
      const startA = rpmToAngle(active.rpm - state.targetWidth / 2);
      const endA = rpmToAngle(active.rpm + state.targetWidth / 2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius - 22, startA, endA);
      ctx.strokeStyle = active.color;
      ctx.lineWidth = 26;
      ctx.shadowColor = active.color;
      ctx.shadowBlur = 22;
      ctx.stroke();
      ctx.restore();
    }

    // Tick marks & RPM numbers
    for (let rpm = 0; rpm <= MAX_RPM; rpm += 250) {
      const a = rpmToAngle(rpm);
      const isMajor = rpm % 1000 === 0;
      const rInner = radius - (isMajor ? 44 : 32);
      const rOuter = radius - 14;

      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * rInner, y + Math.sin(a) * rInner);
      ctx.lineTo(x + Math.cos(a) * rOuter, y + Math.sin(a) * rOuter);
      ctx.strokeStyle = rpm >= 7000 ? "#e05a47" : isMajor ? "#f4d27a" : "rgba(248, 238, 216, 0.45)";
      ctx.lineWidth = isMajor ? 4 : 2;
      ctx.stroke();

      if (isMajor) {
        const tx = x + Math.cos(a) * (radius - 68);
        const ty = y + Math.sin(a) * (radius - 68);
        ctx.font = "bold 22px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = rpm >= 7000 ? "#f0725f" : "#f8eed8";
        ctx.fillText(String(rpm / 1000), tx, ty);
      }
    }

    // Center digital RPM readout
    ctx.font = "bold 36px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText(`${Math.round(state.rpm)}`, x, y + 86);
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(248, 238, 216, 0.65)";
    ctx.fillText("RPM", x, y + 108);

    // Tachometer needle
    const needleAngle = rpmToAngle(state.rpm);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(needleAngle);
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(-26, -7);
    ctx.lineTo(radius - 32, -2);
    ctx.lineTo(radius - 32, 2);
    ctx.lineTo(-26, 7);
    ctx.closePath();
    ctx.fillStyle = "#e84a36";
    ctx.fill();
    ctx.restore();

    // Center brass cap
    ctx.beginPath();
    ctx.arc(x, y, 24, 0, Math.PI * 2);
    ctx.fillStyle = "#d4a44a";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fillStyle = "#3b2216";
    ctx.fill();
  }

  // --- Reusable Mechanical Tachometer Drawing Functions ---
  function drawCoupledShafts() {
    const mech = state.mechanical;
    const fwA = mech.flywheelA;
    const fwB = mech.flywheelB;
    const cy = DIAL.y + 13;

    ctx.save();
    // Primary shaft rod linking Flywheel A to central controller
    const gradA = ctx.createLinearGradient(0, cy - 10, 0, cy + 10);
    gradA.addColorStop(0, "#4a2e16");
    gradA.addColorStop(0.45, "#f0c869");
    gradA.addColorStop(1, "#3d230e");
    ctx.fillStyle = gradA;
    ctx.fillRect(fwA.x, cy - 9, DIAL.x - fwA.x, 18);

    // Secondary counter-shaft linking central controller to Flywheel B
    const gradB = ctx.createLinearGradient(0, cy - 8, 0, cy + 8);
    gradB.addColorStop(0, "#422012");
    gradB.addColorStop(0.45, "#e08d58");
    gradB.addColorStop(1, "#30160b");
    ctx.fillStyle = gradB;
    ctx.fillRect(DIAL.x, cy - 7, fwB.x - DIAL.x, 14);

    // Animated collar marks showing shaft rotation speed
    const offsetA = ((mech.shaftAngle * 24) % 28 + 28) % 28;
    ctx.fillStyle = "rgba(38, 22, 10, 0.55)";
    for (let x = fwA.x + offsetA; x < DIAL.x - 180; x += 28) {
      ctx.fillRect(x, cy - 9, 4, 18);
    }

    const offsetB = ((mech.counterShaftAngle * 24) % 26 + 26) % 26;
    for (let x = DIAL.x + 180 + offsetB; x < fwB.x; x += 26) {
      ctx.fillRect(x, cy - 7, 4, 14);
    }
    ctx.restore();
  }

  function drawFlywheel(fw) {
    ctx.save();
    ctx.translate(fw.x, fw.y);

    // Outer brass/copper housing ring (flashes red in redline danger)
    const fwFlash = state.mechanical.isRedline && Math.sin(state.time * 24) > 0;
    ctx.beginPath();
    ctx.arc(0, 0, fw.r + 8, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(24, 14, 8, 0.85)";
    ctx.fill();
    ctx.lineWidth = fwFlash ? 6 : 4;
    ctx.strokeStyle = fwFlash ? "#ff4d38" : fw.color;
    ctx.stroke();

    // Rotating flywheel body
    ctx.save();
    ctx.rotate(fw.angle);

    // Weighted rim
    ctx.beginPath();
    ctx.arc(0, 0, fw.r, 0, Math.PI * 2);
    ctx.lineWidth = 14;
    ctx.strokeStyle = fw.color;
    ctx.stroke();

    // 6 radial spokes
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(248, 238, 216, 0.45)";
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * (fw.r - 8), Math.sin(a) * (fw.r - 8));
      ctx.stroke();
    }

    // Balance rivet dot
    ctx.beginPath();
    ctx.arc(fw.r - 2, 0, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#fff3cf";
    ctx.fill();
    ctx.restore();

    // Center hub cap
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = "#3b2216";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#f4d27a";
    ctx.stroke();

    // Live RPM badge below flywheel
    ctx.textAlign = "center";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText(fw.label, 0, fw.r + 28);
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = getStatusColor(Math.min(1, fw.rpm / (MAX_RPM * 0.78)));
    ctx.fillText(`${Math.round(fw.rpm)} RPM`, 0, fw.r + 45);

    ctx.restore();
  }

  function drawCentralController() {
    const cx = DIAL.x;
    const cy = DIAL.y + DIAL.radius + 36;
    ctx.save();
    ctx.fillStyle = "#3b2216";
    ctx.strokeStyle = "#d4a44a";
    ctx.lineWidth = 3;
    ctx.fillRect(cx - 56, cy - 16, 112, 32);
    ctx.strokeRect(cx - 56, cy - 16, 112, 32);

    ctx.textAlign = "center";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText("CONTROLLER", cx, cy + 4);
    ctx.restore();
  }

  function drawChimeBell() {
    const bx = DIAL.x + 112;
    const by = DIAL.y - DIAL.radius - 16;
    const swing = Math.sin(state.time * 32) * state.mechanical.chimeStrike * 0.28;

    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(swing);

    // Brass bell dome
    const bellGrad = ctx.createRadialGradient(-6, -6, 2, 0, 0, 22);
    bellGrad.addColorStop(0, "#fff0b3");
    bellGrad.addColorStop(0.6, "#d4a44a");
    bellGrad.addColorStop(1, "#6b4719");
    ctx.beginPath();
    ctx.arc(0, 0, 18, Math.PI, 0);
    ctx.lineTo(22, 16);
    ctx.lineTo(-22, 16);
    ctx.closePath();
    ctx.fillStyle = bellGrad;
    ctx.fill();
    ctx.strokeStyle = "#f4d27a";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Clapper
    ctx.beginPath();
    ctx.arc(0, 19, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#4d2c1b";
    ctx.fill();
    ctx.restore();
  }

  function drawHUD() {
    const levelCfg = LEVELS.find((l) => l.id === state.currentLevel) || LEVELS[0];
    const rpmRatio = Math.max(0, Math.min(1, state.rpm / MAX_RPM));
    const redlineColor = getStatusColor(rpmRatio);

    // Live derived mechanical variables
    const shaftSpeed = Math.round(state.mechanical.shaftRpm);
    const flywheelARpm = Math.round(state.mechanical.flywheelA.rpm);
    const flywheelBRpm = Math.round(state.mechanical.flywheelB.rpm);
    const frictionLoad = Math.min(1, rpmRatio * 0.75 + (state.currentLevel - 1) * 0.14);
    const frictionState = frictionLoad >= 0.85 ? "HIGH" : frictionLoad >= 0.58 ? "NORMAL" : "LOW";
    const frictionColor = getStatusColor(frictionLoad);
    const pendPulse = 0.5 + 0.5 * Math.sin(state.time * state.pendulums[0].freq);

    const waveProgress =
      ((state.wave - 1) + state.sequenceIndex / Math.max(1, state.sequence.length)) /
      Math.max(1, levelCfg.targetWaves);

    // --- Top-left: Level Name, Score, Shaft Speed & Flywheels ---
    ctx.fillStyle = "rgba(22, 13, 8, 0.84)";
    ctx.strokeStyle = "rgba(212, 164, 74, 0.58)";
    ctx.lineWidth = 2;
    ctx.fillRect(24, 20, 294, 160);
    ctx.strokeRect(24, 20, 294, 160);

    ctx.textAlign = "left";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText(`LVL ${levelCfg.id}: ${levelCfg.title.toUpperCase()}`, 38, 42);

    ctx.font = "bold 28px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText(`SCORE ${state.score}`, 38, 74);

    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = redlineColor;
    ctx.fillText(`SHAFT SPEED: ${shaftSpeed} RPM`, 38, 100);

    ctx.fillStyle = getStatusColor(Math.min(1, flywheelARpm / (MAX_RPM * 0.85)));
    ctx.fillText(`FLYWHEEL A: ${Math.max(0, flywheelARpm)} RPM`, 38, 122);

    ctx.fillStyle = getStatusColor(Math.min(1, flywheelBRpm / (MAX_RPM * 0.7)));
    ctx.fillText(`FLYWHEEL B: ${Math.max(0, flywheelBRpm)} RPM`, 38, 144);

    ctx.fillStyle = frictionColor;
    ctx.fillText(
      `ROOM: ${state.roomFrictionMode === "zero" ? "ZERO FRICTION" : "HIGH FRICTION"} [F]`,
      38,
      166
    );

    // --- Top-right: Spring Tension, Redline Meter, Pendulum Rhythm & Progress ---
    ctx.fillStyle = "rgba(22, 13, 8, 0.84)";
    ctx.strokeStyle = "rgba(212, 164, 74, 0.58)";
    ctx.lineWidth = 2;
    ctx.fillRect(962, 20, 294, 118);
    ctx.strokeRect(962, 20, 294, 118);

    // Redline Meter (flashes & displays grace countdown during danger)
    const flash = state.mechanical.isRedline && Math.sin(state.time * 22) > 0;
    const graceLeft = Math.max(0, state.mechanical.redlineMaxGrace - state.mechanical.redlineTimer);
    ctx.textAlign = "left";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = flash ? "#ff6b57" : "rgba(248, 238, 216, 0.78)";
    ctx.fillText(state.mechanical.isRedline ? `OVERREV! ${graceLeft.toFixed(1)}s` : "REDLINE METER", 978, 40);
    ctx.textAlign = "right";
    ctx.fillStyle = flash ? "#ff4d38" : redlineColor;
    ctx.fillText(rpmRatio >= 0.85 ? "BRAKE!" : rpmRatio >= 0.65 ? "WARNING" : "SAFE", 1240, 40);

    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(978, 48, 262, 12);
    ctx.fillStyle = flash ? "#ff3b28" : redlineColor;
    ctx.fillRect(978, 48, 262 * rpmRatio, 12);

    // Progress Bar
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(248, 238, 216, 0.78)";
    ctx.fillText(`PROGRESS  (W${state.wave}/${levelCfg.targetWaves})`, 978, 80);
    ctx.textAlign = "right";
    ctx.fillStyle = "#45c486";
    ctx.fillText(`${Math.round(Math.min(1, waveProgress) * 100)}%`, 1240, 80);

    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(978, 88, 262, 10);
    ctx.fillStyle = "#45c486";
    ctx.fillRect(978, 88, 262 * Math.min(1, waveProgress), 10);

    // Pendulum Rhythm indicator & Lives
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(248, 238, 216, 0.78)";
    ctx.fillText("RHYTHM", 978, 122);
    ctx.beginPath();
    ctx.arc(1050, 118, 5 + pendPulse * 4, 0, Math.PI * 2);
    ctx.fillStyle = pendPulse > 0.72 ? "#f4c542" : "#45c486";
    ctx.fill();

    ctx.textAlign = "right";
    ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = state.lives <= 1 ? "#d94a38" : "#f8eed8";
    ctx.fillText(`LIVES: ${"♥ ".repeat(Math.max(0, state.lives)).trim() || "—"}`, 1240, 122);

    // Pause & Restart buttons
    for (const btn of getHudButtons()) {
      const hovered = state.hoveredButton === btn.id;
      ctx.fillStyle = hovered ? "#5c3920" : "rgba(28, 17, 10, 0.9)";
      ctx.strokeStyle = hovered ? "#fae092" : "rgba(212, 164, 74, 0.65)";
      ctx.lineWidth = hovered ? 2.5 : 1.5;
      ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
      ctx.strokeRect(btn.x, btn.y, btn.w, btn.h);

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);
    }
    ctx.textBaseline = "alphabetic";

    // Sequence puzzle strip (bottom center)
    if (state.sequence.length > 0 && state.mode === "playing") {
      const boxW = 64;
      const gap = 12;
      const totalW = state.sequence.length * boxW + (state.sequence.length - 1) * gap;
      const startX = (LOGICAL_WIDTH - totalW) / 2;
      const y = 648;

      state.sequence.forEach((step, idx) => {
        const bx = startX + idx * (boxW + gap);
        const isCurrent = idx === state.sequenceIndex;
        ctx.fillStyle = step.done
          ? "rgba(69, 196, 134, 0.28)"
          : isCurrent
          ? "rgba(244, 210, 122, 0.22)"
          : "rgba(24, 15, 10, 0.72)";
        ctx.strokeStyle = step.done ? "#45c486" : isCurrent ? step.color : "rgba(212, 164, 74, 0.35)";
        ctx.lineWidth = isCurrent ? 3 : 2;
        ctx.fillRect(bx, y, boxW, 44);
        ctx.strokeRect(bx, y, boxW, 44);

        ctx.textAlign = "center";
        ctx.font = "bold 16px 'Trebuchet MS', sans-serif";
        ctx.fillStyle = step.done ? "#45c486" : "#f8eed8";
        ctx.fillText(step.done ? "✓" : `${(step.rpm / 1000).toFixed(1)}k`, bx + boxW / 2, y + 27);
      });
    }

    // Chime button (clickable plunger) on bottom right
    if (state.mode === "playing") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(1085, 590, 68, 0, Math.PI * 2);
      ctx.fillStyle = "#5c2c1a";
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#f4d27a";
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText("CHIME", 1085, 588);
      ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "rgba(248, 238, 216, 0.75)";
      ctx.fillText("ENTER / RIGHT-CLICK", 1085, 608);
      ctx.restore();

      // Level 1: 45s stability timer & beginner-friendly warning/stable indicator
      if (state.currentLevel === 1) {
        const timerRatio = Math.max(0, state.level1Timer / state.level1Duration);
        ctx.fillStyle = "rgba(28, 17, 10, 0.9)";
        ctx.strokeStyle = state.mechanical.isRedline
          ? "#ff4d38"
          : state.level1StableBanner > 0
          ? "#45c486"
          : "#f4d27a";
        ctx.lineWidth = 2;
        ctx.fillRect(420, 66, 440, 44);
        ctx.strokeRect(420, 66, 440, 44);

        ctx.textAlign = "center";
        ctx.font = "bold 16px 'Trebuchet MS', sans-serif";
        if (state.mechanical.isRedline) {
          ctx.fillStyle = "#ff6b57";
          ctx.fillText("WARNING! Hold SPACE or ← to brake!", LOGICAL_WIDTH / 2, 87);
        } else if (state.level1StableBanner > 0) {
          ctx.fillStyle = "#45c486";
          ctx.fillText("The clockwork is stable!", LOGICAL_WIDTH / 2, 87);
        } else {
          ctx.fillStyle = "#f4d27a";
          ctx.fillText(`KEEP BELOW REDLINE: ${state.level1Timer.toFixed(1)}s`, LOGICAL_WIDTH / 2, 87);
        }

        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(444, 96, 392, 7);
        ctx.fillStyle = state.mechanical.isRedline ? "#ff4d38" : "#45c486";
        ctx.fillRect(444, 96, 392 * (1 - timerRatio), 7);
      }

      // Level 4: 90s grand finale timer banner
      if (state.currentLevel === 4) {
        const timerRatio = Math.max(0, state.level4Timer / state.level4Duration);
        const isZero = state.roomFrictionMode === "zero";
        ctx.fillStyle = "rgba(38, 12, 12, 0.92)";
        ctx.strokeStyle = state.mechanical.isRedline ? "#ff4d38" : "#f4d27a";
        ctx.lineWidth = 2.5;
        ctx.fillRect(410, 20, 460, 46);
        ctx.strokeRect(410, 20, 460, 46);

        ctx.textAlign = "center";
        ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
        ctx.fillStyle = state.mechanical.isRedline ? "#ff6b57" : "#f4d27a";
        ctx.fillText(
          state.mechanical.isRedline
            ? `FINAL REDLINE! BRAKE NOW (${state.level4Timer.toFixed(1)}s)`
            : `THE FINAL RHYTHM • ${state.level4Timer.toFixed(1)}s (${isZero ? "ZERO" : "HIGH"} FRICTION)`,
          LOGICAL_WIDTH / 2,
          42
        );

        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(434, 52, 412, 7);
        ctx.fillStyle = state.mechanical.isRedline ? "#ff4d38" : "#f4d27a";
        ctx.fillRect(434, 52, 412 * (1 - timerRatio), 7);
      }

      // Level 3: 75s survival timer banner
      if (state.currentLevel === 3) {
        const timerRatio = Math.max(0, state.level3Timer / state.level3Duration);
        const isZero = state.roomFrictionMode === "zero";
        ctx.fillStyle = "rgba(22, 26, 38, 0.92)";
        ctx.strokeStyle = state.mechanical.isRedline ? "#ff4d38" : isZero ? "#5ec2f2" : "#f59d56";
        ctx.lineWidth = 2;
        ctx.fillRect(420, 20, 440, 46);
        ctx.strokeRect(420, 20, 440, 46);

        ctx.textAlign = "center";
        ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
        ctx.fillStyle = state.mechanical.isRedline ? "#ff6b57" : isZero ? "#5ec2f2" : "#f59d56";
        ctx.fillText(
          state.mechanical.isRedline
            ? `TRAP REDLINE! BRAKE NOW (${state.level3Timer.toFixed(1)}s)`
            : `THE CUCKOO'S TRAP • ${state.level3Timer.toFixed(1)}s (${isZero ? "ZERO" : "HIGH"} FRICTION)`,
          LOGICAL_WIDTH / 2,
          42
        );

        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(444, 52, 392, 7);
        ctx.fillStyle = state.mechanical.isRedline ? "#ff4d38" : isZero ? "#5ec2f2" : "#f59d56";
        ctx.fillRect(444, 52, 392 * (1 - timerRatio), 7);
      }

      // Level 2: 60s survival timer & chamber state banner
      if (state.currentLevel === 2) {
        const timerRatio = Math.max(0, state.level2Timer / state.level2Duration);
        const isZero = state.roomFrictionMode === "zero";
        ctx.fillStyle = "rgba(28, 17, 10, 0.9)";
        ctx.strokeStyle = state.mechanical.isRedline ? "#ff4d38" : isZero ? "#5ec2f2" : "#f59d56";
        ctx.lineWidth = 2;
        ctx.fillRect(420, 20, 440, 46);
        ctx.strokeRect(420, 20, 440, 46);

        ctx.textAlign = "center";
        ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
        ctx.fillStyle = state.mechanical.isRedline ? "#ff6b57" : isZero ? "#5ec2f2" : "#f59d56";
        ctx.fillText(
          state.mechanical.isRedline
            ? `REDLINE WARNING! BRAKE NOW (${state.level2Timer.toFixed(1)}s)`
            : `${isZero ? "ZERO FRICTION" : "HIGH FRICTION"} • ${state.level2Timer.toFixed(1)}s (next ${state.level2SwitchTimer.toFixed(0)}s)`,
          LOGICAL_WIDTH / 2,
          42
        );

        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(444, 52, 392, 7);
        ctx.fillStyle = state.mechanical.isRedline ? "#ff4d38" : isZero ? "#5ec2f2" : "#f59d56";
        ctx.fillRect(444, 52, 392 * (1 - timerRatio), 7);
      }

      // Level 1 interactive tutorial strip (top center)
      if (state.currentLevel === 1 && state.tutorialStep < 3) {
        const steps = [
          "TUTORIAL 1/3: Hold → / W / Click to accelerate above 1500 RPM",
          "TUTORIAL 2/3: Hold SPACE or ← to brake & slow both flywheels",
          "TUTORIAL 3/3: Sweep into the glowing zone & press ENTER / CHIME!",
        ];
        ctx.fillStyle = "rgba(28, 17, 10, 0.9)";
        ctx.strokeStyle = "#45c486";
        ctx.lineWidth = 2;
        ctx.fillRect(344, 20, 592, 38);
        ctx.strokeRect(344, 20, 592, 38);

        ctx.textAlign = "center";
        ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
        ctx.fillStyle = "#f4d27a";
        ctx.fillText(steps[state.tutorialStep], LOGICAL_WIDTH / 2, 44);
      }

      ctx.textAlign = "left";
      ctx.font = "14px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "rgba(248, 238, 216, 0.65)";
      ctx.fillText("→ / D / W: Increase Speed   •   ← / A / S: Decrease Speed", 32, 654);
      ctx.fillText("SPACE: Brake (Green Ring = Timing Bonus!)   •   ENTER: Chime", 32, 678);
    }
  }

  function drawMenuButton(btn) {
    const isHover = state.hoveredButton === btn.id;
    ctx.save();

    if (isHover) {
      ctx.shadowColor = btn.primary ? "rgba(244, 210, 122, 0.55)" : "rgba(212, 164, 74, 0.4)";
      ctx.shadowBlur = 18;
    }

    const grad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
    if (btn.primary) {
      grad.addColorStop(0, isHover ? "#a36529" : "#7d4b1e");
      grad.addColorStop(1, isHover ? "#613815" : "#42240d");
    } else {
      grad.addColorStop(0, isHover ? "#593822" : "#382113");
      grad.addColorStop(1, isHover ? "#2f1b0e" : "#1e1109");
    }

    ctx.fillStyle = grad;
    ctx.strokeStyle = isHover ? "#fae092" : btn.primary ? "#f4d27a" : "#b8893c";
    ctx.lineWidth = isHover ? 3 : 2;
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.strokeRect(btn.x, btn.y, btn.w, btn.h);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `bold ${btn.primary ? 24 : 20}px 'Trebuchet MS', sans-serif`;
    ctx.fillStyle = btn.id === "sound" && !audio.enabled ? "#e06c53" : isHover ? "#fff3cf" : "#f4d27a";
    ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 + 1);

    ctx.restore();
  }

  function drawWrappedText(text, x, y, maxWidth, lineHeight) {
    const words = text.split(" ");
    let line = "";
    let cy = y;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, x, cy);
        line = words[i];
        cy += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) ctx.fillText(line, x, cy);
  }

  function drawLevelCard(btn) {
    const lvl = LEVELS.find((l) => l.id === btn.levelId);
    if (!lvl) return;

    const unlocked = lvl.id <= state.progress.unlockedLevel;
    const completed = state.progress.completed.includes(lvl.id);
    const selected = state.selectedLevelId === lvl.id;
    const hovered = state.hoveredButton === btn.id;
    const lift = hovered && unlocked ? -5 : 0;

    ctx.save();
    ctx.translate(0, lift);

    if (selected && unlocked) {
      ctx.shadowColor = "rgba(244, 210, 122, 0.52)";
      ctx.shadowBlur = 22;
    } else if (hovered && unlocked) {
      ctx.shadowColor = "rgba(212, 164, 74, 0.35)";
      ctx.shadowBlur = 14;
    }

    const grad = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
    if (!unlocked) {
      grad.addColorStop(0, "rgba(28, 22, 18, 0.88)");
      grad.addColorStop(1, "rgba(16, 12, 9, 0.94)");
    } else if (selected) {
      grad.addColorStop(0, "rgba(92, 54, 24, 0.96)");
      grad.addColorStop(1, "rgba(42, 23, 10, 0.98)");
    } else {
      grad.addColorStop(0, "rgba(58, 34, 19, 0.94)");
      grad.addColorStop(1, "rgba(28, 16, 9, 0.96)");
    }

    ctx.fillStyle = grad;
    ctx.strokeStyle = !unlocked
      ? "rgba(140, 120, 96, 0.35)"
      : selected
      ? "#fae092"
      : hovered
      ? "#f4d27a"
      : "rgba(212, 164, 74, 0.55)";
    ctx.lineWidth = selected ? 3.5 : 2;
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.strokeRect(btn.x, btn.y, btn.w, btn.h);

    ctx.shadowBlur = 0;
    const cx = btn.x + btn.w / 2;

    // Level badge & difficulty pill
    ctx.textAlign = "center";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = completed ? "#45c486" : unlocked ? "#f4d27a" : "rgba(200, 185, 165, 0.55)";
    const statusText = completed ? `LEVEL ${lvl.id} • CLEARED` : unlocked ? `LEVEL ${lvl.id}` : `LEVEL ${lvl.id} • LOCKED`;
    ctx.fillText(statusText, cx, btn.y + 24);

    // Color-coded difficulty indicator badge
    ctx.fillStyle = unlocked ? lvl.diffColor : "rgba(150, 140, 128, 0.45)";
    ctx.fillRect(cx - 50, btn.y + 32, 100, 18);
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#160e09";
    ctx.fillText(lvl.difficulty, cx, btn.y + 45);

    // Title
    ctx.font = "bold 17px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = unlocked ? "#fff3d6" : "rgba(200, 185, 165, 0.55)";
    drawWrappedText(lvl.title, cx, btn.y + 74, btn.w - 26, 20);

    // Description
    ctx.font = "13px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = unlocked ? "rgba(248, 238, 216, 0.82)" : "rgba(180, 165, 145, 0.45)";
    drawWrappedText(lvl.description, cx, btn.y + 120, btn.w - 26, 17);

    // Footer hint
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = !unlocked
      ? "#d96b59"
      : selected
      ? "#45c486"
      : "rgba(244, 210, 122, 0.78)";
    ctx.fillText(
      !unlocked ? `Complete Level ${lvl.id - 1}` : selected ? "SELECTED" : "Click to Select",
      cx,
      btn.y + btn.h - 20
    );

    ctx.restore();
  }

  function drawMainMenu() {
    const cx = LOGICAL_WIDTH / 2;

    // Warm darkened scrim so rotating gears and swinging pendulums stay visible behind
    ctx.fillStyle = "rgba(12, 7, 4, 0.68)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Ornate framing panel (wider for the 4 level cards)
    const isLevels = state.menuPanel === "levels";
    const panelW = isLevels ? 1136 : 580;
    const panelH = 496;
    const panelX = cx - panelW / 2;
    const panelY = 122;
    ctx.fillStyle = "rgba(28, 17, 10, 0.86)";
    ctx.strokeStyle = "#d4a44a";
    ctx.lineWidth = 3;
    ctx.fillRect(panelX, panelY, panelW, panelH);
    ctx.strokeRect(panelX, panelY, panelW, panelH);

    // Subtle inner brass border
    ctx.strokeStyle = "rgba(244, 210, 122, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(panelX + 10, panelY + 10, panelW - 20, panelH - 20);

    // Title & subtitle
    ctx.textAlign = "center";
    ctx.font = "bold 46px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText(isLevels ? "SELECT LEVEL" : "CUCKOO TACHOMETER", cx, 208);

    ctx.font = "italic 20px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(248, 238, 216, 0.82)";
    ctx.fillText(
      isLevels
        ? "Progress is saved automatically — unlock new challenges as you clear levels"
        : "Precision Clockwork Action Puzzle",
      cx,
      246
    );

    // Decorative divider line
    ctx.strokeStyle = "rgba(212, 164, 74, 0.5)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - (isLevels ? 440 : 190), 272);
    ctx.lineTo(cx + (isLevels ? 440 : 190), 272);
    ctx.stroke();

    if (state.menuPanel === "howto") {
      ctx.font = "bold 24px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#45c486";
      ctx.fillText("HOW TO PLAY", cx, 326);

      ctx.font = "18px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f8eed8";
      const lines = [
        "1. Watch the glowing Chime Zone on the dial.",
        "2. Rev the needle to match the target RPM.",
        "3. Release the cuckoo inside the zone to score!",
        "4. Complete each wave sequence before time runs out.",
        "5. Avoid red jammed hazard wedges on higher levels.",
      ];
      lines.forEach((line, i) => ctx.fillText(line, cx, 368 + i * 32));
    } else if (state.menuPanel === "controls") {
      ctx.font = "bold 24px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#5ec2f2";
      ctx.fillText("CONTROLS", cx, 326);

      ctx.font = "18px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f8eed8";
      const lines = [
        "RIGHT ARROW / D / W / Click  —  Increase Speed",
        "LEFT ARROW / A / S  —  Decrease Speed",
        "SPACEBAR  —  Brake (+Bonus on Green Pendulum Ring!)",
        "ENTER / SHIFT / E / Right-Click  —  Chime Cuckoo",
        "P / ESC  —  Pause   •   M  —  Toggle Sound",
      ];
      lines.forEach((line, i) => ctx.fillText(line, cx, 368 + i * 32));
    } else if (state.menuPanel === "main" && state.highScore > 0) {
      ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#45c486";
      ctx.fillText(`HIGH SCORE: ${state.highScore}`, cx, 300);
    }

    for (const btn of getMenuButtons()) {
      if (btn.isCard) drawLevelCard(btn);
      else drawMenuButton(btn);
    }
  }

  function drawOverlayBanner(title, subtitle, buttonText) {
    ctx.fillStyle = "rgba(12, 8, 6, 0.72)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    ctx.textAlign = "center";
    ctx.font = "bold 62px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText(title, LOGICAL_WIDTH / 2, 270);

    ctx.font = "22px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(248, 238, 216, 0.88)";
    ctx.fillText(subtitle, LOGICAL_WIDTH / 2, 326);

    ctx.fillStyle = "#4d2c1b";
    ctx.strokeStyle = "#f4d27a";
    ctx.lineWidth = 3;
    ctx.fillRect(LOGICAL_WIDTH / 2 - 140, 385, 280, 62);
    ctx.strokeRect(LOGICAL_WIDTH / 2 - 140, 385, 280, 62);

    ctx.font = "bold 24px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText(buttonText, LOGICAL_WIDTH / 2, 424);

    if (state.highScore > 0) {
      ctx.font = "18px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#45c486";
      ctx.fillText(`HIGH SCORE: ${state.highScore}`, LOGICAL_WIDTH / 2, 488);
    }
  }

  // --- Level 3 Distinct Environment: The Cuckoo's Trap ---
  function drawLevel3TrapEnvironment() {
    ctx.save();

    // Cooler twilight-bronze atmospheric shift so Level 3 feels visually distinct
    ctx.fillStyle = "rgba(28, 34, 52, 0.42)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Elevated mechanical pathways / riveted iron catwalks
    const drawPathway = (x, y, w) => {
      ctx.fillStyle = "#26232b";
      ctx.fillRect(x, y, w, 14);
      ctx.fillStyle = "#8a6732";
      ctx.fillRect(x, y, w, 3);
      ctx.strokeStyle = "rgba(212, 164, 74, 0.4)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, 14);
      for (let rx = x + 16; rx < x + w - 8; rx += 28) {
        ctx.fillStyle = "#d4a44a";
        ctx.beginPath();
        ctx.arc(rx, y + 8, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    drawPathway(84, 248, 280);
    drawPathway(916, 248, 280);

    // Vintage clockmaker's attic chairs silhouetted near both sides
    const drawChair = (cx, by, flip) => {
      ctx.save();
      ctx.translate(cx, by);
      ctx.scale(flip ? -1 : 1, 1);
      ctx.fillStyle = "rgba(38, 22, 14, 0.9)";
      ctx.strokeStyle = "rgba(212, 164, 74, 0.28)";
      ctx.lineWidth = 2;
      // Backrest & spindles
      ctx.fillRect(-30, -96, 10, 96);
      ctx.fillRect(-20, -88, 34, 12);
      // Seat
      ctx.fillRect(-32, -42, 58, 10);
      // Front leg
      ctx.fillRect(14, -32, 9, 32);
      ctx.strokeRect(-32, -42, 58, 10);
      ctx.restore();
    };
    drawChair(118, 628, false);
    drawChair(1162, 628, true);

    // Suspended unsynchronized cuckoo counterweights with warning indicators & route-blocking states
    const weights = [
      { x: 220, baseY: 220, amp: 76, freq: 1.05, phase: 0.0, label: "W1" },
      { x: 430, baseY: 185, amp: 68, freq: 1.62, phase: 1.9, label: "W2" },
      { x: 850, baseY: 190, amp: 72, freq: 1.28, phase: 3.3, label: "W3" },
      { x: 1060, baseY: 215, amp: 80, freq: 0.89, phase: 4.7, label: "W4" },
    ];
    let anyBlocked = false;
    for (const w of weights) {
      const wave = Math.sin(state.time * w.freq + w.phase);
      const wy = w.baseY + wave * w.amp;
      const isBlocking = wave > 0.65;
      const isWarning = wave > 0.35 && !isBlocking;
      if (isBlocking) anyBlocked = true;

      // Vertical danger route track behind weight
      if (isWarning || isBlocking) {
        ctx.fillStyle = isBlocking ? "rgba(217, 74, 56, 0.2)" : "rgba(244, 197, 66, 0.14)";
        ctx.fillRect(w.x - 18, 96, 36, 260);
      }

      // Hanging chain
      ctx.strokeStyle = isBlocking ? "#ff6b57" : isWarning ? "#f4c542" : "rgba(195, 160, 95, 0.7)";
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(w.x, 96);
      ctx.lineTo(w.x, wy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Brass pinecone/cylinder weight
      const wg = ctx.createLinearGradient(w.x - 14, wy, w.x + 14, wy);
      wg.addColorStop(0, isBlocking ? "#6e1b12" : "#5e3e16");
      wg.addColorStop(0.5, isBlocking ? "#ff7961" : "#f0c869");
      wg.addColorStop(1, isBlocking ? "#4d120c" : "#4a2e10");
      ctx.fillStyle = wg;
      ctx.fillRect(w.x - 13, wy, 26, 44);
      ctx.strokeStyle = isBlocking ? "#ff4d38" : isWarning ? "#f4c542" : "#f4d27a";
      ctx.lineWidth = isBlocking || isWarning ? 2.5 : 1.5;
      ctx.strokeRect(w.x - 13, wy, 26, 44);

      // Weight pointed cap
      ctx.beginPath();
      ctx.moveTo(w.x - 13, wy + 44);
      ctx.lineTo(w.x + 13, wy + 44);
      ctx.lineTo(w.x, wy + 56);
      ctx.closePath();
      ctx.fill();

      // Clear timing indicator above weight
      ctx.textAlign = "center";
      ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = isBlocking ? "#ff6b57" : isWarning ? "#f4c542" : "#45c486";
      ctx.fillText(isBlocking ? "BLOCKED" : isWarning ? "WAIT!" : "CLEAR", w.x, 114);
    }

    if (anyBlocked && state.mode === "playing") {
      ctx.textAlign = "center";
      ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4c542";
      ctx.fillText("ROUTE BLOCKED — BRAKE [SPACE] OR SWITCH FRICTION [F]", LOGICAL_WIDTH / 2, 134);
    }

    ctx.restore();
  }

  // --- Level 4 Grand Final Arena: The Final Rhythm ---
  function drawLevel4FinalArena() {
    ctx.save();

    // Dramatic crimson-amber twilight backdrop
    const grad = ctx.createRadialGradient(DIAL.x, DIAL.y - 40, 80, DIAL.x, DIAL.y, 760);
    grad.addColorStop(0, "rgba(255, 198, 92, 0.22)");
    grad.addColorStop(0.55, "rgba(74, 22, 16, 0.34)");
    grad.addColorStop(1, "rgba(18, 6, 6, 0.56)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Massive rotating cathedral brass gears framing the arena
    const drawMassiveGear = (gx, gy, gr, teeth, speed) => {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(state.time * speed);
      ctx.fillStyle = "rgba(176, 122, 38, 0.24)";
      ctx.strokeStyle = "rgba(244, 210, 122, 0.34)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < teeth; i++) {
        const a0 = (i / teeth) * Math.PI * 2;
        const a1 = ((i + 0.32) / teeth) * Math.PI * 2;
        const a2 = ((i + 0.52) / teeth) * Math.PI * 2;
        const a3 = ((i + 0.84) / teeth) * Math.PI * 2;
        const rIn = gr * 0.88;
        if (i === 0) ctx.moveTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
        else ctx.lineTo(Math.cos(a0) * rIn, Math.sin(a0) * rIn);
        ctx.lineTo(Math.cos(a1) * gr, Math.sin(a1) * gr);
        ctx.lineTo(Math.cos(a2) * gr, Math.sin(a2) * gr);
        ctx.lineTo(Math.cos(a3) * rIn, Math.sin(a3) * rIn);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    drawMassiveGear(120, 390, 260, 20, 0.24);
    drawMassiveGear(1160, 390, 260, 20, -0.24);

    // Sweeping dramatic golden spotlights
    const sweep = Math.sin(state.time * 0.7) * 180;
    const beam = ctx.createLinearGradient(DIAL.x, 0, DIAL.x + sweep, 720);
    beam.addColorStop(0, "rgba(255, 224, 130, 0.18)");
    beam.addColorStop(1, "rgba(255, 180, 70, 0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(DIAL.x - 90, 0);
    ctx.lineTo(DIAL.x + 90, 0);
    ctx.lineTo(DIAL.x + sweep + 260, 720);
    ctx.lineTo(DIAL.x + sweep - 260, 720);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Reuse moving cuckoo weights & pathways inside the final arena
    drawLevel3TrapEnvironment();
  }

  // --- Draw Function ---
  function draw() {
    ctx.save();

    if (state.shakeTime > 0) {
      const dx = (Math.random() - 0.5) * 2 * state.shakeIntensity;
      const dy = (Math.random() - 0.5) * 2 * state.shakeIntensity;
      ctx.translate(dx, dy);
    }

    // Cached vintage clockmaker attic environment
    ctx.drawImage(atticBackdrop, 0, 0);

    // Distinct Level 3 trap atmosphere: twilight tint, weights, chains, chairs & pathways
    if (state.currentLevel === 3 && state.mode !== "menu") {
      drawLevel3TrapEnvironment();
    } else if (state.currentLevel === 4 && state.mode !== "menu") {
      drawLevel4FinalArena();
    }

    // Swinging antique brass pendulums behind the tachometer
    for (const p of state.pendulums) {
      drawPendulum(p);
    }

    // Interlocking brass & copper gears
    for (const g of state.gears) {
      drawGear(g);
    }

    // Warm golden sunbeams, dust motes & vignette
    drawWarmLighting();

    // Coupled shafts, flywheels, central controller & chime bell
    drawCoupledShafts();
    drawFlywheel(state.mechanical.flywheelA);
    drawFlywheel(state.mechanical.flywheelB);

    // Main tachometer dial
    drawDial();
    drawCentralController();
    drawChimeBell();

    // Particles
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating score texts
    for (const t of state.floatingTexts) {
      const alpha = Math.max(0, t.life / t.maxLife);
      ctx.globalAlpha = alpha;
      ctx.font = "bold 28px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    drawHUD();

    if (state.mode === "menu") {
      drawMainMenu();
    } else if (state.mode === "paused") {
      const cx = LOGICAL_WIDTH / 2;
      ctx.fillStyle = "rgba(12, 8, 6, 0.76)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      ctx.fillStyle = "rgba(28, 17, 10, 0.94)";
      ctx.strokeStyle = "#f4d27a";
      ctx.lineWidth = 3;
      ctx.fillRect(cx - 210, 210, 420, 348);
      ctx.strokeRect(cx - 210, 210, 420, 348);

      ctx.textAlign = "center";
      ctx.font = "bold 40px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText("PAUSED", cx, 268);

      const pBtns = [
        { label: "RESUME (P)", y: 300 },
        { label: "RESTART LEVEL", y: 360 },
        { label: `SOUND: ${audio.enabled ? `ON (${Math.round(audio.volume * 100)}%)` : "MUTED"}`, y: 420 },
        { label: "MAIN MENU", y: 480 },
      ];
      pBtns.forEach((b) => {
        ctx.fillStyle = "#4d2c1b";
        ctx.strokeStyle = "#d4a44a";
        ctx.lineWidth = 2;
        ctx.fillRect(cx - 150, b.y, 300, 46);
        ctx.strokeRect(cx - 150, b.y, 300, 46);
        ctx.font = "bold 18px 'Trebuchet MS', sans-serif";
        ctx.fillStyle = "#f4d27a";
        ctx.fillText(b.label, cx, b.y + 30);
      });
    } else if (state.mode === "victory" && state.currentLevel === 4) {
      const cx = LOGICAL_WIDTH / 2;
      ctx.fillStyle = "rgba(10, 6, 4, 0.84)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      // Dramatic rotating golden clockwork halo
      ctx.save();
      ctx.translate(cx, 360);
      ctx.rotate(state.time * 0.25);
      ctx.strokeStyle = "rgba(244, 210, 122, 0.22)";
      ctx.lineWidth = 4;
      ctx.setLineDash([18, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, 310, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.fillStyle = "rgba(30, 16, 10, 0.96)";
      ctx.strokeStyle = "#f4d27a";
      ctx.lineWidth = 4;
      ctx.fillRect(cx - 340, 118, 680, 474);
      ctx.strokeRect(cx - 340, 118, 680, 474);

      ctx.textAlign = "center";
      ctx.font = "bold 40px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText("FINAL RHYTHM RESTORED!", cx, 178);

      ctx.font = "bold 16px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#45c486";
      ctx.fillText("GAME COMPLETED  •  ALL 4 CLOCKWORK LEVELS MASTERED", cx, 210);

      // Stars
      ctx.font = "bold 46px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText(("★ ".repeat(state.lastEarnedStars) + "☆ ".repeat(3 - state.lastEarnedStars)).trim(), cx, 264);

      // Completed levels checklist
      ctx.font = "bold 16px 'Trebuchet MS', sans-serif";
      LEVELS.forEach((l, i) => {
        const s = (state.progress.stars && state.progress.stars[l.id]) || 0;
        ctx.fillStyle = state.progress.completed.includes(l.id) ? "#45c486" : "#f8eed8";
        ctx.fillText(`✓  ${l.id}. ${l.title}   (${"★".repeat(Math.max(1, s))})`, cx, 312 + i * 28);
      });

      // Stats strip
      ctx.font = "bold 19px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText(`SURVIVED: ${state.level4Duration.toFixed(1)}s   •   MAX RPM: ${state.maxRpmReached}   •   SCORE: ${state.score}`, cx, 466);

      // REPLAY & MAIN MENU buttons
      ctx.fillStyle = "#5c3416";
      ctx.strokeStyle = "#f4d27a";
      ctx.lineWidth = 2.5;
      ctx.fillRect(cx - 220, 518, 210, 52);
      ctx.strokeRect(cx - 220, 518, 210, 52);
      ctx.fillRect(cx + 10, 518, 210, 52);
      ctx.strokeRect(cx + 10, 518, 210, 52);

      ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText("REPLAY", cx - 115, 551);
      ctx.fillText("MAIN MENU", cx + 115, 551);
    } else if (state.mode === "victory") {
      const lvl = LEVELS.find((l) => l.id === state.currentLevel) || LEVELS[0];
      const nextId = Math.min(LEVELS.length, state.currentLevel + 1);
      const starsStr = "★ ".repeat(state.lastEarnedStars) + "☆ ".repeat(3 - state.lastEarnedStars);

      ctx.fillStyle = "rgba(12, 8, 6, 0.78)";
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

      const cx = LOGICAL_WIDTH / 2;
      ctx.fillStyle = "rgba(32, 19, 11, 0.96)";
      ctx.strokeStyle = "#f4d27a";
      ctx.lineWidth = 3;
      ctx.fillRect(cx - 280, 170, 560, 360);
      ctx.strokeRect(cx - 280, 170, 560, 360);

      ctx.textAlign = "center";
      ctx.font = "bold 40px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText(`LEVEL ${lvl.id} COMPLETE!`, cx, 236);

      ctx.font = "bold 19px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "rgba(248, 238, 216, 0.9)";
      ctx.fillText(lvl.title, cx, 272);

      // Stars display
      ctx.font = "bold 56px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText(starsStr.trim(), cx, 344);

      ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#45c486";
      ctx.fillText(`SCORE: ${state.score}`, cx, 388);

      ctx.font = "16px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "rgba(248, 238, 216, 0.8)";
      ctx.fillText(
        lvl.id === 2
          ? "The Friction Chamber is Mastered! Level 3 Unlocked!"
          : lvl.id === 3
          ? "The Cuckoo's Trap is Defeated! Level 4 Unlocked!"
          : lvl.id < LEVELS.length
          ? `Level ${nextId} (${LEVELS[nextId - 1].title}) Unlocked!`
          : "All 4 Clockwork Levels Mastered!",
        cx,
        422
      );

      // Action button
      ctx.fillStyle = "#4d2c1b";
      ctx.strokeStyle = "#f4d27a";
      ctx.lineWidth = 3;
      ctx.fillRect(cx - 150, 446, 300, 56);
      ctx.strokeRect(cx - 150, 446, 300, 56);
      ctx.font = "bold 21px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#f4d27a";
      ctx.fillText(lvl.id < LEVELS.length ? `PLAY LEVEL ${nextId}` : "PLAY AGAIN", cx, 481);
    } else if (state.mode === "gameover") {
      drawOverlayBanner(
        "CLOCK STOPPED",
        `Final Score: ${state.score}   •   Wave Reached: ${state.wave}`,
        "PLAY AGAIN"
      );
    }

    ctx.restore();
  }

  // --- Main Loop using requestAnimationFrame ---
  let lastTime = performance.now();
  function gameLoop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    update(dt);
    draw();
    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);
})();
