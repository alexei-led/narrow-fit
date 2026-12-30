import type { Register, ToolGroupCall } from 'claude-code'

/** Screens with fewer columns than this are narrow. */
const NARROW = 100
const SHOWN_FAILURES = 3
/** Lines kept from the end of an error, where the cause usually is. */
const TAIL = 3
const LINE_LIMIT = 160

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g
const CONTROL = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g

export const register: Register = on => {
  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    // Fullscreen only: there ctrl+o draws each call without a group, so what is
    // folded here stays one key away. On the main screen ctrl+o draws this same
    // group, and folding it would hide the output for good.
    const { viewport } = e
    if (e.surface !== 'terminal' || viewport?.isFullscreen !== true) return next(e)
    if (viewport.columns >= NARROW || !e.props.isExpanded) return next(e)

    const failed = e.props.calls.filter(call => call.isErrored || call.isInterrupted)
    // An error that cannot be shown under the folded line keeps the group open.
    if (failed.some(call => typeof call.output !== 'string')) return next(e)

    const folded = await next({ ...e, props: { ...e.props, isExpanded: false } })
    if (failed.length === 0) return folded

    const { Box, Text } = $.ui.resolve(e)
    const hidden = failed.length - SHOWN_FAILURES

    return (
      <Box flexDirection="column">
        {folded}
        {failed.slice(-SHOWN_FAILURES).map(call => (
          <Box flexDirection="column" paddingLeft={2}>
            <Text color="error" wrap="truncate-end">
              {title(call)}
            </Text>
            <Box paddingLeft={2}>
              <Text color="error">{excerpt(String(call.output))}</Text>
            </Box>
          </Box>
        ))}
        {hidden > 0 && <Text dimColor>{`  +${hidden} more failed (ctrl+o)`}</Text>}
      </Box>
    )
  })
}

function title(call: ToolGroupCall): string {
  const input = (call.input ?? {}) as Record<string, unknown>
  const subject = input.command ?? input.file_path ?? input.pattern
  const detail = typeof subject === 'string' ? ` ${clean(subject).replace(/\s+/g, ' ')}` : ''

  return `✗ ${call.tool}${detail.slice(0, LINE_LIMIT)}`
}

/** The first line of an error and its last few. */
function excerpt(output: string): string {
  const lines = clean(output.replace(/<\/?tool_use_error>/g, ''))
    .split('\n')
    .filter(line => line.trim() !== '')
    .map(line => (line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT)}…` : line))
  const kept = lines.length > TAIL + 1 ? [lines[0], '…', ...lines.slice(-TAIL)] : lines

  return kept.join('\n') || 'no error text'
}

/** Text that a `Text` element accepts: no escape codes or control characters. */
function clean(text: string): string {
  return text.replace(ANSI, '').replace(/\r\n?/g, '\n').replace(/\t/g, '  ').replace(CONTROL, '')
}
