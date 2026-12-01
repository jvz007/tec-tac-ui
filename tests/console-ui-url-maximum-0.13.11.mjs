// 0.13.11: the Console web address is checked against the maximum Core reports, not only the built-in 300.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { saveConsoleUiUrl } from '../src/runtime-settings.js'

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')
const sent = []
const api = async (path, options) => { sent.push(JSON.parse(options.body)); return { console_ui_url: { value: 'x', maximum_length: 400, default: '' } } }
const address = (length) => 'https://' + 'x'.repeat(length - 8)

await saveConsoleUiUrl(address(350), { api, maximum: 400 })
assert.equal(sent.length, 1, 'a 350 character https address is accepted when Core reports 400')
await saveConsoleUiUrl(address(400), { api, maximum: 400 })
assert.equal(sent.length, 2, '400 is accepted')
await assert.rejects(() => saveConsoleUiUrl(address(401), { api, maximum: 400 }), /at most 400 characters/)
assert.equal(sent.length, 2, '401 is refused and nothing is sent')

// no maximum given: the default stays 300
await assert.rejects(() => saveConsoleUiUrl(address(301), { api }), /at most 300 characters/)
await saveConsoleUiUrl(address(300), { api })
assert.equal(sent.length, 3)
for (const bad of [0, -1, 'x', 1.5, null]) await assert.rejects(() => saveConsoleUiUrl(address(301), { api, maximum: bad }), /at most 300 characters/, `a bad maximum (${bad}) keeps the default`)

assert.match(read('../src/components/RuntimeSettingsCard.vue'), /saveConsoleUiUrl\([^)]*\{ maximum: consoleUi\.value\?\.maximum_length \}\)/)
console.log('console-ui-url-maximum-0.13.11: PASS')
