// 0.13.12 (1 December 2026): the installer address card on System Configuration (Core 1.18.60). Fake api, plus source checks.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { INSTALLER_ADDRESS_CONFIRMATION, INSTALLER_ADDRESS_REGENERATE_PATH, canRegenerateInstallerAddress, regenerateInstallerAddress } from '../src/installer-address.js'

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')

// Who sees the card: only user.superuser === true.
assert.equal(canRegenerateInstallerAddress({ user: { superuser: true } }), true)
assert.equal(canRegenerateInstallerAddress({ user: { superuser: false, permissions: ['core.runtime_settings.manage'] } }), false)
assert.equal(canRegenerateInstallerAddress({ user: { superuser: 'true' } }), false)
assert.equal(canRegenerateInstallerAddress({}), false)
assert.equal(canRegenerateInstallerAddress(undefined), false)

// The request.
assert.equal(INSTALLER_ADDRESS_REGENERATE_PATH, '/api/tfd/system/installer-address/regenerate/')
const calls = []
const result = await regenerateInstallerAddress({ api: async (path, options) => { calls.push([path, options]); return { regenerated: true, url: 'https://secret.example/x', part: 'abc' } } })
assert.equal(calls.length, 1)
assert.equal(calls[0][0], '/api/tfd/system/installer-address/regenerate/')
assert.equal(calls[0][1].method, 'POST')
assert.deepEqual(JSON.parse(calls[0][1].body), { confirm: true })
assert.deepEqual(Object.keys(calls[0][1]).sort(), ['body', 'method'], 'no hand-built headers')
assert.deepEqual(result, { regenerated: true }, 'only the flag is returned')
assert.deepEqual(await regenerateInstallerAddress({ api: async () => ({}) }), { regenerated: false })

// Core's sentences reach the caller unchanged.
for (const [status, message] of [[400, 'Confirm is required.'], [403, 'Only a superuser can do this.'], [503, 'The installer address could not be changed. The old address still works.']]) {
  await assert.rejects(regenerateInstallerAddress({ api: async () => { throw Object.assign(new Error(message), { status }) } }), (error) => error.message === message && error.status === status)
}

// The confirmation is a plain danger Yes or No.
assert.equal(INSTALLER_ADDRESS_CONFIRMATION.question, 'Make a new installer address?')
assert.equal(INSTALLER_ADDRESS_CONFIRMATION.detail, 'The old address stops working at once. Install commands already copied stop working.')
assert.equal(INSTALLER_ADDRESS_CONFIRMATION.danger, true)

// The card source.
const card = read('../src/components/InstallerAddressCard.vue')
assert.match(card, /useConfirm/)
assert.match(card, /if \(busy\.value \|\| !canRegenerate\.value\) return/)
assert.match(card, /if \(!\(await askConfirm\([^\n]*\)\)\) return\s*\n\s*busy\.value = true/, 'nothing is sent on No')
assert.match(card, /v-if="canRegenerate"/)
assert.match(card, /:disabled="busy"/)
assert.match(card, /class="btn danger"/)
assert.match(card, /failure\?\.message \|\|/)
assert.doesNotMatch(card, /<input|<textarea/, 'no typing')
const template = card.slice(card.indexOf('<template>'))
const bindings = [...template.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)].map((m) => m[1])
assert.ok(bindings.length >= 3, 'the template bindings were found')
assert.deepEqual(bindings.filter((e) => /\b(?:url|part|result|answer)\b/i.test(e.replace(/'[^']*'/g, ''))), [], 'no address from the answer is rendered')
assert.doesNotMatch(card, /console\.|v-html/)

// Mounted on System Configuration, inside the allowed block.
const view = read('../src/views/SystemSettingsView.vue')
assert.match(view, /import InstallerAddressCard from '\.\.\/components\/InstallerAddressCard\.vue'/)
assert.match(view, /<LicensingCard v-if="allowed" \/>\s*<InstallerAddressCard v-if="allowed" \/>\s*<div v-if="!allowed" class="state-inline denied"/, 'under the licensing card, inside the allowed block')

// No storage and no direct fetch.
for (const file of ['../src/installer-address.js', '../src/components/InstallerAddressCard.vue']) {
  const text = read(file)
  assert.doesNotMatch(text, /localStorage|sessionStorage/, file)
  assert.doesNotMatch(text, /\bfetch\(/, file)
  assert.equal(text.includes('\r'), false, `${file} has no CR`)
}
console.log('installer-address-0.13.12: PASS')
