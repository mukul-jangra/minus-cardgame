import { createServer } from 'node:http'

const PORT = Number(process.env.PORT || 41234)
const BEAT_TIMEOUT_MS = 10000
const ROOM_TTL_MS = 30 * 60 * 1000

const rooms = new Map()

function roomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

function getRoom(code) {
  const room = rooms.get(code)
  if (room) room.lastSeen = Date.now()
  return room
}

function nextSeat(room) {
  for (let i = 0; i < 4; i++) {
    if (!room.players.some((p) => p.seat === i)) return i
  }
  return -1
}

function playerSnapshot(room) {
  const now = Date.now()
  return room.players
    .map((p) => ({
      seat: p.seat,
      name: p.name,
      connected: now - p.lastSeen < BEAT_TIMEOUT_MS,
    }))
    .sort((a, b) => a.seat - b.seat)
}

function cleanupStale() {
  const now = Date.now()
  for (const [code, room] of rooms) {
    if (now - room.lastSeen > ROOM_TTL_MS) rooms.delete(code)
  }
}

const routes = {
  'POST /api/rooms': async (body) => {
    const code = roomCode()
    rooms.set(code, {
      code,
      hostSeat: 0,
      players: [{ seat: 0, name: String(body?.name || 'Host').slice(0, 20), lastSeen: Date.now() }],
      state: null,
      actions: [],
      seq: 0,
      lastSeen: Date.now(),
    })
    return { code, seat: 0 }
  },

  'POST /api/rooms/join': (body) => {
    const code = String(body?.code || '').toUpperCase()
    const room = rooms.get(code)
    if (!room) return { status: 404, body: 'error' }
    if (room.players.length >= 4) return { status: 409, body: 'full' }
    const seat = nextSeat(room)
    if (seat === -1) return { status: 409, body: 'full' }
    room.players.push({ seat, name: String(body?.name || 'Player').slice(0, 20), lastSeen: Date.now() })
    return { seat }
  },

  'POST /api/state': (body) => {
    const code = String(body?.code || '')
    const room = rooms.get(code)
    if (!room) return { status: 404, body: 'error' }
    room.state = body?.state ?? null
    return { ok: true }
  },

  'GET /api/state': (body, url) => {
    const code = String(url.searchParams.get('code') || '')
    const room = getRoom(code)
    if (!room) return { status: 404, body: 'error' }
    return { players: playerSnapshot(room), state: room.state }
  },

  'POST /api/actions': (body) => {
    const code = String(body?.code || '')
    const room = rooms.get(code)
    if (!room) return { status: 404, body: 'error' }
    room.actions.push({
      seq: ++room.seq,
      seat: Number(body?.seat ?? -1),
      action: body?.action ?? null,
    })
    if (room.actions.length > 500) room.actions.splice(0, room.actions.length - 500)
    return { ok: true }
  },

  'GET /api/actions': (body, url) => {
    const code = String(url.searchParams.get('code') || '')
    const since = Number(url.searchParams.get('since') || 0)
    const room = getRoom(code)
    if (!room) return { status: 404, body: 'error' }
    const fresh = room.actions.filter((a) => a.seq > since)
    return { actions: fresh, since: room.seq }
  },

  'POST /api/beat': (body) => {
    const code = String(body?.code || '')
    const seat = Number(body?.seat ?? -1)
    const room = rooms.get(code)
    if (!room) return { status: 404, body: 'error' }
    const p = room.players.find((pp) => pp.seat === seat)
    if (!p) return { status: 404, body: 'error' }
    p.lastSeen = Date.now()
    if (body?.name) p.name = String(body.name).slice(0, 20)
    return { ok: true }
  },

  'POST /api/leave': (body) => {
    const code = String(body?.code || '')
    const seat = Number(body?.seat ?? -1)
    const room = rooms.get(code)
    if (!room) return { status: 404, body: 'error' }
    const idx = room.players.findIndex((p) => p.seat === seat)
    if (idx !== -1) room.players.splice(idx, 1)
    return { ok: true }
  },

  'DELETE /api/rooms': (body) => {
    const code = String(body?.code || '')
    rooms.delete(code)
    return { ok: true }
  },
}

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  let raw = ''
  req.on('data', (chunk) => {
    raw += chunk
    if (raw.length > 2 * 1024 * 1024) req.destroy()
  })

  req.on('end', async () => {
    const key = `${req.method} ${(req.url || '').split('?')[0]}`
    const handler = routes[key]
    cleanupStale()
    if (!handler) {
      res.writeHead(404, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: 'not found' }))
      return
    }
    let body = null
    if (raw) {
      try {
        body = JSON.parse(raw)
      } catch {
        res.writeHead(400, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'bad json' }))
        return
      }
    }
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`)
    try {
      const result = await handler(body, url)
      if (result && typeof result === 'object' && ('status' in result)) {
        res.writeHead(result.status, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: result.body }))
        return
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(result ?? { ok: true }))
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ error: String(e?.message || e) }))
    }
  })
})

server.listen(PORT, () => {
  console.log(`LAN Callbreak relay listening on port ${PORT}`)
  console.log(`Hosts: node server/lan-server.mjs`)
  console.log(`Clients connect to http://<this-machine-ip>:${PORT}`)
})

setInterval(cleanupStale, 60 * 1000)