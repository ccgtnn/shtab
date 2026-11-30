import process from 'node:process'
import console from 'node:console'
import { setTimeout } from 'node:timers/promises'

const token = process.env.BACKUP_REPO_TOKEN
if (!token) throw new Error('BACKUP_REPO_TOKEN is required; migration is blocked')
const repo = 'ccgtnn/shtab-backups'
const requestId = `migration-${process.env.GITHUB_SHA}-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT}`
async function api(path, options = {}) {
  const response = await globalThis.fetch(`https://api.github.com/repos/${repo}/${path}`, {
    ...options, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
  })
  if (!response.ok) throw new Error(`Backup API failed (${response.status}); migration is blocked`)
  return response.status === 204 ? null : response.json()
}
await api('actions/workflows/backup.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { request_id: requestId } }) })
const deadline = Date.now() + 12 * 60 * 1000
while (Date.now() < deadline) {
  const { workflow_runs: runs } = await api('actions/workflows/backup.yml/runs?event=workflow_dispatch&per_page=100')
  const run = runs.find((candidate) => candidate.display_title === `backup / ${requestId}`)
  if (run?.status === 'completed') {
    if (run.conclusion !== 'success') throw new Error(`Pre-migration backup failed (${run.conclusion}); migration is blocked`)
    console.log(`Verified pre-migration backup: ${run.html_url}`)
    process.exit(0)
  }
  await setTimeout(10000)
}
throw new Error('Pre-migration backup timed out; migration is blocked')
