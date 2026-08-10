import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PNG, resize } from './lib/downscale.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const sourceIcon = join(root, 'assets', 'icon_v2.png')

const THEME_COLOR = '#0d4a24'
const APP_NAME = 'Minus Card Game'
const APP_SHORT = 'MinusCard'

function writeResized(size, name) {
  const src = PNG.sync.read(readFileSync(sourceIcon))
  const out = resize(src.data, src.width, src.height, size, size)
  writeFileSync(join(dist, name), PNG.sync.write(out))
}

if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/index.html not found - run `npx expo export --platform web` first')
  process.exit(1)
}

writeResized(512, 'icon-512.png')
writeResized(192, 'icon-192.png')
writeResized(180, 'apple-touch-icon.png')
writeResized(32, 'favicon-32.png')
writeResized(16, 'favicon-16.png')

const manifest = {
  name: APP_NAME,
  short_name: APP_SHORT,
  description: 'Play Minus Card Game online with friends',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'landscape',
  background_color: THEME_COLOR,
  theme_color: THEME_COLOR,
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
  ],
}
writeFileSync(join(dist, 'manifest.json'), JSON.stringify(manifest, null, 2))

const sw = `const CACHE = '${APP_SHORT.toLowerCase()}-v1'
const PRECACHE = ['/', '/index.html', '/manifest.json', '/icon-192.png', '/icon-512.png', '/favicon-32.png']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(self.location.origin)) return
  event.respondWith(
    fetch(request)
      .then((response) => {
        const copy = response.clone()
        caches.open(CACHE).then((c) => c.put(request, copy))
        return response
      })
      .catch(() => caches.match(request).then((hit) => hit || caches.match('/index.html')))
  )
})
`
writeFileSync(join(dist, 'sw.js'), sw)

let html = readFileSync(join(dist, 'index.html'), 'utf8')
html = html.replace(
  '<link rel="icon" href="/favicon.ico" />',
  '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />'
)
if (!html.includes('manifest.json')) {
  const head = [
    `<meta name="theme-color" content="${THEME_COLOR}">`,
    '<link rel="manifest" href="/manifest.json">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    `<meta name="apple-mobile-web-app-title" content="${APP_NAME}">`,
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
  ]
    .map((s) => `    ${s}`)
    .join('\n')
  html = html.replace('</head>', `${head}\n  </head>`)
}
if (!html.includes('serviceWorker')) {
  const reg = `<script>
      if ("serviceWorker" in navigator) {
        window.addEventListener("load", function () {
          navigator.serviceWorker.register("/sw.js").catch(function () {});
        });
      }
    </script>`
  html = html.replace('</body>', `${reg}\n  </body>`)
}
writeFileSync(join(dist, 'index.html'), html)

console.log('PWA assets written to dist/')