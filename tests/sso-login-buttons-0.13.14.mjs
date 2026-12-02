// 0.13.14: the sign-in page lists the providers Tactical itself has. No DOM.
import assert from 'node:assert/strict'
import fs from 'node:fs'

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }
globalThis.CustomEvent = class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail } }
globalThis.document = { cookie: 'csrftoken=c', createElement: () => ({ style: {}, children: [], appendChild() {} }), body: { appendChild() {} } }
globalThis.window = { _env_: { PROD_URL: 'https://api.example.test' }, location: { origin: 'https://rmm.example.test', href: 'https://rmm.example.test/' }, dispatchEvent() {} }

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')
const api = await import('../src/api.js')
const { loginSsoEntries, beginLoginSso } = await import('../src/extension-surface-workflows.js')

const json = (body, status = 200) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const good = { status: 200, data: { socialaccount: { providers: [{ id: 'Microsoft-365', name: 'Microsoft 365' }, { id: 'Microsoft-365', name: 'dup' }, { name: 'no id' }, { id: 'google' }] } } }

// (a)
let seen = null
globalThis.fetch = async (url, options = {}) => { seen = { url: new URL(url), options }; return json(good) }
assert.deepEqual(await api.fetchTacticalSsoProviders(), [{ id: 'Microsoft-365', name: 'Microsoft 365' }, { id: 'google', name: 'google' }])
assert.equal(seen.url.pathname, '/_allauth/browser/v1/config/')
assert.equal(seen.options.method, 'GET')
assert.equal(seen.options.credentials, 'include')
for (const f of [
  async () => json({}, 500),
  async () => { throw new TypeError('network') },
  async () => json('{not json'),
  async () => json({ status: 200, data: {} }),
]) {
  globalThis.fetch = f
  assert.deepEqual(await api.fetchTacticalSsoProviders(), [])
}
globalThis.fetch = async () => json(good)
window._env_.PROD_URL = ''
assert.deepEqual(await api.fetchTacticalSsoProviders(), [])
window._env_.PROD_URL = 'https://api.example.test'

// (b)
const modEntries = [
  { id: 'gs.ms', provider_id: 'Microsoft-365', label: 'Microsoft 365' },
  { id: 'gs.okta', provider_id: 'okta', label: 'Okta' },
]
const reg = { list: () => modEntries, begin: async () => 'module' }
const core = [{ id: 'Microsoft-365', name: 'Microsoft 365' }, { id: 'google', name: 'Google' }]
const out = loginSsoEntries(reg, {}, core)
assert.deepEqual(out.map((e) => e.id), ['core:Microsoft-365', 'core:google', 'gs.okta'])
assert.equal(out[0].label, 'Sign in with Microsoft 365')
assert.equal(out[0].provider_id, 'Microsoft-365')
assert.equal(out[0].core, true)
assert.equal(JSON.stringify(loginSsoEntries(reg, {})), JSON.stringify(modEntries))
assert.equal(JSON.stringify(loginSsoEntries(reg, {}, [])), JSON.stringify(modEntries))
assert.deepEqual(loginSsoEntries(null, {}, core).map((e) => e.id), ['core:Microsoft-365', 'core:google'])
// a module's visible() is applied by its registry list(); a hidden entry stays hidden
assert.deepEqual(loginSsoEntries({ list: () => [] }, {}, [{ id: 'x', name: 'X' }]).map((e) => e.id), ['core:x'])

// (c) a Core entry starts the Tactical handshake and never touches the module begin
let moduleBegin = 0
const reg2 = { list: () => [], begin: async () => { moduleBegin += 1; return 'module' } }
const posts = []
globalThis.document.createElement = (tag) => { const n = { tag, style: {}, children: [], appendChild(c) { this.children.push(c) } }; if (tag === 'form') n.submit = () => posts.push(n); return n }
globalThis.fetch = async () => json(good)
const started = await beginLoginSso(reg2, out[0], {}, api.beginTacticalSso)
assert.equal(started.provider_id, 'Microsoft-365')
assert.equal(posts.length, 1)
assert.equal(moduleBegin, 0)
assert.equal(await beginLoginSso(reg2, { id: 'gs.okta', provider_id: 'okta' }, {}), 'module')
assert.equal(moduleBegin, 1)
// a vanished provider reports Tactical's 404 text
globalThis.fetch = async () => json({ status: 200, data: { socialaccount: { providers: [] } } })
await assert.rejects(() => beginLoginSso(reg2, out[0], {}, api.beginTacticalSso), /not currently available/)

// (d) the password form stays; the config read sets no state.error
const panel = read('../src/components/LoginPanel.vue')
assert.match(panel, /fetchTacticalSsoProviders\(\)/)
assert.match(panel, /loginSsoEntries\(ssoProviders, [^\n]*tacticalSsoProviders\.value\)/)
assert.doesNotMatch(panel, /<form[^>]*v-if="[^"]*sso/i)
const mount = panel.slice(panel.indexOf('onMounted('), panel.indexOf('onMounted(') + 200)
assert.doesNotMatch(mount, /state\.error|error\.value/)
assert.match(panel, /error\.value = err\?\.message/)
assert.match(panel, /beginTacticalSso\)/)
assert.match(panel, /clearPendingConsoleRoute\(\)\n\s+savePendingConsoleRoute/)
const apiSrc = read('../src/api.js')
const fetchFn = apiSrc.slice(apiSrc.indexOf('export async function fetchTacticalSsoProviders'), apiSrc.indexOf('function submitBrowserForm'))
assert.doesNotMatch(fetchFn, /state\.error|setError/)

// (f) callback view keeps Tactical's words and Back to sign in
const cb = read('../src/views/SsoCallbackView.vue')
assert.match(cb, /SSO_PROVIDER_ERROR_MESSAGE/)
assert.match(cb, /Back to sign in/)
assert.equal(read('../src/signin-notices.js').includes('There was an error logging into your provider'), true)

console.log('sso-login-buttons-0.13.14: PASS')
