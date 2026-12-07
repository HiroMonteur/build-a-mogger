'use strict';
const gist = require('./gist.js');
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), os = require('os');
const PORT = +process.env.PORT || 3000;
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const IMG = path.join(DATA, 'img'), PUB = path.join(__dirname, 'public');
fs.mkdirSync(IMG, { recursive: true });

const STATS = ['yeux', 'machoire', 'muscles', 'hauteur', 'aura'];
const RARITIES = ['commun', 'pascommun', 'rare', 'epique', 'legendaire', 'mythique'];
const DEFAULTS = {
  timer: 20, aiDelay: 15, reward: 100, startMoney: 500,
  prices: { reveal: 75, best: 50, reroll: 100, swap: 150, shuffle: 60, steal: 300 },
  weights: { commun: 40, pascommun: 27, rare: 17, epique: 10, legendaire: 4, mythique: 2 },
};
const ROLL_MS = 1900, INTRO_MS = 3500, SHOW_MS = 13500;

/* ---------- stockage ---------- */
const file = path.join(DATA, 'db.json');
let db;
if (fs.existsSync(file)) db = JSON.parse(fs.readFileSync(file, 'utf8')); // un fichier abîmé doit arrêter, pas être écrasé
else db = { moggers: require('./seed.js'), players: {}, admin: null, settings: {} };
db.settings = { ...DEFAULTS, ...db.settings, prices: { ...DEFAULTS.prices, ...db.settings.prices }, weights: { ...DEFAULTS.weights, ...db.settings.weights } };
function flush() { const j = JSON.stringify(db); fs.writeFileSync(file + '.tmp', j); fs.renameSync(file + '.tmp', file); gist.saveDb(j); }
let saveT = null;
function save() { if (!saveT) saveT = setTimeout(() => { saveT = null; try { flush(); } catch (e) { console.error('Sauvegarde impossible', e); } }, 400); }
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { try { flush(); } catch (e) { console.error(e); } Promise.race([gist.flush(), new Promise(r => setTimeout(r, 8000))]).finally(() => process.exit(0)); });
flush();

/* ---------- utilitaires ---------- */
const rid = (n = 16) => crypto.randomBytes(n).toString('hex');
const rnd = a => a[crypto.randomInt(a.length)];
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const int = (v, lo, hi) => { v = Math.round(Number(v)); if (!Number.isFinite(v)) throw bad('Nombre invalide'); return Math.min(hi, Math.max(lo, v)); };
const bad = (m, code = 400) => Object.assign(new Error(m), { code });
const pub = m => m && { id: m.id, name: m.name, sub: m.sub, rarity: m.rarity, img: m.img };
const active = () => db.moggers.filter(m => m.active);

function draw(used) {
  let pool = active().filter(m => !used.has(m.id));
  if (!pool.length) pool = active();
  const w = {}; for (const m of pool) w[m.rarity] = (w[m.rarity] || []).concat(m);
  const ks = Object.keys(w), tot = ks.reduce((a, k) => a + db.settings.weights[k], 0);
  let pick;
  if (tot <= 0) pick = rnd(pool);
  else { let x = Math.random() * tot; let k = ks.find(k => (x -= db.settings.weights[k]) < 0) || ks[0]; pick = rnd(w[k]); }
  used.add(pick.id);
  return { ...pick, stats: { ...pick.stats } };
}

/* ---------- joueurs + flux ---------- */
const streams = new Map(); // pid -> Set(res)
const goneT = new Map();
const where = new Map();   // pid -> roomId
const P = id => db.players[id];
function send(pid) {
  const set = streams.get(pid); if (!set) return;
  const data = 'data: ' + JSON.stringify(view(pid)) + '\n\n';
  for (const r of set) r.write(data);
}
function pushRoom(r) { for (const s of r.seats) if (s && s.pid) send(s.pid); pushLobby(); }
let lobT = null;
function pushLobby() { if (!lobT) lobT = setTimeout(() => { lobT = null; for (const pid of streams.keys()) if (!where.has(pid)) send(pid); }, 80); }

