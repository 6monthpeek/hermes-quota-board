// node --test tests/
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const source = readFileSync(new URL('../desktop/plugin.js', import.meta.url), 'utf8')
const imports = source.split('\n').filter(l => l.startsWith('import '))
const calls = []
let answers = () => ({ providers: [] })
globalThis.__sdk = {
  atom: v => ({ get: () => v, set: n => (v = n) }),
  host: {
    request: async (method, params) => {
      calls.push([method, params])
      return answers(params)
    }
  },
  Switch: 'Switch',
  useI18n: () => ({ locale: globalThis.__locale || 'en' }),
  useValue: a => a.get(),
  useQuery: () => globalThis.__query,
  useRef: v => ({ current: v }),
  jsx: (type, props, key) => ({ type, props, key }),
  jsxs: (type, props, key) => ({ type, props, key })
}
const names = 'kindOf, untouched, sort, read, live, forOthers, share, shared, $share, refresh, Pane, Preferences, TEXT, LOGOS'
const text =
  `const { ${Object.keys(globalThis.__sdk).join(', ')} } = globalThis.__sdk\n` +
  source.replace(/^import .*$/gm, '') +
  `\nexport { ${names} }`
const p = await import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`)

/** All that is drawn, as text. */
function drawn(node) {
  if (node == null || node === false) return ''
  if (Array.isArray(node)) return node.map(drawn).join('|')
  if (typeof node !== 'object') return String(node)
  return typeof node.type === 'function' ? drawn(node.type(node.props)) : drawn(node.props?.children)
}
const now = Date.parse('2027-01-01T12:00:00Z')
const at = h => new Date(now + h * 3_600_000).toISOString()
const w = (label, used_percent, h) => ({ label, used_percent, resets_at: h == null ? null : at(h) })
const row = (slug, usage, more) => ({ slug, name: slug.toUpperCase(), authenticated: true, usage, ...more })
const codex = row('openai-codex', {
  accounts: [
    { id: 'a', label: 'someone@example.com', state: 'ready', windows: [w('Session', 9.04, 2), w('Weekly', 2, 100)] },
    { id: 'b', label: 'Work', state: 'limited', resets_at: at(50), windows: [w('Session', 100, 1), w('Weekly', 61, 50)] }
  ]
})

test('it only takes what a listed plugin may use', () => {
  assert.deepEqual(imports.map(l => l.match(/'([^']+)'/)[1]), ['@hermes/plugin-sdk', 'react', 'react/jsx-runtime'])
  for (const never of ['window.', 'document.', 'hermesDesktop', 'eval(', 'localStorage']) assert.ok(!source.includes(never), never)
  assert.ok(!/\bfetch\(/.test(source))
})
test('what the windows are', () => {
  const of = l => [p.kindOf(l).kind, p.kindOf(l).minutes]
  assert.deepEqual(['Session', '5h', 'Current week', 'Weekly', 'Monthly', 'Daily', 'Opus week', '12h', '3d', 'Credits'].map(of), [
    ['session', 300], ['session', 300], ['week', 10080], ['week', 10080], ['month', 43200], ['day', 1440], ['opus', 10080], ['', 720], ['', 4320], ['', 0]
  ])
  assert.ok(p.untouched(w('5h', 0, 5), now) && p.untouched(w('Session', 0), now))
  assert.ok(!p.untouched(w('5h', 0, 3), now) && !p.untouched(w('5h', 4, 5), now) && !p.untouched(w('Weekly', 0), now))
})
test('who reports a quota, who will and who does not', () => {
  const s = p.sort({
    providers: [
      codex,
      row('nous', { windows: [w('Monthly', 40, 300)] }),
      row('zai', { last_known: { windows: [w('5h', 3, 1)] } }),
      row('xai-oauth', null, { usage_pending: true }),
      row('deepseek', null),
      row('minimax', null, { authenticated: false }),
      null
    ]
  })
  assert.deepEqual(s.sections.map(x => [x.name, x.accounts.length, x.accounts[0].state]), [['Codex', 2, 'ready'], ['Nous Portal', 1, 'ready'], ['ZAI', 1, 'stale']])
  assert.deepEqual([s.waiting.map(x => x.name), s.silent.map(x => x.name)], [['Grok'], ['DEEPSEEK']])
  assert.deepEqual(p.sort(undefined), { sections: [], waiting: [], silent: [] })
})
test('those that are only asked on demand are asked now and then', async () => {
  const ask = usage => ({ providers: [row('commandcode', { on_demand: true, ...usage })] })
  answers = params => (params.picker_usage ? ask({ windows: [w('5h', 30, 2)] }) : ask({}))
  calls.length = 0
  p.live.at = 0
  assert.equal((await p.read()).sections[0].accounts[0].windows[0].used_percent, 30)
  assert.equal((await p.read()).sections.length, 1, 'what it has said stays')
  assert.equal(calls.filter(c => c[1].picker_usage).length, 1)
  await p.read(true)
  assert.equal(calls.filter(c => c[1].picker_usage).length, 2)
})
test('others get numbers, and no address', () => {
  const { sections } = p.sort({ providers: [codex, row('zai', { last_known: { windows: [w('5h', 3, 1)] } }), row('anthropic', { windows: [w('Current session', 12, 1), w('Opus week', 90, 9)] })] })
  const all = p.forOthers(sections, now)
  const s = h => Math.floor(now / 1000) + h * 3600
  assert.deepEqual(all, {
    format: 'usage-limits',
    version: 1,
    at: s(0),
    accounts: [
      { provider: 'openai-codex', name: 'Codex', account: '1', windows: [{ minutes: 300, used: 9, resets: s(2) }, { minutes: 10080, used: 2, resets: s(100) }] },
      { provider: 'openai-codex', name: 'Codex', account: 'Work', windows: [{ minutes: 300, used: 100, resets: s(1) }, { minutes: 10080, used: 61, resets: s(50) }] },
      { provider: 'anthropic', name: 'Claude Code', account: '', windows: [{ minutes: 300, used: 12, resets: s(1) }] }
    ]
  })
  assert.ok(!JSON.stringify(all).includes('@'))
})
test('the file is written when there is something new, and emptied when nobody may read it', async () => {
  const files = []
  const ctx = { files: { dataFolder: 'data', writeText: async (...a) => (files.push(a), { ok: true }) } }
  const { sections } = p.sort({ providers: [codex] })
  await p.share(ctx, sections, now)
  await p.share(ctx, sections, now + 60_000)
  assert.equal(files.length, 1)
  assert.deepEqual(files[0].slice(0, 2), ['data', 'usage-limits.json'])
  await p.share(ctx, sections, now + 300_000)
  assert.equal(files.length, 2, 'its time is what tells how old it is')
  p.$share.set(false)
  await p.share(ctx, sections, now + 301_000)
  assert.deepEqual(JSON.parse(files[2][2]).accounts, [])
  p.$share.set(true)
  await p.share({}, sections, now)
  answers = () => { throw new Error('no gateway') }
  await p.refresh(ctx)
  assert.equal(files.length, 3, 'an app without files, or a gateway that is gone, is no error')
})
test('the pane says it in both languages', () => {
  globalThis.__query = { data: p.sort({ providers: [codex, row('deepseek', null)] }), refetch() {}, dataUpdatedAt: now }
  const en = drawn(p.Pane({ ctx: {} }))
  for (const t of ['Quotas', 'Codex', '2 accounts', 'someone@example.com', '5 hours', '91% left', 'Limited', '0% left', 'Opens again', 'Report no quota:', 'DEEPSEEK']) assert.ok(en.includes(t), `${t}: ${en}`)
  globalThis.__locale = 'tr'
  const tr = drawn(p.Pane({ ctx: {} }))
  for (const t of ['Kotalar', '2 hesap', '5 saatlik', '%91 kaldı', 'Limitli', 'tekrar açılır']) assert.ok(tr.includes(t), `${t}: ${tr}`)
  globalThis.__query = { isError: true, refetch() {} }
  assert.ok(drawn(p.Pane({ ctx: {} })).includes('Kotalar okunamadı'))
  assert.deepEqual(Object.keys(p.TEXT.tr), Object.keys(p.TEXT.en))
})
test('it registers a pane and a page, and keeps the choice', () => {
  const got = { stored: { share: false } }
  const ctx = {
    storage: { get: (k, d) => got.stored[k] ?? d, set: (k, v) => (got.stored[k] = v) },
    register: c => (got.pane = c),
    registerSettingsPage: c => (got.page = c),
    setTimeout: () => {},
    setInterval: (_, ms) => (got.every = ms)
  }
  p.default.register(ctx)
  assert.deepEqual([got.pane.area, got.page.title, got.every, p.$share.get()], ['panes', 'Quota Board', 300_000, false])
  const s = p.Preferences({ ctx }).props.children[1]
  s.props.onCheckedChange(true)
  assert.ok(got.stored.share && p.$share.get())
})
