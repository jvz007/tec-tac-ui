<script setup>
import { computed, inject, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  createResourceClient,
  createResourceSite,
  deleteResourceClient,
  deleteResourceSite,
  getResourceCustomFields,
  listResourceClients,
  listResourceCustomFieldDefinitions,
  listResourceSites,
  updateResourceClient,
  updateResourceCustomFields,
  updateResourceSite,
} from '../api'
import { createResourceSiteSearchCoordinator } from '../resource-site-search-state'
import { loadRelocationSites, deleteResourceWorkflow, editableCustomFieldRows, saveCustomFieldsWorkflow, createClientWorkflow, createSiteWorkflow, loadCreateFieldsWorkflow, clientCreatedNotice, FIRST_SITE_REQUIRED } from '../resource-feature-workflows'
import { resourceReadMode, groupSitesByClient, readAllPages } from '../resource-directory-read'
import CustomFieldInputs from '../components/CustomFieldInputs.vue'
import { fieldErrors, refusalNote } from '../form-errors'
import ResourceContextMenu from '../components/ResourceContextMenu.vue'
import { menuAnchor, menuTargetIsTextField, resourceMenuEntries } from '../resource-context-menu'
import { useConfirm } from '../confirm-dialog'
import { resourceContextMenuActions, executeResourceContextMenuAction } from '../extension-surface-workflows'

const PAGE_SIZE = 50
const state = inject('tecTacState')
const confirmAction = useConfirm()
// 'clients': the clients read (each client carries its sites). 'sites': the sites read, grouped by client.
// 'none': no read at all. A refused read shows Core's message and never tries the other one (Core 1.17.22).
const readMode = computed(() => resourceReadMode(state.context))
const contextActions = inject('tecTacContextActions', null)
const permissions = computed(() => new Set(state.context.permissions || []))
const superuser = computed(() => state.context.user?.superuser === true)
const canManageClients = computed(() => superuser.value || permissions.value.has('core.resources.clients.manage'))
const canManageSites = computed(() => superuser.value || permissions.value.has('core.resources.sites.manage'))

const clients = ref([])
const sites = ref([])
const selectedClientId = ref(null)
const clientSearch = ref('')
const siteSearch = ref('')
const clientPage = ref(1)
const clientPages = ref(0)
const clientCount = ref(0)
const sitePage = ref(1)
const sitePages = ref(0)
const siteCount = ref(0)
const loadingClients = ref(false)
const loadingSites = ref(false)
const error = ref('')
const notice = ref('')
const noticeAction = ref(null)
let directoryCache = null
const clientDialog = ref(null)
const siteDialog = ref(null)
const siteClientSearch = ref('')
const siteClientOptions = ref([])
const loadingSiteClientOptions = ref(false)
const saving = ref(false)
// Forms rule (0.13.11): a refusal from Core stays inside the dialog that was open, with the refused field marked.
const dialogError = ref('')
const dialogFieldErr = ref({})
function refuseDialog(e, fields, fallback) {
  const result = fieldErrors(e, { fields })
  dialogFieldErr.value = result.byField
  dialogError.value = refusalNote(e, result, fallback)
}
function clearDialogRefusal() { dialogError.value = ''; dialogFieldErr.value = {} }
const SITE_FIELDS = ['name', 'site', 'client', 'client_id']
const siteEditRefusal = computed(() => {
  const refusal = siteDialog.value?.mode === 'edit' ? siteDialog.value.refusal : null
  if (!refusal) return null
  const result = fieldErrors(refusal, { fields: SITE_FIELDS })
  return { byField: result.byField, summary: result.summary }
})
const siteFieldErr = computed(() => siteEditRefusal.value?.byField || dialogFieldErr.value)
const clientNameError = computed(() => dialogFieldErr.value.name || dialogFieldErr.value.client || '')
const clientSiteError = computed(() => dialogFieldErr.value.site_name || dialogFieldErr.value.site || '')
const siteNameError = computed(() => siteFieldErr.value.name || siteFieldErr.value.site || '')
const siteClientError = computed(() => siteFieldErr.value.client_id || siteFieldErr.value.client || '')
const deleteDialog = ref(null)
const customFieldDialog = ref(null)
const moduleActionBusyId = ref('')

const selectedClient = computed(() => clients.value.find((x) => x.id === selectedClientId.value) || null)


function moduleActionParent(resourceType) {
  return resourceType === 'site' ? { client: selectedClient.value } : {}
}

function moduleActions(resourceType, row) {
  return resourceContextMenuActions(contextActions, resourceType, row, moduleActionParent(resourceType))
}

