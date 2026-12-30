# narrow-fit

A [Claude Code](https://code.claude.com) mod for narrow terminals, such as a phone. Wide screens do not change.

On a fullscreen terminal with fewer than 100 columns:

| Before                                                       | With narrow-fit                                         |
| ------------------------------------------------------------ | ------------------------------------------------------- |
| With `verbose` on, a run of tool calls prints all its output | One line, such as `Ran 2 shell commands · 1 failed`     |
| A failed command is somewhere in that output                 | Its first error line and last three, under that line    |
| A wide markdown table is cut at the right edge               | The table as `header: value` lines, one block for a row |
| A long line in a code block is cut at the right edge         | The line continues on the next one                      |

In three test sessions at 45 columns, the same turn took 277, 152 and 202 screen lines before and 81, 54 and 87 with the mod.

## Requirements

- Claude Code 2.1.358 or later.
- The fullscreen renderer: run `/tui fullscreen`. On the main screen the mod does nothing, because a folded run could not be opened there.

## Install

In a Claude Code session:

```text
/plugin install narrow-fit --marketplace alexei-led/narrow-fit
```

From a shell:

```sh
claude plugin install narrow-fit --marketplace alexei-led/narrow-fit
```

## See everything

Tap or click `▸ show` to open one run of tool calls, and `▾ fold` to close it. Claude Code passes clicks on only when the conversation is longer than the screen.

Press ctrl+o for the detailed transcript: each call, all its output, and the thinking between the calls. A wider window also brings the normal view back.

To turn the mod off, use `/plugin` and disable `narrow-fit`.

## What it does not change

- Diffs from Edit and the content of Write.
- Permission prompts and questions.
- Lines about hooks and the token count that `verbose` adds. A mod cannot remove them.
- The stored conversation: what Claude reads and what `/copy` gives. `/export` writes a cut table as a list and a long line of code as several lines.

## Limits

- Without `verbose`, Claude Code folds tool calls itself. Then only the parts for tables and code blocks have an effect.
- A table stays a table while Claude Code can wrap it: each cell in four lines or fewer. The mod copies that rule from Claude Code 2.1.358. If a later version changes it, a table can be listed although it would fit, or be cut as before.
- Tables stay as they are inside quotes and code blocks, when they are indented by four or more spaces, and when their rows do not start with `|`.
- Claude Code cuts wide tables and code blocks because its fullscreen renderer scrolls them sideways with a mouse. `CLAUDE_CODE_HORIZONTAL_SCROLL=0` makes Claude Code wrap both by itself, on wide screens too.
- A wrapped line of code can break inside a word. Use `/copy` to get the code with its own line breaks. A block in a list or a quote is not wrapped.
- If the mod fails, Claude Code draws the row in its normal way.

## Development

```sh
claude plugin validate --strict .   # manifest, hooks module and types
claude plugin test .                # behaviour tests
claude --plugin-dir .               # try the checkout in one session
```

To scan each commit in this clone for secrets, install [gitleaks](https://github.com/gitleaks/gitleaks) and run `git config --local core.hooksPath scripts/git-hooks`.

To release: set the version in `.claude-plugin/plugin.json`, give the `Unreleased` section of the changelog that version, merge, then push the tag `vX.Y.Z`. The release workflow runs the checks, publishes the GitHub release and moves the `stable` branch, which the marketplace installs from.

## License

[MIT](LICENSE)