function view(pid) {
  const p = P(pid), room = rooms.get(where.get(pid));
  const v = { me: { name: p.name, avatar: p.avatar, money: p.money, wins: p.wins, losses: p.losses, seen: p.seen }, prices: db.settings.prices, reward: db.settings.reward, catalog: catalogV };
  if (room) v.room = roomView(room, pid);
  else {
    v.online = streams.size;
    v.rooms = [...rooms.values()].filter(r => !r.priv).map(r => ({ id: r.id, name: r.name, n: r.seats.filter(Boolean).length, phase: r.phase, round: r.round, players: r.seats.filter(Boolean).map(s => ({ name: s.name, avatar: s.avatar })) }));
  }
  return v;
}
function roomView(r, pid) {
  const i = r.seats.findIndex(s => s && s.pid === pid), now = Date.now();
  const open = r.phase === 'showdown' || r.phase === 'result';
  const seat = (s, mine) => s && {
    name: s.name, avatar: s.avatar, bot: !!s.bot, locked: s.locked, rematch: s.rematch,
    card: pub(s.card), rollLeft: Math.max(0, s.rollUntil - now),
    cardStats: mine && s.revealed && s.card ? s.card.stats : null, best: mine ? s.best : null, lastSlot: s.lastSlot,
    slots: Object.fromEntries(STATS.map(k => [k, s.slots[k] && { ...pub(s.slots[k]), round: s.slotRound[k], val: open ? s.slots[k].stats[k] : undefined }])),
  };
  return { id: r.id, name: r.name, priv: r.priv, code: r.priv ? r.id : null, phase: r.phase, round: r.round, left: Math.max(0, r.ends - now), timer: db.settings.timer, match: r.match,
    elapsed: r.phase === 'showdown' ? now - r.startedAt : 0, me: seat(r.seats[i], true), opp: seat(r.seats[1 - i], false), note: r.note,
    usedSteal: r.seats[i].stole, usedSwap: r.seats[i].swapped,
    result: open && r.result ? { win: r.result.winner === i, draw: r.result.winner === -1, forfeit: r.result.forfeit, gain: r.phase === 'result' ? r.result.gain[i] : 0 } : null };
}

/* ---------- rooms ---------- */
const rooms = new Map();
const mk = (id, name, priv) => { const r = { id, name, priv, seats: [null, null], phase: 'wait', round: 0, ends: 0, timer: null, seq: 0, used: new Set(), note: null, result: null, match: 0 }; rooms.set(id, r); return r; };
['Table du Dojo', 'Table Néon', 'Table des Titans', 'Table Sigma', 'Table Givrée', 'Table Royale'].forEach((n, i) => mk('T' + (i + 1), n, false));
function at(r, ms, fn) { clearTimeout(r.timer); const q = ++r.seq; r.ends = Date.now() + ms; r.timer = setTimeout(() => { if (r.seq === q) fn(); }, ms); }
function stop(r) { clearTimeout(r.timer); r.seq++; r.ends = 0; }
const seatOf = p => ({ ...fresh(), pid: p.id, name: p.name, avatar: p.avatar });
const fresh = () => ({ card: null, slots: {}, slotRound: {}, locked: false, revealed: false, best: null, stole: false, swapped: false, rematch: false, rollUntil: 0, lastSlot: null });
const BOTS = ['Bot_Mogger', 'Bot_Sigma', 'Bot_Jawline', 'Bot_Chad', 'Bot_Mewing'];

