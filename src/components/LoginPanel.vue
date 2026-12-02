<script setup>
import { computed, inject, nextTick, onMounted, ref, watch } from 'vue'
import {
  beginTacticalSso,
  checkTacticalCredentials,
  fetchTacticalSsoProviders,
  clearTacticalSession,
  loginTacticalWithTotp,
  loginTacticalWithBackupCode,
  setupTacticalTotp,
  tecTacTotpIssuer,
} from '../api'
import { copyTextWithFeedback } from '../copy-feedback'
import { SETUP_SESSION_REQUIRED_CODE, enrollmentSetupErrorMessage, signInErrorMessage } from '../mfa-enrollment'
import { loginSsoEntries, beginLoginSso } from '../extension-surface-workflows'
import { state } from '../state'
import { sessionEndedMessage } from '../signin-notices'
import { clearPendingConsoleRoute, savePendingConsoleRoute } from '../console-handoff'
import LoginSsoProviders from './LoginSsoProviders.js'

const uiVersion = __TEC_TAC_UI_VERSION__
const ssoProviders = inject('tecTacSsoProviders', null)
const ssoBusyId = ref('')
const username = ref('')
const password = ref('')
const twofactor = ref('')
const backupCode = ref('')
const step = ref('credentials')
// Tactical's own provider list, read once when the sign-in page opens (0.13.14). Empty on any failure; the password form never depends on it.
const tacticalSsoProviders = ref([])
onMounted(async () => { tacticalSsoProviders.value = await fetchTacticalSsoProviders() })
const ssoEntries = computed(() => loginSsoEntries(ssoProviders, { location: window.location, step: step.value }, tacticalSsoProviders.value))
const busy = ref(false)
const error = ref('')
// The reason the shell signed the person out (0.12.110). A separate notice from `error`, shown on the credentials step only,
// and cleared by the first submit. state.error itself is never changed here.
const sessionNoticeCleared = ref(false)
const sessionNotice = computed(() => (sessionNoticeCleared.value ? '' : sessionEndedMessage(state.error)))
// The Show / Hide toggle on the password fields (0.12.110). Hidden by default; every step change hides it again.
const passwordRevealed = ref(false)
const setup = ref(null)
const qrSrc = ref('')
const qrError = ref('')
const copied = ref(false)
const totpInput = ref(null)
const setupPasswordInput = ref(null)

watch(step, () => { passwordRevealed.value = false })

const setupKey = computed(() => setup.value?.totp_key || '')
const setupUri = computed(() => setup.value?.qr_url || '')
// The name Core gives the account in the authenticator app. It comes from the enrollment answer; the sign-in screen has no other source.
const setupIssuer = computed(() => tecTacTotpIssuer({ answer: setup.value }))

// The message names only what the current step asked for (signInErrorMessage).
function normalizeError(err) {
  return signInErrorMessage(err, step.value)
}

async function submitCredentials() {
  error.value = ''
  copied.value = false
  sessionNoticeCleared.value = true
  if (!username.value.trim() || !password.value) {
    error.value = 'Enter both username and password.'
    return
  }

  busy.value = true
  try {
    const result = await checkTacticalCredentials(username.value.trim(), password.value)
    if (result.requiresTotp) {
      step.value = 'totp'
      await nextTick()
      totpInput.value?.focus()
      return
    }
    if (result.requiresTotpSetup) {
      // The credential check proved the password to Tactical and returned a
      // short-lived setup token. Require a fresh second password entry before
      // Core will disclose the one-time authenticator seed.
      password.value = ''
      step.value = 'setup-proof'
      await nextTick()
      setupPasswordInput.value?.focus()
      return
    }
    finishLogin()
  } catch (err) {
    error.value = normalizeError(err)
  } finally {
    busy.value = false
  }
}

function clearQr() {
  if (qrSrc.value) URL.revokeObjectURL(qrSrc.value)
  qrSrc.value = ''
  qrError.value = ''
}

