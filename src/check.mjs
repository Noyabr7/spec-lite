#!/usr/bin/env node
// spec-lite lint: спека должна быть проверяемой насквозь.
// exit 0 — чисто, 1 — есть ошибки, 2 — файл не читается.
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseSpec, scriptOf } from './lib.mjs';

const file = process.argv[2];
if (!file) {
  console.error('usage: node check.mjs <spec.md>');
  process.exit(2);
}

let spec;
try {
  spec = parseSpec(file);
} catch (e) {
  console.error(`не читается спека: ${e.message}`);
  process.exit(2);
}

const findings = [];
const err = (msg) => findings.push({ level: 'error', msg });
const warn = (msg) => findings.push({ level: 'warn', msg });

// --- шапка ---------------------------------------------------------------
const slug = spec.meta.slug || '';
if (!slug) err('нет `slug:` в шапке');
else if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) err(`slug «${slug}»: только латиница, цифры и дефис`);

const goal = spec.meta.goal || '';
if (!goal) err('нет `goal:` — одной фразой, зачем это и как увидеть результат');
else if (goal.length > 200) warn(`goal ${goal.length} символов — сократи до 200`);

// --- уникальность ID -----------------------------------------------------
const seen = new Map();
for (const item of [...spec.requirements, ...spec.criteria, ...spec.tasks]) {
  if (seen.has(item.id)) err(`${item.id} повторяется (строки ${seen.get(item.id)} и ${item.line})`);
  else seen.set(item.id, item.line);
}

if (!spec.requirements.length) err('нет ни одного FR — это не спека, а задача');
if (!spec.criteria.length) err('нет ни одного SC — доказать нечем');
if (!spec.tasks.length) warn('нет задач T — непонятно, как собирать');

// --- критерии должны запускаться ----------------------------------------
function pathExists(p, specFile) {
  const base = dirname(resolve(specFile));
  const candidates = [resolve(process.cwd(), p), base, resolve(base, '..'), resolve(base, '..', '..'), resolve(base, '..', '..', '..')];
  return candidates.some((c) => existsSync(resolve(c, p)));
}

for (const c of spec.criteria) {
  if (!c.cmd) {
    err(`${c.id}: нет строки \`cmd:\` — критерий без команды нечем проверить`);
  } else {
    const script = scriptOf(c.cmd);
    if (script && !pathExists(script, file)) err(`${c.id}: скрипт не найден — ${script}`);
  }
  const measurable = /\d/.test(c.text) || c.contains.length || c.maxMs || c.stable;
  if (!measurable) warn(`${c.id}: ни числа, ни contains/max-ms/stable — чем отличается «выполнено» от «не выполнено»?`);
}

// --- трассировка задач ---------------------------------------------------
const frIds = new Set(spec.requirements.map((r) => r.id));
const cited = new Set();
for (const t of spec.tasks) {
  if (!t.refs.length) {
    warn(`${t.id}: не указан FR — пиши \`${t.id} [FR-001]: ...\``);
    continue;
  }
  for (const r of t.refs) {
    if (!/^FR-\d+$/.test(r)) warn(`${t.id}: непонятная ссылка «${r}» — ожидается FR-00x`);
    else if (!frIds.has(r)) err(`${t.id}: ссылка на несуществующее требование ${r}`);
    else cited.add(r);
  }
}
for (const r of spec.requirements) {
  if (!cited.has(r.id)) warn(`${r.id}: ни одна задача его не закрывает`);
}

// --- размытые формулировки ----------------------------------------------
const VAGUE = [
  [/TODO|TBD|FIXME/, 'незакрытый маркер'],
  [/и т\.?\s?д\.|и так далее/i, '«и т.д.» — перечисли явно'],
  [/при необходимости|по возможности/i, 'условие «при необходимости» не проверяемо'],
  [/разумн|адекватн|удобн|красив/i, 'оценочное слово без числа'],
];
spec.raw.split(/\r?\n/).forEach((line, i) => {
  for (const [re, why] of VAGUE) {
    if (re.test(line)) warn(`строка ${i + 1}: ${why} — «${line.trim().slice(0, 70)}»`);
  }
});

// --- противоречия между требованиями ------------------------------------
const NEG = /запрещ|не должн|нельзя|недопустим|не разреш|отклон/i;
const POS = /разреш|допуска|разрешен|можно|принима/i;
const stems = (s) => new Set((s.toLowerCase().match(/[a-zа-яё]{4,}/gi) || []).map((w) => w.slice(0, 4)));
const nums = (s) => new Set(s.match(/\d+(?:[.,]\d+)?/g) || []);

const R = spec.requirements;
for (let i = 0; i < R.length; i++) {
  for (let j = i + 1; j < R.length; j++) {
    const a = R[i];
    const b = R[j];
    const opposite = (NEG.test(a.text) && POS.test(b.text)) || (POS.test(a.text) && NEG.test(b.text));
    if (!opposite) continue;
    const sa = stems(a.text);
    const sb = stems(b.text);
    const shared = [...sa].filter((s) => sb.has(s));
    const commonNums = [...nums(a.text)].filter((n) => nums(b.text).has(n));
    if (shared.length >= 2 || (shared.length >= 1 && commonNums.length >= 1)) {
      warn(`возможное противоречие: ${a.id} «${a.text.slice(0, 55)}» ↔ ${b.id} «${b.text.slice(0, 55)}»`);
    }
  }
}

// --- вывод ---------------------------------------------------------------
const errors = findings.filter((f) => f.level === 'error');
const warns = findings.filter((f) => f.level === 'warn');

for (const f of [...errors, ...warns]) {
  console.log(`${f.level === 'error' ? 'ОШИБКА' : '  совет'}  ${f.msg}`);
}

const counts = `${spec.requirements.length} FR, ${spec.criteria.length} SC, ${spec.tasks.length} T`;
console.log(errors.length
  ? `\n${counts}: ${errors.length} ошибок, ${warns.length} замечаний — спека не готова`
  : `\n${counts}: ${warns.length} замечаний — можно строить`);

process.exit(errors.length ? 1 : 0);
