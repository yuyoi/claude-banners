# Claude Banners

A coloured name tag for every Claude Code session, picked by the session itself.

Each session gives itself a short name, a background colour and a one-line motto that fit what it's working on. Every few prompts, a hidden check-in shows the session its own banner and lets it update it.

That check-in turned out to help both sides:

- **You** spot sessions by colour at a glance, even with ten of them open.
- **The session** is reminded which job it's on with every check-in, even after a long chat has been summarised and the details got thin.

## What it looks like

- **Terminal (`claude` CLI):** a coloured strip above the prompt with the name in bold and the motto in italics. The text colour switches between black and white to stay readable.
- **Claude Desktop (Code tab):** the desktop app doesn't draw the strip, so the banner also renames the session in the sidebar to `<colour dot> <name>`, for example `🟢 Docs pass`. The hidden check-in works the same.

## Install

Pick one way, not several: installing it twice loads it twice.

### One step: the plugin installer (Claude Code 2.1.275 or later)

```
/plugin install session-brand --marketplace yuyoi/claude-banners
```

### Ask your Claude

Paste this into a Claude Code session (desktop or terminal):

> Install the session-brand mod from https://github.com/yuyoi/claude-banners.
> Put the repo's files in a folder called `session-brand` inside `~/.claude/mods/`.
> Then add `"CLAUDE_CODE_PLUGIN_DIRS": "<full path to that folder>"` to the `env` block of `~/.claude/settings.json`.
> Change nothing else in that file. If `CLAUDE_CODE_PLUGIN_DIRS` is already set, keep its existing folders and add this one.
> Tell me when to restart my sessions.

### By hand

1. Copy this repo into a folder, for example `~/.claude/mods/session-brand`.
2. In `~/.claude/settings.json`, add the folder's full path under `env`:

   ```json
   {
     "env": {
       "CLAUDE_CODE_PLUGIN_DIRS": "C:\\Users\\you\\.claude\\mods\\session-brand"
     }
   }
   ```

   On macOS or Linux, use a path like `/Users/you/.claude/mods/session-brand`.
3. Start a new session. Sessions that were already open only pick it up after a restart.

## The `/brand` command

```
/brand                           show this session's banner and the help
/brand <name> [#hex] [| line]    set it yourself (this locks it), e.g. /brand Docs pass #ff8c00 | one page at a time
/brand lock | unlock             stop or allow the session changing it
/brand hide | show               hide or show the banner
/brand every <n>                 check-in every n prompts (0 = never; default 4; applies to all sessions)
/brand reset                     clear it
```

The session changes its banner through a tool called `banner` (name up to 32 characters, colour as hex, motto up to 90 characters). If you lock the banner, the tool is refused until you unlock it.

## Notes

- It needs a recent Claude Code (2.1.x) that loads mods from `CLAUDE_CODE_PLUGIN_DIRS`.
- Each session's banner is saved under its session id, so a resumed session keeps its banner. The last 300 sessions are kept.
- The sidebar rename only happens when the name or colour changes, never for a new motto alone.
- Tests: `claude plugin test <folder>`, and `claude plugin validate <folder>`.

## License

MIT. See [LICENSE](LICENSE).

Made by yuyoi, built together with Claude.
