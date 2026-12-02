import process from 'node:process'
import console from 'node:console'
import { setTimeout } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const repo = 'ccgtnn/shtab-backups'
const workflow = 'actions/workflows/backup.yml'
const timeout = 12 * 60_000
const interval = 30_000
const blocked = 'migration is blocked'
const validId = id => Number.isSafeInteger(id) && id > 0

export async function requestBackup({ token, requestId, fetch = globalThis.fetch, now = Date.now, sleep = setTimeout, log = console.log }) {
  if (!token || !requestId) throw new Error(`Backup token and request ID are required; ${blocked}`)
  const start = now(), deadline = start + timeout
  const remaining = () => deadline - now()
  const timedOut = () => new Error(`Pre-migration backup timed out after 12 minutes (${requestId}); ${blocked}`)

  async function api(path, body) {
    if (remaining() <= 0) throw timedOut()
    const headers = {
      Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json', 'Cache-Control': 'no-cache', 'X-GitHub-Api-Version': '2022-11-28',
    }
    let response
    try {
      response = await fetch(`https://api.github.com/repos/${repo}/${path}`, {
        headers, method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
        signal: globalThis.AbortSignal.timeout(Math.min(10_000, remaining())),
        redirect: 'error',
      })
      if (response.ok) {
        const data = response.status === 204 ? null : await response.json()
        return { data, next: /;\s*rel="next"/.test(response.headers.get('link') ?? '') }
      }
    } catch {
      if (!body) return { waiting: 'API request interrupted' }
      throw new Error(`Backup dispatch did not return a usable response; ${blocked}`)
    }
    if (!body && (response.status === 404 || response.status === 429 || response.status >= 500
      || (response.status === 403 && (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after'))))) {
      return { waiting: `API HTTP ${response.status}` }
    }
    throw new Error(`Backup API failed (HTTP ${response.status}); ${blocked}`)
  }

  log(`Dispatching encrypted backup for ${requestId}`)
  // Dispatch once. Retrying a POST with an ambiguous outcome could create a duplicate.
  const dispatch = await api(`${workflow}/dispatches`, { ref: 'main', inputs: { request_id: requestId }, return_run_details: true })
  let runId = dispatch.data?.workflow_run_id
  if (dispatch.data !== null && !validId(runId)) throw new Error(`Backup dispatch returned an invalid run ID; ${blocked}`)
  log(runId ? `Backup dispatch returned run #${runId}` : `Backup dispatch accepted; locating ${requestId} in workflow runs`)

  while (remaining() > 0) {
    const pollStarted = now()
    let run, waiting
    if (!runId) {
      // Legacy HTTP 204 response. Avoid server-side event, branch and date indexes.
      for (let page = 1; ; page++) {
        const result = await api(`${workflow}/runs?per_page=100&page=${page}`)
        if (result.waiting) { waiting = result.waiting; break }
        const match = result.data?.workflow_runs?.find(candidate =>
          candidate.event === 'workflow_dispatch' && candidate.head_branch === 'main'
          && candidate.display_title === `backup / ${requestId}` && validId(candidate.id))
        if (match) { runId = match.id; break }
        if (!result.next) break
      }
    }
    if (runId) {
      const result = await api(`actions/runs/${runId}`)
      run = result.data
      waiting = result.waiting
      if (run && run.id !== runId) throw new Error(`Backup API returned a different run; ${blocked}`)
    }
    if (remaining() <= 0) break
    if (run?.status === 'completed') {
      if (run.conclusion !== 'success') throw new Error(`Pre-migration backup #${runId} failed (${run.conclusion}); ${blocked}`)
      const url = `https://github.com/${repo}/actions/runs/${runId}`
      log(`Verified pre-migration backup: ${url}`)
      return runId
    }
    const elapsed = Math.floor((now() - start) / 1000)
    log(`Backup ${requestId}${runId ? ` (#${runId})` : ''} after ${elapsed}s: ${waiting ?? run?.status ?? 'run not visible yet'}`)
    await sleep(Math.max(0, Math.min(interval - (now() - pollStarted), remaining())))
  }
  throw timedOut()
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { BACKUP_REPO_TOKEN: token, GITHUB_SHA: sha, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt } = process.env
  if (!sha || !run || !attempt) throw new Error(`GitHub Actions run identifiers are required; ${blocked}`)
  await requestBackup({ token, requestId: `migration-${sha}-${run}-${attempt}` })
}
