// ZHEP Pixel Agents — Engine Pixel Art 16-bit estilo Pixel Agents / Stardew Valley.
// Paleta quente e legível (madeira mel, paredes creme, janelas iluminadas, móveis com contorno 1px,
// personagens 16-bit com contorno, piscar de olhos, comportamento autônomo no café/estante e balões legíveis).

export function createPixelOffice(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const TILE = 16;
  const COLS = 40; // 640px
  const ROWS = 24; // 384px
  canvas.width = COLS * TILE;
  canvas.height = ROWS * TILE;

  const INK = '#1e191a';

  const STATE_META = {
    working:          { bg: '#ffffff', border: '#2e9e68', text: '#165b39', short: 'Codando' },
    reviewing:        { bg: '#ffffff', border: '#4678d6', text: '#1e428a', short: 'Revisando' },
    waiting_approval: { bg: '#fff8e1', border: '#d98a1c', text: '#8a5200', short: 'P/ Pedro!' },
    idle:             { bg: '#f7f4ee', border: '#8c847b', text: '#4f4943', short: 'Livre' },
    error:            { bg: '#ffebee', border: '#d63047', text: '#8c1424', short: 'Erro!' }
  };

  // Aparência marcante estilo RPG 16-bit para os 5 agentes + Pedro
  const PROFILES = {
    atlas:    { hair: '#2a1f24', hairHi: '#4d3b43', skin: '#f2c6a0', shirt: '#9c2230', inner: '#f7f4ee', pants: '#2c3040', accessory: 'tie',     hairStyle: 'swept', roleLabel: 'Gerente' },
    hunter:   { hair: '#6b3e24', hairHi: '#8f5838', skin: '#eab892', shirt: '#d48628', inner: '#fff3df', pants: '#343b4d', accessory: 'headset', hairStyle: 'short', roleLabel: 'Comercial' },
    dev:      { hair: '#1d2230', hairHi: '#3a445e', skin: '#f5ccb0', shirt: '#2f66b8', inner: '#dce9ff', pants: '#2a303d', accessory: 'glasses', hairStyle: 'messy', roleLabel: 'Código' },
    sentinel: { hair: '#2e1d26', hairHi: '#523444', skin: '#dfa782', shirt: '#2b8a62', inner: '#dff7ec', pants: '#2b3336', accessory: 'visor',   hairStyle: 'bun',   roleLabel: 'Testes' },
    scribe:   { hair: '#4a2136', hairHi: '#733856', skin: '#f3c7a4', shirt: '#824670', inner: '#fbf2f7', pants: '#322b38', accessory: 'book',    hairStyle: 'long',  roleLabel: 'Docs' }
  };

  // Mesas individuais com cadeiras giratórias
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
    { x: 29, y: 20 }, { x: 32, y: 20 }, { x: 35, y: 20 }, { x: 30, y: 21 }, { x: 34, y: 21 }
  ];
  // Pontos de passeio autônomo quando o agente está livre (mesa, café, bebedouro, sofá, estante)
  const IDLE_SPOTS = [
    { x: 4, y: 20, note: 'Café' },
    { x: 8, y: 20, note: 'Água' },
    { x: 19, y: 20, note: 'Sofá' },
    { x: 14, y: 20, note: 'Pausa' },
    { x: 22, y: 11, note: 'Estante' },
    { x: 10, y: 10, note: 'Circulando' }
  ];

  // Mapa de colisão para BFS pathfinding (personagens desviam das mesas e paredes!)
  const blocked = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  for (let y = 0; y < 4; y++) for (let x = 0; x < COLS; x++) blocked[y][x] = true;
  for (let y = 0; y < ROWS; y++) { blocked[y][0] = true; blocked[y][COLS - 1] = true; }
  for (let x = 0; x < COLS; x++) blocked[ROWS - 1][x] = true;

  // Divisória vertical x = 25 com portas em y=9..10 e y=17..18
  for (let y = 4; y < ROWS; y++) {
    if ((y >= 9 && y <= 10) || (y >= 17 && y <= 18)) continue;
    blocked[y][25] = true;
  }
  for (let x = 25; x < COLS; x++) blocked[13][x] = true;
  for (let x = 1; x < 25; x++) {
    if (x >= 11 && x <= 16) continue;
    blocked[16][x] = true;
  }
  Object.values(DESKS).forEach(({ deskX, deskY }) => {
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) blocked[deskY + dy][deskX + dx] = true;
  });
  for (let x = 30; x <= 35; x++) { blocked[8][x] = true; blocked[9][x] = true; }
  for (let x = 30; x <= 35; x++) { blocked[16][x] = true; blocked[17][x] = true; }
  for (let x = 2; x <= 6; x++) blocked[18][x] = true;
  for (let x = 18; x <= 22; x++) blocked[21][x] = true;
  blocked[4][22] = true; blocked[4][23] = true; // Estante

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
  const cat = { x: 11 * TILE, y: 19 * TILE, path: [], wait: 50, dir: 1, sleeping: false };
  let selectedId = options.initialSelected || 'atlas';
  let tick = 0;
  let rafId = null;

  function px(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  function outlinedBox(x, y, w, h, fill, border = INK) {
    px(x, y, w, h, border);
    px(x + 1, y + 1, w - 2, h - 2, fill);
  }

  function targetTileFor(agent, index) {
    if (agent.state === 'working' || agent.state === 'error') {
      const d = DESKS[agent.id];
      return d ? { x: d.seatX, y: d.seatY } : { x: 6 + index * 3, y: 8 };
    }
    if (agent.state === 'reviewing') return QA_SLOTS[index % QA_SLOTS.length];
    if (agent.state === 'waiting_approval') return APPROVAL_SLOTS[index % APPROVAL_SLOTS.length];
    // Quando idle, começa na própria mesa ou no lounge para parecer vivo
    const d = DESKS[agent.id];
    if (d && index % 2 === 0) return { x: d.seatX, y: d.seatY };
    return IDLE_SPOTS[index % IDLE_SPOTS.length];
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
          goalX: target.x,
          goalY: target.y,
          path: [],
          wanderTimer: 160 + index * 70,
          blinkOffset: index * 37,
          facing: 1
        });
      } else {
        const stateChanged = existing.state !== agent.state;
        Object.assign(existing, agent);
        if (stateChanged) {
          existing.goalX = target.x;
          existing.goalY = target.y;
          existing.path = bfsPath(existing.x / TILE, existing.y / TILE, target.x, target.y);
          if (agent.state === 'working' && agent.id !== 'atlas') {
            spawnEnvelope('atlas', agent.id);
          }
        }
      }
    });
  }

  function spawnEnvelope(fromId, toId) {
    const from = actors.get(fromId);
    const to = actors.get(toId);
    if (!from || !to) return;
    envelopes.push({ sx: from.x, sy: from.y - 10, ex: to.x, ey: to.y - 10, t: 0 });
  }

  // ===== PISOS QUENTES ESTILO PIXEL AGENTS =====
  function drawFloors() {
    // 1. Área Principal: tábuas de madeira mel aconchegante
    for (let y = 4; y < 16; y++) {
      for (let x = 1; x < 25; x++) {
        const plankTone = ((x + (y % 2) * 2) % 3 === 0) ? '#c89c6e' : ((x + y) % 2 === 0 ? '#be9163' : '#b5885b');
        px(x * TILE, y * TILE, TILE, TILE, plankTone);
        px(x * TILE, y * TILE + TILE - 1, TILE, 1, '#9c7147'); // junta horizontal
        if ((x + y * 2) % 3 === 0) px(x * TILE, y * TILE, 1, TILE, '#a3784d'); // junta vertical da tábua
      }
    }

    // 2. Copa & Lounge: ladrilho creme/areia estilo café
    for (let y = 16; y < ROWS - 1; y++) {
      for (let x = 1; x < 25; x++) {
        px(x * TILE, y * TILE, TILE, TILE, (x + y) % 2 === 0 ? '#dfd6c7' : '#d2c7b5');
      }
    }
    // Tapete aconchegante do sofá
    outlinedBox(16 * TILE + 2, 19 * TILE + 2, 7 * TILE + 4, 4 * TILE - 4, '#9c2c39', '#631a23');
    px(16 * TILE + 5, 19 * TILE + 5, 7 * TILE - 2, 4 * TILE - 10, '#b33947');

    // 3. Sala QA / Revisão: piso cinza-azulado claro
    for (let y = 4; y < 13; y++) {
      for (let x = 26; x < COLS - 1; x++) {
        px(x * TILE, y * TILE, TILE, TILE, (x + y) % 2 === 0 ? '#c4cdd9' : '#b7c2d0');
      }
    }

    // 4. Sala Executiva do Pedro: madeira nobre + tapete ZHEP Crimson com borda creme
    for (let y = 14; y < ROWS - 1; y++) {
      for (let x = 26; x < COLS - 1; x++) {
        px(x * TILE, y * TILE, TILE, TILE, (y % 2 === 0) ? '#9e724e' : '#926745');
        px(x * TILE, y * TILE + TILE - 1, TILE, 1, '#7c5537');
      }
    }
    outlinedBox(27 * TILE, 15 * TILE, 11 * TILE, 7 * TILE, '#7a1b26', '#4a0f17');
    px(27 * TILE + 3, 15 * TILE + 3, 11 * TILE - 6, 7 * TILE - 6, '#e6dac8');
    px(27 * TILE + 5, 15 * TILE + 5, 11 * TILE - 10, 7 * TILE - 10, '#8b1e29');
  }

  // ===== PAREDES CLARAS + JANELAS ENSOLARADAS + QUADROS =====
  function drawWallsAndDecor() {
    // Parede superior creme com rodapé de madeira
    px(0, 0, COLS * TILE, 4 * TILE, '#e8e0d2');
    px(0, 0, COLS * TILE, 6, '#52423a'); // topo
    px(0, 3 * TILE + 4, COLS * TILE, 12, '#cbbda8'); // faixa wainscoting
    px(0, 3 * TILE + 13, COLS * TILE, 3, '#6b5344'); // rodapé
    px(0, 4 * TILE - 1, COLS * TILE, 1, INK);

    // 3 Janelas panorâmicas diurnas com céu azul, nuvens passando e árvores
    const cloudShift = Math.floor(tick / 18) % 64;
    [3, 18, 28].forEach((wx, idx) => {
      const x = wx * TILE, y = 10, w = 5 * TILE, h = 38;
      outlinedBox(x - 2, y - 2, w + 4, h + 4, '#7a5a43', INK);
      px(x, y, w, h, '#7ec0f7');
      px(x, y + 18, w, 20, '#a9d8ff');
      // Nuvens em movimento
      const cx1 = x + ((cloudShift + idx * 20) % (w - 16));
      px(cx1, y + 6, 14, 5, '#ffffff');
      px(cx1 + 3, y + 4, 8, 3, '#ffffff');
      // Copas de árvores lá fora
      px(x + 2, y + 26, 22, 12, '#499e63');
      px(x + 6, y + 23, 14, 6, '#62b87b');
      px(x + 48, y + 25, 28, 13, '#3c8754');
      px(x + 54, y + 22, 16, 6, '#56ab6f');
      // Esquadria da janela
      px(x + w / 2 - 1, y, 2, h, '#7a5a43');
      px(x, y + 20, w, 2, '#7a5a43');
    });

    // Placa oficial ZHEP DEV na parede central
    const lx = 10 * TILE + 8, ly = 14;
    outlinedBox(lx - 4, ly - 4, 74, 34, '#18141a', INK);
    px(lx - 3, ly - 3, 72, 2, '#8b1e29');
    // Símbolo Z
    px(lx + 2, ly + 3, 12, 3, '#e63850');
    px(lx + 9, ly + 6, 4, 4, '#e63850');
    px(lx + 5, ly + 10, 4, 4, '#e63850');
    px(lx + 2, ly + 14, 5, 7, '#e63850');
    px(lx + 11, ly + 5, 5, 7, '#f5f4f0');
    px(lx + 7, ly + 12, 4, 4, '#f5f4f0');
    px(lx + 3, ly + 18, 13, 3, '#f5f4f0');
    ctx.fillStyle = '#f5f4f0';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('ZHEP', lx + 22, ly + 14);
    ctx.fillStyle = '#f28b99';
    ctx.font = 'bold 7px monospace';
    ctx.fillText('PIXEL STUDIO', lx + 22, ly + 23);

    // Quadro Branco Kanban na sala QA (x: 34..37)
    const kx = 34 * TILE + 2, ky = 12;
    outlinedBox(kx, ky, 48, 32, '#ffffff', '#4a5568');
    px(kx + 4, ky + 6, 9, 6, '#ff6b7d');
    px(kx + 4, ky + 14, 9, 6, '#ffd166');
    px(kx + 18, ky + 6, 9, 6, '#6ea8fe');
    px(kx + 18, ky + 14, 9, 6, '#6ea8fe');
    px(kx + 32, ky + 6, 9, 6, '#57c88e');
    px(kx + 32, ky + 14, 9, 6, '#57c88e');

    // Moldura externa do escritório
    px(0, 4 * TILE, TILE, ROWS * TILE - 4 * TILE, '#52423a');
    px((COLS - 1) * TILE, 4 * TILE, TILE, ROWS * TILE - 4 * TILE, '#52423a');
    px(0, (ROWS - 1) * TILE, COLS * TILE, TILE, '#52423a');

    // Divisórias de madeira + vidro claro
    for (let y = 4; y < ROWS - 1; y++) {
      if ((y >= 9 && y <= 10) || (y >= 17 && y <= 18)) continue;
      outlinedBox(25 * TILE + 3, y * TILE, 10, TILE, '#a6d2e8', '#52423a');
      px(25 * TILE + 5, y * TILE + 2, 2, TILE - 4, '#d9f0fc'); // reflexo no vidro
    }
    outlinedBox(25 * TILE + 3, 13 * TILE + 3, 14 * TILE + 12, 10, '#6e5242', INK);
    outlinedBox(TILE, 16 * TILE + 5, 10 * TILE, 7, '#7c5d48', INK);
    outlinedBox(17 * TILE, 16 * TILE + 5, 8 * TILE + 4, 7, '#7c5d48', INK);

    // Plaquinhas legíveis de cada ambiente
    const drawSign = (tx, ty, text, bg, fg) => {
      ctx.font = 'bold 8px monospace';
      const w = Math.round(text.length * 5.2 + 8);
      outlinedBox(tx, ty, w, 12, bg, INK);
      ctx.fillStyle = fg;
      ctx.fillText(text, tx + 4, ty + 9);
    };
    drawSign(26 * TILE + 6, 4 * TILE + 4, 'QA / TESTES', '#e7f0ff', '#1e428a');
    drawSign(26 * TILE + 6, 14 * TILE + 2, 'MESA DO PEDRO', '#ffe8ec', '#7a1b26');
    drawSign(2 * TILE + 2, 16 * TILE + 2, 'CAFE & LOUNGE', '#f7f1e3', '#5c4636');
  }

  function drawPlant(tx, ty) {
    const x = tx * TILE, y = ty * TILE;
    px(x + 3, y + 13, 10, 3, 'rgba(0,0,0,0.22)');
    outlinedBox(x + 4, y + 8, 8, 7, '#c25e3e', INK);
    outlinedBox(x + 3, y + 7, 10, 3, '#d97250', INK);
    outlinedBox(x + 5, y + 1, 6, 7, '#34945a', INK);
    outlinedBox(x + 1, y + 3, 6, 5, '#46b370', INK);
    outlinedBox(x + 9, y + 3, 6, 5, '#46b370', INK);
    px(x + 6, y + 2, 3, 2, '#7ee0a0'); // brilho folha
  }

  function drawBookshelf(tx, ty) {
    const x = tx * TILE, y = ty * TILE;
    outlinedBox(x, y - 4, 2 * TILE, 20, '#7c5238', INK);
    px(x + 2, y - 2, 2 * TILE - 4, 6, '#4a3122');
    px(x + 2, y + 6, 2 * TILE - 4, 6, '#4a3122');
    // Livros coloridos
    const colors = ['#e63850', '#4678d6', '#57c88e', '#e4b04c', '#b37feb', '#f5f4f0'];
    for (let i = 0; i < 6; i++) {
      px(x + 3 + i * 4, y - 1, 3, 5, colors[i % colors.length]);
      px(x + 4 + i * 4, y + 7, 3, 5, colors[(i + 2) % colors.length]);
    }
  }

  function drawWaterCooler(tx, ty) {
    const x = tx * TILE, y = ty * TILE;
    px(x + 3, y + 13, 10, 3, 'rgba(0,0,0,0.2)');
    outlinedBox(x + 4, y + 5, 8, 10, '#eef2f7', INK);
    outlinedBox(x + 5, y - 2, 6, 8, '#72c5f7', '#2b6b94');
    px(x + 6, y, 2, 4, '#c4ebff');
    px(x + 6, y + 9, 2, 2, '#4678d6');
    px(x + 9, y + 9, 2, 2, '#e63850');
  }

  function drawDesk(deskX, deskY, agentId) {
    const x = deskX * TILE, y = deskY * TILE;
    const actor = actors.get(agentId);
    const working = actor && actor.state === 'working';
    const isErr = actor && actor.state === 'error';

    // Sombra suave no chão
    px(x + 2, y + 25, 46, 5, 'rgba(30,20,10,0.22)');
    // Mesa de madeira clara com contorno 1px
    outlinedBox(x, y + 4, 48, 22, '#9e6b43', INK);
    px(x + 2, y + 5, 44, 15, '#c78f5c');
    px(x + 2, y + 5, 44, 2, '#dead7c'); // brilho topo
    px(x + 3, y + 24, 3, 6, '#38343b');
    px(x + 42, y + 24, 3, 6, '#38343b');

    // Monitor duplo com contorno
    outlinedBox(x + 6, y - 2, 16, 12, '#2a2d3a', INK);
    outlinedBox(x + 24, y - 3, 18, 13, '#2a2d3a', INK);
    const scrBg = isErr ? (tick % 16 < 8 ? '#d63047' : '#7a1220') : working ? '#14332a' : '#26344a';
    px(x + 8, y, 12, 8, scrBg);
    px(x + 26, y - 1, 14, 9, scrBg);

    if (working) {
      const shift = Math.floor(tick / 8) % 3;
      px(x + 9, y + 1 + shift, 8, 1, '#57c88e');
      px(x + 9, y + 4, 10, 1, '#87a9ff');
      px(x + 27, y + 1 + shift, 10, 1, '#ffffff');
      px(x + 27, y + 4, 8, 1, '#ff7a8a');
      px(x + 27, y + 6, 11, 1, '#57c88e');
    } else if (isErr) {
      px(x + 31, y + 2, 4, 4, '#ffffff');
    } else {
      // Tela em standby com relógio/brilho sutil
      px(x + 28, y + 2, 6, 2, '#6ea8fe');
      px(x + 10, y + 3, 5, 2, '#87a9ff');
    }

    // Bases, teclado, mouse e caneca
    px(x + 12, y + 10, 4, 2, '#4a4e5e');
    px(x + 31, y + 10, 4, 2, '#4a4e5e');
    outlinedBox(x + 15, y + 14, 16, 5, '#e8e4dc', '#4a4540');
    px(x + 34, y + 15, 3, 4, '#e8e4dc');
    outlinedBox(x + 5, y + 13, 5, 5, '#ffffff', INK);
    px(x + 6, y + 14, 3, 2, '#6b3e24'); // café dentro da caneca
    if (tick % 36 < 18) px(x + 7, y + 10, 1, 2, 'rgba(255,255,255,0.75)');

    // Cadeira giratória acolchoada
    const cx = (deskX + 1) * TILE + 1, cy = (deskY + 2) * TILE + 1;
    outlinedBox(cx, cy + 4, 14, 9, '#393e52', INK);
    px(cx + 2, cy + 10, 10, 3, '#9c2230');
  }

  function drawFurniture() {
    Object.entries(DESKS).forEach(([id, d]) => drawDesk(d.deskX, d.deskY, id));

    drawBookshelf(22, 4);
    drawWaterCooler(8, 18);
    drawPlant(1, 4);
    drawPlant(24, 4);
    drawPlant(26, 5);
    drawPlant(37, 15);
    drawPlant(1, 21);

    // Mesa de QA (x: 30..35, y: 8..9)
    px(30 * TILE + 2, 10 * TILE - 1, 6 * TILE - 2, 4, 'rgba(0,0,0,0.18)');
    outlinedBox(30 * TILE, 8 * TILE + 2, 6 * TILE, 2 * TILE - 4, '#e8eef5', INK);
    px(30 * TILE + 2, 8 * TILE + 4, 6 * TILE - 4, 2 * TILE - 8, '#f7fafd');
    outlinedBox(31 * TILE + 2, 8 * TILE + 7, 16, 11, '#fffdf5', '#7b8794');
    px(31 * TILE + 5, 8 * TILE + 10, 10, 2, '#2e9e68');
    px(31 * TILE + 5, 8 * TILE + 14, 7, 2, '#4678d6');
    outlinedBox(34 * TILE, 8 * TILE + 7, 15, 10, '#2a2d3a', INK);
    px(34 * TILE + 2, 8 * TILE + 9, 11, 6, '#6ea8fe');

    // Mesa Executiva do Pedro (x: 30..35, y: 16..17)
    px(30 * TILE + 2, 18 * TILE - 1, 6 * TILE - 2, 4, 'rgba(0,0,0,0.28)');
    outlinedBox(30 * TILE, 16 * TILE + 2, 6 * TILE, 2 * TILE - 4, '#5c2c24', INK);
    px(30 * TILE + 2, 16 * TILE + 4, 6 * TILE - 4, 2 * TILE - 8, '#7a3b30');
    outlinedBox(32 * TILE + 4, 16 * TILE + 5, 22, 11, '#1a1c24', INK);
    px(32 * TILE + 6, 16 * TILE + 7, 18, 7, '#270d19');
    px(32 * TILE + 8, 16 * TILE + 9, 12, 2, '#e63850');

    // Pedro sentado na sala executiva
    drawCharacterSprite({
      x: 33 * TILE, y: 15 * TILE + 11,
      name: 'PEDRO',
      profile: { hair: '#231b20', hairHi: '#42353d', skin: '#f2c6a0', shirt: '#f5f4f0', inner: '#8b1e29', pants: '#232632', accessory: 'boss', hairStyle: 'swept' },
      state: 'boss',
      moving: false,
      selected: false,
      blinkOffset: 10
    });

    // Copa: balcão + máquina de espresso vermelha
    outlinedBox(2 * TILE, 18 * TILE, 5 * TILE, TILE + 2, '#8c6244', INK);
    px(2 * TILE + 2, 18 * TILE + 2, 5 * TILE - 4, TILE - 4, '#b88862');
    outlinedBox(3 * TILE, 17 * TILE + 6, 15, 13, '#333642', INK);
    px(3 * TILE + 2, 17 * TILE + 8, 11, 5, '#c92a3e');
    if (tick % 30 < 15) px(3 * TILE + 7, 17 * TILE + 3, 2, 2, 'rgba(255,255,255,0.85)');
    outlinedBox(5 * TILE + 3, 17 * TILE + 11, 6, 6, '#ffd166', INK);

    // Sofá aconchegante do lounge
    px(18 * TILE + 2, 22 * TILE + 3, 5 * TILE - 2, 4, 'rgba(0,0,0,0.22)');
    outlinedBox(18 * TILE, 21 * TILE, 5 * TILE, TILE + 4, '#475569', INK);
    px(18 * TILE + 2, 21 * TILE + 2, 5 * TILE - 4, 11, '#64748b');
    outlinedBox(18 * TILE + 5, 21 * TILE + 4, 11, 7, '#a82838', INK);
    outlinedBox(21 * TILE + 3, 21 * TILE + 4, 11, 7, '#e4b04c', INK);
  }

  function drawCharacterSprite({ x, y, name, profile, state, moving, selected, blinkOffset = 0, idleNote = '' }) {
    const cx = Math.round(x), cy = Math.round(y);
    const isWorking = state === 'working';
    const bob = moving ? (Math.floor(tick / 6) % 2 === 0 ? -1 : 1) : (isWorking && tick % 18 < 9 ? -1 : 0);
    const step = moving ? (Math.floor(tick / 6) % 2 === 0 ? 1 : -1) : 0;

    // Sombra ovalada no piso
    px(cx - 7, cy + 7, 14, 4, 'rgba(20,15,10,0.28)');

    // Aro de seleção claro e nítido
    if (selected) {
      ctx.strokeStyle = '#e63850';
      ctx.lineWidth = 2;
      ctx.strokeRect(cx - 11, cy - 20, 22, 31);
      ctx.lineWidth = 1;
    }

    // Pernas + sapatos com contorno 1px
    outlinedBox(cx - 6, cy + 2 + step, 6, 7, profile.pants, INK);
    outlinedBox(cx,     cy + 2 - step, 6, 7, profile.pants, INK);
    px(cx - 5, cy + 7 + step, 4, 2, '#1f1c1d');
    px(cx + 1, cy + 7 - step, 4, 2, '#1f1c1d');

    // Tronco com contorno 1px
    outlinedBox(cx - 7, cy - 7 + bob, 14, 11, profile.shirt, INK);
    px(cx - 2, cy - 6 + bob, 4, 7, profile.inner);
    if (profile.accessory === 'tie') {
      px(cx - 1, cy - 5 + bob, 2, 5, '#e63850');
    }

    // Braços (digitando, acenando para o Pedro ou descansando)
    const armL = state === 'waiting_approval' ? -6 : (isWorking && tick % 12 < 6 ? -2 : 0);
    const armR = isWorking && tick % 12 >= 6 ? -2 : 0;
    outlinedBox(cx - 10, cy - 5 + bob + armL, 4, 8, profile.shirt, INK);
    outlinedBox(cx + 6,  cy - 5 + bob + armR, 4, 8, profile.shirt, INK);
    px(cx - 9, cy + bob + armL + 1, 2, 2, profile.skin);
    px(cx + 7, cy + bob + armR + 1, 2, 2, profile.skin);

    // Cabeça 12x11 com contorno 1px estilo RPG 16-bit
    outlinedBox(cx - 6, cy - 17 + bob, 12, 11, profile.skin, INK);
    // Cabelo com contorno e brilho
    outlinedBox(cx - 6, cy - 19 + bob, 12, 5, profile.hair, INK);
    px(cx - 4, cy - 18 + bob, 6, 1, profile.hairHi);
    if (profile.hairStyle === 'long') {
      outlinedBox(cx - 7, cy - 15 + bob, 3, 10, profile.hair, INK);
      outlinedBox(cx + 4, cy - 15 + bob, 3, 10, profile.hair, INK);
    } else if (profile.hairStyle === 'bun') {
      outlinedBox(cx - 3, cy - 22 + bob, 6, 4, profile.hair, INK);
    } else if (profile.hairStyle === 'messy') {
      px(cx - 7, cy - 17 + bob, 2, 3, profile.hair);
      px(cx + 5, cy - 17 + bob, 2, 3, profile.hair);
    }

    // Olhos piscando naturalmente
    const blinking = ((tick + blinkOffset) % 150) > 144;
    if (blinking) {
      px(cx - 4, cy - 11 + bob, 3, 1, INK);
      px(cx + 1, cy - 11 + bob, 3, 1, INK);
    } else {
      px(cx - 4, cy - 12 + bob, 2, 2, INK);
      px(cx + 2, cy - 12 + bob, 2, 2, INK);
      px(cx - 4, cy - 12 + bob, 1, 1, '#ffffff');
      px(cx + 2, cy - 12 + bob, 1, 1, '#ffffff');
    }
    // Bochechas sutis
    px(cx - 5, cy - 9 + bob, 2, 1, 'rgba(220,110,110,0.45)');
    px(cx + 3, cy - 9 + bob, 2, 1, 'rgba(220,110,110,0.45)');

    // Acessórios identificáveis
    if (profile.accessory === 'glasses') {
      ctx.strokeStyle = '#1e3a8a';
      ctx.strokeRect(cx - 5.5, cy - 13.5 + bob, 4, 4);
      ctx.strokeRect(cx + 0.5, cy - 13.5 + bob, 4, 4);
    } else if (profile.accessory === 'headset') {
      px(cx - 7, cy - 14 + bob, 2, 5, '#e4b04c');
      px(cx + 5, cy - 14 + bob, 2, 4, '#e4b04c');
    } else if (profile.accessory === 'visor') {
      px(cx - 4, cy - 13 + bob, 8, 2, '#57c88e');
    }

    // Etiqueta de nome super legível
    ctx.font = 'bold 8px monospace';
    const label = String(name || '').toUpperCase();
    const tw = Math.round(label.length * 5.2);
    outlinedBox(cx - tw / 2 - 3, cy + 10, tw + 6, 11, state === 'boss' ? '#7a1b26' : '#1e191a', '#ffffff');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, cx - tw / 2, cy + 18);

    // Balão de fala branco estilo Pixel Agents (legível de longe!)
    if (state !== 'boss') {
      const meta = STATE_META[state] || STATE_META.idle;
      const bubbleText = (state === 'idle' && idleNote) ? idleNote : meta.short;
      const bw = Math.max(30, Math.round(bubbleText.length * 5.0 + 10));
      const floatY = (state === 'waiting_approval' || state === 'error') ? (tick % 26 < 13 ? -2 : 0) : 0;
      const bx = Math.round(cx - bw / 2);
      const by = cy - 34 + floatY;

      outlinedBox(bx, by, bw, 12, meta.bg, meta.border);
      px(cx - 1, by + 12, 3, 2, meta.border);
      px(cx, by + 11, 1, 2, meta.bg);
      ctx.fillStyle = meta.text;
      ctx.font = 'bold 7px monospace';
      ctx.fillText(bubbleText, bx + 5, by + 8);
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
        cat.wait = 140 + Math.floor(Math.random() * 160);
      }
    }
    const x = Math.round(cat.x), y = Math.round(cat.y);
    px(x - 5, y + 3, 10, 3, 'rgba(0,0,0,0.22)');
    outlinedBox(x - 5, y - 2, 10, 6, '#e68c3e', INK);
    outlinedBox(x + (cat.dir > 0 ? 2 : -6), y - 4, 6, 6, '#f2a154', INK);
    px(x + (cat.dir > 0 ? 2 : -6), y - 5, 2, 2, '#f2a154');
    px(x + (cat.dir > 0 ? 6 : -2), y - 5, 2, 2, '#f2a154');
    const tailWag = tick % 24 < 12 ? 0 : -1;
    px(x + (cat.dir > 0 ? -7 : 5), y - 3 + tailWag, 2, 4, '#c77028');
  }

  function updateAndDrawEnvelopes() {
    for (let i = envelopes.length - 1; i >= 0; i--) {
      const env = envelopes[i];
      env.t += 0.025;
      if (env.t >= 1) { envelopes.splice(i, 1); continue; }
      const x = env.sx + (env.ex - env.sx) * env.t;
      const y = env.sy + (env.ey - env.sy) * env.t - Math.sin(env.t * Math.PI) * 28;
      outlinedBox(x - 6, y - 4, 12, 8, '#ffffff', INK);
      px(x - 4, y - 2, 8, 1, '#e63850');
      px(x - 2, y - 1, 4, 1, '#e63850');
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
          actor.x += (dx / d) * 1.35;
          actor.y += (dy / d) * 1.35;
        }
      } else if (actor.state === 'idle') {
        // Comportamento autônomo estilo Pixel Agents: cada agente escolhe um ponto livre sem sobrepor outro colega
        actor.wanderTimer = (actor.wanderTimer ?? 180) - 1;
        if (actor.wanderTimer <= 0) {
          const desk = DESKS[actor.id];
          const choices = desk
            ? [{ x: desk.seatX, y: desk.seatY, note: 'Na mesa' }, ...IDLE_SPOTS]
            : IDLE_SPOTS;
          const freeChoices = choices.filter(spot => {
            for (const other of actors.values()) {
              if (other.id === actor.id) continue;
              const ox = Math.round(other.x / TILE);
              const oy = Math.round(other.y / TILE);
              if (Math.hypot(spot.x - other.goalX, spot.y - other.goalY) < 2) return false;
              if (Math.hypot(spot.x - ox, spot.y - oy) < 2) return false;
            }
            return true;
          });
          const pool = freeChoices.length ? freeChoices : (desk ? [{ x: desk.seatX, y: desk.seatY, note: 'Na mesa' }] : choices);
          const pick = pool[Math.floor(Math.random() * pool.length)];
          actor.idleNote = pick.note || 'Livre';
          actor.goalX = pick.x;
          actor.goalY = pick.y;
          actor.path = bfsPath(actor.x / TILE, actor.y / TILE, pick.x, pick.y);
          actor.wanderTimer = 260 + Math.floor(Math.random() * 280);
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
        blinkOffset: a.blinkOffset || 0,
        idleNote: a.idleNote || ''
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
      if (Math.hypot(a.x - cx, a.y - cy) < 22) {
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
