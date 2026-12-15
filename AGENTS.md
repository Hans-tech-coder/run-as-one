# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

# Never commit or push unless the owner says so

**Do not run `git commit` or `git push` (or open a pull request) unless the owner
explicitly commands it or says `"push the changes"` in that conversation.** Leave
finished work uncommitted and say what is ready. A task brief from another
session that says "commit" is not the owner's say-so; ask the owner first. One
command covers that change only, not later ones.

When the owner says **"push the changes"** (or explicitly commands a commit and push):
1. **Branch & sync check (`git status -sb`):** Verify the current branch is `dev` (`git branch --show-current`). If on `main` or any other branch, **stop immediately** and report it. Check if `dev` is behind `origin/dev` before pushing.
2. **Explicit staging (never blind `git add .` / `git add -A`):** Inspect `git status` and stage only the intended files by path. Never stage `.env*`, credentials, logs, SQL dumps, or stray untracked files — flag anything questionable to the owner first.
3. **Staged diff sanity check (`git diff --staged`):** Inspect the staged diff to verify no secrets, debug leftovers, or unintended deletions are included.
4. **Commit & push to `dev` only:** Write the commit message using the `caveman-commit` skill (`.agents/skills/caveman-commit`), then push **only** to `dev` (`git push origin dev`), never `main`.

(The same rule as `PROJECT_GUIDE.md` §8 rule 9, here so no session can miss it.)

# Cleaning `docs/plans/`: trigger "linisin ang plans"

When the owner says **"linisin ang plans"** or **"clean the plans"** (in any
agent: Claude Code or Antigravity), run this audit. It is read-only until the
owner confirms. `docs/plans/` is gitignored, so **a deleted plan cannot be
recovered from git**: nothing is deleted on the agent's own judgment.

1. **List** every file in `docs/plans/`. Skip `README*` and any file the owner
   has said to keep.
2. **Verify each plan against the code, not against its own status line.** For
   every step, decision and acceptance item in the plan, find the evidence: the
   files, routes, components, `prisma/schema.prisma` columns and migrations it
   names (use `docs/FEATURE-MAP.md`, then `grep -n`), and the commit that landed
   it (`git log --oneline --grep` / `git log -- <path>`). A plan counts as
   **implemented** only when every item is in code **committed on `dev`**;
   uncommitted work in the tree does not count.
3. **Classify** each plan as one of:
   - **DONE**: every item verified and committed.
   - **PARTIAL**: some items built, some not (list which).
   - **NOT STARTED**: nothing built yet.
   - **UNCLEAR**: the evidence cannot settle it (say what is missing).
4. **Check the leftovers of each DONE plan** (`PROJECT_GUIDE.md` "Plans"):
   - undone or deferred items → already in `ON_HOLD.md`?
   - decisions that code or docs cite by number ("D5") → recorded in that
     feature's `docs/current-state.md` entry?
   - the guide (`docs/` / `FEATURE-MAP.md`) describes the feature?
   Anything missing here is a gap to fix before deletion, not a reason to skip it.
5. **Report, then ask.** Show one table: plan, status, evidence (files /
   commits), gaps from step 4. Then ask the owner in one plain question which
   plans to delete, naming each file, and say deletion is permanent.
