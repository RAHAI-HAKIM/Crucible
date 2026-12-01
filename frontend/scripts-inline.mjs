// Inlines the single JS bundle and CSS into dist-preview/index.html -> dist-preview/crucible-preview.html
import fs from 'node:fs';
const dir = 'dist-preview';
let html = fs.readFileSync(`${dir}/index.html`, 'utf8');
html = html.replace(/<script type="module" crossorigin src="\.\/(assets\/[^"]+\.js)"><\/script>/, (_, f) => `<script type="module">${fs.readFileSync(`${dir}/${f}`, 'utf8').replace(/<\/script/g, '<\\/script')}</script>`);
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/(assets\/[^"]+\.css)">/, (_, f) => `<style>${fs.readFileSync(`${dir}/${f}`, 'utf8')}</style>`);
html = html.replace(/<link rel="icon"[^>]*>/, '');
fs.writeFileSync(`${dir}/crucible-preview.html`, html);
console.log('size', (html.length / 1048576).toFixed(2), 'MB', 'remaining external refs:', (html.match(/(src|href)="\.\/assets/g) || []).length);
