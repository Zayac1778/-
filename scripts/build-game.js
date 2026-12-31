'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const htmlFile = path.join(root, 'index.html');
const gameFile = path.join(root, 'game.js');
const output = fs.readFileSync(htmlFile, 'utf8');
const game = fs.readFileSync(gameFile, 'utf8');
const scriptTag = '<script src="game.js"></script>';

if (!output.includes(scriptTag)) {
  throw new Error('Cannot bundle game: index.html is missing its game.js script tag.');
}

const bundled = output.replace(scriptTag, `<script>\n${game}\n</script>`);
const dist = path.join(root, 'dist');
const assets = path.join(root, 'android/app/src/main/assets');
fs.mkdirSync(dist, { recursive: true });
fs.mkdirSync(assets, { recursive: true });
for (const stale of ['game.js', 'manifest.webmanifest', 'favicon.ico']) {
  fs.rmSync(path.join(assets, stale), { force: true });
}
fs.writeFileSync(path.join(root, 'shadow-monarch.html'), bundled);
fs.writeFileSync(path.join(dist, 'shadow-monarch.html'), bundled);
fs.writeFileSync(path.join(assets, 'index.html'), bundled);
