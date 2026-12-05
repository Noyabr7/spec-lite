#!/usr/bin/env node
// spec-lite verify: прогнать каждый SC командой и записать доказательства.
// exit 0 — все критерии выполнены, 1 — хоть один нет, 2 — спека не читается.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseSpec } from './lib.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
if (!file) {
  console.error('usage: node verify.mjs <spec.md> [--out evidence.json] [--only SC-001] [--timeout 180]');
  process.exit(2);
}

let spec;
try {
  spec = parseSpec(file);
} catch (e) {
  console.error(`не читается спека: ${e.message}`);
  process.exit(2);
}

const outFile = resolve(opt('out', `evidence-${spec.meta.slug || 'spec'}.json`));
const only = opt('only', null);
const timeout = Number.parseInt(opt('timeout', '180'), 10) * 1000;

const criteria = only ? spec.criteria.filter((c) => c.id === only) : spec.criteria;
if (!criteria.length) {
  console.error(only ? `критерий ${only} не найден` : 'в спеке нет критериев SC');
  process.exit(2);
}

const sha = (s) => createHash('sha256').update(s).digest('hex').slice(0, 12);

function run(cmd) {
  const t0 = Date.now();
  const r = spawnSync(cmd, {
    shell: true, encoding: 'utf8', timeout, windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
  });
  return {
    ok: !r.error,
    error: r.error ? r.error.message : null,
    code: r.status,
    ms: Date.now() - t0,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
  };
}

const evidence = [];
for (const c of criteria) {
  if (!c.cmd) {
    evidence.push({ id: c.id, cmd: null, pass: false, reason: 'нет cmd' });
    continue;
  }

  const first = run(c.cmd);
  const both = `${first.stdout}\n${first.stderr}`;
  const reasons = [];

  if (!first.ok) reasons.push(`не запустилось: ${first.error}`);
  if (first.code !== c.exit) reasons.push(`код ${first.code}, ожидался ${c.exit}`);
  for (const needle of c.contains) {
    if (!both.includes(needle)) reasons.push(`в выводе нет «${needle}»`);
  }
  if (c.maxMs && first.ms > c.maxMs) reasons.push(`${first.ms} мс > ${c.maxMs} мс`);

  let runCount = 1;
  let hash = sha(first.stdout);
  if (c.stable && first.ok && first.code === c.exit && !reasons.length) {
    const second = run(c.cmd);
    runCount = 2;
    const h2 = sha(second.stdout);
    if (h2 !== hash) reasons.push(`повтор дал другой вывод (${hash} ≠ ${h2})`);
    hash = `${hash}/${h2}`;
  }

  evidence.push({
    id: c.id,
    cmd: c.cmd,
    expectedExit: c.exit,
    exit: first.code,
    ms: first.ms,
    runs: runCount,
    stdoutHash: hash,
    stdoutTail: first.stdout.trim().split(/\r?\n/).slice(-3).join(' | ').slice(0, 200),
    pass: reasons.length === 0,
    reason: reasons.join('; ') || null,
  });

  const mark = reasons.length ? 'FAIL' : ' ok ';
  console.log(`${mark} ${c.id}  ${c.text.slice(0, 60)}  (${first.ms} мс)`);
  if (reasons.length) console.log(`      ${reasons.join('; ')}`);
}

const pass = evidence.every((e) => e.pass && e.cmd);
writeFileSync(outFile, JSON.stringify({
  spec: resolve(file),
  slug: spec.meta.slug || null,
  goal: spec.meta.goal || null,
  checkedAt: new Date().toISOString(),
  node: process.version,
  cwd: process.cwd(),
  pass,
  criteria: evidence,
}, null, 2), 'utf8');

const failed = evidence.filter((e) => !e.pass || !e.cmd).length;
console.log(`\n${evidence.length - failed}/${evidence.length} выполнено · доказательства: ${outFile}`);
process.exit(pass ? 0 : 1);
