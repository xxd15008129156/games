(() => {
'use strict';

const CFG = window.FISH_GAME_CONFIG;
if (!CFG) {
  document.getElementById('load').textContent = '数值配置加载失败，请确认 config/game-config.js 存在';
  return;
}

const FISH = CFG.fish;
const CANNON = CFG.cannon;
const ITEM_DEFS = CFG.items;
const DIFF = CFG.difficulty;
const SPAWN = CFG.spawn;
const COMBO_CFG = CFG.combo;
const EVENTS = CFG.events || {};
const CHEST_CFG = EVENTS.chest || {};
const hunt = EVENTS.bounty;
let bounty = null, nextHunt = hunt?.first;

const ITEM_ICONS = {
  freeze: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M4.2 6.5l15.6 11M19.8 6.5L4.2 17.5M12 5l-2.2-2M12 5l2.2-2M12 19l-2.2 2M12 19l2.2 2M6.1 8.2 3.4 7.5M6.1 8.2 5.4 5.5M17.9 15.8l2.7.7M17.9 15.8l-.7 2.7M17.9 8.2l.7-2.7M17.9 8.2l2.7-.7M6.1 15.8l-.7 2.7M6.1 15.8l-2.7.7"/></svg>',
  rapid: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/></svg>',
  net: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v7a8 8 0 0 1-16 0V4Z"/><path d="M4 9h16M8 4v15M12 4v15M16 4v15M9 19l-2 3M15 19l2 3"/></svg>',
  laser: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h13M16 8l5 4-5 4V8Z"/><path d="M7 7v10M11 9v6"/></svg>',
  bomb: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="15" r="6"/><path d="M14.5 10.5 17 8M17 8c0-2 2-3 4-3-1 2 0 4-2 5M17 8l2 2"/></svg>',
  lure: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12c2.8-3.8 8.4-4.8 12.2-1.6L20 7.5v9l-4.3-2.9C11.9 16.8 6.3 15.8 3.5 12Z"/><circle cx="8" cy="11.4" r=".9" fill="currentColor" stroke="none"/><path d="M17.5 3.2v3.2M15.9 4.8l1.6-1.6 1.6 1.6"/></svg>'
};

const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rand = (a, b) => a + Math.random() * (b - a);
const fmt = n => Math.floor(Number(n) || 0).toLocaleString('en-US');

if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) {
    this.rect(x, y, w, h);
    return this;
  };
}

const scene = $('game');
const ctx = scene.getContext('2d');
const coinTag = '<img alt="金币" src="' + ASSETS.coin + '">';

const SAVE_KEY = 'ocean.coinfishing.v2';
const OLD_SAVE_KEY = 'ocean.coinfishing.v1';

function freshState() {
  return {
    coins: 100000,
    exp: 0,
    level: 1,
    shotIndex: 0,
    caught: new Array(FISH.length).fill(0),
    shots: 0,
    earned: 0,
    best: 0,
    sound: true,
    artStyle: 'reef',
    items: Object.fromEntries(ITEM_DEFS.map(i => [i.id, { unlocked: false }]))
  };
}

function validState(data) {
  if (!data || typeof data !== 'object') return false;
  const nonNegInt = n => Number.isSafeInteger(n) && n >= 0;
  return nonNegInt(data.coins) && nonNegInt(data.exp) &&
    Number.isInteger(data.level) && data.level >= 1 && data.level <= CANNON.maxLevel &&
    Number.isInteger(data.shotIndex) && data.shotIndex >= 0 && data.shotIndex < CANNON.shotCosts.length &&
    Array.isArray(data.caught) && data.caught.length === FISH.length && data.caught.every(nonNegInt);
}

function loadState() {
  let game = freshState();
  let canSave = true;
  try {
    const old = JSON.parse(localStorage.getItem(OLD_SAVE_KEY));
    if (old && Number.isFinite(old.coins)) {
      game.coins = Math.max(game.coins, old.coins);
      game.sound = old.sound !== false;
      game.best = Math.max(0, old.best || 0);
      game.shots = Math.max(0, old.shots || 0);
      game.earned = Math.max(0, old.earned || 0);
      game.level = clamp(old.level || 1, 1, 8);
      if (Array.isArray(old.caught)) {
        old.caught.slice(0, FISH.length).forEach((n, i) => { game.caught[i] = Math.max(0, n | 0); });
      }
    }
  } catch { /* 旧存档可忽略 */ }

  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (validState(saved)) {
      game = { ...freshState(), ...saved };
      game.items = Object.fromEntries(ITEM_DEFS.map(def => {
        const savedItem = saved.items && saved.items[def.id];
        let unlocked = !!(savedItem && savedItem.unlocked);
        if (def.id === 'lure' && !unlocked) {
          unlocked = !!(saved.items && saved.items.magnet && saved.items.magnet.unlocked);
        }
        return [def.id, { unlocked }];
      }));
    }
  } catch {
    canSave = false;
  }
  return { game, canSave };
}

const loaded = loadState();
let game = loaded.game;
let canSave = loaded.canSave;

function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(game));
    canSave = true;
  } catch {
    canSave = false;
  }
}

const imageMap = {};
for (const [id, src] of Object.entries(ASSETS)) {
  if (typeof src === 'string' && src.startsWith('data:image')) {
    const img = new Image();
    img.src = src;
    imageMap[id] = img;
  }
}
document.querySelectorAll('[data-img]').forEach(el => { el.src = ASSETS[el.dataset.img]; });
$('world').style.backgroundImage = 'url(' + ASSETS.sea + ')';
function spriteKey(art) {
  return (game.artStyle === 'toon' ? 't' : 'f') + art;
}

function spriteAspect(art) {
  const img = imageMap[spriteKey(art)];
  return img?.naturalWidth ? img.naturalHeight / img.naturalWidth : 0.62;
}

function syncFishIcons() {
  const src = ASSETS[spriteKey(0)];
  $('icon').href = src;
  $('caughtStat').querySelector('img').src = src;
}
syncFishIcons();

let audioCtx = null;
const clips = {};
function enableAudio() {
  try {
    if (!game.sound) return;
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      for (const name of ['shoot', 'win']) {
        const base64 = ASSETS[name].split(',')[1];
        const raw = Uint8Array.from(atob(base64), ch => ch.charCodeAt(0));
        audioCtx.decodeAudioData(raw.buffer).then(buffer => { clips[name] = buffer; }).catch(() => {});
      }
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  } catch { /* 音频不可用时不影响游戏 */ }
}
function fx(name, volume = 1, rate = 1) {
  if (!game.sound || !audioCtx || !clips[name]) return;
  const source = audioCtx.createBufferSource();
  const gain = audioCtx.createGain();
  source.buffer = clips[name];
  source.playbackRate.value = rate;
  gain.gain.value = (name === 'shoot' ? 0.38 : 0.82) * volume;
  source.connect(gain);
  gain.connect(audioCtx.destination);
  source.start(0, name === 'shoot' ? 0.035 : 0);
}

let W = 0, H = 0, DPR = 1, U = 1, S = 1;
let baseX = 0, baseY = 0, muzzle = 0, coinX = 0, coinY = 0;
let topY = 90, botY = 520;
let elapsed = 0, lastFrame = 0, ready = false, panel = '';
let auto = false, held = false, pointerId = null, hover = false;
let aim = { x: 0, y: 0 };
let autoTarget = null, manualTarget = null;
let cooldown = 0, kick = 0, flash = 0;
let combo = 0, comboTimer = 0;
let toastTimer = 0;

let fish = [];
let bullets = [];
let nets = [];
let particles = [];
let labels = [];
let loot = [];
let water = [];
let spawnTimer = 0.35;
let spawnSequence = 0;
const speciesLastSpawnOrder = new Array(FISH.length).fill(-1);

let difficulty = DIFF.initialFactor;
let diffTarget = DIFF.initialFactor;
let highGrowthCount = 0, lowGrowthCount = 0, lastDifficultyAdjust = 0;
let sampleTimer = 0;
let statsWindow = [];
let currentEarned = 0, currentSpent = 0;
let chest = null;
let chestCheckTimer = Number(CHEST_CFG.firstCheckSeconds ?? 60);

const itemRuntime = {};
const unlockNotifyState = {};
for (const item of ITEM_DEFS) {
  itemRuntime[item.id] = { activeUntil: -1, cooldownUntil: -1 };
  unlockNotifyState[item.id] = false;
}

function cannonLevel() {
  return CANNON.levels[game.level - 1];
}
function nextCannonLevel() {
  return CANNON.levels[game.level] || null;
}
function shotCost() {
  return CANNON.shotCosts[game.shotIndex];
}
function currentDamage() {
  return Math.round(shotCost() * cannonLevel().damageMultiplier);
}
function isItemActive(id) {
  return elapsed < itemRuntime[id].activeUntil;
}
function itemRemaining(id) {
  return Math.max(0, itemRuntime[id].activeUntil - elapsed);
}
function itemCooldownRemaining(id) {
  return Math.max(0, itemRuntime[id].cooldownUntil - elapsed);
}

