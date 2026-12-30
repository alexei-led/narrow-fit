# Changelog

## Unreleased

First release. On a fullscreen terminal with fewer than 100 columns:

- Tool calls that `verbose` writes out in full are folded into the count line that Claude Code shows without it.
- A failed or interrupted call stays readable under that line: its first error line and its last three.
- A markdown table that Claude Code would cut off at the right edge is drawn as `header: value` lines.