async function runModuleAction(action, resourceType, row) {
  if (!action || action.state?.enabled === false || moduleActionBusyId.value) return
  if (action.dangerous && !(await confirmAction({ question: `Run ${action.label}?`, target: row.name || resourceType, danger: true }))) return
  error.value = ''
  notice.value = ''
  moduleActionBusyId.value = action.id
  try {
    await executeResourceContextMenuAction(contextActions, action, resourceType, row, moduleActionParent(resourceType))
  } catch (e) {
    error.value = message(e, `Unable to run ${action.label}.`)
  } finally {
    moduleActionBusyId.value = ''
  }
}
// Right-click menu (0.12.99, CO23, CK10). The contextmenu event also covers Shift+F10 and the menu key. The built-in entries follow
// the row buttons' permission checks; the contributed ones are the Extensions button's actions, run the same way.
const resourceMenu = ref(null)
let resourceMenuId = 0
function openResourceMenu(event, resourceType, row) {
  // A text field keeps the browser's own menu.
  if (menuTargetIsTextField(event.target)) return
  if (resourceType === 'client') chooseClient(row.id)
  const entries = resourceMenuEntries({
    resourceType,
    row,
    can: { manageClients: canManageClients.value, manageSites: canManageSites.value },
    handlers: resourceType === 'client'
      ? { addSite: openCreateSite, edit: openEditClient, fields: (client) => openCustomFields('client', client), remove: openDeleteClient }
      : { edit: openEditSite, fields: (site) => openCustomFields('site', site), remove: openDeleteSite },
    moduleActions: moduleActions(resourceType, row),
  })
  // Nothing to offer: the browser's menu stays.
  if (!entries.some((entry) => !entry.divider)) return
  event.preventDefault()
  const opener = event.currentTarget || null
  const anchor = menuAnchor(event, opener)
  resourceMenuId += 1
  resourceMenu.value = { id: resourceMenuId, resourceType, row, entries, opener, ...anchor }
}
function closeResourceMenu() { resourceMenu.value = null }
function chooseResourceMenuEntry(entry) {
  const menu = resourceMenu.value
  resourceMenu.value = null
  if (!menu || !entry || entry.disabled) return
  if (entry.kind === 'module') void runModuleAction(entry.action, menu.resourceType, menu.row)
  else entry.run?.()
}
function message(errorValue, fallback) {
  return errorValue?.message || fallback
}

function normalizePage(value, fallback = 1) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

// Nested sites keep their client id, so Edit and Delete on a site row work as before.
function withSiteClientIds(row) {
  return Array.isArray(row?.sites) ? { ...row, sites: row.sites.map((site) => ({ ...site, client_id: site.client_id ?? row.id })) } : row
}

function applyClientPayload(payload) {
  clients.value = Array.isArray(payload?.items) ? payload.items.map(withSiteClientIds) : []
  clientCount.value = Number(payload?.count || 0)
  clientPage.value = normalizePage(payload?.page, clientPage.value)
  clientPages.value = Number(payload?.pages || 0)
}

function applySitePayload(payload) {
  sites.value = Array.isArray(payload?.items) ? payload.items : []
  siteCount.value = Number(payload?.count || 0)
  sitePage.value = normalizePage(payload?.page, sitePage.value)
  sitePages.value = Number(payload?.pages || 0)
}

// Sites mode: read every site once, group them by client, then search and page the grouped list here.
async function readSitesDirectory() {
  if (directoryCache) return directoryCache
  const { items } = await readAllPages(listResourceSites)
  directoryCache = groupSitesByClient(items)
  return directoryCache
}
function invalidateDirectory() { directoryCache = null }

function groupedClientPayload(grouped) {
  const needle = clientSearch.value.trim().toLowerCase()
  const rows = needle ? grouped.filter((client) => client.name.toLowerCase().includes(needle)) : grouped
  const pages = Math.ceil(rows.length / PAGE_SIZE)
  const page = Math.min(Math.max(clientPage.value, 1), Math.max(pages, 1))
  return { items: rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), count: rows.length, page, pages }
}

let clientRequest = 0
async function loadClients({ resetPage = false } = {}) {
  if (resetPage) clientPage.value = 1
  const request = ++clientRequest
  if (readMode.value === 'none') {
    applyClientPayload(null)
    selectedClientId.value = null
    loadingClients.value = false
    return
  }
  loadingClients.value = true
  error.value = ''
  try {
    const payload = readMode.value === 'sites'
      ? groupedClientPayload(await readSitesDirectory())
      : await listResourceClients({ search: clientSearch.value, page: clientPage.value, pageSize: PAGE_SIZE })
    if (request !== clientRequest) return
    applyClientPayload(payload)
    if (clientPages.value && clientPage.value > clientPages.value) {
      clientPage.value = clientPages.value
      return loadClients()
    }
    if (selectedClientId.value && !clients.value.some((x) => x.id === selectedClientId.value)) selectedClientId.value = null
    if (!selectedClientId.value && clients.value.length) selectedClientId.value = clients.value[0].id
    applyLocalSites()
  } catch (e) {
    if (request === clientRequest) error.value = message(e, 'Unable to load clients.')
  } finally {
    if (request === clientRequest) loadingClients.value = false
  }
}

