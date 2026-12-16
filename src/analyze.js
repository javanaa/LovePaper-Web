function increment(map, key) {
  map.set(key, (map.get(key) ?? 0) + 1)
}

export function analyze(messages, {offsetMinutes = 480, from = -Infinity, until = Infinity} = {}) {
  if (!Number.isInteger(offsetMinutes) || Math.abs(offsetMinutes) > 840 ||
      typeof from !== 'number' || typeof until !== 'number' || !(from < until))
    throw new RangeError('INVALID_WINDOW')
  const authors = new Map(), kinds = new Map(), days = new Map()
  const hours = Array(24).fill(0)
  let total = 0, characters = 0, first = null, last = null
  for (const {at, author, kind, text} of messages) {
    if (at < from || at >= until) continue
    const date = new Date(at + offsetMinutes * 60000)
    increment(days, date.toISOString().slice(0, 10))
    hours[date.getUTCHours()]++
    increment(authors, author)
    increment(kinds, kind)
    if (kind === 'text') characters += Array.from(text).length
    first = Math.min(first ?? at, at)
    last = Math.max(last ?? at, at)
    total++
  }
  const daily = Object.fromEntries([...days].sort(([a],[b]) => a.localeCompare(b)))
  return {total, first, last, characters, activeDays:days.size, daily, hours,
    authors:Object.fromEntries(authors), kinds:Object.fromEntries(kinds)}
}
