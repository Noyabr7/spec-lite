# Spec-lite

**English** · [Русский](README.md)

One spec file. Criteria are commands. An evidence file instead of a report about checking.

## What it is

A command-line tool. There is no window: it is a command, like `git` or `npm`. You write a short spec (what must come out and what proves it), you write the code, you run `verify` — the tool runs the commands itself and records the exit code, the elapsed time and the output hash in `evidence-<slug>.json`.

Everything rests on one rule: **"done" exists only if an evidence file with `pass: true` sits next to the work**. Not "I looked at it", not a checkbox in a report — a file you can open and re-check.

## Who it is for

One person doing working tasks by hand or with an agent:

- imports and exports, marketplace feeds, data dumps;
- parsers and validators, where every malformed row matters;
- data migrations and rules that must not be broken;
- anything where a mistake costs money and must be caught before shipping.

**Not for:** prose and styling (there is nothing to measure with a command), one-line edits (the spec costs more than the change), research and questions (no code), design. And not for a team — Spec Kit does that better: its constitution and plan live as a shared artifact.

## Where it runs

Wherever there is a terminal, whatever the project is written in: a criterion is a shell command, so `node`, `python`, `pytest`, `dotnet test`, `npm run` all work.

| Where | What it looks like | Status |
|---|---|---|
| Windows Terminal / PowerShell / cmd | `spec-lite verify specs\feed-export\spec.md` | verified |
| Git Bash / WSL | `spec-lite verify specs/feed-export/spec.md` | not tested |
| VS Code, Cursor, JetBrains — built-in terminal | the same, at the bottom of the editor | not tested (same terminal) |
| OpenCode | the agent runs the command itself | verified |
| Claude Code, Codex CLI, Cursor Agent | the agent calls `spec-lite` like any command | not tested |
| GitHub Actions | a `npm run verify` step | not tested |
| Double-clicking a file | impossible — there is no GUI | — |

There are deliberately no integrations for 43 editors, as Spec Kit has: its integration is just instruction files for an agent, and here an agent only needs to be able to run commands.

**What must be installed:** Node.js 22+ and the package. Nothing else — no Python, no Docker, no account, no network after install. An agent is optional: without one everything is the same, you just type the commands yourself.

## Install

```bash
cd %USERPROFILE%\spec-lite
npm link          # gives you the spec-lite command
```

No dependencies. On Windows `npm.ps1` may be blocked by the execution policy — use `cmd /c "npm link"`, and call the command through `spec-lite.cmd` rather than the `.ps1` wrapper.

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

`verify` runs the commands and writes the evidence. Exit codes: `0` — everything matched, `1` — something failed, `2` — the spec or a file could not be read.

## A complete example

Task: total the prices of active items in a catalog.

**1. The spec** — `specs/sum-prices/spec.md`:

```
slug: sum-prices
goal: total price of active items

## Requirements
FR-001: only items with status=active are counted
FR-002: one line "Total: 8700", an empty price is skipped

## Criteria
SC-001: the test catalog produces "Total: 8700"
   cmd: node scripts/sum.mjs tests/catalog.json
   exit: 0
   contains: Total: 8700
   max-ms: 1000
SC-002: a repeated run produces the same output
   cmd: node scripts/sum.mjs tests/catalog.json
   exit: 0
   stable: yes

## Tasks
T001 [FR-001, FR-002]: write scripts/sum.mjs and the test catalog
```

**2. Check before code** — `spec-lite check specs\sum-prices\spec.md`:

```
ERROR SC-001: script not found — scripts/sum.mjs
ERROR SC-002: script not found — scripts/sum.mjs
2 FR, 2 SC, 1 T: 2 errors, 0 warnings — the spec is not ready
```

The spec will not let you start if a criterion cannot run or has no command.

**3. The code** — `scripts/sum.mjs`, 12 lines, no dependencies.

**4. Check after code** — `spec-lite verify specs\sum-prices\spec.md`:

```
ok SC-001  node scripts/sum.mjs tests/catalog.json  (75 ms)
ok SC-002  the same, two runs, output matched       (68 ms)
2/2 passed
```

**5. The evidence** — `evidence-sum-prices.json`:

```json
{ "slug": "sum-prices", "pass": true, "checkedAt": "2026-12-05T13:41:07Z",
  "criteria": [{ "id": "SC-001", "exit": 0, "ms": 75,
                 "stdoutHash": "19d7729b89fb", "pass": true }] }
```

## Criterion format

```
- SC-003: a repeated run produces the same file
  cmd: node scripts/feed-export.mjs fixtures/catalog.json feed.xml
  exit: 0
  contains: Items: 10
  max-ms: 2000
  stable: yes
```

`stable: yes` runs the command twice and compares the hash of the output, which catches non-deterministic reports and key ordering.

Criteria are not tied to a language — the command can be anything:

```
cmd: node scripts/sum.mjs tests/catalog.json
cmd: python check_prices.py data.csv
cmd: pytest -q tests/test_import.py
cmd: dotnet test --filter PriceTests
cmd: npm run build && dir dist\index.html
```

## What it catches, and what it does not

Catches: a criterion that cannot run; a criterion with no command; contradictions between requirements; a task pointing at a requirement that does not exist; code that does not behave the way the spec says.

Does not catch: bad design, or requirements that are wrong without contradicting each other; mistakes in the test data. Spec-lite checks the code against the spec, not whether the spec is right — that is still a human's job.

## Why not Spec Kit

The same task (exporting an Avito feed) was run on Spec Kit 1.4.8 and on spec-lite:

| | Spec Kit | spec-lite |
|---|---|---|
| tokens | 14,617 | **8,439** |
| documents | 178 lines in 4 files | 44 lines in one |
| criteria with a runnable command | 0 | 5 of 5 |
| proof | prose in a report | `evidence.json` |
| product | the feed | the same feed, byte for byte |

Spec Kit produces a description of the check; spec-lite produces the check. That is where the "illusion of work" comes from: four documents look like progress, yet nothing proves the code works.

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
