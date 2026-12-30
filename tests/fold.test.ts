import { expect, test, type TestBody } from 'claude-code/testing'

const PHONE = { columns: 45, rows: 40, isFullscreen: true }

const call = (over: object = {}) => ({
  tool_use_id: 'a',
  tool: 'Bash',
  input: { command: 'ls' },
  isRunning: false,
  isErrored: false,
  isInterrupted: false,
  output: { stdout: 'x', stderr: '' },
  ...over,
})

const group = (calls = [call()], viewport: object = PHONE, surface = 'terminal') =>
  ({
    plugin: 'narrow-fit',
    component: 'ToolGroup',
    requestId: 'collapsed-1',
    surface,
    viewport,
    props: { calls, isActive: false, isExpanded: true },
  }) as never

type Engine = Parameters<TestBody>[1]
type Kit = Parameters<TestBody>[0]

/** Stands for the engine: says whether the group reached it folded. */
function engine(on: Engine, verbose = { value: true }) {
  on('config.list', () => ({ value: [{ key: 'verbose', ...verbose }] as never }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    const { isExpanded } = e.props as { isExpanded?: boolean }

    return Text({ children: isExpanded ? 'open' : 'folded' })
  })
}

async function texts($: Kit, target: never): Promise<string[]> {
  const ui = await $.ui.mount(target)
  const found = await ui.findAll({ type: 'Text' })
  await ui.unmount()

  return found.map(node => node.text)
}

test('folds a group on a narrow fullscreen terminal', async ($, on) => {
  engine(on)
  expect(await texts($, group())).toEqual(['folded'])
  expect(await texts($, group([call()], { ...PHONE, columns: 99 }))).toEqual(['folded'])
})

test('the button opens a folded group and folds it again', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount(group())
  const shown = async () => (await ui.find({ type: 'Text' }))?.text

  await ui.press({ key: 'fold' })
  expect(await shown()).toBe('open')
  await ui.press({ key: 'fold' })
  expect(await shown()).toBe('folded')
  await ui.unmount()
})

test('a group the user opened in Claude Code itself stays open', async ($, on) => {
  // Without `verbose` a group is open only after a click.
  const verbose = { value: false }
  engine(on, verbose)
  on('config.set', (_, e) => {
    verbose.value = e.value === true
    return { value: e.value }
  })
  expect(await texts($, group())).toEqual(['open'])

  await $.config.set({
    key: 'verbose',
    value: true,
    previous: false,
    provider: { plugin: 'engine', tier: 'core' },
    origin: { kind: 'composer' },
  })
  expect(await texts($, group())).toEqual(['folded'])
})

test('leaves every other screen alone', async ($, on) => {
  engine(on)
  expect(await texts($, group([call()], { ...PHONE, columns: 100 }))).toEqual(['open'])
  expect(await texts($, group([call()], { ...PHONE, isFullscreen: false }))).toEqual(['open'])
  expect(await texts($, group([call()], { columns: 45, rows: 40 }))).toEqual(['open'])
  expect(await texts($, group([call()], PHONE, 'desktop'))).toEqual(['open'])
})

test('a failed call stays readable under the folded line', async ($, on) => {
  engine(on)
  const output = ['Error: Exit code 1', ...Array.from({ length: 9 }, (_, i) => `trace ${i}`)].join('\n')
  const failed = call({ isErrored: true, input: { command: 'make\ntest' }, output })

  expect(await texts($, group([call(), failed]))).toEqual([
    'folded',
    '✗ Bash make test',
    'Error: Exit code 1\n…\ntrace 6\ntrace 7\ntrace 8',
  ])
})

test('escape codes and error tags do not reach the screen', async ($, on) => {
  engine(on)
  const failed = call({
    tool: 'Read',
    input: { file_path: '/x' },
    isErrored: true,
    output: '<tool_use_error>\x1b[31mgone\x1b[0m\r\n\x07</tool_use_error>',
  })

  expect(await texts($, group([failed]))).toEqual(['folded', '✗ Read /x', 'gone'])
})

test('an interrupted call is listed, and only the last three failures', async ($, on) => {
  engine(on)
  const calls = [1, 2, 3, 4].map(n =>
    call({ input: { command: `c${n}` }, isInterrupted: true, output: 'stopped' }),
  )
  const shown = await texts($, group(calls))

  expect(shown.filter(text => text.startsWith('✗'))).toEqual(['✗ Bash c2', '✗ Bash c3', '✗ Bash c4'])
  expect(shown.at(-1)).toBe('  +1 more failed')
})

test('an error of an unknown shape keeps the group open', async ($, on) => {
  engine(on)
  expect(await texts($, group([call({ isErrored: true, output: { code: 1 } })]))).toEqual(['open'])
})
