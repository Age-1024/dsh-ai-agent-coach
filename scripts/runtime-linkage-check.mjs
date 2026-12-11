// Real browser diagnostic against the existing DSH URL; never sends prompts,
// creates sessions, changes permissions or starts a replacement server.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const { chromium } = require(process.env.DSH_PLAYWRIGHT_PATH || 'D:/Users/ex_tangqk2/.dsh/profiles/desktop/node_modules/playwright-core')
const out = fileURLToPath(new URL('../docs/runtime-linkage/', import.meta.url))
mkdirSync(out, { recursive: true })
const report = { url: 'http://127.0.0.1:19387', at: new Date().toISOString(), actions: [], errors: [], clientHash: createHash('sha256').update(readFileSync(new URL('../client/client.js', import.meta.url))).digest('hex') }
let browser
let page
try {
  browser = await chromium.launch({ headless: true, executablePath: process.env.DSH_BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  page = await context.newPage()
  page.on('pageerror', error => report.errors.push(error.message))
  // Use the legitimate URL supplied by this DSH session (including its own
  // web authentication). Never print/persist its query string or credentials.
  const runtimeUrl = process.env.DSH_GUI_AUTH_URL || process.env.DSH_WEB_URL || report.url
  const parsed = new URL(runtimeUrl)
  if (parsed.origin !== report.url) throw new Error('Runtime URL does not match the existing DSH GUI origin')
  const response = await page.goto(runtimeUrl, { waitUntil: 'domcontentloaded', timeout: 30000 })
  if (response?.status() === 401) {
    report.httpStatus = 401
    throw new Error('The existing desktop GUI requires an authenticated session; the supplied runtime URL does not authenticate a standalone test browser')
  }
  await page.getByRole('button', { name: 'AI 教练', exact: true }).first().waitFor({ state: 'visible', timeout: 30000 })
  report.actions.push({ step: 'existing GUI loaded', title: await page.title() })
  await page.getByRole('button', { name: 'AI 教练', exact: true }).first().click()
  await page.locator('.aac-root').waitFor({ state: 'visible', timeout: 15000 })
  await page.locator('.aac-row').first().waitFor({ state: 'visible', timeout: 30000 })
  report.loadedRevision = await page.locator('.aac-root').getAttribute('data-aac-revision')
  assert.equal(report.loadedRevision, 'session-linkage-r2', 'GUI has not loaded the current client patch')
  report.actions.push({ step: 'coach overview opened', count: await page.locator('.aac-row').count(), revision: report.loadedRevision })
  const desired = process.env.DSH_SESSION_ID
  assert.ok(desired && /^session-[a-zA-Z0-9-]+$/.test(desired), 'A real current Session ID is required')
  // Select only this conversation; never scan unrelated conversation reports.
  const row = page.locator(`.aac-row[data-session-id="${desired}"]`)
  await row.waitFor({ state: 'visible', timeout: 30000 })
  await row.click()
  await page.locator('.aac-foot').waitFor({ state: 'visible', timeout: 10000 })
  assert.equal((await page.locator('.aac-foot').last().innerText()).trim(), `Session ${desired}`)
  await page.getByText(/实时投影已订阅|实时同步失败/).first().waitFor({ timeout: 30000 })
  const text = await page.locator('.aac-root').innerText()
  assert.ok(text.includes('实时投影已订阅') && !text.includes('实时同步失败'), 'Report has no successful live subscription')
  report.current = { session: desired, text }
  await page.screenshot({ path: `${out}/current-report.png`, fullPage: true })
  // Navigate to that same existing conversation, then exercise its real header.
  // This neither submits a prompt nor creates/archives a Session.
  await page.getByRole('button', { name: `打开对话 · Session ${desired}`, exact: true }).click()
  await page.locator('.aac-open').waitFor({ state: 'visible', timeout: 10000 })
  await page.locator('.aac-open').click()
  await page.locator('.aac-foot').waitFor({ state: 'visible', timeout: 10000 })
  assert.equal((await page.locator('.aac-foot').last().innerText()).trim(), `Session ${desired}`, 'Header must reopen exactly this Session report')
  report.actions.push({ step: 'existing conversation header reopened the correct report', session: desired })
  await page.screenshot({ path: `${out}/header-report.png`, fullPage: true })
  report.status = 'current-report-and-header-verified'
} catch (error) {
  report.status = report.httpStatus === 401 ? 'blocked-authentication' : 'failed'
  const redact = text => String(text).replace(/https?:\/\/[^\s"'<>]+/g, value => { try { const url = new URL(value); return `${url.origin}${url.pathname}` } catch { return '[URL redacted]' } })
  report.errors = report.errors.map(redact)
  report.errors.push(redact(error.stack || error.message))
  if (page) {
    report.failurePage = { url: new URL(page.url()).origin, title: await page.title(), text: (await page.locator('body').innerText()).slice(0, 12000), buttons: await page.getByRole('button').allTextContents() }
    await page.screenshot({ path: `${out}/failure.png`, fullPage: false })
    console.log(JSON.stringify(report.failurePage, null, 2))
  }
  process.exitCode = 1
} finally {
  await browser?.close()
  writeFileSync(`${out}/browser-report.json`, JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ status: report.status, actions: report.actions, current: report.current?.session, errors: report.errors, evidence: `${out}/browser-report.json` }, null, 2))
}
