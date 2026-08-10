import AsyncStorage from '@react-native-async-storage/async-storage'

const LAN_URL_KEY = '@lan_server_url'

export const LAN_PORT = 41234

let cachedBaseUrl: string | null = null

export async function getLanBaseUrl(): Promise<string> {
  if (cachedBaseUrl) return cachedBaseUrl
  try {
    const saved = await AsyncStorage.getItem(LAN_URL_KEY)
    if (saved) {
      cachedBaseUrl = saved.replace(/\/$/, '')
      return cachedBaseUrl
    }
  } catch {}
  return `http://192.168.1.100:${LAN_PORT}`
}

export async function setLanBaseUrl(url: string): Promise<void> {
  cachedBaseUrl = url.replace(/\/$/, '')
  try {
    await AsyncStorage.setItem(LAN_URL_KEY, cachedBaseUrl)
  } catch {}
}

async function lanFetch(path: string, method: string, body?: any) {
  const baseUrl = await getLanBaseUrl()
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`LAN request failed ${method} ${path}: ${res.status} ${text.slice(0, 120)}`)
  }
  return res.json()
}

function rawCode(code: string): string {
  return code.replace(/^lan-/, '')
}

export interface LanPlayerMeta {
  seat: number
  name: string
  connected: boolean
}

export interface LanStatePayload {
  players: LanPlayerMeta[]
  state: any | null
}

export async function lanCreateRoom(name: string): Promise<{ code: string; seat: number }> {
  return lanFetch('/api/rooms', 'POST', { name })
}

export async function lanJoinRoom(code: string, name: string): Promise<{ seat: number } | null> {
  try {
    return await lanFetch('/api/rooms/join', 'POST', { code, name })
  } catch (e: any) {
    if (e?.message?.includes('404')) return null
    throw e
  }
}

export async function lanPushState(code: string, state: any): Promise<void> {
  await lanFetch('/api/state', 'POST', { code: rawCode(code), state })
}

export async function lanFetchState(code: string): Promise<LanStatePayload> {
  return lanFetch(`/api/state?code=${encodeURIComponent(rawCode(code))}`, 'GET')
}

export async function lanPostAction(code: string, seat: number, action: any): Promise<void> {
  await lanFetch('/api/actions', 'POST', { code: rawCode(code), seat, action })
}

export async function lanFetchActions(
  code: string,
  since: number
): Promise<{ actions: { seq: number; seat: number; action: any }[]; since: number }> {
  return lanFetch(`/api/actions?code=${encodeURIComponent(rawCode(code))}&since=${since}`, 'GET')
}

export async function lanHeartbeat(code: string, seat: number, name: string): Promise<void> {
  try {
    await lanFetch('/api/beat', 'POST', { code: rawCode(code), seat, name })
  } catch {}
}

export async function lanLeave(code: string, seat: number): Promise<void> {
  try {
    await lanFetch('/api/leave', 'POST', { code: rawCode(code), seat })
  } catch {}
}

export async function lanClearServer(code: string): Promise<void> {
  try {
    await lanFetch('/api/rooms', 'DELETE', { code: rawCode(code) })
  } catch {}
}