function toast(msg, ms = 1800) {
  clearTimeout(toastTimer);
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function bump(el) {
  if (!el) return;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

function injectStyles() {
  const style = document.createElement('style');
  style.textContent = `
#rank{flex-direction:column;gap:2rem;min-width:118rem;padding:5rem 10rem 7rem}
#expTrack{width:86rem;height:5rem;border-radius:99rem;background:#031b43;overflow:hidden;box-shadow:inset 0 1rem 2rem #00091f}
#expFill{display:block;height:100%;width:0%;border-radius:99rem;background:linear-gradient(90deg,#5fffd2,#ffe66d);box-shadow:0 0 8rem #66fff0}
.fish-card strong{display:block}.fish-card em{display:block;margin:1rem 0 2rem}
.fish-card>img{width:118rem;height:78rem;object-fit:contain}
.fish-card small{white-space:normal}
.book-tools{display:flex;align-items:center;justify-content:space-between;margin:6rem 0 10rem;color:#c0eeff;font-size:14rem;font-weight:bold}
.art-switch{display:flex;border-radius:24rem;background:#032756;padding:3rem;gap:2rem}
.art-switch button{padding:7rem 16rem;border-radius:20rem;color:#c5edff;font:bold 14rem sans-serif;background:transparent;border:0}
.art-switch button[aria-pressed="true"]{background:linear-gradient(#fff8a1,#ffb22b);color:#673500;box-shadow:inset 0 1rem 2rem white}
#itemBar{position:absolute;left:50%;bottom:91rem;transform:translateX(-50%);display:flex;gap:7rem;z-index:3;max-width:72vw;overflow-x:auto;padding:3rem 4rem;scrollbar-width:none;pointer-events:auto}
#itemBar::-webkit-scrollbar{display:none}
.item-btn{position:relative;width:56rem;height:56rem;border-radius:50%;border:2rem solid #9eeeff;background:radial-gradient(circle at 35% 25%,#2bb9ef,#0756a8 62%,#032b68);box-shadow:inset 0 2rem 3rem #8ff6ff66,0 3rem 0 #07306c,0 5rem 12rem #00143888;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;flex:0 0 auto}
.item-btn .ico{display:grid;place-items:center;color:#fff;filter:drop-shadow(0 2rem #04326d);z-index:2}
.item-btn .ico svg{width:25rem;height:25rem;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.item-btn[data-item="rapid"] .ico svg{fill:currentColor;stroke-width:1.2}
.item-btn .cap{font-size:10rem;line-height:1;color:#d9f8ff;margin-top:3rem;z-index:2}
.item-btn .state{position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:1rem;font:1000 13rem/1 Arial,"Microsoft YaHei",sans-serif;color:#fff;background:#00143b99;z-index:3;text-align:center;padding:3rem}
.item-btn .state small{font-size:8rem;line-height:1;opacity:.82}
.item-btn.locked{filter:saturate(.45) brightness(.72)}
.item-btn .state:empty{display:none}
.item-btn.active{border-color:#fff38a;box-shadow:inset 0 0 12rem #fff0a0}
.item-btn.ready{border-color:#91ffdc;background:radial-gradient(circle at 35% 25%,#19bcac,#007374 63%,#003855);box-shadow:inset 0 0 9rem #67fff3,0 0 6rem #35fedd;animation:readyGlow .85s ease-in-out infinite alternate}
.item-btn.ready .cap{color:white;font-weight:bold}
.item-btn.poor{filter:saturate(.4)}
@keyframes readyGlow{to{border-color:white;filter:brightness(1.4);box-shadow:inset 0 0 15rem #89ffdc,0 0 12rem #46ffff}}
@media(prefers-reduced-motion:reduce){#itemBar .item-btn{animation:none}}
.item-btn.cooling .ico,.item-btn.cooling .cap{opacity:.35}
.item-btn.unlockable{border-color:#ffe66d;filter:none;animation:unlockBlink .72s ease-in-out infinite alternate;z-index:4}
.item-btn.unlockable .state{background:linear-gradient(180deg,rgba(255,239,130,.96),rgba(255,166,43,.96));color:#6b3300;text-shadow:0 1rem #fff3b0}
.item-btn.unlockable .state small{color:#7a3b00;opacity:.82}
.item-btn .cdmask{position:absolute;left:0;right:0;bottom:0;height:0%;background:#00102dbd;z-index:1;pointer-events:none}
@keyframes unlockBlink{from{transform:scale(1);box-shadow:0 0 8rem #ffe66d,0 3rem 0 #07306c}to{transform:scale(1.13);box-shadow:0 0 28rem #fff36b,0 0 42rem #ff9d2e,0 3rem 0 #07306c}}
#rotateMask{display:none;position:fixed;inset:0;z-index:9999;background:radial-gradient(circle at 50% 30%,#0a78b8,#031d4d 70%);color:white;align-items:center;justify-content:center;flex-direction:column;text-align:center;padding:24px}
#rotateMask .phone{width:54px;height:92px;border:5px solid #bff6ff;border-radius:13px;position:relative;animation:rotatePhone 1.5s ease-in-out infinite;margin-bottom:22px}
#rotateMask .phone:after{content:"";position:absolute;left:50%;bottom:7px;width:12px;height:3px;border-radius:3px;background:#bff6ff;transform:translateX(-50%)}
@keyframes rotatePhone{0%,25%{transform:rotate(0)}65%,100%{transform:rotate(90deg)}}
#rotateMask h2{font-size:22px;margin:0 0 8px}
#rotateMask p{font-size:14px;color:#c9f3ff;margin:0 0 20px}
#enterLandscape{border:0;border-radius:999px;padding:12px 22px;background:linear-gradient(#fff59d,#ffb321);color:#713400;font-weight:900;font-size:15px;box-shadow:0 5px 0 #9a4d09}
@media (pointer:coarse) and (orientation:portrait) and (max-width:920px){#rotateMask{display:flex}}
@media (max-width:740px){#itemBar{bottom:84rem;gap:5rem;max-width:62vw}.item-btn{width:46rem;height:46rem}.item-btn .ico svg{width:20rem;height:20rem}.item-btn .cap{font-size:9rem}.item-btn .state{font-size:11rem}.item-btn .state small{font-size:7rem}}
`;
  document.head.appendChild(style);
}

function buildHUD() {
  const rank = $('rank');
  rank.innerHTML = '<b id="level">Lv. 1</b><div id="expTrack"><i id="expFill"></i></div>';

  const bar = document.createElement('div');
  bar.id = 'itemBar';
  bar.setAttribute('aria-label', '道具栏');
  bar.innerHTML = ITEM_DEFS.map(item => `
    <button class="item-btn locked" data-item="${item.id}" aria-label="${item.name}">
      <span class="ico">${ITEM_ICONS[item.id] || item.icon}</span>
      <span class="cap">${item.name}</span>
      <span class="cdmask"></span>
      <span class="state"></span>
    </button>`).join('');
  $('hud').appendChild(bar);
  bar.querySelectorAll('[data-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      enableAudio();
      const id = btn.dataset.item;
      if (!game.items[id].unlocked) itemUnlockPanel(id);
      else useItem(id);
    });
  });

  const rotate = document.createElement('div');
  rotate.id = 'rotateMask';
  rotate.innerHTML = `
    <div class="phone"></div>
    <h2>请切换为横屏模式</h2>
    <p>横屏视野更大，更适合瞄准和释放道具</p>
    <button id="enterLandscape">进入横屏模式</button>`;
  document.body.appendChild(rotate);
  $('enterLandscape').addEventListener('click', async () => {
    enableAudio();
    try {
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape');
    } catch {
      toast('请手动旋转手机开启横屏');
    }
  });
}

function paintHUD() {
  $('coins').textContent = fmt(game.coins);
  $('count').textContent = fmt(game.caught.reduce((a, b) => a + b, 0));
  $('price').textContent = fmt(shotCost());
  $('less').disabled = game.shotIndex === 0;
  $('more').disabled = game.shotIndex === CANNON.shotCosts.length - 1;
  $('level').textContent = 'Lv. ' + game.level;

  const next = nextCannonLevel();
  const fill = $('expFill');
  if (fill) {
    if (!next) fill.style.width = '100%';
    else {
      const prevReq = cannonLevel().expRequired;
      const pct = clamp((game.exp - prevReq) / Math.max(1, next.expRequired - prevReq), 0, 1);
      fill.style.width = (pct * 100).toFixed(1) + '%';
    }
  }

  if (!next) {
    $('fee').textContent = 'MAX';
    $('upFee').hidden = false;
    $('upLabel').textContent = '炮台满级';
  } else {
    $('fee').textContent = fmt(next.coinCost);
    const expOk = game.exp >= next.expRequired;
    $('upLabel').textContent = expOk ? '升级炮台' : `EXP ${fmt(game.exp)}/${fmt(next.expRequired)}`;
  }

  $('sound').setAttribute('aria-pressed', String(game.sound));
  $('sound').title = game.sound ? '关闭音效' : '开启音效';
  const tier = Math.min(5, Math.ceil(game.level / 3));
  const skins = [
    { hue: 0, saturate: 1, brightness: 1, glow: '#69faff' },
    { hue: -32, saturate: 1.12, brightness: 1.04, glow: '#5fffd2' },
    { hue: 78, saturate: 1.18, brightness: 1.06, glow: '#e193ff' },
    { hue: 142, saturate: 1.22, brightness: 1.08, glow: '#ff8a5c' },
    { hue: 24, saturate: 1.28, brightness: 1.12, glow: '#ffd76a' }
  ];
  const skin = skins[tier - 1];
  $('rotor').dataset.tier = String(tier);
  $('gun').dataset.tier = String(tier);
  $('gun').style.filter = game.level === 1
    ? 'none'
    : `hue-rotate(${skin.hue}deg) saturate(${skin.saturate}) brightness(${skin.brightness}) drop-shadow(0 0 ${3 + game.level * 0.7}rem ${skin.glow})`;
}

function updateItemHUD() {
  for (const item of ITEM_DEFS) {
    const btn = document.querySelector(`[data-item="${item.id}"]`);
    if (!btn) continue;
    const rt = itemRuntime[item.id];
    const unlocked = game.items[item.id].unlocked;
    const active = unlocked && elapsed < rt.activeUntil;
    const cooling = unlocked && !active && elapsed < rt.cooldownUntil;
    const canUnlock = !unlocked && game.exp >= item.unlockExp && game.coins >= item.unlockCoin;
    const idle = unlocked && !active && !cooling;
    const affordable = game.coins >= item.costPerUse;
    const status = !unlocked ? (canUnlock ? '可解锁' : '未解锁') :
      active ? '生效中' : cooling ? '冷却中' : affordable ? '可使用' : '金币不足';
    const tick = active ? Math.ceil(itemRemaining(item.id) * 10) : cooling ? Math.ceil(itemCooldownRemaining(item.id) * 10) : 0;
    const key = status + tick;
    if (btn.dataset.status === key) continue;
    btn.dataset.status = key;
    btn.setAttribute('aria-label', item.name + '，' + status);
    btn.classList.toggle('ready', idle && affordable);
    btn.classList.toggle('poor', idle && !affordable);
    btn.classList.toggle('locked', !unlocked);
    btn.classList.toggle('active', active);
    btn.classList.toggle('cooling', cooling);
    btn.classList.toggle('unlockable', canUnlock);
    btn.title = unlocked
      ? `${item.name} · ${status} · 每次 ${fmt(item.costPerUse)} 金币 · ${item.description}`
      : `${item.name}：需 ${fmt(item.unlockExp)} EXP、${fmt(item.unlockCoin)} 金币`;
    const mask = btn.querySelector('.cdmask');
    const state = btn.querySelector('.state');
    if (!unlocked) {
      mask.style.height = '0%';
      if (canUnlock) {
        state.innerHTML = '<b>解锁</b><small>点击</small>';
        if (!unlockNotifyState[item.id]) {
          unlockNotifyState[item.id] = true;
          toast(`${item.name}已满足解锁条件，点击闪烁图标解锁`, 2600);
          bump(btn);
        }
      } else {
        unlockNotifyState[item.id] = false;
        state.innerHTML = `${item.unlockExp}<small>EXP</small>`;
      }
    } else if (active) {
      const duration = item.effectDuration || item.duration;
      const p = clamp(itemRemaining(item.id) / duration, 0, 1);
      mask.style.height = ((1 - p) * 100) + '%';
      state.textContent = Math.ceil(itemRemaining(item.id)) + 's';
    } else if (cooling) {
      const total = item.cooldownIncludesDuration
        ? item.cooldown
        : item.cooldown + (item.effectDuration || item.duration);
      const p = itemCooldownRemaining(item.id) / total;
      mask.style.height = (clamp(p, 0, 1) * 100) + '%';
      state.textContent = Math.ceil(itemCooldownRemaining(item.id)) + 's';
    } else {
      mask.style.height = '0%';
      state.innerHTML = affordable ? '' : '<small>金币不足</small>';
    }
  }
}

function persist() {
  paintHUD();
  save();
}

function setAuto(value) {
  auto = value;
  autoTarget = null;
  held = false;
  $('auto').setAttribute('aria-pressed', String(auto));
  $('autoLabel').textContent = auto ? '停止捕鱼' : '自动捕鱼';
  $('auto').title = auto ? '停止自动捕鱼 (A)' : '自动瞄准并发射 (A)';
}

function changeAmmo(delta) {
  const index = clamp(game.shotIndex + delta, 0, CANNON.shotCosts.length - 1);
  if (index === game.shotIndex) return;
  game.shotIndex = index;
  persist();
  fx('shoot', 0.55, 1.5);
  toast(`每发 ${fmt(shotCost())} 金币　伤害 ${fmt(currentDamage())}`, 1100);
}

function dialog(type, title, content) {
  held = false;
  pointerId = null;
  manualTarget = null;
  panel = type;
  $('heading').textContent = title;
  $('dialog').classList.toggle('big', type === 'book');
  $('body').innerHTML = content;
  $('shade').hidden = false;
  $('hud').inert = true;
  $('dialog').scrollTop = 0;
  $('close').focus({ preventScroll: true });
}
function dismiss() {
  panel = '';
  $('shade').hidden = true;
  $('hud').inert = false;
  lastFrame = performance.now();
}

