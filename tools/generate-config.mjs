import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configDir = resolve(root, 'config');
mkdirSync(configDir, { recursive: true });

// 第 5 项为成体参考体长（cm）。游戏内不使用线性体长，避免鲸类大到遮挡整个屏幕。
const baseFish = [
  ['小丑鱼', 10, 2, 30, 11, 118, 0, 72],
  ['蝶鱼', 20, 4, 60, 20, 108, 1, 68],
  ['蓝吊鱼', 30, 6, 100, 30, 100, 2, 64],
  ['彩尾鱼', 50, 10, 160, 12, 92, 3, 60],
  ['绿海龟', 90, 16, 300, 100, 82, 4, 55],
  ['刺豚', 140, 24, 480, 50, 76, 5, 50],
  ['旗鱼', 240, 38, 800, 300, 68, 6, 45],
  ['大白鲨', 450, 62, 1500, 520, 60, 7, 38],
  ['黄金鲹', 1250, 120, 5000, 90, 48, 8, 28]
];

const laterNames = [
  '黄尾鲹','蓝圆鲹','红鲷鱼','银鲳鱼','黑石斑鱼','蓝鳍金枪鱼','黄鳍金枪鱼','剑鱼','蓝枪鱼',
  '梭鱼','海鳗','海马','海月水母','紫海胆','锦绣龙虾','珊瑚寄居蟹','蝠鲼','锤头鲨','公牛真鲨',
  '鼬鲨','鲸鲨','虎鲸','大王乌贼','蓝环章鱼','中华鲟','海星','大海螺','带纹海蛇','海豚',
  '狮子鱼','鹦鹉鱼','皇帝神仙鱼','小丑炮弹鱼','皇带鱼','翻车鱼','独角鲸','座头鲸','海妖克拉肯','利维坦',
  '玄武','鲲','三首海蛇','海麒麟','风暴海凰','深海神龙'
];

// 与 laterNames 一一对应的参考体长（cm）；深海神龙为虚构生物，使用传说级夸张体型。
const laterLengths = [
  40, 30, 60, 35, 120, 300, 240, 310, 400,
  150, 200, 18, 30, 10, 60, 20, 450, 550, 340,
  450, 1200, 850, 1300, 20, 500, 40, 50, 150, 300,
  38, 90, 15, 50, 800, 300, 500, 1500, 1500, 1800,
  1600, 1500, 2200, 1800, 500, 2000
];

