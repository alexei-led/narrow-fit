import { expect, test, type TestBody } from 'claude-code/testing'

import { reflow } from '../hooks/tables'

const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')
const table = (head: string[], ...rows: string[][]) =>
  [head, head.map(() => '---'), ...rows].map(row => `| ${row.join(' | ')} |`).join('\n')

// The two boundaries Claude Code 2.1.358 showed on screen, at 45 and 60 columns.
test('a table is kept until a cell needs a fifth line', () => {
  for (const [columns, fits] of [[45, 24], [60, 36]] as const) {
    const kept = table(['k', 'v'], ['keep', words(fits)])
    const cut = table(['k', 'v'], ['keep', words(fits + 1)])

    expect(reflow(kept, columns)).toBe(kept)
    expect(reflow(cut, columns)).toBe(`\n**k:** keep\n**v:** ${words(fits + 1)}\n`)
  }
})

test('columns that cannot fit become a list, one block for each row', () => {
  const text = table(
    ['**File**', 'Lines', 'Purpose', 'Status', 'Notes'],
    ['`app.py`', '5', 'sum prices', '', 'a \\| b'],
    ['long.txt', '40'],
  )

  expect(reflow(`Before\n${text}\nAfter`, 45)).toBe(
    [
      'Before',
      '',
      '**File:** `app.py`',
      '**Lines:** 5',
      '**Purpose:** sum prices',
      '**Status:**',
      '**Notes:** a | b',
      '',
      '**File:** long.txt',
      '**Lines:** 40',
      '**Purpose:**',
      '**Status:**',
      '**Notes:**',
      '',
      'After',
    ].join('\n'),
  )
})

test('a cell without a label cannot turn into other markdown', () => {
  const text = table(['', 'Before', 'After'], ['# of calls', words(80), ''], ['> 100', 'x', 'y'])

  expect(reflow(text, 45)).toBe(
    `\n• # of calls\n**Before:** ${words(80)}\n**After:**\n\n• > 100\n**Before:** x\n**After:** y\n`,
  )
})

test('a backslash at the end of a cell stays on screen', () => {
  expect(reflow(table(['Path', 'Use'], ['C:\\temp\\', words(80)]), 45)).toContain('**Path:** C:\\temp\\\\\n')
})

test('underscores in inline code count towards the width', () => {
  const text = table(['File', 'Test'], ['`src/__init__.py`', '`tests/unit/__init__.py`'])

  expect(reflow(text, 45)).toContain('**File:** `src/__init__.py`')
  expect(reflow(table(['Tool', 'Use'], ['mcp__github__create_issue', 'documentation']), 45)).toContain('**Tool:**')
})

test('a table in a list item keeps its indentation', () => {
  const wide = table(['k', 'v'], ['keep', words(80)]).replaceAll(/^/gm, '   ')

  expect(reflow(`1. Step\n\n${wide}\n\n   - sub`, 45)).toBe(
    `1. Step\n\n\n   **k:** keep\n   **v:** ${words(80)}\n\n\n   - sub`,
  )
})

test('wide characters take two columns', () => {
  // 34 columns are left for two words at 45: 18 wide characters are 36.
  expect(reflow(table(['a', 'b'], ['x', '漢'.repeat(18)]), 45)).toContain('**b:** 漢')

  const narrow = table(['a', 'b'], ['x', 'z'.repeat(18)])
  expect(reflow(narrow, 45)).toBe(narrow)
})

test('what is not a table it can read stays as written', () => {
  const wide = table(['k', 'v'], ['keep', words(80)])

  for (const text of [
    `\`\`\`md\n${wide}\n\`\`\``,
    `~~~~\n~~~\n${wide}\n~~~~`,
    `- \`\`\`md\n${wide.replaceAll(/^/gm, '  ')}\n  \`\`\``,
    wide.replaceAll(/^/gm, '    '),
    wide.replaceAll(/^/gm, '> '),
    '| only | a header |\n|---|---|',
    `| k | v |\n|---|\n| a | ${words(80)} |`,
    `| k |\n|---|\n| a | ${words(80)} |`,
    `| ${words(80)} |\nnot a delimiter`,
    'a | b',
  ]) {
    expect(reflow(text, 45)).toBe(text)
  }
})

/** Stands for the engine: draws the text it was given. */
const engine: TestBody = (_, on) => {
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)

    return Text({ children: (e.props as { text: string }).text })
  })
}

test('a reply is rewritten on a narrow fullscreen terminal only', async ($, on) => {
  engine($, on)
  const text = table(['k', 'v'], ['keep', words(80)])
  const drawn = async (columns: number, isFullscreen: boolean) => {
    const ui = await $.ui.mount({
      plugin: 'narrow-fit',
      component: 'AssistantMessage',
      requestId: 'a',
      surface: 'terminal',
      viewport: { columns, rows: 40, isFullscreen },
      props: { text, isFirstOfReply: true },
    } as never)
    const found = await ui.find({ type: 'Text' })
    await ui.unmount()

    return found?.text
  }

  expect(await drawn(45, true)).toBe(reflow(text, 45))
  expect(await drawn(45, false)).toBe(text)
  expect(await drawn(100, true)).toBe(text)
})