// The site pane reads nothing: the selected client already carries its sites (clients mode), or the grouped
// list does (sites mode). Search and paging are local.
function applyLocalSites() {
  const all = Array.isArray(selectedClient.value?.sites) ? selectedClient.value.sites : []
  const needle = siteSearch.value.trim().toLowerCase()
  const rows = needle ? all.filter((site) => String(site.name).toLowerCase().includes(needle)) : all
  siteCount.value = rows.length
  sitePages.value = Math.ceil(rows.length / PAGE_SIZE)
  if (sitePage.value > sitePages.value) sitePage.value = Math.max(sitePages.value, 1)
  sites.value = rows.slice((sitePage.value - 1) * PAGE_SIZE, sitePage.value * PAGE_SIZE)
}

async function loadSites({ resetPage = false } = {}) {
  if (resetPage) sitePage.value = 1
  applyLocalSites()
}

async function refreshAll() {
  invalidateDirectory()
  await loadClients()
  await loadSites()
}

function chooseClient(id) {
  if (selectedClientId.value === id) return
  selectedClientId.value = id
}
// A create dialog reads the custom-field definitions first. The read never blocks Save (0.12.98): a failed read shows one line
// with Retry, and the create goes ahead without custom fields (createFieldRows sends none while the list is empty).
async function loadCreateFields(dialogRef, resourceType) {
  const dialog = dialogRef.value
  if (!dialog) return
  dialog.fieldsStatus = 'loading'
  try {
    const rows = await loadCreateFieldsWorkflow(resourceType, { listResourceCustomFieldDefinitions })
    if (dialogRef.value !== dialog) return
    dialog.fields = rows
    dialog.fieldsStatus = 'ready'
  } catch (e) {
    if (dialogRef.value !== dialog) return
    // Nothing from a list that did not load is sent: the create goes without custom fields.
    dialog.fields = []
    dialog.fieldsStatus = 'error'
  }
}
const retryCreateFields = (resourceType) => loadCreateFields(resourceType === 'site' ? siteDialog : clientDialog, resourceType)
function openCreateClient() {
  clientDialog.value = { mode: 'create', id: null, name: '', siteName: '', fields: [], fieldsStatus: 'loading' }
  void loadCreateFields(clientDialog, 'client')
}
function openEditClient(client) { clientDialog.value = { mode: 'edit', id: client.id, name: client.name } }
function openCreateSite() {
  if (!selectedClient.value) return
  siteDialog.value = { mode: 'create', id: null, client_id: selectedClient.value.id, name: '', fields: [], fieldsStatus: 'loading' }
  void loadCreateFields(siteDialog, 'site')
  siteClientSearch.value = selectedClient.value.name
  siteClientOptions.value = [selectedClient.value]
}
// The two originals decide what the Save sends: client_id only when the site moves, name only when it is renamed (CO25).
function openEditSite(site) {
  siteDialog.value = { mode: 'edit', id: site.id, client_id: site.client_id, originalClientId: site.client_id, name: site.name, originalName: site.name, error: '' }
  siteClientSearch.value = selectedClient.value?.name || ''
  siteClientOptions.value = selectedClient.value ? [selectedClient.value] : []
}

let siteClientRequest = 0
async function loadSiteClientOptions() {
  if (!siteDialog.value) return
  const request = ++siteClientRequest
  loadingSiteClientOptions.value = true
  try {
    // Clients mode lists the clients Core's list returns, as Tactical's own Edit site does. The destination needs no grant
    // (Core 1.17.25, AD-29), so nothing here filters the rows down to the clients the person holds; Core decides the move.
    // Sites mode: the options come from the grouped list, not from a clients read.
    const needle = siteClientSearch.value.trim().toLowerCase()
    const payload = readMode.value === 'sites'
      ? { items: (await readSitesDirectory()).filter((client) => !needle || client.name.toLowerCase().includes(needle)).slice(0, 50) }
      : await listResourceClients({ search: siteClientSearch.value, page: 1, pageSize: 50 })
    if (request !== siteClientRequest) return
    const rows = Array.isArray(payload?.items) ? payload.items : []
    // The site's current client stays in the list so the select can show it; that is the only row added.
    const current = selectedClient.value
    const merged = current && !rows.some((row) => row.id === current.id) ? [current, ...rows] : rows
    siteClientOptions.value = merged
  } catch (e) {
    if (request === siteClientRequest) error.value = message(e, 'Unable to search clients for the site.')
  } finally {
    if (request === siteClientRequest) loadingSiteClientOptions.value = false
  }
}

