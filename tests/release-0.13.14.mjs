// 0.13.14 (2 December 2026): SSO buttons on the sign-in page. This release test replaces release-0.13.12.mjs.
// There is no git call here. The three version files and the lock agree at 0.13.14, the Core requirement is ">=1.18.61,<2.0.0",
// the root notes are the 0.13.14 ones, earlier notes are kept under docs/releases, touched files keep their line endings (LF).
import assert from 'node:assert/strict'
import fs from 'node:fs'

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8')
const exists = (p) => fs.existsSync(new URL(p, import.meta.url))

const manifest = JSON.parse(read('../tec_tac_package.json'))
const pkg = JSON.parse(read('../package.json'))
const lock = JSON.parse(read('../package-lock.json'))
const version = read('../VERSION').trim()

assert.equal(version, '0.13.14')
assert.equal(pkg.version, version)
assert.equal(manifest.version, version)
assert.equal(lock.version, version)
assert.equal(lock.packages[''].version, version)
assert.equal(manifest.requires['tec-tac-framework'], '>=1.18.61,<2.0.0', 'the Core requirement is the Core this was built against')
// tec-tac-release.json is written and signed when the package is packed, so it is not checked here.

const notes = read('../RELEASE_NOTES_0.13.14.md')
assert.equal(notes.split(/\r?\n/, 1)[0], '# UI 0.13.14')
assert.match(notes, /Requires Core 1.18.61 or later/)
assert.match(notes, /## Assumptions/)
assert.match(notes, /## Checks/)
assert.match(notes, /## Dev-server checklist/)
assert.match(notes, /PASS/)
assert.match(notes, /FAIL/)
assert.match(notes, /Send back/)
assert.match(notes, /single sign-on|SSO/i)
assert.equal(exists('../docs/releases/RELEASE_NOTES_0.13.13.md'), true, 'the 0.13.13 notes are kept in docs/releases')
assert.equal(exists('../RELEASE_NOTES_0.13.12.md'), false, 'no 0.13.12 notes remain at the root')
assert.equal(exists('../docs/releases/RELEASE_NOTES_0.13.12.md'), true, 'the 0.13.12 notes are kept in docs/releases')
assert.equal(exists('../docs/releases/RELEASE_NOTES_0.13.11.md'), true, 'the 0.13.11 notes are kept in docs/releases')
assert.equal(exists('../docs/releases/RELEASE_NOTES_0.13.10.md'), true, 'the 0.13.10 notes are kept in docs/releases')
assert.doesNotMatch(notes, /Poppins|Inter\b/, 'no brand fonts in product notes')
assert.equal(exists('../docs/releases/RELEASE_NOTES_0.13.5.md'), true, 'the 0.13.5 notes are kept in docs/releases')
assert.equal(exists('../docs/releases/RELEASE_NOTES_0.13.4.md'), true, 'the 0.13.4 notes are kept in docs/releases')
assert.equal(exists('../RELEASE_NOTES_0.13.5.md'), false, 'no 0.13.5 notes remain at the root')
assert.equal(exists('./release-0.13.12.mjs'), false, 'the old release test is replaced by this one')
assert.doesNotMatch(read('./release-0.13.14.mjs').replace(/\/\/.*$/gm, '').replace(/assert\.[^\n]*/g, ''), /child_process|execFileSync|execSync/, 'no git or shell call')

assert.equal(pkg.scripts.test, 'node tests/run-all.mjs')
const { ENTRIES } = await import('./run-all.mjs')
assert.ok(ENTRIES.includes('node tests/release-0.13.14.mjs'))
for (const name of ['console-certificates-0.13.6', 'console-certificates-page-0.13.6', 'console-certificate-validity-0.13.6', 'console-certificates-enrol-link-0.13.7', 'console-sign-in-0.13.8', 'console-sign-in-route-0.13.8', 'console-enrol-0.13.8', 'console-sessions-label-0.13.8', 'console-certificates-hint-0.13.8', 'console-ui-url-0.13.9', 'console-sign-in-route-0.13.9', 'console-ui-url-bare-host-0.13.10', 'form-rules-0.13.11', 'console-ui-url-maximum-0.13.11', 'installer-address-0.13.12', 'form-follow-up-0.13.13']) {
  assert.ok(ENTRIES.includes(`node tests/${name}.mjs`), `${name} is in the runner`)
}
assert.ok(ENTRIES.includes('node tests/roles-permission-label-0.13.5.mjs'))
for (const entry of ENTRIES) assert.equal(exists(`../${entry.split(' ')[1]}`), true, `${entry} exists`)
assert.equal(new Set(ENTRIES).size, ENTRIES.length, 'no entry is listed twice')

for (const file of ['../VERSION', '../package.json', '../package-lock.json', '../tec_tac_package.json', '../RELEASE_NOTES_0.13.14.md', '../src/installer-address.js', './sso-login-buttons-0.13.14.mjs', '../src/extension-surface-workflows.js', '../src/api.js', '../docs/module-sso.md', '../src/help/articles/api-keys-sso.md', '../src/components/InstallerAddressCard.vue', '../src/views/SystemSettingsView.vue', '../src/views/PreferencesView.vue', '../src/components/access/UsersPanel.vue', '../src/components/access/SsoAdminPanel.vue', './installer-address-0.13.12.mjs', '../src/form-errors.js', '../src/console-certificates.js', '../src/console-handoff.js', '../src/views/ConsoleSignInView.vue', '../src/views/ConsoleEnrolView.vue', '../src/views/SsoCallbackView.vue', '../src/components/LoginPanel.vue', '../src/components/access/AdminSessionsPanel.vue', '../src/access.js', '../src/App.vue', '../src/help/articles/console-certificates.md', '../src/views/ConsoleCertificatesView.vue', '../src/views/MyAccountView.vue', '../src/router.js', '../src/core-navigation.js', '../src/runtime-settings.js', '../src/components/RuntimeSettingsCard.vue', '../src/components/ConsoleCertificatesCard.vue', './release-0.13.14.mjs', './form-rules-0.13.11.mjs', './run-all.mjs', './api-contract-routes-0.12.58-1.mjs']) {
  assert.equal(read(file).includes('\r'), false, `${file} has no CR`)
}
console.log('release-0.13.14: PASS')
