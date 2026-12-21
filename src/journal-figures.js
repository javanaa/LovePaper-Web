// Pure, DOM-independent Nature-journal-style vector SVG figure renderers
// for LovePaper's A4 editorial PDF monograph.

const SANS = 'Helvetica,Arial,"PingFang SC","Microsoft YaHei",sans-serif'
const SERIF = 'Georgia,"Noto Serif SC","Songti SC","STSong",serif'
const CATEGORIES = ['文字与引用', '动画表情', '图片', '语音', '其他']
const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export const escSvg = s => String(s ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;')

const fmt = n => Number(n || 0).toLocaleString('en-US')
const pct = (v, t) => (t ? (v * 100 / t).toFixed(1) + '%' : '—')
const sumArr = arr => arr.reduce((a, b) => a + b, 0)

function hexToRgb(hex) {
  const clean = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex.slice(1) : '356a90'
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ]
}

export function mixHex(a, b, t) {
  const [r1, g1, b1] = hexToRgb(a)
  const [r2, g2, b2] = hexToRgb(b)
  const k = Math.max(0, Math.min(1, t))
  const c = (x, y) => Math.round(x + (y - x) * k).toString(16).padStart(2, '0')
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`
}

export function journalPalette(theme = 'nature', primary = '#356a90', secondary = '#b84969') {
  const validP = /^#[0-9a-f]{6}$/i.test(primary || '') ? primary : '#356a90'
  const validS = /^#[0-9a-f]{6}$/i.test(secondary || '') ? secondary : '#b84969'
  if (theme === 'story') {
    return {
      paper: '#fff5ef', surface: '#fcf0e9', ink: '#4d2b2e', muted: '#7d5b5e',
      grid: '#e7d5cf', rule: '#cbb4ad', primary: validP, secondary: validS,
      accent: '#8a3444', pine: '#a4645e', cat: [validP, validS, '#8a6258', '#b88346', '#8d8187'],
    }
  }
  if (theme === 'minimal') {
    return {
      paper: '#ffffff', surface: '#f7f7f5', ink: '#1e1e1e', muted: '#646464',
      grid: '#e5e5e2', rule: '#c9c9c5', primary: validP, secondary: validS,
      accent: '#222222', pine: '#3f3f3f', cat: ['#222222', '#6a6a68', '#969693', '#b8b8b4', '#d4d4d0'],
    }
  }
  if (theme === 'data') {
    return {
      paper: '#f7faff', surface: '#edf3fb', ink: '#142d52', muted: '#51698a',
      grid: '#d5e1f0', rule: '#b6c9e1', primary: validP, secondary: validS,
      accent: '#c4511d', pine: '#235e9c', cat: [validP, validS, '#3d7ca8', '#c4832b', '#7b8799'],
    }
  }
  return {
    paper: '#fcfaf4', surface: '#f4f0e6', ink: '#1f3531', muted: '#5b6b66',
    grid: '#dfe3dc', rule: '#c2cbc4', primary: validP, secondary: validS,
    accent: '#9a493c', pine: '#2f6255', cat: [validP, validS, '#4a7f6d', '#b8823c', '#828791'],
  }
}

function panelLabel(x, y, letter, title, pal) {
  return `<text x="${x}" y="${y}" font-family='${SANS}' font-size="11.5" font-weight="700" fill="${pal.ink}">${escSvg(letter)}</text>` +
    `<text x="${x + 13}" y="${y}" font-family='${SANS}' font-size="9.5" font-weight="600" fill="${pal.ink}">${escSvg(title)}</text>`
}

function sectorPath(cx, cy, rIn, rOut, a0, a1) {
  const x0 = cx + rOut * Math.cos(a0), y0 = cy + rOut * Math.sin(a0)
  const x1 = cx + rOut * Math.cos(a1), y1 = cy + rOut * Math.sin(a1)
  const x2 = cx + rIn * Math.cos(a1), y2 = cy + rIn * Math.sin(a1)
  const x3 = cx + rIn * Math.cos(a0), y3 = cy + rIn * Math.sin(a0)
  const large = a1 - a0 > Math.PI ? 1 : 0
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${rOut.toFixed(2)} ${rOut.toFixed(2)} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}A${rIn.toFixed(2)} ${rIn.toFixed(2)} 0 ${large} 0 ${x3.toFixed(2)} ${y3.toFixed(2)}Z`
}

function niceCeil(n) {
  if (n <= 4) return Math.max(1, Math.ceil(n))
  const pow = Math.pow(10, Math.floor(Math.log10(n)))
  const norm = n / pow
  if (norm <= 1.2) return 1.2 * pow
  if (norm <= 2) return 2 * pow
  if (norm <= 2.5) return 2.5 * pow
  if (norm <= 4) return 4 * pow
  if (norm <= 5) return 5 * pow
  if (norm <= 8) return 8 * pow
  return 10 * pow
}

function clipText(str, maxChars = 10) {
  const s = String(str ?? '')
  return s.length > maxChars ? s.slice(0, maxChars - 1) + '…' : s
}

export function buildOverviewStatsRow(overview = {}, habitData = null, rows = []) {
  const total = overview.total ?? rows.reduce((n, [, v]) => n + v, 0)
  const active = overview.activeDays ?? rows.length
  const streak = overview.streak ?? 0
  const peak = overview.peak ?? rows.reduce((m, [, v]) => Math.max(m, v), 0)
  const items = [
    { label: '消息总数', value: fmt(total), unit: '条' },
    { label: '活跃天数', value: fmt(active), unit: '天' },
    { label: '最长连续', value: fmt(streak), unit: '天' },
    { label: '单日峰值', value: fmt(peak), unit: '条' },
  ]
  if (habitData && Number.isFinite(habitData.sessions)) {
    items.push({ label: '对话分段', value: fmt(habitData.sessions), unit: '段' })
  }
  if (habitData && Number.isFinite(habitData.median)) {
    items.push({ label: '换人间隔中位', value: habitData.median.toFixed(1), unit: '秒' })
  }
  return items
}

/**
 * Fig. 1: Overview composite (a: daily series, b: bilateral/group share, c: message types)
 */