async function saveClient() {
  const draft = clientDialog.value
  if (!draft || !draft.name.trim()) return
  if (draft.mode === 'create' && !draft.siteName.trim()) { error.value = FIRST_SITE_REQUIRED; return }
  saving.value = true
  error.value = ''
  clearDialogRefusal()
  notice.value = ''
  noticeAction.value = null
  try {
    let row
    let siteName = ''
    if (draft.mode === 'create') ({ row, siteName } = await createClientWorkflow(draft, { createResourceClient }))
    else row = await updateResourceClient(draft.id, draft.name.trim())
    clientDialog.value = null
    notice.value = draft.mode === 'create' ? clientCreatedNotice(siteName, state.context?.tactical_scope?.mode) : 'Client updated.'
    invalidateDirectory()
    await loadClients()
    if (row?.id && clients.value.some((item) => item.id === row.id)) selectedClientId.value = row.id
  } catch (e) {
    if (e?.status === 400) refuseDialog(e, ['name', 'client', 'site', 'site_name'], 'Unable to save client.')
    else error.value = message(e, 'Unable to save client.')
  } finally { saving.value = false }
}

// Edit site (CO25): a move and a rename go in one PATCH with only the keys that changed. Nothing changed: nothing is sent.
// Core's refusal stays in the dialog, which stays open so the person can pick another client or change the name.
async function saveSiteEdit(draft) {
  const name = draft.name.trim()
  const moving = draft.client_id !== draft.originalClientId
  const renaming = name !== draft.originalName
  if (!moving && !renaming) { siteDialog.value = null; return }
  saving.value = true
  error.value = ''
  notice.value = ''
  noticeAction.value = null
  draft.error = ''
  draft.refusal = null
  try {
    const patch = {}
    if (moving) patch.clientId = draft.client_id
    if (renaming) patch.name = name
    await updateResourceSite(draft.id, patch)
    const destination = draft.client_id
    const destinationName = siteClientOptions.value.find((client) => client.id === destination)?.name || clients.value.find((client) => client.id === destination)?.name || 'the new client'
    siteDialog.value = null
    notice.value = moving ? `Site moved to ${destinationName}.` : 'Site updated.'
    // The sites live on the client rows, so the list is read again.
    invalidateDirectory()
    await loadClients()
    if (destination !== selectedClientId.value && clients.value.some((client) => client.id === destination)) selectedClientId.value = destination
    else await loadSites()
  } catch (e) {
    // The refusal itself stays on the draft; siteEditRefusal reads it for the marked fields and the line (forms rule, 0.13.11).
    if (siteDialog.value === draft) draft.error = message(e, 'Unable to save site.')
    if (siteDialog.value === draft && e?.status === 400) draft.refusal = e
  } finally { saving.value = false }
}

async function saveSite() {
  const draft = siteDialog.value
  if (!draft || !draft.name.trim() || !draft.client_id) return
  if (draft.mode === 'edit') return saveSiteEdit(draft)
  saving.value = true
  error.value = ''
  clearDialogRefusal()
  notice.value = ''
  noticeAction.value = null
  try {
    // Only Add site reaches here. Edit site goes through saveSiteEdit above.
    await createSiteWorkflow(draft, { createResourceSite })
    const destination = draft.client_id
    siteDialog.value = null
    notice.value = 'Site created.'
    // The sites live on the client rows, so the list is read again.
    invalidateDirectory()
    await loadClients()
    if (destination !== selectedClientId.value && clients.value.some((client) => client.id === destination)) selectedClientId.value = destination
    else await loadSites()
  } catch (e) {
    if (e?.status === 400) refuseDialog(e, ['name', 'site', 'client', 'client_id'], 'Unable to save site.')
    else error.value = message(e, 'Unable to save site.')
  } finally { saving.value = false }
}

async function openDeleteClient(client) {
  error.value = ''
  deleteDialog.value = { type: 'client', row: client, destination_site_id: '', sites: [], loading: true }
  try {
    const all = await loadRelocationSites({ listResourceSites, excludeClientId: client.id })
    if (!deleteDialog.value || deleteDialog.value.row.id !== client.id) return
    deleteDialog.value.sites = all
  } catch (e) {
    error.value = message(e, 'Unable to load relocation sites.')
    deleteDialog.value = null
  } finally {
    if (deleteDialog.value?.row.id === client.id) deleteDialog.value.loading = false
  }
}