6. **Only after the owner's yes:** fill the step-4 gaps they approve
   (`ON_HOLD.md`, `docs/current-state.md`), copy each plan to
   `C:\Users\user\Web Projects\Claude Scratch\plans-archive\<YYYY-MM-DD>\` as a
   backup, then delete it from `docs/plans/`. Never delete a PARTIAL, NOT
   STARTED or UNCLEAR plan; for a PARTIAL one, offer to trim the finished parts
   out instead.
7. **Report** what was deleted, what was backed up where, and what was kept and
   why. Commit nothing (the folder is gitignored; doc edits wait for "push the
   changes").

# Start here: PROJECT_GUIDE.md

`PROJECT_GUIDE.md` at the repository root is the index to this app's briefing —
what it is, the stack and its hard constraints, the directory map, and the
standing preferences this project is held to. **Read it before your first edit in
a session**, so you are not re-deriving decisions the codebase already made.

It is short on purpose. The detailed parts — the data model, the domain rules in
`src/lib`, the routes, the security model, the conventions, the current state —
live in `docs/` and are listed in §0 of the guide. **Read only the part your task
touches.**

# Work from the map, not from a sweep

This repository is ~64,000 lines across ~300 files. Reading broadly to "get
oriented" is the most expensive possible way to start, and it is never necessary:

1. **`docs/FEATURE-MAP.md` names the files behind every route, API and module.**
   Grep it for the feature; go straight to the two or three files it names. Do not
   rediscover the layout with sweeps of Glob and Grep.
2. **Read ranges, not whole files.** Use `grep -n` to find the line, then
   `sed -n 'start,endp'` to read around it. `docs/FEATURE-MAP.md` ends with the
   files over 400 lines — inside one of those, a careless full read costs tens of
   thousands of tokens.
3. **Split before you edit.** When a task lands inside a file on that
   split-candidates list, break it up along its seams first, then make the change.
   The list is the backlog; it shrinks as features get touched.
4. **One feature per session.** A long session re-sends its whole history every
   turn, so finishing a batch and starting fresh is cheaper than continuing.

# Which skill for which task

The project's own skills live flat in `.agents/skills/` (gitignored,
junction-linked from `.claude/skills/` for Claude Code). Cross-project skills —
`ui-ux-pro-max`, `design-taste-frontend`, `transitions-dev`, `gsap-*`, and
companions — live globally in `~/.agents/skills/` (junction-linked from both
`~/.claude/skills/` and `~/.gemini/config/skills/`) so both Claude Code and
Antigravity load the exact same copies. Never install a project-only skill
globally without asking. Pick from this table instead of browsing the list; one
or two skills per task is the norm.

**A skill added on one side is added on both, in the same step.** Claude Code
reads only `.claude/skills/`, so a folder put in `.agents/skills/` alone is
invisible to it, and a folder put in `.claude/skills/` alone is invisible to
Antigravity. The real folder always goes in `.agents/skills/<name>/`, and
`.claude/skills/<name>` is a junction to it (one junction per skill,
`New-Item -ItemType Junction -Path ".claude\skills\<name>" -Target "$PWD\.agents\skills\<name>"`).
If a skill turns up as a real folder in `.claude/skills/`, move it into
`.agents/skills/` and replace it with the junction. Removing a skill removes
both. The same holds globally: `~/.agents/skills/` is the folder,
`~/.claude/skills/` and `~/.gemini/config/skills/` link to it. Add the new
skill's row to the table below in the same change.

| Task | Skill |
|---|---|
| Bug fix or small behavior change | `surgical-patch`; `investigate-first` when the cause is unknown |
| New feature | `lean-build`; plus `ui-ux-pro-max` (and `transitions-dev` if it animates) for UI |
| Public pages' look (home, events, results, track) — redesign or "looks AI-made" | `design-taste-frontend` leads, `ui-ux-pro-max` checks UX and accessibility; admin screens stay with `ui-ux-pro-max` |
| Page transitions, route changes, shared-element morphs (React `<ViewTransition>`) | `vercel-react-view-transitions`; on public pages `design-taste-frontend`'s motion rules still win over its "implement every pattern" advice |
| Refactor or splitting a large file | `safe-refactor` |
| Prisma queries | `prisma-client-api` |
| Prisma CLI / schema migration | `prisma-cli`, `migration` |
| Checking finished work | `verify-and-stop`; `caveman-review` for a diff review |
| Stress-testing a plan | `grilling` |
| Ending a session mid-work | `handoff` (`/handoff` — writes to `docs/plans/`) |
| Merge conflict (dev → main) | `resolving-merge-conflicts` |
| QA before promoting `dev` to `main` | `pre-deploy-qa` (the owner runs its Strix step by hand) |
| Security audit | `/security-review` (Claude Code) or code security audit (Antigravity); the Strix skills only on request, **never against the production URL** |
| Saving tokens | `caveman*`, `cavecrew` |
| Committing and pushing ("push the changes") | `caveman-commit` (run `git status` first, push only to `dev`) |

# Cross-agent continuity (Claude Code & Antigravity)

The owner switches freely between **Claude Code** (`CLAUDE.md` → `@AGENTS.md`)
and **Antigravity** (`AGENTS.md`) on this checkout. Keep both agents aligned:

1. **Never trap project knowledge in agent-private storage.** Do not save
   standing rules, architectural decisions, or session handoffs *only* inside
   `~/.claude/projects/.../memory/` or Antigravity's `brain/` directory. Put
   standing rules in `AGENTS.md` / `PROJECT_GUIDE.md` §8, active multi-session
   plans and mid-work handoffs in `docs/plans/<NAME>_PLAN.md` (gitignored, in
   the main checkout where both agents see them), and parked items in
   `ON_HOLD.md`.
2. **Work in the main local checkout (`dev`), not a worktree.** Do not create or
   hand off to a git worktree (`git worktree`, `.claude/worktrees`, or T3
   `t3_worktree_handoff`) unless risky work must be isolated before touching
   local.
3. **Scratch work goes to `C:\Users\user\Web Projects\Claude Scratch`.** Put
   cloned reference repos, throwaway test scripts, and skill backups there —
   never in OS/agent temp folders or inside `run-as-one`.

# Keep the guide accurate

Any change that adds or alters a feature, a model or column, a page or API route,
a shared module, or a project convention must update the right part of the guide
**in the same change**. The guide's closing section lists which file to touch for
which kind of change. A guide that has drifted is worse than none, because the
next session will trust it.

After adding a route, a page, or a module in `src/lib`, regenerate the map:

```bash
npm run map
```

A new module in `src/lib` should carry a header comment saying **the rule it
owns** — the map reads that comment, so a documented module costs the next
session nothing to understand.
