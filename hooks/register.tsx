import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Brand } from '../types'

// One banner per session, drawn above the prompt. The session's own model
// redecorates it through the `banner` tool, nudged every few user prompts.
const brand = atom({ plugin: 'session-brand', key: 'brand' } as const, null)

const TOOL = 'mcp__session-brand__banner'
const DEFAULT_EVERY = 4
const KEEP_SESSIONS = 300
const PALETTE = ['#ff3366', '#ff8c00', '#2bb673', '#3a86ff', '#8338ec', '#e63946', '#00a6a6', '#c9184a', '#6a994e', '#f4a261']
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

const keyOf = async ($: EngineInterface) => `brand:${await $.session.id()}`

const pick = (id: string) => {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length] ?? '#3a86ff'
}

const rgb = (hex: string) => {
  const s = hex.length === 4 ? hex.slice(1).split('').map(c => c + c).join('') : hex.slice(1)
  return [0, 2, 4].map(i => parseInt(s.slice(i, i + 2), 16)) as [number, number, number]
}

// Black or white text, whichever reads on the background.
const ink = (hex: string) => {
  const [r, g, b] = rgb(hex)
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111111' : '#ffffff'
}

// The desktop app doesn't draw the band (no surface attached), so the name also goes to the
// sidebar title with a colour dot. Best effort: outside the desktop app the tool doesn't exist.
const dot = (hex: string) => {
  const [r, g, b] = rgb(hex).map(v => v / 255) as [number, number, number]
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  if (max - min < 0.15) return max > 0.6 ? '⚪' : '⚫'
  const h = (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60
  if (h < 20 || h >= 330) return '🔴'
  if (h < 45) return max < 0.55 ? '🟤' : '🟠'
  if (h < 70) return '🟡'
  if (h < 165) return '🟢'
  if (h < 250) return '🔵'
  return '🟣'
}

const retitle = async ($: EngineInterface, b: Brand) => {
  try {
    await $.tool.call({ tool: 'mcp__ccd_session_mgmt__set_session_title', session_id: 'self', title: `${dot(b.color)} ${b.name}` } as never)
  } catch {
    // not in the desktop app, or the person kept their own title
  }
}

const save = async ($: EngineInterface, next: Brand) => {
  await update($, brand, () => next)
  const key = await keyOf($)
  const isNew = (await $.store.get(key)) === undefined
  await $.store.set(key, next)
  if (isNew) {
    const old = (await $.store.keys()).filter(k => k.startsWith('brand:'))
    for (const k of old.slice(0, Math.max(0, old.length - KEEP_SESSIONS))) await $.store.delete(k)
  }
}

const every = async ($: EngineInterface) => {
  const n = await $.store.get('every')
  return typeof n === 'number' ? n : DEFAULT_EVERY
}

const describe = (b: Brand | null) =>
  b ? `"${b.name}" on ${b.color}${b.quote ? `, line: "${b.quote}"` : ', no line'}` : 'not set yet'

const USAGE = [
  '/brand <name> [#hex] [| line]   set it yourself, e.g. /brand Docs pass #ff8c00 | one page at a time',
  '/brand lock | unlock            stop or allow the session changing it',
  '/brand hide | show              hide or show the banner',
  '/brand every <n>                nudge the session every n prompts (0 = never; all sessions)',
  '/brand reset                    clear it',
].join('\n')

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'brand',
      description: "Set or lock this session's banner",
      argumentHint: '[name] [#hex] [| line]',
    })
    await $.tool.register({
      name: 'banner',
      description:
        "This session's banner, a coloured strip above the prompt in the user's app. It's yours to decorate: " +
        'a short name for the session (also its sidebar title, with a colour dot), a background colour, and a line (a word, quote, quip or motto) that fits ' +
        "what you've worked on or found. Have fun with it. Only fields you pass change; one call is enough.",
      inputSchema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Session name, up to 32 characters' },
          color: { type: 'string', description: 'Background colour as hex, e.g. #ff3366 (text colour is automatic)' },
          quote: { type: 'string', description: 'A word, quote or quip, up to 90 characters; "" clears it' },
        },
      },
      isDeferred: false,
    })
    if ((await read($, brand)) === null) {
      const kept = await $.store.get(await keyOf($))
      if (kept) await update($, brand, () => kept as Brand)
    }

    return next(e)
  })

  on('tool.call', { tool: TOOL }, async ($, e) => {
    const input = e as unknown as { name?: string; color?: string; quote?: string }
    const now = await read($, brand)
    if (now?.isLocked) return { deny: 'The user locked this banner (/brand unlock frees it).' }
    if (input.color !== undefined && !HEX.test(input.color)) return { deny: `Colour must be hex like #ff3366, got "${input.color}".` }
    const id = await $.session.id()
    const b: Brand = {
      name: (input.name ?? now?.name ?? 'session').trim().slice(0, 32) || 'session',
      color: input.color ?? now?.color ?? pick(id),
      quote: (input.quote ?? now?.quote ?? '').trim().slice(0, 90),
      isLocked: false,
      isHidden: now?.isHidden ?? false,
    }
    await save($, b)
    if (b.name !== now?.name || b.color !== now?.color) await retitle($, b)

    return { result: `Banner is now ${describe(b)}.` }
  })

  // Every few prompts, a hidden note invites the session to redecorate.
  on('prompt.submit', async ($, e, next) => {
    const n = await every($)
    const b = await read($, brand)
    const turns = await $.session.turns()
    const isDue = n > 0 && !b?.isLocked && turns > 0 && (b === null || turns % n === 0)
    if (!isDue) return next(e)
    const note =
      `Banner check-in (session-brand mod): your banner is ${describe(b)}. If what this session has been doing ` +
      'suggests a better name, colour or line, update it with the banner tool in one quick call while you work. ' +
      "Skip it if nothing fits, and there's no need to mention it."

    return next({ ...e, context: [...(e.context ?? []), note] })
  })

  on('command.run', { command: 'brand' }, async ($, e) => {
    const args = e.args.trim()
    const now = await read($, brand)
    const word = args.toLowerCase()
    if (args === '') return { text: `Banner: ${describe(now)}${now?.isLocked ? ' (locked)' : ''}\n\n${USAGE}` }
    if (word === 'reset') {
      await update($, brand, () => null)
      await $.store.delete(await keyOf($))
      return { text: 'Banner cleared.' }
    }
    const every_ = /^every\s+(\d+)$/.exec(word)
    if (every_) {
      await $.store.set('every', Number(every_[1]))
      return { text: Number(every_[1]) ? `Sessions get a banner nudge every ${every_[1]} prompts.` : 'Banner nudges off.' }
    }
    const id = await $.session.id()
    const base: Brand = now ?? { name: 'session', color: pick(id), quote: '', isLocked: false, isHidden: false }
    const flags: Record<string, Partial<Brand>> = {
      lock: { isLocked: true },
      unlock: { isLocked: false },
      hide: { isHidden: true },
      show: { isHidden: false },
    }
    if (flags[word]) {
      await save($, { ...base, ...flags[word] })
      return { text: `Banner ${word === 'show' ? 'shown' : word === 'hide' ? 'hidden' : `${word}ed`}.` }
    }
    const [head = '', ...rest] = args.split('|')
    const color = head.split(/\s+/).find(t => HEX.test(t))
    const name = head.split(/\s+/).filter(t => t && !HEX.test(t)).join(' ').slice(0, 32)
    const b: Brand = {
      ...base,
      name: name || base.name,
      color: color ?? base.color,
      quote: rest.length ? rest.join('|').trim().slice(0, 90) : base.quote,
      isLocked: true,
    }
    await save($, b)
    await retitle($, b)

    return { text: `Banner set to ${describe(b)} and locked (/brand unlock lets the session change it).` }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const b = await read($, brand)
    if (e.props.hasSurvey || b === null || b.isHidden) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    const fg = ink(b.color)

    return (
      <Box backgroundColor={b.color} paddingX={1}>
        <Text bold color={fg} backgroundColor={b.color}>
          {b.name}
        </Text>
        {b.quote !== '' && (
          <Text italic color={fg} backgroundColor={b.color} wrap="truncate-end">
            {'  '}“{b.quote}”
          </Text>
        )}
      </Box>
    )
  })
}
