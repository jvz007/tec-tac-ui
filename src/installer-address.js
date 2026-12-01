// 0.13.12: make a new Endpoint Agent installer address (Core 1.18.60, core.agent_downloads 1.2.0). Core decides who may do it
// (superuser only, 403 for anyone else) and what happens. This file builds the one request and nothing else. The answer is
// {regenerated: true}. No address, token or part of one is read from the answer or shown here.
import { apiFetch } from './api.js'

export const INSTALLER_ADDRESS_REGENERATE_PATH = '/api/tfd/system/installer-address/regenerate/'

// Display only: the card shows for a superuser. Core refuses everyone else with 403.
export function canRegenerateInstallerAddress(context = {}) {
  return context?.user?.superuser === true
}

// The one plain Yes or No before the change.
export const INSTALLER_ADDRESS_CONFIRMATION = Object.freeze({
  question: 'Make a new installer address?',
  detail: 'The old address stops working at once. Install commands already copied stop working.',
  danger: true,
})

// POST with exactly {confirm: true}. Core's 400, 403 and 503 sentences reach the caller unchanged in error.message.
// Only the regenerated flag is returned.
export async function regenerateInstallerAddress({ api = apiFetch } = {}) {
  const answer = await api(INSTALLER_ADDRESS_REGENERATE_PATH, {
    method: 'POST',
    body: JSON.stringify({ confirm: true }),
  })
  return { regenerated: answer?.regenerated === true }
}
