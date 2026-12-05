// spec-lite: разбор одного файла спеки. Без зависимостей.
import { readFileSync } from 'node:fs';

const SECTIONS = [
  ['req', /требован|requirement/i],
  ['crit', /критери|criteri/i],
  ['task', /задач|task/i],
];

export function parseSpec(file) {
  const raw = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/);
  const spec = { file, meta: {}, requirements: [], criteria: [], tasks: [], raw };
  let section = 'meta';
  let cur = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const ln = i + 1;

    // H1 — название, шапка с slug/goal идёт сразу под ним.
    const h1 = /^#\s+(.*)$/.exec(line);
    if (h1) {
      spec.meta.title = h1[1].trim();
      section = 'meta';
      cur = null;
      continue;
    }

    const h = /^#{2,6}\s+(.*)$/.exec(line);
    if (h) {
      const found = SECTIONS.find(([, re]) => re.test(h[1]));
      section = found ? found[0] : 'other';
      cur = null;
      continue;
    }

    if (section === 'meta') {
      const m = /^([A-Za-z][\w-]*)\s*:\s*(.+)$/.exec(line);
      if (m) spec.meta[m[1].toLowerCase()] = m[2].trim();
      continue;
    }

    if (section === 'req') {
      const m = /^\s*[-*]\s*(FR-\d+)\s*:\s*(.+)$/.exec(line);
      if (m) {
        cur = { id: m[1], text: m[2].trim(), line: ln };
        spec.requirements.push(cur);
      }
      continue;
    }

    if (section === 'task') {
      const m = /^\s*[-*]\s*(T\d+)\s*(?:\[([^\]]*)\])?\s*:?\s*(.*)$/.exec(line);
      if (m) {
        const refs = (m[2] || '').split(/[,\s]+/).filter(Boolean);
        cur = { id: m[1], refs, text: m[3].trim(), line: ln };
        spec.tasks.push(cur);
      }
      continue;
    }

    if (section === 'crit') {
      const m = /^\s*[-*]\s*(SC-\d+)\s*:\s*(.+)$/.exec(line);
      if (m) {
        cur = {
          id: m[1], text: m[2].trim(), line: ln,
          cmd: null, exit: 0, contains: [], stable: false, maxMs: null,
        };
        spec.criteria.push(cur);
        continue;
      }
      const p = /^\s{2,}([A-Za-z][\w-]*)\s*:\s*(.*)$/.exec(line);
      if (p && cur) {
        const k = p[1].toLowerCase();
        const v = p[2].trim();
        if (k === 'cmd') cur.cmd = v;
        else if (k === 'exit') cur.exit = Number.parseInt(v, 10);
        else if (k === 'contains') cur.contains.push(v);
        else if (k === 'stable') cur.stable = /^(yes|true|да|1)$/i.test(v);
        else if (k === 'max-ms') cur.maxMs = Number.parseInt(v, 10);
      }
      continue;
    }
  }
  return spec;
}

// Скрипт, который запускает команда: первый не-флаговый токен после интерпретатора.
// Остальные аргументы могут не существовать намеренно (тест «файла нет»).
const INTERPRETERS = /^(node|python|python3|py|pwsh|powershell|bash|sh|deno|bun)$/i;

export function scriptOf(cmd) {
  const tokens = cmd
    .replace(/["']/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  for (let i = 0; i < tokens.length; i++) {
    if (!INTERPRETERS.test(tokens[i].replace(/\.exe$/i, ''))) continue;
    const next = tokens[i + 1];
    if (!next || next.startsWith('-') || next.startsWith('$')) return null;
    return next;
  }
  return null;
}