function fishRarity(f) {
  if (f.rarity) return f.rarity;
  if (f.level <= 10) return '普通';
  if (f.level <= 20) return '少见';
  if (f.level <= 32) return '稀有';
  if (f.level <= 44) return '史诗';
  return '传说';
}

function rarityColor(rarity) {
  return {
    普通: '#b9efff',
    少见: '#7dffb2',
    稀有: '#7cc7ff',
    史诗: '#d596ff',
    传说: '#ffd76a'
  }[rarity] || '#b9efff';
}

function formatLength(lengthCm) {
  const cm = Number(lengthCm);
  if (!Number.isFinite(cm) || cm <= 0) return '体型未知';
  return cm >= 100 ? `${(cm / 100).toFixed(1)} m` : `${Math.round(cm)} cm`;
}

function infoBook() {
  const caughtKinds = game.caught.filter(Boolean).length;
  const cards = FISH.map(f => {
    const rarity = fishRarity(f);
    const hueStyle = f.hue ? ` style="filter:hue-rotate(${f.hue}deg) saturate(1.08)"` : '';
    return `
    <div class="card fish-card rarity-${rarity}">
      <img src="${ASSETS[spriteKey(f.art)]}" alt="${f.name}"${hueStyle}>
      <strong>${f.name}</strong>
      <em style="color:${rarityColor(rarity)};font-style:normal;font-size:11rem;font-weight:900">${f.mythical ? '神话 · ' : ''}${rarity}</em>
      <div class="flex reward">${coinTag}${fmt(f.coin)}</div>
      <small>体长 ${formatLength(f.lengthCm)} · 生命 ${fmt(f.hp)}</small>
      <small>经验 ${fmt(f.exp)} · 已捕 ${fmt(game.caught[f.level - 1])}</small>
    </div>`;
  }).join('');
  dialog('book', '鱼类图鉴', `
    <div class="book-tools">已捕获 ${caughtKinds} / ${FISH.length} 种
      <div class="art-switch" role="group" aria-label="生物画风">
        <button data-style="reef" aria-pressed="${game.artStyle !== 'toon'}">经典立体</button>
        <button data-style="toon" aria-pressed="${game.artStyle === 'toon'}">萌趣卡通</button>
      </div>
    </div>
    <div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,170rem),1fr));max-height:56vh;overflow:auto;padding-right:4rem">${cards}</div>
    <p class="note">当前每发伤害 <b>${fmt(currentDamage())}</b>；3 秒内连续捕获可提高金币奖励，动态难度会根据近期净金币收益微调鱼的强度。</p>`);
  const buttons = $('body').querySelectorAll('[data-style]');
  for (const button of buttons) button.onclick = () => {
    game.artStyle = button.dataset.style;
    for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
    $('body').querySelectorAll('.fish-card > img').forEach((img, i) => {
      img.src = ASSETS[spriteKey(FISH[i].art)];
    });
    for (const f of fish) f.height = f.width * spriteAspect(f.art);
    syncFishIcons();
    save();
    render();
  };
}

function cannonPanel() {
  const level = game.level;
  const next = nextCannonLevel();
  const cost = next ? next.coinCost : 0;
  const expOk = next && game.exp >= next.expRequired;
  const coinOk = next && game.coins >= cost;
  const max = !next;

  dialog('upgrade', max ? '炮台已满级' : '升级炮台', `
    <div class="sub">累计经验达到门槛后，再消耗金币升级；经验不会被扣除</div>
    <div class="info compare">
      <span>炮台等级</span><span>Lv.${level}</span><span>${max ? 'MAX' : 'Lv.' + next.level}</span>
      <span>单发伤害</span><span>${fmt(currentDamage())}</span><span>${max ? '-' : fmt(Math.round(shotCost() * next.damageMultiplier))}</span>
      <span>射击间隔</span><span>${cannonLevel().fireInterval.toFixed(2)}s</span><span>${max ? '-' : next.fireInterval.toFixed(2) + 's'}</span>
      <span>渔网半径</span><span>${cannonLevel().netRadius}</span><span>${max ? '-' : next.netRadius}</span>
      <span>累计经验</span><span>${fmt(game.exp)}</span><span>${max ? 'MAX' : fmt(next.expRequired)}</span>
    </div>
    <div class="balance flex">余额 ${coinTag} ${fmt(game.coins)}</div>
    ${next && !expOk ? `<p class="warn">经验还差 ${fmt(next.expRequired - game.exp)}</p>` : ''}
    ${next && expOk && !coinOk ? `<p class="warn">金币还差 ${fmt(cost - game.coins)}</p>` : ''}
    <div class="flex row">
      <button class="goldbutton action" id="upgradeBtn" ${max || !expOk || !coinOk ? 'disabled' : ''}>
        ${max ? '继续捕鱼' : `确认升级 ${coinTag}${fmt(cost)}`}
      </button>
    </div>`);

  $('upgradeBtn').onclick = () => {
    if (max) { dismiss(); return; }
    if (game.level !== level || game.exp < next.expRequired || game.coins < next.coinCost) return;
    game.coins -= next.coinCost;
    game.level++;
    persist();
    dismiss();
    fx('win', 1.1, 0.86);
    flash = 0.7;
    burst(baseX, baseY - 60 * S, 34, '#fff091');
    toast('炮台已升级到 Lv.' + game.level);
    if (game.coins < shotCost()) setAuto(false);
  };
}

function itemUnlockPanel(id) {
  const item = ITEM_DEFS.find(x => x.id === id);
  const expOk = game.exp >= item.unlockExp;
  const coinOk = game.coins >= item.unlockCoin;
  dialog('item', `解锁${item.name}`, `
    <div class="sub">${item.description}</div>
    <div class="info compare">
      <span>解锁经验</span><span>${fmt(item.unlockExp)}</span><span>${expOk ? '已满足' : '差 ' + fmt(item.unlockExp - game.exp)}</span>
      <span>解锁金币</span><span>${fmt(item.unlockCoin)}</span><span>${coinOk ? '已满足' : '差 ' + fmt(item.unlockCoin - game.coins)}</span>
      <span>每次使用</span><span>${fmt(item.costPerUse)}</span><span>持续 ${item.duration}s / 冷却 ${item.cooldown}s</span>
    </div>
    <div class="balance flex">当前经验 ${fmt(game.exp)}　金币 ${coinTag} ${fmt(game.coins)}</div>
    <div class="flex row">
      <button class="primary action" id="cancelUnlock">返回</button>
      <button class="goldbutton action" id="confirmUnlock" ${expOk && coinOk ? '' : 'disabled'}>解锁</button>
    </div>`);
  $('cancelUnlock').onclick = dismiss;
  $('confirmUnlock').onclick = () => {
    if (game.items[id].unlocked || game.exp < item.unlockExp || game.coins < item.unlockCoin) return;
    game.coins -= item.unlockCoin;
    game.items[id].unlocked = true;
    persist();
    dismiss();
    fx('win', 1, 1.1);
    toast(`${item.name}已解锁`);
  };
}

function pausePanel() {
  dialog('pause', '游戏暂停', `
    <div class="sub">发射 ${fmt(game.shots)} 发 · 累计获得 ${fmt(game.earned)} 金币 · 最高 ${game.best} 连捕</div>
    <div class="info">
      <p><b>瞄准发射</b>：点击鱼发射渔网，按住连发；鱼生命归零后获得金币和经验。</p>
      <p><b>炮台成长</b>：累计经验达到门槛且金币充足时，可在升级面板提升炮台等级。</p>
      <p><b>道具</b>：底部道具达到经验和金币条件后解锁；释放后有持续时间与冷却。</p>
      <p><b>动态难度</b>：近期净金币收益过高时，新鱼会更耐打；收益不足时会降低强度。</p>
      <p><b>快捷键</b>：A 自动捕鱼，P 暂停，Esc 返回，1-6 释放道具。</p>
    </div>
    <div class="row flex">
      <button class="primary action" id="restart">重新开始</button>
      <button class="goldbutton action" id="resume">继续捕鱼</button>
    </div>
    <div class="note">${canSave ? '进度自动保存在此浏览器' : '当前浏览器无法保存进度'}</div>`);
  $('resume').onclick = dismiss;
  $('restart').onclick = resetPanel;
}

function resetPanel() {
  dialog('reset', '重新开始', `
    <p class="note">将清空经验、捕获记录、炮台等级和道具解锁，<br>金币恢复到 100,000。确定重新开始吗？</p>
    <div class="row flex">
      <button id="cancelReset" class="action primary">取消</button>
      <button id="confirmReset" class="action goldbutton">确定重开</button>
    </div>`);
  $('cancelReset').onclick = pausePanel;
  $('confirmReset').onclick = () => {
    const sound = game.sound;
    game = { ...freshState(), artStyle: game.artStyle };
    game.sound = sound;
    resetRuntime();
    persist();
    dismiss();
    toast('新一局开始，已获得 100,000 金币');
  };
}

function brokePanel() {
  setAuto(false);
  held = false;
  if (bullets.length) return;
  if (game.coins >= CANNON.shotCosts[0]) {
    game.shotIndex = 0;
    persist();
    toast('金币不足，已切换为最低炮弹');
    return;
  }
  dialog('broke', '补充金币', `
    <p class="note">余额不足最低炮弹费用，可以领取 1,000 金币继续捕鱼。</p>
    <div class="row flex"><button class="goldbutton action" id="rescue">领取 ${coinTag} 1,000</button></div>`);
  $('rescue').onclick = () => {
    if (game.coins < CANNON.shotCosts[0]) game.coins += 1000;
    game.shotIndex = 0;
    persist();
    dismiss();
    fx('win');
  };
}

function resize() {
  const oldW = W, oldH = H, oldS = S;
  W = window.innerWidth;
  H = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  scene.width = Math.round(W * DPR);
  scene.height = Math.round(H * DPR);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingQuality = 'high';

  U = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  S = Math.max(0.42, Math.min(W / 1030, H / 700, 1.85));
  if (W / H < 0.95) S = Math.min(W / 570, H / 820, 1.25);

  const socketRect = $('socket').getBoundingClientRect();
  const coinRect = $('coinsStat').getBoundingClientRect();
  baseX = socketRect.left + socketRect.width / 2;
  baseY = socketRect.top + socketRect.height / 2;
  muzzle = ($('gun').offsetWidth || 90) * 1.06;
  coinX = coinRect.left + 15 * U;
  coinY = coinRect.top + coinRect.height * 0.5;

  topY = Math.max(coinRect.bottom, $('brand').getBoundingClientRect().bottom) + 34 * S;
  const dockTop = $('dock').getBoundingClientRect().top;
  const itemTop = $('itemBar').getBoundingClientRect().top;
  botY = Math.min(baseY - 112 * S, dockTop - 28 * S, itemTop - 12 * S);
  if (botY < topY + 120 * S) botY = Math.min(H * 0.68, dockTop - 20 * S);

  if (oldW && oldH) {
    if (chest) {
      chest.x = W / 2;
      chest.targetY = chestTargetY();
      chest.radius *= S / oldS;
      chest.y = chest.state === 'falling' ? chest.y * H / oldH : chest.targetY;
    }
    for (const f of fish) {
      f.x *= W / oldW;
      f.y *= H / oldH;
      f.width *= S / oldS;
      f.height *= S / oldS;
    }
    for (const list of [bullets, nets, particles, labels, loot]) {
      for (const o of list) {
        o.x *= W / oldW;
        o.y *= H / oldH;
        if (o.r) o.r *= S / oldS;
      }
    }
  }

  aim = { x: W * 0.5, y: H * 0.42 };
  water = Array.from({ length: Math.floor(clamp(W * H / 6500, 70, 240)) }, () => ({
    x: rand(0, W), y: rand(0, H), r: rand(0.7, 2.6) * S,
    speed: rand(8, 26) * S, phase: rand(0, TAU), large: Math.random() < 0.12
  }));
}

