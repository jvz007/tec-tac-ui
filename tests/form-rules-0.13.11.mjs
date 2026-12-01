// 0.13.11: the forms rule. Required fields are marked, a field a 400 refuses is marked with its reason, a refused key with no
// field is named, and one Save bar says what it saves. Pure helpers in node, kit parts rendered to a string, the loader and the
// source of each Core form checked.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')
const forms = await import(new URL('../src/form-errors.js', import.meta.url).href)
const kit = await import(new URL('../src/shared-kit.js', import.meta.url).href)
const shared = await import(new URL('../src/shared-components.js', import.meta.url).href)
const { fieldErrors, missingRequired, refusalNote, formsHelpers } = forms
const ssr = (component, props, slots) => renderToString(createSSRApp({ render: () => h(component, props, slots) }))

// ---- fieldErrors: the shapes Core and modules send ----
const err = (payload) => Object.assign(new Error('Bad request'), { status: 400, payload })
let r = fieldErrors(err({ fields: { name: 'Too long.', colour: ['Not a colour.', 'Pick another.'] } }), { fields: ['name'] })
assert.deepEqual(r.byField, { name: 'Too long.' })
assert.deepEqual(r.unplaced, [{ field: 'colour', message: 'Not a colour. Pick another.' }])
assert.equal(r.summary, 'Also refused: colour (Not a colour. Pick another.). This page has no field for it.')

r = fieldErrors(err({ errors: { username: ['Taken.'] }, detail: 'Invalid' }), { fields: ['username', 'password'] })
assert.deepEqual(r.byField, { username: 'Taken.' })
assert.equal(r.summary, '')

r = fieldErrors(err({ errors: [{ field: 'email', message: 'Not an address.' }, { field: 'role', message: 'Unknown role.' }] }), { fields: ['email'] })
assert.deepEqual(r.byField, { email: 'Not an address.' })
assert.deepEqual(r.unplaced.map((x) => x.field), ['role'])

r = fieldErrors(err({ name: ['This field is required.'], expiration: ['Past date.'], detail: 'x', code: 'invalid', message: 'm', non_field_errors: ['general'] }), { fields: ['name', 'expiration'] })
assert.deepEqual(r.byField, { name: 'This field is required.', expiration: 'Past date.' }, 'detail, code, message and non_field_errors stay the general message')
assert.deepEqual(r.unplaced, [])

for (const bad of [null, undefined, {}, { payload: null }, { payload: 'text' }, { payload: [] }, { payload: { detail: 'only general' } }]) {
  const out = fieldErrors(bad, { fields: ['a'] })
  assert.deepEqual(out, { byField: {}, unplaced: [], summary: '' })
}
assert.deepEqual(fieldErrors(err({ a: ['x'] })).unplaced.map((x) => x.field), ['a'], 'no field list: every refused key is unplaced')

// refusalNote
assert.equal(refusalNote(err({}), { byField: {}, summary: '' }, 'Fallback.'), 'Bad request')
assert.equal(refusalNote({}, { byField: {}, summary: '' }, 'Fallback.'), 'Fallback.')
assert.match(refusalNote(err({}), { byField: { a: 'x' }, summary: '' }), /Each one is marked with its reason/)
assert.match(refusalNote(err({}), { byField: {}, summary: 'Also refused: k (r). This page has no field for it.' }), /Also refused: k/)