async function openDeleteSite(site) {
  error.value = ''
  deleteDialog.value = { type: 'site', row: site, destination_site_id: '', sites: [], loading: true }
  try {
    const all = await loadRelocationSites({ listResourceSites, clientId: site.client_id, excludeSiteId: site.id })
    if (!deleteDialog.value || deleteDialog.value.row.id !== site.id) return
    deleteDialog.value.sites = all
  } catch (e) {
    error.value = message(e, 'Unable to load relocation sites.')
    deleteDialog.value = null
  } finally {
    if (deleteDialog.value?.row.id === site.id) deleteDialog.value.loading = false
  }
}

async function confirmDeleteResource() {
  const draft = deleteDialog.value
  if (!draft) return
  saving.value = true
  error.value = ''
  notice.value = ''
  try {
    const result = await deleteResourceWorkflow(draft, { deleteResourceClient, deleteResourceSite })
    notice.value = result.message
    const deletedClientId = result.deletedClientId
    deleteDialog.value = null
    if (deletedClientId && selectedClientId.value === deletedClientId) selectedClientId.value = null
    invalidateDirectory()
    await loadClients()
    await loadSites()
  } catch (e) {
    error.value = message(e, `Unable to delete ${draft.type}.`)
  } finally { saving.value = false }
}

async function openCustomFields(resourceType, row) {
  error.value = ''
  customFieldDialog.value = { resourceType, row, fields: [], loading: true }
  try {
    const payload = await getResourceCustomFields(resourceType, row.id)
    if (!customFieldDialog.value || customFieldDialog.value.row.id !== row.id || customFieldDialog.value.resourceType !== resourceType) return
    customFieldDialog.value.fields = editableCustomFieldRows(payload)
  } catch (e) {
    error.value = message(e, 'Unable to load custom fields.')
    customFieldDialog.value = null
  } finally {
    if (customFieldDialog.value?.row.id === row.id && customFieldDialog.value.resourceType === resourceType) customFieldDialog.value.loading = false
  }
}

async function saveCustomFields() {
  const draft = customFieldDialog.value
  if (!draft) return
  saving.value = true
  error.value = ''
  clearDialogRefusal()
  notice.value = ''
  try {
    const result = await saveCustomFieldsWorkflow(draft, { updateResourceCustomFields })
    notice.value = result.message
    customFieldDialog.value = null
  } catch (e) {
    if (e?.status === 400) refuseDialog(e, [], 'Unable to save custom fields.')
    else error.value = message(e, 'Unable to save custom fields.')
  } finally { saving.value = false }
}

function changeClientPage(next) {
  if (next < 1 || next > clientPages.value || next === clientPage.value) return
  clientPage.value = next
  void loadClients()
}
function changeSitePage(next) {
  if (next < 1 || next > sitePages.value || next === sitePage.value) return
  sitePage.value = next
  void loadSites()
}

let clientTimer
let siteTimer
let siteClientTimer
const siteSearchCoordinator = createResourceSiteSearchCoordinator({
  cancelScheduled: () => clearTimeout(siteTimer),
  clearSearch: () => { siteSearch.value = '' },
  loadImmediate: () => { sitePage.value = 1; void loadSites() },
  scheduleLoad: () => { siteTimer = setTimeout(() => { void loadSites({ resetPage: true }) }, 300) },
})
watch(clientSearch, () => {
  clearTimeout(clientTimer)
  clientTimer = setTimeout(() => { void loadClients({ resetPage: true }) }, 300)
})
watch(siteSearch, () => { siteSearchCoordinator.searchChanged() })
// Editing the destination or the name clears a refusal shown in the Edit site dialog.
watch(() => [clientDialog.value, siteDialog.value, customFieldDialog.value], clearDialogRefusal)
watch(() => [siteDialog.value?.client_id, siteDialog.value?.name], () => { if (siteDialog.value) { siteDialog.value.error = ''; siteDialog.value.refusal = null } })
watch(siteClientSearch, () => {
  clearTimeout(siteClientTimer)
  siteClientTimer = setTimeout(() => { void loadSiteClientOptions() }, 300)
})
watch(selectedClientId, () => {
  siteSearchCoordinator.clientChanged(siteSearch.value)
})

onMounted(() => { void loadClients() })
onBeforeUnmount(() => {
  clearTimeout(clientTimer)
  siteSearchCoordinator.reset()
  clearTimeout(siteClientTimer)
  clientRequest += 1
  siteClientRequest += 1
})
</script>