function difficultyMods() {
  const d = difficulty;
  const hpRange = DIFF.hpMultiplierRange;
  const coinRange = DIFF.coinRewardRange;
  const expRange = DIFF.expRewardRange;
  return {
    hp: clamp(1 + (d - 1) * 0.65, hpRange[0], hpRange[1]),
    speed: 1 + (d - 1) * DIFF.speedMultiplierGain,
    interval: 1 / (1 + (d - 1) * DIFF.spawnIntervalGain),
    weight: 1 + (d - 1) * DIFF.highValueWeightGain,
    coin: clamp(1 - (d - 1) * 0.08, coinRange[0], coinRange[1]),
    exp: clamp(1 - (d - 1) * 0.04, expRange[0], expRange[1])
  };
}

function weightedFishConfig() {
  const mods = difficultyMods();
  const lureDef = isItemActive('lure') ? ITEM_DEFS.find(i => i.id === 'lure') : null;
  const lure = lureDef && lureDef.effect;
  // level 只作为数值排序索引；54 种鱼从开局都在概率表中，不做炮台等级解锁。
  const weights = FISH.map((f, index) => {
    const rank = index / Math.max(1, FISH.length - 1);
    const valueBias = 0.35 + rank;
    const baseWeight = Math.max(0.1, Number(f.spawnWeight) || 1);
    let weight = baseWeight * (1 + (mods.weight - 1) * valueBias);
    if (lure) {
      const threshold = Number(lure.threshold) || 0.42;
      const highBias = clamp((rank - threshold) / (1 - threshold), 0, 1);
      weight *= 1 + (Number(lure.strength) || 4) * highBias * highBias;
    }
    return weight;
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = Math.random() * total;
  for (let i = 0; i < FISH.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return FISH[i];
  }
  return FISH[0];
}

function leastRecentlySpawnedFishConfig() {
  let index = 0;
  let oldest = Infinity;
  speciesLastSpawnOrder.forEach((order, i) => {
    if (order < oldest) {
      oldest = order;
      index = i;
    }
  });
  return FISH[index];
}

function markFishSpawned(cfg) {
  const index = FISH.indexOf(cfg);
  if (index >= 0) speciesLastSpawnOrder[index] = ++spawnSequence;
}

function chooseSpawnPose(width, height, speed) {
  const yMin = topY + height * 0.45;
  const yMax = Math.max(yMin + 12 * S, botY - height * 0.45);
  const edgeWeights = SPAWN.edgeWeights || { left: 0.42, right: 0.42, top: 0.16 };
  const totalEdgeWeight = Object.values(edgeWeights).reduce((a, b) => a + Number(b || 0), 0) || 1;
  const edgeRoll = Math.random() * totalEdgeWeight;
  let edge = 'left';
  let accumulated = Number(edgeWeights.left || 0);
  if (edgeRoll >= accumulated && edgeRoll < accumulated + Number(edgeWeights.right || 0)) edge = 'right';
  else if (edgeRoll >= accumulated + Number(edgeWeights.right || 0)) edge = 'top';

  let x, y, heading;
  if (edge === 'right') {
    x = W + width * 0.72;
    y = rand(yMin, yMax);
    // 朝左入场，同时允许向上或向下斜游。
    heading = Math.PI + rand(-0.68, 0.68);
  } else if (edge === 'top') {
    x = rand(width * 0.55, Math.max(width * 0.6, W - width * 0.55));
    y = -height * 0.72;
    // 从上边缘斜向进入，避免出现完全垂直向下的游动。
    const topAngleRange = (SPAWN.movement && SPAWN.movement.topEntryAngleFromVertical) || [0.34, 0.82];
    const offsetFromVertical = rand(topAngleRange[0], topAngleRange[1]);
    heading = Math.PI / 2 + (Math.random() < 0.5 ? -offsetFromVertical : offsetFromVertical);
  } else {
    x = -width * 0.72;
    y = rand(yMin, yMax);
    // 从左边缘进入，负角度表示向右上方游。
    heading = rand(-0.68, 0.68);
  }
  const facing = Math.cos(heading) < 0 ? -1 : 1;
  return {
    edge, x, y, heading, facing,
    vx: Math.cos(heading) * speed,
    vy: Math.sin(heading) * speed
  };
}

function spawnFish(options = {}) {
  if (fish.length >= SPAWN.maxFishOnScreen) return;
  const varietyEvery = Number(SPAWN.varietyEvery) || 0;
  const useVariety = !options.cfg && varietyEvery > 0 && (spawnSequence + 1) % varietyEvery === 0;
  const cfg = options.cfg || (useVariety ? leastRecentlySpawnedFishConfig() : weightedFishConfig());
  const mods = difficultyMods();
  const width = cfg.width * S * (options.scale || rand(0.86, 1.12));
  const height = width * spriteAspect(cfg.art);
  const speed = cfg.speed * S * rand(SPAWN.speedRandomFactor[0], SPAWN.speedRandomFactor[1]) * mods.speed;
  const pose = Number.isFinite(options.x) && Number.isFinite(options.y)
    ? (() => {
        const heading = Number.isFinite(options.heading) ? options.heading : 0;
        const facing = Math.cos(heading) < 0 ? -1 : 1;
        return {
          edge: 'debug', x: options.x, y: options.y, heading, facing,
          vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed
        };
      })()
    : chooseSpawnPose(width, height, speed);
  const hp = Math.max(1, Math.round(cfg.hp * mods.hp));
  const movement = SPAWN.movement || {};
  const modeWeights = movement.modeWeights || { wave: 1 };
  const modeRoll = Math.random();
  let mode = 'wave';
  let modeTotal = 0;
  for (const [name, weight] of Object.entries(modeWeights)) {
    modeTotal += weight;
    if (modeRoll <= modeTotal) { mode = name; break; }
  }
  markFishSpawned(cfg);
  fish.push({
    id: cfg.id,
    cfg,
    art: cfg.art,
    spawnEdge: pose.edge,
    x: pose.x, y: pose.y, baseY: pose.y,
    width, height,
    dir: pose.facing,
    facing: pose.facing,
    heading: pose.heading,
    turnBias: rand(-0.28, 0.28),
    vx: pose.vx,
    vy: pose.vy,
    angle: pose.heading,
    mode,
    modeAge: rand(0, 2.4),
    turnTimer: rand(...(movement.turnInterval || [1.2, 3.6])),
    targetY: pose.y,
    age: 0,
    life: rand(...(movement.lifeSeconds || [20, 32])),
    speed,
    hp,
    maxHp: hp,
    coin: Math.max(1, Math.round(cfg.coin * mods.coin)),
    exp: Math.max(1, Math.round(cfg.exp * mods.exp)),
    phase: rand(0, TAU),
    hitFlash: 0,
    hpBarTime: 0,
    slowUntil: -1,
    dead: false
  });
}

function updateSpawn(dt) {
  spawnTimer -= dt;
  if (spawnTimer > 0) return;
  const baseInterval = Math.max(
    SPAWN.minInterval,
    SPAWN.initialInterval - elapsed * SPAWN.intervalReductionPerSecond
  );
  const interval = baseInterval * difficultyMods().interval;
  spawnFish();
  if (Math.random() < 0.22 && fish.length < SPAWN.maxFishOnScreen) spawnFish();
  spawnTimer = interval * rand(0.78, 1.22);
}

function chestTargetY() {
  return H * 0.42;
}

function spawnChest() {
  if (CHEST_CFG.enabled === false || chest) return false;
  const radius = (Number(CHEST_CFG.radius) || 46) * S;
  const maxHp = Number(CHEST_CFG.maxHp) || 100;
  chest = {
    state: 'falling',
    x: W / 2,
    y: -radius * 2,
    targetY: chestTargetY(),
    age: 0,
    stay: Number(CHEST_CFG.staySeconds) || 30,
    radius,
    hp: maxHp,
    maxHp,
    hitFlash: 0
  };
  toast('宝箱掉落！集火打空血条后领取奖励', 2600);
  fx('win', 0.7, 0.9);
  return true;
}

function updateChest(dt) {
  if (CHEST_CFG.enabled === false) return;
  chestCheckTimer -= dt;
  if (chest) {
    chest.age += dt;
    chest.hitFlash = Math.max(0, chest.hitFlash - dt);
    if (chest.state === 'falling') {
      const duration = Math.max(0.1, Number(CHEST_CFG.fallDurationSeconds) || 1.2);
      const t = clamp(chest.age / duration, 0, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      chest.y = -chest.radius * 2 + (chest.targetY + chest.radius * 2) * eased;
      if (t >= 1) {
        chest.state = 'waiting';
        chest.age = 0;
        chest.y = chest.targetY;
        burst(chest.x, chest.y, 24, '#ffe66d');
      }
    } else if (chest.state === 'opened') {
      if (chest.age >= 1.1) chest = null;
    } else {
      chest.stay -= dt;
      if (chest.stay <= 0) {
        burst(chest.x, chest.y, 14, '#8aa0b8');
        chest = null;
      }
    }
  }

  if (chestCheckTimer <= 0) {
    if (!chest && Math.random() < (Number(CHEST_CFG.chancePerCheck) || 0.7)) spawnChest();
    chestCheckTimer = Number(CHEST_CFG.checkIntervalSeconds) || 60;
  }
}

function hitChest(x, y, scale = 1.2) {
  return !!chest && chest.state === 'waiting' &&
    Math.hypot(x - chest.x, y - chest.y) <= chest.radius * scale;
}

function chestBulletDamage() {
  return chest ? chest.maxHp / Math.max(1, Number(CHEST_CFG.hitsToBreak) || 16) : 0;
}

function damageChest(amount, x, y) {
  if (!chest || chest.state !== 'waiting' || amount <= 0) return false;
  chest.hp = clamp(chest.hp - amount, 0, chest.maxHp);
  chest.hitFlash = 0.12;
  burst(x ?? chest.x, y ?? chest.y, 5, '#fff2a0');
  if (chest.hp <= 0) {
    openChest();
    return true;
  }
  return false;
}

function openChest() {
  if (!chest || chest.state !== 'waiting' || chest.hp > 0) return;
  const levelBonus = Math.max(0, game.level - 1);
  const coinRange = CHEST_CFG.coinRandomRange || [1, 1];
  const expRange = CHEST_CFG.expRandomRange || [1, 1];
  const coin = Math.max(1, Math.round(
    ((Number(CHEST_CFG.coinBase) || 3000) + levelBonus * (Number(CHEST_CFG.coinPerCannonLevel) || 0)) *
    rand(coinRange[0], coinRange[1])
  ));
  const expGain = Math.max(1, Math.round(
    ((Number(CHEST_CFG.expBase) || 80) + levelBonus * (Number(CHEST_CFG.expPerCannonLevel) || 0)) *
    rand(expRange[0], expRange[1])
  ));

  game.coins += coin;
  game.exp += expGain;
  game.earned += coin;
  burst(chest.x, chest.y, 46, '#fff0a0');
  for (let i = 0; i < 18; i++) {
    loot.push({
      x: chest.x, y: chest.y,
      dx: rand(-100, 100) * S, dy: rand(-130, 20) * S,
      delay: -i * 0.018, age: 0, life: rand(0.85, 1.2),
      angle: rand(0, TAU), r: rand(15, 26) * S
    });
  }
  addLabel(chest.x, chest.y - chest.radius - 26 * S, '+' + fmt(coin), 'coin');
  addLabel(chest.x, chest.y - chest.radius - 52 * S, '+' + fmt(expGain) + ' EXP', 'exp');
  toast(`宝箱奖励：${fmt(coin)} 金币、${fmt(expGain)} 经验`, 2400);
  fx('win', 1, 1.2);
  chest.state = 'opened';
  chest.age = 0;
  chest.hitFlash = 0;
  persist();
}

function drawChest() {
  if (!chest) return;
  const { radius: r, age, state, stay } = chest;
  const toon = game.artStyle === 'toon';
  const opened = state === 'opened';
  const waiting = state === 'waiting';
  const img = imageMap[`chest-${toon ? 'toon' : 'reef'}-${opened ? 'open' : 'closed'}`];
  const hit = chest.hitFlash / 0.12;
  const pulse = Math.sin(elapsed * 2.6);
  const trim = toon ? '#91ffdf' : '#ffdf76';
  const ink = toon ? '#281649' : '#062343';
  const bob = waiting ? pulse * 3 * S : 0;
  ctx.save();
  ctx.translate(chest.x, chest.y + bob);
  if (opened) ctx.globalAlpha = clamp((1.1 - age) / 0.32, 0, 1);

  // Keep the base anchored as the lid rises.
  const size = r * (opened ? 2.24 + 0.18 * Math.sin(Math.min(age / 0.32, 1) * Math.PI) : 2.18 - hit * 0.12);
  const height = size * img.naturalHeight / img.naturalWidth;
  const halo = r * (opened ? 2.25 : 1.75 + pulse * 0.07);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, halo);
  glow.addColorStop(0, opened ? '#fffaca' : trim);
  glow.addColorStop(0.56, toon ? '#ff9efa75' : '#ffd05177');
  glow.addColorStop(1, '#ffffff00');
  ctx.fillStyle = glow;
  ctx.fillRect(-halo, -halo, halo * 2, halo * 2);

  ctx.save();
  if (state === 'falling') ctx.rotate(Math.sin(age * 8) * 0.12 * (1 - clamp(age / (CHEST_CFG.fallDurationSeconds || 1.2), 0, 1)));
  if (hit) ctx.rotate(hit * Math.sin(hit * 8) * 0.1);
  const top = r * 0.81 - height;
  ctx.shadowColor = '#00112e99';
  ctx.shadowBlur = 7 * S;
  ctx.shadowOffsetY = 5 * S;
  ctx.drawImage(img, -size/2, top, size, height);
  if (hit) {
    ctx.shadowColor = 'transparent';
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = hit * 0.85;
    ctx.drawImage(img, -size/2, top, size, height);
  }
  ctx.restore();

  for (let i = 0; i < 6; i++) {
    const t = (elapsed * 0.75 + i * 0.37) % 1;
    const x = (i % 2 ? -1 : 1) * r * (1 + 0.17 * (i % 3));
    const y = r * (0.86 - 1.88 * t);
    const a = S * (5 + i % 3) * Math.sin(t * Math.PI) ** 2;
    ctx.fillStyle = i % 3 ? '#fffdd8' : trim;
    ctx.beginPath();
    ctx.moveTo(x, y-a*1.4);
    ctx.quadraticCurveTo(x, y, x+a, y);
    ctx.quadraticCurveTo(x, y, x, y+a*1.4);
    ctx.quadraticCurveTo(x, y, x-a, y);
    ctx.quadraticCurveTo(x, y, x, y-a*1.4);
    ctx.fill();
  }
  ctx.restore();
  if (!waiting) return;

  ctx.save();
  ctx.translate(chest.x, chest.y);
  const urgent = stay <= (Number(CHEST_CFG.expireBlinkSeconds) || 5);
  const u = Math.max(0.68, S);
  const y = -r - 13*u;
  const accent = urgent ? '#fff4ce' : trim;
  ctx.fillStyle = urgent ? `hsl(353,88%,${43 + 9*Math.sin(elapsed*9)}%)` : ink;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.8*u;
  ctx.beginPath();
  ctx.roundRect(-35*u, y-13*u, 70*u, 26*u, 13*u);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-19*u, y, 7*u, 0, TAU);
  ctx.moveTo(-19*u, y-4*u);
  ctx.lineTo(-19*u, y);
  ctx.lineTo(-16*u, y+2*u);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.font = `900 ${17*u}px Arial,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(Math.ceil(stay)+'s', 10*u, y+u);

  const fraction = clamp(chest.hp / chest.maxHp, 0, 1);
  const width = 2.24*r, h = 9*u, by = r + 2*u;
  ctx.beginPath();
  ctx.roundRect(-width/2-3*u, by-3*u, width+6*u, h+6*u, h);
  ctx.fillStyle = ink;
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 1.5*u;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-width/2, by, width, h, h/2);
  ctx.clip();
  const hp = ctx.createLinearGradient(0, by, 0, by+h);
  hp.addColorStop(0, '#fffadc');
  hp.addColorStop(0.3, toon ? '#ffaadf' : '#9fffea');
  hp.addColorStop(1, toon ? '#ff3999' : '#00b981');
  ctx.fillStyle = hp;
  ctx.fillRect(-width/2, by, width*fraction, h);
  ctx.fillStyle = '#00194266';
  for (let i = 1; i < 4; i++) ctx.fillRect(-width/2+width*i/4, by, 1.6*u, h);
  ctx.restore();
}

function steerAngle(current, target, maxStep) {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + clamp(delta, -maxStep, maxStep);
}

function diagonalDownHeading(heading, minHorizontal) {
  if (Math.sin(heading) <= 0.05) return heading;
  const horizontal = clamp(Number(minHorizontal) || 0.3, 0.12, 0.82);
  const maxAngleFromHorizontal = Math.acos(horizontal);
  if (heading >= 0 && heading <= Math.PI / 2 && heading > maxAngleFromHorizontal) {
    return maxAngleFromHorizontal;
  }
  if (heading > Math.PI / 2 && heading <= Math.PI && heading < Math.PI - maxAngleFromHorizontal) {
    return Math.PI - maxAngleFromHorizontal;
  }
  return heading;
}

function updateFish(dt) {
  const frozen = isItemActive('freeze');
  const freezeDef = ITEM_DEFS.find(i => i.id === 'freeze');
  const freezeMult = frozen ? freezeDef.effect.speedMultiplier : 1;
  const movement = SPAWN.movement || {};
  const wanderRate = Number(movement.wanderTurnRate) || 0.42;
  const boundarySteerRate = Number(movement.boundarySteerRate) || 2.15;
  const exitSpeedFactor = Number(movement.exitSpeedFactor) || 1.45;
  const turnRange = movement.turnInterval || [1.2, 3.6];

  for (const f of fish) {
    f.hitFlash = Math.max(0, f.hitFlash - dt);
    f.hpBarTime = Math.max(0, f.hpBarTime - dt);
    f.age += dt;
    f.modeAge += dt;
    f.turnTimer -= dt;
    f.phase += dt * (1.05 + f.cfg.speed / 150);

    const controlMult = (elapsed < f.slowUntil ? 0.45 : 1) * freezeMult;
    const exiting = f.age >= f.life;
    let desiredHeading = f.heading;
    let speedScale = 0.9;

    if (f.turnTimer <= 0) {
      f.turnTimer = rand(...turnRange);
      f.turnBias = rand(-0.34, 0.34);
      if (Math.random() < 0.24) {
        const modes = Object.keys(movement.modeWeights || { wave: 1 });
        f.mode = modes[Math.floor(Math.random() * modes.length)];
        f.modeAge = 0;
      }
    }

    if (exiting) {
      // 寿命结束后选择最近的左、右或上方边缘离场；底部是炮台和操作区，不作为离场口。
      const distances = [
        { edge: 'left', distance: f.x, angle: Math.PI },
        { edge: 'right', distance: W - f.x, angle: 0 },
        { edge: 'top', distance: f.y, angle: -Math.PI / 2 }
      ];
      distances.sort((a, b) => a.distance - b.distance);
      desiredHeading = distances[0].angle;
      speedScale = exitSpeedFactor;
      f.heading = steerAngle(f.heading, desiredHeading, dt * 3.6);
    } else {
      const marginX = f.width * 0.42 + 28 * S;
      const marginTop = topY + f.height * 0.34;
      const marginBottom = botY - f.height * 0.34;
      let avoidX = 0;
      let avoidY = 0;
      if (f.x < marginX) avoidX += clamp((marginX - f.x) / Math.max(1, marginX), 0, 1);
      if (f.x > W - marginX) avoidX -= clamp((f.x - (W - marginX)) / Math.max(1, marginX), 0, 1);
      if (f.y < marginTop) avoidY += clamp((marginTop - f.y) / Math.max(1, marginTop), 0, 1);
      if (f.y > marginBottom) avoidY -= clamp((f.y - marginBottom) / Math.max(1, marginBottom), 0, 1);

      if (avoidX !== 0 || avoidY !== 0) {
        desiredHeading = Math.atan2(avoidY, avoidX);
        f.heading = steerAngle(f.heading, desiredHeading, dt * boundarySteerRate * 1.55);
      } else {
        let angularChange = Math.sin(f.phase * 0.82) * wanderRate * 0.55 + f.turnBias * 0.42;
        if (f.mode === 'zigzag') {
          angularChange += Math.sin(f.modeAge * 3.4) * 0.72;
          speedScale = 0.94;
        } else if (f.mode === 'dart') {
          const cycle = (f.modeAge % 2.5) / 2.5;
          speedScale = cycle < 0.24 ? 1.55 : cycle < 0.42 ? 0.58 : 0.88;
          angularChange *= 0.32;
        } else if (f.mode === 'glide') {
          // 助推-滑翔：周期初段强推进，后段减速并保持柔和弧线。
          const cycle = (f.modeAge % 3.8) / 3.8;
          if (cycle < 0.2) {
            speedScale = 1.46;
            angularChange -= 0.24;
          } else {
            speedScale = 0.7 + 0.16 * Math.sin((cycle - 0.2) * Math.PI);
            angularChange += Math.sin(f.phase * 0.5) * 0.22;
          }
        } else {
          speedScale = 0.82 + 0.16 * Math.sin(f.phase * 0.7);
        }
        f.heading += angularChange * dt;
      }

      // 向下游动时保留明确的水平分量，避免鱼群笔直扎向屏幕下方。
      if (Math.sin(f.heading) > 0.05) {
        const minHorizontal = Number(movement.downwardMinHorizontal) || 0.3;
        const diagonalHeading = diagonalDownHeading(f.heading, minHorizontal);
        f.heading = steerAngle(f.heading, diagonalHeading, dt * 3.4);
      }
    }

    const targetSpeed = f.speed * speedScale * controlMult;
    const desiredVx = Math.cos(f.heading) * targetSpeed;
    const desiredVy = Math.sin(f.heading) * targetSpeed;
    const response = exiting ? 3.4 : 2.5;
    f.vx += (desiredVx - f.vx) * Math.min(1, dt * response);
    f.vy += (desiredVy - f.vy) * Math.min(1, dt * response);

    const velocityLen = Math.hypot(f.vx, f.vy);
    if (velocityLen > f.speed * 0.08) {
      f.heading = Math.atan2(f.vy, f.vx);
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.angle = f.heading;
    f.facing = Math.cos(f.heading) < 0 ? -1 : 1;
    f.dir = f.facing;

    const outX = f.width * 1.12;
    const outY = f.height * 1.12;
    if (
      f.x < -outX || f.x > W + outX ||
      f.y < -outY || f.y > H + outY ||
      f.age > f.life + 12
    ) {
      f.dead = true;
    }
  }
  fish = fish.filter(f => !f.dead);
}

function fishDistance(f, x, y, scale, padding = 0) {
  const c = Math.cos(f.heading), s = Math.sin(f.heading);
  const dx = x - f.x, dy = y - f.y;
  return ((dx*c + dy*s) / (f.width*scale + padding)) ** 2 +
    ((dy*c - dx*s) / (f.height*scale + padding)) ** 2;
}

function locate(x, y) {
  if (hitChest(x, y)) return null;
  let selected = null;
  let best = Infinity;
  for (const f of fish) {
    if (f.dead) continue;
    const dist = fishDistance(f, x, y, 0.52, 6 * S);
    if (dist < 1.15 && dist < best) {
      best = dist;
      selected = f;
    }
  }
  return selected;
}

function chooseAutoTarget() {
  const damage = currentDamage();
  let best = null;
  let bestScore = -Infinity;
  for (const f of fish) {
    if (f.dead || f.x < f.width * 0.4 || f.x > W - f.width * 0.4 || f.y < topY || f.y > botY) continue;
    const hits = Math.max(1, Math.ceil(f.hp / damage));
    const horizontalTime = Math.abs(f.vx) > 12 * S
      ? (f.vx > 0 ? W + f.width * 0.5 - f.x : f.x + f.width * 0.5) / Math.abs(f.vx)
      : Infinity;
    const verticalTime = Math.abs(f.vy) > 12 * S
      ? (f.vy > 0 ? H + f.height * 0.5 - f.y : f.y + f.height * 0.5) / Math.abs(f.vy)
      : Infinity;
    const timeToLeave = Math.max(0.4, Math.min(horizontalTime, verticalTime));
    const risk = timeToLeave < hits * cannonLevel().fireInterval || hits * shotCost() > game.coins;
    const reward = f.coin * (f === bounty ? 1 + hunt.bonus : 1);
    const score = (reward / hits) * (risk ? 0.15 : 1) * (f === autoTarget ? 1.15 : 1) / (1 + Math.max(0, hits - 3) * 0.12);
    if (score > bestScore) {
      bestScore = score;
      best = f;
    }
  }
  return best;
}

function burst(x, y, count, color) {
  for (let i = 0; i < count; i++) {
    const angle = rand(0, TAU);
    const speed = rand(28, 180) * S;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      r: rand(1, 4) * S,
      life: rand(0.24, 0.62),
      age: 0,
      color
    });
  }
}

function addLabel(x, y, text, kind = 'coin') {
  labels.push({ x: clamp(x, 70 * S, W - 70 * S), y, text, kind, age: 0, life: kind === 'exp' ? 0.85 : 1.15 });
}

function captureFish(f, rewardScale = 1) {
  if (!f || f.dead) return;
  f.dead = true;
  combo = comboTimer > 0 ? combo + 1 : 1;
  comboTimer = COMBO_CFG.windowSeconds;
  const comboBonus = Math.min(COMBO_CFG.maxBonus, (combo - 1) * COMBO_CFG.bonusPerCapture);
  const coinMult = (1 + comboBonus) * rewardScale;
  const expMult = rewardScale;
  const wonHunt = f === bounty && elapsed < f.huntUntil;
  const prize = Math.max(1, Math.round(f.coin * coinMult * (wonHunt ? 1 + hunt.bonus : 1)));
  if (wonHunt) bounty = null;
  const expGain = Math.max(1, Math.round(f.exp * expMult));

  game.best = Math.max(game.best, combo);
  game.earned += prize;
  game.coins += prize;
  game.exp += expGain;
  game.caught[f.cfg.level - 1]++;
  currentEarned += prize;

  $('streak').hidden = combo < 2;
  $('chain').textContent = combo;
  $('bonus').textContent = '金币 +' + Math.round(comboBonus * 100) + '%';
  if (combo >= 2) bump($('chain'));

  burst(f.x, f.y, 10 + Math.min(24, f.cfg.level), f.cfg.level >= 40 ? '#fff0a0' : '#ffea68');
  const coinCount = clamp(4 + Math.floor(f.width / 22), 5, 18);
  for (let i = 0; i < coinCount; i++) {
    loot.push({
      x: f.x, y: f.y,
      dx: rand(-62, 62) * S, dy: rand(-82, 28) * S,
      delay: -i * 0.022, age: 0, life: rand(0.75, 1.05),
      angle: rand(0, TAU), r: rand(14, 25) * S
    });
  }
  addLabel(f.x, f.y - 8 * S, '+' + fmt(prize), 'coin');
  addLabel(f.x, f.y - 34 * S, '+' + fmt(expGain) + ' EXP', 'exp');
  if (wonHunt || f.cfg.level >= 40 || f.id === 'f8') toast(`${wonHunt ? '悬赏完成 · ' : '捕获'}${f.cfg.name}　+${fmt(prize)} 金币`, 2100);
  if (elapsed % 0.08 < 0.02) fx('win', 0.9, Math.min(1.3, 1 + comboBonus * 0.5));
  persist();
  bump($('coinsStat').querySelector('img'));
  bump($('count'));
}

function applyDamageToFish(f, damage, x, y, primary) {
  if (f.dead) return;
  const falloff = primary ? 1 : 0.55;
  f.hp -= damage * falloff;
  f.hitFlash = 0.14;
  f.hpBarTime = 3;
  f.slowUntil = elapsed + 0.34;
  if (f.hp <= 0) captureFish(f);
  else addLabel(f.x, f.y - f.height * 0.32, '-' + fmt(Math.round(damage * falloff)), 'hit');
}

function impact(x, y, damage, radius, primaryFish = null) {
  nets.push({ x, y, r: radius, age: 0, life: 0.44, gold: game.shotIndex >= 3 });
  burst(x, y, 10, game.shotIndex >= 3 ? '#fff7a5' : '#abfaff');
  for (const f of fish) {
    if (f.dead) continue;
    const dx = Math.max(0, Math.abs(f.x - x) - f.width * 0.31);
    const dy = Math.max(0, Math.abs(f.y - y) - f.height * 0.3);
    const dist = Math.hypot(dx, dy);
    if (dist > radius && primaryFish !== f) continue;
    applyDamageToFish(f, damage, x, y, primaryFish === f || dist <= radius * 0.28);
  }
  fish = fish.filter(f => !f.dead);
}

function fire() {
  if (!ready || panel || cooldown > 0.001) return;
  const cost = shotCost();
  if (game.coins < cost) { brokePanel(); return; }

  if (auto) {
    autoTarget = chooseAutoTarget();
    if (!autoTarget) return;
  }
  const target = auto ? autoTarget : (manualTarget && !manualTarget.dead ? manualTarget : locate(aim.x, aim.y));
  const tx = target ? target.x : aim.x;
  const ty = target ? target.y : aim.y;
  const dist = Math.hypot(tx - baseX, ty - baseY);
  if (dist < 20 * S) return;

  const ux = (tx - baseX) / dist;
  const uy = (ty - baseY) / dist;
  const start = Math.min(dist * 0.82, muzzle * 0.9);
  const levelCfg = cannonLevel();
  bullets.push({
    x: baseX + ux * start,
    y: baseY + uy * start,
    tx, ty, target,
    ux, uy,
    speed: Math.max(880 * S, H * 1.45, W * 0.82),
    damage: currentDamage(),
    radius: (levelCfg.netRadius + game.shotIndex * 4) * S,
    size: (7 + game.shotIndex * 0.9) * S,
    age: 0,
    gold: game.shotIndex >= 3
  });
  cooldown = levelCfg.fireInterval * (isItemActive('rapid') ? ITEM_DEFS.find(i => i.id === 'rapid').effect.intervalMultiplier : 1);
  kick = 1;
  game.coins -= cost;
  game.shots++;
  currentSpent += cost;
  $('coins').textContent = fmt(game.coins);
  save();
  fx('shoot', 0.85, rand(0.96, 1.04));
}

function clusterCenter(radius) {
  let best = { x: W / 2, y: H * 0.45, score: -1 };
  for (const anchor of fish) {
    let count = 0;
    let value = 0;
    for (const f of fish) {
      const d = Math.hypot(anchor.x - f.x, anchor.y - f.y);
      if (d <= radius + f.width * 0.25) {
        count++;
        value += f.coin;
      }
    }
    const score = count * 10000 + value;
    if (score > best.score) best = { x: anchor.x, y: anchor.y, score };
  }
  return best;
}

function useItem(id) {
  const def = ITEM_DEFS.find(i => i.id === id);
  const rt = itemRuntime[id];
  if (!game.items[id].unlocked) return itemUnlockPanel(id);
  if (elapsed < rt.activeUntil || elapsed < rt.cooldownUntil) return;
  if (game.coins < def.costPerUse) { toast('金币不足，无法使用' + def.name); return; }

  game.coins -= def.costPerUse;
  currentSpent += def.costPerUse;
  rt.activeUntil = elapsed + def.duration;
  rt.cooldownUntil = def.cooldownIncludesDuration
    ? elapsed + def.cooldown
    : rt.activeUntil + def.cooldown;
  persist();
  fx('win', 0.75, 1.15);

  if (id === 'net') {
    const radius = def.effect.radius * S;
    const center = clusterCenter(radius);
    nets.push({ x: center.x, y: center.y, r: radius, age: 0, life: 0.8, gold: true });
    burst(center.x, center.y, 28, '#fff2a0');
    for (const f of [...fish]) {
      if (Math.hypot(center.x - f.x, center.y - f.y) <= radius + f.width * 0.3) {
        captureFish(f, def.effect.rewardMultiplier);
      }
    }
  } else if (id === 'bomb') {
    const radius = def.effect.radius * S;
    const center = clusterCenter(radius);
    nets.push({ x: center.x, y: center.y, r: radius, age: 0, life: 0.6, gold: true });
    burst(center.x, center.y, 42, '#ffb24a');
    flash = 0.8;
    for (const f of [...fish]) {
      if (Math.hypot(center.x - f.x, center.y - f.y) <= radius + f.width * 0.3) {
        applyDamageToFish(f, def.effect.damage, center.x, center.y, true);
      }
    }
    if (chest && chest.state === 'waiting' &&
      Math.hypot(center.x - chest.x, center.y - chest.y) <= radius + chest.radius) {
      damageChest(chest.maxHp * (Number(CHEST_CFG.bombDamagePercent) || 0.25), center.x, center.y);
    }
  } else if (id === 'laser') {
    toast('激光已启动');
  } else {
    toast(def.name + '已生效');
  }
}

function updateBullets(dt) {
  bullets = bullets.filter(b => {
    b.age += dt;
    if (b.target && !b.target.dead) {
      b.tx = b.target.x;
      b.ty = b.target.y;
    }
    const dx = b.tx - b.x;
    const dy = b.ty - b.y;
    const dist = Math.hypot(dx, dy);
    const step = b.speed * dt;

    if (chest && chest.state === 'waiting' && hitChest(b.x, b.y, 0.98)) {
      damageChest(chestBulletDamage(), b.x, b.y);
      impact(b.x, b.y, b.damage, b.radius, null);
      return false;
    }

    let hitFish = null;
    for (const f of fish) {
      if (f.dead) continue;
      if (fishDistance(f, b.x, b.y, 0.42) < 1) { hitFish = f; break; }
    }
    if (hitFish) {
      impact(b.x, b.y, b.damage, b.radius, hitFish);
      return false;
    }
    if (dist <= step + 3 * S || b.age > 1.7) {
      b.x = b.tx;
      b.y = b.ty;
      if (chest && chest.state === 'waiting' && hitChest(b.x, b.y, 1.28)) {
        damageChest(chestBulletDamage(), b.x, b.y);
      }
      impact(b.x, b.y, b.damage, b.radius, b.target);
      return false;
    }
    b.ux = dx / dist;
    b.uy = dy / dist;
    b.x += b.ux * step;
    b.y += b.uy * step;
    return true;
  });
}

function updateLaser(dt) {
  if (!isItemActive('laser')) return;
  const def = ITEM_DEFS.find(i => i.id === 'laser').effect;
  if (auto) autoTarget = chooseAutoTarget();
  const tx = autoTarget && !autoTarget.dead ? autoTarget.x : aim.x;
  const ty = autoTarget && !autoTarget.dead ? autoTarget.y : aim.y;
  const angle = Math.atan2(ty - baseY, tx - baseX);
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const maxLen = Math.hypot(W, H) * 1.4;
  for (const f of [...fish]) {
    const dx = f.x - baseX;
    const dy = f.y - baseY;
    const projection = dx * ux + dy * uy;
    if (projection < 0 || projection > maxLen) continue;
    const perpendicular = Math.abs(dx * uy - dy * ux);
    if (perpendicular < def.width * S + f.width * 0.25) {
      applyDamageToFish(f, def.damagePerSecond * dt, f.x, f.y, true);
    }
  }
  if (chest && chest.state === 'waiting') {
    const dx = chest.x - baseX;
    const dy = chest.y - baseY;
    const projection = dx * ux + dy * uy;
    const perpendicular = Math.abs(dx * uy - dy * ux);
    if (projection > 0 && projection < maxLen && perpendicular < def.width * S + chest.radius) {
      const breakSeconds = Number(CHEST_CFG.laserBreakSeconds) || 4;
      damageChest(chest.maxHp / breakSeconds * dt, chest.x, chest.y);
    }
  }
  nets.push({ x: baseX + ux * 80 * S, y: baseY + uy * 80 * S, r: 8 * S, age: 0, life: 0.08, laser: true, angle });
}

function updateDifficulty(dt) {
  sampleTimer += dt;
  if (sampleTimer >= DIFF.sampleInterval) {
    statsWindow.push({ t: elapsed, earned: currentEarned, spent: currentSpent });
    currentEarned = 0;
    currentSpent = 0;
    sampleTimer = 0;
    statsWindow = statsWindow.filter(s => elapsed - s.t <= DIFF.windowDuration);
  }

  if (elapsed - lastDifficultyAdjust < DIFF.adjustmentInterval || elapsed < 25 || statsWindow.length < 3) return;
  lastDifficultyAdjust = elapsed;

  const span = Math.min(DIFF.windowDuration, elapsed - statsWindow[0].t);
  const earned = statsWindow.reduce((a, s) => a + s.earned, 0);
  const spent = statsWindow.reduce((a, s) => a + s.spent, 0);
  const netRate = (earned - spent) / Math.max(1, span);

  const mods = difficultyMods();
  let totalW = 0, avgHp = 0, avgCoin = 0;
  for (const f of FISH) {
    const w = Math.max(0.1, f.spawnWeight * (1 + (difficulty - 1) * DIFF.highValueWeightGain * (0.35 + f.level / FISH.length)));
    totalW += w;
    avgHp += f.hp * mods.hp * w;
    avgCoin += f.coin * mods.coin * w;
  }
  avgHp /= totalW;
  avgCoin /= totalW;
  const fireRate = 1 / cannonLevel().fireInterval;
  const damage = currentDamage();
  const expectedKillRate = Math.min(fireRate * damage / Math.max(1, avgHp), fireRate * 3.2);
  const expectedCoinRate = expectedKillRate * avgCoin;
  const expectedCostRate = fireRate * shotCost();
  const expectedNet = Math.max(0, expectedCoinRate - expectedCostRate);

  if (expectedNet <= 1) {
    diffTarget = DIFF.minFactor + 0.04;
    highGrowthCount = 0;
    lowGrowthCount++;
  } else {
    const ratio = netRate / expectedNet;
    if (ratio > 1 + DIFF.deadZone) {
      highGrowthCount++;
      lowGrowthCount = 0;
      if (highGrowthCount >= DIFF.consecutiveRequired) {
        diffTarget = clamp(1 + (ratio - 1) * 0.35, DIFF.minFactor, DIFF.maxFactor);
      }
    } else if (ratio < 1 - DIFF.deadZone) {
      lowGrowthCount++;
      highGrowthCount = 0;
      if (lowGrowthCount >= DIFF.consecutiveRequired) {
        diffTarget = clamp(1 - (1 - ratio) * 0.35, DIFF.minFactor, DIFF.maxFactor);
      }
    } else {
      highGrowthCount = lowGrowthCount = 0;
      diffTarget = 1;
    }
  }
  difficulty += (diffTarget - difficulty) * DIFF.smoothing;
  difficulty = clamp(difficulty, DIFF.minFactor, DIFF.maxFactor);
}

function updateHunt() {
  if (!hunt?.enabled) return;
  if (bounty && (bounty.dead || elapsed >= bounty.huntUntil)) bounty = null;
  if (bounty || elapsed < nextHunt) return;
  const candidates = fish.filter(f => !f.dead && f.life - f.age >= hunt.duration &&
    f.x > f.width/2 && f.x < W - f.width/2 && f.y > topY && f.y < botY &&
    f.hp <= currentDamage() * hunt.duration * 0.7 / cannonLevel().fireInterval);
  if (!candidates.length) { nextHunt = elapsed + 1; return; }
  bounty = candidates[Math.floor(Math.random() * candidates.length)];
  bounty.huntUntil = elapsed + hunt.duration;
  nextHunt = elapsed + hunt.interval;
  toast(`限时悬赏 · 捕获${bounty.cfg.name} 金币 +${Math.round(hunt.bonus*100)}%`, 2300);
}

function drawHunt() {
  const {x,y,width,height,huntUntil} = bounty;
  const r = Math.max(width,height)/2 + 6*S;
  ctx.save();
  ctx.lineWidth = 3*S;
  ctx.strokeStyle = '#ffe761';
  ctx.beginPath();
  ctx.arc(x,y,r,-Math.PI/2,TAU*(huntUntil-elapsed)/hunt.duration-Math.PI/2);
  ctx.stroke();
  ctx.translate(clamp(x,65*S,W-65*S),y + r + 13*S);
  ctx.fillStyle = '#472608ed';
  ctx.beginPath();
  ctx.roundRect(-62*S,-11*S,124*S,22*S,11*S);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffed91';
  ctx.font = `bold ${13*S}px sans-serif`;
  ctx.fillText(`悬赏 +${Math.round(hunt.bonus*100)}% · ${Math.ceil(huntUntil-elapsed)}s`,0,5*S);
  ctx.restore();
}

function update(dt) {
  elapsed += dt;
  cooldown = Math.max(0, cooldown - dt);
  kick = Math.max(0, kick - dt * 6.2);
  flash = Math.max(0, flash - dt);
  comboTimer -= dt;
  if (comboTimer <= 0 && combo) {
    combo = 0;
    $('streak').hidden = true;
  }

  updateSpawn(dt);
  updateFish(dt);
  updateHunt();
  updateChest(dt);
  if ((auto || held) && cooldown <= 0) fire();
  updateBullets(dt);
  updateLaser(dt);
  updateDifficulty(dt);

  for (const b of water) {
    b.y -= b.speed * dt;
    if (b.y < -12) { b.y = H + 12; b.x = rand(0, W); }
  }
  for (const p of particles) {
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 72 * S * dt;
  }
  for (const l of labels) {
    l.age += dt;
    l.y -= dt * (l.kind === 'hit' ? 62 : 46) * S;
  }
  for (const coin of loot) {
    coin.age += dt;
  }
  for (const n of nets) n.age += dt;

  particles = particles.filter(p => p.age < p.life);
  labels = labels.filter(l => l.age < l.life);
  loot = loot.filter(l => l.age < l.life + l.delay);
  nets = nets.filter(n => n.age < n.life);
  fish = fish.filter(f => !f.dead);
  updateItemHUD();
}

function drawOcean() {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x = W * (0.22 + i * 0.14);
    const sway = (0.08 + 0.05 * Math.sin(elapsed * 0.25 + i)) * W;
    const grad = ctx.createLinearGradient(0, 0, 0, H * 0.82);
    grad.addColorStop(0, 'rgba(104,255,244,.065)');
    grad.addColorStop(1, 'rgba(0,154,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + W * 0.018, 0);
    ctx.lineTo(x - sway + W * 0.07, H * 0.82);
    ctx.lineTo(x - sway - W * 0.06, H * 0.82);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  for (const b of water) {
    const x = b.x + Math.sin(b.phase + b.y * 0.02) * 8 * S;
    ctx.globalAlpha = 0.22 + 0.16 * Math.sin(elapsed * 1.6 + b.phase);
    if (b.large) {
      ctx.strokeStyle = '#beffff';
      ctx.lineWidth = S;
      ctx.beginPath();
      ctx.arc(x, b.y, b.r * 2.4, 0, TAU);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#e3ffff';
      ctx.beginPath();
      ctx.arc(x, b.y, b.r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawFish(f) {
  const img = imageMap[spriteKey(f.art)];
  if (!img) return;
  ctx.save();
  ctx.translate(f.x, f.y);
  const heading = Number.isFinite(f.heading) ? f.heading : 0;
  let renderAngle = heading;
  // 向左游时先水平翻转，再把任意航向压缩到 ±90°，避免素材整体倒置。
  if (Math.cos(heading) < 0) {
    ctx.scale(-1, 1);
    renderAngle = Math.atan2(Math.sin(heading), -Math.cos(heading));
  }
  ctx.rotate(renderAngle);
  if (f.cfg.hue) ctx.filter = `hue-rotate(${f.cfg.hue}deg) saturate(1.08)`;
  ctx.drawImage(img, -f.width / 2, -f.height / 2, f.width, f.height);
  ctx.filter = 'none';
  if (f.hitFlash > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = f.hitFlash * 4;
    ctx.drawImage(img, -f.width / 2, -f.height / 2, f.width, f.height);
  }
  if (isItemActive('freeze')) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.38;
    ctx.filter = 'grayscale(1) sepia(1) hue-rotate(145deg) saturate(4)';
    ctx.drawImage(img, -f.width / 2, -f.height / 2, f.width, f.height);
  }
  ctx.restore();

  if (f.hpBarTime > 0 && f.hp < f.maxHp) {
    const barW = clamp(f.width * 0.62, 42 * S, 112 * S);
    const barH = 6 * S;
    const x = f.x - barW / 2;
    const y = f.y - f.height / 2 - 11 * S;
    ctx.fillStyle = '#002c55';
    ctx.beginPath();
    ctx.roundRect(x - 1.5 * S, y - 1.5 * S, barW + 3 * S, barH + 3 * S, 6 * S);
    ctx.fill();
    ctx.fillStyle = f.hp / f.maxHp > 0.3 ? '#71ff9a' : '#ffb333';
    ctx.beginPath();
    ctx.roundRect(x, y, barW * clamp(f.hp / f.maxHp, 0, 1), barH, 5 * S);
    ctx.fill();
  }
}

function drawNet(n) {
  const p = n.age / n.life;
  if (n.laser) return;
  const r = n.r * (1 - (1 - Math.min(1, p * 2.4)) ** 3);
  ctx.save();
  ctx.translate(n.x, n.y);
  ctx.rotate(p * 0.35);
  ctx.globalAlpha = 0.88 * (1 - p * p);
  ctx.strokeStyle = n.gold ? '#ffda54' : '#8affff';
  ctx.lineWidth = 2.2 * S;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.stroke();
  ctx.lineWidth = 1.1 * S;
  for (let j = 0; j < 4; j++) {
    const rr = r * (j + 1) / 4;
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12 + (j % 2) * Math.PI / 12;
      ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      ctx.lineTo(Math.cos(a + Math.PI / 12) * rr * 0.72, Math.sin(a + Math.PI / 12) * rr * 0.72);
    }
  }
  ctx.stroke();
  ctx.restore();
}

function drawAim(target, tx, ty) {
  const angle = Math.atan2(ty - baseY, tx - baseX);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const dist = Math.hypot(tx - baseX, ty - baseY);
  ctx.save();
  if (!auto) {
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#e6ffff';
    for (let d = muzzle + 12 * S; d < dist - 24 * S; d += 16 * S) {
      ctx.beginPath();
      ctx.arc(baseX + dx * d, baseY + dy * d, 1.7 * S, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 0.95;
  const r = (auto ? 25 : 18) * S;
  ctx.strokeStyle = target ? '#fff68c' : '#b8fcff';
  ctx.lineWidth = 2 * S;
  ctx.beginPath();
  ctx.arc(tx, ty, r, 0, TAU);
  ctx.stroke();
  if (target && !held) {
    const y = Math.max(34 * S, target.y - target.height * 0.5 - 24 * S);
    ctx.fillStyle = '#022657db';
    ctx.beginPath();
    ctx.roundRect(target.x - 52 * S, y - 15 * S, 104 * S, 30 * S, 15 * S);
    ctx.fill();
    ctx.drawImage(imageMap.coin, target.x - 40 * S, y - 10 * S, 20 * S, 20 * S);
    ctx.font = `900 ${16 * S}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffea83';
    ctx.fillText(fmt(target.coin), target.x + 10 * S, y + S);
  }
  ctx.restore();
}

