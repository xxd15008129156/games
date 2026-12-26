import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configDir = resolve(root, 'config');

const readJson = name => JSON.parse(readFileSync(resolve(configDir, name), 'utf8'));
const fishFile = readJson('fish.json');
const cannonFile = readJson('cannon.json');
const itemsFile = readJson('items.json');
const difficultyFile = readJson('difficulty.json');
let eventsFile = {};
try {
  eventsFile = readJson('events.json');
} catch {
  // 旧项目没有 events.json 时使用游戏内默认值。
}
const { combo, ...difficulty } = difficultyFile;
const { version: eventsVersion, ...events } = eventsFile;

const config = {
  version: fishFile.version || '2.2.0',
  spawn: fishFile.spawn,
  fish: fishFile.fish,
  cannon: {
    shotCosts: cannonFile.shotCosts,
    maxLevel: cannonFile.maxLevel,
    levels: cannonFile.levels
  },
  items: itemsFile.items,
  difficulty,
  combo,
  events
};

writeFileSync(
  resolve(configDir, 'game-config.js'),
  `window.FISH_GAME_CONFIG = ${JSON.stringify(config, null, 2)};\n`,
  'utf8'
);
console.log('config/game-config.js 已从 JSON 同步');