function sit(pid, r) {
  if (where.has(pid)) throw bad('Tu es déjà dans une room');
  if (r.phase !== 'wait') throw bad('Partie déjà en cours');
  const i = r.seats.indexOf(null); if (i < 0) throw bad('Room pleine');
  if (active().length < 2) throw bad('Pas assez de moggers actifs');
  r.seats[i] = seatOf({ ...P(pid), id: pid }); where.set(pid, r.id);
  if (r.seats[0] && r.seats[1]) start(r); else waiting(r);
}
function waiting(r) {
  r.phase = 'wait'; r.round = 0; r.result = null; r.note = null;
  if (r.priv) stop(r); else at(r, db.settings.aiDelay * 1000, () => addBot(r));
  pushRoom(r);
}
function addBot(r) {
  if (r.phase !== 'wait') return;
  const i = r.seats.indexOf(null); if (i < 0) return;
  r.seats[i] = { ...fresh(), pid: null, bot: true, name: rnd(BOTS), avatar: '🤖' }; start(r);
}
function start(r) {
  r.match++; r.used = new Set(); r.result = null; r.note = null; r.round = 0; r.phase = 'intro';
  r.seats = r.seats.map(s => ({ ...s, ...fresh() }));
  at(r, INTRO_MS, () => nextRound(r)); pushRoom(r);
}
function give(r, s) {
  s.card = draw(r.used); s.revealed = false; s.best = null; s.rollUntil = Date.now() + ROLL_MS;
  if (s.pid && P(s.pid) && !P(s.pid).seen.includes(s.card.id)) { P(s.pid).seen.push(s.card.id); save(); }
}
function nextRound(r) {
  if (r.round >= 5) return showdown(r);
  r.round++; r.phase = 'build'; r.note = null;
  for (const s of r.seats) { s.locked = s.stole = s.swapped = false; s.lastSlot = null; give(r, s); }
  at(r, db.settings.timer * 1000 + ROLL_MS, () => { for (const s of r.seats) if (!s.locked) lock(r, s, rnd(free(s)), true); settle(r); });
  const rd = r.round, m = r.match;
  for (const s of r.seats) if (s.bot) setTimeout(() => {
    if (r.phase !== 'build' || r.round !== rd || r.match !== m || s.locked || !r.seats.includes(s)) return;
    lock(r, s, Math.random() < .7 ? bestSlot(s) : rnd(free(s))); settle(r);
  }, Math.min(ROLL_MS + 1200 + Math.random() * 5000, db.settings.timer * 1000));
  pushRoom(r);
}
const free = s => STATS.filter(k => !s.slots[k]);
const bestSlot = s => free(s).reduce((a, b) => s.card.stats[b] > s.card.stats[a] ? b : a);
function lock(r, s, k) { s.slots[k] = s.card; s.slotRound[k] = r.round; s.locked = true; s.lastSlot = k; }
function settle(r) {
  if (r.seats.every(s => s.locked)) at(r, 1300, () => nextRound(r));
  pushRoom(r);
}
const total = s => STATS.reduce((a, k) => a + (s.slots[k] ? s.slots[k].stats[k] : 0), 0);
function showdown(r) {
  const [a, b] = r.seats.map(total);
  r.phase = 'showdown'; r.startedAt = Date.now();
  r.result = { winner: a === b ? -1 : a > b ? 0 : 1, gain: [0, 0], forfeit: false };
  at(r, SHOW_MS, () => finish(r)); pushRoom(r);
}
function finish(r) {
  r.phase = 'result';
  r.seats.forEach((s, i) => {
    if (!s || !s.pid || !P(s.pid)) return;
    const p = P(s.pid), w = r.result.winner;
    const g = w === i ? db.settings.reward : w === -1 ? Math.round(db.settings.reward / 2) : 0;
    r.result.gain[i] = g; p.money += g; if (w === i) p.wins++; else if (w !== -1) p.losses++;
  });
  save(); r.seats.forEach(s => { if (s) s.rematch = !!s.bot; });
  at(r, 30000, () => reset(r)); pushRoom(r);
}
function reset(r) {
  const pids = r.seats.filter(s => s && s.pid).map(s => s.pid);
  stop(r); pids.forEach(p => where.delete(p));
  r.seats = [null, null]; r.phase = 'wait'; r.round = 0; r.result = null; r.note = null;
  if (r.priv) rooms.delete(r.id);
  pids.forEach(send); pushLobby();
}
function leave(pid) {
  const r = rooms.get(where.get(pid)); if (!r) return;
  const i = r.seats.findIndex(s => s && s.pid === pid), o = r.seats[1 - i];
  const live = r.phase !== 'wait' && r.phase !== 'result';
  where.delete(pid);
  if (live) {
    if (!o.pid) { P(pid).losses++; save(); reset(r); }
    else { // l'adversaire humain gagne par forfait
      r.result = { winner: 1 - i, gain: [0, 0], forfeit: true };
      finish(r); r.seats[i] = { ...r.seats[i], pid: null, left: true, rematch: false };
      pushRoom(r);
    }
  } else {
    if (!o || !o.pid) reset(r);
    else if (r.phase === 'wait') { r.seats[i] = null; pushRoom(r); }
    else { r.seats[i] = { ...r.seats[i], pid: null, left: true, rematch: false }; pushRoom(r); }
  }
  send(pid); pushLobby();
}