// ---- missingRequired ----
assert.deepEqual(missingRequired({ a: '', b: '  ', c: null, d: 0, e: false, f: [], g: 'x' }, ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']), ['a', 'b', 'c', 'f', 'h'])
assert.deepEqual(missingRequired(null, ['a']), ['a'])
assert.deepEqual(missingRequired({}, null), [])
assert.ok(Object.isFrozen(formsHelpers))

// ---- FormRow: required mark, markup unchanged without it ----
let html = await ssr(kit.FormRow, { label: 'Name', required: true, forId: 'n' }, { default: () => h('input', { id: 'n' }) })
assert.ok(html.includes('class="tt-req"') && html.includes('required</span>') && html.includes('aria-hidden="true"'), 'a star and hidden text')
html = await ssr(kit.FormRow, { label: 'Timeout', hint: 'Minutes', forId: 'to' })
assert.ok(html.includes('<label for="to">Timeout<small>Minutes</small></label>') && !html.includes('tt-req'), 'no new markup without required')
html = await ssr(kit.FormRow, { label: '<b>x</b>', required: true })
assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'), 'the label is text')

// ---- FormSaveBar ----
const Bar = kit.FormSaveBar
assert.equal(await ssr(Bar, { label: 'Save settings', dirty: false }), '<!---->', 'hidden when nothing changed')
html = await ssr(Bar, { label: 'Save connection settings', dirty: true, summary: '2 changes' })
assert.ok(html.includes('tt-savebar') && html.includes('Save connection settings') && html.includes('2 changes') && html.includes('Discard'))
html = await ssr(Bar, { label: 'Save x', dirty: true, canSave: false, disabledReason: 'Fill in Name first.' })
assert.ok(html.includes('disabled') && html.includes('title="Fill in Name first."'))
html = await ssr(Bar, { label: 'Save x', dirty: true, saving: true })
assert.ok(html.includes('Saving…'))
html = await ssr(Bar, { label: '<i>x</i>', dirty: true })
assert.ok(html.includes('&lt;i&gt;x&lt;/i&gt;'), 'text only')
// events: the bar only emits
const emitted = []
const vnode = Bar.setup({ label: 'Save x', dirty: true, saving: false, canSave: true, summary: '', disabledReason: '' }, { emit: (name) => emitted.push(name) })()
const buttons = vnode.children.filter((c) => c && c.type === 'button')
assert.equal(buttons.length, 2)
buttons[0].props.onClick()
buttons[1].props.onClick()
assert.deepEqual(emitted, ['discard', 'save'])

// ---- the registry ----
assert.ok(Object.isFrozen(shared.sharedComponents.FormSaveBar) && Object.isFrozen(shared.sharedComponents.FormSaveBar.props))
const kitSrc = read('../src/shared-kit.js').replace(/\/\/.*$/gm, '')
assert.ok(!/confirm\(|context\.confirm|localStorage|sessionStorage/.test(kitSrc.slice(kitSrc.indexOf('export const FormSaveBar'), kitSrc.indexOf('export const EditorWindow'))), 'the bar neither confirms nor stores')
const formsSrc = read('../src/form-errors.js')
assert.ok(!/innerHTML|v-html|localStorage|sessionStorage/.test(formsSrc))

// ---- the loader: context.forms for authenticated modules, not for registerPublic ----
const entry = (code) => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
const loaderSource = read('../src/module-loader.js').replace("import * as Vue from 'vue'", 'const Vue = {}')
const loader = await import(`data:text/javascript;base64,${Buffer.from(loaderSource).toString('base64')}`)
const runtime = {
  app: {},
  router: { currentRoute: { value: { path: '/' } }, getRoutes: () => [], addRoute: () => () => {}, replace: async () => {} },
  state: { context: { permissions: [], user: { superuser: true, id: 9 } }, contextSource: 'backend' },
  addNavigation() {},
  removeNavigation() {},
  components: shared.sharedComponents,
  forms: formsHelpers,
  publicApi: async () => ({}),
}
const loaded = await loader.loadUiModules(runtime, [{ id: 'formuser', entry: entry('export default { register(ctx) { globalThis.__forms = ctx.forms; globalThis.__bar = ctx.components.FormSaveBar } }'), permissions: [], allowed: true }], { timeoutMs: 500 })
assert.deepEqual(loaded.loaded, ['formuser'])
assert.equal(globalThis.__forms, formsHelpers)
assert.equal(typeof globalThis.__forms.fieldErrors, 'function')
assert.throws(() => { globalThis.__forms.fieldErrors = null }, TypeError)
assert.equal(globalThis.__bar, shared.sharedComponents.FormSaveBar)
const publicEntry = entry('export default { registerPublic(ctx) { globalThis.__pub = Object.keys(ctx) } }')
const publicLoaded = await loader.loadPublicUiModules(runtime, [{ id: 'pubmod', public: { entry: publicEntry, base_path: '/public/pubmod' } }])
assert.deepEqual(publicLoaded.loaded, ['pubmod'])
assert.equal(globalThis.__pub.includes('forms'), false, 'registerPublic gets no forms')
assert.match(read('../src/main.js'), /forms: formsHelpers/)

// ---- Core's own forms ----
const prefs = read('../src/views/PreferencesView.vue')
assert.ok(!/@click="save">/.test(prefs), 'no header Save button')
assert.match(prefs, /<FormSaveBar[^>]*label="PREFERENCES_SAVE_LABEL"|:label="PREFERENCES_SAVE_LABEL"/)
assert.match(prefs, /Save preferences \(theme, text size, menu and dashboards\)/)
assert.ok(prefs.indexOf('<FormSaveBar') > prefs.indexOf('preferences-layout'), 'the bar sits below the cards')
const users = read('../src/components/access/UsersPanel.vue')
const keys = read('../src/components/access/ApiKeysPanel.vue')
const resources = read('../src/views/ResourcesView.vue')
const sso = read('../src/components/access/SsoAdminPanel.vue')
for (const [name, src] of [['UsersPanel', users], ['ApiKeysPanel', keys], ['ResourcesView', resources], ['SsoAdminPanel', sso]]) {
  assert.match(src, /from '(\.\.\/)+form-errors'/, `${name} imports the helpers`)
  assert.match(src, /fieldErrors\(/, `${name} maps a refusal to fields`)
  assert.match(src, /class="tt-req"|<RequiredMark/, `${name} marks required fields`)
  assert.match(src, /tt-invalid/, `${name} highlights a refused field`)
  assert.match(src, /refusalNote\(/, `${name} names a refused key with no field`)
}
assert.match(users, /missingRequired\(createForm, \['username', 'password'\]\)/)
assert.match(users, /:title="createWhy \|\| undefined"/, 'Create user says why it is off')
assert.match(resources, /Fill in Client name first/)

// ---- the Core settings form: address length uses Core's maximum (see console-ui-url-maximum-0.13.11.mjs) ----
assert.match(read('../src/components/RuntimeSettingsCard.vue'), /maximum: consoleUi\.value\?\.maximum_length/)

// ---- docs name the new parts ----
const components = read('../docs/module-components.md')
const standards = read('../docs/ui-design-standards.md')
for (const word of ['FormSaveBar', 'required', 'context.forms']) assert.ok(components.includes(word), `module-components.md names ${word}`)
for (const word of ['FormSaveBar', 'required', 'context.forms', 'Also refused']) assert.ok(standards.includes(word), `ui-design-standards.md names ${word}`)

// ---- CSS: existing tokens only ----
const css = read('../src/styles.css')
const block = css.slice(css.indexOf('/* 0.13.11: forms rule'), css.indexOf('/* ==== end of the component kit ==== */'))
assert.ok(block.includes('.tt-req') && block.includes('.tt-savebar') && block.includes('.tt-invalid'))
assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(block), 'no raw colour in the new rules')

console.log('form-rules-0.13.11: PASS')
