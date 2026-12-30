# Developing narrow-fit

The commands and the release steps are in [README: Development](README.md#development). `validate` without `--strict` passes with type errors.

The tests use a fake host, so they do not show what Claude Code does with a drawing. After a change to a hook, also look at a real session at about 45 columns and at 100 or more:

- A tmux window sets the exact width. `claude --plugin-dir . --resume <id>` draws an old conversation again and uses no model turns.
- Test the button in a conversation longer than the screen. In a shorter one Claude Code passes no clicks to a mod.
- Run `/export` too. It draws the same rows again with `isExpanded: false`, so do not keep state from what was drawn.
- With `verbose` on, `isExpanded` is always true. Read the setting to tell that default from a click of the user.

The limits for tables and code blocks copy the layout of Claude Code 2.1.358. When the minimum version changes, check on screen the boundary cases that `tests/tables.test.ts` and `tests/code.test.ts` name.