export function buildFig1OverviewSVG({ rows = [], from = '', until = '', overview = null, labels = { me: '我', other: '收到' }, palette } = {}) {
  const pal = palette || journalPalette()
  const W = 680, H = 264
  const out = []

  // Panel a: Daily message series (full width, y: 12..162)
  out.push(panelLabel(4, 15, 'a', '时间序列 · 每日消息量分布', pal))
  const startMs = Date.parse(from || rows[0]?.[0] || '2025-01-01')
  const endMs = Date.parse(until || rows.at(-1)?.[0] || '2025-01-01')
  const span = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1)
  const binCount = Math.min(span, 72)
  const step = Math.max(1, Math.ceil(span / binCount))
  const bins = Array(Math.ceil(span / step)).fill(0)
  for (const [day, n] of rows) {
    const idx = Math.floor((Date.parse(day) - startMs) / 86400000 / step)
    if (idx >= 0 && idx < bins.length) bins[idx] += n
  }
  const rawMax = Math.max(1, ...bins)
  const yMax = niceCeil(rawMax)
  const meanVal = bins.length ? sumArr(bins) / bins.length : 0
  const px = 42, py = 30, pw = 626, ph = 112
  for (let i = 0; i <= 4; i++) {
    const val = yMax * i / 4
    const y = py + ph - (val / yMax) * ph
    out.push(`<line x1="${px}" y1="${y.toFixed(1)}" x2="${px + pw}" y2="${y.toFixed(1)}" stroke="${i === 0 ? pal.ink : pal.grid}" stroke-width="${i === 0 ? 0.8 : 0.5}"/>`)
    out.push(`<text x="${px - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-family='${SANS}' font-size="7.5" fill="${pal.muted}">${fmt(Math.round(val))}</text>`)
  }
  const slot = pw / Math.max(1, bins.length)
  const bw = Math.max(1.8, slot * 0.72)
  const peakIdx = bins.indexOf(rawMax)
  bins.forEach((v, i) => {
    if (!v) return
    const h = (v / yMax) * ph
    const x = px + i * slot + (slot - bw) / 2
    const y = py + ph - h
    const isPeak = i === peakIdx
    out.push(`<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${bw.toFixed(2)}" height="${h.toFixed(2)}" rx="${bw > 4 ? 1.2 : 0}" fill="${isPeak ? pal.accent : pal.pine}" opacity="${isPeak ? 1 : 0.86}"/>`)
  })
  // Mean dashed reference line
  const meanY = py + ph - (meanVal / yMax) * ph
  out.push(`<line x1="${px}" y1="${meanY.toFixed(1)}" x2="${px + pw}" y2="${meanY.toFixed(1)}" stroke="${pal.muted}" stroke-width="0.7" stroke-dasharray="3,2.5"/>`)
  out.push(`<text x="${px + pw}" y="${(meanY - 4).toFixed(1)}" text-anchor="end" font-family='${SANS}' font-size="7" font-weight="600" fill="${pal.muted}" paint-order="stroke" stroke="${pal.paper}" stroke-width="3" stroke-linejoin="round">均值 ${meanVal.toFixed(1)}</text>`)
  // Peak label
  const peakX = Math.max(px + 34, Math.min(px + pw - 34, px + peakIdx * slot + slot / 2))
  const peakY = Math.max(py + 8, py + ph - (rawMax / yMax) * ph - 4)
  out.push(`<text x="${peakX.toFixed(1)}" y="${peakY.toFixed(1)}" text-anchor="middle" font-family='${SANS}' font-size="7.2" font-weight="600" fill="${pal.accent}">峰值 ${fmt(rawMax)}</text>`)
  // X axis endpoints & mid
  out.push(`<text x="${px}" y="${py + ph + 12}" text-anchor="start" font-family='${SANS}' font-size="7.5" fill="${pal.muted}">${escSvg(from || rows[0]?.[0] || '')}</text>`)
  out.push(`<text x="${px + pw / 2}" y="${py + ph + 12}" text-anchor="middle" font-family='${SANS}' font-size="7" fill="${pal.muted}">每组 ${step} 天 · 含系统记录</text>`)
  out.push(`<text x="${px + pw}" y="${py + ph + 12}" text-anchor="end" font-family='${SANS}' font-size="7.5" fill="${pal.muted}">${escSvg(until || rows.at(-1)?.[0] || '')}</text>`)

  // Divider rule
  out.push(`<line x1="4" y1="168" x2="${W - 4}" y2="168" stroke="${pal.rule}" stroke-width="0.5"/>`)

  // Panel b: Bilateral/group participation share (left half, x: 4..326, y: 184..254)
  out.push(panelLabel(4, 187, 'b', '参与者构成与份额', pal))
  const personal = overview?.personal ?? 0
  const outgoing = overview?.outgoing ?? 0
  const unknown = Boolean(overview?.unknown)
  if (personal > 0 && !unknown) {
    const incoming = Math.max(0, personal - outgoing)
    const wMe = (outgoing / personal) * 308
    const wOt = Math.max(0, 308 - wMe)
    out.push(`<rect x="12" y="206" width="${wMe.toFixed(1)}" height="16" rx="2" fill="${pal.primary}"/>`)
    out.push(`<rect x="${(12 + wMe + (wMe > 0 && wOt > 0 ? 1.5 : 0)).toFixed(1)}" y="206" width="${Math.max(0, wOt - (wMe > 0 && wOt > 0 ? 1.5 : 0)).toFixed(1)}" height="16" rx="2" fill="${pal.secondary}"/>`)
    out.push(`<rect x="12" y="232" width="8" height="8" rx="1.5" fill="${pal.primary}"/>`)
    out.push(`<text x="24" y="239" font-family='${SANS}' font-size="8" fill="${pal.ink}">${escSvg(clipText(labels.me, 8))} · ${fmt(outgoing)} (${pct(outgoing, personal)})</text>`)
    out.push(`<rect x="176" y="232" width="8" height="8" rx="1.5" fill="${pal.secondary}"/>`)
    out.push(`<text x="188" y="239" font-family='${SANS}' font-size="8" fill="${pal.ink}">${escSvg(clipText(labels.other, 8))} · ${fmt(incoming)} (${pct(incoming, personal)})</text>`)
  } else {
    out.push(`<text x="12" y="220" font-family='${SANS}' font-size="8" fill="${pal.muted}">当前导出仅含单侧或无明确收发方向，总计 ${fmt(personal || overview?.total || 0)} 条非系统记录。</text>`)
  }

  // Vertical hairline between b and c
  out.push(`<line x1="340" y1="176" x2="340" y2="254" stroke="${pal.grid}" stroke-width="0.6"/>`)

  // Panel c: Message types distribution (right half, x: 356..676, y: 184..256)
  out.push(panelLabel(356, 187, 'c', '消息形式分布', pal))
  const kindsMap = overview?.kinds instanceof Map ? overview.kinds : new Map()
  const typeRows = [
    ['文字', kindsMap.get('text') ?? 0, pal.cat[0]],
    ['表情', kindsMap.get('emoji') ?? 0, pal.cat[1]],
    ['图片', kindsMap.get('image') ?? 0, pal.cat[2]],
    ['语音', kindsMap.get('voice') ?? 0, pal.cat[3]],
    ['通话/其他', (kindsMap.get('voip') ?? 0) + (kindsMap.get('video') ?? 0) + (kindsMap.get('other') ?? 0), pal.cat[4]],
  ]
  const tTot = Math.max(1, sumArr(typeRows.map(r => r[1])))
  const tMax = Math.max(1, ...typeRows.map(r => r[1]))
  typeRows.forEach(([name, count, color], idx) => {
    const y = 200 + idx * 12
    const w = (count / tMax) * 168
    out.push(`<text x="410" y="${y + 6.5}" text-anchor="end" font-family='${SANS}' font-size="7.3" fill="${pal.ink}">${name}</text>`)
    out.push(`<rect x="416" y="${y}" width="168" height="7" rx="1.5" fill="${pal.surface}"/>`)
    if (w > 0) out.push(`<rect x="416" y="${y}" width="${Math.max(2, w).toFixed(1)}" height="7" rx="1.5" fill="${color}"/>`)
    out.push(`<text x="590" y="${y + 6.5}" font-family='${SANS}' font-size="7.1" fill="${pal.muted}">${fmt(count)} · ${pct(count, tTot)}</text>`)
  })

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fig. 1 对话总览与构成">${out.join('')}</svg>`
}

/**
 * Fig. 2: Time Fingerprint (a: 7x24 heatmap, b: 24h polar rose, c: calendar heatmap)
 */
