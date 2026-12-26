import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sourceHtml = resolve(root, '深海捕鱼.html');
const gameJsPath = resolve(root, 'src', 'game.js');
const configJsPath = resolve(root, 'config', 'game-config.js');
const outputHtml = resolve(root, '深海捕鱼_优化版.html');

let html = readFileSync(sourceHtml, 'utf8');
const gameJs = readFileSync(gameJsPath, 'utf8');
const configJs = readFileSync(configJsPath, 'utf8');

const assetsMatch = html.match(/^[ \t]*(?:const|let|var)\s+ASSETS\s*=[\s\S]*?;[ \t]*$/m);
if (!assetsMatch) {
  throw new Error('未找到 ASSETS 资源定义，不能安全重建 HTML');
}
const assets = JSON.parse(assetsMatch[0].split(/=\s*(?=\{)/)[1].replace(/;\s*$/, ''));
const {fish} = JSON.parse(readFileSync(resolve(root, 'config/fish.json'), 'utf8'));
const sprites = new Set();
for (const [style, prefix] of [['reef', 'f'], ['toon', 't']]) {
  for (const state of ['closed', 'open']) {
    const data = readFileSync(resolve(root, 'assets', style, `chest-${state}.webp`));
    assets[`chest-${style}-${state}`] = 'data:image/webp;base64,' + data.toString('base64');
  }
  for (const {art} of fish) {
    const path = resolve(root, 'assets', style, `f${art}.webp`);
    const bytes = readFileSync(path);
    const image = bytes.toString('base64');
    if (bytes.toString('ascii', 8, 12) !== 'WEBP' || sprites.has(image)) {
      throw new Error(`生物图片无效或重复：${path}`);
    }
    sprites.add(image);
    assets[prefix + art] = 'data:image/webp;base64,' + image;
  }
}
const assetsScript = `const ASSETS=${JSON.stringify(assets)};`;

html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/i, () => {
  return [
    '<script src="./config/game-config.js"></script>',
    '<script>',
    'if (!window.FISH_GAME_CONFIG) {',
    configJs,
    '}',
    '</script>',
    '<script>',
    assetsScript,
    '</script>',
    '<script>',
    gameJs,
    '</script>'
  ].join('\n');
});

writeFileSync(outputHtml, html, 'utf8');
console.log(`Built ${outputHtml}`);
