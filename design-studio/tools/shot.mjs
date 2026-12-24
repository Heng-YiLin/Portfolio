// Headless shots of the dev world at given seek/look spots, plus the dev check
// lines, stats() and passes(). Usage:
//   node shot.mjs <url> <outDir> <prefix> [spots.json] [--wait ms] [--size WxH]
// spots.json: [{ "name": "truck", "t": 36, "look": [7.3, -2.2, 1.3] }, ...]
// Prints a JSON report: console lines matching [..], errors, stats per spot.
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [url, outDir, prefix, spotsFile] = process.argv.slice(2)
const waitArg = process.argv.indexOf('--wait')
const settle = waitArg > 0 ? +process.argv[waitArg + 1] : 30000
const sizeArg = process.argv.indexOf('--size') // e.g. --size 390x844, a phone
const [W, H] = sizeArg > 0 ? process.argv[sizeArg + 1].split('x').map(Number) : [1400, 900]
const spots = spotsFile ? JSON.parse(readFileSync(spotsFile, 'utf8')) : []
mkdirSync(outDir, { recursive: true })

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const port = 9300 + Math.floor(Math.random() * 500)
const profile = mkdtempSync(join(tmpdir(), 'shot-'))
const chrome = spawn(CHROME, [
  '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  '--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--window-size=${W},${H}`,
  '--no-first-run', '--no-default-browser-check', 'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let targets
for (let i = 0; i < 50; i++) {
  try {
    targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    if (targets.some((t) => t.type === 'page')) break
  } catch {}
  await sleep(200)
}
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const pending = new Map()
const logs = []
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m)
    pending.delete(m.id)
  } else if (m.method === 'Runtime.consoleAPICalled') {
    logs.push(`${m.params.type}: ${m.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`)
  } else if (m.method === 'Runtime.exceptionThrown') {
    logs.push(`exception: ${m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text}`)
  } else if (m.method === 'Log.entryAdded') {
    logs.push(`${m.params.entry.level}: ${m.params.entry.text}`)
  }
}
const send = (method, params = {}) =>
  new Promise((r) => {
    const i = ++id
    pending.set(i, r)
    ws.send(JSON.stringify({ id: i, method, params }))
  })
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })
  return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description
}

await send('Runtime.enable')
await send('Log.enable')
await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: W < 600 })
if (W < 600) {
  // a phone is a touch screen: no hover, so the call-out labels show as they do there
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'hover', value: 'none' }, { name: 'pointer', value: 'coarse' }, { name: 'any-hover', value: 'none' }] })
}
if (process.argv.includes('--reduce')) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
await send('Page.navigate', { url })
for (let i = 0; i < 100 && !(await evaluate('!!window.__world')); i++) await sleep(300)
await sleep(settle) // the intro, and the dev sweeps, which log after a while
const report = { spots: {}, overview: null }
// close the intro card so it never covers a shot
await evaluate(`document.querySelector('#intro button[aria-label], #intro .close, #intro [data-close]')?.click()`)
const evalArg = process.argv.indexOf('--eval')
if (evalArg > 0) report.eval = await evaluate(process.argv[evalArg + 1])
report.overview = await evaluate('JSON.stringify({ stats: __world.stats(), passes: __world.passes() })')
await sleep(3000) // closing the card refits the overview: a 0.9 s glide, which a heavy scene in headless Chrome can take much longer to play
const shotTo = async (file) => {
  const r = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(file, Buffer.from(r.result.data, 'base64'))
}
await shotTo(join(outDir, `${prefix}-overview.png`))
for (const s of spots) {
  await evaluate(`__world.seek(${s.t}); __world.look(${s.look.join(',')})`)
  await sleep(s.wait ?? 250)
  await shotTo(join(outDir, `${prefix}-${s.name}.png`))
  report.spots[s.name] = await evaluate('JSON.stringify(__world.stats())')
}
report.logs = logs.filter((l) => /\[|error|exception|warn/i.test(l))
console.log(JSON.stringify(report, null, 1))
ws.close()
chrome.kill()
process.exit(0)
