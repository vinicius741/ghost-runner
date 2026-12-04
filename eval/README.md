# Edit-task eval

Measures whether a weak model (default: `haiku`) can make real edits in this repo. It exists to compare two git refs, for example before and after a docs/comments cleanup. Not part of CI.

Each task gives the model a short feature request and nothing else. Grading never reads the model's wording: after the model finishes, a hidden test from `hidden-tests/` is copied into the worktree and run against its edits.

```bash
# 12 runs per task against a ref; results go to --out as JSON
node eval/run.mjs --ref=<git-ref> --label=before --reps=12 --model=haiku --out=/tmp/before.json

# prove every hidden test is passable (applies eval/solutions/<task>.patch, no model call).
# The patches were written against e53ca92 and only apply cleanly to that commit.
node eval/run.mjs --ref=e53ca92 --label=check --reps=1 --solutions="$PWD/eval/solutions"
```

How it stays fair:

- every run gets a fresh detached worktree of the ref, with `eval/` deleted from it so the tests cannot be read;
- the model runs with `--setting-sources project`, so only the repo's own `CLAUDE.md` and `AGENTS.md` shape its behaviour;
- tools are limited to Read, Edit, Write, Glob, Grep and a few Bash commands.

Reported per task: full passes (every subtest passed) and the mean subtest score. Full passes is the number to trust: several tasks already pass most subtests with no change at all.

Limits: one weak model, 9 small tasks, and most of them are already saturated at baseline, so only a large effect on the two tasks that fail sometimes can show up. `status-badge` is partly a static check (class names), the rest are behavioural.
