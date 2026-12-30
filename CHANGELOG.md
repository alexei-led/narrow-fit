# Changelog

## 0.1.0 (2026-12-30)

First release. On a fullscreen terminal with fewer than 100 columns:

- Tool calls that `verbose` writes out in full are folded into the count line that Claude Code shows without it. A button opens and closes each run.
- A failed or interrupted call stays readable under that line: its first error line and its last three.
- A markdown table that Claude Code would cut off at the right edge is drawn as `header: value` lines.
- A long line in a code block continues on the next line, where Claude Code would cut it off.
