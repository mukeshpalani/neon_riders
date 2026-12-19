/* ============================================================
   NEON RIDERS — 1–3 player local co-op & duels
   Canvas 2D · no dependencies · synthesized audio
   ============================================================ */
(() => {
  'use strict';

  // ---------- constants ----------
  const TAU = Math.PI * 2;
  const ARENA = { w: 2400, h: 1600, cx: 1200, cy: 800 };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const angleTo = (x1, y1, x2, y2) => Math.atan2(y2 - y1, x2 - x1);
  const angleDelta = (a, b) => ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  const turnToward = (a, b, maxStep) => a + clamp(angleDelta(a, b), -maxStep, maxStep);
  const pad2 = (n) => String(Math.max(0, Math.floor(n))).padStart(2, '0');
  const scoreFmt = (n) => String(Math.max(0, Math.floor(n))).padStart(6, '0');

  function mulberry32(seed) {
    return function () {
      seed |= 0;
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function loadBest() {
    try { return Number(localStorage.getItem('neonRidersBest') || 0) || 0; }
    catch (_) { return 0; }
  }
  function saveBest(v) {
    try { localStorage.setItem('neonRidersBest', String(Math.floor(v))); } catch (_) {}
  }

  // ---------- riders ----------
  const RIDERS = [
    {
      name: 'VECTOR',
      color: '#45f5ff',
      rgb: '69,245,255',
      drive: ['W', 'A', 'S', 'D'],
      fire: 'SPACE',
      boost: 'SHIFT',
      keys: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', fire: 'Space', boost: 'ShiftLeft' }
    },
    {
      name: 'EMBER',
      color: '#ff3d9e',
      rgb: '255,61,158',
      drive: ['↑', '←', '↓', '→'],
      fire: 'ENTER',
      boost: 'R-SHIFT',
      keys: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', fire: 'Enter', boost: 'ShiftRight' }
    },
    {
      name: 'VOLT',
      color: '#c8ff45',
      rgb: '200,255,69',
      drive: ['I', 'J', 'K', 'L'],
      fire: 'O',
      boost: 'P',
      keys: { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL', fire: 'KeyO', boost: 'KeyP' }
    }
  ];

  // The five playable modes shown one at a time by the menu switcher.
  const MODES = [
    {
      id: 'coop3', title: '3-PLAYER CO-OP', badge: 'LOCAL',
      desc: 'Three riders share one screen. <b>P1</b> drives WASD, <b>P2</b> arrows, <b>P3</b> IJKL. Revive downed teammates and survive the waves together.',
      start: () => startGame('coop', { squadSize: 3 })
    },
    {
      id: 'coop2', title: '2-PLAYER CO-OP', badge: 'LOCAL',
      desc: 'A two-rider local squad. <b>P1</b> on WASD, <b>P2</b> on arrows. Park close to revive your partner and push deeper into the waves.',
      start: () => startGame('coop', { squadSize: 2 })
    },
    {
      id: 'team', title: '2 PLAYERS VS CPU', badge: 'ONLINE',
      desc: 'Two riders on separate devices team up against a CPU rival. <b>Host</b> is P1, <b>guest</b> is P2. First side to <b>5 takedowns</b> wins the 2v1 duel.',
      online: true, duelType: 'team'
    },
    {
      id: 'duel', title: '1V1 ONLINE', badge: 'ONLINE',
      desc: 'Head-to-head across the internet. Host creates a room code, rival joins. <b>First to 5 takedowns</b> takes the duel.',
      online: true, duelType: 'local'
    },
    {
      id: 'cpu', title: '1V CPU', badge: 'LOCAL',
      desc: 'Solo driver against the CPU rival. Hold fire to <b>auto-aim</b>, dodge incoming shots and be first to <b>5 takedowns</b>.',
      start: () => startGame('duel', { duelType: 'cpu' })
    }
  ];
  let modeIndex = 0;

  const ENEMY_TYPES = {
    buggy:  { hp: 30,  speed: 232, accel: 480, radius: 18, contact: 12, score: 65,  color: '#ff5a3c', drop: .10 },
    gunner: { hp: 52,  speed: 165, accel: 300, radius: 20, contact: 10, score: 105, color: '#ff9d3d', drop: .16 },
    tank:   { hp: 155, speed: 108, accel: 210, radius: 29, contact: 22, score: 220, color: '#ff3c65', drop: .34 },
    boss:   { hp: 900, speed: 88,  accel: 170, radius: 55, contact: 30, score: 1200, color: '#e26bff', drop: 1 }
  };

  // ---------- dom ----------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const mini = document.getElementById('minimap');
  const mctx = mini.getContext('2d');
  const $ = (id) => document.getElementById(id);

  const ui = {
    hud: $('hud'),
    menu: $('menu'),
    pause: $('pause'),
    gameover: $('gameover'),
    roster: $('roster'),
    playerHud: $('player-hud'),
    waveNum: $('wave-num'),
    waveFill: $('wave-fill'),
    waveSub: $('wave-sub'),
    score: $('score-num'),
    best: $('best-num'),
    menuBest: $('menu-best'),
    squad: $('squad-state'),
    threat: $('threat'),
    banner: $('banner'),
    bannerKicker: $('banner-kicker'),
    bannerTitle: $('banner-title'),
    bannerSub: $('banner-sub'),
    hint: $('hint'),
    toast: $('toast'),
    soundToggle: $('sound-toggle'),
    modePrev: $('mode-prev'),
    modeNext: $('mode-next'),
    modeStage: $('mode-stage'),
    modeCount: $('mode-count'),
    modeBadge: $('mode-badge'),
    modeTitle: $('mode-title'),
    modeDesc: $('mode-desc'),
    modeDots: $('mode-dots'),
    localAction: $('mode-action-local'),
    onlineAction: $('mode-action-online'),
    modeGo: $('mode-go'),
    onlineHost: $('online-host'),
    roomCode: $('room-code'),
    onlineJoin: $('online-join'),
    roomStatus: $('room-status'),
    squadLabel: $('squad-label'),
    waveLabel: $('wave-label'),
    scoreLabel: $('score-label'),
    bestLabel: $('best-label'),
    pauseRestart: $('pause-restart'),
    redeployBtn: $('redeploy-btn'),
    goKicker: $('go-kicker'),
    goTitle: $('go-title'),
    goK1: $('go-k1'),
    goK2: $('go-k2'),
    goK3: $('go-k3'),
    goWave: $('go-wave'),
    goScore: $('go-score'),
    goKills: $('go-kills'),
    goCopy: $('gameover-copy'),
    goMicro: $('go-micro')
  };

  let W = window.innerWidth;
  let H = window.innerHeight;
  let DPR = 1;

  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(W * DPR));
    canvas.height = Math.max(1, Math.floor(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }
  window.addEventListener('resize', resize);

  // ---------- game state ----------
  const G = {
    state: 'menu',
    mode: 'coop',
    squadSize: 3,
    duelType: 'cpu',
    duel: null,
    time: 0,
    menuT: 0,
    runTime: 0,
    last: performance.now(),
    players: [],
    enemies: [],
    bullets: [],
    ebullets: [],
    particles: [],
    texts: [],
    pickups: [],
    rocks: [],
    skids: [],
    marks: [],
    ambient: [],
    camera: { x: ARENA.cx, y: ARENA.cy, zoom: .88 },
    shake: 0,
    hurt: 0,
    score: 0,
    best: loadBest(),
    kills: 0,
    revives: 0,
    wave: 0,
    waveState: 'idle',
    waveTimer: 0,
    waveTotal: 0,
    spawnQueue: [],
    spawnTimer: 0,
    bannerT: 0,
    hintT: 0,
    toastT: 0,
    overTimeout: 0,
    gameOverShown: false,
    online: false,
    nextEnemyId: 0
  };

  // ---------- online session state ----------
  const NET = {
    role: null,          // 'host' | 'guest'
    peer: null,
    conn: null,
    code: '',
    connected: false,
    started: false,
    closing: false,
    events: [],
    remoteInput: { throttle: 0, steer: 0, fire: false, boost: false },
    resultShown: false,
    guestClockInit: false,
    lobbyMode: null,
    snapTimer: 0,
    inputTimer: 0,
    joinTimer: 0,
    watchTimer: 0,
    lastSnapAt: 0,
    lastSeenAt: 0
  };

  // ---------- audio ----------
  const Sfx = {
    ctx: null,
    master: null,
    noiseBuf: null,
    muted: false,
    lastShoot: 0,
    lastBoost: 0,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : .24;
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 1.1);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    },
    unlock() {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    },
    setMuted(v) {
      this.muted = !!v;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : .24, this.ctx.currentTime, .02);
      }
    },
    tone(freq, to, dur, type, vol, delay = 0) {
      if (!this.ctx || this.muted) return;
      const c = this.ctx;
      const t = c.currentTime + delay;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, freq), t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + .007);
      g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + dur + .04);
    },
    noise(dur, vol, freq, toFreq, type = 'lowpass', delay = 0) {
      if (!this.ctx || this.muted || !this.noiseBuf) return;
      const c = this.ctx;
      const t = c.currentTime + delay;
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.setValueAtTime(Math.max(40, freq), t);
      f.frequency.exponentialRampToValueAtTime(Math.max(40, toFreq), t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol), t + .012);
      g.gain.exponentialRampToValueAtTime(.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + dur + .03);
    },
    shoot(idx) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this.lastShoot < .032) return;
      this.lastShoot = now;
      this.tone(760 + idx * 120, 310 + idx * 35, .055, 'square', .035);
      this.noise(.035, .018, 2500, 700, 'highpass');
    },
    enemyShoot(big = false) {
      this.tone(big ? 210 : 390, big ? 80 : 190, big ? .13 : .08, 'sawtooth', big ? .05 : .022);
    },
    hit() { this.noise(.045, .03, 1900, 500, 'bandpass'); },
    explode(big = false) {
      this.noise(big ? .65 : .34, big ? .18 : .1, big ? 900 : 1400, 70);
      this.tone(big ? 105 : 155, 32, big ? .7 : .35, 'sine', big ? .16 : .08);
    },
    pickup(kind) {
      const base = kind === 'repair' ? 430 : 680;
      this.tone(base, base, .08, 'sine', .045);
      this.tone(base * 1.5, base * 1.5, .12, 'sine', .04, .07);
    },
    boost() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      if (now - this.lastBoost < .22) return;
      this.lastBoost = now;
      this.noise(.22, .035, 500, 2200, 'bandpass');
    },
    wave() {
      [164.8, 207.7, 246.9].forEach((f, i) => {
        this.tone(f, f, .55, 'triangle', .045, i * .055);
        this.tone(f * 2, f * 2, .35, 'sine', .02, i * .055);
      });
    },
    clear() {
      [392, 493.9, 587.3, 784].forEach((f, i) => this.tone(f, f, .22, 'sine', .04, i * .08));
    },
    revive() {
      [330, 440, 660, 880].forEach((f, i) => this.tone(f, f, .18, 'triangle', .05, i * .06));
    },
    down() {
      this.tone(260, 52, .55, 'sawtooth', .07);
      this.noise(.4, .06, 900, 100);
    },
    ui() { this.tone(540, 720, .06, 'sine', .035); }
  };
  try { Sfx.muted = localStorage.getItem('neonRidersMuted') === '1'; } catch (_) {}

  // ---------- world ----------
  function buildWorld() {
    const rand = mulberry32(0x51ee7a11);
    G.rocks = [];
    for (let i = 0; i < 34; i++) {
      let x = 0, y = 0, r = 0, ok = false;
      for (let t = 0; t < 70 && !ok; t++) {
        x = 200 + rand() * (ARENA.w - 400);
        y = 200 + rand() * (ARENA.h - 400);
        r = 26 + rand() * 48;
        if (Math.hypot(x - ARENA.cx, y - ARENA.cy) < 470) continue;
        if (G.rocks.some(o => Math.hypot(x - o.x, y - o.y) < r + o.r + 105)) continue;
        ok = true;
      }
      if (!ok) continue;
      const verts = [];
      const n = 7;
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU + rand() * .18;
        const rr = r * (.72 + rand() * .42);
        verts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      const hue = rand();
      G.rocks.push({
        x, y, r,
        verts,
        tone: hue > .72 ? 'pink' : 'cyan',
        phase: rand() * TAU,
        seed: rand()
      });
    }

    G.marks = [];
    for (let i = 0; i < 34; i++) {
      G.marks.push({
        x: 110 + rand() * (ARENA.w - 220),
        y: 110 + rand() * (ARENA.h - 220),
        r: 18 + rand() * 74,
        a: rand() * TAU,
        type: rand() > .45 ? 'arc' : 'patch',
        alpha: .025 + rand() * .045
      });
    }

    G.ambient = [];
    for (let i = 0; i < 90; i++) {
      G.ambient.push({
        x: rand() * ARENA.w,
        y: rand() * ARENA.h,
        r: .6 + rand() * 1.5,
        a: .06 + rand() * .18,
        speed: 2 + rand() * 9,
        phase: rand() * TAU
      });
    }
  }

  function makePlayer(i) {
    const r = RIDERS[i];
    const spawnAngle = -Math.PI / 2 + (i - 1) * .48;
    const spawnR = i === 1 ? 178 : 148;
    return {
      idx: i,
      name: r.name,
      color: r.color,
      rgb: r.rgb,
      keys: r.keys,
      x: ARENA.cx + Math.cos(spawnAngle) * spawnR,
      y: ARENA.cy + Math.sin(spawnAngle) * spawnR + 84,
      angle: -Math.PI / 2,
      vx: 0, vy: 0,
      speed: 0,
      gunAngle: -Math.PI / 2,
      target: null,
      radius: 21,
      hp: 100, maxHp: 100,
      state: 'alive',
      invuln: 1.8,
      hitFlash: 0,
      bleed: 0,
      revive: 0,
      reviving: false,
      fireCd: 0,
      muzzle: 0,
      boostFuel: 100,
      boosting: false,
      boostLock: 0,
      throttle: 0,
      steer: 0,
      fire: false,
      boost: false,
      kills: 0,
      damage: 0,
      skidT: 0,
      engineT: 0,
      smokeT: 0,
      respawnT: 0,
      isCpu: false,
      cpuFirePhase: rnd(TAU),
      padIndex: -1
    };
  }

  function setupAttract() {
    G.players = RIDERS.map((_, i) => {
      const p = makePlayer(i);
      p.x = ARENA.cx + Math.cos(i * TAU / 3) * 210;
      p.y = ARENA.cy + Math.sin(i * TAU / 3) * 150;
      p.angle = i * TAU / 3 + Math.PI / 2;
      p.gunAngle = p.angle;
      return p;
    });
    G.enemies.length = 0;
    G.bullets.length = 0;
    G.ebullets.length = 0;
    G.particles.length = 0;
    G.pickups.length = 0;
    G.texts.length = 0;
    G.skids.length = 0;
    G.camera.x = ARENA.cx;
    G.camera.y = ARENA.cy;
    G.camera.zoom = .84;
    G.hurt = 0;
    G.shake = 0;
    G.menuT = 0;
  }

  // Duel sides: 0 is the human side (P1 in local play), 1 is the CPU side
  // (P2 in local play). Co-op is always a single squad.
  function duelSideOf(p) {
    if (G.duelType === 'local') return p.idx === 0 ? 0 : 1;
    return p.isCpu ? 1 : 0;
  }

  function placeDuelPlayer(p) {
    const side = duelSideOf(p);
    if (side === 0) {
      const team = G.duelType === 'team';
      p.x = ARENA.cx - 330;
      p.y = ARENA.cy + (team ? (p.idx === 1 ? 64 : -64) : 0);
      p.angle = 0;
    } else {
      p.x = ARENA.cx + 330;
      p.y = ARENA.cy;
      p.angle = Math.PI;
    }
    p.gunAngle = p.angle;
    p.vx = 0;
    p.vy = 0;
  }

  function resetGame() {
    const duel = G.mode === 'duel';
    clearTimeout(G.overTimeout);
    G.gameOverShown = false;
    G.time = 0;
    G.runTime = 0;
    G.score = 0;
    G.kills = 0;
    G.revives = 0;
    G.wave = 0;
    G.waveState = duel ? 'duel' : 'intermission';
    G.waveTimer = 2.2;
    G.waveTotal = 0;
    G.spawnQueue = [];
    G.spawnTimer = 0;
    G.nextEnemyId = 0;
    G.enemies.length = 0;
    G.bullets.length = 0;
    G.ebullets.length = 0;
    G.particles.length = 0;
    G.pickups.length = 0;
    G.texts.length = 0;
    G.skids.length = 0;
    G.shake = 0;
    G.hurt = 0;
    G.bannerT = 0;
    G.hintT = 10;
    G.camera.x = ARENA.cx;
    G.camera.y = ARENA.cy;
    G.camera.zoom = .84;
    ui.hint.classList.add('show');
    ui.banner.classList.remove('show');

    if (duel) {
      const type = G.duelType === 'local' || G.duelType === 'team' ? G.duelType : 'cpu';
      G.duelType = type;
      G.duel = { target: 5, pickupT: 6, winner: null, type, scores: [0, 0] };
      const humans = [makePlayer(0)];
      if (type === 'team') humans.push(makePlayer(1));
      humans.forEach(p => {
        p.maxHp = 120;
        p.hp = 120;
        p.invuln = 1.6;
        placeDuelPlayer(p);
      });
      let rival;
      if (type === 'local') {
        rival = makePlayer(1);
      } else {
        rival = makePlayer(type === 'team' ? 2 : 1);
        rival.isCpu = true;
      }
      rival.maxHp = 120;
      rival.hp = 120;
      rival.invuln = 1.6;
      placeDuelPlayer(rival);
      G.players = humans.concat(rival);

      if (type === 'local') {
        ui.hint.innerHTML = 'P1 <b>WASD</b> · P2 <b>ARROWS</b> · FIRST TO <b>5</b> TAKEDOWNS WINS';
        showBanner('LOCAL DUEL', '2P VERSUS', 'P1 VS P2 · FIRST TO 5', 3.2, 'boss');
      } else if (type === 'team') {
        ui.hint.innerHTML = 'FOCUS THE <b>CPU</b> TOGETHER · P1 <b>WASD</b> · P2 <b>ARROWS</b>';
        showBanner('SQUAD DUEL', '2 V 1', 'RIDERS VS CPU · FIRST TO 5', 3.2, 'boss');
      } else {
        ui.hint.innerHTML = 'HOLD FIRE TO <b>AUTO-AIM</b> · FIRST TO <b>5</b> TAKEDOWNS WINS';
        showBanner('DUEL PROTOCOL', '1 V 1', 'HUMAN VS CPU · FIRST TO 5', 3.2, 'boss');
      }
    } else {
      G.duel = null;
      G.squadSize = G.squadSize === 2 ? 2 : 3;
      G.players = RIDERS.slice(0, G.squadSize).map((_, i) => makePlayer(i));
      ui.hint.innerHTML = 'HOLD FIRE TO <b>AUTO-AIM</b> · PARK CLOSE TO <b>REVIVE</b> A DOWNED RIDER';
      showBanner(G.squadSize === 2 ? 'DUO DEPLOYED' : 'SQUAD DEPLOYED', 'GET READY', 'WAVE 01 INCOMING', 3.1);
    }
    drawMini();
  }

  // ---------- ui construction ----------
  function menuCard(r, i) {
    const drive = r.drive.map(k => `<kbd>${k}</kbd>`).join('');
    const fireClass = r.fire.length > 4 ? ' wide' : '';
    const boostClass = r.boost.length > 4 ? ' wide' : '';
    return `
      <article class="rider-card" style="--pc:${r.color};--prgb:${r.rgb}">
        <div class="rider-head">
          <span class="rider-id">P${i + 1}</span>
          <svg class="rider-icon" viewBox="0 0 64 36" fill="none" aria-hidden="true">
            <path d="M11 24V15l5-6h24l7 7h5c2 0 3 1 3 3v5h-4" stroke="currentColor" stroke-width="1.6"/>
            <path d="M16 15h24l4.5 4.5H12" stroke="currentColor" stroke-width="1.2" opacity=".6"/>
            <circle cx="20" cy="25" r="5.5" stroke="currentColor" stroke-width="1.6"/>
            <circle cx="45" cy="25" r="5.5" stroke="currentColor" stroke-width="1.6"/>
            <path d="M25.5 25h14" stroke="currentColor" stroke-width="1.2" opacity=".55"/>
            <path d="M54 12v-3" stroke="currentColor" stroke-width="1.4"/>
          </svg>
        </div>
        <div class="rider-name">${r.name.slice(0, 3)}<span>${r.name.slice(3)}</span></div>
        <div class="rider-controls">
          <div class="control-row"><span class="control-label">Drive</span><span class="keys">${drive}</span></div>
          <div class="control-row"><span class="control-label">Fire</span><span class="keys"><kbd class="${fireClass}">${r.fire}</kbd></span></div>
          <div class="control-row"><span class="control-label">Boost</span><span class="keys"><kbd class="${boostClass}">${r.boost}</kbd></span></div>
        </div>
        <div class="pad-status" data-slot="${i}">Keyboard ready</div>
      </article>`;
  }

  function buildMenu() {
    ui.roster.innerHTML = RIDERS.map(menuCard).join('');
  }

  function buildHud() {
    ui.playerHud.innerHTML = RIDERS.map((r, i) => `
      <div class="pcard" style="--pc:${r.color};--prgb:${r.rgb}" data-slot="${i}">
        <div class="pc-top">
          <span class="pc-id">P${i + 1}</span>
          <span class="pc-name">${r.name}</span>
          <span class="pc-status">ONLINE</span>
        </div>
        <div class="pc-bars">
          <div class="bar-row">
            <span class="bar-label">HULL</span>
            <div class="bar hp"><i></i><span class="ticks"></span></div>
            <span class="hp-num">100</span>
          </div>
          <div class="bar-row">
            <span class="bar-label">BOOST</span>
            <div class="bar boost"><i></i></div>
          </div>
        </div>
        <div class="revive-track"><i></i></div>
        <div class="pc-foot"><span class="pc-kills">KILLS 0</span><span class="pc-pad">KEYBOARD</span></div>
      </div>`).join('');

    ui.cards = Array.from(ui.playerHud.querySelectorAll('.pcard')).map(el => ({
      root: el,
      id: el.querySelector('.pc-id'),
      status: el.querySelector('.pc-status'),
      hp: el.querySelector('.bar.hp'),
      hpFill: el.querySelector('.bar.hp i'),
      hpNum: el.querySelector('.hp-num'),
      boostFill: el.querySelector('.bar.boost i'),
      kills: el.querySelector('.pc-kills'),
      pad: el.querySelector('.pc-pad'),
      revive: el.querySelector('.revive-track i')
    }));
  }

  const padStatusEls = () => Array.from(document.querySelectorAll('.pad-status[data-slot]'));

  function updateSoundLabels() {
    const label = Sfx.muted ? 'SOUND OFF' : 'SOUND ON';
    if (ui.soundToggle) ui.soundToggle.textContent = label;
  }

  // ---------- boot ----------
  resize();
  buildWorld();
  buildMenu();
  buildHud();
  renderModeSwitcher();
  setupAttract();
  updateSoundLabels();
  ui.menuBest.textContent = scoreFmt(G.best);
  ui.best.textContent = scoreFmt(G.best);

  // ---------- input ----------
  const keys = new Set();
  const PREVENT_KEYS = new Set([
    'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter',
    'ShiftLeft', 'ShiftRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'KeyO', 'KeyP'
  ]);

  const padSlots = [null, null, null];
  const padPrevStart = [false, false, false];
  const padPrevPause = [false, false, false];

  function refreshPads() {
    let list = [];
    try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; }
    catch (_) { list = []; }
    const connected = list.filter(gp => gp && gp.connected);
    for (let i = 0; i < 3; i++) padSlots[i] = connected[i] || null;
    updatePadLabels();
  }

  function updatePadLabels() {
    padStatusEls().forEach(el => {
      const i = Number(el.dataset.slot);
      const pad = padSlots[i];
      el.classList.toggle('linked', !!pad);
      el.textContent = pad ? `GAMEPAD ${i + 1} LINKED` : 'KEYBOARD READY';
    });
  }

  function pollGamepads() {
    refreshPads();
    let startNow = false;
    let pauseNow = false;
    for (let i = 0; i < 3; i++) {
      const gp = padSlots[i];
      if (!gp) {
        padPrevStart[i] = false;
        padPrevPause[i] = false;
        continue;
      }
      const start = !!(gp.buttons[0] && gp.buttons[0].pressed) || !!(gp.buttons[9] && gp.buttons[9].pressed);
      const pause = !!(gp.buttons[9] && gp.buttons[9].pressed);
      if (start && !padPrevStart[i]) startNow = true;
      if (pause && !padPrevPause[i]) pauseNow = true;
      padPrevStart[i] = start;
      padPrevPause[i] = pause;
    }
    if (startNow) {
      if (G.state === 'menu') activateCurrentMode();
      else if (G.state === 'gameover') requestRematch();
    }
    else if (pauseNow) {
      if (G.state === 'playing') pauseGame();
      else if (G.state === 'paused') resumeGame();
    }
  }

  function readRawInput(p, padIndex) {
    const k = p.keys;
    let throttle = 0;
    let steer = 0;
    let fire = false;
    let boost = false;

    if (keys.has(k.up)) throttle += 1;
    if (keys.has(k.down)) throttle -= 1;
    if (keys.has(k.right)) steer += 1;
    if (keys.has(k.left)) steer -= 1;
    if (keys.has(k.fire)) fire = true;
    if (keys.has(k.boost)) boost = true;

    const gp = padSlots[padIndex];
    if (gp) {
      const ax = gp.axes[0] || 0;
      const ay = gp.axes[1] || 0;
      if (Math.abs(ax) > .18) steer += ax;
      if (Math.abs(ay) > .18) throttle += -ay;
      if (gp.buttons[12] && gp.buttons[12].pressed) throttle += 1;
      if (gp.buttons[13] && gp.buttons[13].pressed) throttle -= 1;
      if (gp.buttons[14] && gp.buttons[14].pressed) steer -= 1;
      if (gp.buttons[15] && gp.buttons[15].pressed) steer += 1;
      if ((gp.buttons[7] && gp.buttons[7].value > .2) || (gp.buttons[5] && gp.buttons[5].pressed)) fire = true;
      if ((gp.buttons[6] && gp.buttons[6].value > .2) || (gp.buttons[0] && gp.buttons[0].pressed)) boost = true;
    }

    return {
      throttle: clamp(throttle, -1, 1),
      steer: clamp(steer, -1, 1),
      fire,
      boost
    };
  }

  function getInput(p) {
    if (p.isRemote) {
      if (NET.role === 'guest') return readRawInput(p, 0);
      return NET.remoteInput;
    }
    if (p.isCpu) return cpuInput(p);
    return readRawInput(p, p.idx);
  }

  // Simple but lively duel AI: keeps a fighting distance, strafes, dodges
  // incoming fire, respects walls/rocks, and fires in bursts.
  function cpuInput(p) {
    const foe = G.players.find(q => q !== p && q.state === 'alive');
    if (!foe || !G.duel) return { throttle: 0, steer: 0, fire: false, boost: false };

    const dx = foe.x - p.x;
    const dy = foe.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const toFoe = Math.atan2(dy, dx);
    const now = G.time;
    const strafe = ((Math.floor(now / 2.4) + p.idx) % 2 === 0) ? 1 : -1;

    let move = toFoe;
    if (d > 500) move = toFoe;
    else if (d < 245) move = toFoe + Math.PI;
    else move = toFoe + strafe * Math.PI * .5;

    // sidestep incoming fire
    // The online CPU behaves like the 1v CPU bot, so it is not treated as "outnumbered".
    const outnumbered = false;
    const dodgeRange = outnumbered ? 150 : 215;
    const dodgeStep = outnumbered ? .62 : .85;
    let dodging = false;
    for (const b of G.bullets) {
      if (b.owner === p.idx) continue;
      const rx = p.x - b.x;
      const ry = p.y - b.y;
      const bd = Math.hypot(rx, ry);
      if (bd > dodgeRange || bd < .01) continue;
      if (b.vx * rx + b.vy * ry <= 0) continue;
      const cross = b.vx * ry - b.vy * rx;
      move = Math.atan2(ry, rx) + (cross > 0 ? dodgeStep : -dodgeStep);
      dodging = true;
      break;
    }

    // hug the middle of the arena instead of the walls
    const margin = 235;
    if (p.x < margin || p.x > ARENA.w - margin || p.y < margin || p.y > ARENA.h - margin) {
      move = Math.atan2(ARENA.cy - p.y, ARENA.cx - p.x);
      dodging = false;
    }

    // probe ahead for rocks and turn around them
    if (!dodging) {
      const px = p.x + Math.cos(move) * 120;
      const py = p.y + Math.sin(move) * 120;
      for (const r of G.rocks) {
        if (Math.hypot(px - r.x, py - r.y) < r.r + 52) {
          const side = Math.sign(Math.sin(angleTo(r.x, r.y, p.x, p.y) - move)) || strafe;
          move = angleTo(p.x, p.y, r.x, r.y) + side * Math.PI * .5;
          break;
        }
      }
    }

    const da = angleDelta(p.angle, move);
    const steer = clamp(da * 2.5, -1, 1);
    let throttle = 1;
    if (Math.abs(da) > 1.35) throttle = .42;
    if (d < 160 && !dodging) throttle = .35;

    const burst = Math.sin(now * 2.1 + p.cpuFirePhase);
    const fire = d < 740 && (d < 330 || burst > -.35);
    const boost = p.boostFuel > 28 && !dodging && (
      (d > 620 && Math.sin(now * 1.15 + p.cpuFirePhase) > .35) ||
      (p.hp < 38 && d < 300 && Math.sin(now * 2.2 + p.cpuFirePhase) > .2)
    );

    return { throttle, steer, fire, boost };
  }

  window.addEventListener('keydown', e => {
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const focusedBtn = (document.activeElement && document.activeElement.tagName === 'BUTTON') ||
      tag === 'BUTTON';
    if (focusedBtn && (e.code === 'Enter' || e.code === 'Space')) return;
    if (PREVENT_KEYS.has(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.repeat) return;

    if (e.code === 'Escape') {
      if (G.state === 'playing') pauseGame();
      else if (G.state === 'paused') resumeGame();
      return;
    }
    if (e.code === 'KeyM') {
      toggleMute();
      return;
    }
    const inMenu = G.state === 'menu' || G.state === 'gameover';
    if (inMenu) {
      if (e.code === 'ArrowLeft') { selectMode(modeIndex - 1); return; }
      if (e.code === 'ArrowRight') { selectMode(modeIndex + 1); return; }
      const digit = e.code.startsWith('Digit') ? Number(e.code.slice(5)) : e.code.startsWith('Numpad') ? Number(e.code.slice(6)) : 0;
      if (digit >= 1 && digit <= MODES.length) { selectMode(digit - 1); return; }
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      if (G.state === 'menu') activateCurrentMode();
      else if (G.state === 'gameover') requestRematch();
    }
  });

  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    if (G.state === 'playing') pauseGame();
  });
  window.addEventListener('gamepadconnected', refreshPads);
  window.addEventListener('gamepaddisconnected', refreshPads);

  // ---------- flow ----------
  function startGame(mode, opts) {
    if (mode === 'duel' || mode === 'coop') G.mode = mode;
    else G.mode = G.mode || 'coop';
    if (opts) {
      if (G.mode === 'coop' && (opts.squadSize === 2 || opts.squadSize === 3)) G.squadSize = opts.squadSize;
      if (G.mode === 'duel' && (opts.duelType === 'cpu' || opts.duelType === 'local' || opts.duelType === 'team')) {
        G.duelType = opts.duelType;
      }
    }
    Sfx.unlock();
    Sfx.ui();
    resetGame();
    G.state = 'playing';
    G.last = performance.now();
    ui.menu.classList.add('hidden');
    ui.pause.classList.add('hidden');
    ui.gameover.classList.add('hidden');
    ui.hud.classList.remove('hidden');
    ui.pauseRestart.textContent = G.mode === 'duel' ? 'RESTART DUEL' : 'RESTART RUN';
    ui.gameover.querySelector('.modal').classList.remove('victory');
    keys.clear();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    updateHud();
  }

  function pauseGame() {
    if (G.state !== 'playing') return;
    if (G.online) {
      toast('ONLINE RUN · NO PAUSE');
      return;
    }
    G.state = 'paused';
    keys.clear();
    ui.pause.classList.remove('hidden');
    ui.hint.classList.remove('show');
    Sfx.ui();
  }

  function blurActiveButton() {
    const el = document.activeElement;
    if (el && el.tagName === 'BUTTON' && el.blur) el.blur();
  }

  function resumeGame() {
    if (G.state !== 'paused') return;
    G.state = 'playing';
    G.last = performance.now();
    ui.pause.classList.add('hidden');
    keys.clear();
    blurActiveButton();
    Sfx.ui();
  }

  function goMenu() {
    clearTimeout(G.overTimeout);
    blurActiveButton();
    if (NET.role || NET.conn || NET.peer) leaveNet();
    if (ui.roomCode) ui.roomCode.value = '';
    G.online = false;
    NET.resultShown = false;
    G.state = 'menu';
    G.mode = 'coop';
    G.squadSize = 3;
    G.duelType = 'cpu';
    G.duel = null;
    keys.clear();
    setupAttract();
    renderModeSwitcher();
    ui.menu.classList.remove('hidden');
    ui.pause.classList.add('hidden');
    ui.gameover.classList.add('hidden');
    ui.hud.classList.add('hidden');
    ui.hint.classList.remove('show');
    ui.banner.classList.remove('show');
    updateBestLabels();
    Sfx.ui();
  }

  function endGame() {
    if (G.state !== 'playing') return;
    G.state = 'gameover';
    G.gameOverShown = false;
    G.hurt = 1;
    G.shake = 1.4;
    keys.clear();
    Sfx.down();
    Sfx.explode(true);
    if (G.score > G.best) {
      G.best = Math.floor(G.score);
      saveBest(G.best);
      updateBestLabels();
    }
    ui.hint.classList.remove('show');
    clearTimeout(G.overTimeout);
    G.overTimeout = setTimeout(() => {
      if (G.state !== 'gameover') return;
      presentRunEnd();
    }, 1050);
  }

  function presentRunEnd() {
    G.gameOverShown = true;
    ui.gameover.querySelector('.modal').classList.remove('victory');
    ui.goKicker.textContent = 'RUN TERMINATED';
    ui.goTitle.innerHTML = 'SQUAD<br>DOWN';
    ui.goK1.textContent = 'WAVE';
    ui.goK2.textContent = 'SCORE';
    ui.goK3.textContent = 'KILLS';
    ui.redeployBtn.textContent = G.online && NET.role === 'guest' ? 'REQUEST REMATCH' : 'REDEPLOY SQUAD';
    ui.goMicro.innerHTML = '<b>ENTER</b> REDEPLOY &nbsp;·&nbsp; <b>M</b> SOUND';
    $('go-wave').textContent = pad2(G.wave);
    $('go-score').textContent = Math.floor(G.score).toLocaleString();
    $('go-kills').textContent = String(G.kills);
    ui.goCopy.innerHTML = G.wave >= 5
      ? `The squad held until wave <b>${pad2(G.wave)}</b>. The road remembers.`
      : `The squad went dark on wave <b>${pad2(G.wave)}</b>. Regroup and ride again.`;
    ui.gameover.classList.remove('hidden');
  }

  function updateBestLabels() {
    ui.best.textContent = scoreFmt(G.best);
    ui.menuBest.textContent = scoreFmt(G.best);
  }

  function toggleMute() {
    Sfx.unlock();
    Sfx.setMuted(!Sfx.muted);
    try { localStorage.setItem('neonRidersMuted', Sfx.muted ? '1' : '0'); } catch (_) {}
    updateSoundLabels();
    toast(Sfx.muted ? 'AUDIO MUTED' : 'AUDIO ONLINE');
    if (!Sfx.muted) Sfx.pickup('boost');
  }

  // ---------- waves ----------
  function makeWave(w) {
    const q = [];
    const boss = w % 5 === 0;
    if (boss) {
      q.push('boss');
      const gunners = Math.min(3, 1 + Math.floor(w / 10));
      const buggies = Math.min(8, 2 + Math.floor(w / 5));
      for (let i = 0; i < gunners; i++) q.push('gunner');
      for (let i = 0; i < buggies; i++) q.push('buggy');
    } else {
      const buggies = Math.min(18, 4 + Math.floor(w * 1.3));
      const gunners = w >= 2 ? Math.min(7, 1 + Math.floor((w - 2) * .65)) : 0;
      const tanks = w >= 3 ? Math.min(4, 1 + Math.floor((w - 3) / 2)) : 0;
      for (let i = 0; i < buggies; i++) q.push('buggy');
      for (let i = 0; i < gunners; i++) q.push('gunner');
      for (let i = 0; i < tanks; i++) q.push('tank');
    }
    // Shuffle the escort, keep a boss at the front.
    const head = q[0] === 'boss' ? q.splice(0, 1) : [];
    for (let i = q.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [q[i], q[j]] = [q[j], q[i]];
    }
    return head.concat(q);
  }

  function startWave(n) {
    if (G.state !== 'playing') return;
    G.wave = n;
    G.waveState = 'active';
    G.spawnQueue = makeWave(n);
    G.waveTotal = G.spawnQueue.length;
    G.spawnTimer = .35;
    G.enemies = G.enemies.filter(e => !e.dead);
    const isBoss = n % 5 === 0;
    if (isBoss) {
      showBanner('THREAT LEVEL MAX', `WAVE ${pad2(n)}`, 'BOSS INCOMING · HOLD THE LINE', 3.2, 'boss');
    } else {
      showBanner('INCOMING', `WAVE ${pad2(n)}`, n === 1 ? 'CLEAR THE ROAD' : 'KEEP THE SQUAD ALIVE', 2.6);
    }
    Sfx.wave();
  }

  function updateWave(dt) {
    if (G.waveState === 'intermission' || G.waveState === 'cleared') {
      G.waveTimer -= dt;
      if (G.waveTimer <= 0) startWave(G.wave + 1);
      return;
    }
    if (G.waveState !== 'active') return;

    if (G.spawnQueue.length > 0) {
      G.spawnTimer -= dt;
      const cap = Math.min(15, 6 + Math.floor(G.wave * .9));
      if (G.spawnTimer <= 0 && G.enemies.length < cap) {
        spawnEnemy(G.spawnQueue.shift());
        G.spawnTimer = .34 + Math.random() * .26;
      }
    }
  }

  function updateDuel(dt) {
    if (!G.duel || G.duel.winner) return;
    G.duel.pickupT -= dt;
    if (G.duel.pickupT <= 0) {
      G.duel.pickupT = 8 + Math.random() * 4;
      const spots = [
        { x: ARENA.cx - 190, y: ARENA.cy - 130 },
        { x: ARENA.cx + 190, y: ARENA.cy + 130 },
        { x: ARENA.cx - 190, y: ARENA.cy + 130 },
        { x: ARENA.cx + 190, y: ARENA.cy - 130 }
      ];
      const s = spots[Math.floor(Math.random() * spots.length)];
      dropPickup(s.x, s.y, Math.random() < .55 ? 'repair' : 'boost');
      addText(s.x, s.y - 22, 'SUPPLY DROP', '#7dfaff', 1.4, 10);
      Sfx.pickup('boost');
    }
  }

  function clearWave() {
    if (G.waveState !== 'active') return;
    G.waveState = 'cleared';
    G.waveTimer = 4.2;
    const bonus = 200 + G.wave * 100;
    G.score += bonus;
    G.players.forEach(p => {
      if (p.state !== 'alive') revivePlayer(p, 62, false);
      else p.hp = Math.min(p.maxHp, p.hp + 24);
      p.invuln = Math.max(p.invuln, 1.4);
      if (p.state === 'alive') shockwave(p.x, p.y, p.color, 58, .7);
    });
    showBanner('SECTOR SECURED', `WAVE ${pad2(G.wave)} CLEARED`, `+${bonus} BONUS · SQUAD RESTORED`, 3.3, 'clear');
    Sfx.clear();
    toast('SQUAD RESTORED · HULLS REPAIRED');
  }

  function findSpawnPoint() {
    const margin = 110;
    let best = null;
    let bestScore = -1;
    for (let i = 0; i < 70; i++) {
      const edge = Math.floor(Math.random() * 4);
      let x, y;
      if (edge === 0) { x = margin + Math.random() * (ARENA.w - margin * 2); y = margin; }
      else if (edge === 1) { x = ARENA.w - margin; y = margin + Math.random() * (ARENA.h - margin * 2); }
      else if (edge === 2) { x = margin + Math.random() * (ARENA.w - margin * 2); y = ARENA.h - margin; }
      else { x = margin; y = margin + Math.random() * (ARENA.h - margin * 2); }
      let minPlayer = 9999;
      G.players.forEach(p => { if (p.state === 'alive') minPlayer = Math.min(minPlayer, Math.hypot(p.x - x, p.y - y)); });
      let rockClear = true;
      for (const r of G.rocks) {
        if (Math.hypot(r.x - x, r.y - y) < r.r + 65) { rockClear = false; break; }
      }
      const s = (rockClear ? 1000 : 0) + Math.min(minPlayer, 900);
      if (s > bestScore) { bestScore = s; best = { x, y }; }
      if (rockClear && minPlayer > 620) return { x, y };
    }
    return best || { x: 200, y: 200 };
  }

  function spawnEnemy(type) {
    const cfg = ENEMY_TYPES[type];
    const p = findSpawnPoint();
    const boss = type === 'boss';
    const hpScale = boss ? 1 + (G.wave - 1) * .105 : 1 + (G.wave - 1) * .17;
    const spdScale = Math.min(1.3, 1 + (G.wave - 1) * .012);
    const target = nearestPlayer(p.x, p.y);
    const e = {
      id: ++G.nextEnemyId,
      type,
      x: p.x,
      y: p.y,
      vx: 0, vy: 0,
      angle: target ? angleTo(p.x, p.y, target.x, target.y) : rnd(TAU),
      hp: cfg.hp * hpScale,
      maxHp: cfg.hp * hpScale,
      speed: cfg.speed * spdScale,
      accel: cfg.accel,
      radius: cfg.radius,
      contact: cfg.contact,
      score: cfg.score,
      color: cfg.color,
      drop: cfg.drop,
      dead: false,
      hitFlash: 0,
      fireCd: .9 + Math.random() * 1.1,
      burstCd: 2.3 + Math.random() * 1.8,
      strafeDir: Math.random() < .5 ? -1 : 1,
      phase: Math.random() * TAU,
      spawnT: .55,
      muzzle: 0,
      trailT: .1
    };
    G.enemies.push(e);
    shockwave(p.x, p.y, cfg.color, boss ? 120 : 46, .6);
    if (boss) {
      G.shake = Math.max(G.shake, .8);
      G.score += 0;
    }
  }

  function nearestPlayer(x, y) {
    let best = null;
    let bd = Infinity;
    for (const p of G.players) {
      if (p.state !== 'alive') continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  }

  function nearestEnemy(x, y, range) {
    let best = null;
    let bd = range * range;
    for (const e of G.enemies) {
      if (e.dead) continue;
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  function nearestOpponent(p, range) {
    let best = null;
    let bd = range * range;
    const mySide = duelSideOf(p);
    for (const q of G.players) {
      if (q === p || q.state !== 'alive') continue;
      if (duelSideOf(q) === mySide) continue;
      const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  // ---------- player damage / revive ----------
  function damagePlayer(p, amount, sourceX, sourceY) {
    if (!p || p.state !== 'alive' || p.invuln > 0 || G.state !== 'playing') return;
    p.hp -= amount;
    p.hitFlash = 1;
    p.invuln = G.mode === 'duel' ? .22 : .58;
    G.hurt = Math.max(G.hurt, .72);
    G.shake = Math.max(G.shake, .28);
    if (sourceX != null) {
      for (let i = 0; i < 5; i++) {
        const a = angleTo(sourceX, sourceY, p.x, p.y) + rnd(.7, -.7);
        spark(p.x, p.y, i % 2 ? '#ffffff' : p.color, 1, 280);
      }
    }
    Sfx.hit();
    if (p.hp <= 0) downPlayer(p);
  }

  function downPlayer(p) {
    if (p.state !== 'alive') return;
    if (G.mode === 'duel') { duelDownPlayer(p); return; }
    p.state = 'downed';
    p.hp = 0;
    p.bleed = 20;
    p.revive = 0;
    p.boosting = false;
    p.fire = false;
    p.boost = false;
    p.target = null;
    p.vx *= .2;
    p.vy *= .2;
    p.muzzle = 0;
    explosion(p.x, p.y, p.color, 1.2);
    addText(p.x, p.y - 36, 'RIDER DOWN', '#ff6a7f', 1.5, 16);
    G.shake = 1;
    G.hurt = 1;
    Sfx.down();
    if (G.players.every(q => q.state !== 'alive')) endGame();
  }

  function revivePlayer(p, hp = 62, count = true) {
    if (p.state === 'alive') return;
    const wasDowned = p.state === 'downed';
    p.state = 'alive';
    p.hp = hp;
    p.bleed = 0;
    p.revive = 0;
    p.invuln = 2.4;
    p.hitFlash = 0;
    p.fireCd = 0;
    p.vx = 0;
    p.vy = 0;
    if (count) {
      G.revives++;
      G.score += 150;
    }
    shockwave(p.x, p.y, p.color, 74, .85);
    addText(p.x, p.y - 42, wasDowned ? 'BACK ONLINE' : 'SYSTEMS RESTORED', p.color, 1.7, 13);
    Sfx.revive();
  }

  function duelDownPlayer(p) {
    if (p.state !== 'alive' || !G.duel) return;
    const victimSide = duelSideOf(p);
    const scoringSide = victimSide === 0 ? 1 : 0;
    p.state = 'out';
    p.hp = 0;
    p.respawnT = 2.4;
    p.boosting = false;
    p.fire = false;
    p.boost = false;
    p.target = null;
    p.vx *= .2;
    p.vy *= .2;
    p.muzzle = 0;
    explosion(p.x, p.y, p.color, 1.2);
    G.duel.scores[scoringSide]++;
    const foe = G.players.find(q => q !== p && duelSideOf(q) === scoringSide);
    if (foe) foe.kills++;
    const who = p.isCpu ? 'CPU' : p.name;
    const text = p.isCpu ? 'CPU DOWN' : (G.duelType === 'local' ? `${who} DOWN` : 'RIDER DOWN');
    addText(p.x, p.y - 36, text, p.isCpu ? '#7dfaff' : '#ff6a7f', 1.5, 16);
    G.shake = 1;
    G.hurt = scoringSide === 0 ? .45 : 1;
    Sfx.down();

    const scorer = G.duelType === 'local'
      ? (scoringSide === 0 ? 'P1' : 'P2')
      : (scoringSide === 0 ? 'SQUAD' : 'CPU');
    if (G.duel.scores[scoringSide] >= G.duel.target) endDuel(scoringSide === 0);
    else toast(`${scorer} SCORES · ${G.duel.scores[0]} – ${G.duel.scores[1]}`);
  }

  function respawnDuelPlayer(p) {
    if (!G.duel || G.duel.winner) return;
    placeDuelPlayer(p);
    p.state = 'alive';
    p.hp = p.maxHp;
    p.bleed = 0;
    p.revive = 0;
    p.reviving = false;
    p.invuln = 2.2;
    p.hitFlash = 0;
    p.fireCd = 0;
    shockwave(p.x, p.y, p.color, 72, .82);
    addText(p.x, p.y - 42, 'RESPAWN', p.color, 1.2, 11);
    Sfx.revive();
  }

  function endDuel(youWon) {
    if (G.state !== 'playing' || !G.duel) return;
    const a = G.duel.scores[0];
    const b = G.duel.scores[1];
    const type = G.duel.type;
    G.state = 'gameover';
    G.gameOverShown = false;
    G.duel.winner = type === 'local'
      ? (youWon ? 'p1' : 'p2')
      : (youWon ? (type === 'team' ? 'squad' : 'you') : 'cpu');
    G.hurt = youWon ? .35 : 1;
    G.shake = 1.4;
    keys.clear();
    if (youWon) Sfx.clear();
    else Sfx.down();
    Sfx.explode(true);
    ui.hint.classList.remove('show');
    clearTimeout(G.overTimeout);
    G.overTimeout = setTimeout(() => {
      if (G.state !== 'gameover') return;
      presentDuelResult(youWon, a, b, type);
    }, 1050);
  }

  function presentDuelResult(youWon, a, b, type) {
    G.gameOverShown = true;
    const modal = ui.gameover.querySelector('.modal');
    modal.classList.toggle('victory', youWon);
    const local = type === 'local';
    const high = Math.max(a, b);
    const low = Math.min(a, b);
    const winnerLabel = local ? (a > b ? 'P1' : 'P2') : (youWon ? 'SQUAD' : 'CPU');
    ui.goKicker.textContent = 'DUEL COMPLETE';
    ui.goTitle.innerHTML = local
      ? (G.online ? (youWon ? 'VICTORY' : 'DEFEAT') : (youWon ? 'P1 WINS' : 'P2 WINS'))
      : (youWon ? 'VICTORY' : 'DEFEAT');
    ui.goK1.textContent = 'MODE';
    ui.goK2.textContent = 'FINAL';
    ui.goK3.textContent = 'TAKEDOWNS';
    ui.goWave.textContent = local
      ? (G.online ? 'ONLINE 1V1' : 'P1 VS P2')
      : (type === 'team' ? (G.online ? 'ONLINE 2V1' : '2 V 1') : '1 V 1');
    ui.goScore.textContent = `${a} — ${b}`;
    ui.goKills.textContent = String(local ? high : (youWon ? a : b));
    if (local) {
      ui.goCopy.innerHTML = G.online
        ? `${winnerLabel} took the online duel <b>${a}–${b}</b>. Run it back?`
        : `${winnerLabel} took the local duel <b>${a}–${b}</b>. Run it back?`;
    } else if (type === 'team') {
      ui.goCopy.innerHTML = youWon
        ? `The ${G.online ? 'online ' : ''}squad outgunned the CPU <b>${a}–${b}</b>. The arena is yours.`
        : `The CPU broke the ${G.online ? 'online ' : ''}squad <b>${b}–${a}</b>. Run it back?`;
    } else {
      ui.goCopy.innerHTML = youWon
        ? `You outdrove the CPU <b>${a}–${b}</b>. The arena is yours.`
        : `The CPU took the duel <b>${b}–${a}</b>. Run it back?`;
    }
    const guest = G.online && NET.role === 'guest';
    ui.redeployBtn.textContent = guest ? 'REQUEST REMATCH' : 'REMATCH';
    ui.goMicro.innerHTML = `<b>ENTER</b> ${guest ? 'REQUEST REMATCH' : 'REMATCH'} &nbsp;·&nbsp; <b>M</b> SOUND`;
    ui.gameover.classList.remove('hidden');
  }

  // ---------- player update ----------
  function updatePlayer(p, dt) {
    p.invuln = Math.max(0, p.invuln - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt * 4);
    p.muzzle = Math.max(0, p.muzzle - dt);
    p.crashCd = Math.max(0, (p.crashCd || 0) - dt);

    if (p.state !== 'alive') {
      p.vx *= Math.exp(-2.6 * dt);
      p.vy *= Math.exp(-2.6 * dt);
      if (G.mode === 'duel') {
        p.respawnT -= dt;
        p.smokeT -= dt;
        if (p.smokeT <= 0) {
          p.smokeT = .18;
          smoke(p.x + rnd(14, -14), p.y + rnd(14, -14), '#ff7385', .5);
        }
        if (p.respawnT <= 0) respawnDuelPlayer(p);
        return;
      }
      if (p.state === 'downed') {
        p.bleed -= dt;
        p.smokeT -= dt;
        if (p.smokeT <= 0) {
          p.smokeT = .2;
          smoke(p.x + rnd(16, -16), p.y + rnd(16, -16), '#ff7385', .6);
          if (Math.random() < .3) spark(p.x, p.y, '#ffb03d', 1, 70);
        }

        let rescuers = 0;
        for (const q of G.players) {
          if (q === p || q.state !== 'alive') continue;
          const d = Math.hypot(q.x - p.x, q.y - p.y);
          const qspeed = Math.hypot(q.vx, q.vy);
          if (d < 128 && qspeed < 225) rescuers++;
        }
        if (rescuers > 0) {
          p.reviving = true;
          p.revive = Math.min(1, p.revive + dt * .56 * rescuers);
          if (p.revive >= 1) revivePlayer(p);
        } else {
          p.reviving = false;
          p.revive = Math.max(0, p.revive - dt * .12);
        }

        if (p.state === 'downed' && p.bleed <= 0) {
          p.state = 'out';
          p.revive = 0;
          addText(p.x, p.y - 32, 'RIDER OFFLINE', '#ff8b9a', 1.6, 13);
          if (G.players.every(q => q.state !== 'alive')) endGame();
        }
      }
      return;
    }

    const inp = getInput(p);
    p.input = inp;
    p.throttle = inp.throttle;
    p.steer = inp.steer;
    p.fire = inp.fire;
    p.boost = inp.boost;

    // steering
    const fwdX = Math.cos(p.angle);
    const fwdY = Math.sin(p.angle);
    let forward = p.vx * fwdX + p.vy * fwdY;
    let lateral = p.vx * -fwdY + p.vy * fwdX;

    const speedFactor = clamp(Math.abs(forward) / 245, .22, 1);
    const reverseFlip = forward < -14 ? -1 : 1;
    p.angle += inp.steer * 2.95 * speedFactor * reverseFlip * dt;

    // boost
    if (p.boostLock > 0) p.boostLock -= dt;
    const wantBoost = p.boost && p.boostFuel > 1 && p.boostLock <= 0;
    p.boosting = wantBoost;
    if (wantBoost) {
      p.boostFuel -= 34 * dt;
      if (p.boostFuel <= 0) {
        p.boostFuel = 0;
        p.boostLock = .7;
        p.boosting = false;
        toast('BOOST EMPTY · RECHARGING');
      }
      p.engineT -= dt;
      if (p.engineT <= 0) {
        p.engineT = .025;
        const bx = p.x - Math.cos(p.angle) * 31;
        const by = p.y - Math.sin(p.angle) * 31;
        const a = p.angle + Math.PI + rnd(.4, -.4);
        G.particles.push({
          x: bx, y: by, vx: Math.cos(a) * rnd(170, 60) + p.vx * .15,
          vy: Math.sin(a) * rnd(170, 60) + p.vy * .15,
          life: .28, max: .28, size: rnd(4.5, 2), color: Math.random() < .5 ? p.color : '#ffffff',
          type: 'spark', drag: 2.2
        });
      }
      Sfx.boost();
    } else if (p.boostFuel < 100) {
      p.boostFuel = Math.min(100, p.boostFuel + 11.5 * dt);
    }

    // longitudinal motion
    if (inp.throttle > 0) {
      forward += (p.boosting ? 860 : 545) * inp.throttle * dt;
    } else if (inp.throttle < 0) {
      if (forward > 25) forward -= 820 * dt;
      else forward -= 325 * dt;
    } else if (p.boosting) {
      forward += 430 * dt;
    }

    forward *= Math.exp(-(inp.throttle === 0 ? 1.35 : .34) * dt);
    forward = clamp(forward, -172, p.boosting ? 548 : 388);
    lateral *= Math.exp(-7.2 * dt);

    const ndx = Math.cos(p.angle);
    const ndy = Math.sin(p.angle);
    p.vx = ndx * forward - ndy * lateral;
    p.vy = ndy * forward + ndx * lateral;
    p.speed = forward;

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // arena bounds
    const bR = p.radius + 15;
    if (p.x < bR) { p.x = bR; if (p.vx < 0) p.vx *= -.34; G.shake = Math.max(G.shake, .12); }
    if (p.x > ARENA.w - bR) { p.x = ARENA.w - bR; if (p.vx > 0) p.vx *= -.34; G.shake = Math.max(G.shake, .12); }
    if (p.y < bR) { p.y = bR; if (p.vy < 0) p.vy *= -.34; G.shake = Math.max(G.shake, .12); }
    if (p.y > ARENA.h - bR) { p.y = ARENA.h - bR; if (p.vy > 0) p.vy *= -.34; G.shake = Math.max(G.shake, .12); }

    // rocks
    for (const r of G.rocks) {
      const dx = p.x - r.x;
      const dy = p.y - r.y;
      const d = Math.hypot(dx, dy);
      const min = p.radius + r.r * .86;
      if (d < min && d > .001) {
        const nx = dx / d;
        const ny = dy / d;
        p.x = r.x + nx * min;
        p.y = r.y + ny * min;
        const vn = p.vx * nx + p.vy * ny;
        if (vn < 0) {
          p.vx -= vn * nx * 1.25;
          p.vy -= vn * ny * 1.25;
          if (-vn > 180) {
            for (let i = 0; i < 3; i++) spark(p.x - nx * 16, p.y - ny * 16, '#8fe9ff', 2, 220);
            G.shake = Math.max(G.shake, Math.min(.45, -vn / 1200));
          }
        }
        p.vx *= .94;
        p.vy *= .94;
      }
    }

    // skids and engine dust
    p.skidT -= dt;
    if (p.skidT <= 0 && (Math.abs(lateral) > 62 || (Math.abs(inp.steer) > .55 && Math.abs(forward) > 165))) {
      p.skidT = .048;
      const ca = Math.cos(p.angle);
      const sa = Math.sin(p.angle);
      for (const side of [-11, 11]) {
        G.skids.push({
          x: p.x - ca * 20 - sa * side,
          y: p.y - sa * 20 + ca * side,
          angle: p.angle,
          life: 4.5,
          max: 4.5,
          width: 3.2
        });
      }
      if (G.skids.length > 900) G.skids.splice(0, 80);
    }
    if (inp.throttle > .2 && Math.abs(forward) > 30) {
      p.engineT -= dt;
      if (p.engineT <= 0) {
        p.engineT = .055;
        const bx = p.x - ndx * 28 + rnd(5, -5);
        const by = p.y - ndy * 28 + rnd(5, -5);
        G.particles.push({
          x: bx, y: by, vx: -ndx * rnd(55, 15) + rnd(25, -25),
          vy: -ndy * rnd(55, 15) + rnd(25, -25),
          life: .45, max: .45, size: rnd(4, 2), color: '150,170,175',
          type: 'smoke', drag: 1.4, grow: 2
        });
      }
    }

    // auto-aim turret
    const target = G.mode === 'duel' ? nearestOpponent(p, 780) : nearestEnemy(p.x, p.y, 670);
    p.target = target;
    let aim = p.angle;
    if (target) {
      let aimX = target.x;
      let aimY = target.y;
      // Human drivers lead moving targets; CPU cars aim at the current position.
      if (!p.isCpu) {
        const lead = Math.hypot(target.x - p.x, target.y - p.y) / 1120 * .92;
        aimX += target.vx * lead;
        aimY += target.vy * lead;
      }
      aim = angleTo(p.x, p.y, aimX, aimY);
    }
    p.gunAngle = turnToward(p.gunAngle, aim, (target ? 9.5 : 4.8) * dt);

    p.fireCd -= dt;
    if (inp.fire && p.fireCd <= 0) {
      p.fireCd = .145;
      firePlayerBullet(p);
    }
  }

  function resolvePlayerContacts() {
    for (let i = 0; i < G.players.length; i++) {
      const a = G.players[i];
      if (a.state !== 'alive') continue;
      for (let j = i + 1; j < G.players.length; j++) {
        const b = G.players[j];
        if (b.state !== 'alive') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.radius + b.radius + 2;
        if (d < min && d > .001) {
          const nx = dx / d;
          const ny = dy / d;
          const push = (min - d) * .5;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rel < 0) {
            a.vx += nx * rel * .3;
            a.vy += ny * rel * .3;
            b.vx -= nx * rel * .3;
            b.vy -= ny * rel * .3;
          }
        }
      }
    }
  }

  function firePlayerBullet(p) {
    const spreadMax = p.isCpu ? .06 : .022;
    const spread = rnd(spreadMax, -spreadMax);
    const a = p.gunAngle + spread;
    const mx = p.x + Math.cos(p.gunAngle) * 38;
    const my = p.y + Math.sin(p.gunAngle) * 38;
    const dmg = G.mode === 'duel' ? 7 : 8.4 * (1 + (G.wave - 1) * .047);
    G.bullets.push({
      x: mx, y: my,
      vx: Math.cos(a) * 1120,
      vy: Math.sin(a) * 1120,
      life: .72,
      r: 3,
      dmg,
      owner: p.idx,
      color: p.color,
      rgb: p.rgb
    });
    p.muzzle = .07;
    for (let i = 0; i < 3; i++) {
      const sa = a + rnd(.3, -.3);
      G.particles.push({
        x: mx, y: my, vx: Math.cos(sa) * rnd(310, 90), vy: Math.sin(sa) * rnd(310, 90),
        life: .12, max: .12, size: rnd(2.6, 1), color: p.color, type: 'spark', drag: 4
      });
    }
    Sfx.shoot(p.idx);
  }

  // ---------- enemy update ----------
  function updateEnemy(e, dt) {
    if (e.dead) return;
    e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
    e.muzzle = Math.max(0, e.muzzle - dt);
    e.spawnT = Math.max(0, e.spawnT - dt);
    const target = nearestPlayer(e.x, e.y);
    if (!target) {
      e.vx *= Math.exp(-2 * dt);
      e.vy *= Math.exp(-2 * dt);
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      return;
    }

    const dx = target.x - e.x;
    const dy = target.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const aim = Math.atan2(dy, dx);

    let moveAngle = aim;
    if (e.type === 'gunner') {
      if (d > 420) moveAngle = aim;
      else if (d < 255) moveAngle = aim + Math.PI;
      else moveAngle = aim + e.strafeDir * Math.PI * .5;
    } else if (e.type === 'boss') {
      if (d > 520) moveAngle = aim;
      else if (d < 330) moveAngle = aim + Math.PI;
      else moveAngle = aim + e.strafeDir * .72;
    } else if (e.type === 'buggy') {
      moveAngle = aim + Math.sin(G.time * 2.1 + e.phase) * .12;
    }

    if (e.spawnT <= 0) {
      e.vx += Math.cos(moveAngle) * e.accel * dt;
      e.vy += Math.sin(moveAngle) * e.accel * dt;
    }
    e.vx *= Math.exp(-1.35 * dt);
    e.vy *= Math.exp(-1.35 * dt);
    const spd = Math.hypot(e.vx, e.vy);
    if (spd > e.speed) {
      e.vx = e.vx / spd * e.speed;
      e.vy = e.vy / spd * e.speed;
    }
    e.x += e.vx * dt;
    e.y += e.vy * dt;

    e.angle = turnToward(e.angle, moveAngle, (e.type === 'boss' ? 1.8 : 4.2) * dt);
    e.turretAngle = turnToward(e.turretAngle || aim, aim, (e.type === 'boss' ? 2.6 : 5.8) * dt);

    // walls
    const bR = e.radius + 16;
    if (e.x < bR) { e.x = bR; e.vx = Math.abs(e.vx) * .3; }
    if (e.x > ARENA.w - bR) { e.x = ARENA.w - bR; e.vx = -Math.abs(e.vx) * .3; }
    if (e.y < bR) { e.y = bR; e.vy = Math.abs(e.vy) * .3; }
    if (e.y > ARENA.h - bR) { e.y = ARENA.h - bR; e.vy = -Math.abs(e.vy) * .3; }

    // rocks
    for (const r of G.rocks) {
      const rx = e.x - r.x;
      const ry = e.y - r.y;
      const rd = Math.hypot(rx, ry);
      const min = e.radius + r.r * .86;
      if (rd < min && rd > .001) {
        const nx = rx / rd;
        const ny = ry / rd;
        e.x = r.x + nx * min;
        e.y = r.y + ny * min;
        const vn = e.vx * nx + e.vy * ny;
        if (vn < 0) {
          e.vx -= vn * nx * 1.1;
          e.vy -= vn * ny * 1.1;
        }
      }
    }

    // contact
    if (e.spawnT <= 0) {
      const contactDist = e.radius + target.radius;
      if (d < contactDist + 2 && target.invuln <= 0) {
        damagePlayer(target, e.contact, e.x, e.y);
        const nx = dx / d;
        const ny = dy / d;
        target.vx += nx * (e.type === 'boss' ? 430 : 250);
        target.vy += ny * (e.type === 'boss' ? 430 : 250);
        e.vx -= nx * 180;
        e.vy -= ny * 180;
        if (e.type !== 'boss') G.shake = Math.max(G.shake, .35);
      }
    }

    // weapons
    if (e.spawnT <= 0) {
      if (e.type === 'gunner') {
        e.fireCd -= dt;
        if (e.fireCd <= 0 && d < 620) {
          e.fireCd = 1.45 + Math.random() * .65;
          const lead = d / 520 * .32;
          const fa = Math.atan2(
            target.y + target.vy * lead - e.y,
            target.x + target.vx * lead - e.x
          ) + rnd(.055, -.055);
          fireEnemyBullet(e, fa, 510, 8, 5.5);
          e.muzzle = .09;
        }
      } else if (e.type === 'boss') {
        e.fireCd -= dt;
        e.burstCd -= dt;
        if (e.fireCd <= 0 && d < 760) {
          e.fireCd = 1.65;
          const base = angleTo(e.x, e.y, target.x, target.y);
          [-.14, 0, .14].forEach(off => fireEnemyBullet(e, base + off, 470, 9, 7));
          e.muzzle = .12;
        }
        if (e.burstCd <= 0) {
          e.burstCd = 3.5;
          const n = 16;
          const start = rnd(TAU);
          for (let i = 0; i < n; i++) {
            fireEnemyBullet(e, start + i / n * TAU, 290, 7, 6);
          }
          G.shake = Math.max(G.shake, .36);
        }
      }
    }

    // exhaust
    e.trailT -= dt;
    if (e.trailT <= 0) {
      e.trailT = .07;
      if (Math.random() < .7) {
        const a = e.angle + Math.PI + rnd(.35, -.35);
        G.particles.push({
          x: e.x + Math.cos(e.angle) * -20, y: e.y + Math.sin(e.angle) * -20,
          vx: Math.cos(a) * rnd(70, 20), vy: Math.sin(a) * rnd(70, 20),
          life: .38, max: .38, size: rnd(3.4, 1.6), color: '120,110,125',
          type: 'smoke', drag: 1.6, grow: 1.4
        });
      }
    }
  }

  function separateEnemies() {
    for (let i = 0; i < G.enemies.length; i++) {
      const a = G.enemies[i];
      if (a.dead) continue;
      for (let j = i + 1; j < G.enemies.length; j++) {
        const b = G.enemies[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = a.radius + b.radius;
        if (d < min && d > .001) {
          const nx = dx / d;
          const ny = dy / d;
          const push = (min - d) * .38;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  function fireEnemyBullet(e, angle, speed, dmg, r) {
    G.ebullets.push({
      x: e.x + Math.cos(angle) * (e.radius + 5),
      y: e.y + Math.sin(angle) * (e.radius + 5),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 2.3,
      r,
      dmg,
      color: e.type === 'boss' ? '#e46bff' : '#ffb04c'
    });
    if (G.ebullets.length > 320) G.ebullets.splice(0, 40);
    Sfx.enemyShoot(e.type === 'boss');
  }

  function updateBullets(dt) {
    for (let i = G.bullets.length - 1; i >= 0; i--) {
      const b = G.bullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let dead = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > ARENA.w || b.y > ARENA.h;
      if (!dead) {
        for (const r of G.rocks) {
          if (Math.hypot(b.x - r.x, b.y - r.y) < r.r * .86 + b.r) {
            for (let s = 0; s < 2; s++) spark(b.x, b.y, b.color, 1, 160);
            dead = true;
            break;
          }
        }
      }
      if (!dead && G.mode === 'duel') {
        const shooter = G.players.find(s => s.idx === b.owner);
        const shooterSide = shooter ? duelSideOf(shooter) : -1;
        for (const q of G.players) {
          if (q.idx === b.owner || q.state !== 'alive') continue;
          if (shooterSide >= 0 && duelSideOf(q) === shooterSide) continue;
          if (Math.hypot(b.x - q.x, b.y - q.y) < q.radius + b.r) {
            if (shooter) shooter.damage += b.dmg;
            damagePlayer(q, b.dmg, b.x, b.y);
            dead = true;
            break;
          }
        }
      }
      if (!dead) {
        for (const e of G.enemies) {
          if (e.dead) continue;
          if (Math.hypot(b.x - e.x, b.y - e.y) < e.radius + b.r) {
            hitEnemy(e, b.dmg, G.players[b.owner]);
            dead = true;
            break;
          }
        }
      }
      if (dead) G.bullets.splice(i, 1);
    }
  }

  function updateEnemyBullets(dt) {
    for (let i = G.ebullets.length - 1; i >= 0; i--) {
      const b = G.ebullets[i];
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let dead = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > ARENA.w || b.y > ARENA.h;
      if (!dead) {
        for (const r of G.rocks) {
          if (Math.hypot(b.x - r.x, b.y - r.y) < r.r * .86 + b.r) {
            for (let s = 0; s < 2; s++) spark(b.x, b.y, '#ffb04c', 1, 130);
            dead = true;
            break;
          }
        }
      }
      if (!dead) {
        for (const p of G.players) {
          if (p.state !== 'alive') continue;
          if (Math.hypot(b.x - p.x, b.y - p.y) < p.radius + b.r) {
            damagePlayer(p, b.dmg, b.x, b.y);
            dead = true;
            break;
          }
        }
      }
      if (dead) {
        if (b.life > 0 && Math.random() < .5) spark(b.x, b.y, b.color, 2, 130);
        G.ebullets.splice(i, 1);
      }
    }
  }

  function hitEnemy(e, dmg, p) {
    if (e.dead) return;
    e.hp -= dmg;
    e.hitFlash = 1;
    if (p) p.damage += dmg;
    spark(e.x + rnd(8, -8), e.y + rnd(8, -8), e.color, 1, 160);
    if (e.hp <= 0) killEnemy(e, p);
  }

  function killEnemy(e, p) {
    if (e.dead) return;
    e.dead = true;
    G.kills++;
    if (p) p.kills++;
    G.score += e.score;
    const big = e.type === 'boss';
    explosion(e.x, e.y, e.color, big ? 2.3 : e.type === 'tank' ? 1.35 : .85);
    G.shake = Math.max(G.shake, big ? 1.45 : e.type === 'tank' ? .65 : .25);
    Sfx.explode(big);
    if (big) {
      showBanner('TITAN DOWN', 'BOSS DESTROYED', `+${e.score} · SECTOR STABILIZING`, 3.4, 'clear');
      dropPickup(e.x, e.y, 'repair');
      dropPickup(e.x + 35, e.y - 20, 'boost');
      dropPickup(e.x - 35, e.y + 15, 'repair');
    } else {
      if (Math.random() < e.drop) dropPickup(e.x, e.y, Math.random() < .45 ? 'repair' : 'boost');
    }
    if (big || e.type === 'tank') {
      addText(e.x, e.y - e.radius - 12, e.type === 'boss' ? 'TITAN DOWN' : 'TANK DOWN', e.color, 1.5, 13);
    }
  }

  function updatePickups(dt) {
    for (let i = G.pickups.length - 1; i >= 0; i--) {
      const p = G.pickups[i];
      p.life -= dt;
      p.bob += dt * 2.4;
      let dead = p.life <= 0;
      if (!dead) {
        for (const pl of G.players) {
          if (pl.state !== 'alive') continue;
          if (Math.hypot(pl.x - p.x, pl.y - p.y) < pl.radius + 25) {
            if (p.type === 'repair') {
              if (pl.hp >= pl.maxHp) G.score += 100;
              pl.hp = Math.min(pl.maxHp, pl.hp + 34);
              addText(pl.x, pl.y - 34, 'HULL +34', '#9dff9b', 1.1, 11);
            } else {
              pl.boostFuel = 100;
              addText(pl.x, pl.y - 34, 'BOOST FULL', '#7dfaff', 1.1, 11);
            }
            Sfx.pickup(p.type);
            shockwave(p.x, p.y, p.type === 'repair' ? '#8dff9b' : '#7dfaff', 30, .4);
            dead = true;
            break;
          }
        }
      }
      if (dead) G.pickups.splice(i, 1);
    }
  }

  function dropPickup(x, y, type) {
    let px = x + rnd(20, -20);
    let py = y + rnd(20, -20);
    // Keep drops reachable: nudge them out of rocks and away from the arena walls.
    for (const r of G.rocks) {
      const dx = px - r.x, dy = py - r.y;
      const d = Math.hypot(dx, dy) || 1;
      const min = r.r * .86 + 22;
      if (d < min) {
        px = r.x + (dx / d) * min;
        py = r.y + (dy / d) * min;
      }
    }
    px = clamp(px, 40, ARENA.w - 40);
    py = clamp(py, 40, ARENA.h - 40);
    G.pickups.push({
      x: px,
      y: py,
      type,
      life: 18,
      max: 18,
      bob: rnd(TAU),
      angle: rnd(TAU)
    });
  }

  // ---------- fx ----------
  function spark(x, y, color, count = 1, speed = 200) {
    for (let i = 0; i < count; i++) {
      const a = rnd(TAU);
      const v = rnd(speed, speed * .18);
      G.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rnd(.42, .16),
        max: .42,
        size: rnd(2.4, .8),
        color,
        type: 'spark',
        drag: 3.2
      });
    }
    if (G.particles.length > 1000) G.particles.splice(0, 100);
  }

  function smoke(x, y, color, scale = 1) {
    G.particles.push({
      x: x + rnd(8, -8),
      y: y + rnd(8, -8),
      vx: rnd(22, -22),
      vy: rnd(22, -22) - 10,
      life: rnd(1.1, .5) * scale,
      max: 1.1 * scale,
      size: rnd(8, 3) * scale,
      grow: rnd(17, 8) * scale,
      color,
      type: 'smoke',
      drag: .8
    });
    if (G.particles.length > 1000) G.particles.splice(0, 100);
  }

  function shockwave(x, y, color, radius = 48, strength = .7) {
    G.particles.push({
      x, y, vx: 0, vy: 0,
      life: .48,
      max: .48,
      size: radius * .2,
      grow: radius * 2.2 * strength,
      color,
      type: 'ring',
      drag: 0
    });
  }

  function explosion(x, y, color, scale = 1) {
    const n = Math.floor(18 * scale);
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU);
      const v = rnd(430, 70) * scale;
      G.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: rnd(.7, .2),
        max: .7,
        size: rnd(3.4, 1.1) * Math.min(scale, 1.8),
        color: Math.random() < .3 ? '#fff4d4' : color,
        type: 'spark',
        drag: 2.4
      });
    }
    for (let i = 0; i < Math.ceil(7 * scale); i++) {
      smoke(x + rnd(16, -16), y + rnd(16, -16), Math.random() < .5 ? color : '90,80,105', scale * 1.2);
    }
    shockwave(x, y, color, 58 * scale, scale);
    G.particles.push({
      x, y, vx: 0, vy: 0,
      life: .14, max: .14,
      size: 30 * scale, color: '#fff5e0', type: 'flash', drag: 0
    });
  }

  function addText(x, y, text, color, life = 1.3, size = 12) {
    G.texts.push({ x, y, text, color, life, max: life, size, vy: -26 });
    if (G.texts.length > 45) G.texts.shift();
  }

  function updateParticles(dt) {
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const p = G.particles[i];
      p.life -= dt;
      if (p.type === 'ring') {
        p.size += p.grow * dt;
      } else if (p.type === 'flash') {
        p.size += 120 * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const drag = Math.exp(-(p.drag || 0) * dt);
        p.vx *= drag;
        p.vy *= drag;
        if (p.type === 'smoke') p.size += p.grow * dt;
      }
      if (p.life <= 0) G.particles.splice(i, 1);
    }
  }

  function updateTexts(dt) {
    for (let i = G.texts.length - 1; i >= 0; i--) {
      const t = G.texts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      t.vy *= Math.exp(-2.8 * dt);
      if (t.life <= 0) G.texts.splice(i, 1);
    }
  }

  function updateSkids(dt) {
    for (let i = G.skids.length - 1; i >= 0; i--) {
      const s = G.skids[i];
      s.life -= dt;
      if (s.life <= 0) G.skids.splice(i, 1);
    }
  }

  // ---------- banner / toast ----------
  function showBanner(kicker, title, sub, time = 2.8, theme = '') {
    ui.bannerKicker.textContent = kicker;
    ui.bannerTitle.textContent = title;
    ui.bannerSub.textContent = sub;
    ui.banner.className = 'banner show' + (theme ? ' ' + theme : '');
    G.bannerT = time;
    if (NET.role === 'host' && G.online) NET.events.push({ k: 'b', kk: kicker, t: title, s: sub, d: time, th: theme });
  }

  function updateBanner(dt) {
    if (G.bannerT > 0) {
      G.bannerT -= dt;
      if (G.bannerT <= 0) ui.banner.classList.remove('show');
    }
  }

  function toast(message, time = 2) {
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    G.toastT = time;
    if (NET.role === 'host' && G.online) NET.events.push({ k: 't', m: message, d: time });
  }

  function updateToast(dt) {
    if (G.toastT > 0) {
      G.toastT -= dt;
      if (G.toastT <= 0) ui.toast.classList.remove('show');
    }
  }

  // ---------- camera ----------
  function updateCamera(dt) {
    const pts = G.mode === 'duel' ? G.players : G.players.filter(p => p.state !== 'out');
    const list = pts.length ? pts : G.players;
    if (!list.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of list) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const spanX = maxX - minX;
    const spanY = maxY - minY;
    const targetZoom = clamp(Math.min(W / (spanX + 560), (H * .94) / (spanY + 440), 1.05), .62, 1.05);
    const tx = (minX + maxX) * .5;
    const ty = (minY + maxY) * .5;
    const ease = 1 - Math.exp(-4.4 * dt);
    G.camera.x = lerp(G.camera.x, tx, ease);
    G.camera.y = lerp(G.camera.y, ty, ease);
    G.camera.zoom = lerp(G.camera.zoom, targetZoom, 1 - Math.exp(-2.9 * dt));

    const halfW = W / (2 * G.camera.zoom);
    const halfH = H / (2 * G.camera.zoom);
    G.camera.x = halfW * 2 >= ARENA.w ? ARENA.cx : clamp(G.camera.x, halfW, ARENA.w - halfW);
    G.camera.y = halfH * 2 >= ARENA.h ? ARENA.cy : clamp(G.camera.y, halfH, ARENA.h - halfH);
  }

  function updateAttract(dt) {
    G.menuT += dt;
    const t = G.menuT;
    G.players.forEach((p, i) => {
      const a = t * .33 + i * TAU / 3;
      p.x = ARENA.cx + Math.cos(a) * 260;
      p.y = ARENA.cy + Math.sin(a) * 160;
      p.angle = a + Math.PI / 2;
      p.gunAngle = p.angle + Math.sin(t * .75 + i * 1.7) * .3;
      p.vx = -Math.sin(a) * 90;
      p.vy = Math.cos(a) * 65;
      p.boosting = false;
      p.hp = 100;
      p.engineT -= dt;
      if (p.engineT <= 0) {
        p.engineT = .05;
        G.particles.push({
          x: p.x - Math.cos(p.angle) * 27, y: p.y - Math.sin(p.angle) * 27,
          vx: rnd(18, -18), vy: rnd(18, -18),
          life: .5, max: .5, size: rnd(3.8, 1.8), color: '130,150,160',
          type: 'smoke', drag: 1.2, grow: 1.4
        });
      }
    });
    updateParticles(dt);
    updateTexts(dt);
    updateSkids(dt);
    const zoom = clamp(Math.min(W / 1700, H / 1000), .56, .98);
    G.camera.x = lerp(G.camera.x, ARENA.cx, 1 - Math.exp(-2 * dt));
    G.camera.y = lerp(G.camera.y, ARENA.cy, 1 - Math.exp(-2 * dt));
    G.camera.zoom = lerp(G.camera.zoom, zoom, 1 - Math.exp(-2 * dt));
    G.shake *= Math.exp(-4 * dt);
  }

  function updateDeathScene(dt) {
    G.hurt = Math.max(0, G.hurt - dt * 1.2);
    G.shake *= Math.exp(-4.4 * dt);
    updateParticles(dt);
    updateTexts(dt);
    updateSkids(dt);
    updateBanner(dt);
    updateCamera(dt);
  }

  // ---------- main update ----------
  function update(dt) {
    G.time += dt;
    G.runTime += dt;
    G.hurt = Math.max(0, G.hurt - dt * 2.15);
    G.shake *= Math.exp(-6 * dt);
    if (G.shake < .015) G.shake = 0;
    if (G.hintT > 0) {
      G.hintT -= dt;
      if (G.hintT <= 0) ui.hint.classList.remove('show');
    }
    updateBanner(dt);
    updateToast(dt);
    if (G.mode === 'duel') updateDuel(dt);
    else updateWave(dt);

    G.players.forEach(p => updatePlayer(p, dt));
    resolvePlayerContacts();
    G.enemies.forEach(e => updateEnemy(e, dt));
    separateEnemies();
    updateBullets(dt);
    updateEnemyBullets(dt);
    updatePickups(dt);
    updateParticles(dt);
    updateTexts(dt);
    updateSkids(dt);

    G.enemies = G.enemies.filter(e => !e.dead && e.hp > 0);

    if (G.mode !== 'duel' && G.state === 'playing' && G.waveState === 'active' && G.spawnQueue.length === 0 && G.enemies.length === 0) {
      clearWave();
    }
    updateCamera(dt);
  }

  // ---------- HUD ----------
  function updateHud() {
    const duel = G.mode === 'duel' ? G.duel : null;

    if (duel) {
      const type = duel.type || G.duelType;
      const rightLabel = type === 'local' ? 'P2' : 'CPU';
      ui.squadLabel.textContent = G.online ? 'ONLINE LINK' : 'DUEL LINK';
      ui.squad.textContent = type === 'local'
        ? (G.online ? 'P1 VS P2 · ONLINE' : 'P1 VS P2')
        : (G.online ? 'ONLINE 2 RIDERS VS CPU' : '2 RIDERS VS CPU');
      ui.waveLabel.textContent = 'DUEL';
      ui.waveNum.textContent = `${duel.scores[0]} : ${duel.scores[1]}`;
      ui.waveFill.style.width = `${clamp(duel.scores[0] / duel.target, 0, 1) * 100}%`;
      ui.waveSub.textContent = `FIRST TO ${duel.target} TAKEDOWNS`;
      ui.threat.textContent = type === 'team' ? '2 V 1' : '1 V 1';
      ui.scoreLabel.textContent = type === 'local' ? 'P1 TAKEDOWNS' : type === 'team' ? 'SQUAD TAKEDOWNS' : 'YOUR TAKEDOWNS';
      ui.score.textContent = String(duel.scores[0]);
      ui.bestLabel.textContent = rightLabel;
      ui.best.textContent = String(duel.scores[1]);
    } else {
      ui.squadLabel.textContent = G.players.length === 2 ? 'DUO LINK' : 'SQUAD LINK';
      ui.scoreLabel.textContent = 'TEAM SCORE';
      ui.bestLabel.textContent = 'BEST';
      ui.waveLabel.textContent = 'WAVE';
      ui.score.textContent = scoreFmt(G.score);
      ui.best.textContent = scoreFmt(G.best);
      ui.waveNum.textContent = pad2(Math.max(1, G.wave));

      const remaining = G.spawnQueue.length + G.enemies.filter(e => !e.dead).length;
      let progress = 0;
      if (G.waveState === 'active') {
        progress = G.waveTotal ? 1 - remaining / G.waveTotal : 0;
        ui.waveSub.textContent = remaining > 0 ? `${remaining} HOSTILE${remaining === 1 ? '' : 'S'}` : 'SECTOR CLEAR';
        ui.threat.textContent = remaining > 0 ? `${remaining} HOSTILE${remaining === 1 ? '' : 'S'}` : 'CLEAR';
      } else if (G.waveState === 'cleared') {
        progress = 1;
        ui.waveSub.textContent = 'SECTOR CLEAR';
        ui.threat.textContent = 'CLEAR';
      } else {
        progress = 0;
        ui.waveNum.textContent = pad2(Math.max(1, G.wave + (G.wave > 0 ? 1 : 0)));
        ui.waveSub.textContent = G.wave === 0 ? 'INCOMING' : `NEXT WAVE ${pad2(G.wave + 1)}`;
        ui.threat.textContent = 'STANDBY';
      }
      ui.waveFill.style.width = `${clamp(progress, 0, 1) * 100}%`;

      const alive = G.players.filter(p => p.state === 'alive').length;
      ui.squad.textContent = `${alive} / ${G.players.length} ONLINE`;
    }

    ui.cards.forEach((c, i) => {
      const visible = i < G.players.length;
      c.root.classList.toggle('hidden', !visible);
      if (!visible) return;
      const p = G.players[i];
      if (!p) return;

      c.id.textContent = p.isCpu ? 'CPU' : `P${p.idx + 1}`;
      const isDown = !duel && p.state === 'downed';
      const isOut = p.state === 'out';
      c.root.classList.toggle('downed', isDown);
      c.root.classList.toggle('out', isOut);
      c.root.classList.toggle('reviving', isDown && p.reviving);
      c.status.classList.toggle('danger', isDown || isOut);
      c.status.classList.toggle('warn', p.state === 'alive' && p.hp / p.maxHp < .35);
      c.hp.classList.toggle('low', p.hp / p.maxHp < .35);

      if (duel && isOut) {
        c.status.textContent = `RESPAWN ${Math.max(0, Math.ceil(p.respawnT))}s`;
      } else if (isDown) {
        c.status.textContent = p.reviving
          ? `REVIVING ${Math.round(p.revive * 100)}%`
          : `DOWN ${Math.ceil(p.bleed)}s`;
      } else if (isOut) {
        c.status.textContent = 'OFFLINE';
      } else if (p.isCpu) {
        c.status.textContent = p.boosting ? 'CPU BOOST' : 'CPU PILOT';
      } else {
        c.status.textContent = p.boosting ? 'BOOSTING' : 'ONLINE';
      }

      c.hpFill.style.width = `${clamp(p.hp / p.maxHp, 0, 1) * 100}%`;
      c.hpNum.textContent = String(Math.ceil(p.hp));
      c.boostFill.style.width = `${clamp(p.boostFuel / 100, 0, 1) * 100}%`;
      c.kills.textContent = duel ? `TAKEDOWNS ${p.kills}` : `KILLS ${p.kills}`;
      c.revive.style.width = `${clamp(p.revive, 0, 1) * 100}%`;
      const joined = !!padSlots[i];
      c.pad.textContent = p.isCpu ? 'AUTO PILOT' : joined ? 'GAMEPAD' : 'KEYBOARD';
      c.pad.classList.toggle('linked', p.isCpu || joined);
    });
  }

  function drawMini() {
    const mw = mini.width;
    const mh = mini.height;
    mctx.clearRect(0, 0, mw, mh);
    mctx.fillStyle = 'rgba(3,7,14,.9)';
    mctx.fillRect(0, 0, mw, mh);

    const pad = 13;
    const s = Math.min((mw - pad * 2) / ARENA.w, (mh - pad * 2) / ARENA.h);
    const ox = (mw - ARENA.w * s) / 2;
    const oy = (mh - ARENA.h * s) / 2;
    const mx = (x) => ox + x * s;
    const my = (y) => oy + y * s;

    mctx.fillStyle = 'rgba(16,31,50,.75)';
    mctx.fillRect(mx(0), my(0), ARENA.w * s, ARENA.h * s);

    // grid
    mctx.strokeStyle = 'rgba(91,177,214,.09)';
    mctx.lineWidth = 1;
    for (let x = 0; x <= ARENA.w; x += 500) {
      mctx.beginPath(); mctx.moveTo(mx(x), my(0)); mctx.lineTo(mx(x), my(ARENA.h)); mctx.stroke();
    }
    for (let y = 0; y <= ARENA.h; y += 500) {
      mctx.beginPath(); mctx.moveTo(mx(0), my(y)); mctx.lineTo(mx(ARENA.w), my(y)); mctx.stroke();
    }

    // rocks
    mctx.fillStyle = 'rgba(101,169,190,.28)';
    for (const r of G.rocks) {
      mctx.beginPath();
      mctx.arc(mx(r.x), my(r.y), Math.max(1, r.r * s * .8), 0, TAU);
      mctx.fill();
    }

    // pickups
    for (const p of G.pickups) {
      mctx.fillStyle = p.type === 'repair' ? '#8dff9b' : '#7dfaff';
      mctx.fillRect(mx(p.x) - 1.5, my(p.y) - 1.5, 3, 3);
    }

    // enemies
    for (const e of G.enemies) {
      if (e.dead) continue;
      mctx.fillStyle = e.type === 'boss' ? '#e26bff' : e.color;
      const r = e.type === 'boss' ? 4.5 : e.type === 'tank' ? 3 : 2;
      mctx.beginPath();
      mctx.arc(mx(e.x), my(e.y), r, 0, TAU);
      mctx.fill();
    }

    // players
    for (const p of G.players) {
      if (p.state === 'out') continue;
      const px = mx(p.x);
      const py = my(p.y);
      if (p.state === 'downed') {
        mctx.strokeStyle = '#ff6378';
        mctx.lineWidth = 2;
        mctx.beginPath();
        mctx.arc(px, py, 4.5 + Math.sin(G.time * 7) * 1.3, 0, TAU);
        mctx.stroke();
        continue;
      }
      mctx.save();
      mctx.translate(px, py);
      mctx.rotate(p.angle);
      mctx.fillStyle = p.color;
      mctx.shadowColor = p.color;
      mctx.shadowBlur = 8;
      mctx.beginPath();
      mctx.moveTo(5.5, 0);
      mctx.lineTo(-3.5, 3.5);
      mctx.lineTo(-2, 0);
      mctx.lineTo(-3.5, -3.5);
      mctx.closePath();
      mctx.fill();
      mctx.restore();
    }

    if (G.players.length) {
      const zoom = G.camera.zoom;
      const vw = W / zoom;
      const vh = H / zoom;
      mctx.strokeStyle = 'rgba(217,245,255,.2)';
      mctx.lineWidth = 1;
      mctx.strokeRect(
        mx(G.camera.x - vw / 2),
        my(G.camera.y - vh / 2),
        vw * s,
        vh * s
      );
    }

    mctx.strokeStyle = 'rgba(98,202,255,.26)';
    mctx.lineWidth = 1;
    mctx.strokeRect(mx(0) + .5, my(0) + .5, ARENA.w * s - 1, ARENA.h * s - 1);
  }

  // ============================================================
  //  RENDER
  // ============================================================
  function render() {
    const t = G.state === 'menu' ? G.menuT : G.time;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = '#03050b';
    ctx.fillRect(0, 0, W, H);

    // soft screen-space horizon glow behind the arena
    const bg = ctx.createRadialGradient(W * .5, H * .38, 20, W * .5, H * .5, Math.max(W, H) * .8);
    bg.addColorStop(0, 'rgba(18,40,68,.28)');
    bg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const shakeX = (Math.random() * 2 - 1) * G.shake * 9;
    const shakeY = (Math.random() * 2 - 1) * G.shake * 9;

    ctx.save();
    ctx.translate(W / 2 + shakeX, H * .48 + shakeY);
    ctx.scale(G.camera.zoom, G.camera.zoom);
    ctx.translate(-G.camera.x, -G.camera.y);

    drawGround(t);
    drawSkids();
    drawRocks(t);
    drawPickups(t);
    drawTargeting(t);
    drawEnemies(t);
    drawPlayers(t);
    drawBullets();
    drawParticles();
    drawTexts();

    ctx.restore();

    drawOffscreenMarkers();

    if (G.hurt > .01) {
      const radius = Math.max(W, H) * .72;
      const g = ctx.createRadialGradient(W / 2, H / 2, radius * .3, W / 2, H / 2, radius);
      g.addColorStop(0, 'rgba(255,50,75,0)');
      g.addColorStop(.78, `rgba(255,38,66,${.12 * G.hurt})`);
      g.addColorStop(1, `rgba(255,28,55,${.54 * G.hurt})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // light vignette on the playfield
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .36, W / 2, H / 2, Math.max(W, H) * .74);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }

  function drawGround(t) {
    // arena slab
    ctx.fillStyle = '#07101d';
    ctx.fillRect(0, 0, ARENA.w, ARENA.h);

    const glow = ctx.createRadialGradient(ARENA.cx, ARENA.cy, 40, ARENA.cx, ARENA.cy, 1650);
    glow.addColorStop(0, 'rgba(29,63,102,.52)');
    glow.addColorStop(.46, 'rgba(11,26,47,.32)');
    glow.addColorStop(1, 'rgba(3,8,15,.9)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, ARENA.w, ARENA.h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, ARENA.w, ARENA.h);
    ctx.clip();

    // ring road
    ctx.strokeStyle = 'rgba(19,32,49,.7)';
    ctx.lineWidth = 132;
    ctx.beginPath();
    ctx.arc(ARENA.cx, ARENA.cy, 438, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(104,178,211,.09)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ARENA.cx, ARENA.cy, 504, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ARENA.cx, ARENA.cy, 372, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([16, 28]);
    ctx.strokeStyle = 'rgba(191,225,242,.11)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ARENA.cx, ARENA.cy, 438, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    // grid
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(92,157,192,.062)';
    ctx.beginPath();
    for (let x = 0; x <= ARENA.w; x += 120) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA.h);
    }
    for (let y = 0; y <= ARENA.h; y += 120) {
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA.w, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(110,191,229,.105)';
    ctx.beginPath();
    for (let x = 0; x <= ARENA.w; x += 600) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ARENA.h);
    }
    for (let y = 0; y <= ARENA.h; y += 600) {
      ctx.moveTo(0, y);
      ctx.lineTo(ARENA.w, y);
    }
    ctx.stroke();

    // central plaza
    ctx.fillStyle = 'rgba(7,17,30,.74)';
    ctx.beginPath();
    ctx.arc(ARENA.cx, ARENA.cy, 225, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(89,219,255,.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ARENA.cx, ARENA.cy, 226, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,61,158,.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ARENA.cx, ARENA.cy, 195, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([6, 14]);
    ctx.strokeStyle = 'rgba(181,240,255,.18)';
    ctx.beginPath();
    ctx.arc(ARENA.cx, ARENA.cy, 286, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    // faint arrow monolith at the plaza
    ctx.save();
    ctx.translate(ARENA.cx, ARENA.cy);
    ctx.strokeStyle = 'rgba(96,226,255,.17)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -82);
    ctx.lineTo(62, 40);
    ctx.lineTo(0, 16);
    ctx.lineTo(-62, 40);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(69,245,255,.035)';
    ctx.fill();
    ctx.restore();

    // ground scars
    for (const m of G.marks) {
      ctx.strokeStyle = `rgba(165,207,229,${m.alpha})`;
      ctx.fillStyle = `rgba(2,7,13,${m.alpha * 1.5})`;
      if (m.type === 'arc') {
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, m.a, m.a + 1.4);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(m.x, m.y, m.r, m.r * .5, m.a, 0, TAU);
        ctx.fill();
      }
    }

    // arena stencil
    ctx.save();
    ctx.globalAlpha = .075;
    ctx.fillStyle = '#c9f4ff';
    ctx.font = '900 92px "Arial Narrow","Bahnschrift Condensed",sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SECTOR 07', 90, ARENA.h - 92);
    ctx.font = '600 16px "Cascadia Mono",monospace';
    ctx.fillText('NEON RIDERS / CO-OP ARENA', 94, ARENA.h - 64);
    ctx.restore();

    // ambient dust
    for (const a of G.ambient) {
      const x = a.x + Math.sin(t * .12 + a.phase) * a.speed;
      const y = a.y + Math.cos(t * .09 + a.phase) * a.speed * .6;
      ctx.globalAlpha = a.a * (.7 + Math.sin(t * 1.4 + a.phase) * .3);
      ctx.fillStyle = '#bfeaff';
      ctx.beginPath();
      ctx.arc(x, y, a.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // perimeter
    ctx.strokeStyle = 'rgba(255,117,62,.16)';
    ctx.lineWidth = 22;
    ctx.strokeRect(11, 11, ARENA.w - 22, ARENA.h - 22);
    ctx.strokeStyle = 'rgba(75,199,255,.46)';
    ctx.lineWidth = 2;
    ctx.strokeRect(25, 25, ARENA.w - 50, ARENA.h - 50);
    ctx.strokeStyle = 'rgba(255,138,61,.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(37, 37, ARENA.w - 74, ARENA.h - 74);

    // corner brackets
    const corners = [[25, 25, 1, 1], [ARENA.w - 25, 25, -1, 1], [25, ARENA.h - 25, 1, -1], [ARENA.w - 25, ARENA.h - 25, -1, -1]];
    ctx.strokeStyle = 'rgba(255,153,73,.6)';
    ctx.lineWidth = 3;
    for (const [x, y, sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x + sx * 76, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * 76);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawSkids() {
    ctx.save();
    ctx.lineCap = 'round';
    for (const s of G.skids) {
      const a = (s.life / s.max) * .2;
      if (a <= 0) continue;
      ctx.strokeStyle = `rgba(1,4,9,${a})`;
      ctx.lineWidth = s.width;
      const dx = Math.cos(s.angle) * 5.5;
      const dy = Math.sin(s.angle) * 5.5;
      ctx.beginPath();
      ctx.moveTo(s.x - dx, s.y - dy);
      ctx.lineTo(s.x + dx, s.y + dy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRocks(t) {
    for (const r of G.rocks) {
      const edge = r.tone === 'pink' ? 'rgba(255,92,168,' : 'rgba(102,217,255,';
      ctx.save();
      ctx.translate(r.x, r.y);

      // shadow
      ctx.fillStyle = 'rgba(0,0,0,.38)';
      ctx.beginPath();
      r.verts.forEach((v, i) => {
        const x = v[0] + 8;
        const y = v[1] + 12;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();

      // outer glow contour
      ctx.strokeStyle = edge + '.07)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      r.verts.forEach((v, i) => {
        if (i === 0) ctx.moveTo(v[0], v[1]); else ctx.lineTo(v[0], v[1]);
      });
      ctx.closePath();
      ctx.stroke();

      // body
      const grad = ctx.createLinearGradient(-r.r, -r.r, r.r, r.r);
      grad.addColorStop(0, r.tone === 'pink' ? '#1b1525' : '#0d1a29');
      grad.addColorStop(.55, '#08111d');
      grad.addColorStop(1, '#040912');
      ctx.fillStyle = grad;
      ctx.beginPath();
      r.verts.forEach((v, i) => {
        if (i === 0) ctx.moveTo(v[0], v[1]); else ctx.lineTo(v[0], v[1]);
      });
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = edge + '.37)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // facets
      ctx.strokeStyle = edge + '.12)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const v = r.verts[(i * 2 + 1) % r.verts.length];
        ctx.beginPath();
        ctx.moveTo(v[0] * .15, v[1] * .15);
        ctx.lineTo(v[0] * .78, v[1] * .78);
        ctx.stroke();
      }
      ctx.fillStyle = edge + '.1)';
      ctx.beginPath();
      ctx.moveTo(-r.r * .16, -r.r * .22);
      ctx.lineTo(r.r * .18, -r.r * .4);
      ctx.lineTo(r.r * .08, -r.r * .03);
      ctx.closePath();
      ctx.fill();

      if (r.tone === 'pink') {
        ctx.globalAlpha = .17 + Math.sin(t * 1.1 + r.phase) * .06;
        ctx.fillStyle = '#ff3d9e';
        ctx.beginPath();
        ctx.arc(r.r * .2, -r.r * .1, r.r * .22, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }
  }

  function drawPickups(t) {
    for (const p of G.pickups) {
      const bob = Math.sin(t * 3 + p.bob) * 5;
      const y = p.y + bob;
      const color = p.type === 'repair' ? '#8dff9b' : '#7dfaff';
      const blink = p.life < 3 ? (.35 + Math.sin(t * 18) * .3) : 1;
      ctx.save();
      ctx.translate(p.x, y);
      ctx.globalAlpha = blink;

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.globalAlpha *= .28;
      ctx.beginPath();
      ctx.arc(0, 0, 22 + Math.sin(t * 4 + p.bob) * 2.5, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = blink;

      ctx.save();
      ctx.rotate(t * 1.2 + p.angle);
      ctx.fillStyle = color;
      ctx.globalAlpha = blink * .14;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(15, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(-15, 0);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = blink;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // icon
      ctx.fillStyle = color;
      if (p.type === 'repair') {
        ctx.fillRect(-2, -8, 4, 16);
        ctx.fillRect(-8, -2, 16, 4);
      } else {
        ctx.beginPath();
        ctx.moveTo(1, -10);
        ctx.lineTo(-6, 2);
        ctx.lineTo(-1, 2);
        ctx.lineTo(-3, 10);
        ctx.lineTo(7, -3);
        ctx.lineTo(1, -3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawTargeting(t) {
    for (const p of G.players) {
      if (p.state !== 'alive' || !p.target || !p.fire) continue;
      ctx.save();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = .09 + Math.sin(t * 12) * .03;
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 9]);
      ctx.beginPath();
      ctx.moveTo(p.x + Math.cos(p.gunAngle) * 42, p.y + Math.sin(p.gunAngle) * 42);
      ctx.lineTo(p.target.x, p.target.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  function rr(x, y, w, h, r) {
    const rad = Math.min(r, w * .5, h * .5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // ---------- enemies ----------
  function drawEnemies(t) {
    for (const e of G.enemies) {
      if (e.dead) continue;
      const spawnFade = e.spawnT > 0 ? .35 + (1 - e.spawnT / .55) * .65 : 1;

      ctx.save();
      ctx.globalAlpha = spawnFade;
      ctx.fillStyle = 'rgba(0,0,0,.46)';
      ctx.beginPath();
      ctx.ellipse(e.x + 6, e.y + 9, e.radius * 1.05, e.radius * .6, 0, 0, TAU);
      ctx.fill();

      if (e.spawnT > 0) {
        ctx.strokeStyle = e.color;
        ctx.globalAlpha = .32 + Math.sin(t * 25) * .12;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(e.x, e.y, e.radius + 15 + e.spawnT * 45, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = spawnFade;
      }

      ctx.translate(e.x, e.y);
      ctx.rotate(e.angle);

      if (e.type === 'buggy') drawBuggy(e);
      else if (e.type === 'gunner') drawGunner(e);
      else if (e.type === 'tank') drawTank(e);
      else drawBoss(e, t);

      if (!e.dead) {
        ctx.fillStyle = `rgba(255,255,255,${e.hitFlash * .5})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, e.radius * .92, e.radius * .56, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      if (e.type === 'gunner' || e.type === 'boss') {
        drawEnemyTurret(e);
      }

      drawEnemyHealth(e);
    }
  }

  function enemyWheels(offsets, color = '#090c12') {
    ctx.fillStyle = color;
    for (const [x, y, w, h] of offsets) {
      rr(x, y, w, h, 2);
      ctx.fill();
    }
  }

  function drawBuggy(e) {
    enemyWheels([[-14, -15, 12, 6], [10, -15, 12, 6], [-14, 9, 12, 6], [10, 9, 12, 6]]);
    const grad = ctx.createLinearGradient(-22, 0, 25, 0);
    grad.addColorStop(0, '#260a0d');
    grad.addColorStop(.65, '#59161a');
    grad.addColorStop(1, '#9b2d22');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-21, -11);
    ctx.lineTo(4, -13);
    ctx.lineTo(19, -8);
    ctx.lineTo(26, 0);
    ctx.lineTo(19, 8);
    ctx.lineTo(4, 13);
    ctx.lineTo(-21, 11);
    ctx.lineTo(-25, 6);
    ctx.lineTo(-25, -6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // spikes
    ctx.fillStyle = '#ff8b55';
    for (const sy of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.moveTo(24, sy - 2.2);
      ctx.lineTo(32, sy);
      ctx.lineTo(24, sy + 2.2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#160a0e';
    rr(-5, -7, 14, 14, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,142,84,.32)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,225,194,.75)';
    ctx.fillRect(22, -5, 2, 3);
    ctx.fillRect(22, 2, 2, 3);
  }

  function drawGunner(e) {
    enemyWheels([[-17, -16, 13, 6], [12, -16, 13, 6], [-17, 10, 13, 6], [12, 10, 13, 6]]);
    const grad = ctx.createLinearGradient(-24, 0, 25, 0);
    grad.addColorStop(0, '#2a160b');
    grad.addColorStop(.6, '#5e3214');
    grad.addColorStop(1, '#a85b1d');
    ctx.fillStyle = grad;
    rr(-25, -13, 48, 26, 5);
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,209,119,.38)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-17, -8);
    ctx.lineTo(15, -8);
    ctx.moveTo(-17, 8);
    ctx.lineTo(15, 8);
    ctx.stroke();

    ctx.fillStyle = '#120b07';
    rr(-9, -7, 15, 14, 3);
    ctx.fill();
    ctx.fillStyle = '#ffd17a';
    ctx.fillRect(20, -7, 2, 3);
    ctx.fillRect(20, 4, 2, 3);
  }

  function drawTank(e) {
    // treads
    ctx.fillStyle = '#090b10';
    rr(-25, -25, 47, 10, 3);
    ctx.fill();
    rr(-25, 15, 47, 10, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,124,130,.18)';
    ctx.lineWidth = 1;
    for (let x = -20; x < 20; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, -25);
      ctx.lineTo(x, -15);
      ctx.moveTo(x, 15);
      ctx.lineTo(x, 25);
      ctx.stroke();
    }

    const grad = ctx.createLinearGradient(-28, -18, 28, 18);
    grad.addColorStop(0, '#1d1118');
    grad.addColorStop(.55, '#49202b');
    grad.addColorStop(1, '#853040');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-28, -17);
    ctx.lineTo(12, -19);
    ctx.lineTo(28, -11);
    ctx.lineTo(30, 0);
    ctx.lineTo(28, 11);
    ctx.lineTo(12, 19);
    ctx.lineTo(-28, 17);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 1.7;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,113,129,.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-18, -12);
    ctx.lineTo(16, -12);
    ctx.lineTo(23, 0);
    ctx.lineTo(16, 12);
    ctx.lineTo(-18, 12);
    ctx.closePath();
    ctx.stroke();

    ctx.fillStyle = '#12070b';
    rr(-8, -9, 17, 18, 3);
    ctx.fill();
    ctx.fillStyle = '#ff6a75';
    ctx.fillRect(27, -12, 2, 5);
    ctx.fillRect(27, 7, 2, 5);

    // turret
    ctx.save();
    ctx.rotate((e.turretAngle || e.angle) - e.angle);
    ctx.fillStyle = '#2a1119';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#1b0c11';
    rr(7, -3, 25, 6, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,129,135,.45)';
    ctx.stroke();
    ctx.restore();
  }

  function drawBoss(e, t) {
    // rotating aura
    ctx.save();
    ctx.rotate(t * .24 + e.phase);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(TAU / 6);
      ctx.strokeStyle = `rgba(226,107,255,${.13 + Math.sin(t * 2 + i) * .04})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius + 19, -.24, .24);
      ctx.stroke();
    }
    ctx.restore();

    enemyWheels([[-31, -36, 17, 10], [18, -36, 17, 10], [-31, 26, 17, 10], [18, 26, 17, 10]], '#08080d');

    const grad = ctx.createLinearGradient(-55, -35, 55, 35);
    grad.addColorStop(0, '#160c24');
    grad.addColorStop(.5, '#341a4b');
    grad.addColorStop(1, '#71347d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-44, -26);
    ctx.lineTo(-9, -36);
    ctx.lineTo(28, -27);
    ctx.lineTo(53, -9);
    ctx.lineTo(56, 7);
    ctx.lineTo(34, 27);
    ctx.lineTo(-7, 35);
    ctx.lineTo(-43, 25);
    ctx.lineTo(-54, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = e.color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // armor ribs
    ctx.strokeStyle = 'rgba(226,107,255,.38)';
    ctx.lineWidth = 1.4;
    for (const off of [-22, 0, 22]) {
      ctx.beginPath();
      ctx.moveTo(-32, off * .75 - 8);
      ctx.lineTo(26, off * .75 - 4);
      ctx.stroke();
    }

    // core
    ctx.fillStyle = '#12081c';
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#e26bff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = `rgba(255,224,255,${.3 + Math.sin(t * 5) * .14})`;
    ctx.beginPath();
    ctx.arc(0, 0, 8 + Math.sin(t * 5) * 2, 0, TAU);
    ctx.fill();

    // front prongs
    ctx.fillStyle = '#c14ce7';
    for (const sy of [-19, 19]) {
      ctx.beginPath();
      ctx.moveTo(48, sy - 4);
      ctx.lineTo(66, sy);
      ctx.lineTo(48, sy + 4);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawEnemyTurret(e) {
    const a = e.turretAngle || e.angle;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(a);
    ctx.fillStyle = e.type === 'boss' ? '#1d0d2a' : '#1b120c';
    if (e.type === 'boss') {
      rr(-9, -12, 40, 7, 3);
      ctx.fill();
      rr(-9, 5, 40, 7, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,186,255,.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      rr(-7, -4, 31, 8, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,220,171,.48)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (e.muzzle > 0) {
      ctx.fillStyle = '#ffe7bd';
      ctx.globalAlpha = .75;
      ctx.beginPath();
      ctx.arc(e.type === 'boss' ? 37 : 29, 0, 5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = .22;
      ctx.beginPath();
      ctx.arc(e.type === 'boss' ? 37 : 29, 0, 15, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawEnemyHealth(e) {
    if (e.type !== 'boss' && e.type !== 'tank' && e.hp >= e.maxHp) return;
    const boss = e.type === 'boss';
    const w = boss ? 126 : 48;
    const h = boss ? 5 : 3;
    const x = e.x - w / 2;
    const y = e.y - e.radius - (boss ? 24 : 14);
    ctx.fillStyle = 'rgba(2,4,8,.68)';
    ctx.fillRect(x, y, w, h);
    const ratio = clamp(e.hp / e.maxHp, 0, 1);
    ctx.fillStyle = boss ? '#e26bff' : e.type === 'tank' ? '#ff3c65' : '#ff7a42';
    ctx.fillRect(x, y, w * ratio, h);
    ctx.strokeStyle = boss ? 'rgba(255,202,255,.3)' : 'rgba(255,214,190,.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
    if (boss) {
      ctx.font = '700 8px "Cascadia Mono",monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,224,255,.72)';
      ctx.fillText('TITAN', e.x, y - 5);
    }
  }

  // ---------- players ----------
  function drawPlayers(t) {
    for (const p of G.players) {
      if (p.state === 'out') {
        drawPlayerBody(p, true, .22);
        drawPlayerTag(p);
        continue;
      }
      if (p.state === 'downed') {
        drawDownedPlayer(p, t);
        continue;
      }

      // shadow
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.beginPath();
      ctx.ellipse(p.x + 5, p.y + 8, 29, 16, p.angle, 0, TAU);
      ctx.fill();

      if (p.boosting) drawBoostFlame(p, t);

      drawPlayerBody(p, false, 1);

      // turret
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.gunAngle);
      ctx.fillStyle = '#0a1420';
      ctx.beginPath();
      ctx.arc(0, 0, 8.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#15263a';
      rr(5, -3, 29, 6, 2);
      ctx.fill();
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = .6;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = p.color;
      ctx.fillRect(9, -1, 13, 2);
      if (p.muzzle > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.muzzle / .07 * .75;
        ctx.beginPath();
        ctx.arc(37, 0, 4.5, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = p.muzzle / .07 * .2;
        ctx.beginPath();
        ctx.arc(37, 0, 14, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();

      if (p.invuln > 0) {
        ctx.save();
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = .14 + Math.sin(t * 12) * .05;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 7]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 34 + Math.sin(t * 5) * 2, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }

      drawPlayerTag(p);
    }
  }

  function drawPlayerBody(p, dead = false, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);

    // wheels
    ctx.fillStyle = dead ? '#08090d' : '#060a10';
    for (const [x, y] of [[-17, -15], [13, -15], [-17, 9], [13, 9]]) {
      rr(x, y, 12, 6, 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(190,225,255,.08)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // hull
    const grad = ctx.createLinearGradient(-30, 0, 30, 0);
    if (dead) {
      grad.addColorStop(0, '#0a0e15');
      grad.addColorStop(.65, '#181f28');
      grad.addColorStop(1, '#2c333c');
    } else {
      grad.addColorStop(0, '#0a101b');
      grad.addColorStop(.52, '#142538');
      grad.addColorStop(.84, p.color);
      grad.addColorStop(1, '#eaffff');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-29, -12);
    ctx.lineTo(8, -13.5);
    ctx.quadraticCurveTo(23, -12, 29, -6);
    ctx.lineTo(32, 0);
    ctx.lineTo(29, 6);
    ctx.quadraticCurveTo(23, 12, 8, 13.5);
    ctx.lineTo(-29, 12);
    ctx.quadraticCurveTo(-32, 6, -32, 0);
    ctx.quadraticCurveTo(-32, -6, -29, -12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = dead ? 'rgba(133,148,165,.3)' : p.color;
    ctx.lineWidth = 1.3;
    ctx.stroke();

    if (!dead) {
      // side light strips
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = .68;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-23, -9.5);
      ctx.lineTo(17, -9.5);
      ctx.moveTo(-23, 9.5);
      ctx.lineTo(17, 9.5);
      ctx.stroke();
      ctx.globalAlpha = 1;

      // canopy
      const cg = ctx.createLinearGradient(0, -8, 0, 8);
      cg.addColorStop(0, '#071420');
      cg.addColorStop(.5, '#132d44');
      cg.addColorStop(1, '#07111c');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(-8, -7);
      ctx.lineTo(10, -6);
      ctx.lineTo(14, 0);
      ctx.lineTo(10, 6);
      ctx.lineTo(-8, 7);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(212,249,255,.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // nose highlight
      ctx.fillStyle = 'rgba(234,255,255,.8)';
      ctx.beginPath();
      ctx.moveTo(26, -4);
      ctx.lineTo(32, 0);
      ctx.lineTo(26, 4);
      ctx.closePath();
      ctx.fill();

      // headlights
      ctx.fillStyle = '#f3ffff';
      ctx.fillRect(26, -8, 3, 2.5);
      ctx.fillRect(26, 5.5, 3, 2.5);
      // tail lights
      ctx.fillStyle = '#ff5266';
      ctx.fillRect(-30, -8, 2.5, 2.5);
      ctx.fillRect(-30, 5.5, 2.5, 2.5);
    } else {
      ctx.fillStyle = 'rgba(167,184,199,.12)';
      rr(-9, -7, 17, 14, 3);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBoostFlame(p, t) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.globalCompositeOperation = 'lighter';
    const flick = 10 + Math.random() * 18;
    const grad = ctx.createLinearGradient(-31, 0, -31 - flick, 0);
    grad.addColorStop(0, p.color);
    grad.addColorStop(.4, p.color);
    grad.addColorStop(1, 'rgba(3,20,35,0)');
    ctx.fillStyle = grad;
    ctx.globalAlpha = .65;
    ctx.beginPath();
    ctx.moveTo(-30, -7);
    ctx.quadraticCurveTo(-38 - flick * .45, 0, -30, 7);
    ctx.lineTo(-28, 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = .9;
    ctx.fillStyle = '#c8fbff';
    ctx.beginPath();
    ctx.moveTo(-30, -3);
    ctx.lineTo(-34 - flick * .35, 0);
    ctx.lineTo(-30, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawDownedPlayer(p, t) {
    drawPlayerBody(p, true, .72);
    const pulse = .58 + Math.sin(t * 6) * .18;
    ctx.save();
    ctx.strokeStyle = '#ff6278';
    ctx.globalAlpha = .22;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 43 + Math.sin(t * 4) * 2, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    // bleedout arc
    ctx.globalAlpha = .62;
    ctx.strokeStyle = '#ff6278';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 43, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(p.bleed / 20, 0, 1));
    ctx.stroke();

    // revive progress
    if (p.revive > 0) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#c8ff45';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 49, -Math.PI / 2, -Math.PI / 2 + TAU * p.revive);
      ctx.stroke();
      ctx.fillStyle = `rgba(200,255,69,${pulse})`;
      ctx.font = '700 10px "Cascadia Mono",monospace';
      ctx.textAlign = 'center';
      ctx.fillText('REVIVING', p.x, p.y + 63);
    }

    ctx.fillStyle = '#ff6278';
    ctx.globalAlpha = pulse;
    ctx.font = '700 10px "Cascadia Mono",monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`P${p.idx + 1} DOWN · ${Math.ceil(p.bleed)}s`, p.x, p.y - 50);
    ctx.restore();
  }

  function drawPlayerTag(p) {
    const alive = p.state === 'alive';
    const color = alive ? p.color : p.state === 'downed' ? '#ff6278' : 'rgba(150,164,180,.65)';
    const who = p.isCpu ? 'CPU' : `P${p.idx + 1}`;
    const label = alive ? who : `${who} ${p.state === 'out' ? 'OFFLINE' : 'DOWN'}`;
    const y = p.y - 45;
    ctx.save();
    ctx.font = '700 9px "Cascadia Mono",monospace';
    ctx.textAlign = 'center';
    ctx.globalAlpha = alive ? .86 : .7;
    ctx.fillStyle = 'rgba(2,5,10,.58)';
    const w = ctx.measureText(label).width + 8;
    ctx.fillRect(p.x - w / 2, y - 8, w, 12);
    ctx.fillStyle = color;
    ctx.fillText(label, p.x, y + 1);
    ctx.globalAlpha = .6;
    ctx.beginPath();
    ctx.moveTo(p.x - 3, y + 6);
    ctx.lineTo(p.x, y + 10);
    ctx.lineTo(p.x + 3, y + 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---------- projectiles + fx ----------
  function drawBullets() {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const b of G.bullets) {
      const tail = 16;
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = .52;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * .001 * tail, b.y - b.vy * .001 * tail);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = .95;
      ctx.fillStyle = '#f2ffff';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 1.9, 0, TAU);
      ctx.fill();
    }

    for (const b of G.ebullets) {
      ctx.globalAlpha = .16;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 2.5, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = .9;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * .62, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = .75;
      ctx.fillStyle = '#fff7e8';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * .3, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawParticles() {
    // smoke first
    ctx.save();
    for (const p of G.particles) {
      if (p.type !== 'smoke') continue;
      const ratio = clamp(p.life / p.max, 0, 1);
      ctx.globalAlpha = ratio * .24;
      ctx.fillStyle = p.color[0] === '#' ? p.color : `rgb(${p.color})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of G.particles) {
      const ratio = clamp(p.life / p.max, 0, 1);
      if (p.type === 'smoke') continue;
      if (p.type === 'ring') {
        ctx.globalAlpha = ratio * .48;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2 * ratio + .5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.stroke();
      } else if (p.type === 'flash') {
        ctx.globalAlpha = ratio * .34;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, TAU);
        ctx.fill();
      } else {
        ctx.globalAlpha = ratio;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * .018, p.y - p.vy * .018);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTexts() {
    ctx.save();
    ctx.textAlign = 'center';
    for (const t of G.texts) {
      const ratio = clamp(t.life / t.max, 0, 1);
      ctx.globalAlpha = Math.min(1, ratio * 1.8);
      ctx.font = `700 ${t.size}px "Cascadia Mono",monospace`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(2,4,8,.78)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.restore();
  }

  function drawOffscreenMarkers() {
    if (G.state === 'menu' || !G.players.length) return;
    const cx = W / 2;
    const cy = H * .48;
    const left = 52, right = W - 52, top = 94, bottom = H - 166;
    for (const p of G.players) {
      if (p.state === 'out') continue;
      const sx = (p.x - G.camera.x) * G.camera.zoom + cx;
      const sy = (p.y - G.camera.y) * G.camera.zoom + cy;
      if (sx > 28 && sx < W - 28 && sy > 76 && sy < H - 148) continue;

      const dx = sx - cx;
      const dy = sy - cy;
      let factor = Infinity;
      if (dx > 1) factor = Math.min(factor, (right - cx) / dx);
      if (dx < -1) factor = Math.min(factor, (left - cx) / dx);
      if (dy > 1) factor = Math.min(factor, (bottom - cy) / dy);
      if (dy < -1) factor = Math.min(factor, (top - cy) / dy);
      if (!Number.isFinite(factor) || factor <= 0) continue;
      const x = cx + dx * factor;
      const y = cy + dy * factor;
      const a = Math.atan2(dy, dx);
      const down = p.state === 'downed';
      const color = down ? '#ff6278' : p.color;
      const pulse = down ? .62 + Math.sin(G.time * 7) * .24 : .88;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a);
      ctx.globalAlpha = pulse;
      ctx.fillStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, 7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-7, -7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(x - Math.cos(a) * 25, y - Math.sin(a) * 25);
      ctx.globalAlpha = .9;
      ctx.fillStyle = 'rgba(3,7,13,.72)';
      const who = p.isCpu ? 'CPU' : `P${p.idx + 1}`;
      const label = down ? `${who} DOWN` : who;
      ctx.font = '700 8px "Cascadia Mono",monospace';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillRect(-tw / 2, -8, tw, 14);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, 2);
      ctx.restore();
    }
  }

  // ---------- mode switcher ----------
  function renderModeSwitcher(resetStatus = true) {
    const m = MODES[modeIndex];
    if (!ui.modeTitle) return;
    ui.modeCount.textContent = `MODE ${pad2(modeIndex + 1)} / ${pad2(MODES.length)}`;
    ui.modeBadge.textContent = m.badge;
    ui.modeBadge.className = 'mode-badge' + (m.online ? ' online' : '');
    ui.modeStage.classList.toggle('online', !!m.online);
    ui.modeTitle.textContent = m.title;
    ui.modeDesc.innerHTML = m.desc;
    ui.modeDots.innerHTML = MODES.map((_, i) => `<i${i === modeIndex ? ' class="on"' : ''}></i>`).join('');
    ui.localAction.classList.toggle('hidden', !!m.online);
    ui.onlineAction.classList.toggle('hidden', !m.online);
    if (m.online && resetStatus) setRoomStatus('CREATE A ROOM OR ENTER A 5-CHAR CODE');
  }

  function selectMode(i) {
    const next = ((i % MODES.length) + MODES.length) % MODES.length;
    blurActiveButton();
    if (next === modeIndex) return;
    if (!G.online && (NET.role || NET.peer || NET.conn)) leaveNet();
    modeIndex = next;
    renderModeSwitcher(true);
    Sfx.unlock();
    Sfx.ui();
  }

  function activateCurrentMode() {
    const m = MODES[modeIndex];
    if (!m) return;
    blurActiveButton();
    if (m.online) hostRoom(m.duelType);
    else m.start();
  }

  function setRoomStatus(html, tone = '') {
    if (!ui.roomStatus) return;
    ui.roomStatus.innerHTML = html;
    ui.roomStatus.className = 'room-status' + (tone ? ' ' + tone : '');
  }

  // ---------- online lobby & netcode (PeerJS, host authoritative) ----------
  const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const peerIdFor = code => `neonriders-v1-${code}`;
  const round = (v, d = 2) => { const m = 10 ** d; return Math.round((Number(v) || 0) * m) / m; };
  const ZERO_INPUT = () => ({ throttle: 0, steer: 0, fire: false, boost: false });

  function randomRoomCode() {
    let s = '';
    for (let i = 0; i < 5; i++) s += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
    return s;
  }

  function cleanRoomCode(v) {
    return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  }

  function stopNetTimers() {
    if (NET.snapTimer) clearInterval(NET.snapTimer);
    if (NET.inputTimer) clearInterval(NET.inputTimer);
    if (NET.watchTimer) clearInterval(NET.watchTimer);
    if (NET.joinTimer) clearTimeout(NET.joinTimer);
    NET.snapTimer = 0;
    NET.inputTimer = 0;
    NET.watchTimer = 0;
    NET.joinTimer = 0;
  }

  function netWatchdog() {
    if (!G.online || !NET.connected) return;
    const now = performance.now();
    if (NET.role === 'host' && NET.lastSeenAt && now - NET.lastSeenAt > 8000) opponentLeft();
    else if (NET.role === 'guest' && NET.lastSnapAt && now - NET.lastSnapAt > 6000) opponentLeft();
  }

  function sendNet(msg) {
    const conn = NET.conn;
    if (!conn) return false;
    try {
      if (conn.open === false) return false;
      conn.send(msg);
      return true;
    } catch (_) { return false; }
  }

  function closeNet() {
    NET.closing = true;
    stopNetTimers();
    const conn = NET.conn;
    const peer = NET.peer;
    NET.conn = null;
    NET.peer = null;
    NET.role = null;
    NET.code = '';
    NET.connected = false;
    NET.started = false;
    NET.lobbyMode = null;
    NET.lastSnapAt = 0;
    NET.lastSeenAt = 0;
    NET.remoteInput = ZERO_INPUT();
    try { if (conn) conn.close(); } catch (_) {}
    try { if (peer) peer.destroy(); } catch (_) {}
  }

  function leaveNet() {
    if (NET.role && NET.conn) sendNet({ t: 'leave' });
    closeNet();
    NET.closing = false;
  }

  function failLobby(message) {
    closeNet();
    NET.closing = false;
    setRoomStatus(message, 'err');
  }

  function netErrorLabel(err) {
    const type = err && err.type ? err.type : 'network';
    return String(type).toUpperCase().replace(/_/g, ' ');
  }

  function hostRoom(duelType, attempt = 0) {
    blurActiveButton();
    if (!window.Peer) { setRoomStatus('PEERJS NOT LOADED · CHECK YOUR CONNECTION', 'err'); return; }
    closeNet();
    NET.closing = false;
    NET.role = 'host';
    NET.lobbyMode = duelType;
    const code = randomRoomCode();
    NET.code = code;
    setRoomStatus(`OPENING ROOM <strong>${code}</strong>`, 'ok');
    let peer;
    try { peer = new window.Peer(peerIdFor(code), { debug: 0 }); }
    catch (_) { failLobby('COULD NOT OPEN A ROOM'); return; }
    NET.peer = peer;

    peer.on('open', () => {
      if (NET.peer !== peer) return;
      setRoomStatus(`ROOM <strong>${code}</strong> · WAITING FOR RIVAL`, 'ok');
    });
    peer.on('connection', conn => {
      if (NET.peer !== peer || NET.conn) { try { conn.close(); } catch (_) {} return; }
      NET.conn = conn;
      bindHostConnection(conn);
    });
    peer.on('error', err => {
      if (NET.peer !== peer) return;
      if (err && err.type === 'unavailable-id' && attempt < 5) { hostRoom(duelType, attempt + 1); return; }
      if (G.online) { opponentLeft(); return; }
      failLobby(`NETWORK ERROR · ${netErrorLabel(err)}`);
    });
    peer.on('disconnected', () => {
      if (NET.peer === peer && NET.role === 'host' && !NET.closing) { try { peer.reconnect(); } catch (_) {} }
    });
  }

  function bindHostConnection(conn) {
    conn.on('open', () => {
      if (NET.conn !== conn) return;
      NET.connected = true;
      setRoomStatus(`RIVAL LINKED · ROOM <strong>${NET.code}</strong>`, 'ok');
      startOnlineHost(NET.lobbyMode || G.duelType);
    });
    conn.on('data', data => {
      if (NET.conn !== conn || !data || typeof data !== 'object') return;
      NET.lastSeenAt = performance.now();
      if (data.t === 'input') {
        NET.remoteInput = unpackInput(data.i);
      } else if (data.t === 'rematch') {
        if (G.online && G.state === 'gameover' && G.duelType) startOnlineHost(G.duelType);
      } else if (data.t === 'leave') {
        opponentLeft();
      }
    });
    conn.on('close', () => { if (NET.conn === conn) opponentLeft(); });
    conn.on('error', () => { if (NET.conn === conn) opponentLeft(); });
  }

  function joinRoom(input) {
    blurActiveButton();
    if (!window.Peer) { setRoomStatus('PEERJS NOT LOADED · CHECK YOUR CONNECTION', 'err'); return; }
    const code = cleanRoomCode(input);
    if (ui.roomCode) ui.roomCode.value = code;
    if (code.length !== 5) { setRoomStatus('ENTER A 5-CHARACTER ROOM CODE', 'err'); return; }
    closeNet();
    NET.closing = false;
    NET.role = 'guest';
    NET.code = code;
    setRoomStatus(`LINKING TO <strong>${code}</strong>`, 'ok');
    let peer;
    try { peer = new window.Peer({ debug: 0 }); }
    catch (_) { failLobby('COULD NOT START THE LINK'); return; }
    NET.peer = peer;
    NET.joinTimer = setTimeout(() => {
      if (NET.peer === peer && !NET.connected) failLobby(`ROOM ${code} · CONNECTION TIMED OUT`);
    }, 14000);

    peer.on('open', () => {
      if (NET.peer !== peer) return;
      let conn;
      try { conn = peer.connect(peerIdFor(code), { reliable: true, serialization: 'json' }); }
      catch (_) { failLobby('COULD NOT JOIN THAT ROOM'); return; }
      NET.conn = conn;
      bindGuestConnection(conn);
    });
    peer.on('error', err => {
      if (NET.peer !== peer) return;
      const type = err && err.type ? err.type : 'network';
      if (G.online) { opponentLeft(); return; }
      if (type === 'peer-unavailable') failLobby(`ROOM ${code} NOT FOUND · CHECK THE CODE`);
      else failLobby(`NETWORK ERROR · ${netErrorLabel(err)}`);
    });
    peer.on('disconnected', () => {
      if (NET.peer === peer && NET.role === 'guest' && !NET.closing && !NET.connected) {
        try { peer.reconnect(); } catch (_) {}
      }
    });
  }

  function bindGuestConnection(conn) {
    conn.on('open', () => {
      if (NET.conn !== conn) return;
      setRoomStatus(`ROOM <strong>${NET.code}</strong> · LINKING`, 'ok');
      sendNet({ t: 'hello' });
    });
    conn.on('data', data => {
      if (NET.conn !== conn || !data || typeof data !== 'object') return;
      if (data.t === 'start') {
        if (NET.joinTimer) { clearTimeout(NET.joinTimer); NET.joinTimer = 0; }
        NET.connected = true;
        startOnlineGuest(data.duelType === 'team' ? 'team' : 'local');
      } else if (data.t === 'snap') {
        NET.connected = true;
        applySnapshot(data);
      }
    });
    conn.on('close', () => { if (NET.conn === conn) opponentLeft(); });
    conn.on('error', () => { if (NET.conn === conn) opponentLeft(); });
  }

  function unpackInput(arr) {
    if (!Array.isArray(arr)) return ZERO_INPUT();
    return {
      throttle: clamp(Number(arr[0]) || 0, -1, 1),
      steer: clamp(Number(arr[1]) || 0, -1, 1),
      fire: !!arr[2],
      boost: !!arr[3]
    };
  }

  function sendGuestInput() {
    if (NET.role !== 'guest' || !G.online) return;
    const p = G.players.find(q => q.idx === 1);
    if (!p) return;
    const inp = G.state === 'playing' ? readRawInput(p, 0) : ZERO_INPUT();
    sendNet({ t: 'input', i: [round(inp.throttle, 2), round(inp.steer, 2), inp.fire ? 1 : 0, inp.boost ? 1 : 0] });
  }

  function startOnlineGame(role, duelType) {
    const type = duelType === 'team' ? 'team' : 'local';
    Sfx.unlock();
    G.online = true;
    NET.role = role;
    NET.resultShown = false;
    NET.guestClockInit = false;
    G.mode = 'duel';
    G.duelType = type;
    startGame('duel', { duelType: type });
    // Online riders share the host's control scheme (P1 keys).
    for (const p of G.players) p.keys = RIDERS[0].keys;
    const p2 = G.players.find(p => p.idx === 1);
    if (p2) p2.isRemote = true;
    ui.hint.innerHTML = role === 'host'
      ? (type === 'team'
        ? 'ONLINE 2V1 · YOU ARE <b>P1</b> · RIVAL IS <b>P2</b> · FOCUS THE <b>CPU</b> · SAME CONTROLS'
        : 'ONLINE 1V1 · YOU ARE <b>P1</b> · RIVAL IS <b>P2</b> · FIRST TO <b>5</b> · SAME CONTROLS')
      : (type === 'team'
        ? 'ONLINE 2V1 · YOU ARE <b>P2</b> · HOST IS <b>P1</b> · FOCUS THE <b>CPU</b> · SAME CONTROLS'
        : 'ONLINE 1V1 · YOU ARE <b>P2</b> · HOST IS <b>P1</b> · FIRST TO <b>5</b> · SAME CONTROLS');
    ui.hint.classList.add('show');
    G.hintT = 12;
    showBanner(
      type === 'team' ? 'ONLINE 2V1' : 'ONLINE 1V1',
      type === 'team' ? 'SQUAD LINKED' : 'RIVALS LINKED',
      role === 'host' ? 'YOU ARE P1 · RIVAL IS P2 · SAME CONTROLS' : 'YOU ARE P2 · HOST IS P1 · SAME CONTROLS',
      3.2, 'boss'
    );
  }

  function startOnlineHost(duelType) {
    NET.remoteInput = ZERO_INPUT();
    NET.events.length = 0;
    startOnlineGame('host', duelType);
    NET.events.length = 0; // personal banners stay local; only live match events sync
    sendNet({ t: 'start', duelType: G.duelType });
    stopNetTimers();
    NET.lastSeenAt = performance.now();
    NET.snapTimer = setInterval(sendSnapshot, 50);
    NET.watchTimer = setInterval(netWatchdog, 1000);
    sendSnapshot();
  }

  function startOnlineGuest(duelType) {
    stopNetTimers();
    NET.events.length = 0;
    startOnlineGame('guest', duelType);
    NET.lastSnapAt = performance.now();
    NET.inputTimer = setInterval(sendGuestInput, 16);
    NET.watchTimer = setInterval(netWatchdog, 1000);
  }

  function requestRematch() {
    if (G.online) {
      if (NET.role === 'guest') {
        if (sendNet({ t: 'rematch' })) toast('REMATCH REQUESTED');
        else toast('RIVAL OFFLINE');
      } else if (NET.role === 'host') {
        startOnlineHost(G.duelType);
      }
      return;
    }
    startGame();
  }

  function opponentLeft() {
    if (NET.closing) return;
    const wasOnline = G.online;
    closeNet();
    NET.closing = false;
    NET.resultShown = false;
    if (ui.roomCode) ui.roomCode.value = '';
    if (wasOnline) goMenu();
    if (G.state === 'menu') setRoomStatus('RIVAL DISCONNECTED · HOST A NEW ROOM', 'err');
  }

  function snapPlayer(p) {
    return {
      idx: p.idx, x: round(p.x, 1), y: round(p.y, 1), angle: round(p.angle, 3),
      vx: round(p.vx, 1), vy: round(p.vy, 1), gunAngle: round(p.gunAngle, 3),
      hp: round(p.hp, 1), maxHp: p.maxHp, state: p.state,
      invuln: round(p.invuln, 2), hitFlash: round(p.hitFlash, 2),
      bleed: round(p.bleed, 1), revive: round(p.revive, 2),
      reviving: p.reviving ? 1 : 0, boosting: p.boosting ? 1 : 0,
      boostFuel: round(p.boostFuel, 1), fire: p.fire ? 1 : 0,
      muzzle: round(p.muzzle, 2), kills: p.kills, isCpu: p.isCpu ? 1 : 0,
      respawnT: round(p.respawnT, 2), speed: round(p.speed, 1)
    };
  }

  function snapEnemy(e) {
    return {
      id: e.id, type: e.type, x: round(e.x, 1), y: round(e.y, 1),
      vx: round(e.vx, 1), vy: round(e.vy, 1), angle: round(e.angle, 3),
      turretAngle: round(e.turretAngle || 0, 3), hp: round(e.hp, 1),
      maxHp: round(e.maxHp, 1), radius: e.radius, color: e.color,
      spawnT: round(e.spawnT, 2), hitFlash: round(e.hitFlash, 2),
      muzzle: round(e.muzzle, 2), phase: round(e.phase || 0, 2)
    };
  }

  function buildSnapshot() {
    return {
      t: 'snap', time: round(G.time, 3), state: G.state,
      score: Math.round(G.score), kills: G.kills, revives: G.revives,
      wave: G.wave, waveState: G.waveState, waveTotal: G.waveTotal,
      spawnCount: G.spawnQueue.length,
      hurt: round(G.hurt, 2), shake: round(G.shake, 2),
      duel: G.duel
        ? { type: G.duel.type, target: G.duel.target, scores: G.duel.scores.slice(), winner: G.duel.winner }
        : null,
      players: G.players.map(snapPlayer),
      enemies: G.enemies.filter(e => !e.dead).map(snapEnemy),
      bullets: G.bullets.map(b => [round(b.x, 1), round(b.y, 1), round(b.vx, 1), round(b.vy, 1), b.color]),
      ebullets: G.ebullets.map(b => [round(b.x, 1), round(b.y, 1), round(b.vx, 1), round(b.vy, 1), round(b.r, 1), b.color]),
      pickups: G.pickups.map(p => [round(p.x, 1), round(p.y, 1), p.type, round(p.life, 2), round(p.bob, 2), round(p.angle, 2)]),
      events: NET.events.splice(0, 12)
    };
  }

  function sendSnapshot() {
    if (NET.role !== 'host' || !G.online || !NET.conn) return;
    if (G.state !== 'playing' && G.state !== 'gameover') return;
    sendNet(buildSnapshot());
  }

  function applySnapshot(s) {
    if (!G.online || NET.role !== 'guest') return;
    NET.lastSnapAt = performance.now();
    if (!NET.guestClockInit || Math.abs(G.time - (s.time || 0)) > .4) {
      G.time = s.time || 0;
      NET.guestClockInit = true;
    }
    const prevState = G.state;
    G.state = s.state === 'gameover' ? 'gameover' : 'playing';
    G.score = s.score || 0;
    G.kills = s.kills || 0;
    G.revives = s.revives || 0;
    G.wave = s.wave || 0;
    G.waveState = s.waveState || 'duel';
    G.waveTotal = s.waveTotal || 0;
    G.spawnQueue = new Array(Math.max(0, s.spawnCount || 0)).fill('buggy');
    G.hurt = s.hurt || 0;
    G.shake = s.shake || 0;
    G.duel = s.duel
      ? { target: s.duel.target, pickupT: 0, winner: s.duel.winner, type: s.duel.type, scores: s.duel.scores.slice() }
      : null;

    const endSnap = G.state === 'gameover';
    for (const sp of s.players || []) {
      const p = G.players.find(q => q.idx === sp.idx);
      if (!p) continue;
      p.hp = sp.hp;
      p.maxHp = sp.maxHp;
      p.state = sp.state;
      p.invuln = sp.invuln;
      p.hitFlash = sp.hitFlash;
      p.bleed = sp.bleed;
      p.revive = sp.revive;
      p.reviving = !!sp.reviving;
      p.boosting = !!sp.boosting;
      p.boostFuel = sp.boostFuel;
      p.fire = !!sp.fire;
      p.muzzle = sp.muzzle;
      p.kills = sp.kills;
      p.isCpu = !!sp.isCpu;
      p.respawnT = sp.respawnT;
      p.speed = sp.speed;
      p.vx = sp.vx;
      p.vy = sp.vy;
      p.target = null;
      if (p._netInit !== true || endSnap) {
        p.x = sp.x;
        p.y = sp.y;
        p.angle = sp.angle;
        p.gunAngle = sp.gunAngle;
        p._netInit = true;
      }
      p._tx = sp.x;
      p._ty = sp.y;
      p._ta = sp.angle;
      p._tga = sp.gunAngle;
    }

    const existing = new Map(G.enemies.map(e => [e.id, e]));
    const nextEnemies = [];
    for (const se of s.enemies || []) {
      let e = existing.get(se.id);
      if (!e) {
        e = {
          id: se.id, type: se.type, x: se.x, y: se.y, angle: se.angle,
          radius: se.radius, color: se.color, phase: se.phase || 0,
          spawnT: se.spawnT || 0, turretAngle: se.turretAngle || 0, dead: false
        };
      }
      e.type = se.type;
      e.vx = se.vx;
      e.vy = se.vy;
      e.hp = se.hp;
      e.maxHp = se.maxHp;
      e.radius = se.radius;
      e.color = se.color;
      e.spawnT = se.spawnT;
      e.hitFlash = se.hitFlash;
      e.muzzle = se.muzzle;
      e.phase = se.phase || 0;
      e.dead = false;
      if (endSnap || e._tx == null) {
        e.x = se.x;
        e.y = se.y;
        e.angle = se.angle;
        e.turretAngle = se.turretAngle || 0;
      }
      e._tx = se.x;
      e._ty = se.y;
      e._ta = se.angle;
      e._tta = se.turretAngle || 0;
      nextEnemies.push(e);
    }
    G.enemies = nextEnemies;

    G.bullets = (s.bullets || []).map(b => ({ x: b[0], y: b[1], vx: b[2], vy: b[3], color: b[4], r: 3, life: 1 }));
    G.ebullets = (s.ebullets || []).map(b => ({ x: b[0], y: b[1], vx: b[2], vy: b[3], r: b[4], color: b[5], life: 1 }));
    G.pickups = (s.pickups || []).map(p => ({ x: p[0], y: p[1], type: p[2], life: p[3], max: 18, bob: p[4], angle: p[5] }));

    for (const ev of s.events || []) {
      if (ev.k === 'b') showBanner(ev.kk, ev.t, ev.s, ev.d, ev.th);
      else if (ev.k === 't') toast(ev.m, ev.d);
    }

    if (s.state === 'gameover' && prevState !== 'gameover' && !NET.resultShown) {
      queueOnlineResult(s);
    } else if (prevState === 'gameover' && G.state === 'playing') {
      NET.resultShown = false;
    }
    updateHud();
  }

  function queueOnlineResult(s) {
    NET.resultShown = true;
    const type = (s.duel && s.duel.type) || G.duelType;
    const winner = s.duel ? s.duel.winner : null;
    const a = s.duel ? s.duel.scores[0] : 0;
    const b = s.duel ? s.duel.scores[1] : 1;
    const youWon = type === 'local' ? winner === 'p2' : (winner === 'squad' || winner === 'you');
    clearTimeout(G.overTimeout);
    G.overTimeout = setTimeout(() => {
      if (G.state !== 'gameover' || !G.online || !NET.resultShown) return;
      presentDuelResult(youWon, a, b, type);
    }, 1050);
  }

  function updateGuest(dt) {
    G.time += dt;
    G.runTime += dt;
    G.hurt = Math.max(0, G.hurt - dt * 2.15);
    G.shake *= Math.exp(-6 * dt);
    if (G.shake < .015) G.shake = 0;
    if (G.hintT > 0) {
      G.hintT -= dt;
      if (G.hintT <= 0) ui.hint.classList.remove('show');
    }
    updateBanner(dt);
    updateToast(dt);

    const k = 1 - Math.exp(-18 * dt);
    for (const p of G.players) {
      if (p._tx == null) continue;
      p.x = lerp(p.x, p._tx, k);
      p.y = lerp(p.y, p._ty, k);
      p.angle += angleDelta(p.angle, p._ta) * k;
      p.gunAngle += angleDelta(p.gunAngle, p._tga) * k;
      p.muzzle = Math.max(0, p.muzzle - dt);
      p.hitFlash = Math.max(0, p.hitFlash - dt * 4);
      p.invuln = Math.max(0, p.invuln - dt);
    }
    const ek = 1 - Math.exp(-16 * dt);
    for (const e of G.enemies) {
      if (e._tx == null) continue;
      e.x = lerp(e.x, e._tx, ek);
      e.y = lerp(e.y, e._ty, ek);
      e.angle += angleDelta(e.angle, e._ta) * ek;
      e.turretAngle += angleDelta(e.turretAngle || 0, e._tta || 0) * ek;
      e.spawnT = Math.max(0, e.spawnT - dt);
      e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
      e.muzzle = Math.max(0, e.muzzle - dt);
    }
    for (const b of G.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const b of G.ebullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const p of G.pickups) { p.bob += dt * 2.4; p.life -= dt; }
    updateParticles(dt);
    updateTexts(dt);
    updateSkids(dt);
    updateCamera(dt);
  }

  // ---------- loop ----------
  function frame(now) {
    const dt = clamp((now - G.last) / 1000, 0, .033);
    G.last = now;
    pollGamepads();

    if (G.state === 'playing') {
      if (G.online && NET.role === 'guest') updateGuest(dt);
      else update(dt);
    }
    else if (G.state === 'menu') updateAttract(dt);
    else if (G.state === 'gameover') {
      G.time += dt;
      updateDeathScene(dt);
    }

    render();
    if (G.state !== 'menu') {
      updateHud();
      drawMini();
    }
    requestAnimationFrame(frame);
  }

  // ---------- events ----------
  ui.modePrev.addEventListener('click', () => selectMode(modeIndex - 1));
  ui.modeNext.addEventListener('click', () => selectMode(modeIndex + 1));
  ui.modeGo.addEventListener('click', () => { Sfx.unlock(); activateCurrentMode(); });
  ui.onlineHost.addEventListener('click', () => { Sfx.unlock(); hostRoom(MODES[modeIndex].duelType); });
  ui.onlineJoin.addEventListener('click', () => { Sfx.unlock(); joinRoom(ui.roomCode.value); });
  ui.roomCode.addEventListener('input', () => {
    ui.roomCode.value = cleanRoomCode(ui.roomCode.value);
  });
  ui.roomCode.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      Sfx.unlock();
      joinRoom(ui.roomCode.value);
    }
  });
  $('resume-btn').addEventListener('click', resumeGame);
  $('pause-restart').addEventListener('click', () => startGame());
  $('pause-menu').addEventListener('click', goMenu);
  $('redeploy-btn').addEventListener('click', () => {
    if (G.online) requestRematch();
    else startGame();
  });
  $('gameover-menu').addEventListener('click', goMenu);
  ui.soundToggle.addEventListener('click', () => { toggleMute(); blurActiveButton(); });

  window.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.state === 'playing') pauseGame();
  });

  // Optional demo/attract autoplay for trailers and screenshots: ?play=1&demo=1
  let DEMO = false;
  try {
    const params = new URLSearchParams(window.location.search);
    DEMO = params.get('demo') === '1';
    if (params.get('play') === '1') {
      if (params.get('mode') === 'duel') {
        const duelType = params.get('duel');
        startGame('duel', { duelType: duelType === 'local' || duelType === 'team' ? duelType : 'cpu' });
      } else {
        startGame('coop', { squadSize: params.get('players') === '2' ? 2 : 3 });
      }
    }
  } catch (_) {}

  // A tiny read-only debug handle is handy for local testing and does not alter play.
  window.NEON_RIDERS = {
    get state() { return G.state; },
    get mode() { return G.mode; },
    get squadSize() { return G.squadSize; },
    get duelType() { return G.duelType; },
    get wave() { return G.wave; },
    get score() { return G.score; },
    get players() { return G.players; },
    get enemies() { return G.enemies; },
    get duel() { return G.duel; },
    get online() { return G.online; },
    get role() { return NET.role; },
    get connected() { return NET.connected; },
    get roomCode() { return NET.code; },
    get modeIndex() { return modeIndex; },
    get modes() { return MODES.map(m => ({ id: m.id, title: m.title, online: !!m.online })); },
    start: startGame,
    menu: goMenu,
    selectMode,
    host: hostRoom,
    join: joinRoom,
    rematch: requestRematch
  };

  // Demo control override: harmless during normal play.
  const baseGetInput = getInput;
  getInput = function (p) {
    if (DEMO && G.state === 'playing') {
      return {
        throttle: .82,
        steer: Math.sin(G.time * .55 + p.idx * 2.1) * .9,
        fire: true,
        boost: Math.sin(G.time * .7 + p.idx) > .72
      };
    }
    return baseGetInput(p);
  };

  // Start the loop once more (and make sure the first frame gets a sane delta).
  G.last = performance.now();
  requestAnimationFrame(frame);
})();