export function buildFig2TimeFingerprintSVG({ rhythmData, rows = [], from = '', until = '', labels = { me: '我', other: '收到' }, palette } = {}) {
  const pal = palette || journalPalette()
  const W = 680, H = 438
  const out = []

  // Panel a: 7x24 Weekday x Hour Heatmap (left: 4..398, y: 12..210)
  out.push(panelLabel(4, 15, 'a', '星期 × 小时活跃热力图（北京时间）', pal))
  const cells = rhythmData?.cells || Array.from({ length: 168 }, () => [0, 0, 0])
  const cellTotals = cells.map(c => sumArr(c))
  const hMax = Math.max(1, ...cellTotals)
  const hx0 = 36, hy0 = 40, cw = 14.8, ch = 19.5, gap = 1.6
  for (let h = 0; h < 24; h += 3) {
    out.push(`<text x="${(hx0 + h * cw + (cw - gap) / 2).toFixed(1)}" y="${hy0 - 5}" text-anchor="middle" font-family='${SANS}' font-size="7" fill="${pal.muted}">${String(h).padStart(2, '0')}</text>`)
  }
  for (let d = 0; d < 7; d++) {
    out.push(`<text x="${hx0 - 5}" y="${(hy0 + d * ch + ch / 2 + 2.2).toFixed(1)}" text-anchor="end" font-family='${SANS}' font-size="7.5" fill="${pal.ink}">${WEEKDAYS[d]}</text>`)
    for (let h = 0; h < 24; h++) {
      const v = cellTotals[d * 24 + h] || 0
      const level = v ? Math.max(0.16, Math.sqrt(v / hMax)) : 0
      const fill = v ? mixHex(pal.surface, pal.pine, level) : mixHex(pal.paper, pal.grid, 0.45)
      out.push(`<rect x="${(hx0 + h * cw).toFixed(1)}" y="${(hy0 + d * ch).toFixed(1)}" width="${(cw - gap).toFixed(1)}" height="${(ch - gap).toFixed(1)}" rx="2" fill="${fill}"/>`)
    }
  }
  // Colorbar scale
  const barY = hy0 + 7 * ch + 12
  out.push(`<text x="${hx0}" y="${barY + 6}" font-family='${SANS}' font-size="7" fill="${pal.muted}">低</text>`)
  for (let i = 0; i < 8; i++) {
    const f = i / 7
    out.push(`<rect x="${hx0 + 14 + i * 12}" y="${barY - 1}" width="11" height="7" rx="1" fill="${i === 0 ? mixHex(pal.paper, pal.grid, 0.45) : mixHex(pal.surface, pal.pine, 0.16 + f * 0.84)}"/>`)
  }
  out.push(`<text x="${hx0 + 114}" y="${barY + 6}" font-family='${SANS}' font-size="7" fill="${pal.muted}">高（峰值 ${fmt(hMax)} 条）</text>`)

  // Vertical rule between a and b
  out.push(`<line x1="406" y1="8" x2="406" y2="212" stroke="${pal.grid}" stroke-width="0.6"/>`)

  // Panel b: 24-hour polar / nightingale rose chart (right: 416..676, y: 12..210)
  out.push(panelLabel(418, 15, 'b', '24 小时昼夜玫瑰图', pal))
  const rcx = 546, rcy = 114, r0 = 18, rMax = 76
  const hourRows = rhythmData?.hours || Array.from({ length: 24 }, () => [0, 0, 0])
  const hourTots = hourRows.map(r => sumArr(r))
  const rPeak = Math.max(1, ...hourTots)
  for (const f of [0.33, 0.66, 1]) {
    out.push(`<circle cx="${rcx}" cy="${rcy}" r="${(r0 + (rMax - r0) * f).toFixed(1)}" fill="none" stroke="${pal.grid}" stroke-width="0.55" stroke-dasharray="${f < 1 ? '2.5,2.5' : ''}"/>`)
  }
  out.push(`<circle cx="${rcx}" cy="${rcy}" r="${r0}" fill="none" stroke="${pal.rule}" stroke-width="0.6"/>`)
  const stepA = Math.PI * 2 / 24
  hourRows.forEach((row, h) => {
    const a0 = -Math.PI / 2 + h * stepA + 0.03
    const a1 = -Math.PI / 2 + (h + 1) * stepA - 0.03
    const tot = sumArr(row)
    if (tot <= 0) return
    const rTot = r0 + (rMax - r0) * Math.sqrt(tot / rPeak)
    if (rhythmData?.known) {
      const rMid = r0 + (rTot - r0) * (row[1] / tot)
      if (row[1] > 0) out.push(`<path d="${sectorPath(rcx, rcy, r0, rMid, a0, a1)}" fill="${pal.primary}" opacity="0.92"/>`)
      if (row[2] > 0) out.push(`<path d="${sectorPath(rcx, rcy, row[1] > 0 ? Math.min(rTot, rMid + 0.8) : r0, rTot, a0, a1)}" fill="${pal.secondary}" opacity="0.88"/>`)
    } else {
      out.push(`<path d="${sectorPath(rcx, rcy, r0, rTot, a0, a1)}" fill="${pal.pine}" opacity="0.88"/>`)
    }
  })
  for (let h = 0; h < 24; h += 3) {
    const a = -Math.PI / 2 + h * stepA
    const lx = rcx + (rMax + 11) * Math.cos(a)
    const ly = rcy + (rMax + 11) * Math.sin(a) + 2.6
    out.push(`<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-family='${SANS}' font-size="6.8" fill="${pal.muted}">${String(h).padStart(2, '0')}</text>`)
  }
  out.push(`<text x="${rcx}" y="${rcy + 2.8}" text-anchor="middle" font-family='${SANS}' font-size="7.5" font-weight="600" fill="${pal.ink}">24h</text>`)
  if (rhythmData?.known) {
    out.push(`<rect x="466" y="203" width="8" height="6" rx="1" fill="${pal.primary}"/>`)
    out.push(`<text x="478" y="208.5" font-family='${SANS}' font-size="7" fill="${pal.ink}">${escSvg(clipText(labels.me, 6))}（内）</text>`)
    out.push(`<rect x="556" y="203" width="8" height="6" rx="1" fill="${pal.secondary}"/>`)
    out.push(`<text x="568" y="208.5" font-family='${SANS}' font-size="7" fill="${pal.ink}">${escSvg(clipText(labels.other, 6))}（外）</text>`)
  }

  // Horizontal divider before panel c
  out.push(`<line x1="4" y1="226" x2="${W - 4}" y2="226" stroke="${pal.rule}" stroke-width="0.5"/>`)

  // Panel c: Calendar Activity Heatmap across selected range (y: 238..424)
  out.push(panelLabel(4, 245, 'c', '年度日历热力图 · 每日对话密度', pal))
  const dayMap = new Map(rows)
  const dayMax = Math.max(1, ...rows.map(([, v]) => v))
  const startDt = new Date((from || rows[0]?.[0] || '2025-01-01') + 'T00:00:00Z')
  const endDt = new Date((until || rows.at(-1)?.[0] || '2025-01-01') + 'T00:00:00Z')
  // Align start to Monday
  const startDow = (startDt.getUTCDay() + 6) % 7
  const firstMon = new Date(startDt.getTime() - startDow * 86400000)
  const totalDays = Math.min(378, Math.max(7, Math.round((endDt.getTime() - firstMon.getTime()) / 86400000) + 1))
  const weeks = Math.ceil(totalDays / 7)
  const calX0 = 32, calY0 = 276, availW = 638
  const colStep = Math.min(18, availW / Math.max(1, weeks))
  const cellS = Math.max(3.2, Math.min(15, colStep - 1.6))
  const rowStep = cellS + 2
  const calHeight = 7 * rowStep
  const offsetY = calY0 + Math.max(0, (112 - calHeight) / 2)

  for (let d = 0; d < 7; d++) {
    if (d === 0 || d === 2 || d === 4 || d === 6) {
      out.push(`<text x="${calX0 - 5}" y="${(offsetY + d * rowStep + cellS * 0.78).toFixed(1)}" text-anchor="end" font-family='${SANS}' font-size="6.8" fill="${pal.muted}">${WEEKDAYS[d].slice(1)}</text>`)
    }
  }
  let lastMonth = -1
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < 7; d++) {
      const cur = new Date(firstMon.getTime() + (w * 7 + d) * 86400000)
      if (cur > endDt || cur < startDt) continue
      const iso = cur.toISOString().slice(0, 10)
      const mo = cur.getUTCMonth() + 1
      if (d === 0 && mo !== lastMonth) {
        lastMonth = mo
        out.push(`<text x="${(calX0 + w * colStep).toFixed(1)}" y="${(offsetY - 6).toFixed(1)}" font-family='${SANS}' font-size="6.8" fill="${pal.muted}">${mo}月</text>`)
      }
      const v = dayMap.get(iso) || 0
      const lvl = v ? Math.max(0.18, Math.sqrt(v / dayMax)) : 0
      const fill = v ? mixHex(pal.surface, pal.pine, lvl) : mixHex(pal.paper, pal.grid, 0.5)
      out.push(`<rect x="${(calX0 + w * colStep).toFixed(1)}" y="${(offsetY + d * rowStep).toFixed(1)}" width="${cellS.toFixed(1)}" height="${cellS.toFixed(1)}" rx="1.2" fill="${fill}"/>`)
    }
  }
  const peakEntry = rows.reduce((best, r) => (r[1] > (best?.[1] ?? -1) ? r : best), null)
  out.push(`<text x="${calX0}" y="422" font-family='${SANS}' font-size="7.2" fill="${pal.muted}">范围：${escSvg(from || '')} — ${escSvg(until || '')} · 活跃 ${fmt(rows.length)} 天${peakEntry ? ` · 最高 ${escSvg(peakEntry[0])}（${fmt(peakEntry[1])} 条）` : ''}</text>`)
  out.push(`<text x="${W - 10}" y="422" text-anchor="end" font-family='${SANS}' font-size="7" fill="${pal.muted}">颜色按平方根缩放，浅灰为无记录日</text>`)

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fig. 2 时间指纹与日历热力图">${out.join('')}</svg>`
}

/**
 * Fig. 3: Habits & Rhythm (a: hourly dual line, b: weekday grouped bars, c: 100% types stacked, d: monthly starter share)
 */
