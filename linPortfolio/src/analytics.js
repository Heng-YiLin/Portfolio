// Visitor analytics: GoatCounter (cookieless, no personal data).
// Henry fills in GOATCOUNTER_CODE once the account exists (the "code" in
// https://<code>.goatcounter.com). While it is '' nothing loads and nothing is
// fetched. For weekVisitors() to work, the site setting "Allow adding visitor
// counts on your website" must be on (it defaults to off).
// count.js already ignores localhost and private networks, so dev runs don't count.

export const GOATCOUNTER_CODE = 'henrylin'

const site = () => `https://${GOATCOUNTER_CODE}.goatcounter.com`

// Load count.js once, async. It counts the landing page itself.
export function loadAnalytics() {
  if (!GOATCOUNTER_CODE || document.querySelector('script[data-goatcounter]')) return
  const s = document.createElement('script')
  s.async = true
  s.src = 'https://gc.zgo.at/count.js'
  s.dataset.goatcounter = `${site()}/count`
  s.onload = () => waiting.splice(0).forEach(countEntry)
  document.head.append(s)
}

// Count an entry being opened (world panel or list-mode deep link) as a page view.
// One opened before count.js has loaded waits for it.
const waiting = []
export function countEntry(id) {
  if (!id || !GOATCOUNTER_CODE) return
  if (!window.goatcounter?.count) return void waiting.push(id)
  window.goatcounter.count({ path: `/#${id}` })
}

const CACHE_KEY = 'gc-week-visitors'
const CACHE_MS = 30 * 60 * 1000
const TIMEOUT_MS = 3000

// Unique visitors over the last 7 days, site-wide, or null on any failure or
// with no code. Never throws; resolves within about 3 s. Cached per tab for 30 min.
// GoatCounter caches these counts for up to four hours on its side.
// Dev: ?visitors=N resolves to N at once (any code, no fetch).
export async function weekVisitors() {
  if (import.meta.env.DEV) {
    const v = new URLSearchParams(location.search).get('visitors')
    if (v !== null) return Number.isFinite(+v) ? +v : null
  }
  if (!GOATCOUNTER_CODE) return null
  try {
    const hit = JSON.parse(sessionStorage.getItem(CACHE_KEY) || 'null')
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.n
  } catch {
    /* storage blocked or bad JSON: fetch instead */
  }
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const start = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10) // year-month-day
    const r = await fetch(`${site()}/counter/TOTAL.json?start=${start}`, { signal: ctl.signal })
    if (!r.ok) return null
    const j = await r.json()
    const n = parseInt(String(j.count ?? j.count_unique ?? '').replace(/\D/g, ''), 10)
    if (!Number.isFinite(n)) return null
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ n, at: Date.now() }))
    } catch {
      /* fine without a cache */
    }
    return n
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