async function beginTotpSetup() {
  error.value = ''
  copied.value = false
  if (!password.value) {
    error.value = 'Re-enter your current password to begin authenticator enrollment.'
    return
  }
  busy.value = true
  clearQr()
  try {
    const result = await setupTacticalTotp(password.value)
    if (!result || !result.totp_key || !result.qr_url || !result.qr_svg) {
      throw Object.assign(new Error('Tec-Tac did not return the authenticator setup details.'), { status: 502 })
    }
    setup.value = result
    try {
      const qrBlob = new Blob([result.qr_svg], { type: 'image/svg+xml;charset=utf-8' })
      qrSrc.value = URL.createObjectURL(qrBlob)
    } catch (err) {
      // The secret is intentionally one-time. Keep the manual key visible if the
      // browser cannot render the bundled SVG; never attempt to retrieve it again.
      qrError.value = err?.message || 'QR code could not be rendered.'
    }
    twofactor.value = ''
    step.value = 'setup'
    await nextTick()
    totpInput.value?.focus()
  } catch (err) {
    const message = enrollmentSetupErrorMessage(err, normalizeError)
    // The setup session ended: back to the credentials step so the person can sign in again.
    if (err?.code === SETUP_SESSION_REQUIRED_CODE) backToCredentials()
    error.value = message
  } finally {
    busy.value = false
  }
}


async function submitTotp() {
  error.value = ''
  const code = twofactor.value.replace(/\s+/g, '')
  if (!code) {
    error.value = 'Enter the code from your authenticator.'
    return
  }

  busy.value = true
  try {
    await loginTacticalWithTotp(username.value.trim(), password.value, code)
    finishLogin()
  } catch (err) {
    error.value = normalizeError(err)
  } finally {
    busy.value = false
  }
}

async function submitBackupCode() {
  error.value = ''
  const code = backupCode.value.trim()
  if (!code) {
    error.value = 'Enter one of your unused backup codes.'
    return
  }
  busy.value = true
  try {
    await loginTacticalWithBackupCode(username.value.trim(), password.value, code)
    finishLogin()
  } catch (err) {
    error.value = normalizeError(err)
  } finally {
    busy.value = false
  }
}

function useBackupCode() {
  error.value = ''
  backupCode.value = ''
  step.value = 'backup'
}

function useAuthenticator() {
  error.value = ''
  twofactor.value = ''
  step.value = 'totp'
}

async function submitSetupTotp() {
  // Core has issued the secret once and destroyed the setup token. Complete
  // enrollment by proving the generated code through Tactical's normal /v2/login/
  // endpoint before Tec-Tac exposes the operational shell.
  await submitTotp()
}

async function copySetupKey() {
  if (!setupKey.value) return
  error.value = ''
  const result = await copyTextWithFeedback(setupKey.value, { failureMessage: 'Could not copy the authenticator setup key.' })
  copied.value = result.copied
  error.value = result.error
  if (result.copied) window.setTimeout(() => { copied.value = false }, 1800)
}

function backToCredentials() {
  // A no-TOTP credential check creates a short-lived Tactical setup token.
  // Never leave that token behind when the operator abandons enrollment.
  clearTacticalSession()
  clearQr()
  step.value = 'credentials'
  setup.value = null
  twofactor.value = ''
  backupCode.value = ''
  password.value = ''
  error.value = ''
  copied.value = false
  passwordRevealed.value = false
}

function finishLogin() {
  // The hash survives the reload below, so a Console route needs no saved copy after a password sign-in.
  clearPendingConsoleRoute()
  password.value = ''
  passwordRevealed.value = false
  twofactor.value = ''
  backupCode.value = ''
  clearQr()
  setup.value = null
  window.location.reload()
}

async function beginSso(entry) {
  if (!entry || busy.value || ssoBusyId.value) return
  error.value = ''
  ssoBusyId.value = entry.id
  // Keep a valid Engineer Console route through the provider round trip (UI 0.13.8). Nothing is kept for any other hash.
  clearPendingConsoleRoute()
  savePendingConsoleRoute(window.location.hash)
  try {
    await beginLoginSso(ssoProviders, entry, { return_to: window.location.href, location: window.location }, beginTacticalSso)
  } catch (err) {
    error.value = err?.message || `Unable to start ${entry.label} sign-in.`
  } finally {
    ssoBusyId.value = ''
  }
}

function openTactical() {
  window.location.href = '/'
}
</script>