<template>
  <div>
    <div class="phead">
      <div><span class="eyebrow">CORE RESOURCE DIRECTORY</span><h1>Clients & sites</h1><p>Canonical Tactical resource identities exposed through Core. Client and site changes are authorized by both Tactical scope and Tec-Tac Core RBAC.</p></div>
      <div class="row"><button class="btn" :disabled="loadingClients||loadingSites" @click="refreshAll">Refresh</button><button v-if="canManageClients" class="btn primary" @click="openCreateClient">New client</button></div>
    </div>

    <div v-if="error" class="auth-error mb"><b>Resource operation failed.</b> {{ error }}</div>
    <div v-if="notice" class="state-inline ok mb"><b>{{ notice }}</b><button v-if="noticeAction" type="button" class="btn sm" @click="noticeAction.run()">{{ noticeAction.label }}</button></div>

    <div v-if="readMode === 'none'" class="state-inline warning mb">Your role cannot list clients or sites.</div>
    <div v-else class="grid g2 resources-grid">
      <section class="card resource-pane">
        <div class="cardhead"><div><span class="eyebrow">CLIENTS</span><h3>Client directory</h3><p>Only clients visible in your Tactical scope are shown.</p></div><span class="pill">{{clientCount}}</span></div>
        <label class="field"><span>Search clients</span><input v-model="clientSearch" placeholder="Client name"></label>
        <div v-if="loadingClients && !clients.length" class="state-inline">Loading clients…</div>
        <div v-else-if="!clients.length" class="empty">No clients match the current scope and search.</div>
        <div v-else class="tablewrap resource-table"><table><thead><tr><th>Client</th><th>ID</th><th></th></tr></thead><tbody>
          <tr v-for="client in clients" :key="client.id" class="clickrow" :class="{selected:selectedClientId===client.id}" tabindex="0" @click="chooseClient(client.id)" @keydown.enter.self="chooseClient(client.id)" @contextmenu="openResourceMenu($event, 'client', client)"><td><b>{{client.name}}</b></td><td class="mono">{{client.id}}</td><td><div class="row resource-actions"><template v-if="canManageClients"><button class="btn sm" @click.stop="openEditClient(client)">Edit</button><button class="btn sm" @click.stop="openCustomFields('client', client)">Fields</button><button class="btn sm danger" @click.stop="openDeleteClient(client)">Delete</button></template><details v-if="moduleActions('client', client).length" class="resource-context-menu" @click.stop><summary class="btn sm">Extensions</summary><div class="resource-context-popover"><button v-for="action in moduleActions('client', client)" :key="action.id" type="button" class="resource-context-action" :class="{danger:action.dangerous}" :disabled="action.state?.enabled===false || !!moduleActionBusyId" :title="action.state?.reason || action.label" @click.prevent="runModuleAction(action, 'client', client)">{{ moduleActionBusyId===action.id ? 'Working…' : action.label }}</button></div></details></div></td></tr>
        </tbody></table></div>
        <div v-if="clientPages>1" class="resource-pager"><span class="muted mono">Page {{clientPage}} / {{clientPages}}</span><div class="row"><button class="btn sm" :disabled="clientPage<=1||loadingClients" @click="changeClientPage(clientPage-1)">Previous</button><button class="btn sm" :disabled="clientPage>=clientPages||loadingClients" @click="changeClientPage(clientPage+1)">Next</button></div></div>
      </section>

      <section class="card resource-pane">
        <div class="cardhead"><div><span class="eyebrow">SITES</span><h3>{{selectedClient?.name || 'Select a client'}}</h3><p>{{selectedClient ? `Sites belonging to client ${selectedClient.id}.` : 'Choose a client to scope the site directory.'}}</p></div><div class="row"><span v-if="selectedClient" class="pill">{{siteCount}}</span><button v-if="selectedClient&&canManageSites" class="btn primary sm" @click="openCreateSite">New site</button></div></div>
        <label class="field"><span>Search sites</span><input v-model="siteSearch" :disabled="!selectedClient" placeholder="Site name"></label>
        <div v-if="loadingSites && !sites.length" class="state-inline">Loading sites…</div>
        <div v-else-if="!selectedClient" class="empty">Select a client to inspect its sites.</div>
        <div v-else-if="!sites.length" class="empty">No sites match this client and search.</div>
        <div v-else class="tablewrap resource-table"><table><thead><tr><th>Site</th><th>ID</th><th></th></tr></thead><tbody>
          <tr v-for="site in sites" :key="site.id" tabindex="0" @contextmenu="openResourceMenu($event, 'site', site)"><td><b>{{site.name}}</b></td><td class="mono">{{site.id}}</td><td><div class="row resource-actions"><template v-if="canManageSites"><button class="btn sm" @click="openEditSite(site)">Edit</button><button class="btn sm" @click="openCustomFields('site', site)">Fields</button><button class="btn sm danger" @click="openDeleteSite(site)">Delete</button></template><details v-if="moduleActions('site', site).length" class="resource-context-menu" @click.stop><summary class="btn sm">Extensions</summary><div class="resource-context-popover"><button v-for="action in moduleActions('site', site)" :key="action.id" type="button" class="resource-context-action" :class="{danger:action.dangerous}" :disabled="action.state?.enabled===false || !!moduleActionBusyId" :title="action.state?.reason || action.label" @click.prevent="runModuleAction(action, 'site', site)">{{ moduleActionBusyId===action.id ? 'Working…' : action.label }}</button></div></details></div></td></tr>
        </tbody></table></div>
        <div v-if="sitePages>1" class="resource-pager"><span class="muted mono">Page {{sitePage}} / {{sitePages}}</span><div class="row"><button class="btn sm" :disabled="sitePage<=1||loadingSites" @click="changeSitePage(sitePage-1)">Previous</button><button class="btn sm" :disabled="sitePage>=sitePages||loadingSites" @click="changeSitePage(sitePage+1)">Next</button></div></div>
      </section>
    </div>

    <ResourceContextMenu v-if="resourceMenu" :key="resourceMenu.id" :x="resourceMenu.x" :y="resourceMenu.y" :entries="resourceMenu.entries" :opener="resourceMenu.opener" :label="resourceMenu.resourceType==='client' ? 'Client actions' : 'Site actions'" @close="closeResourceMenu" @select="chooseResourceMenuEntry" />

    <div v-if="clientDialog" class="modal-backdrop" @click.self="clientDialog=null">
      <section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="client-resource-title">
        <div class="cardhead"><div><span class="eyebrow">{{clientDialog.mode==='create'?'CREATE CLIENT':'EDIT CLIENT'}}</span><h3 id="client-resource-title">{{clientDialog.mode==='create'?'New client':`Client ${clientDialog.id}`}}</h3></div></div>
        <label class="field"><span>Client name <span class="tt-req" aria-hidden="true">*</span><span class="tt-sr"> required</span></span><input v-model="clientDialog.name" maxlength="255" autofocus :class="{ 'tt-invalid': clientNameError }" @keydown.enter.prevent="saveClient"><span v-if="clientNameError" class="tt-error" role="alert">{{ clientNameError }}</span></label>
        <label v-if="clientDialog.mode==='create'" class="field"><span>First site name <span class="tt-req" aria-hidden="true">*</span><span class="tt-sr"> required</span></span><input v-model="clientDialog.siteName" maxlength="255" :class="{ 'tt-invalid': clientSiteError }" @keydown.enter.prevent="saveClient"><span v-if="clientSiteError" class="tt-error" role="alert">{{ clientSiteError }}</span></label>
        <p class="muted compact-copy">The character | is not allowed in a name. Core decides and shows its own message if a name is refused.</p>
        <template v-if="clientDialog.mode==='create'">
          <div class="section-divider">Custom fields</div>
          <CustomFieldInputs :fields="clientDialog.fields" :status="clientDialog.fieldsStatus" @retry="retryCreateFields('client')" />
        </template>
        <p class="muted compact-copy">Core validates uniqueness and Tactical/Tec-Tac authorization. No customer-specific workflow is stored here.</p>
        <div v-if="dialogError" class="tt-error" role="alert">{{ dialogError }}</div>
        <div class="modal-actions"><button class="btn" :disabled="saving" @click="clientDialog=null">Cancel</button><button class="btn primary" :disabled="saving||!clientDialog.name.trim()||(clientDialog.mode==='create'&&!clientDialog.siteName.trim())" :title="!clientDialog.name.trim() ? 'Fill in Client name first.' : (clientDialog.mode==='create'&&!clientDialog.siteName.trim() ? 'Fill in First site name first.' : undefined)" @click="saveClient">{{saving?'Saving…':'Save client'}}</button></div>
      </section>
    </div>

    <div v-if="siteDialog" class="modal-backdrop" @click.self="siteDialog=null">
      <section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="site-resource-title">
        <div class="cardhead"><div><span class="eyebrow">{{siteDialog.mode==='create'?'CREATE SITE':'EDIT SITE'}}</span><h3 id="site-resource-title">{{siteDialog.mode==='create'?'New site':`Site ${siteDialog.id}`}}</h3></div></div>
        <label class="field"><span>{{ siteDialog.mode==='edit' ? 'Find client to move to' : 'Find client' }}</span><input v-model="siteClientSearch" placeholder="Search client name"></label>
        <label class="field"><span>{{ siteDialog.mode==='edit' ? 'Move to client' : 'Client' }} <span class="tt-req" aria-hidden="true">*</span><span class="tt-sr"> required</span></span><select v-model.number="siteDialog.client_id" :disabled="loadingSiteClientOptions" :class="{ 'tt-invalid': siteClientError }"><option v-for="client in siteClientOptions" :key="client.id" :value="client.id">{{client.name}} · {{client.id}}</option></select><span v-if="siteClientError" class="tt-error" role="alert">{{ siteClientError }}</span></label>
        <label class="field"><span>Site name <span class="tt-req" aria-hidden="true">*</span><span class="tt-sr"> required</span></span><input v-model="siteDialog.name" maxlength="255" autofocus :class="{ 'tt-invalid': siteNameError }" @keydown.enter.prevent="saveSite"><span v-if="siteNameError" class="tt-error" role="alert">{{ siteNameError }}</span></label>
        <p class="muted compact-copy">The character | is not allowed in a name. Core decides and shows its own message if a name is refused.</p>
        <template v-if="siteDialog.mode==='create'">
          <div class="section-divider">Custom fields</div>
          <CustomFieldInputs :fields="siteDialog.fields" :status="siteDialog.fieldsStatus" @retry="retryCreateFields('site')" />
        </template>
        <p v-if="siteDialog.mode==='edit'" class="muted compact-copy">Core decides who may move a site. The agents on the site move with it.</p>
        <div v-if="siteDialog.mode==='edit' && siteDialog.error" class="auth-error" role="alert">{{ siteDialog.error }}</div>
        <div v-if="siteDialog.mode==='edit' && siteEditRefusal?.summary" class="tt-error" role="alert">{{ siteEditRefusal.summary }}</div>
        <div v-else-if="siteDialog.mode==='create' && dialogError" class="tt-error" role="alert">{{ dialogError }}</div>
        <div class="modal-actions"><button class="btn" :disabled="saving" @click="siteDialog=null">Cancel</button><button class="btn primary" :disabled="saving||!siteDialog.name.trim()||!siteDialog.client_id" :title="!siteDialog.name.trim() ? 'Fill in Site name first.' : (!siteDialog.client_id ? 'Choose the Client first.' : undefined)" @click="saveSite">{{saving?'Saving…':'Save site'}}</button></div>
      </section>
    </div>

    <div v-if="deleteDialog" class="modal-backdrop" @click.self="deleteDialog=null">
      <section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="resource-delete-title">
        <div class="cardhead"><div><span class="eyebrow">DELETE {{deleteDialog.type.toUpperCase()}}</span><h3 id="resource-delete-title">{{deleteDialog.row.name}}</h3></div></div>
        <div class="auth-error mb"><b>This is destructive.</b> The resource is deleted from Tactical after any required agent relocation completes.</div>
        <label class="field"><span>Move agents to</span><select v-model="deleteDialog.destination_site_id" :disabled="deleteDialog.loading"><option value="">No destination — valid only when there are no agents</option><option v-for="site in deleteDialog.sites" :key="site.id" :value="String(site.id)">{{site.name}} · site {{site.id}}<template v-if="deleteDialog.type==='client'"> · client {{site.client_id}}</template></option></select></label>
        <p v-if="deleteDialog.type==='site'" class="muted compact-copy">Site deletion only allows relocation to another site under the same client. Core refuses deletion of a client's last site.</p>
        <p v-else class="muted compact-copy">If agents exist under this client, choose a site belonging to a different client. Core moves all agents atomically before deleting the client.</p>
        <div class="modal-actions"><button class="btn" :disabled="saving" @click="deleteDialog=null">Cancel</button><button class="btn danger" :disabled="saving||deleteDialog.loading" @click="confirmDeleteResource">{{saving?'Deleting…':'Delete permanently'}}</button></div>
      </section>
    </div>

    <div v-if="customFieldDialog" class="modal-backdrop" @click.self="customFieldDialog=null">
      <section class="modal-panel" role="dialog" aria-modal="true" aria-labelledby="custom-fields-title">
        <div class="cardhead"><div><span class="eyebrow">CUSTOM FIELDS</span><h3 id="custom-fields-title">{{customFieldDialog.row.name}}</h3><p>Values are stored in Tactical. Hidden custom-field definitions are not exposed here.</p></div></div>
        <div v-if="customFieldDialog.loading" class="state-inline">Loading custom fields…</div>
        <div v-else-if="!customFieldDialog.fields.length" class="empty">No editable custom fields are configured for this resource type.</div>
        <CustomFieldInputs v-else :fields="customFieldDialog.fields" />
        <div v-if="dialogError" class="tt-error" role="alert">{{ dialogError }}</div>
        <div class="modal-actions"><button class="btn" :disabled="saving" @click="customFieldDialog=null">Cancel</button><button class="btn primary" :disabled="saving||customFieldDialog.loading" @click="saveCustomFields">{{saving?'Saving…':'Save fields'}}</button></div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.resources-grid{align-items:start}.resource-pane{min-width:0}.resource-table{max-height:62vh;overflow:auto}.resource-table table{width:100%}.resource-table tr.selected td{background:var(--surface-hover)}.resource-pager{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px}.resource-pager .row{margin:0}.resource-actions{flex-wrap:nowrap;justify-content:flex-end}
</style>
