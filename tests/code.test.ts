import { expect, test } from 'claude-code/testing'

const wideBlock = {
  plugin: 'narrow-fit',
  component: 'CodeBlock',
  requestId: 'code',
  surface: 'terminal',
  viewport: { columns: 45, rows: 40, isFullscreen: true },
  props: { language: 'mermaid', source: 'x'.repeat(80), isClosed: true },
} as never

test('a block that another mod draws stays as that mod drew it', async ($, on) => {
  on('ui.render', ($, e) => $.ui.resolve(e).Text({ children: 'diagram' }))
  const ui = await $.ui.mount(wideBlock)

  expect(await ui.drawn()).toMatchObject({ type: 'Text' })
  await ui.unmount()
})

test('wraps a closed code block only where Claude Code would cut it', async ($, on) => {
  const drawn = async (source: string, columns = 45, over: object = {}, isFullscreen = true) => {
    const ui = await $.ui.mount({
      plugin: 'narrow-fit',
      component: 'CodeBlock',
      requestId: 'code',
      surface: 'terminal',
      viewport: { columns, rows: 40, isFullscreen },
      props: { language: 'sh', source, isClosed: true, ...over },
    } as never)
    const tree = await ui.drawn()
    await ui.unmount()

    return tree
  }
  const wide = `ls\n${'x'.repeat(44)}`

  expect(await drawn(wide)).toMatchObject({
    type: 'Code',
    props: { source: wide, language: 'sh', wrap: 'wrap' },
  })
  expect(await drawn(`\t${'x'.repeat(40)}`)).toMatchObject({ type: 'Code' })
  // 43 columns fit at 45: this is what Claude Code 2.1.358 showed on screen.
  expect(await drawn('x'.repeat(43))).toMatchObject({ type: 'engine' })
  expect(await drawn(wide, 45, { isClosed: false })).toMatchObject({ type: 'engine' })
  expect(await drawn(wide, 45, {}, false)).toMatchObject({ type: 'engine' })
  expect(await drawn('x'.repeat(200), 100)).toMatchObject({ type: 'engine' })
})
