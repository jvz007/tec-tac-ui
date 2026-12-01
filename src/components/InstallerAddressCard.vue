<script setup>
// 0.13.12: one control on System Configuration to make a new Endpoint Agent installer address (Core 1.18.60). Only a superuser
// sees it; Core refuses everyone else. One plain Yes or No first (no typing). The answer is never shown: the card says the change
// happened and Endpoint Agent Management holds the new address.
import { computed, inject, ref } from 'vue'
import { useConfirm } from '../confirm-dialog'
import { INSTALLER_ADDRESS_CONFIRMATION, canRegenerateInstallerAddress, regenerateInstallerAddress } from '../installer-address'

const state = inject('tecTacState')
const askConfirm = useConfirm()
const busy = ref(false)
const error = ref('')
const done = ref('')

const canRegenerate = computed(() => canRegenerateInstallerAddress(state?.context))

async function regenerate() {
  if (busy.value || !canRegenerate.value) return
  if (!(await askConfirm({ ...INSTALLER_ADDRESS_CONFIRMATION }))) return
  busy.value = true
  error.value = ''
  done.value = ''
  try {
    const result = await regenerateInstallerAddress()
    if (result.regenerated) done.value = 'A new installer address is in place. The old one no longer works. Endpoint Agent Management shows the new address.'
    else error.value = 'Core did not confirm the change. The old address may still work.'
  } catch (failure) {
    error.value = failure?.message || 'The installer address could not be changed.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section v-if="canRegenerate" class="card mb" aria-labelledby="installer-address-title">
    <div class="cardhead"><div><span class="eyebrow">ENDPOINT AGENT</span><h3 id="installer-address-title">Installer address</h3></div></div>
    <p class="compact-copy muted">Endpoint Agent installers download from an address Core keeps. Make a new one if the old address has been shared too widely.</p>
    <div class="login-actions">
      <button class="btn danger" type="button" :disabled="busy" @click="regenerate">{{ busy ? 'Working…' : 'Make a new installer address' }}</button>
    </div>
    <div v-if="error" class="auth-error" role="alert">{{ error }}</div>
    <div v-if="done" class="state-inline" role="status">{{ done }}</div>
  </section>
</template>
