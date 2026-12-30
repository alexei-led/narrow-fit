import type { EngineInterface, Register, RenderSurface, RenderViewport, ToolGroupCall } from 'claude-code'

import { reflow, width } from './tables'

/** Screens with fewer columns than this are narrow. */
const NARROW = 100
/** Claude Code draws a reply's code block this far from the left edge. */
const CODE_INDENT = 2
/** The widest a tab can be. */
const TAB = ' '.repeat(8)
const SHOWN_FAILURES = 3
/** Lines kept from the end of an error, where the cause usually is. */
const TAIL = 3
const LINE_LIMIT = 160

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g
const CONTROL = /[\x00-\x08\x0b-\x1f\x7f-\x9f]/g

export const register: Register = on => {
  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) => {
    const columns = narrowColumns(e)
    if (columns === undefined) return next(e)

    const text = reflow(e.props.text, columns)

    return text === e.props.text ? next(e) : next({ ...e, props: { ...e.props, text } })
  })

  on('ui.render', { component: 'CodeBlock' }, async ($, e, next) => {
    const columns = narrowColumns(e)
    // An open block has no source yet, and one that fits is not cut.
    if (columns === undefined || !e.props.isClosed) return next(e)

    const room = columns - CODE_INDENT
    const source = e.props.source.replaceAll('\t', TAB)
    if (source.split('\n').every(line => width(line) <= room)) return next(e)

    const drawn = await next(e)
    // Another mod drew this block, for example as a diagram.
    if (next.trace.at(-1)?.tier !== 'core') return drawn

    const { Code } = $.ui.resolve(e)

    return <Code source={e.props.source} language={e.props.language} wrap="wrap" />
  })

  // Runs of tool calls that the user opened with the button.
  const opened = new Set<string>()
  let isVerbose: Promise<boolean> | undefined

  on('config.set', { key: 'verbose' }, async ($, e, next) => {
    const result = await next(e)
    isVerbose = undefined
    $.ui.invalidate('ui.render')

    return result
  })

  on('ui.render', { component: 'ToolGroup' }, async ($, e, next) => {
    if (narrowColumns(e) === undefined || !e.props.isExpanded) return next(e)
    // Without `verbose` a group is open only because the user clicked it.
    isVerbose ??= readVerbose($).catch(error => {
      isVerbose = undefined
      throw error
    })
    if (!(await isVerbose)) return next(e)

    const id = e.requestId

    const { Box, Button, Text } = $.ui.resolve(e)
    // Claude Code does not report a click on a line that a mod folded.
    const toggle = (label: string) => (
      <Button
        key="fold"
        plain
        dimColor
        label={label}
        onPress={() => {
          if (!opened.delete(id)) opened.add(id)
          $.ui.invalidate('ui.render')
        }}
      />
    )

    if (opened.has(id)) {
      return (
        <Box flexDirection="column">
          <Box marginTop={1}>{toggle('  ▾ fold')}</Box>
          {await next(e)}
        </Box>
      )
    }

    const failed = e.props.calls.filter(call => call.isErrored || call.isInterrupted)
    // An error that cannot be shown under the folded line keeps the group open.
    if (failed.some(call => typeof call.output !== 'string')) return next(e)

    const folded = await next({ ...e, props: { ...e.props, isExpanded: false } })
    const hidden = failed.length - SHOWN_FAILURES

    return (
      <Box flexDirection="column">
        <Box>
          <Box flexShrink={1}>{folded}</Box>
          {/* The folded line starts with an empty row. */}
          <Box marginTop={1} flexShrink={0}>
            {toggle(' ▸ show')}
          </Box>
        </Box>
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
        {hidden > 0 && <Text dimColor>{`  +${hidden} more failed`}</Text>}
      </Box>
    )
  })
}

async function readVerbose($: EngineInterface): Promise<boolean> {
  const rows = await $.config.list()

  return rows.find(row => row.key === 'verbose')?.value === true
}

/**
 * The width of a narrow screen, or `undefined` to leave the drawing alone.
 *
 * Fullscreen terminal only. The main screen reports no clicks, and its ctrl+o
 * draws the same group, so a fold there would hide the output for good. It also
 * writes a wide table as a list by itself.
 */
function narrowColumns(e: { surface: RenderSurface; viewport?: RenderViewport }): number | undefined {
  const { viewport } = e
  if (e.surface !== 'terminal' || viewport?.isFullscreen !== true) return undefined

  return viewport.columns < NARROW ? viewport.columns : undefined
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
