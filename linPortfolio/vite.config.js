import { defineConfig } from 'vite'

// Writes every entry, and the intro card's list of projects (src/entries.js), into
// index.html, in dev and at build.
const entries = () => {
  let base = '/'
  return {
    name: 'entries',
    configResolved: (c) => void (base = c.base),
    transformIndexHtml: {
      order: 'post',
      async handler(html, { server }) {
        const { entriesHTML, projectsHTML } = server ? await server.ssrLoadModule('/src/entries.js') : await import('./src/entries.js')
        for (const m of ['entries', 'projects']) if (!html.includes(`<!--${m}-->`)) throw new Error(`index.html has lost its <!--${m}--> marker`)
        return html.replace('<!--entries-->', () => entriesHTML(base)).replace('<!--projects-->', projectsHTML)
      },
    },
    // the copy lives in the page now, so a change to it needs a full reload
    handleHotUpdate({ file, server }) {
      if (/src\/(content|entries)\.js$/.test(file)) server.ws.send({ type: 'full-reload' })
    },
  }
}

export default defineConfig({ plugins: [entries()] })
