const timers = new Set<ReturnType<typeof setTimeout>>()

export function schedule(fn: () => void, delay: number): ReturnType<typeof setTimeout> {
  const id = setTimeout(() => {
    timers.delete(id)
    fn()
  }, delay)
  timers.add(id)
  return id
}

export function scheduleInterval(fn: () => void, delay: number): ReturnType<typeof setInterval> {
  const id = setInterval(() => fn(), delay)
  return id
}

export function intervalTracked(fn: () => void, delay: number): ReturnType<typeof setInterval> {
  const id = scheduleInterval(fn, delay)
  timers.add(id as unknown as ReturnType<typeof setTimeout>)
  return id
}

export function clearTrackedIds(): void {
  for (const id of timers) {
    clearTimeout(id as unknown as ReturnType<typeof setTimeout>)
  }
  timers.clear()
}

export function clearOne(id: ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>): void {
  timers.delete(id as unknown as ReturnType<typeof setTimeout>)
  clearTimeout(id as unknown as ReturnType<typeof setTimeout>)
}