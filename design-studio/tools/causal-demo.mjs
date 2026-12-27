// Builds the live demo of Henry's thesis app (public repo, MIT) into
// linPortfolio/public/demo/causal-gui/. Usage: node causal-demo.mjs <workDir>
// The app's own code is used as it is, with three changes for a static host:
// routes live in the hash (GitHub Pages has no rewrites), it opens on a sample
// diagram when nothing is saved yet, and its tab is titled. A few more make it
// usable on a phone (the thesis entry's main button leads here): the header wraps,
// the sample has an upright layout, the whole diagram fits, and a tap on the add
// button adds a variable (dragging it out needs a mouse).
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
  let s = readFileSync(p, 'utf8').replaceAll('\r\n', '\n') // a Windows checkout
  for (const [a, b] of pairs) {
    if (!s.includes(a)) throw new Error(`${file} no longer has: ${a}`)
    s = s.replace(a, () => b)
  }
  writeFileSync(p, s)
}

// the sample: congestion, and the two ways a city answers it
const N = [['1', 'Road congestion', 420, 40], ['2', 'Travel time', 760, 180], ['3', 'Public transport use', 640, 430], ['4', 'Cars on the road', 120, 200], ['5', 'Road building', 380, 250], ['6', 'Appeal of driving', 250, 450]]
const E = [['4', '1', '+', 3, 1], ['1', '2', '+', 3, 1], ['2', '3', '+', 2, 2], ['3', '4', '-', 2, 2], ['1', '5', '+', 2, 3], ['5', '2', '-', 2, 3], ['2', '6', '-', 3, 1], ['6', '4', '+', 3, 1]]
const layout = (at) => JSON.stringify(JSON.stringify(N.map(([id, label, x, y]) => ({ id, type: 'custom', position: at ? { x: at[id][0], y: at[id][1] } : { x, y }, data: { label } }))))
// the same six for an upright phone: two columns, so the names stay readable
const UPRIGHT = { 1: [70, 0], 4: [0, 150], 2: [262, 190], 5: [125, 300], 6: [0, 540], 3: [200, 620] }
const edges = E.map(([source, target, sign, impact, control]) => ({
  id: `e${source}-${target}`, source, target, type: 'floating',
  markerEnd: { type: 'arrowclosed', color: '#b1b1b7' },
  data: { label: '', sign, impact, control, offset: 40 },
}))
const seed = `<script>try { if (localStorage.getItem('savedNodes') === null) { localStorage.setItem('savedNodes', matchMedia('(max-width: 760px) and (orientation: portrait)').matches ? ${layout(UPRIGHT)} : ${layout()}); localStorage.setItem('savedEdges', ${JSON.stringify(JSON.stringify(edges))}) } } catch (e) {}</script>`

edit('src/App.jsx', [['BrowserRouter as Router', 'HashRouter as Router']])

// phones. The style is unlayered, so it wins over the app's Tailwind classes
const phone = `<style>
@media (max-width: 760px) {
  nav.fixed > div > div { flex-direction: column; align-items: flex-start; gap: 0; padding: 6px 0 0; }
  nav.fixed img { height: 32px; width: auto; }
  nav.fixed .flex-1 { flex-wrap: wrap; justify-content: flex-start; gap: 0 18px; font-size: 15px; }
  nav.fixed .flex-1 a { line-height: 40px; white-space: nowrap; }
  td[style*='pre-wrap'] { min-width: 170px; } /* the LOI table's loops: a column of single letters without it */
  div[style*='margin-left: auto'] { flex-wrap: wrap; } /* the Loops page's sort buttons */
}
@media (max-height: 500px) and (min-width: 600px) {
  nav.fixed > div > div { padding: 0; min-height: 52px; }
  nav.fixed img { height: 36px; width: auto; }
  nav.fixed .flex-1 { font-size: 14px; }
  nav.fixed .flex-1 a { line-height: 52px; white-space: nowrap; }
  .pt-30 { padding-top: 56px; }
}
</style>`
edit('src/components/CLD/CLD.jsx', [
  ['          fitView\n', '          fitView\n          minZoom={0.2}\n'],
  ['fitView({ padding: 1, duration: 300 })', 'fitView({ padding: window.innerWidth < 760 ? 0.1 : 1, duration: 300 })'],
  ['  const onDragOver = useCallback(', `  // a tap on the add button: a new variable in the canvas's top left corner, which the sample leaves free
  useEffect(() => {
    const add = () => {
      const r = wrapperRef.current?.getBoundingClientRect();
      if (!r) return;
      const step = (nodesRef.current.length % 5) * 24;
      const position = screenToFlowPosition({ x: r.left + 16 + step, y: r.top + 16 + step });
      setNodes((nds) => nds.concat({ id: getId(), type: "custom", position, data: { label: "variable name", onChange: handleNodeLabelChange } }));
    };
    window.addEventListener("cld-add", add);
    return () => window.removeEventListener("cld-add", add);
  }, [screenToFlowPosition, setNodes, handleNodeLabelChange]);

  const onDragOver = useCallback(`],
])
edit('src/components/CLD/Sidebar.jsx', [
  ['          title="Drag to add node"', '          onClick={() => window.dispatchEvent(new Event("cld-add"))}\n          title="Drag or tap to add node"'],
  ['icon to the CLD area to add a node.', 'icon to the CLD area, or tap it, to add a node.'],
])
const html = readFileSync(join(work, 'index.html'), 'utf8')
writeFileSync(join(work, 'index.html'), html
  .replace(/<title>[^<]*<\/title>/, '<title>CausalGUI, a causal loop diagram editor by Henry Lin</title>')
  .replace('</head>', `<meta name="robots" content="noindex" />${phone}${seed}</head>`))

run('npx vite build --base=./ --logLevel=error')
rmSync(out, { recursive: true, force: true })
cpSync(join(work, 'dist'), out, { recursive: true })
cpSync(join(work, 'LICENSE'), join(out, 'LICENSE.txt'))
console.log(`built ${run('git rev-parse --short HEAD').trim()} into ${out}`)