function render() {
  ctx.clearRect(0, 0, W, H);
  drawOcean();
  for (const f of fish) drawFish(f);
  if (bounty) drawHunt();
  drawChest();

  if (isItemActive('laser')) {
    const tx = autoTarget ? autoTarget.x : aim.x;
    const ty = autoTarget ? autoTarget.y : aim.y;
    const a = Math.atan2(ty - baseY, tx - baseX);
    const len = Math.hypot(W, H) * 1.4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#8ffcff';
    ctx.lineWidth = 10 * S + Math.sin(elapsed * 30) * 3 * S;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(baseX + Math.cos(a) * len, baseY + Math.sin(a) * len);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3 * S;
    ctx.stroke();
    ctx.restore();
  }

  for (const b of bullets) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const color = b.gold ? '#ffd434' : '#3fffff';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.size, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  for (const n of nets) drawNet(n);

  for (const p of particles) {
    ctx.globalAlpha = 1 - p.age / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const focus = auto ? autoTarget : (held && manualTarget && !manualTarget.dead ? manualTarget : hover ? locate(aim.x, aim.y) : null);
  const active = auto || held || hover;
  const tx = active ? (focus ? focus.x : aim.x) : W * 0.5;
  const ty = active ? (focus ? focus.y : aim.y) : H * 0.35;
  const angle = Math.atan2(tx - baseX, baseY - ty);
  const gunScale = 1 + (game.level - 1) * 0.012;
  $('rotor').style.transform = `rotate(${angle}rad)`;
  $('gun').style.transform = `translateY(${kick * 9}rem) scale(${gunScale.toFixed(3)})`;
  if (active && !panel) drawAim(focus, tx, ty);
  if (flash > 0) {
    const g = ctx.createRadialGradient(baseX, baseY, 0, baseX, baseY, 260 * S * flash * 2);
    g.addColorStop(0, `rgba(255,243,146,${0.5 * flash})`);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  for (const coin of loot) {
    if (coin.age < 0) continue;
    const t = coin.age / coin.life;
    const gather = clamp((t - 0.32) / 0.68, 0, 1) ** 2;
    const x = coin.x + coin.dx * Math.min(1, t * 3) * (1 - gather) + coinX * gather;
    const y = coin.y + coin.dy * Math.min(1, t * 3) * (1 - gather) + coinY * gather - Math.sin(Math.PI * t) * 60 * S;
    const r = coin.r * (1 - 0.28 * t);
    const w = r * (0.38 + 0.62 * Math.abs(Math.cos(t * 8 + coin.angle)));
    ctx.drawImage(imageMap.coin, x - w / 2, y - r / 2, w, r * 1.4);
  }

  for (const l of labels) {
    const p = l.age / l.life;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (1 - p) * 3.2);
    const size = (l.kind === 'exp' ? 13 : l.kind === 'hit' ? 16 : 27) * S;
    ctx.font = `1000 ${size}px "Trebuchet MS",Arial,"Microsoft YaHei",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4 * S;
    ctx.strokeStyle = l.kind === 'hit' ? '#03528d' : l.kind === 'exp' ? '#064b39' : '#90400c';
    ctx.strokeText(l.text, l.x, l.y);
    ctx.fillStyle = l.kind === 'hit' ? '#fff' : l.kind === 'exp' ? '#8dffd2' : '#ffed64';
    ctx.fillText(l.text, l.x, l.y);
    ctx.restore();
  }
}

function frame(now) {
  const dt = clamp((now - lastFrame) / 1000, 0, 0.05);
  lastFrame = now;
  if (ready && !panel && !document.hidden) update(dt);
  if (ready) render();
  requestAnimationFrame(frame);
}

function aimAt(event) {
  aim.x = event.clientX;
  aim.y = event.clientY;
  hover = true;
  if (held && (!manualTarget || manualTarget.dead)) manualTarget = locate(aim.x, aim.y);
}

scene.addEventListener('pointermove', e => {
  if (panel || !ready || (pointerId !== null && pointerId !== e.pointerId)) return;
  aimAt(e);
});
scene.addEventListener('pointerdown', e => {
  if (e.button !== 0 || !ready || panel || pointerId !== null) return;
  e.preventDefault();
  enableAudio();
  if (auto) setAuto(false);
  pointerId = e.pointerId;
  try { scene.setPointerCapture(pointerId); } catch { /* 合成事件或部分浏览器不支持捕获时不影响射击 */ }
  held = true;
  aimAt(e);
  manualTarget = locate(aim.x, aim.y);
  fire();
});
function releasePointer(e) {
  if (e.pointerId !== pointerId) return;
  held = false;
  pointerId = null;
  manualTarget = null;
  hover = e.pointerType === 'mouse';
}
scene.addEventListener('pointerup', releasePointer);
scene.addEventListener('pointercancel', releasePointer);
scene.addEventListener('lostpointercapture', releasePointer);
scene.addEventListener('pointerleave', () => { if (!held) hover = false; });
scene.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('pointerdown', enableAudio, { passive: true });

$('more').onclick = () => changeAmmo(1);
$('less').onclick = () => changeAmmo(-1);
$('auto').onclick = () => { setAuto(!auto); if (auto) fire(); };
$('catalog').onclick = infoBook;
$('power').onclick = cannonPanel;
$('sound').onclick = () => {
  game.sound = !game.sound;
  persist();
  if (game.sound) { enableAudio(); fx('shoot', 0.8, 1.3); }
};
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    toast('当前浏览器不支持全屏');
  }
};
document.addEventListener('fullscreenchange', () => {
  $('full').setAttribute('aria-pressed', String(!!document.fullscreenElement));
});
$('pause').onclick = pausePanel;
$('close').onclick = dismiss;
$('shade').onclick = e => { if (e.target === $('shade')) dismiss(); };

document.addEventListener('keydown', e => {
  if (!ready || e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;
  if (e.key === 'Escape' && panel) { dismiss(); return; }
  if (e.key.toLowerCase() === 'p') {
    if (!panel) pausePanel();
    else if (panel === 'pause') dismiss();
    return;
  }
  if (panel) return;
  enableAudio();
  if (e.key === '+' || e.key === '=') changeAmmo(1);
  if (e.key === '-' || e.key === '_') changeAmmo(-1);
  if (e.key.toLowerCase() === 'a') $('auto').click();
  const num = Number(e.key);
  if (num >= 1 && num <= ITEM_DEFS.length) useItem(ITEM_DEFS[num - 1].id);
});

function resetRuntime() {
  fish = []; bullets = []; nets = []; particles = []; labels = []; loot = []; statsWindow = [];
  spawnTimer = 0.35;
  combo = 0; comboTimer = 0; cooldown = 0; kick = 0; flash = 0;
  difficulty = DIFF.initialFactor;
  diffTarget = DIFF.initialFactor;
  highGrowthCount = lowGrowthCount = 0;
  lastDifficultyAdjust = 0;
  sampleTimer = 0;
  currentEarned = currentSpent = 0;
  elapsed = 0;
  bounty = null;
  nextHunt = hunt?.first;
  chest = null;
  chestCheckTimer = Number(CHEST_CFG.firstCheckSeconds ?? 60);
  for (const item of ITEM_DEFS) {
    itemRuntime[item.id] = { activeUntil: -1, cooldownUntil: -1 };
    unlockNotifyState[item.id] = false;
  }
  $('streak').hidden = true;
  setAuto(false);
}

window.addEventListener('blur', () => {
  held = false;
  hover = false;
  manualTarget = null;
  pointerId = null;
  if (auto && !panel && ready) pausePanel();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    held = false;
    if (ready) save();
  }
  lastFrame = performance.now();
});
window.addEventListener('resize', () => { if (ready) { resize(); render(); } });
window.addEventListener('orientationchange', () => setTimeout(() => { if (ready) resize(); }, 250));

if (new URLSearchParams(window.location.search).has('debug')) {
  window.__fishingGame = {
    spawnChest,
    openChest,
    damageChest,
    spawnFish,
    spawnAt: (index, x, y, heading = 0) => spawnFish({ cfg: FISH[index], x, y, heading, scale: 1 }),
    updateFish,
    clearFish: () => { fish.length = 0; },
    getChest: () => chest,
    getFish: () => fish.map(f => ({
      id: f.id,
      name: f.cfg.name,
      art: f.art,
      spawnEdge: f.spawnEdge,
      x: f.x, y: f.y, vx: f.vx, vy: f.vy,
      heading: f.heading, width: f.width, height: f.height, speed: f.speed,
      mode: f.mode, facing: f.facing
    })),
    sampleFish: (count = 1000) => Array.from({ length: count }, () => weightedFishConfig().id),
    getSpawnSequence: () => spawnSequence,
    updateChest
  };
}

async function init() {
  injectStyles();
  buildHUD();
  await Promise.all(Object.values(imageMap).map(img => img.decode().catch(() => {})));
  resize();
  paintHUD();
  updateItemHUD();
  save();
  ready = true;
  $('load').hidden = true;
  lastFrame = performance.now();
  requestAnimationFrame(frame);
  if (!canSave) toast('浏览器限制了本地存档，本次仍可游玩', 3200);
}

init().catch(err => {
  console.error(err);
  $('load').textContent = '载入失败，请使用新版浏览器打开';
});
})();
