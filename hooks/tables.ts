/**
 * Claude Code wraps a table to the screen until a cell needs more lines than
 * this. Past it, or when the columns cannot fit at all, the fullscreen
 * transcript cuts the table at the right edge. The numbers below mirror that
 * layout (checked against Claude Code 2.1.358).
 */
const MAX_ROW_LINES = 4
const MIN_COLUMN = 3
const MARGIN = 4

const ROW = /^ {0,3}\|/
const DELIMITER = /^ {0,3}\|( *:?-+:? *\|)* *(:?-+:? *)?$/
// Also on a list marker. Text with a backtick after the marks is inline code.
const FENCE = /^\s*(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}(?!.*`)|~{3,})/
const WIDE = /[\u1100-\u115f\u2e80-\u9fff\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe4f\uff00-\uff60\uffe0-\uffe6]|\p{Emoji_Presentation}/u

/**
 * Markdown with each table that would be cut at `columns` written as a list of
 * `header: value` lines, one block for each row. All other text stays as it is.
 */
export function reflow(text: string, columns: number): string {
  if (!text.includes('|')) return text

  const lines = text.split('\n')
  const out: string[] = []
  let fence = ''

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const mark = FENCE.exec(line)?.[1]

    if (fence) {
      if (mark?.startsWith(fence) && line.trim() === mark) fence = ''
    } else if (mark) {
      fence = mark
    } else if (ROW.test(line) && DELIMITER.test(lines[i + 1] ?? '')) {
      let end = i + 2
      while (ROW.test(lines[end] ?? '')) end++

      const list = asList(lines.slice(i, end), columns)
      if (list !== undefined) {
        // Inside a list item the lines keep its indentation.
        const indent = /^ */.exec(line)![0]
        out.push('', list.replace(/^(?=.)/gm, indent), '')
        i = end - 1
        continue
      }
    }

    out.push(line)
  }

  return out.join('\n')
}

/** `undefined`: keep the table, because it fits or is not one this can read. */
function asList(table: string[], columns: number): string | undefined {
  const [head, delimiter, ...body] = table.map(cells)
  const count = head!.length
  if (delimiter!.length !== count || body.length === 0) return undefined
  // A row with cells beyond the header has nowhere to put them.
  if (body.some(row => row.length > count)) return undefined
  if (!isCut([head!, ...body], count, columns)) return undefined

  const labels = head!.map(label => label.replace(/^(\*\*|__)(.*)\1$/, '$2'))

  return body
    .map(row =>
      labels
        // A backslash at the end of a line is a line break, so it is doubled.
        .map((label, c) => [label, (row[c] ?? '').replace(/(?<!\\)\\$/, '\\\\')] as const)
        .filter(([label, cell]) => label !== '' || cell !== '')
        // A bare cell could start a heading or a quote.
        .map(([label, cell]) => (label ? `**${label}:** ${cell}`.trimEnd() : `• ${cell}`))
        .join('\n'),
    )
    .join('\n\n')
}

function cells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map(cell => cell.replaceAll('\\|', '|').trim())
}

/** Whether Claude Code would cut this table off at the right edge. */
function isCut(rows: string[][], count: number, columns: number): boolean {
  const shown = rows.map(row => Array.from({ length: count }, (_, c) => visible(row[c] ?? '')))
  const widest = (measure: (cell: string) => number) =>
    Array.from({ length: count }, (_, c) => Math.max(MIN_COLUMN, ...shown.map(row => measure(row[c]!))))

  const ideal = widest(width)
  const min = widest(cell => Math.max(0, ...cell.split(/\s+/).map(width)))
  const available = Math.max(columns - (1 + 3 * count) - MARGIN, MIN_COLUMN * count)
  const spare = available - sum(min)
  if (spare < 0) return true

  const stretch = sum(ideal) - sum(min)
  const widths =
    sum(ideal) <= available
      ? ideal
      : min.map((w, c) => w + Math.floor((spare * (ideal[c]! - w)) / stretch))

  return shown.some(row => row.some((cell, c) => lineCount(cell, widths[c]!) > MAX_ROW_LINES))
}

/** A cell as the terminal shows it, without the markdown marks. */
function visible(cell: string): string {
  return cell
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`|\*\*|(?<!\w)__|__(?!\w)/g, '$1')
}

/** Terminal columns that a text takes. */
export function width(text: string): number {
  let total = 0
  for (const char of text) total += WIDE.test(char) ? 2 : 1

  return total
}

/** Lines that word wrapping needs; a longer word is split. */
function lineCount(text: string, limit: number): number {
  let lines = 1
  let used = 0

  for (const word of text.split(/\s+/).filter(Boolean)) {
    let size = width(word)
    if (used > 0 && used + 1 + size <= limit) {
      used += 1 + size
      continue
    }
    if (used > 0) lines++
    while (size > limit) {
      size -= limit
      lines++
    }
    used = size
  }

  return lines
}

function sum(numbers: number[]): number {
  return numbers.reduce((total, n) => total + n, 0)
}
