// Forms rule helpers (0.13.11). Pure text rules, no Vue and no DOM, so node can test them. A module gets them as context.forms.
//   fieldErrors(error, { fields })   what a refused request (HTTP 400) says about each field
//   missingRequired(values, names)   the required fields that are still empty
// Every value returned is plain text. Nothing here builds markup.

// These keys are the general message, never a field.
const GENERAL_KEYS = new Set(['detail', 'code', 'message', 'error', 'non_field_errors', 'status', 'success'])
const MAX_FIELDS = 100
const MAX_TEXT = 500

function oneText(value) {
  if (typeof value === 'string') return value.trim().slice(0, MAX_TEXT)
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) return value.map(oneText).filter(Boolean).join(' ').slice(0, MAX_TEXT)
  if (value && typeof value === 'object') {
    if (typeof value.message === 'string') return oneText(value.message)
    if (typeof value.detail === 'string') return oneText(value.detail)
  }
  return ''
}

function isMap(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// Reads the three shapes Core and modules send: payload.fields {name: text|[text]}, payload.errors as an object or as
// [{field, message}], and the DRF top-level {name: [text]} map.
function collect(payload) {
  const found = new Map()
  const put = (name, text) => {
    const key = typeof name === 'string' ? name.trim() : ''
    const reason = oneText(text)
    if (!key || !reason || GENERAL_KEYS.has(key) || found.size >= MAX_FIELDS) return
    if (!found.has(key)) found.set(key, reason)
  }
  const fromMap = (map) => { for (const [name, text] of Object.entries(map)) put(name, text) }
  if (!isMap(payload)) return found
  if (isMap(payload.fields)) fromMap(payload.fields)
  if (isMap(payload.errors)) fromMap(payload.errors)
  else if (Array.isArray(payload.errors)) {
    for (const item of payload.errors) if (isMap(item)) put(item.field ?? item.name ?? item.key, item.message ?? item.detail ?? item.error)
  }
  if (!found.size) {
    // The DRF shape: the field names are the top-level keys.
    for (const [name, text] of Object.entries(payload)) {
      if (name === 'fields' || name === 'errors') continue
      if (typeof text === 'string' || Array.isArray(text)) put(name, text)
    }
  }
  return found
}

export function fieldErrors(error, { fields = [] } = {}) {
  const visible = new Set((Array.isArray(fields) ? fields : []).filter((name) => typeof name === 'string'))
  const byField = {}
  const unplaced = []
  for (const [name, reason] of collect(error?.payload)) {
    if (visible.has(name)) byField[name] = reason
    else unplaced.push({ field: name, message: reason })
  }
  const summary = unplaced.length
    ? unplaced.map((item) => `Also refused: ${item.field} (${item.message}). This page has no field for it.`).join(' ')
    : ''
  return { byField, unplaced, summary }
}

// Core's own forms: the one line that sits in the form. Names the marked fields when there are any, then any refused key with no field.
export function refusalNote(error, result, fallback = 'Core refused the request.') {
  const marked = Object.keys(result?.byField || {}).length
  const base = marked ? 'Core refused some fields. Each one is marked with its reason.' : (error?.message || fallback)
  return result?.summary ? `${base} ${result.summary}` : base
}

function isEmpty(value) {
  if (value === null || value === undefined) return true
  if (typeof value === 'string') return value.trim() === ''
  if (Array.isArray(value)) return value.length === 0
  return false
}

// A number 0 or a boolean false is a value. Only nothing, blank text and an empty list count as empty.
export function missingRequired(values, requiredNames) {
  const source = isMap(values) ? values : {}
  return (Array.isArray(requiredNames) ? requiredNames : []).filter((name) => typeof name === 'string' && isEmpty(source[name]))
}

export const formsHelpers = Object.freeze({
  fieldErrors,
  missingRequired,
})