function clampNumber(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function displayWidthForLength(lengthCm, level) {
  if (level === 54) return 270;
  // 真实体长跨度超过 200 倍，不能线性显示；平方根压缩保留“大鱼明显更大”的层次，同时避免遮挡全屏。
  const referenceLengthCm = 2200;
  const normalized = Math.sqrt(clampNumber(lengthCm, 10, referenceLengthCm) / referenceLengthCm);
  return Math.round(clampNumber(50 + 190 * normalized, 54, 244));
}

function rarityFor(level) {
  if (level <= 10) return '普通';
  if (level <= 20) return '少见';
  if (level <= 32) return '稀有';
  if (level <= 44) return '史诗';
  return '传说';
}


const fish = baseFish.map(([name, hp, exp, coin, lengthCm, speed, art, weight], i) => ({
  id: `f${i}`,
  name,
  level: i + 1,
  rarity: rarityFor(i + 1),
  hue: 0,
  hp,
  exp,
  coin,
  speed,
  lengthCm,
  width: displayWidthForLength(lengthCm, i + 1),
  art,
  spawnWeight: weight
}));

laterNames.forEach((name, i) => {
  const n = i + 1;
  const level = n + 9;
  const lengthCm = laterLengths[i];
  const hp = Math.round(1250 * 1.078 ** n);
  const coin = Math.round(5000 * 1.074 ** n);
  const exp = Math.round(120 * 1.064 ** n);
  const speed = Math.max(12, Math.round((48 - n * 0.72) * 10) / 10);
  const width = displayWidthForLength(lengthCm, level);
  const spawnWeight = Math.max(12, Math.round(30 * 0.985 ** n));
  fish.push({
    id: `f${level - 1}`,
    name,
    level,
    rarity: rarityFor(level),
    hue: 0,
    hp,
    exp,
    coin,
    speed,
    lengthCm,
    width,
    art: level - 1,
    mythical: level >= 47,
    spawnWeight
  });
});

const cannon = {
  shotCosts: [10, 20, 50, 100, 200, 500],
  maxLevel: 15,
  levels: [
    { level: 1, expRequired: 0, coinCost: 0, damageMultiplier: 1.0, fireInterval: 0.32, netRadius: 46 },
    { level: 2, expRequired: 60, coinCost: 2000, damageMultiplier: 1.35, fireInterval: 0.30, netRadius: 51 },
    { level: 3, expRequired: 160, coinCost: 5000, damageMultiplier: 1.8, fireInterval: 0.28, netRadius: 56 },
    { level: 4, expRequired: 360, coinCost: 10000, damageMultiplier: 2.4, fireInterval: 0.26, netRadius: 61 },
    { level: 5, expRequired: 750, coinCost: 20000, damageMultiplier: 3.1, fireInterval: 0.24, netRadius: 66 },
    { level: 6, expRequired: 1400, coinCost: 40000, damageMultiplier: 4.0, fireInterval: 0.22, netRadius: 71 },
    { level: 7, expRequired: 2400, coinCost: 80000, damageMultiplier: 5.1, fireInterval: 0.20, netRadius: 76 },
    { level: 8, expRequired: 3900, coinCost: 160000, damageMultiplier: 6.5, fireInterval: 0.18, netRadius: 81 },
    { level: 9, expRequired: 6000, coinCost: 300000, damageMultiplier: 8.2, fireInterval: 0.165, netRadius: 87 },
    { level: 10, expRequired: 9000, coinCost: 520000, damageMultiplier: 10.3, fireInterval: 0.15, netRadius: 93 },
    { level: 11, expRequired: 13000, coinCost: 850000, damageMultiplier: 13.0, fireInterval: 0.135, netRadius: 99 },
    { level: 12, expRequired: 18500, coinCost: 1300000, damageMultiplier: 16.5, fireInterval: 0.12, netRadius: 105 },
    { level: 13, expRequired: 26000, coinCost: 1900000, damageMultiplier: 21.0, fireInterval: 0.105, netRadius: 112 },
    { level: 14, expRequired: 36000, coinCost: 2700000, damageMultiplier: 27.0, fireInterval: 0.092, netRadius: 119 },
    { level: 15, expRequired: 50000, coinCost: 3800000, damageMultiplier: 35.0, fireInterval: 0.08, netRadius: 126 }
  ]
};

const items = [
  {
    id: 'freeze', name: '冰冻', icon: 'freeze', unlockExp: 300, unlockCoin: 15000,
    costPerUse: 800, duration: 10, cooldown: 28,
    description: '10 秒内全场鱼速降至 15%',
    effect: { type: 'speed_multiplier', speedMultiplier: 0.15 }
  },
  {
    id: 'rapid', name: '极速', icon: 'rapid', unlockExp: 900, unlockCoin: 38000,
    costPerUse: 1600, duration: 10, cooldown: 35,
    description: '10 秒内射速提升至 220%',
    effect: { type: 'fire_interval_multiplier', intervalMultiplier: 0.45 }
  },
  {
    id: 'net', name: '大网', icon: 'net', unlockExp: 2200, unlockCoin: 85000,
    costPerUse: 3200, duration: 0.8, effectDuration: 0.8, cooldown: 22,
    description: '立即捕获最密集区域内的鱼，奖励为 85%',
    effect: { type: 'cluster_capture', radius: 190, rewardMultiplier: 0.85 }
  },
  {
    id: 'laser', name: '激光', icon: 'laser', unlockExp: 5200, unlockCoin: 180000,
    costPerUse: 6500, duration: 10, cooldown: 45,
    description: '10 秒持续激光，穿透命中直线鱼群',
    effect: { type: 'laser', damagePerSecond: 5000, width: 18 }
  },
  {
    id: 'bomb', name: '炸弹', icon: 'bomb', unlockExp: 11000, unlockCoin: 360000,
    costPerUse: 12000, duration: 0.6, effectDuration: 0.6, cooldown: 38,
    description: '立即对最密集区域造成 18000 点范围伤害',
    effect: { type: 'area_damage', radius: 260, damage: 18000 }
  },
  {
    id: 'lure', name: '高级诱饵', icon: 'lure', unlockExp: 20000, unlockCoin: 680000,
    costPerUse: 22000, duration: 10, cooldown: 300, cooldownIncludesDuration: true,
    description: '10 秒内显著提升稀有、史诗和传说生物的出现概率，冷却 5 分钟',
    effect: { type: 'high_value_spawn', strength: 5.2, threshold: 0.42 }
  }
];

const difficulty = {
  sampleInterval: 5,
  windowDuration: 60,
  adjustmentInterval: 15,
  minFactor: 0.82,
  maxFactor: 1.38,
  initialFactor: 1,
  smoothing: 0.35,
  deadZone: 0.1,
  consecutiveRequired: 2,
  hpMultiplierRange: [0.9, 1.35],
  speedMultiplierGain: 0.12,
  spawnIntervalGain: 0.18,
  highValueWeightGain: 0.22,
  coinRewardRange: [0.88, 1.08],
  expRewardRange: [0.92, 1.04]
};

const spawn = {
  initialInterval: 0.72,
  minInterval: 0.28,
  intervalReductionPerSecond: 0.0016,
  maxFishOnScreen: 34,
  edgeMargin: 90,
  speedRandomFactor: [0.9, 1.1],
  yPaddingRatio: 0.08,
  // 每 3 次实际生成插入一条“最久未出现”的鱼，保证 54 种都有稳定出场机会。
  varietyEvery: 3,
  edgeWeights: { left: 0.42, right: 0.42, top: 0.16 },
  movement: {
    turnInterval: [1.2, 3.6],
    wanderTurnRate: 0.42,
    boundarySteerRate: 2.15,
    // 向下游时至少保留 30% 水平航向分量；顶部入场角相对垂直方向左右偏开。
    downwardMinHorizontal: 0.3,
    topEntryAngleFromVertical: [0.34, 0.82],
    lifeSeconds: [20, 32],
    exitSpeedFactor: 1.45,
    modeWeights: { wave: 0.34, zigzag: 0.28, dart: 0.2, glide: 0.18 }
  }
};

const combo = { windowSeconds: 3, bonusPerCapture: 0.05, maxBonus: 0.5 };

const events = {
  bounty: { enabled: true, first: 8, interval: 35, duration: 15, bonus: 0.5 },
  chest: {
    enabled: true,
    firstCheckSeconds: 60,
    checkIntervalSeconds: 60,
    chancePerCheck: 0.7,
    fallDurationSeconds: 1.2,
    staySeconds: 30,
    radius: 46,
    expireBlinkSeconds: 5,
    maxHp: 100,
    hitsToBreak: 16,
    laserBreakSeconds: 4,
    bombDamagePercent: 0.28,
    coinBase: 3000,
    coinPerCannonLevel: 2200,
    coinRandomRange: [0.85, 1.25],
    expBase: 80,
    expPerCannonLevel: 55,
    expRandomRange: [0.9, 1.15]
  }
};

const config = { version: '2.3.1', spawn, fish, cannon, items, difficulty, combo, events };

writeFileSync(resolve(configDir, 'fish.json'), JSON.stringify({ version: config.version, spawn, fish }, null, 2), 'utf8');
writeFileSync(resolve(configDir, 'cannon.json'), JSON.stringify({ version: config.version, ...cannon }, null, 2), 'utf8');
writeFileSync(resolve(configDir, 'items.json'), JSON.stringify({ version: config.version, items }, null, 2), 'utf8');
writeFileSync(resolve(configDir, 'difficulty.json'), JSON.stringify({ version: config.version, ...difficulty, combo }, null, 2), 'utf8');
writeFileSync(resolve(configDir, 'events.json'), JSON.stringify({ version: config.version, ...events }, null, 2), 'utf8');
writeFileSync(
  resolve(configDir, 'game-config.js'),
  `window.FISH_GAME_CONFIG = ${JSON.stringify(config)};\n`,
  'utf8'
);
console.log(`Generated ${fish.length} fish, ${cannon.levels.length} cannon levels, ${items.length} items.`);
