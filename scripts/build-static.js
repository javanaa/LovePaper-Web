#!/usr/bin/env node
// 构建静态站点：把前端源码与静态资源组装到 dist/（用于 GitHub Pages）。
const fs = require('node:fs');
const path = require('node:path');
const { buildStatic } = require('../src/client');
const { resolveAssetRefs } = require('../src/platforms');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');

function copyFile(rel) {
  const from = path.join(root, rel);
  const to = path.join(dist, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

copyFile('index.html');
copyFile('style.css');
copyFile('treehole.html');
copyFile('treehole.css');

// 首页导航注入「树洞」入口，并给 style.css 链接加上版本号；不改两端仓库的 source index.html。
const indexHtmlPath = path.join(dist, 'index.html');
let indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
indexHtml = indexHtml.replace('href="./style.css"', 'href="./style.css?v=creator-logo-size-1"');
if (!indexHtml.includes('href="./treehole.html"')) {
  indexHtml = indexHtml.replace(
    /(<a class="headerLink"[^>]*>画布画室<\/a>)/,
    '$1<a class="headerLink" href="./treehole.html" style="text-decoration:none">树洞</a>'
  );
}
fs.writeFileSync(indexHtmlPath, indexHtml);

for (const name of fs.readdirSync(path.join(root, 'src'))) {
  if (name.endsWith('.js')) copyFile(path.join('src', name));
}

for (const [name] of Object.entries(resolveAssetRefs(buildStatic({}))))) {
  if (name.startsWith('data:')) continue;
  copyFile(name);
}

console.log(`Static site built into ${dist}`);