/* ---------- actions ---------- */
function pay(p, n) { if (p.money < n) throw bad('Pas assez de $'); p.money -= n; save(); }
const ACT = {
  profile(p, b) { const n = clean(b.name, 16); if (n.length < 2) throw bad('Pseudo trop court'); p.name = n; if (AV.includes(b.avatar)) p.avatar = b.avatar; p.named = true; save(); },
  sit(p, b) { const r = rooms.get(clean(b.id, 8).toUpperCase()); if (!r) throw bad('Room introuvable'); sit(p.id, r); },
  create(p) { if (where.has(p.id)) throw bad('Tu es déjà dans une room'); let id; do id = Array.from({ length: 5 }, () => rnd([...'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'])).join(''); while (rooms.has(id)); const r = mk(id, 'Room de ' + p.name, true); try { sit(p.id, r); } catch (e) { rooms.delete(id); throw e; } },
  leave(p) { leave(p.id); },
  ai(p) { const r = rooms.get(where.get(p.id)); if (r) addBot(r); },
  rematch(p, b, r, s, o) {
    if (!r || r.phase !== 'result') return;
    s.rematch = true;
    if (o.left) { r.seats[r.seats.indexOf(o)] = null; Object.assign(s, fresh()); waiting(r); }
    else if (o.rematch) start(r); else pushRoom(r);
  },
  lock(p, b, r, s) { turn(r, s); if (!STATS.includes(b.slot) || s.slots[b.slot]) throw bad('Emplacement indisponible'); lock(r, s, b.slot); settle(r); },
  reveal(p, b, r, s) { turn(r, s); if (s.revealed) return; pay(p, db.settings.prices.reveal); s.revealed = true; send(p.id); },
  best(p, b, r, s) { turn(r, s); if (s.best) return; pay(p, db.settings.prices.best); s.best = bestSlot(s); send(p.id); },
  reroll(p, b, r, s) { turn(r, s); pay(p, db.settings.prices.reroll); give(r, s); extend(r); pushRoom(r); },
  swap(p, b, r, s, o) {
    turn(r, s); if (o.locked) throw bad("L'adversaire a déjà verrouillé"); if (o.rollUntil > Date.now()) throw bad('Attends la fin du tirage');
    if (s.swapped) throw bad('Déjà utilisé cette manche');
    pay(p, db.settings.prices.swap); s.swapped = true; [s.card, o.card] = [o.card, s.card];
    for (const x of [s, o]) { x.revealed = false; x.best = null; }
    r.note = p.name + ' a échangé les moggers !'; pushRoom(r);
  },
  shuffle(p, b, r, s) {
    turn(r, s); const ks = STATS.filter(k => s.slots[k]); if (ks.length < 2) throw bad('Il faut 2 stats verrouillées');
    pay(p, db.settings.prices.shuffle); const cs = ks.map(k => s.slots[k]), n = 1 + crypto.randomInt(ks.length - 1);
    ks.forEach((k, i) => { s.slots[k] = cs[(i + n) % cs.length]; });
    r.note = p.name + ' a mélangé son build !'; pushRoom(r);
  },
  steal(p, b, r, s, o) {
    turn(r, s); const k = b.slot; if (!STATS.includes(k) || !o.slots[k]) throw bad('Rien à voler'); if (o.slotRound[k] >= r.round) throw bad('Vient juste d\'être verrouillé');
    if (s.stole) throw bad('Un seul vol par manche');
    pay(p, db.settings.prices.steal); s.stole = true; [s.card, o.slots[k]] = [o.slots[k], s.card]; s.revealed = false; s.best = null;
    r.note = p.name + ' a volé ' + s.card.name + ' !'; pushRoom(r);
  },
};
function extend(r) { const need = ROLL_MS + 3000; if (r.ends - Date.now() < need) at(r, need, () => { for (const s of r.seats) if (!s.locked) lock(r, s, rnd(free(s))); settle(r); }); }
function turn(r, s) { if (!r || r.phase !== 'build' || s.locked || s.rollUntil > Date.now()) throw bad('Action impossible maintenant'); }
const AV = ['😎', '🗿', '🥷', '😈', '🐺', '🦁', '👑', '🤴', '🧛', '🦍', '🐉', '💀'];

