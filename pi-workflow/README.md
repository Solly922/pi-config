# pi-workflow

Turns the pi config in `~/.pi/agent` into Claude Code and Codex config, so native threads in T3 Code follow the same rules, skills, agents, memory, and routing as pi.

```sh
node ~/.pi/pi-workflow/sync.mjs             # write the config
node ~/.pi/pi-workflow/sync.mjs --dry-run   # list changes only
node ~/.pi/pi-workflow/sync.mjs --root /tmp/preview   # write under another home
cd ~/.pi/pi-workflow && node --test
```

Sync reruns by itself: at each Claude or Codex session start, the `sync` hook compares `APPEND_SYSTEM.md`, the agents, `rules/`, the skill source folders, and sync's own code against `~/.cache/pi-workflow-sync-<profile>.stamp`, and starts a background sync when something is newer (log in `~/.cache/pi-workflow-sync.log`). The session that triggers it keeps what it already loaded, so a change reaches the next session. Run it by hand to apply a change right away. Skill edits need no sync because the skills are symlinked.

| Source | Output |
| --- | --- |
| `agent/APPEND_SYSTEM.md`, with sections replaced by `rules/*.md` | marked block in `~/.claude/CLAUDE.md` and `~/.codex/AGENTS.md` |
| `agent/skills/`, `agent/pi-hermes-memory/skills/`, ponytail's `skills/` | symlinks in `~/.claude/skills/` and `~/.agents/skills/` |
| `agent/agents/*.md` | `~/.claude/agents/*.md` and `~/.codex/agents/*.toml` |
| `MCP_SERVERS` in `sync/mcp.mjs` | Claude user-scope servers via `claude mcp add-json`, and a marked block at the end of `~/.codex/config.toml` |
| `HOOKS` in `sync/hooks.mjs` | hook entries in `~/.claude/settings.json`, and `~/.codex/hooks.json` plus its trust entries in the `config.toml` block |

`sync.mjs` runs the steps in `sync/`, one file per output, sharing the paths and safe-write helpers in `sync/context.mjs`.

Each file in `rules/` starts with the `## ` heading of the `APPEND_SYSTEM.md` section it replaces. Sync fails if that heading no longer exists, so a renamed pi section can't silently leave stale native rules.

An agent whose preferred model is on the other provider gets a fallback model taken from the Model Routing table: `claude-sonnet-5-6` in Claude Code, `gpt-6.3-astra` in Codex. That copy only runs when `delegate_task` is unavailable, outside T3 Code.

## Check a model change

After retiring a model, run sync, then pass its old bare ID to the read-only check. Use `--root HOME` on both commands to check a preview. Sync preserves the user-owned Codex default, so a clean sync can still leave a stale model in place.

```sh
cd ~/.pi
node pi-workflow/sync.mjs
node pi-workflow/jev/check-migration.mjs OLD_MODEL_ID
```

The check lists file paths and line numbers in Pi, Jev, the native rules and agents, and the top-level Codex model setting. Give it only IDs retired everywhere. A direct agent can intentionally use a model outside Jev's catalog.

To refresh Artificial Analysis scores, run `node pi-workflow/jev/refresh.mjs` from the repo root. Review the proposed values, then add `--write` to replace the benchmark blocks. The command checks each score against the Intelligence Index version in the config notes and validates the resulting Jev candidates offline. Missing task times stay unknown.

If the Index changes, verify the new revision across all scored releases before updating the note and refreshing all rows together. When Artificial Analysis drops a release's scores, confirm that each effort has a null Index and no cost or time. Set the Index and cost to null and remove the time for those efforts and the model default. The refresh accepts an unversioned page only when every configured effort is already unscored and the page confirms it.

Pi loads `web_search` from `pi-web-access`. The exact exclusion in `agent/settings.json` keeps the other Omarchy extensions enabled. Check stderr as well as the exit status of `pi --offline --list-models` after changing extensions.

## Set up on another machine

Sync builds every path from the machine's own home folder, so the username can differ. Git carries the rules, skills, agents, pi settings, the Jev config, and this folder. It does not carry logins, installed pi packages, memory, or `agent/bin/`.

1. Install T3 Code, Claude Code, and Codex, and sign in to both providers in T3's settings. Codex must be 0.167 or newer to get the GPT-6.1 models. `node` 22.19 or newer must be on the PATH T3 starts with.
2. Put `TYPESAFE_API_KEY` where the desktop session reads it, such as a file in `~/.config/environment.d/` on Linux. A shell profile is not enough, because T3 is not started from a shell.
3. Clone the repo to `~/.pi` with `git clone https://github.com/Solly922/pi-config.git ~/.pi`, or `git pull` if it is already there.
4. Install pi with its installer, `curl -fsSL https://pi.dev/install.sh | sh`, not with npm: pi-workflow loads pi from the installer's release folder. Run `pi` once so it installs the packages listed in `settings.json`, then `/login` to OpenAI Codex (the memory model and Jev's usage check) and any other provider you use.
5. Run `node ~/.pi/pi-workflow/sync.mjs`, restart T3, and start a new thread.
6. Enable the pre-push hook with `git -C ~/.pi config --local core.hooksPath .githooks`. It validates the Jev config at each pushed branch tip and runs `node --test` in the local `pi-workflow` directory. Both checks use the installed Pi packages. The hook makes no Artificial Analysis or Jev API calls.

Optional:

