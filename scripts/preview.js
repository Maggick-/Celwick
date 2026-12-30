import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const types = { html: 'text/html', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' }
const port = Number(process.env.PORT || 8758)
export const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  const file = path === '/' ? 'index.html' : path.slice(1)
  if (!/^[a-z0-9-]+\.(html|css|js|svg)$/.test(file) || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(404)
    return res.end()
  }
  try {
    const data = await readFile(new URL('../src/' + file, import.meta.url))
    res.writeHead(200, {
      'Content-Type': types[file.split('.').pop()] + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    })
    res.end(data)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.listen(port, '127.0.0.1', () =>
  console.log('Celwick preview on http://127.0.0.1:' + server.address().port)
)
