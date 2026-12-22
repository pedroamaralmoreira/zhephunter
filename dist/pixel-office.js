// ZHEP Office — Engine Pixel Art 16-bit (estilo Pixel Agents / Cubicle) na identidade ZHEP DEV.
// Zero dependências externas. Renderiza tilemap 640x384 (40x24 tiles de 16px) com móveis detalhados,
// sprites 16x24 multi-frame, BFS pathfinding contornando mesas/paredes, envelopes voadores,
// balões de ação e gatinho mascote.

export function createPixelOffice(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const TILE = 16;
  const COLS = 40; // 640px
  const ROWS = 24; // 384px
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;

  const STATE_META = {
    working:          { color: '#57c88e', icon: '>>', label: 'working' },
    reviewing:        { color: '#87a9ff', icon: 'QA', label: 'reviewing' },
    waiting_approval: { color: '#e4b04c', icon: '!',  label: 'waiting_approval' },
    idle:             { color: '#aaa7ad', icon: 'zZ', label: 'idle' },
    error:            { color: '#e63850', icon: 'X',  label: 'error' }
  };

  // Aparência única para os 5 agentes ZHEP
  const PROFILES = {
    atlas:    { hair: '#1c1822', skin: '#ecc09d', shirt: '#8b1e29', inner: '#f5f4f0', pants: '#1a1c26', accessory: 'tie',     hairStyle: 'swept' },
    hunter:   { hair: '#4a2e1f', skin: '#e6b58f', shirt: '#b87a28', inner: '#261e1a', pants: '#1f2330', accessory: 'headset', hairStyle: 'short' },
    dev:      { hair: '#15151e', skin: '#f1c7a5', shirt: '#2b5599', inner: '#192947', pants: '#1a1d28', accessory: 'glasses', hairStyle: 'messy' },
    sentinel: { hair: '#211820', skin: '#d9a47e', shirt: '#267855', inner: '#17382b', pants: '#1a1f24', accessory: 'visor',   hairStyle: 'bun' },
    scribe:   { hair: '#2e1a24', skin: '#f0c4a0', shirt: '#7a3b5e', inner: '#f5f4f0', pants: '#211c29', accessory: 'book',    hairStyle: 'long' }
  };

  // Mesas e slots (em coordenadas de tile)
  const DESKS = {
    atlas:    { deskX: 4,  deskY: 6,  seatX: 5,  seatY: 8 },
    hunter:   { deskX: 11, deskY: 6,  seatX: 12, seatY: 8 },
    dev:      { deskX: 18, deskY: 6,  seatX: 19, seatY: 8 },
    sentinel: { deskX: 7,  deskY: 12, seatX: 8,  seatY: 14 },
    scribe:   { deskX: 15, deskY: 12, seatX: 16, seatY: 14 }
  };

  const QA_SLOTS = [
    { x: 29, y: 7 }, { x: 33, y: 7 }, { x: 36, y: 8 }, { x: 30, y: 10 }, { x: 34, y: 10 }
  ];
  const APPROVAL_SLOTS = [
    { x: 29, y: 18 }, { x: 32, y: 18 }, { x: 35, y: 18 }, { x: 30, y: 21 }, { x: 34, y: 21 }
  ];
  const LOUNGE_SLOTS = [
    { x: 4, y: 20 }, { x: 8, y: 21 }, { x: 12, y: 20 }, { x: 16, y: 21 }, { x: 20, y: 19 }
  ];

  // Mapa de colisão (true = bloqueado) para BFS pathfinding real com portas abertas
  const blocked = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  for (let y = 0; y < 4; y++) for (let x = 0; x < COLS; x++) blocked[y][x] = true; // Parede superior
  for (let y = 0; y < ROWS; y++) { blocked[y][0] = true; blocked[y][COLS - 1] = true; }
  for (let x = 0; x < COLS; x++) blocked[ROWS - 1][x] = true;

  // Divisória vertical x = 25 (com portas abertas em y=9..10 para QA e y=17..18 para sala do Pedro)
  for (let y = 4; y < ROWS; y++) {
    if ((y >= 9 && y <= 10) || (y >= 17 && y <= 18)) continue;
    blocked[y][25] = true;
  }
  // Divisória horizontal entre QA e sala do Pedro (y = 13, x = 25..39)
  for (let x = 25; x < COLS; x++) blocked[13][x] = true;
  // Divisória do lounge (y = 16, x = 1..24, com abertura ampla x = 11..16)
  for (let x = 1; x < 25; x++) {
    if (x >= 11 && x <= 16) continue;
    blocked[16][x] = true;
  }
  // Mesas bloqueiam passagem direta (personagens contornam!)
  Object.values(DESKS).forEach(({ deskX, deskY }) => {
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) blocked[deskY + dy][deskX + dx] = true;
  });
  // Mesa de QA e Mesa executiva do Pedro
  for (let x = 30; x <= 35; x++) { blocked[8][x] = true; blocked[9][x] = true; }
  for (let x = 30; x <= 35; x++) { blocked[16][x] = true; blocked[17][x] = true; }
  // Balcão café + sofá lounge
  for (let x = 2; x <= 6; x++) blocked[18][x] = true;
  for (let x = 18; x <= 22; x++) blocked[21][x] = true;

  function bfsPath(sx, sy, gx, gy) {
    const startX = Math.max(1, Math.min(COLS - 2, Math.round(sx)));
    const startY = Math.max(4, Math.min(ROWS - 2, Math.round(sy)));
    const goalX = Math.max(1, Math.min(COLS - 2, Math.round(gx)));
    const goalY = Math.max(4, Math.min(ROWS - 2, Math.round(gy)));
    if (startX === goalX && startY === goalY) return [];

    const q = [[startX, startY]];
    const prev = new Map();
    const key = (x, y) => `${x},${y}`;
    prev.set(key(startX, startY), null);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    while (q.length) {
      const [x, y] = q.shift();
      if (x === goalX && y === goalY) break;
      for (const [dx, dy] of dirs) {
        const nx = x + dx, ny = y + dy;
        if (nx < 1 || ny < 4 || nx >= COLS - 1 || ny >= ROWS - 1) continue;
        if (blocked[ny][nx] && !(nx === goalX && ny === goalY)) continue;
        const k = key(nx, ny);
        if (!prev.has(k)) {
          prev.set(k, [x, y]);
          q.push([nx, ny]);
        }
      }
    }

    const goalKey = key(goalX, goalY);
    if (!prev.has(goalKey)) return [{ x: goalX, y: goalY }];
    const path = [];
    let cur = [goalX, goalY];
    while (cur && !(cur[0] === startX && cur[1] === startY)) {
      path.push({ x: cur[0], y: cur[1] });
      cur = prev.get(key(cur[0], cur[1]));
    }
    return path.reverse();
  }

  const actors = new Map();
  const envelopes = [];
  const cat = { x: 10 * TILE, y: 19 * TILE, path: [], wait: 40, dir: 1, sleeping: false };
  let selectedId = options.initialSelected || null;
  let tick = 0;
  let rafId = null;

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function targetTileFor(agent, index) {
    if (agent.state === 'working' || agent.state === 'error') {
      const d = DESKS[agent.id];
      return d ? { x: d.seatX, y: d.seatY } : { x: 6 + index * 3, y: 8 };
    }
    if (agent.state === 'reviewing') return QA_SLOTS[index % QA_SLOTS.length];
    if (agent.state === 'waiting_approval') return APPROVAL_SLOTS[index % APPROVAL_SLOTS.length];
    return LOUNGE_SLOTS[index % LOUNGE_SLOTS.length];
  }

  function setAgents(agentList = []) {
    agentList.forEach((agent, index) => {
      const target = targetTileFor(agent, index);
      const existing = actors.get(agent.id);
      if (!existing) {
        actors.set(agent.id, {
          ...agent,
          x: target.x * TILE + 8,
          y: target.y * TILE + 8,
          tileX: target.x,
          tileY: target.y,
          goalX: target.x,
          goalY: target.y,
          path: [],
          facing: 'up'
        });
      } else {
        const stateChanged = existing.state !== agent.state;
        const needMove = existing.goalX !== target.x || existing.goalY !== target.y;
        Object.assign(existing, agent);
        if (needMove) {
          existing.goalX = target.x;
          existing.goalY = target.y;
          existing.path = bfsPath(existing.x / TILE, existing.y / TILE, target.x, target.y);
        }
        if (stateChanged && agent.state === 'working' && agent.id !== 'atlas') {
          spawnEnvelope('atlas', agent.id);
        }
      }
    });
  }

  function spawnEnvelope(fromId, toId) {
    const from = actors.get(fromId);
    const to = actors.get(toId);
    if (!from || !to) return;
    envelopes.push({
      sx: from.x, sy: from.y - 10,
      ex: to.x, ey: to.y - 10,
      t: 0
    });
  }

  // ===== DESENHO DO AMBIENTE 16-BIT =====
  function drawFloors() {
    // 1. Piso principal (tábuas de madeira escura)
    for (let y = 4; y < 16; y++) {
      for (let x = 1; x < 25; x++) {
        const alt = (y % 2 === 0) ? (x % 3 === 0 ? '#1b1619' : '#171317') : (x % 4 === 0 ? '#191418' : '#151216');
        px(x * TILE, y * TILE, TILE, TILE, alt);
        px(x * TILE, y * TILE + TILE - 1, TILE, 1, '#100d11');
      }
    }
    // 2. Lounge / Copa (ladrilho xadrez sutil)
    for (let y = 16; y < ROWS - 1; y++) {
      for (let x = 1; x < 25; x++) {
        px(x * TILE, y * TILE, TILE, TILE, (x + y) % 2 === 0 ? '#13141c' : '#161822');
      }
    }
    // Tapete do sofá
    px(16 * TILE + 4, 19 * TILE + 4, 7 * TILE, 4 * TILE - 4, '#24151d');
    px(16 * TILE + 6, 19 * TILE + 6, 7 * TILE - 4, 4 * TILE - 8, '#2d1924');

    // 3. Sala QA / Revisão (ardósia azulada)
    for (let y = 4; y < 13; y++) {
      for (let x = 26; x < COLS - 1; x++) {
        px(x * TILE, y * TILE, TILE, TILE, (x + y) % 2 === 0 ? '#111622' : '#131927');
      }
    }
    // 4. Sala Executiva do Pedro (tapete vinho oficial ZHEP #270d19)
    for (let y = 14; y < ROWS - 1; y++) {
      for (let x = 26; x < COLS - 1; x++) {
        px(x * TILE, y * TILE, TILE, TILE, '#1a0c14');
      }
    }
    px(27 * TILE, 15 * TILE, 11 * TILE, 7 * TILE, '#270d19');
    px(27 * TILE + 2, 15 * TILE + 2, 11 * TILE - 4, 7 * TILE - 4, '#2d101e');
    // Borda crimson no tapete executivo
    ctx.strokeStyle = '#8b1e29';
    ctx.lineWidth = 1;
    ctx.strokeRect(27 * TILE + 3.5, 15 * TILE + 3.5, 11 * TILE - 7, 7 * TILE - 7);
  }

  function drawWallsAndDecor() {
    // Parede superior arquitetural
    px(0, 0, COLS * TILE, 4 * TILE, '#11121a');
    px(0, 3 * TILE + 12, COLS * TILE, 4, '#242533'); // rodapé
    px(0, 3 * TILE + 11, COLS * TILE, 1, '#8b1e29');  // filete crimson ZHEP

    // 3 janelas panorâmicas noturnas com estrelas e horizonte
    const windows = [3, 18, 28];
    windows.forEach((wx, idx) => {
      const x = wx * TILE, y = 10, w = 5 * TILE, h = 38;
      px(x - 2, y - 2, w + 4, h + 4, '#272938');
      px(x, y, w, h, '#080b16');
      px(x, y + 20, w, 18, '#0f1426');
      // Prédios no horizonte
      px(x + 4, y + 18, 10, 20, '#161b2e');
      px(x + 18, y + 13, 12, 25, '#131829');
      px(x + 34, y + 21, 14, 17, '#181d30');
      px(x + 54, y + 15, 16, 23, '#14192a');
      // Janelinhas acesas na cidade
      px(x + 21, y + 18, 2, 2, '#e4b04c');
      px(x + 25, y + 22, 2, 2, '#f5f4f0');
      px(x + 58, y + 20, 2, 2, '#e63850');
      // Estrelas piscando
      const starOn = ((tick + idx * 17) % 60) < 42;
      if (starOn) {
        px(x + 10, y + 6, 1, 1, '#f5f4f0');
        px(x + 44, y + 9, 1, 1, '#87a9ff');
        px(x + 68, y + 5, 1, 1, '#f5f4f0');
      }
      // Esquadria central
      px(x + w / 2, y, 2, h, '#272938');
    });

    // Logo oficial ZHEP em pixel art luminoso na parede central (x: 10..15)
    const lx = 10 * TILE + 8, ly = 14;
    px(lx - 4, ly - 4, 72, 34, '#0c0d14');
    ctx.strokeStyle = '#8b1e29';
    ctx.strokeRect(lx - 3.5, ly - 3.5, 71, 33);
    // Símbolo geométrico Z (crimson + paper)
    px(lx + 2, ly + 2, 14, 4, '#8b1e29');
    px(lx + 10, ly + 6, 4, 4, '#8b1e29');
    px(lx + 6, ly + 10, 4, 4, '#8b1e29');
    px(lx + 2, ly + 14, 6, 8, '#8b1e29');
    px(lx + 12, ly + 4, 6, 8, '#f5f4f0');
    px(lx + 8, ly + 12, 4, 4, '#f5f4f0');
    px(lx + 4, ly + 18, 14, 4, '#f5f4f0');
    // Wordmark ZHEP
    ctx.fillStyle = '#f5f4f0';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('ZHEP', lx + 24, ly + 14);
    ctx.fillStyle = '#e63850';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('DEV STUDIO', lx + 24, ly + 23);

    // Quadro Kanban na parede da sala QA (x: 34..37)
    const kx = 34 * TILE + 4, ky = 12;
    px(kx, ky, 46, 32, '#2a2e3f');
    px(kx + 2, ky + 2, 42, 28, '#e8e5df');
    px(kx + 5, ky + 6, 8, 6, '#e63850');
    px(kx + 5, ky + 14, 8, 6, '#e4b04c');
    px(kx + 18, ky + 6, 8, 6, '#87a9ff');
    px(kx + 18, ky + 14, 8, 6, '#87a9ff');
    px(kx + 31, ky + 6, 8, 6, '#57c88e');
    px(kx + 31, ky + 14, 8, 6, '#57c88e');

    // Divisórias de vidro e madeira entre salas
    // Parede vertical x=25 com portas abertas
    for (let y = 4; y < ROWS; y++) {
      if ((y >= 9 && y <= 10) || (y >= 17 && y <= 18)) continue;
      px(25 * TILE + 4, y * TILE, 8, TILE, y < 13 ? '#222b3d' : '#261822');
      px(25 * TILE + 6, y * TILE, 4, TILE, y < 13 ? '#3b4e6e' : '#3d2131'); // vidro
    }
    // Divisória horizontal QA/Pedro y=13
    px(25 * TILE + 4, 13 * TILE + 4, 14 * TILE + 12, 8, '#261822');
    px(25 * TILE + 4, 13 * TILE + 11, 14 * TILE + 12, 2, '#8b1e29');

    // Divisória Lounge y=16 (com abertura central)
    px(TILE, 16 * TILE + 6, 10 * TILE, 5, '#252635');
    px(17 * TILE, 16 * TILE + 6, 8 * TILE + 4, 5, '#252635');

    // Placas discretas de sala
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle = '#87a9ff'; ctx.fillText('QA · REVISAO', 26 * TILE + 6, 5 * TILE);
    ctx.fillStyle = '#e63850'; ctx.fillText('SALA DO PEDRO · APROVACAO', 26 * TILE + 6, 14 * TILE + 11);
    ctx.fillStyle = '#aaa7ad'; ctx.fillText('CAFE & LOUNGE', 2 * TILE, 17 * TILE + 9);
  }

  function drawPlant(tx, ty) {
    const x = tx * TILE, y = ty * TILE;
    px(x + 4, y + 9, 8, 6, '#8b452e'); // vaso terracota
    px(x + 3, y + 8, 10, 2, '#a8593e');
    px(x + 6, y + 3, 4, 6, '#2e7d52');
    px(x + 2, y + 4, 5, 4, '#3ea06e');
    px(x + 9, y + 4, 5, 4, '#3ea06e');
    px(x + 5, y + 1, 6, 3, '#57c88e');
  }

  function drawDesk(deskX, deskY, agentId) {
    const x = deskX * TILE, y = deskY * TILE;
    const actor = actors.get(agentId);
    const working = actor && actor.state === 'working';
    const isErr = actor && actor.state === 'error';

    // Sombra no chão
    px(x + 2, y + 26, 46, 5, 'rgba(0,0,0,0.4)');
    // Tampo de madeira quente com borda
    px(x, y + 4, 48, 22, '#4a3529');
    px(x + 2, y + 6, 44, 16, '#5e4334');
    px(x + 2, y + 6, 44, 2, '#735442'); // brilho superior
    // Pernas metálicas
    px(x + 3, y + 24, 3, 6, '#1f212b');
    px(x + 42, y + 24, 3, 6, '#1f212b');

    // Monitor esquerdo + monitor principal
    px(x + 6, y - 2, 16, 12, '#13141c');
    px(x + 24, y - 3, 18, 13, '#13141c');
    const scrBg = isErr ? (tick % 16 < 8 ? '#6b121e' : '#380910') : working ? '#0d261d' : '#161924';
    px(x + 7, y - 1, 14, 9, scrBg);
    px(x + 25, y - 2, 16, 10, scrBg);

    // Linhas de código animadas quando working
    if (working) {
      const shift = Math.floor(tick / 8) % 3;
      px(x + 9, y + 1 + shift, 8, 1, '#57c88e');
      px(x + 9, y + 4, 10, 1, '#87a9ff');
      px(x + 27, y + 0 + shift, 11, 1, '#f5f4f0');
      px(x + 27, y + 3, 9, 1, '#e63850');
      px(x + 27, y + 5 + (shift % 2), 12, 1, '#57c88e');
    } else if (isErr) {
      px(x + 31, y + 1, 4, 4, '#e63850');
    }
    // Bases dos monitores
    px(x + 12, y + 10, 4, 2, '#2d3040');
    px(x + 31, y + 10, 4, 2, '#2d3040');

    // Teclado + mouse + caneca de café com vapor
    px(x + 15, y + 14, 16, 5, '#1c1e29');
    px(x + 16, y + 15, 14, 3, '#2d3142');
    px(x + 34, y + 15, 3, 4, '#2d3142');
    px(x + 5, y + 14, 4, 4, '#f5f4f0'); // caneca
    if (tick % 36 < 18) px(x + 6, y + 11, 1, 2, 'rgba(245,244,240,0.45)');

    // Cadeira ergonômica atrás do assento
    const cx = (deskX + 1) * TILE + 2, cy = (deskY + 2) * TILE + 2;
    px(cx, cy + 4, 12, 8, '#1e202c');
    px(cx + 1, cy + 10, 10, 3, '#8b1e29');
  }

  function drawFurniture() {
    // 5 mesas dos agentes
    Object.entries(DESKS).forEach(([id, d]) => drawDesk(d.deskX, d.deskY, id));

    // Plantas estratégicas
    drawPlant(1, 4);
    drawPlant(23, 4);
    drawPlant(26, 5);
    drawPlant(37, 15);
    drawPlant(1, 21);

    // Mesa da sala QA (x: 30..35, y: 8..9)
    px(30 * TILE, 8 * TILE + 2, 6 * TILE, 2 * TILE - 4, '#253147');
    px(30 * TILE + 2, 8 * TILE + 4, 6 * TILE - 4, 2 * TILE - 8, '#30415e');
    px(31 * TILE + 4, 8 * TILE + 8, 16, 10, '#f5f4f0'); // documento/checklist
    px(31 * TILE + 6, 8 * TILE + 11, 10, 2, '#57c88e');
    px(34 * TILE, 8 * TILE + 8, 14, 9, '#121521'); // laptop

    // Mesa Executiva do Pedro (x: 30..35, y: 16..17)
    px(30 * TILE, 16 * TILE + 2, 6 * TILE, 2 * TILE - 4, '#472128');
    px(30 * TILE + 2, 16 * TILE + 4, 6 * TILE - 4, 2 * TILE - 8, '#612a34');
    px(32 * TILE + 4, 16 * TILE + 5, 22, 10, '#0c0d14'); // monitor executivo
    px(32 * TILE + 6, 16 * TILE + 7, 18, 6, '#270d19');
    px(32 * TILE + 8, 16 * TILE + 9, 10, 2, '#e63850');

    // Pedro sentado na sala de aprovação
    drawCharacterSprite({
      x: 33 * TILE, y: 15 * TILE + 12,
      name: 'PEDRO',
      profile: { hair: '#18141c', skin: '#ecc09d', shirt: '#f5f4f0', inner: '#8b1e29', pants: '#14161e', accessory: 'boss', hairStyle: 'swept' },
      state: 'boss',
      moving: false,
      selected: false
    });

    // Copa: balcão + máquina de café espresso (x: 2..6, y: 18)
    px(2 * TILE, 18 * TILE, 5 * TILE, TILE + 2, '#2d2833');
    px(2 * TILE + 2, 18 * TILE + 2, 5 * TILE - 4, TILE - 4, '#3f3847');
    px(3 * TILE, 17 * TILE + 8, 14, 12, '#16171f'); // máquina espresso
    px(3 * TILE + 3, 17 * TILE + 12, 8, 4, '#8b1e29');
    if (tick % 30 < 15) px(3 * TILE + 6, 17 * TILE + 5, 2, 2, 'rgba(245,244,240,0.45)');
    px(5 * TILE + 4, 17 * TILE + 12, 5, 5, '#e4b04c'); // canecas

    // Sofá do lounge (x: 18..22, y: 21)
    px(18 * TILE, 21 * TILE, 5 * TILE, TILE + 4, '#242535');
    px(18 * TILE + 2, 21 * TILE + 2, 5 * TILE - 4, 10, '#32344a');
    px(18 * TILE + 5, 21 * TILE + 4, 10, 6, '#8b1e29'); // almofada crimson
    px(21 * TILE + 4, 21 * TILE + 4, 10, 6, '#8b1e29');
  }

  function drawCharacterSprite({ x, y, name, profile, state, moving, selected, task }) {
    const cx = Math.round(x), cy = Math.round(y);
    const isWorking = state === 'working';
    const bob = moving ? (Math.floor(tick / 6) % 2 === 0 ? -1 : 1) : (isWorking && tick % 20 < 10 ? -1 : 0);

    // Sombra suave no piso
    px(cx - 7, cy + 7, 14, 4, 'rgba(0,0,0,0.45)');

    if (selected) {
      ctx.strokeStyle = '#f5f4f0';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 11, cy - 19, 22, 30);
    }

    // Pernas (animação de caminhada)
    const step = moving ? (Math.floor(tick / 6) % 2 === 0 ? 1 : -1) : 0;
    px(cx - 5, cy + 3 + step, 4, 5, profile.pants);
    px(cx + 1, cy + 3 - step, 4, 5, profile.pants);
    px(cx - 5, cy + 7 + step, 4, 2, '#0b0c12'); // sapatos
    px(cx + 1, cy + 7 - step, 4, 2, '#0b0c12');

    // Tronco + camisa interna
    px(cx - 6, cy - 6 + bob, 12, 10, profile.shirt);
    px(cx - 2, cy - 5 + bob, 4, 6, profile.inner);

    // Braços (digitando quando working, levantado quando waiting_approval)
    const armL = state === 'waiting_approval' ? -5 : (isWorking && tick % 12 < 6 ? -2 : 0);
    const armR = isWorking && tick % 12 >= 6 ? -2 : 0;
    px(cx - 8, cy - 4 + bob + armL, 2, 6, profile.shirt);
    px(cx + 6, cy - 4 + bob + armR, 2, 6, profile.shirt);
    px(cx - 8, cy + 1 + bob + armL, 2, 2, profile.skin);
    px(cx + 6, cy + 1 + bob + armR, 2, 2, profile.skin);

    // Cabeça 10x9 com sombra e cabelo
    px(cx - 5, cy - 15 + bob, 10, 9, profile.skin);
    px(cx - 5, cy - 17 + bob, 10, 4, profile.hair);
    if (profile.hairStyle === 'long') {
      px(cx - 6, cy - 14 + bob, 2, 9, profile.hair);
      px(cx + 4, cy - 14 + bob, 2, 9, profile.hair);
    } else if (profile.hairStyle === 'bun') {
      px(cx - 2, cy - 19 + bob, 4, 3, profile.hair);
    } else if (profile.hairStyle === 'messy') {
      px(cx - 6, cy - 16 + bob, 2, 3, profile.hair);
      px(cx + 4, cy - 16 + bob, 2, 2, profile.hair);
    }

    // Olhos + acessórios
    px(cx - 3, cy - 11 + bob, 2, 2, '#101116');
    px(cx + 1, cy - 11 + bob, 2, 2, '#101116');
    if (profile.accessory === 'glasses') {
      px(cx - 4, cy - 12 + bob, 4, 3, 'rgba(135,169,255,0.45)');
      px(cx + 1, cy - 12 + bob, 4, 3, 'rgba(135,169,255,0.45)');
    } else if (profile.accessory === 'headset') {
      px(cx - 6, cy - 13 + bob, 2, 5, '#e4b04c');
      px(cx + 4, cy - 13 + bob, 2, 4, '#e4b04c');
    } else if (profile.accessory === 'visor') {
      px(cx - 4, cy - 12 + bob, 8, 2, '#57c88e');
    }

    // Nome abaixo do sprite
    ctx.font = 'bold 8px monospace';
    const label = String(name || '').toUpperCase();
    const tw = label.length * 4.8;
    px(cx - tw / 2 - 2, cy + 11, tw + 4, 9, 'rgba(7,8,13,0.78)');
    ctx.fillStyle = state === 'boss' ? '#e49aa6' : '#f5f4f0';
    ctx.fillText(label, cx - tw / 2, cy + 18);

    // Balão de ação estilo Pixel Agents / Cubicle
    if (state !== 'boss') {
      const meta = STATE_META[state] || STATE_META.idle;
      const floatY = (state === 'waiting_approval' || state === 'error') ? (tick % 28 < 14 ? -2 : 0) : 0;
      const bx = cx - 9, by = cy - 30 + floatY;
      px(bx, by, 18, 11, '#0c0d14');
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, 17, 10);
      px(cx - 1, by + 11, 2, 2, meta.color);
      ctx.fillStyle = meta.color;
      ctx.font = 'bold 7px monospace';
      ctx.fillText(meta.icon, bx + (meta.icon.length === 1 ? 7 : 4), by + 8);
    }
  }

  function updateAndDrawCat() {
    if (cat.path.length) {
      const next = cat.path[0];
      const tx = next.x * TILE + 8, ty = next.y * TILE + 8;
      const dx = tx - cat.x, dy = ty - cat.y, d = Math.hypot(dx, dy);
      if (dx !== 0) cat.dir = dx > 0 ? 1 : -1;
      if (d <= 0.8) { cat.x = tx; cat.y = ty; cat.path.shift(); }
      else { cat.x += (dx / d) * 0.7; cat.y += (dy / d) * 0.7; }
    } else {
      cat.wait--;
      if (cat.wait <= 0) {
        const spots = [{ x: 10, y: 19 }, { x: 15, y: 20 }, { x: 13, y: 10 }, { x: 22, y: 19 }, { x: 6, y: 10 }];
        const pick = spots[Math.floor(Math.random() * spots.length)];
        cat.path = bfsPath(cat.x / TILE, cat.y / TILE, pick.x, pick.y);
        cat.wait = 160 + Math.floor(Math.random() * 180);
        cat.sleeping = Math.random() < 0.35;
      }
    }
    const x = Math.round(cat.x), y = Math.round(cat.y);
    px(x - 4, y + 3, 9, 2, 'rgba(0,0,0,0.35)');
    px(x - 4, y - 1, 8, 4, '#d98a4e'); // corpo laranja
    px(x + (cat.dir > 0 ? 2 : -5), y - 3, 4, 4, '#e69b5e'); // cabeça
    px(x + (cat.dir > 0 ? 2 : -5), y - 4, 1, 1, '#e69b5e'); // orelha
    px(x + (cat.dir > 0 ? 5 : -2), y - 4, 1, 1, '#e69b5e');
    const tailWag = tick % 24 < 12 ? 0 : -1;
    px(x + (cat.dir > 0 ? -6 : 4), y - 2 + tailWag, 2, 3, '#c4743b');
  }

  function updateAndDrawEnvelopes() {
    for (let i = envelopes.length - 1; i >= 0; i--) {
      const env = envelopes[i];
      env.t += 0.025;
      if (env.t >= 1) { envelopes.splice(i, 1); continue; }
      const x = env.sx + (env.ex - env.sx) * env.t;
      const y = env.sy + (env.ey - env.sy) * env.t - Math.sin(env.t * Math.PI) * 26;
      px(x - 5, y - 3, 10, 7, '#f5f4f0');
      px(x - 4, y - 2, 8, 1, '#8b1e29');
      px(x - 2, y - 1, 4, 1, '#8b1e29');
    }
  }

  function frame() {
    tick++;
    for (const actor of actors.values()) {
      if (actor.path.length) {
        const next = actor.path[0];
        const tx = next.x * TILE + 8, ty = next.y * TILE + 8;
        const dx = tx - actor.x, dy = ty - actor.y, d = Math.hypot(dx, dy);
        if (d <= 1.6) {
          actor.x = tx; actor.y = ty;
          actor.path.shift();
        } else {
          actor.x += (dx / d) * 1.5;
          actor.y += (dy / d) * 1.5;
        }
      }
    }

    drawFloors();
    drawWallsAndDecor();
    drawFurniture();
    updateAndDrawCat();

    const sorted = [...actors.values()].sort((a, b) => a.y - b.y);
    for (const a of sorted) {
      drawCharacterSprite({
        x: a.x,
        y: a.y,
        name: a.name,
        profile: PROFILES[a.id] || PROFILES.atlas,
        state: a.state,
        moving: a.path.length > 0,
        selected: selectedId === a.id,
        task: a.currentTask
      });
    }
    updateAndDrawEnvelopes();
    rafId = requestAnimationFrame(frame);
  }

  canvas.addEventListener('click', event => {
    const r = canvas.getBoundingClientRect();
    const cx = ((event.clientX - r.left) / r.width) * canvas.width;
    const cy = ((event.clientY - r.top) / r.height) * canvas.height;
    for (const a of actors.values()) {
      if (Math.hypot(a.x - cx, a.y - cy) < 20) {
        selectedId = a.id;
        if (typeof options.onSelect === 'function') options.onSelect(a.id);
        break;
      }
    }
  });

  rafId = requestAnimationFrame(frame);

  return {
    setAgents,
    setSelected(id) { selectedId = id; },
    dispatchTask(fromId, toId) { spawnEnvelope(fromId, toId); },
    destroy() { if (rafId) cancelAnimationFrame(rafId); }
  };
}
