#!/usr/bin/env node
/* test_perf_defer_v1170.mjs —— v1170 首屏加载瘦身守卫（防同步阻塞脚本回流） */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const VERSION = fs.readFileSync(path.join(ROOT, 'VERSION'), 'utf8').trim();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  OK  ' + m); } else { fail++; console.log('  XX  ' + m); } };

console.log('=== v1170 首屏加载性能瘦身与 27 岛同规格守卫 ===');

const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
ok(idx.includes(`<script defer src="vocab_all.js?v=${VERSION}"></script>`),
  `① index.html 已延迟加载 302KB 词库 vocab_all.js?v=${VERSION}（消除首屏同步阻塞）`);

const DEFER_7 = [
  'hansen_spell_practice.js',
  'hansen_boss_anim.js',
  'hansen_gacha.js',
  'hansen_land_cards.js',
  'hansen_boss_theme.js',
  'hansen_weapon_fx.js',
  'hansen_wrong_overview.js'
];
const islands = fs.readdirSync(ROOT).filter(f => /^island_[a-z0-9_]+\.html$/.test(f)).sort();
ok(islands.length === 27, `② 27 座岛屿完整（实际 ${islands.length}）`);

const bad = [];
for (const f of ['template.html', 'land_template.html', ...islands]) {
  const html = fs.readFileSync(path.join(ROOT, f), 'utf8');
  for (const sc of DEFER_7) {
    if (!html.includes(`<script defer src="${sc}?v=${VERSION}"></script>`)) {
      bad.push(`${f}:${sc}`);
    }
  }
}
ok(bad.length === 0, `② 模板与全部 27 岛已统一延迟加载 7 支非首屏重型脚本（合计释放 235.8KB/岛阻塞解析）` + (bad.length ? '（漏：' + bad.slice(0, 6).join(', ') + '）' : ''));

const refSet = Array.from(fs.readFileSync(path.join(ROOT, 'island_animal.html'), 'utf8').matchAll(/<script[^>]+src="([^"]+)"/g), m => m[1]).sort();
const diffs = islands.filter(f => {
  const cur = Array.from(fs.readFileSync(path.join(ROOT, f), 'utf8').matchAll(/<script[^>]+src="([^"]+)"/g), m => m[1]).sort();
  return cur.length !== refSet.length || cur.some((v, i) => v !== refSet[i]);
});
ok(diffs.length === 0, `③ 全部 27 座岛脚本清单 100% 一致（共 ${refSet.length} 支，差异=${diffs.length}）`);

console.log(`\n结果: ${pass} 通过 / ${fail} 失败`);
process.exit(fail === 0 ? 0 : 1);
