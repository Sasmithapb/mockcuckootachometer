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

  // --- Audio Engine (procedural Web Audio SFX) ---
  const audio = {
    ctx: null,
    enabled: true,
    unlock() {
      if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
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
      { x: 185, y: 175, r: 92, teeth: 14, speed: 0.45, angle: 0 },
      { x: 280, y: 290, r: 54, teeth: 9, speed: -0.78, angle: 0.3 },
      { x: 1095, y: 195, r: 104, teeth: 16, speed: -0.36, angle: 0.1 },
      { x: 1005, y: 335, r: 62, teeth: 10, speed: 0.62, angle: 0.5 },
      { x: 155, y: 560, r: 74, teeth: 12, speed: -0.5, angle: 0.2 },
      { x: 1125, y: 545, r: 80, teeth: 12, speed: 0.42, angle: 0.4 },
    ],
    hitFeedback: null, // { text, color, timer }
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

  function generateWaveSequence() {
    const count = Math.min(3 + Math.floor((state.wave - 1) / 2), 6);
    const width = Math.max(360, 740 - (state.wave - 1) * 45);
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

    // Add redline/hazard wedges starting at wave 2
    state.hazardZones = [];
    const hazardCount = Math.min(Math.floor(state.wave / 2), 2);
    for (let i = 0; i < hazardCount; i++) {
      const target = state.sequence[i];
      const hzRpm = target ? (target.rpm > 4500 ? target.rpm - 1700 : target.rpm + 1700) : 6500;
      state.hazardZones.push({
        start: Math.max(500, hzRpm - 280),
        end: Math.min(7700, hzRpm + 280),
      });
    }

    state.maxSpringTime = Math.max(18, 30 - (state.wave - 1) * 1.2);
    state.springTime = state.maxSpringTime;
  }

  function startGame() {
    audio.unlock();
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
      state.springTime = Math.min(state.maxSpringTime, state.springTime + 2.8);

      const angle = rpmToAngle(state.rpm);
      const px = DIAL.x + Math.cos(angle) * (DIAL.radius - 28);
      const py = DIAL.y + Math.sin(angle) * (DIAL.radius - 28);
      spawnParticles(px, py, isPerfect ? "#f4d27a" : current.color, isPerfect ? 26 : 16);
      spawnFloatingText(px, py - 18, `+${points}`, isPerfect ? "#f4d27a" : "#45c486");
      audio.playCuckoo(state.combo);

      if (state.sequenceIndex >= state.sequence.length) {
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

    if (state.mode === "gameover" && (e.code === "Space" || e.code === "Enter" || e.code === "KeyR")) {
      startGame();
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

    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      if (!e.repeat) {
        audio.unlock();
        if (state.mode === "playing" && e.code === "Space") {
          state.throttleHeld = true;
        } else {
          state.throttleHeld = true;
        }
      }
    }

    if (e.code === "ArrowDown" || e.code === "KeyS") {
      state.brakeHeld = true;
    }

    if ((e.code === "Enter" || e.code === "ShiftLeft" || e.code === "ShiftRight" || e.code === "KeyE") && !e.repeat) {
      attemptChime();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
      state.throttleHeld = false;
    }
    if (e.code === "ArrowDown" || e.code === "KeyS") {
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

  canvas.addEventListener("mousedown", (e) => {
    audio.unlock();
    const pt = getCanvasPoint(e.clientX, e.clientY);

    if (state.mode === "menu" || state.mode === "gameover") {
      startGame();
      return;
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

  // --- Update Function ---
  function update(dt) {
    state.time += dt;

    // Background gears always gently rotate
    for (const g of state.gears) {
      const speedMult = state.mode === "playing" ? 0.6 + (state.rpm / MAX_RPM) * 2.2 : 0.45;
      g.angle += g.speed * speedMult * dt;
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

    // Countdown spring tension timer
    state.springTime -= dt;
    if (state.springTime <= 0) {
      state.springTime = 0;
      state.mode = "gameover";
      audio.playMiss();
    }
  }

  // --- Drawing Helpers ---
  function drawGear(g) {
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);

    ctx.fillStyle = "rgba(116, 80, 34, 0.28)";
    ctx.strokeStyle = "rgba(212, 164, 74, 0.25)";
    ctx.lineWidth = 3;

    ctx.beginPath();
    for (let i = 0; i < g.teeth; i++) {
      const a0 = (i / g.teeth) * Math.PI * 2;
      const a1 = ((i + 0.35) / g.teeth) * Math.PI * 2;
      const a2 = ((i + 0.5) / g.teeth) * Math.PI * 2;
      const a3 = ((i + 0.85) / g.teeth) * Math.PI * 2;
      const rIn = g.r * 0.86;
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

    ctx.beginPath();
    ctx.arc(0, 0, g.r * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(24, 16, 10, 0.7)";
    ctx.fill();
    ctx.stroke();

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

  function drawHUD() {
    // Top-left score & wave card
    ctx.fillStyle = "rgba(24, 15, 10, 0.78)";
    ctx.strokeStyle = "rgba(212, 164, 74, 0.55)";
    ctx.lineWidth = 2;
    ctx.fillRect(28, 24, 245, 108);
    ctx.strokeRect(28, 24, 245, 108);

    ctx.textAlign = "left";
    ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(248, 238, 216, 0.72)";
    ctx.fillText("SCORE", 46, 52);
    ctx.font = "bold 34px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f4d27a";
    ctx.fillText(String(state.score), 46, 86);
    ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#45c486";
    ctx.fillText(`WAVE ${state.wave}   COMBO x${Math.max(1, state.combo)}`, 46, 114);

    // Top-right lives & timer
    ctx.fillStyle = "rgba(24, 15, 10, 0.78)";
    ctx.fillRect(1007, 24, 245, 108);
    ctx.strokeRect(1007, 24, 245, 108);

    ctx.textAlign = "right";
    ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(248, 238, 216, 0.72)";
    ctx.fillText("SPRING TENSION", 1234, 52);

    // Timer bar
    const ratio = Math.max(0, state.springTime / state.maxSpringTime);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(1026, 64, 208, 16);
    ctx.fillStyle = ratio < 0.28 ? "#d94a38" : ratio < 0.55 ? "#f4d27a" : "#45c486";
    ctx.fillRect(1026, 64, 208 * ratio, 16);

    ctx.font = "bold 16px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#f8eed8";
    ctx.fillText(`LIVES: ${"♥ ".repeat(Math.max(0, state.lives)).trim() || "—"}`, 1234, 112);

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

      // Controls hint (bottom left)
      ctx.textAlign = "left";
      ctx.font = "14px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "rgba(248, 238, 216, 0.65)";
      ctx.fillText("HOLD W / UP / SPACE / CLICK: Rev Throttle", 32, 654);
      ctx.fillText("S / DOWN: Brake   •   P: Pause   •   M: Mute", 32, 678);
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

  // --- Draw Function ---
  function draw() {
    ctx.save();

    if (state.shakeTime > 0) {
      const dx = (Math.random() - 0.5) * 2 * state.shakeIntensity;
      const dy = (Math.random() - 0.5) * 2 * state.shakeIntensity;
      ctx.translate(dx, dy);
    }

    // Background workshop gradient
    const bgGrad = ctx.createRadialGradient(DIAL.x, DIAL.y, 120, DIAL.x, DIAL.y, 820);
    bgGrad.addColorStop(0, "#332217");
    bgGrad.addColorStop(0.55, "#1b120c");
    bgGrad.addColorStop(1, "#0d0805");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle decorative background gears
    for (const g of state.gears) {
      drawGear(g);
    }

    // Main tachometer dial
    drawDial();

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
      drawOverlayBanner(
        "CUCKOO TACHOMETER",
        "Rev the needle into the glowing chime zone & release the cuckoo!",
        "CLICK OR PRESS ENTER"
      );
    } else if (state.mode === "paused") {
      drawOverlayBanner("PAUSED", "Press P or Esc to resume winding", "RESUME (P)");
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