- `rtk` and `codegraph` on the PATH. Without them, rtk rewrites are skipped and the codegraph server fails to start.
- `~/.pi/agent/bin/playwright-mcp` for Playwright in pi, a script such as `exec npx -y @playwright/mcp@0.0.84 --executable-path /usr/bin/chromium "$@"` with that machine's browser path.
- Memory: copy `~/.pi/agent/pi-hermes-memory/`, `~/.pi/agent/projects-memory/`, and `~/.llm-wiki/` across while pi and T3 are closed on both machines, because Hermes keeps a SQLite database there. Memory does not sync between machines after that.

## The pi MCP server

`mcp/pi-server.mjs` runs a headless pi session with two extensions and serves their tools over stdio:

- Hermes (`memory_*`, `session_search`, `skill_manage`), the same extension and store pi uses. Its memory policy and pinned instructions become the server's MCP instructions.
- `extensions/route.ts`, Jev routing that returns a T3 `delegate_task` target instead of launching a pi subagent. It reuses pi-jev-router's `router.ts` and its config in `agent/jev-router/config.json`.
- Observational memory's `recall`, pointed at the shadow session (below) that recorded the requested id.
- `generate_image` from `agent/extensions/codex-images`, which draws through the user's ChatGPT subscription. Codex also has its own image skill; Claude has no other way to make images.

Both harnesses start MCP servers in the thread's working directory, which is how Hermes picks the project. This session and the shadow sessions use the memory extensions' own model (observational memory's `model` in `settings.json`, else Hermes's `llmModelOverride`) as their session model, so a fallback to the session model stays on it rather than on pi's first available model. Codex passes servers only a few environment variables, so its entry forwards `TYPESAFE_API_KEY` through `env_vars`. After `skill_manage` creates or deletes a skill, the server reruns sync so the new skill gets its links.

## Shadow sessions

pi's background memory work, Hermes's review, correction detection and flush, and observational memory's observe, reflect and drop cycle, runs inside pi on its own session. For a native thread, `memory/shadow.mjs` keeps a pi session that mirrors the thread: it tails the Claude Code or Codex transcript, converts each line with `memory/transcript.mjs`, appends the messages, and emits the events pi would (`agent_start`, `message_end`, `turn_end`, `agent_end`, `agent_settled`). Hermes and observational memory react exactly as they do in pi, with the user's own settings.

- One process per thread, started by the `shadow` hook and recorded in a pid file. It exits after 30 minutes without new transcript lines and resumes from its saved offset when the thread is used again.
- Files live in `~/.pi/agent/sessions/native-claude/` and `native-codex/`: the shadow session (`<session id>.jsonl`), its offset, pid, and log. Hermes indexes that folder, so `session_search` finds native threads. pi's all-sessions picker lists them too, named `Claude Code thread <id>` or `Codex thread <id>`.
- After the harness compacts, the `observations` hook adds the shadow session's reflections and newest observations, rendered by observational memory and kept under both harnesses' hook-text limits.
- The harness compacts on its own schedule, so observational memory does not shape the compaction itself as it does in pi. It may also lag up to its `observeAfterTokens` threshold behind the latest turns, which the harness's own summary covers.

## Hooks

Every hook runs `hooks/run.mjs <claude|codex> <handler>`. It exits at once when `PI_CODING_AGENT` is set, because pi's Claude bridge loads Claude's user settings and pi's own extensions already do this work there.

| Event | Handler | What it does |
| --- | --- | --- |
| SessionStart | `sync` | starts a background sync when the pi sources changed since the last one |
| SessionStart (Claude only) | `project-rules` | each `AGENTS.md` in the session folder and the folders above it, as pi reads them, that has no `CLAUDE.md` beside it and belongs to the user, because Claude Code reads only `CLAUDE.md`; a pointer instead when they exceed hook text limits |
| SessionStart | `session-context` | LLM Wiki status line and the Hermes project skills for the repo |
| SessionStart, UserPromptSubmit | `shadow` | starts the thread's shadow session if it is not running |
| SessionStart (after compaction) | `observations` | observational memory for the thread |
| SessionStart, UserPromptSubmit, SubagentStart | `ponytail-*` | ponytail's own hook scripts from its pi checkout |
| UserPromptSubmit | `wiki-recall` | the same per-prompt wiki recall as pi's llm-wiki extension |
| PreToolUse (Bash) | `rtk` | rtk command rewrites; in Codex only when approvals are already off, because Codex applies a rewrite only together with an "allow" decision |
| PreToolUse (Write/Edit, apply_patch) | `wiki-guard` | blocks hand edits to `.llm-wiki/raw` and `.llm-wiki/meta` |

Codex runs a user hook only after its exact definition is trusted. Sync asks `codex app-server` for each hook's key and hash, the way Codex's `/hooks` screen does, and records them in its `config.toml` block. It trusts only the hooks in the `hooks.json` it generated.

## What sync owns

Sync only replaces the agent files it generated, skill links that point into a skill source, the text between the `pi-workflow` markers, Claude MCP servers that carry `PI_WORKFLOW=1` in their environment, Claude hook entries that run `hooks/run.mjs`, and a Codex `hooks.json` it generated. Anything else with the same name is skipped: Claude conflicts print a warning, and a Codex server you defined yourself outside the block wins silently. If Codex rejects the new `config.toml`, sync puts the old file back and fails.

It follows symlinked folders and a symlinked `CLAUDE.md` or `AGENTS.md`, so dotfile setups work, which also means `--root` does not keep writes inside the root when those are links.
