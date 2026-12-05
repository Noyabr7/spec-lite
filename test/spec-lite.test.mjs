import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseSpec, scriptOf } from '../src/lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(root, 'bin', 'spec-lite.mjs');
const ex = (f) => join(root, 'examples', f);

const spec = (body) => {
  const dir = mkdtempSync(join(tmpdir(), 'spec-lite-'));
  const file = join(dir, 'spec.md');
  writeFileSync(file, body, 'utf8');
  return { dir, file };
};

test('parseSpec читает шапку, требования, критерии и задачи', () => {
  const s = parseSpec(ex('good.md'));
  assert.equal(s.meta.slug, 'selfcheck');
  assert.equal(s.requirements.length, 4);
  assert.equal(s.criteria.length, 2);
  assert.equal(s.tasks.length, 2);
  assert.equal(s.criteria[0].cmd, 'node --version');
  assert.equal(s.criteria[0].maxMs, 5000);
  assert.equal(s.criteria[1].stable, true);
  assert.deepEqual(s.tasks[0].refs, ['FR-001', 'FR-002', 'FR-003']);
});

test('scriptOf берёт скрипт, а не флаг и не аргумент', () => {
  assert.equal(scriptOf('node scripts/thing.mjs fixtures/broken.json'), 'scripts/thing.mjs');
  assert.equal(scriptOf('node --test tests/'), null);
  assert.equal(scriptOf('py -3 scripts/tool.py'), null);
  assert.equal(scriptOf('npx spec-lite check x.md'), null);
});

test('check: хорошая спека — код 0', () => {
  const r = spawnSync(process.execPath, [cli, 'check', ex('good.md')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /4 FR, 2 SC, 2 T/);
});

test('check: противоречие ловится, но не как ошибка', () => {
  const r = spawnSync(process.execPath, [cli, 'check', ex('contradiction.md')], { encoding: 'utf8' });
  assert.match(r.stdout + r.stderr, /противореч/i);
  assert.equal(r.status, 0, 'предупреждение не должно валить линтер');
});

test('check: битая спека — код 1 и номера ID', () => {
  const r = spawnSync(process.execPath, [cli, 'check', ex('bad.md')], { encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /FR-001/);
});

test('init создаёт спеку из шаблона и не перезаписывает', () => {
  const { dir } = spec('');
  const a = spawnSync(process.execPath, [cli, 'init', 'demo-task'], { cwd: dir, encoding: 'utf8' });
  assert.equal(a.status, 0, a.stdout + a.stderr);
  const file = join(dir, 'specs', 'demo-task', 'spec.md');
  assert.ok(existsSync(file));
  assert.match(readFileSync(file, 'utf8'), /slug: demo-task/);

  const b = spawnSync(process.execPath, [cli, 'init', 'demo-task'], { cwd: dir, encoding: 'utf8' });
  assert.equal(b.status, 2, 'повторный init должен отказать');
});

test('verify: провальный критерий даёт pass:false и код 1', () => {
  const { file } = spec(`# Тест

slug: failing
goal: verify не верит на слово

## Требования

- FR-001: команда возвращает 3

## Критерии

- SC-001: но обещано 3, а node отдаёт 0
  cmd: node -e "process.exit(0)"
  exit: 3

## Задачи

- T001 [FR-001]: ничего
`);
  const r = spawnSync(process.execPath, [cli, 'verify', file], { encoding: 'utf8' });
  assert.equal(r.status, 1, r.stdout + r.stderr);
});

test('verify: успех пишет evidence с pass:true', () => {
  const { dir, file } = spec(`# Тест

slug: passing
goal: evidence появляется только при совпадении

## Требования

- FR-001: node печатает версию

## Критерии

- SC-001: версия печатается
  cmd: node --version
  exit: 0
  contains: v
  max-ms: 5000

## Задачи

- T001 [FR-001]: ничего
`);
  const out = join(dir, 'evidence.json');
  const r = spawnSync(process.execPath, [cli, 'verify', file, '--out', out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const ev = JSON.parse(readFileSync(out, 'utf8'));
  assert.equal(ev.pass, true);
  assert.equal(ev.criteria[0].id, 'SC-001');
});
