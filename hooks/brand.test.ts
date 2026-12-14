import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

// The engine's session id and cross-session store, faked in memory.
const fake = (on: On) => {
  const kv = new Map<string, unknown>()
  on('session.id', () => ({ value: 'test-session' }))
  on('store.get', (_, e) => ({ value: kv.get(e.key) }))
  on('store.set', (_, e) => (kv.set(e.key, e.value), { value: undefined }))
  on('store.delete', (_, e) => (kv.delete(e.key), { value: undefined }))
  on('store.keys', () => ({ value: [...kv.keys()] }))
}

const TOOL = 'mcp__session-brand__banner'
const BAND = { hasSurvey: false, isWorking: false, maxRows: 10, bodyColumns: 80 } as never

test('the banner tool sets the banner and it draws above the prompt', async ($, on) => {
  fake(on)
  const set = await $.tool.call({ tool: TOOL, name: 'Docs pass', color: '#ff8c00', quote: 'one page at a time' } as never)
  expect(set.deny).toBeUndefined()

  const ui = await $.ui.mount({ plugin: 'session-brand', surface: 'desktop', component: 'AbovePrompt', props: BAND })
  expect((await ui.find({ type: 'Text', text: 'Docs pass' }))?.text).toBe('Docs pass')
  expect(await ui.find({ type: 'Text', text: /one page at a time/ })).toBeDefined()
})

test('a bad colour is refused', async ($, on) => {
  fake(on)
  const set = await $.tool.call({ tool: TOOL, color: 'pink' } as never)
  expect(set.deny).toContain('hex')
})

test('/brand sets and locks, and the session can no longer change it', async ($, on) => {
  fake(on)
  const ran = await $.command.run({ command: 'brand', args: 'Bug hunt #3a86ff | found it' } as never)
  expect(ran.text).toContain('locked')

  const set = await $.tool.call({ tool: TOOL, name: 'nope' } as never)
  expect(set.deny).toContain('locked')
})

test('every 4th prompt carries a hidden nudge, others none', async ($, on) => {
  fake(on)
  let turns = 0
  on('session.turns', () => ({ value: turns }))
  const seen: (readonly string[] | undefined)[] = []
  on('prompt.submit', (_, e) => {
    seen.push(e.context)
    return { text: e.text, context: e.context }
  })
  await $.tool.call({ tool: TOOL, name: 'test' } as never)
  for (turns = 1; turns <= 4; turns++) await $.prompt.submit({ text: 'hi', wait: false, origin: { kind: 'composer' } } as never)
  expect(seen.map(c => (c ?? []).some(s => s.includes('Banner check-in')))).toEqual([false, false, false, true])
})

test('a new name or colour retitles the session with a colour dot; a quote alone does not', async ($, on) => {
  fake(on)
  const titles: string[] = []
  on('tool.call', { tool: 'mcp__ccd_session_mgmt__set_session_title' }, (_, e) => {
    titles.push((e as unknown as { title: string }).title)
    return { result: 'ok' }
  })
  await $.tool.call({ tool: TOOL, name: 'Release prep', color: '#ff2e88' } as never)
  await $.tool.call({ tool: TOOL, quote: 'ship it' } as never)
  await $.tool.call({ tool: TOOL, color: '#3a86ff' } as never)
  expect(titles).toEqual(['🔴 Release prep', '🔵 Release prep'])
})
