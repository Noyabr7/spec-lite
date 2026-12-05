#!/usr/bin/env node
// Тесты самого spec-lite: гоняет check и verify по фикстурам.
// exit 0 — все ожидания совпали, 1 — расхождение.
import { spawnSync } from 'node:child_process';
import { readdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(here, '..');
const ex = (f) => join(dir, 'examples', f);
const run = (script, args) => {
  const r = spawnSync(process.execPath, [join(here, script), ...args], { encoding: 'utf8', cwd: dir });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
};

const cases = [];
const expect = (name, fn) => {
  try {
    const why = fn();
    cases.push({ name, ok: !why, why: why || '' });
  } catch (e) {
    cases.push({ name, ok: false, why: e.message });
  }
};
const need = (cond, msg) => (cond ? '' : msg);

expect('чистая спека: check = 0', () => {
  const r = run('check.mjs', [ex('good.md')]);
  return need(r.code === 0, `код ${r.code}\n${r.out}`);
});

expect('противоречие поймано', () => {
  const r = run('check.mjs', [ex('contradiction.md')]);
  return need(r.code === 0 && /противоречие/.test(r.out), `код ${r.code}, вывод без предупреждения:\n${r.out}`);
});

expect('битая спека: check = 1 и названы ID', () => {
  const r = run('check.mjs', [ex('bad.md')]);
  const want = ['FR-001 повторяется', 'SC-001: нет строки', 'SC-002: скрипт не найден', 'T002: ссылка на несуществующее требование FR-009'];
  const missing = want.filter((w) => !r.out.includes(w));
  return need(r.code === 1 && !missing.length, `код ${r.code}, нет строк: ${missing.join('; ')}\n${r.out}`);
});

expect('verify: успех = 0 и есть evidence', () => {
  const out = join(dir, 'evidence-selftest.json');
  if (existsSync(out)) rmSync(out);
  const r = run('verify.mjs', [ex('good.md'), '--out', out]);
  return need(r.code === 0 && existsSync(out), `код ${r.code}\n${r.out}`);
});

expect('verify: провал = 1 с причиной', () => {
  const r = run('verify.mjs', [ex('fail.md'), '--out', join(dir, 'evidence-fail.json')]);
  return need(r.code === 1 && /код 0, ожидался 3/.test(r.out), `код ${r.code}\n${r.out}`);
});

let bad = 0;
for (const c of cases) {
  console.log(`${c.ok ? ' ok ' : 'FAIL'} ${c.name}${c.ok ? '' : `\n      ${c.why}`}`);
  if (!c.ok) bad++;
}
for (const f of readdirSync(dir)) {
  if (/^evidence-(selftest|fail)\.json$/.test(f)) rmSync(join(dir, f));
}
console.log(`\n${cases.length - bad}/${cases.length} проверок spec-lite пройдено`);
process.exit(bad ? 1 : 0);
