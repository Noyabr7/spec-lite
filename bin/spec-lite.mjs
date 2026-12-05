#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const src = join(root, 'src');

const HELP = `spec-lite — требования и доказательства без бухгалтерии

  spec-lite init <slug>        создать specs/<slug>/spec.md из шаблона
  spec-lite check <spec.md>    линтер: ID, cmd у каждого SC, противоречия
  spec-lite verify <spec.md>   выполнить критерии, записать evidence-<slug>.json
  spec-lite selftest           проверить сам инструмент на фикстурах
  spec-lite help

Критерий — это команда, а не обещание:
  SC-002: чистая фикстура проходит
    cmd: node scripts/thing.mjs fixtures/clean.json
    exit: 0
    contains: блокирующих: 0
    max-ms: 2000
    stable: yes

"Готово" — только когда evidence-<slug>.json содержит pass: true.`;

const [cmd, ...rest] = process.argv.slice(2);

function run(script, argv) {
  const r = spawnSync(process.execPath, [join(src, script), ...argv], { stdio: 'inherit' });
  if (r.error) {
    console.error(r.error.message);
    process.exit(2);
  }
  process.exit(r.status ?? 2);
}

function init(slug) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    console.error('slug: латиница в нижнем регистре, цифры и дефис');
    process.exit(2);
  }
  const dir = resolve(process.cwd(), 'specs', slug);
  const file = join(dir, 'spec.md');
  if (existsSync(file)) {
    console.error('уже существует: ' + file);
    process.exit(2);
  }
  const body = readFileSync(join(root, 'template.md'), 'utf8')
    .replace('slug: my-task', 'slug: ' + slug)
    .replace('# <Что делает и для кого>', '# ' + slug + ': <что делает и для кого>');
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, body, 'utf8');
  console.log('спека: ' + file);
  console.log('дальше: заполнить требования и критерии, затем spec-lite check specs/' + slug + '/spec.md');
}

switch (cmd) {
  case 'init':
  case 'new':
    if (!rest[0]) {
      console.error('нужен slug: spec-lite init catalog-validate');
      process.exit(2);
    }
    init(rest[0]);
    break;
  case 'check':
    run('check.mjs', rest);
    break;
  case 'verify':
    run('verify.mjs', rest);
    break;
  case 'selftest':
    run('selftest.mjs', rest);
    break;
  case undefined:
  case 'help':
  case '-h':
  case '--help':
    console.log(HELP);
    break;
  default:
    console.error('неизвестная команда: ' + cmd);
    console.error('spec-lite help');
    process.exit(2);
}
