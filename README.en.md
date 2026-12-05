# Spec-lite

**English** · [Русский](README.md)

Requirements and evidence for tasks where the result matters, not the report.

One spec file instead of four documents. Every criterion is a command. "Done" is proven by an `evidence-<slug>.json` file, not by a sentence in a chat.

## Why not Spec Kit

The same task (exporting an Avito feed) was run on Spec Kit 1.4.8 and on spec-lite:

| | Spec Kit | spec-lite |
|---|---|---|
| tokens | 14,617 | **8,439** |
| documents | 178 lines in 4 files | 44 lines in one |
| criteria with a runnable command | 0 | 5 of 5 |
| proof | prose in a report | `evidence.json` |
| product | the feed | the same feed, byte for byte |

Spec Kit is strong where it gives a team a constitution and a plan. For a single performer that is dead weight: it produces a description of the check instead of the check, which is where the "illusion of work" comes from.

## Install

```bash
cd %USERPROFILE%\spec-lite
npm link          # gives you the spec-lite command
```

Node 22 or newer, no dependencies.

## How it works

```bash
spec-lite init feed-export          # specs/feed-export/spec.md from the template
# fill in requirements and criteria
spec-lite check specs/feed-export/spec.md
spec-lite verify specs/feed-export/spec.md
```

`check` lints the spec and runs nothing:

- slug, goal, unique `FR-`/`SC-`/`T-` IDs;
- every `SC-` must have a `cmd:`, and the script in that command must exist;
- a criterion must be measurable: `exit:`, `contains:`, `max-ms:` or `stable:`;
- every task `T-` points at a requirement that exists;
- catches vague words ("convenient", "reasonable", "as needed");
- catches contradictions: two requirements about the same thing where one forbids and the other allows it.

`verify` runs the commands and writes the evidence:

```json
{
  "slug": "feed-export",
  "pass": true,
  "criteria": [
    { "id": "SC-001", "cmd": "node scripts/feed-export.mjs ...", "exit": 1,
      "ms": 88, "runs": 1, "stdoutHash": "…", "pass": true }
  ]
}
```

Exit codes: `0` — everything matched, `1` — something failed, `2` — the spec or a file could not be read.

## Criterion format

```
- SC-003: a repeated run produces the same file
  cmd: node scripts/feed-export.mjs fixtures/catalog.json feed.xml
  exit: 0
  contains: Товаров: 10
  max-ms: 2000
  stable: yes
```

`stable: yes` runs the command twice and compares the hash of the output, which catches non-deterministic reports and key ordering.

## What's inside

```
bin/spec-lite.mjs   commands
src/lib.mjs         spec parser
src/check.mjs       linter
src/verify.mjs      run and evidence
src/selftest.mjs    checks the tool against fixtures
examples/           good, contradictory, broken and lying specs
template.md         template
```

## Checking itself

```bash
npm test          # unit tests and end-to-end scenarios
npm run selftest  # 5 fixtures: clean, contradiction, errors, failure
```

## Limits

- Not for editing text, styles or one-line changes: the linter costs more than the work.
- Not a replacement for review: it checks that the criteria ran, not that they are right.
- The spec is written by hand. The Spec Kit format (`## Requirements`, `- **FR-001**:`) is deliberately not parsed, so that two dialects never have to be maintained.