export function buildFig3HabitsSVG({ rhythmData, hours = [], habitData = null, labels = { me: '我', other: '收到' }, palette } = {}) {
  const pal = palette || journalPalette()
  const W = 680, H = 416
  const out = []

  const hRows = rhythmData?.hours || hours.map(v => [v, 0, 0])
  const known = Boolean(rhythmData?.known)

  // Panel a: Hourly trend lines (left top: 4..332, y: 12..192)
  out.push(panelLabel(4, 15, 'a', '一日小时趋势', pal))
  const ax0 = 34, ay0 = 34, aw = 290, ah = 132
  const aSides = known ? [1, 2] : [0]
  const aMax = niceCeil(Math.max(1, ...hRows.flatMap(r => aSides.map(s => (s ? r[s] : sumArr(r))))))
  for (let i = 0; i <= 4; i++) {
    const val = aMax * i / 4
    const y = ay0 + ah - (val / aMax) * ah
    out.push(`<line x1="${ax0}" y1="${y.toFixed(1)}" x2="${ax0 + aw}" y2="${y.toFixed(1)}" stroke="${i === 0 ? pal.ink : pal.grid}" stroke-width="${i === 0 ? 0.75 : 0.45}"/>`)
    out.push(`<text x="${ax0 - 5}" y="${(y + 2.5).toFixed(1)}" text-anchor="end" font-family='${SANS}' font-size="6.8" fill="${pal.muted}">${Math.round(val)}</text>`)
  }
  aSides.forEach(s => {
    const color = s === 1 ? pal.primary : s === 2 ? pal.secondary : pal.pine
    const pts = hRows.map((r, i) => {
      const v = s ? r[s] : sumArr(r)
      return [ax0 + (i / 23) * aw, ay0 + ah - (v / aMax) * ah]
    })
    const dPath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
    out.push(`<path d="${dPath}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`)
    pts.forEach(([x, y], i) => {
      if (i % 3 === 0 || i === 23) out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2" fill="${color}"/>`)
    })
  })
  for (const h of [0, 6, 12, 18, 23]) {
    const x = ax0 + (h / 23) * aw
    out.push(`<text x="${x.toFixed(1)}" y="${ay0 + ah + 11}" text-anchor="middle" font-family='${SANS}' font-size="6.8" fill="${pal.muted}">${String(h).padStart(2, '0')}</text>`)
  }
  if (known) {
    out.push(`<line x1="208" y1="12" x2="220" y2="12" stroke="${pal.primary}" stroke-width="1.8"/>`)
    out.push(`<text x="223" y="14.5" font-family='${SANS}' font-size="6.8" fill="${pal.ink}">${escSvg(clipText(labels.me, 5))}</text>`)
    out.push(`<line x1="268" y1="12" x2="280" y2="12" stroke="${pal.secondary}" stroke-width="1.8"/>`)
    out.push(`<text x="283" y="14.5" font-family='${SANS}' font-size="6.8" fill="${pal.ink}">${escSvg(clipText(labels.other, 5))}</text>`)
  }

  out.push(`<line x1="340" y1="8" x2="340" y2="196" stroke="${pal.grid}" stroke-width="0.6"/>`)

  // Panel b: Weekday grouped bars (right top: 352..676, y: 12..192)
  out.push(panelLabel(352, 15, 'b', '星期消息对比', pal))
  const wRows = rhythmData?.week || Array.from({ length: 7 }, () => [0, 0, 0])
  const bx0 = 384, by0 = 34, bwTot = 284, bh = 132
  const wMax = niceCeil(Math.max(1, ...wRows.flatMap(r => aSides.map(s => (s ? r[s] : sumArr(r))))))
  for (let i = 0; i <= 4; i++) {
    const val = wMax * i / 4
    const y = by0 + bh - (val / wMax) * bh
    out.push(`<line x1="${bx0}" y1="${y.toFixed(1)}" x2="${bx0 + bwTot}" y2="${y.toFixed(1)}" stroke="${i === 0 ? pal.ink : pal.grid}" stroke-width="${i === 0 ? 0.75 : 0.45}"/>`)
    out.push(`<text x="${bx0 - 5}" y="${(y + 2.5).toFixed(1)}" text-anchor="end" font-family='${SANS}' font-size="6.8" fill="${pal.muted}">${Math.round(val)}</text>`)
  }
  const wSlot = bwTot / 7
  wRows.forEach((row, d) => {
    const cx = bx0 + d * wSlot + wSlot / 2
    if (known) {
      const barW = 10
      const h1 = (row[1] / wMax) * bh, h2 = (row[2] / wMax) * bh
      out.push(`<rect x="${(cx - barW - 1).toFixed(1)}" y="${(by0 + bh - h1).toFixed(1)}" width="${barW}" height="${Math.max(0, h1).toFixed(1)}" rx="1" fill="${pal.primary}"/>`)
      out.push(`<rect x="${(cx + 1).toFixed(1)}" y="${(by0 + bh - h2).toFixed(1)}" width="${barW}" height="${Math.max(0, h2).toFixed(1)}" rx="1" fill="${pal.secondary}"/>`)
    } else {
      const barW = 18, h0 = (sumArr(row) / wMax) * bh
      out.push(`<rect x="${(cx - barW / 2).toFixed(1)}" y="${(by0 + bh - h0).toFixed(1)}" width="${barW}" height="${Math.max(0, h0).toFixed(1)}" rx="1.2" fill="${pal.pine}"/>`)
    }
    out.push(`<text x="${cx.toFixed(1)}" y="${by0 + bh + 11}" text-anchor="middle" font-family='${SANS}' font-size="6.9" fill="${pal.muted}">${WEEKDAYS[d]}</text>`)
  })

  out.push(`<line x1="4" y1="208" x2="${W - 4}" y2="208" stroke="${pal.rule}" stroke-width="0.5"/>`)

  // Panel c: 100% stacked message form composition (bottom left: 4..332, y: 222..398)
  out.push(panelLabel(4, 225, 'c', '消息形式占比（按组）', pal))
  const tMatrix = rhythmData?.types || Array.from({ length: 5 }, () => [0, 0, 0])
  CATEGORIES.forEach((name, idx) => {
    const lx = 12 + (idx % 3) * 108, ly = 244 + Math.floor(idx / 3) * 13
    out.push(`<rect x="${lx}" y="${ly - 6}" width="7.5" height="7.5" rx="1.2" fill="${pal.cat[idx]}"/>`)
    out.push(`<text x="${lx + 11}" y="${ly + 0.5}" font-family='${SANS}' font-size="7" fill="${pal.ink}">${name}</text>`)
  })
  const groups = known ? [[1, labels.me], [2, labels.other]] : [[0, '全部']]
  groups.forEach(([s, title], gi) => {
    const vals = tMatrix.map(row => (s ? row[s] : sumArr(row)))
    const tot = Math.max(1, sumArr(vals))
    const gy = groups.length === 1 ? 308 : 288 + gi * 56
    out.push(`<text x="12" y="${gy - 5}" font-family='${SANS}' font-size="7.6" font-weight="600" fill="${pal.ink}">${escSvg(clipText(title, 8))} · ${fmt(sumArr(vals))} 条</text>`)
    let x = 12
    vals.forEach((v, idx) => {
      const w = (v / tot) * 308
      if (w > 0) out.push(`<rect x="${x.toFixed(1)}" y="${gy}" width="${w.toFixed(1)}" height="18" fill="${pal.cat[idx]}"/>`)
      x += w
    })
    const topIdx = vals.indexOf(Math.max(...vals))
    out.push(`<text x="12" y="${gy + 29}" font-family='${SANS}' font-size="6.8" fill="${pal.muted}">最多：${CATEGORIES[topIdx]} ${pct(vals[topIdx], sumArr(vals))} · 图片 ${pct(vals[2], sumArr(vals))} · 语音 ${pct(vals[3], sumArr(vals))}</text>`)
  })

  out.push(`<line x1="340" y1="216" x2="340" y2="404" stroke="${pal.grid}" stroke-width="0.6"/>`)

  // Panel d: Monthly Conversation Initiators (bottom right: 352..676, y: 222..404)
  out.push(panelLabel(352, 225, 'd', '月度开场发起比例', pal))
  const initiators = (habitData?.monthlyInitiators || []).slice(-10)
  if (initiators.length) {
    const ix0 = 362, iy0 = 250, iw = 306, ih = 124
    const mSlot = iw / initiators.length
    const mBar = Math.min(20, mSlot * 0.66)
    out.push(`<line x1="${ix0}" y1="${iy0 + ih / 2}" x2="${ix0 + iw}" y2="${iy0 + ih / 2}" stroke="${pal.muted}" stroke-width="0.6" stroke-dasharray="2.5,2.5"/>`)
    initiators.forEach((m, i) => {
      const meC = Number(m.sentFirst ?? m.me ?? 0)
      const otC = Number(m.receivedFirst ?? m.partner ?? m.other ?? Math.max(0, Number(m.sessions || 0) - meC))
      const tot = Math.max(1, meC + otC)
      const hMe = (meC / tot) * ih
      const hOt = Math.max(0, ih - hMe)
      const x = ix0 + i * mSlot + (mSlot - mBar) / 2
      out.push(`<rect x="${x.toFixed(1)}" y="${(iy0 + hOt).toFixed(1)}" width="${mBar.toFixed(1)}" height="${hMe.toFixed(1)}" fill="${pal.primary}" opacity="0.9"/>`)
      out.push(`<rect x="${x.toFixed(1)}" y="${iy0}" width="${mBar.toFixed(1)}" height="${hOt.toFixed(1)}" fill="${pal.secondary}" opacity="0.82"/>`)
      const ml = String(m.month || m.label || '').slice(-5).replace('-', '/')
      out.push(`<text x="${(x + mBar / 2).toFixed(1)}" y="${iy0 + ih + 11}" text-anchor="middle" font-family='${SANS}' font-size="6.4" fill="${pal.muted}">${escSvg(ml)}</text>`)
    })
    out.push(`<text x="${ix0}" y="${iy0 - 6}" font-family='${SANS}' font-size="6.8" fill="${pal.muted}">下：${escSvg(clipText(labels.me, 6))}先发 · 上：${escSvg(clipText(labels.other, 6))}先发（虚线 50%）</text>`)
  } else {
    out.push(`<text x="362" y="314" font-family='${SANS}' font-size="8" fill="${pal.muted}">需包含明确的双向收发方向，方可按月统计开场比例。</text>`)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fig. 3 交流习惯与节奏">${out.join('')}</svg>`
}

/**
 * Fig. 4: Shared Memory, Words, Topics & Emojis
 */
export function buildFig4MemorySVG({ words = [], topics = [], emojis = [], labels = { me: '我', other: '收到' }, palette } = {}) {
  const pal = palette || journalPalette()
  const W = 680, H = 434
  const out = []

  // Panel a: Editorial deterministic word cloud (top full width, y: 12..198)
  out.push(panelLabel(4, 15, 'a', '高频词云 · 共同词汇权重', pal))
  out.push(`<rect x="8" y="26" width="664" height="168" rx="4" fill="${pal.surface}" stroke="${pal.grid}" stroke-width="0.6"/>`)
  const topWords = (words || []).slice(0, 32).filter(w => w?.word)
  if (topWords.length) {
    const wMax = Math.max(1, ...topWords.map(w => w.count ?? w.counts?.[0] ?? 1))
    const placed = []
    const cx = 340, cy = 110
    const colors = [pal.pine, pal.primary, pal.accent, pal.secondary, pal.ink]
    const estWidth = (txt, fs) => {
      let units = 0
      for (const ch of String(txt)) units += ch.charCodeAt(0) > 127 ? 1 : 0.58
      return units * fs + 8
    }
    const hits = (b) => placed.some(a => !(b.x + b.w < a.x || b.x > a.x + a.w || b.y + b.h < a.y || b.y > a.y + a.h))
    topWords.forEach((item, idx) => {
      const cnt = item.count ?? item.counts?.[0] ?? 1
      const fs = Math.round(10 + Math.sqrt(cnt / wMax) * 20)
      const txt = clipText(item.word, 10)
      const bw = estWidth(txt, fs)
      const bh = fs * 1.18
      let chosen = null
      for (let t = 0; t < 360; t++) {
        const angle = t * 0.42
        const r = t * 0.85
        const bx = cx + Math.cos(angle) * r * 1.85 - bw / 2
        const by = cy + Math.sin(angle) * r * 0.56 - bh / 2
        if (bx < 16 || bx + bw > 664 || by < 32 || by + bh > 188) continue
        const box = { x: bx, y: by, w: bw, h: bh }
        if (!hits(box)) { chosen = box; break }
      }
      if (chosen) {
        placed.push(chosen)
        const fill = colors[idx % colors.length]
        out.push(`<text x="${(chosen.x + chosen.w / 2).toFixed(1)}" y="${(chosen.y + fs * 0.88).toFixed(1)}" text-anchor="middle" font-family='${SERIF}' font-size="${fs}" font-weight="${idx < 6 ? 700 : 400}" fill="${fill}" opacity="${idx < 10 ? 0.96 : 0.82}">${escSvg(txt)}</text>`)
      }
    })
  } else {
    out.push(`<text x="340" y="114" text-anchor="middle" font-family='${SANS}' font-size="9" fill="${pal.muted}">正在整理词云与话题数据，或当前选区文本不足以生成高频词云…</text>`)
  }

  out.push(`<line x1="4" y1="208" x2="${W - 4}" y2="208" stroke="${pal.rule}" stroke-width="0.5"/>`)

  // Panel b: Top 10 everyday topics horizontal stacked bars (bottom left: 4..432, y: 222..424)
  out.push(panelLabel(4, 225, 'b', '常聊话题分布（Top 10）', pal))
  const sortedTopics = [...(topics || [])].filter(t => t && t.total > 0).sort((a, b) => b.total - a.total).slice(0, 10)
  if (sortedTopics.length) {
    const tMax = Math.max(1, ...sortedTopics.map(t => t.total))
    out.push(`<rect x="292" y="219" width="7" height="6" rx="1" fill="${pal.primary}"/>`)
    out.push(`<text x="302" y="224.5" font-family='${SANS}' font-size="6.8" fill="${pal.ink}">${escSvg(clipText(labels.me, 5))}</text>`)
    out.push(`<rect x="352" y="219" width="7" height="6" rx="1" fill="${pal.secondary}"/>`)
    out.push(`<text x="362" y="224.5" font-family='${SANS}' font-size="6.8" fill="${pal.ink}">${escSvg(clipText(labels.other, 5))}</text>`)
    sortedTopics.forEach((t, idx) => {
      const y = 242 + idx * 17.6
      const wMe = ((t.me || 0) / tMax) * 280
      const wOt = ((t.partner || 0) / tMax) * 280
      const wUn = ((t.unknown || 0) / tMax) * 280
      out.push(`<text x="86" y="${y + 7.5}" text-anchor="end" font-family='${SANS}' font-size="7.4" fill="${pal.ink}">${escSvg(clipText(t.name, 7))}</text>`)
      out.push(`<rect x="92" y="${y}" width="280" height="9" rx="1.5" fill="${pal.surface}"/>`)
      let x = 92
      if (wMe > 0) { out.push(`<rect x="${x.toFixed(1)}" y="${y}" width="${wMe.toFixed(1)}" height="9" fill="${pal.primary}"/>`); x += wMe }
      if (wOt > 0) { out.push(`<rect x="${x.toFixed(1)}" y="${y}" width="${wOt.toFixed(1)}" height="9" fill="${pal.secondary}"/>`); x += wOt }
      if (wUn > 0) { out.push(`<rect x="${x.toFixed(1)}" y="${y}" width="${wUn.toFixed(1)}" height="9" fill="${pal.muted}"/>`) }
      out.push(`<text x="378" y="${y + 7.5}" font-family='${SANS}' font-size="7.1" fill="${pal.muted}">${fmt(t.total)}</text>`)
    })
  } else {
    out.push(`<text x="20" y="320" font-family='${SANS}' font-size="8.2" fill="${pal.muted}">当前选区暂未命中预设常聊话题。</text>`)
  }

  out.push(`<line x1="436" y1="216" x2="436" y2="422" stroke="${pal.grid}" stroke-width="0.6"/>`)

  // Panel c: Top 8 emojis horizontal bars (bottom right: 448..676, y: 222..424)
  out.push(panelLabel(448, 225, 'c', '高频表情印记', pal))
  const topEmojis = (emojis || []).slice(0, 8).filter(e => e && (e.counts?.[0] ?? e.count ?? e.total ?? 0) > 0)
  if (topEmojis.length) {
    const eMax = Math.max(1, ...topEmojis.map(e => e.counts?.[0] ?? e.count ?? e.total ?? 0))
    topEmojis.forEach((e, idx) => {
      const cnt = e.counts?.[0] ?? e.count ?? e.total ?? 0
      const sym = e.emoji || e.char || e.glyph || ''
      const y = 246 + idx * 21
      const w = (cnt / eMax) * 140
      out.push(`<text x="476" y="${y + 10.5}" text-anchor="middle" font-size="12.5">${escSvg(sym)}</text>`)
      out.push(`<rect x="492" y="${y + 1.5}" width="140" height="10" rx="1.5" fill="${pal.surface}"/>`)
      out.push(`<rect x="492" y="${y + 1.5}" width="${Math.max(3, w).toFixed(1)}" height="10" rx="1.5" fill="${idx % 2 === 0 ? pal.pine : pal.accent}" opacity="0.86"/>`)
      out.push(`<text x="638" y="${y + 9.8}" font-family='${SANS}' font-size="7.3" fill="${pal.muted}">${fmt(cnt)}</text>`)
    })
  } else {
    out.push(`<text x="458" y="320" font-family='${SANS}' font-size="8.2" fill="${pal.muted}">选区里暂未识别到 Unicode 表情。</text>`)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Fig. 4 词云、常聊话题与表情">${out.join('')}</svg>`
}

/**
 * Pure Nature-article editorial text & table builders (DOM-independent).
 */
export function buildPaperMeta({
  from = '', until = '', span = 1, activeDays = 0, total = 0,
  isGroup = false, authorCount = 2, demo = false, restricted = false,
  labels = { me: '我', other: '收到' }, topics = [], headline = ''
} = {}) {
  const year = String(until || from || '2026').slice(0, 4) || '2026'
  const months = Math.max(1, Math.round(span / 30.4))
  const articleType = demo
    ? 'ARTICLE · SYNTHETIC SAMPLE'
    : restricted
      ? 'ARTICLE · REVIEW COPY'
      : 'ARTICLE'
  const cleanTitle = String(headline || '').trim() || '有消息的那些天'
  const subtitle = isGroup
    ? `跨度 ${fmt(span)} 天的 ${fmt(authorCount)} 人群聊时间结构、协作节奏与共同记忆图谱`
    : `跨度 ${fmt(span)} 天的日常对话时间结构、交流习惯与共同语义图谱`
  const authors = isGroup
    ? `${fmt(authorCount)} 位群聊参与者（按匿名编号汇整）`
    : `${String(labels.me || '我').trim() || '我'}、${String(labels.other || '收到').trim() || '收到'}`
  const topTopicNames = (topics || [])
    .filter(t => t && t.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, 3)
    .map(t => t.name)
  const keywords = [...new Set([
    ...topTopicNames,
    '时间指纹',
    '昼夜节律',
    isGroup ? '群聊协作' : '双人互动',
    '共同记忆'
  ])].slice(0, 5)
  return {
    articleType,
    journalMark: 'LovePaper',
    volLine: `Vol. ${year}  |  ${fmt(months)} 个月  |  ${fmt(span)} 天`,
    archiveId: `LP-${year}-${Math.max(1, Math.round(span))}D-${Math.max(0, Math.round(total))}`,
    datesLine: `记录起止：${from || '—'} 至 ${until || '—'}  ·  按北京时间（UTC+8）汇整`,
    title: cleanTitle,
    subtitle,
    authors,
    affiliation: '¹ 个人对话档案库 · LovePaper Monograph Series（所有统计均源自当前选区）',
    keywords,
    year,
    activeRatio: span ? ((activeDays / span) * 100).toFixed(1) : '0.0',
  }
}

export function buildAbstractParagraph({
  from = '', until = '', span = 1, activeDays = 0, total = 0, system = 0,
  overview = null, rhythmData = null, habitData = null, hours = [],
  memoryWords = [], memoryTopics = [], memoryEmojis = [],
  labels = { me: '我', other: '收到' }, isGroup = false, authorCount = 2,
  peakDate = '', peakCount = 0
} = {}) {
  const safeSpan = Math.max(1, Math.round(span || 1))
  const activePct = ((activeDays / safeSpan) * 100).toFixed(1)
  const personal = overview?.personal ?? Math.max(0, total - system)
  const outgoing = overview?.outgoing ?? 0
  const peakHour = hours?.length ? hours.indexOf(Math.max(...hours)) : 0
  const peakHourVal = hours?.[peakHour] ?? 0
  const nightCount = hours?.length
    ? (hours.slice(23).concat(hours.slice(0, 5))).reduce((a, b) => a + b, 0)
    : 0
  const nightPct = total ? ((nightCount / total) * 100).toFixed(1) : '0.0'

  const parts = []
  parts.push(
    `本研究对 ${from || '—'} 至 ${until || '—'} 期间（共 ${fmt(safeSpan)} 个自然日）的${isGroup ? ` ${fmt(authorCount)} 人群聊` : '双人'}对话档案进行了量化梳理。选区内共有 ${fmt(activeDays)} 天留下记录（活跃占比 ${activePct}%），累计收录 ${fmt(total)} 条消息${system > 0 ? `（含 ${fmt(system)} 条系统提示）` : ''}，活跃日均值 ${activeDays ? (total / activeDays).toFixed(1) : '0.0'} 条。`
  )
  if (!overview?.unknown && personal > 0 && !isGroup) {
    const mePct = (outgoing * 100 / personal).toFixed(1)
    const otPct = (Math.max(0, personal - outgoing) * 100 / personal).toFixed(1)
    parts.push(`在非系统消息中，${labels.me}发出 ${fmt(outgoing)} 条（${mePct}%），${labels.other}发出 ${fmt(Math.max(0, personal - outgoing))} 条（${otPct}%）。`)
  } else if (rhythmData?.known && isGroup) {
    parts.push(`在可识别发言方向的记录中，消息分散于多位参与者之间，呈现持续的多人交错节奏。`)
  }
  if (peakDate) {
    parts.push(`时间分布显示，单日峰值出现在 ${peakDate}（${fmt(peakCount)} 条），全天最活跃时段集中于 ${String(peakHour).padStart(2, '0')}:00（${fmt(peakHourVal)} 条），深夜（23:00–04:59）共占比 ${nightPct}%。`)
  }
  if (habitData && Number.isFinite(habitData.sessions)) {
    const med = Number.isFinite(habitData.median) ? `，同段换人间隔中位数为 ${habitData.median.toFixed(1)} 秒` : ''
    parts.push(`按对话分段统计，共识别出 ${fmt(habitData.sessions)} 段独立交流（最长一段 ${fmt(habitData.longest)} 条）${med}。`)
  }
  const topTopics = (memoryTopics || []).filter(t => t?.total > 0).sort((a, b) => b.total - a.total).slice(0, 3)
  const topWords = (memoryWords || []).slice(0, 4).map(w => w?.word).filter(Boolean)
  const topEmoji = memoryEmojis?.[0]
  const topEmojiCnt = topEmoji ? (topEmoji.counts?.[0] ?? topEmoji.count ?? topEmoji.total ?? 0) : 0
  if (topTopics.length || topWords.length) {
    const tStr = topTopics.length ? `高频主题集中在${topTopics.map(t => `「${t.name}」`).join('、')}` : ''
    const wStr = topWords.length ? `常用词包括「${topWords.join('」「')}」` : ''
    const eStr = topEmoji?.emoji && topEmojiCnt > 0 ? `，最常出现的表情为 ${topEmoji.emoji}（${fmt(topEmojiCnt)} 次）` : ''
    parts.push(`语义统计表明，${[tStr, wStr].filter(Boolean).join('，')}${eStr}。`)
  }
  parts.push('全部结果仅客观呈现发送频率与时间结构，不作为情感深浅的衡量标尺。')
  return parts.join('')
}

export function buildSheet1Prose({
  span = 1, activeDays = 0, total = 0, system = 0, overview = null,
  peakDate = '', peakCount = 0, habitData = null, hours = [],
  labels = { me: '我', other: '收到' }, isGroup = false, authorCount = 2,
  callsText = '', voiceText = ''
} = {}) {
  const safeSpan = Math.max(1, Math.round(span || 1))
  const avgActive = activeDays ? (total / activeDays).toFixed(1) : '0.0'
  const peakMultiple = activeDays && total ? (peakCount / (total / activeDays)).toFixed(1) : '—'
  const peakHour = hours?.length ? hours.indexOf(Math.max(...hours)) : 0
  const streak = overview?.streak ?? 0
  const kindsMap = overview?.kinds instanceof Map ? overview.kinds : new Map()
  const textCnt = kindsMap.get('text') ?? 0
  const imgCnt = kindsMap.get('image') ?? 0
  const voiceCnt = kindsMap.get('voice') ?? 0
  const emojiCnt = kindsMap.get('emoji') ?? 0
  const callClean = String(callsText || '').replace('个有记录的日期', '天有通话记录').replace(/。$/, '')
  const voiceParts = String(voiceText || '').split(' · ').filter(Boolean)
  const voiceClean = voiceParts.length > 2 ? `${voiceParts[0]}，${voiceParts.slice(2).join('，')}` : (voiceParts[0] || '')

  return {
    introTitle: '引言',
    introText: `日常即时消息往往散落在漫长的时间线里，随着设备更替与新消息覆盖而难以回看。本文以当前导出的 ${fmt(safeSpan)} 天原始记录为样本，在不改写原文的前提下，将对话拆解为时间指纹（Fig. 2）、交流习惯（Fig. 3）、高频语义与表情（Fig. 4）及互动印记（Extended Data Fig. 1）四个观察维度，构建一份可长期保存的私人对话档案。`,
    findingsTitle: '主要发现',
    findingsText: `选区内有 ${fmt(activeDays)} 天产生互动（占总跨度 ${((activeDays / safeSpan) * 100).toFixed(1)}%），最长连续记录 ${fmt(streak)} 天。单日峰值出现在 ${peakDate || '—'}（${fmt(peakCount)} 条），约为活跃日均（${avgActive} 条）的 ${peakMultiple} 倍；就全天而言，${String(peakHour).padStart(2, '0')}:00 是交流最密集的时段。`,
    compositionText: `在消息载体构成上，文字 ${fmt(textCnt)} 条（${pct(textCnt, total)}）、表情 ${fmt(emojiCnt)} 条（${pct(emojiCnt, total)}）、图片 ${fmt(imgCnt)} 条（${pct(imgCnt, total)}）、语音 ${fmt(voiceCnt)} 条（${pct(voiceCnt, total)}）${isGroup ? `，由 ${fmt(authorCount)} 位参与者共同构成` : `，呈${labels.me}与${labels.other}双向交织分布`}。${habitData ? `若按分段统计，共识别 ${fmt(habitData.sessions)} 段独立交流。` : ''}${callClean ? `${callClean}。` : ''}${voiceClean ? `${voiceClean}。` : ''}`,
  }
}

export function buildTimeAnalysisProse({
  rows = [], span = 1, total = 0, hours = [], rhythmData = null,
  overview = null, peakDate = '', peakCount = 0
} = {}) {
  const safeHours = hours?.length === 24 ? hours : Array(24).fill(0)
  const hTotal = Math.max(1, sumArr(safeHours))
  const peakHour = safeHours.indexOf(Math.max(...safeHours))
  const morning = sumArr(safeHours.slice(5, 10))
  const daytime = sumArr(safeHours.slice(10, 18))
  const evening = sumArr(safeHours.slice(18, 23))
  const night = sumArr(safeHours.slice(23).concat(safeHours.slice(0, 5)))

  // Quietest 3-hour window
  let quietStart = 0, quietSum = Infinity
  for (let h = 0; h < 24; h++) {
    const s = safeHours[h] + safeHours[(h + 1) % 24] + safeHours[(h + 2) % 24]
    if (s < quietSum) { quietSum = s; quietStart = h }
  }
  const quietEnd = (quietStart + 2) % 24

  // Workday vs Weekend from rhythmData.week (0=Mon..6=Sun)
  const wRows = rhythmData?.week || []
  const wdSum = wRows.slice(0, 5).reduce((a, r) => a + sumArr(r || []), 0)
  const weSum = wRows.slice(5, 7).reduce((a, r) => a + sumArr(r || []), 0)
  const wTotal = wdSum + weSum
  const wdAvg = wdSum / 5, weAvg = weSum / 2
  const weekDesc = wTotal > 0
    ? `工作日（周一至周五）累计 ${fmt(wdSum)} 条（日均份额占 ${(wdAvg * 100 / Math.max(1, wdAvg + weAvg)).toFixed(1)}%），周末累计 ${fmt(weSum)} 条（占比 ${(weSum * 100 / wTotal).toFixed(1)}%），${weAvg > wdAvg * 1.08 ? '周末聊天明显更密集' : wdAvg > weAvg * 1.08 ? '工作日互动更为频繁' : '工作日与周末分布相对均衡'}。`
    : '当前选区缺少星期维度的细分数据，分布特征主要以 24 小时汇总为准。'

  const activeDays = rows.length
  const safeSpan = Math.max(1, Math.round(span || 1))
  const meanActive = activeDays ? total / activeDays : 0
  const streak = overview?.streak ?? 0
  const silenceDays = Math.max(0, safeSpan - activeDays)

  const circadian = `从昼夜节律观察（Fig. 2a,b），对话活跃度在 ${String(peakHour).padStart(2, '0')}:00 达到全天顶点（${fmt(safeHours[peakHour])} 条，占 ${pct(safeHours[peakHour], hTotal)}），而最安静的连续三小时窗口位于 ${String(quietStart).padStart(2, '0')}:00–${String(quietEnd).padStart(2, '0')}:59（仅 ${fmt(quietSum)} 条）。分时段看，清晨（05–09 时）${pct(morning, hTotal)}，日间（10–17 时）${pct(daytime, hTotal)}，傍晚至晚间（18–22 时）${pct(evening, hTotal)}，深夜（23–04 时）${pct(night, hTotal)}。${weekDesc}`
  const calendar = `就日历跨度而言（Fig. 2c），在 ${fmt(safeSpan)} 个自然日中共有 ${fmt(activeDays)} 天留下记录（活跃占比 ${((activeDays / safeSpan) * 100).toFixed(1)}%），无记录日 ${fmt(silenceDays)} 天，最长连续有消息纪录为 ${fmt(streak)} 天。单日最高值出现于 ${peakDate || '—'}（${fmt(peakCount)} 条），达到活跃日均值（${meanActive.toFixed(1)} 条）的 ${meanActive ? (peakCount / meanActive).toFixed(1) : '—'} 倍，反映出日常平稳往来与少数高光节点的自然交替。`

  const tableRows = [
    ['最活跃时段', `${String(peakHour).padStart(2, '0')}:00`, `${fmt(safeHours[peakHour])} 条（${pct(safeHours[peakHour], hTotal)}）`],
    ['最安静窗口', `${String(quietStart).padStart(2, '0')}–${String(quietEnd).padStart(2, '0')} 时`, `${fmt(quietSum)} 条（连续 3 小时最低）`],
    ['深夜对话（23–04）', `${fmt(night)} 条`, `占全天消息 ${pct(night, hTotal)}`],
    ['最长连续记录', `${fmt(streak)} 天`, `活跃 ${fmt(activeDays)} / ${fmt(safeSpan)} 天`],
  ]
  return { circadian, calendar, tableRows }
}

export function buildHabitsAnalysisProse({
  habitData = null, rhythmData = null, gapMin = '60',
  labels = { me: '我', other: '收到' }, isGroup = false
} = {}) {
  const sessions = habitData?.sessions ?? 0
  const avgPerSession = sessions && habitData?.totalMessages
    ? (habitData.totalMessages / sessions).toFixed(1)
    : '—'
  const firstPct = sessions && habitData?.sentFirst !== null && Number.isFinite(habitData?.sentFirst)
    ? ((habitData.sentFirst / sessions) * 100).toFixed(1)
    : null
  const dynamicsParts = []
  if (sessions) {
    dynamicsParts.push(`以相邻消息间隔 ≥ ${gapMin} 分钟作为分段阈值，选区共切分出 ${fmt(sessions)} 段对话（平均每段 ${avgPerSession} 条，最长连续长谈达 ${fmt(habitData.longest)} 条）。`)
  } else {
    dynamicsParts.push('当前选区非系统消息较少，暂未形成稳定的分段对话统计。')
  }
  if (firstPct !== null && !isGroup) {
    const otherFirst = Math.max(0, sessions - habitData.sentFirst)
    const otherPct = (100 - Number(firstPct)).toFixed(1)
    dynamicsParts.push(`在新对话开场方面（Fig. 3d），${labels.me}先发 ${fmt(habitData.sentFirst)} 次（${firstPct}%），${labels.other}先发 ${fmt(otherFirst)} 次（${otherPct}%），总体${Math.abs(Number(firstPct) - 50) <= 10 ? '较为均衡' : '存在一定轮替偏向'}。`)
  }
  if (Array.isArray(habitData?.instantRate) && habitData.instantRate.some(v => Number.isFinite(v)) && !isGroup) {
    const r0 = habitData.instantRate[0] !== null ? `${habitData.instantRate[0]}%` : '—'
    const r1 = habitData.instantRate[1] !== null ? `${habitData.instantRate[1]}%` : '—'
    dynamicsParts.push(`同段 60 秒内接话率方面，${labels.me}为 ${r0}，${labels.other}为 ${r1}。`)
  }
  dynamicsParts.push('需要说明的是，换人间隔中位数仅反映消息到达的时间紧密度，受工作日程、免打扰设置与线下见面等因素影响，并不等同于真实回复意愿。')

  const tMatrix = rhythmData?.types || []
  let formPreference = '各消息形式在选区内保持稳定分布。'
  if (tMatrix.length === 5) {
    const sumSide = s => tMatrix.reduce((a, r) => a + (s ? (r[s] || 0) : sumArr(r || [])), 0)
    const totalAll = Math.max(1, sumSide(0))
    const textAll = sumArr(tMatrix[0] || [])
    const emojiAll = sumArr(tMatrix[1] || [])
    const imgAll = sumArr(tMatrix[2] || [])
    const voiceAll = sumArr(tMatrix[3] || [])
    formPreference = `在载体偏好上（Fig. 3c），文字与引用占比 ${pct(textAll, totalAll)}，仍是承载叙述与讨论的核心形式；动画表情占 ${pct(emojiAll, totalAll)}，图片占 ${pct(imgAll, totalAll)}，语音占 ${pct(voiceAll, totalAll)}。${rhythmData?.known && !isGroup ? '双方在各载体上的结构差异有助于分辨各自的表达习惯（如文字叙述型或语音/表情即时型）。' : '多载体并行使日常记录兼具信息密度与临场感。'}`
  }

  const tableRows = [
    ['对话分段', habitData ? `${fmt(habitData.sessions)} 段` : '—', `间隔 ≥ ${gapMin} 分钟另起一段`],
    ['最长一段', habitData ? `${fmt(habitData.longest)} 条` : '—', '连续往来中消息数最多的一次'],
  ]
  if (rhythmData?.known && !isGroup) {
    const fShare = rhythmData.days ? `${((rhythmData.first / rhythmData.days) * 100).toFixed(1)}%` : '—'
    const lShare = rhythmData.days ? `${((rhythmData.last / rhythmData.days) * 100).toFixed(1)}%` : '—'
    tableRows.push([`${labels.me}先发起`, habitData?.sentFirst !== null ? `${fmt(habitData.sentFirst)} 次` : '—', firstPct !== null ? `占总段数 ${firstPct}%` : '分段首条发送方'])
    tableRows.push(['每天首 / 末条', `${rhythmData.first} 天 / ${rhythmData.last} 天`, `分别占 ${fShare} 与 ${lShare}`])
  }
  tableRows.push(['换人接话次数', habitData ? `${fmt(habitData.switches)} 次` : '—', '同段内相邻发言者交替计数'])
  tableRows.push(['换人间隔中位', habitData && Number.isFinite(habitData.median) ? `${habitData.median.toFixed(1)} 秒` : '—', '节奏参考，非回复评分'])

  return { dynamics: dynamicsParts.join(''), formPreference, tableRows }
}

export function buildMemoryAnalysisProse({
  words = [], topics = [], emojis = [], labels = { me: '我', other: '收到' }, loading = false
} = {}) {
  const sortedTopics = [...(topics || [])].filter(t => t && t.total > 0).sort((a, b) => b.total - a.total)
  const topWords = (words || []).slice(0, 8).map(w => w?.word).filter(Boolean)
  const topEmojis = (emojis || [])
    .map(e => ({ sym: e?.emoji || e?.char || '', count: e?.counts?.[0] ?? e?.count ?? e?.total ?? 0 }))
    .filter(e => e.sym && e.count > 0)
    .slice(0, 6)

  if (loading) {
    return {
      lexicon: '正在本地分词并匹配日常话题词典，完成后本段将自动更新为真实统计描述。',
      emojiNote: '正在提取 Unicode 表情印记…',
      topicTableRows: [],
    }
  }
  const lexiconParts = []
  if (topWords.length) {
    lexiconParts.push(`基于选区文本分词统计（Fig. 4a），最具代表性的高频词语依次为「${topWords.slice(0, 5).join('」「')}」等，反映出这段时间里反复出现的生活锚点与口头习惯。`)
  } else {
    lexiconParts.push('当前选区内可供分词的有效文字较少，未形成显著高频词簇。')
  }
  if (sortedTopics.length) {
    const totalTopicHits = sumArr(sortedTopics.map(t => t.total))
    const tTop = sortedTopics.slice(0, 3)
    lexiconParts.push(`在预设生活话题词典中（Fig. 4b），共命中 ${fmt(totalTopicHits)} 次，排名前列的类别为${tTop.map(t => `「${t.name}」（${fmt(t.total)} 次）`).join('、')}，共同勾勒出彼此日常交流的主线。`)
  }
  const emojiNote = topEmojis.length
    ? `在非文字情绪线索上（Fig. 4c），最常出现的 Unicode 表情包括 ${topEmojis.slice(0, 5).map(e => `${e.sym}（${fmt(e.count)}）`).join('、')}。重复出现的表情往往替代了语气停顿与神态，成为纯文本档案中留住温度的重要注脚。`
    : '当前选区暂未识别到高频 Unicode 表情（可能多以图片贴纸或自定义表情形式发送，本统计未对图片像素做内容识别）。'

  const topicTableRows = sortedTopics.slice(0, 6).map(t => {
    const me = t.me || 0, ot = t.partner || 0
    const split = (me + ot) > 0
      ? `${labels.me} ${Math.round(me * 100 / (me + ot))}% / ${labels.other} ${Math.round(ot * 100 / (me + ot))}%`
      : `${fmt(t.total)} 次命中`
    return [t.name, `${fmt(t.total)} 次`, split]
  })
  return { lexicon: lexiconParts.join(''), emojiNote, topicTableRows }
}

export function buildClosingSections({
  from = '', until = '', gapMin = '60', total = 0, span = 1,
  unlockedCount = 0, totalBadges = 42, labels = { me: '我', other: '收到' },
  title = '有消息的那些天', year = '2026', isGroup = false, authorCount = 2
} = {}) {
  const methods = `所有时间字段均统一换算至北京时间（UTC+8）进行日历归档与小时聚类；系统提示独立计数，不参与发言份额、对话分段与换人间隔计算。相邻两条非系统消息间隔达到或超过 ${gapMin} 分钟时，切分为新的一段对话。词云采用平方根词频缩放与确定性螺旋排布算法；话题统计基于内置生活关键词库进行字面匹配；全部图表以纯矢量 SVG 渲染，确保 PDF 印刷与高清缩放无损。`
  const discussion = `本刊收录的 ${fmt(total)} 条消息与 ${fmt(unlockedCount)} / ${fmt(totalBadges)} 枚互动印记，仅描绘留存在导出的屏幕记录里的交流切面。那些发生在线下并肩散步、电话里的沉默与会心一笑，并不在任何统计公式的射程之内。将日常对话排成纸刊的意义，不在于比较谁发得更多、谁回得更快，而是在多年后重新翻阅时，仍能一眼认出那段认真生活的时光。`
  const citeAuthors = isGroup ? `Group (${fmt(authorCount)} participants)` : `${String(labels.me || '我').trim() || '我'} & ${String(labels.other || '收到').trim() || '收到'}`
  const citation = `${citeAuthors}. ${String(title || '有消息的那些天').trim()}. LovePaper Conversation Monograph ${year}, ${from || '—'}–${until || '—'} (${fmt(span)} days, UTC+8).`
  return { methods, discussion, citation }
}

const THEME_LABELS = {
  nature: 'Love Nature · 论文刊版',
  story: 'Love Story · 温情画册',
  minimal: 'Minimal · 极简白纸',
  data: 'Data Journal · 数据手账',
}

export function buildBackCoverCrestSVG(palette) {
  const pal = palette || journalPalette()
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 64" role="img" aria-label="LovePaper 封底徽记">` +
    `<line x1="8" y1="32" x2="62" y2="32" stroke="${pal.grid}" stroke-width="0.9"/>` +
    `<line x1="118" y1="32" x2="172" y2="32" stroke="${pal.grid}" stroke-width="0.9"/>` +
    `<circle cx="90" cy="32" r="21" fill="none" stroke="${pal.ink}" stroke-width="0.9" opacity="0.55"/>` +
    `<circle cx="90" cy="32" r="16.5" fill="none" stroke="${pal.accent}" stroke-width="0.6" stroke-dasharray="2,2.2" opacity="0.7"/>` +
    `<path d="M77 37 C81 26,86 24,90 31 C94 38,99 36,103 25" fill="none" stroke="${pal.primary}" stroke-width="2" stroke-linecap="round"/>` +
    `<path d="M77 27 C82 36,86 35,90 29 C94 23,98 25,103 34" fill="none" stroke="${pal.secondary}" stroke-width="1.6" stroke-linecap="round" opacity="0.88"/>` +
    `<circle cx="62" cy="32" r="1.8" fill="${pal.accent}"/>` +
    `<circle cx="118" cy="32" r="1.8" fill="${pal.accent}"/>` +
    `</svg>`
}

export function buildBackCoverData({
  from = '', until = '', span = 1, activeDays = 0, total = 0,
  labels = { me: '我', other: '收到' }, isGroup = false, authorCount = 2,
  theme = 'nature', figureCount = 4, tableCount = 4,
  customNote = '', archiveId = '', volLine = '', exportDate = ''
} = {}) {
  const cleanNote = String(customNote || '').trim()
  const who = isGroup
    ? `${fmt(authorCount)} 位群聊参与者`
    : `${String(labels.me || '我').trim() || '我'} 与 ${String(labels.other || '收到').trim() || '收到'}`
  const defaultBody = `谨以此刊，致敬 ${from || '—'} 至 ${until || '—'} 这段跨度 ${fmt(span)} 天的共同日常。在有记录的 ${fmt(activeDays)} 个日子里，${who}一共留下了 ${fmt(total)} 条对话。感谢每一句随手打下的早安与晚安，也感谢屏幕之外那些没来得及写进聊天框里的陪伴。`
  const acknowledgements = cleanNote || defaultBody
  const colophonRows = [
    ['刊物版式', THEME_LABELS[theme] || THEME_LABELS.nature],
    ['档案编号', archiveId || '—'],
    ['收录卷期', volLine || `${from || '—'} — ${until || '—'}`],
    ['图表规模', `${fmt(figureCount)} 组矢量图版 · ${fmt(tableCount)} 张统计表`],
    ['整编日期', exportDate || new Date().toISOString().slice(0, 10)],
  ]
  const quote = '时间会推远屏幕里的字句，但认真说过的每一句话，都值得被好好印在纸上。'
  return { acknowledgements, isCustom: Boolean(cleanNote), colophonRows, quote }
}
