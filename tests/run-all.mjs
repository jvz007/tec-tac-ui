// 0.12.117: the whole ordered test list. npm test runs `node tests/run-all.mjs`. The old `test` script was one line of about 8040
// characters and npm on Windows (cmd) stops a command line at 8191, so the list lives here. Append a new test at the end of ENTRIES.
// Each entry is `bash tests/<name>.sh` or `node tests/<name>.mjs`, run from the package root with its output shown. The run stops at
// the first failure, names the entry and exits non-zero. TT_TEST_LIST (a file with one entry per line) replaces the list; the runner
// test uses it with a temporary failing entry.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const ENTRIES = [
  'bash tests/foundation.sh',
  'bash tests/session-security-ui.sh',
  'bash tests/mfa-admin-recovery-ui.sh',
  'bash tests/release-workflow-lockfile.sh',
  'bash tests/history-pagination-ui.sh',
  'bash tests/login-session-pagination-ui.sh',
  'bash tests/scheduler-history-pagination-ui.sh',
  'bash tests/account-security-policy-ui.sh',
  'bash tests/d5-scope-health-ui.sh',
  'node tests/d5-scope-health.mjs',
  'node tests/core-navigation-resources.mjs',
  'bash tests/ui-hygiene-0.12.45.sh',
  'bash tests/ui-0.12.46.sh',
  'bash tests/ui-partial-closure-0.12.47.sh',
  'bash tests/ui-tracker-closure-0.12.48.sh',
  'bash tests/ui-0.12.49.sh',
  'bash tests/ui-0.12.50.sh',
  'bash tests/ui-0.12.51.sh',
  'bash tests/ui-0.12.52.sh',
  'bash tests/ui-0.12.53.sh',
  'bash tests/ui-0.12.54.sh',
  'bash tests/ui-tracker-open-closure-0.12.55.sh',
  'node tests/release-notes-l74.mjs',
  'bash tests/ui-0.12.56.sh',
  'node tests/ui-l69-resource-search-0.12.57.mjs',
  'node tests/ui-0.12.57-1.mjs',
  'node tests/ui-0.12.57-2.mjs',
  'bash tests/ui-backup-restore-d2-d3-0.12.58.sh',
  'node tests/api-contract-routes-0.12.58-1.mjs',
  'node tests/ui-backup-restore-d2-d3-0.12.59.mjs',
  'node tests/my-account-0.12.60.mjs',
  'node tests/resource-features-0.12.61.mjs',
  'node tests/extension-hooks-0.12.62.mjs',
  'node tests/feature-closure-0.12.63.mjs',
  'node tests/browser-contract-catalog-0.12.64.mjs',
  'node tests/tracker-final-closure-0.12.65.mjs',
  'node tests/backup-restore-final-closure-0.12.65.mjs',
  'node tests/f1-f2-my-account-done-when-0.12.66.mjs',
  'node tests/f4-runtime-context-done-when-0.12.66.mjs',
  'node tests/f5-f7-resources-done-when-0.12.66.mjs',
  'node tests/f8-f10-extension-surfaces-done-when-0.12.66.mjs',
  'node tests/tracker-acceptance-0.12.67.mjs',
  'node tests/d3-f4-production-closure-0.12.68.mjs',
  'node tests/f9-f10-production-closure-0.12.69.mjs',
  'node tests/f1-password-error-0.12.70.mjs',
  'node tests/networkprobe-runtime-context-0.12.71.mjs',
  'node tests/f8-sso-completion-0.12.72.mjs',
  'node tests/d3-seamless-restore-0.12.74.mjs',
  'node tests/f1-f8-tracker-closure-0.12.75.mjs',
  'node tests/f8-oidc-done-when-0.12.76.mjs',
  'node tests/f8-tactical-native-sso-0.12.77.mjs',
  'node tests/f8-public-module-login-e2e-0.12.78.mjs',
  'node tests/d3-ad3-seamless-restore-0.12.80.mjs',
  'node tests/api-error-shape-0.12.81.mjs',
  'node tests/module-failure-containment-0.12.81.mjs',
  'node tests/module-register-timeout-0.12.81.mjs',
  'node tests/hidden-when-denied-0.12.81.mjs',
  'bash tests/csp-nginx-0.12.81.sh',
  'node tests/runtime-settings-control-0.12.81.mjs',
  'node tests/module-navigation-scope-0.12.82.mjs',
  'node tests/update-source-0.12.82.mjs',
  'node tests/module-runtime-docs-0.12.82.mjs',
  'bash tests/csp-report-only-default-0.12.83.sh',
  'bash tests/csp-prod-url-0.12.83.sh',
  'node tests/csp-violations-0.12.83.mjs',
  'node tests/system-settings-page-0.12.83.mjs',
  'node tests/update-source-stage-0.12.83.mjs',
  'node tests/discovered-version-0.12.84.mjs',
  'node tests/stable-release-0.12.85.mjs',
  'node tests/update-source-superuser-0.12.86.mjs',
  'node tests/stable-release-branch-switch-0.12.86.mjs',
  'node tests/tactical-operations-0.12.87.mjs',
  'node tests/tactical-permissions-context-0.12.87.mjs',
  'node tests/stable-release-not-refreshed-0.12.87.mjs',
  'node tests/tactical-operation-scope-0.12.88.mjs',
  'node tests/module-replacement-status-0.12.88.mjs',
  'node tests/tactical-operation-binding-0.12.89.mjs',
  'node tests/module-replacement-confirm-0.12.89.mjs',
  'node tests/stable-release-cached-0.12.89.mjs',
  'node tests/module-replacement-handback-0.12.90.mjs',
  'node tests/module-category-0.12.91.mjs',
  'node tests/tactical-operations-query-file-0.12.91.mjs',
  'node tests/module-replacement-second-empty-0.12.91.mjs',
  'node tests/module-handback-warning-0.12.92.mjs',
  'node tests/notice-stream-toast-0.12.92.mjs',
  'node tests/upload-limit-setting-0.12.92.mjs',
  'node tests/endpoint-grid-columns-0.12.93.mjs',
  'node tests/tactical-scope-context-0.12.93.mjs',
  'node tests/module-intake-sets-0.12.94.mjs',
  'node tests/topbar-stacking-0.12.94.mjs',
  'node tests/popup-mode-0.12.95.mjs',
  'node tests/module-intake-batch-0.12.95.mjs',
  'node tests/module-install-guard-0.12.95.mjs',
  'node tests/role-scope-pickers-0.12.96.mjs',
  'node tests/resource-create-fields-0.12.96.mjs',
  'node tests/resources-menu-rule-0.12.96.mjs',
  'node tests/confirm-dialog-0.12.96.mjs',
  'node tests/confirm-dialog-adoption-0.12.96.mjs',
  'node tests/popup-route-prefix-0.12.96.mjs',
  'node tests/popup-optional-param-0.12.97.mjs',
  'node tests/popup-publishers-0.12.97.mjs',
  'node tests/signin-setup-wording-0.12.97.mjs',
  'node tests/system-name-0.12.97.mjs',
  'node tests/resource-create-custom-fields-0.12.97.mjs',
  'node tests/ui-design-standards-8-1-0.12.97.mjs',
  'node tests/roles-scope-retry-0.12.97.mjs',
  'node tests/context-action-confirm-abandoned-0.12.97.mjs',
  'node tests/site-move-0.12.98.mjs',
  'node tests/system-name-superuser-0.12.98.mjs',
  'node tests/revoke-all-sessions-0.12.98.mjs',
  'node tests/session-theme-0.12.98.mjs',
  'node tests/resource-create-never-blocked-0.12.98.mjs',
  'node tests/revoke-all-sessions-0.12.99.mjs',
  'node tests/site-move-follows-tactical-0.12.99.mjs',
  'node tests/resource-context-menu-0.12.99.mjs',
  'node tests/signin-step-wording-0.12.99.mjs',
  'node tests/nav-tactical-permission-0.12.99.mjs',
  'node tests/session-theme-clear-0.12.99.mjs',
  'node tests/api-keys-page-0.12.100.mjs',
  'node tests/sso-admin-page-0.12.100.mjs',
  'node tests/table-dialog-tabs-0.12.100.mjs',
  'node tests/contract-docs-0.12.100.mjs',
  'node tests/notice-toast-once-0.12.101.mjs',
  'node tests/access-panels-reload-0.12.101.mjs',
  'node tests/module-services-0.12.101.mjs',
  'node tests/header-popover-layer-0.12.101.mjs',
  'node tests/tactical-websocket-0.12.102.mjs',
  'node tests/tactical-websocket-contract-docs-0.12.102.mjs',
  'node tests/module-unload-0.12.102.mjs',
  'node tests/module-services-permissions-0.12.102.mjs',
  'node tests/signed-out-no-toast-0.12.103.mjs',
  'node tests/job-follow-0.12.103.mjs',
  'node tests/xterm-dependency-0.12.104.mjs',
  'node tests/terminal-widget-0.12.104.mjs',
  'node tests/terminal-widget-binding-0.12.104.mjs',
  'node tests/terminal-widget-contract-docs-0.12.104.mjs',
  'node tests/tactical-websocket-server-terminal-0.12.105.mjs',
  'node tests/tactical-websocket-server-terminal-docs-0.12.105.mjs',
  'node tests/tactical-ui-preferences-0.12.106.mjs',
  'node tests/tactical-ui-apply-0.12.106.mjs',
  'node tests/date-format-0.12.106.mjs',
  'node tests/module-preferences-0.12.106.mjs',
  'node tests/module-preferences-docs-0.12.106.mjs',
  'node tests/tactical-colours-always-0.12.107.mjs',
  'node tests/loading-bar-0.12.107.mjs',
  'node tests/tactical-ui-held-0.12.107.mjs',
  'node tests/loading-bar-theme-colours-0.12.108.mjs',
  'node tests/module-preferences-debounce-0.12.108.mjs',
  'node tests/core-requirement-0.12.109.mjs',
  'node tests/module-repository-skipped-0.12.109.mjs',
  'node tests/module-preferences-merged-result-0.12.109.mjs',
  'node tests/signin-parity-0.12.110.mjs',
  'bash tests/python-bin-0.12.110.sh',
  'node tests/release-0.13.14.mjs',
  'node tests/online-catalog-availability-0.12.111.mjs',
  'node tests/shared-select-tags-0.12.111.mjs',
  'node tests/shared-components-docs-0.12.111.mjs',
  'node tests/grid-columns-host-abort-0.12.111.mjs',
  'node tests/module-dialogs-0.12.112.mjs',
  'node tests/sign-in-landing-0.12.112.mjs',
  'node tests/repository-sync-schedule-0.12.112.mjs',
  'bash tests/installer-refusal-0.12.112.sh',
  'node tests/installer-refusal-view-0.12.112.mjs',
  'node tests/row-menu-0.12.112.mjs',
  'node tests/shared-select-server-search-0.12.112.mjs',
  'bash tests/installer-env-config-0.12.113.sh',
  'node tests/installer-env-config-0.12.113.mjs',
  'bash tests/csp-env-config-source-0.12.113.sh',
  'node tests/theme-tokens-0.12.114.mjs',
  'node tests/shared-kit-0.12.114.mjs',
  'node tests/shared-select-aria-0.12.114.mjs',
  'node tests/theme-docs-0.12.114.mjs',
  'node tests/sort-arrows-0.12.115.mjs',
  'bash tests/installer-header-0.12.115.sh',
  'bash tests/installer-nginx-block-0.12.115.sh',
  'bash tests/filter-editor-0.12.116.sh',
  'node tests/filter-editor-date-number-0.12.117.mjs',
  'node tests/filter-editor-docs-0.12.117.mjs',
  'node tests/filter-editor-viewkey-0.12.117.mjs',
  'node tests/test-runner-0.12.117.mjs',
  // 0.12.118
  'node tests/kit-floating-window-0.12.118.mjs',
  'node tests/kit-formrow-stacked-taginput-0.12.118.mjs',
  'node tests/module-job-history-0.12.118.mjs',
  'node tests/licensing-controls-0.12.118.mjs',
  'node tests/licence-override-0.12.118.mjs',
  'node tests/scheduler-creator-filters-0.12.118.mjs',
  'node tests/scheduler-pending-completion-0.12.118.mjs',
  'node tests/scheduler-event-jobs-0.12.118.mjs',
  'node tests/module-manager-brand-board-0.12.118.mjs',
  // 0.12.119
  'node tests/module-manager-brand-board-0.12.119.mjs',
  'node tests/job-log-access-0.12.119.mjs',
  'node tests/job-log-download-revoke-0.12.119.mjs',
  'node tests/schedules-filter-open-editor-0.12.119.mjs',
  // 0.12.120
  'node tests/system-update-log-download-0.12.120.mjs',
  // 0.12.121
  'node tests/dependency-audit-0.12.121.mjs',
  // 0.12.122
  'node tests/dependency-audit-0.12.122.mjs',
  // 0.12.123
  'node tests/scheduler-orphaned-0.12.123.mjs',
  'node tests/system-update-rollback-warning-0.12.123.mjs',
  // 0.12.124
  'node tests/github-rate-limit-0.12.124.mjs',
  // 0.12.125
  'node tests/module-updates-0.12.125.mjs',
  'node tests/system-update-stale-head-0.12.126.mjs',
  // 0.12.127
  'node tests/tactical-161-parity-0.12.127.mjs',
  // 0.13.0
  // 0.13.2
  'node tests/bulk-stage-0.13.2.mjs',
  // 0.13.3
  'node tests/system-update-versions-0.13.3.mjs',
  // 0.13.4
  'node tests/result-check-0.13.4.mjs',
  // 0.13.5
  'node tests/roles-permission-label-0.13.5.mjs',
  // 0.13.6
  'node tests/console-certificates-0.13.6.mjs',
  'node tests/console-certificates-page-0.13.6.mjs',
  'node tests/console-certificate-validity-0.13.6.mjs',
  // 0.13.7
  'node tests/console-certificates-enrol-link-0.13.7.mjs',
  // 0.13.8
  'node tests/console-sign-in-0.13.8.mjs',
  'node tests/console-sign-in-route-0.13.8.mjs',
  'node tests/console-enrol-0.13.8.mjs',
  'node tests/console-sessions-label-0.13.8.mjs',
  'node tests/console-certificates-hint-0.13.8.mjs',
  // 0.13.9
  'node tests/console-ui-url-0.13.9.mjs',
  'node tests/console-sign-in-route-0.13.9.mjs',
  // 0.13.10
  'node tests/console-ui-url-bare-host-0.13.10.mjs',
  // 0.13.11
  'node tests/form-rules-0.13.11.mjs',
  'node tests/console-ui-url-maximum-0.13.11.mjs',
  // 0.13.12
  'node tests/installer-address-0.13.12.mjs',
  // 0.13.13
  'node tests/form-follow-up-0.13.13.mjs',
  // 0.13.14
  'node tests/sso-login-buttons-0.13.14.mjs',
]

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function loadEntries(env = process.env) {
  const file = env.TT_TEST_LIST
  if (!file) return ENTRIES
  return fs.readFileSync(file, 'utf8').split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
}

export function runAll(entries = loadEntries(), { cwd = ROOT, out = console.log } = {}) {
  let ran = 0
  for (const entry of entries) {
    const match = /^(bash|node) (tests\/[\w.-]+\.(?:sh|mjs))$/.exec(entry)
    if (!match) { out(`Test entry not understood: ${entry}`); return { ok: false, ran, failed: entry } }
    const result = spawnSync(match[1], [match[2]], { cwd, stdio: 'inherit' })
    ran += 1
    if (result.error || result.status !== 0) {
      out(`FAILED: ${entry}${result.error ? ` (${result.error.message})` : ` (exit ${result.status})`}`)
      return { ok: false, ran, failed: entry }
    }
  }
  out(`All ${ran} test entries passed.`)
  return { ok: true, ran, failed: null }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exit(runAll().ok ? 0 : 1)
}
