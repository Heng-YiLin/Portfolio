import { defineConfig } from 'vite'

// Writes every entry (src/entries.js) into index.html, in dev and at build.
const entries = () => {
  let base = '/'
  return {
    name: 'entries',
    configResolved: (c) => void (base = c.base),
    transformIndexHtml: {
      order: 'post',
      async handler(html, { server }) {
        const { entriesHTML } = server ? await server.ssrLoadModule('/src/entries.js') : await import('./src/entries.js')
        if (!html.includes('<!--entries-->')) throw new Error('index.html has lost its <!--entries--> marker')
        return html.replace('<!--entries-->', () => entriesHTML(base))
      },
    },
    // the copy lives in the page now, so a change to it needs a full reload
    handleHotUpdate({ file, server }) {
      if (/src\/(content|entries)\.js$/.test(file)) server.ws.send({ type: 'full-reload' })
    },
  }
}

export default defineConfig({ plugins: [entries()] })