/* ---------- admin ---------- */
const sessions = new Map(), fails = new Map();
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const same = (a, b) => { a = crypto.createHash('sha256').update(a).digest(); b = crypto.createHash('sha256').update(b).digest(); return crypto.timingSafeEqual(a, b); };
const envPw = process.env.ADMIN_PASSWORD;
function isLocal(req) {
  const ip = req.socket.remoteAddress || '', h = (req.headers.host || '').replace(/:\d+$/, '');
  return /^(::1|127\.|::ffff:127\.)/.test(ip) && ['localhost', '127.0.0.1', '[::1]'].includes(h) && !req.headers['x-forwarded-for'] && !req.headers.forwarded;
}
const isAdmin = c => c.adm && sessions.get(c.adm) > Date.now();
let catalogV = 1;
function changed() { catalogV++; save(); for (const p of streams.keys()) send(p); }
function saveImg(data) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(data || ''); if (!m) throw bad('Image invalide');
  const buf = Buffer.from(m[2], 'base64');
  const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : buf.toString('latin1', 1, 4) === 'PNG' ? 'png' : buf.toString('latin1', 8, 12) === 'WEBP' ? 'webp' : null;
  if (!ext) throw bad('Image invalide');
  const n = rid(8) + '.' + ext; fs.writeFileSync(path.join(IMG, n), buf); gist.saveImg(n, buf); return '/img/' + n;
}
function rmImg(u) { if (!u) return; const n = path.basename(u); try { fs.unlinkSync(path.join(IMG, n)); } catch {} gist.delImg(n); }
const ADM = {
  list: () => ({ moggers: db.moggers, settings: db.settings }),
  save(b) {
    const name = clean(b.name, 30); if (!name) throw bad('Nom obligatoire');
    if (!RARITIES.includes(b.rarity)) throw bad('Rareté invalide');
    const stats = {}; for (const k of STATS) stats[k] = int(b.stats && b.stats[k], 0, 100);
    const old = b.id ? db.moggers.find(x => x.id === b.id) : null; if (b.id && !old) throw bad('Mogger introuvable', 404);
    if (old && old.active && !b.active && active().length <= 2) throw bad('Garde au moins 2 moggers actifs');
    const m = old || { id: rid(6), img: null };
    let img = m.img; if (b.image) img = saveImg(b.image); else if (b.removeImage) img = null;
    if (img !== m.img) rmImg(m.img);
    Object.assign(m, { name, sub: clean(b.sub, 30), rarity: b.rarity, stats, active: !!b.active, img });
    if (!old) db.moggers.unshift(m);
    changed(); return { mogger: m };
  },
  delete(b) {
    const m = db.moggers.find(x => x.id === b.id); if (!m) throw bad('Mogger introuvable', 404);
    if (m.active && active().length <= 2) throw bad('Garde au moins 2 moggers actifs');
    db.moggers = db.moggers.filter(x => x !== m); rmImg(m.img); changed(); return {};
  },
  settings(b) {
    const s = { timer: int(b.timer, 5, 120), aiDelay: int(b.aiDelay, 1, 120), reward: int(b.reward, 0, 1e6), startMoney: int(b.startMoney, 0, 1e6), prices: {}, weights: {} };
    for (const k in DEFAULTS.prices) s.prices[k] = int(b.prices[k], 0, 1e6);
    for (const k in DEFAULTS.weights) s.weights[k] = int(b.weights[k], 0, 1000);
    db.settings = s; changed(); return { settings: s };
  },
};

