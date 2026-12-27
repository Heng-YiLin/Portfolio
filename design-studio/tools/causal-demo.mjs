// Builds the live demo of Henry's thesis app (public repo, MIT) into
// linPortfolio/public/demo/causal-gui/. Usage: node causal-demo.mjs <workDir>
// The app's own code is used as it is, with three changes for a static host:
// routes live in the hash (GitHub Pages has no rewrites), it opens on a sample
// diagram when nothing is saved yet, and its tab is titled.
import { execSync } from 'node:child_process'
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const COMMIT = process.env.CAUSAL_COMMIT ?? '07972cf' // what is on the site now
const work = join(resolve(process.argv[2]), 'causal-demo')
const out = join(dirname(fileURLToPath(import.meta.url)), '../../linPortfolio/public/demo/causal-gui')
const run = (cmd, cwd = work) => execSync(cmd, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString()

if (!existsSync(work)) run(`git clone -q https://github.com/Heng-YiLin/CausalGUI "${work}"`, process.cwd())
run('git fetch -q')
run(`git checkout -q --force --detach ${COMMIT}`)
if (!existsSync(join(work, 'node_modules'))) run('npm install --no-audit --no-fund --ignore-scripts')

const edit = (file, pairs) => {
  const p = join(work, file)
  let s = readFileSync(p, 'utf8')
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(`${file} no longer has: ${a}`)
    s = s.replace(a, () => b)
  }
  writeFileSync(p, s)
}

// the sample: congestion, and the two ways a city answers it
const N = [['1', 'Road congestion', 420, 40], ['2', 'Travel time', 760, 180], ['3', 'Public transport use', 640, 430], ['4', 'Cars on the road', 120, 200], ['5', 'Road building', 380, 250], ['6', 'Appeal of driving', 250, 450]]
const E = [['4', '1', '+', 3, 1], ['1', '2', '+', 3, 1], ['2', '3', '+', 2, 2], ['3', '4', '-', 2, 2], ['1', '5', '+', 2, 3], ['5', '2', '-', 2, 3], ['2', '6', '-', 3, 1], ['6', '4', '+', 3, 1]]
const nodes = N.map(([id, label, x, y]) => ({ id, type: 'custom', position: { x, y }, data: { label } }))
const edges = E.map(([source, target, sign, impact, control]) => ({
  id: `e${source}-${target}`, source, target, type: 'floating',
  markerEnd: { type: 'arrowclosed', color: '#b1b1b7' },
  data: { label: '', sign, impact, control, offset: 40 },
}))
const seed = `<script>try { if (localStorage.getItem('savedNodes') === null) { localStorage.setItem('savedNodes', ${JSON.stringify(JSON.stringify(nodes))}); localStorage.setItem('savedEdges', ${JSON.stringify(JSON.stringify(edges))}) } } catch (e) {}</script>`

edit('src/App.jsx', [['BrowserRouter as Router', 'HashRouter as Router']])
const html = readFileSync(join(work, 'index.html'), 'utf8')
writeFileSync(join(work, 'index.html'), html
  .replace(/<title>[^<]*<\/title>/, '<title>CausalGUI, a causal loop diagram editor by Henry Lin</title>')
  .replace('</head>', `<meta name="robots" content="noindex" />${seed}</head>`))

run('npx vite build --base=./ --logLevel=error')
rmSync(out, { recursive: true, force: true })
cpSync(join(work, 'dist'), out, { recursive: true })
cpSync(join(work, 'LICENSE'), join(out, 'LICENSE.txt'))
console.log(`built ${run('git rev-parse --short HEAD').trim()} into ${out}`)
