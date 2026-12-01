// 0.13.13 (1 December 2026): forms follow-up. Header theme Save bar, refused fields shown in Users and sign-in providers.
import assert from 'node:assert/strict'
import fs from 'node:fs'

// preferences.js imports 'vue', './api' and './runtime-context' without extensions, so load it as session-theme-0.12.98.mjs does.
const fileUrl = (rel) => new URL(rel, import.meta.url).href
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.window = { _env_: { PROD_URL: 'https://api.example.test' }, location: { origin: 'https://ui.example.test' }, dispatchEvent() {}, setTimeout: () => 1, clearTimeout() {} }
globalThis.fetch = async () => ({ ok: true, status: 200, statusText: 'OK', headers: { get: () => 'application/json' }, async json() { return {} }, async text() { return '{}' }, clone() { return this } })
const preferencesSource = fs.readFileSync(new URL('../src/preferences.js', import.meta.url), 'utf8')
  .replace("from 'vue'", `from '${fileUrl('../node_modules/vue/index.mjs')}'`)
  .replace("from './api'", `from '${fileUrl('../src/api.js')}'`)
  .replace("from './runtime-context'", `from '${fileUrl('../src/runtime-context.js')}'`)
const { preferenceState, DEFAULT_USER_PREFERENCES, clearSessionTheme } = await import(`data:text/javascript;base64,${Buffer.from(preferencesSource).toString('base64')}`)

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')

// Part A: PreferencesView dirty check covers the session theme
const prefs = read('../src/views/PreferencesView.vue')
const dirtyLine = prefs.split('\n').find((l) => l.startsWith('const dirty = computed'))
assert.ok(dirtyLine && /sessionThemeUnsaved\.value/.test(dirtyLine) && /draftFrom\(preferenceState\.preferences\)/.test(dirtyLine))
const helperLine = prefs.split('\n').find((l) => l.startsWith('const sessionThemeUnsaved'))
assert.ok(helperLine && /preferenceState\.sessionTheme != null/.test(helperLine) && /preferenceState\.preferences\.appearance\.theme/.test(helperLine))

// Part B: the same expression against the real state
const unsaved = () => preferenceState.sessionTheme != null && preferenceState.sessionTheme !== preferenceState.preferences.appearance.theme
preferenceState.preferences = JSON.parse(JSON.stringify(DEFAULT_USER_PREFERENCES))
const saved = preferenceState.preferences.appearance.theme
const other = saved === 'dark' ? 'light' : 'dark'
preferenceState.sessionTheme = other
assert.equal(unsaved(), true)
preferenceState.sessionTheme = null
assert.equal(unsaved(), false)
preferenceState.sessionTheme = saved
assert.equal(unsaved(), false)
preferenceState.sessionTheme = other
try { await clearSessionTheme() } catch {}
assert.equal(preferenceState.sessionTheme, null)
assert.equal(unsaved(), false)

// Part C: UsersPanel renders every refused field
const users = read('../src/components/access/UsersPanel.vue')
const listOf = (name) => { const start = users.indexOf(`const ${name} = [`); return [...users.slice(start, users.indexOf(']', start)).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]) }
for (const n of [...listOf('CREATE_FIELDS'), ...listOf('EDIT_FIELDS')]) {
  assert.match(users, new RegExp(`<span v-if="fieldErr\.${n}" class="tt-error" role="alert">\{\{ fieldErr\.${n} \}\}</span>`), `${n} is rendered`)
}
for (const n of ['first_name', 'last_name', 'role']) assert.ok((users.match(new RegExp(`v-if="fieldErr\.${n}"`, 'g')) || []).length >= 2, `${n} in create and edit`)
for (const n of ['is_active', 'block_dashboard_login']) assert.match(users, new RegExp(`<span>[^<]*</span><span v-if="fieldErr\.${n}"`))

// Part D: SsoAdminPanel renders name in both modes, and every refused field
const sso = read('../src/components/access/SsoAdminPanel.vue')
assert.match(sso, /providerDialog\.mode === 'add'" class="field"><span>Name[\s\S]*?<FieldError :text="fe\.name" \/><\/label>/)
assert.ok(sso.includes('use another name. <FieldError :text="fe.name" /></p>'), 'refused name shows in edit mode')
for (const k of ['name', 'client_id', 'secret', 'server_url', 'role']) assert.ok(sso.includes(`<FieldError :text="fe.${k}" />`), `${k} rendered`)

console.log('form-follow-up-0.13.13: PASS')