/* ---------- http ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(x => x.trim().split('=')).filter(x => x[1]));
const cookie = (req, n, v, age) => `${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}` + (req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '');
function json(res, o, code = 200, h = {}) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...h }); res.end(JSON.stringify(o)); }
function body(req, max) {
  return new Promise((ok, no) => {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) return no(bad('JSON attendu', 415));
    let n = 0; const a = [];
    req.on('data', d => { n += d.length; if (n > max) { no(bad('Trop volumineux', 413)); req.destroy(); } else a.push(d); });
    req.on('end', () => { try { const o = JSON.parse(Buffer.concat(a).toString('utf8') || '{}'); if (!o || typeof o !== 'object') throw 0; ok(o); } catch { no(bad('JSON invalide')); } });
    req.on('error', no);
  });
}
const FILES = { '/': 'index.html', '/admin': 'admin.html', '/style.css': 'style.css', '/app.js': 'app.js', '/shared.js': 'shared.js', '/admin.js': 'admin.js' };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

async function handle(req, res) {
  const u = new URL(req.url, 'http://x').pathname, c = cookies(req);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method === 'GET') {
    let f = own(FILES, u) ? path.join(PUB, FILES[u]) : /^\/img\/[a-f0-9]{16}\.(jpg|png|webp)$/.test(u) ? path.join(IMG, path.basename(u)) : null;
    if (f) {
      if (!fs.existsSync(f)) return json(res, { error: 'Introuvable' }, 404);
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)], 'Cache-Control': u.startsWith('/img') ? 'public, max-age=31536000' : 'no-cache' });
      return fs.createReadStream(f).pipe(res);
    }
    if (u === '/api/moggers') return json(res, active().map(pub));
    if (u === '/api/index') {
      const seen = new Set(own(db.players, c.pid || '') ? P(c.pid).seen : []);
      return json(res, active().map(m => seen.has(m.id) ? { ...pub(m), stats: m.stats } : { id: m.id, rarity: m.rarity, hidden: true }));
    }
    if (u === '/api/top') return json(res, Object.values(db.players).filter(p => p.wins).sort((a, b) => b.wins - a.wins).slice(0, 20).map(p => ({ name: p.name, avatar: p.avatar, wins: p.wins, losses: p.losses })));
    if (u === '/api/admin/status') return json(res, { logged: !!isAdmin(c), setup: !envPw && !db.admin, local: isLocal(req) });
    if (u === '/api/stream') {
      const pid = c.pid; if (!pid || !own(db.players, pid)) return json(res, { error: 'Session' }, 401);
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
      clearTimeout(goneT.get(pid)); goneT.delete(pid);
      if (!streams.has(pid)) streams.set(pid, new Set()); streams.get(pid).add(res);
      send(pid); pushLobby();
      const ka = setInterval(() => res.write(': ok\n\n'), 20000);
      res.on('close', () => {
        clearInterval(ka); const s = streams.get(pid); if (!s) return; s.delete(res);
        if (!s.size) { streams.delete(pid); goneT.set(pid, setTimeout(() => { goneT.delete(pid); leave(pid); }, 20000)); pushLobby(); }
      });
      return;
    }
    return json(res, { error: 'Introuvable' }, 404);
  }
  if (req.method !== 'POST') return json(res, { error: 'Méthode' }, 405);
  if (u === '/api/hello') {
    await body(req, 1000);
    if (c.pid && own(db.players, c.pid)) return json(res, { avatars: AV, named: !!P(c.pid).named });
    const id = rid();
    db.players[id] = { id, name: 'Normie' + (1000 + crypto.randomInt(9000)), avatar: rnd(AV), money: db.settings.startMoney, wins: 0, losses: 0, seen: [], named: false }; save();
    return json(res, { avatars: AV, named: false }, 200, { 'Set-Cookie': cookie(req, 'pid', id, 31536000) });
  }
  if (u.startsWith('/api/act/')) {
    const a = u.slice(9); if (!own(ACT, a)) return json(res, { error: 'Action inconnue' }, 404);
    if (!c.pid || !own(db.players, c.pid)) return json(res, { error: 'Session' }, 401);
    const b = await body(req, 5000), p = P(c.pid), r = rooms.get(where.get(p.id));
    const s = r && r.seats.find(x => x && x.pid === p.id), o = r && r.seats.find(x => x !== s);
    ACT[a](p, b, r, s, o); send(p.id); return json(res, { ok: true });
  }
  if (u === '/api/admin/login' || u === '/api/admin/setup') {
    const b = await body(req, 2000), pw = String(b.password || ''), ip = (process.env.RENDER && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress;
    const f = fails.get(ip); if (f && f.n >= 8 && f.until > Date.now()) throw bad('Trop d\'essais, attends 5 minutes', 429);
    if (u.endsWith('setup')) {
      if (envPw || db.admin) throw bad('Déjà configuré', 403);
      if (!isLocal(req)) throw bad('À faire depuis le PC qui héberge (localhost)', 403);
      if (pw.length < 8) throw bad('8 caractères minimum');
      const salt = rid(); db.admin = { salt, hash: hash(pw, salt) }; flush();
    } else {
      const ok = envPw ? same(pw, envPw) : db.admin && same(hash(pw, db.admin.salt), db.admin.hash);
      if (!ok) { fails.set(ip, { n: (f && f.until > Date.now() ? f.n : 0) + 1, until: Date.now() + 300000 }); throw bad('Mot de passe incorrect', 403); }
      fails.delete(ip);
    }
    const t = rid(24); sessions.set(t, Date.now() + 7 * 864e5);
    return json(res, { ok: true }, 200, { 'Set-Cookie': cookie(req, 'adm', t, 604800) });
  }
  if (u.startsWith('/api/admin/')) {
    if (!isAdmin(c)) return json(res, { error: 'Non connecté' }, 401);
    const a = u.slice(11), b = await body(req, 4e6);
    if (a === 'logout') { sessions.delete(c.adm); return json(res, { ok: true }); }
    if (!own(ADM, a)) return json(res, { error: 'Action inconnue' }, 404);
    return json(res, ADM[a](b));
  }
  json(res, { error: 'Introuvable' }, 404);
}
const server = http.createServer((q, s) => handle(q, s).catch(e => { if (!e.code || typeof e.code !== 'number') console.error(e); if (!s.headersSent) json(s, { error: typeof e.code === 'number' ? e.message : 'Erreur serveur' }, typeof e.code === 'number' ? e.code : 500); }))
  .listen(PORT, () => {
    console.log('\n  BUILD A MOGGER\n  Sur ce PC :   http://localhost:' + PORT + '\n  Admin :       http://localhost:' + PORT + '/admin');
    for (const l of Object.values(os.networkInterfaces()).flat()) if (l.family === 'IPv4' && !l.internal) console.log('  Téléphone :   http://' + l.address + ':' + PORT + '  (même Wi-Fi)');
  });