<template>
  <section class="login-gate" aria-labelledby="tec-tac-login-title">
    <div class="login-head">
      <span class="eyebrow">TACTICAL AUTHENTICATION</span>
      <h1 id="tec-tac-login-title">Sign in to Tec-Tac</h1>
      <p>Tec-Tac uses Tactical's authentication API directly. Passwords and authenticator codes stay in this sign-in flow and are never stored by Tec-Tac.</p>
    </div>

    <form v-if="step === 'credentials'" class="login-form" @submit.prevent="submitCredentials">
      <div v-if="sessionNotice" class="state-inline" role="status">{{ sessionNotice }}</div>
      <label class="field">
        <span>Username</span>
        <input v-model="username" name="username" autocomplete="username" autofocus :disabled="busy" />
      </label>
      <label class="field">
        <span>Password</span>
        <span class="password-field">
          <input v-model="password" name="password" :type="passwordRevealed ? 'text' : 'password'" autocomplete="current-password" :disabled="busy" />
          <button class="reveal-toggle" type="button" :aria-pressed="passwordRevealed ? 'true' : 'false'" :aria-label="passwordRevealed ? 'Hide password' : 'Show password'" :disabled="busy" @click="passwordRevealed = !passwordRevealed">{{ passwordRevealed ? 'Hide' : 'Show' }}</button>
        </span>
      </label>

      <div v-if="error" class="auth-error" role="alert">{{ error }}</div>

      <div class="login-actions">
        <button class="btn primary" type="submit" :disabled="busy || !!ssoBusyId">{{ busy ? 'Checking…' : 'Continue' }}</button>
        <button class="btn ghost" type="button" :disabled="busy || !!ssoBusyId" @click="openTactical">Open Tactical instead</button>
      </div>
      <LoginSsoProviders
        :entries="ssoEntries"
        :busy="busy"
        :sso-busy-id="ssoBusyId"
        @begin="beginSso"
      />
    </form>

    <form v-else-if="step === 'totp'" class="login-form" @submit.prevent="submitTotp">
      <div class="auth-step">
        <span class="pill ok">PASSWORD VERIFIED</span>
        <span class="mono">{{ username }}</span>
      </div>

      <label class="field">
        <span>Authenticator code</span>
        <input
          ref="totpInput"
          v-model="twofactor"
          name="twofactor"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="12"
          placeholder="000000"
          :disabled="busy"
        />
      </label>
      <p class="field-help">Enter the current 6-digit code from the authenticator configured for this Tactical account.</p>

      <div v-if="error" class="auth-error" role="alert">{{ error }}</div>

      <div class="login-actions">
        <button class="btn primary" type="submit" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
        <button class="btn" type="button" :disabled="busy" @click="useBackupCode">Use backup code</button>
        <button class="btn" type="button" :disabled="busy" @click="backToCredentials">Back</button>
      </div>
    </form>

    <form v-else-if="step === 'backup'" class="login-form" @submit.prevent="submitBackupCode">
      <div class="auth-step">
        <span class="pill warn">RECOVERY SIGN-IN</span>
        <span class="mono">{{ username }}</span>
      </div>

      <label class="field">
        <span>Backup code</span>
        <input
          v-model="backupCode"
          name="backup_code"
          autocomplete="one-time-code"
          maxlength="16"
          placeholder="ABCDE-FGHIJ"
          :disabled="busy"
        />
      </label>
      <p class="field-help">Enter one unused Tec-Tac MFA backup code. Each code works once and is invalidated immediately after successful verification.</p>

      <div v-if="error" class="auth-error" role="alert">{{ error }}</div>

      <div class="login-actions">
        <button class="btn primary" type="submit" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in with backup code' }}</button>
        <button class="btn" type="button" :disabled="busy" @click="useAuthenticator">Use authenticator</button>
        <button class="btn" type="button" :disabled="busy" @click="backToCredentials">Back</button>
      </div>
    </form>

    <form v-else-if="step === 'setup-proof'" class="login-form" @submit.prevent="beginTotpSetup">
      <div class="auth-step">
        <span class="pill">SETUP SESSION</span>
        <span class="mono">{{ username }}</span>
      </div>

      <div class="state-inline"><b>Set up two-factor sign-in.</b> Enter your password again to show your authenticator code.</div>
      <label class="field">
        <span>Re-enter current password</span>
        <span class="password-field">
          <input ref="setupPasswordInput" v-model="password" :type="passwordRevealed ? 'text' : 'password'" autocomplete="current-password" :disabled="busy" />
          <button class="reveal-toggle" type="button" :aria-pressed="passwordRevealed ? 'true' : 'false'" :aria-label="passwordRevealed ? 'Hide password' : 'Show password'" :disabled="busy" @click="passwordRevealed = !passwordRevealed">{{ passwordRevealed ? 'Hide' : 'Show' }}</button>
        </span>
      </label>
      <div v-if="error" class="auth-error" role="alert">{{ error }}</div>
      <div class="login-actions">
        <button class="btn primary" type="submit" :disabled="busy || !password">{{ busy ? 'Preparing your code…' : 'Show my authenticator code' }}</button>
        <button class="btn" type="button" :disabled="busy" @click="backToCredentials">Back</button>
      </div>
    </form>

    <form v-else class="login-form" @submit.prevent="submitSetupTotp">
      <div class="auth-step">
        <span class="pill warn">AUTHENTICATOR SETUP</span>
        <span class="mono">{{ username }}</span>
      </div>

      <div class="totp-setup-grid">
        <div>
          <span class="eyebrow">1 / ADD ACCOUNT</span>
          <h2>Set up your authenticator</h2>
          <p class="setup-copy">Add a new time-based account in Microsoft Authenticator, Google Authenticator, 1Password, or another TOTP-compatible app.</p>
          <p class="setup-copy">In your authenticator the account is listed as <b>{{ setupIssuer }}</b>.</p>
        </div>

        <div class="totp-enrollment-card">
          <div class="totp-qr-panel">
            <span class="eyebrow">SCAN QR CODE</span>
            <div class="totp-qr-frame">
              <img v-if="qrSrc" :src="qrSrc" alt="Authenticator enrollment QR code" class="totp-qr-image" />
              <div v-else class="totp-qr-placeholder">
                <span class="mono">QR UNAVAILABLE</span>
                <small>{{ qrError || 'Generating QR code…' }}</small>
              </div>
            </div>
            <p class="field-help">Scan this code with your authenticator app. The QR is generated locally by Tec-Tac and is never sent to a third-party QR service.</p>
          </div>

          <div class="totp-secret-card">
            <span class="eyebrow">MANUAL SETUP KEY</span>
            <code class="totp-secret mono">{{ setupKey }}</code>
            <div class="totp-secret-actions">
              <button class="btn sm" type="button" @click="copySetupKey">{{ copied ? 'Copied' : 'Copy key' }}</button>
              <a v-if="setupUri" class="btn sm ghost" :href="setupUri">Open authenticator URI</a>
            </div>
            <p class="field-help">Manual fallback. Use a time-based (TOTP) account. Keep this key private; anyone with it can generate valid codes.</p>
          </div>
        </div>
      </div>

      <div class="section-divider">2 / Verify enrollment</div>
      <label class="field">
        <span>Authenticator code</span>
        <input
          ref="totpInput"
          v-model="twofactor"
          name="twofactor"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="12"
          placeholder="000000"
          :disabled="busy"
        />
      </label>
      <p class="field-help">Enter the current code from the account you just added. Tec-Tac only opens after Tactical verifies it.</p>

      <div v-if="error" class="auth-error" role="alert">{{ error }}</div>
      <div class="totp-enrollment-warning"><span class="pill warn">ONE-TIME ENROLLMENT</span><span>This setup key cannot be retrieved again and the temporary setup session has already been revoked. Complete verification now. If the key is lost, an administrator must reset 2FA for the account.</span></div>

      <div class="login-actions">
        <button class="btn primary" type="submit" :disabled="busy">{{ busy ? 'Verifying…' : 'Verify and sign in' }}</button>
      </div>
    </form>

    <div class="login-foot">
      <span>AUTHORITY</span><b>Tactical RMM</b>
      <span>SESSION</span><b>Knox token</b>
      <span>UI</span><b>{{ uiVersion }}</b>
    </div>
  </section>
</template>
