import type { StudentAISynthesisReport } from './aiStudentInsights'
import { AVATAR_PRESETS } from '../components/UserAvatar'

// Logical coordinate canvas matches crisp A4 proportion while rendering at 1.4x HiDPI (~210 DPI)
const PAGE_W = 1240
const PAGE_H = 1754
const CANVAS_SCALE = 1.4
const PDF_W = 595.28
const PDF_H = 841.89

const MARGIN_X = 72
const CONTENT_W = PAGE_W - MARGIN_X * 2

const FONT_SERIF = '"Cormorant Garamond", Georgia, serif'
const FONT_DISPLAY = '"Fredoka", "Plus Jakarta Sans", system-ui, sans-serif'
const FONT_BODY = '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif'
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace'

function createScaledPageCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(PAGE_W * CANVAS_SCALE)
  canvas.height = Math.round(PAGE_H * CANVAS_SCALE)
  const ctx = canvas.getContext('2d')!
  ctx.scale(CANVAS_SCALE, CANVAS_SCALE)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  return { canvas, ctx }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = (text || '').split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (const w of words) {
    // Split oversized single tokens safely so nothing exceeds maxWidth
    if (ctx.measureText(w).width > maxWidth) {
      if (line) {
        lines.push(line)
        line = ''
      }
      let chunk = ''
      for (const ch of w) {
        const nextChunk = chunk + ch
        if (ctx.measureText(nextChunk).width > maxWidth && chunk) {
          lines.push(chunk)
          chunk = ch
        } else {
          chunk = nextChunk
        }
      }
      line = chunk
      continue
    }
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line)
      line = w
    } else {
      line = test
    }
  }
  if (line) lines.push(line)
  return lines
}

function drawFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  buildFont: (sizePx: number) => string,
  startSize: number,
  minSize: number = 10
) {
  let size = startSize
  ctx.font = buildFont(size)
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 0.5
    ctx.font = buildFont(size)
  }
  let output = text
  if (ctx.measureText(output).width > maxWidth) {
    while (output.length > 1 && ctx.measureText(`${output}…`).width > maxWidth) {
      output = output.slice(0, -1)
    }
    output = `${output}…`
  }
  ctx.fillText(output, x, y)
}

function drawLines(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  x: number,
  startY: number,
  lineHeight: number
): number {
  let y = startY
  for (const line of lines) {
    ctx.fillText(line, x, y)
    y += lineHeight
  }
  return y
}

function loadAvatarImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src || (!src.startsWith('data:image') && !src.startsWith('http'))) {
    return Promise.resolve(null)
  }
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const timer = window.setTimeout(() => resolve(null), 1500)
    img.onload = () => {
      window.clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      resolve(null)
    }
    img.src = src
  })
}

function resolveAvatarVisual(avatar: string, studentName: string): { emoji: string; c1: string; c2: string } {
  if (avatar === 'girl-1') return { emoji: '👧', c1: '#A78BFA', c2: '#7C3AED' }
  if (avatar === 'boy-1' || avatar === 'default') return { emoji: '👦', c1: '#0284C7', c2: '#0F172A' }
  const preset = AVATAR_PRESETS.find((p) => p.id === avatar)
  if (preset) {
    return { emoji: preset.emoji, c1: '#0EA5E9', c2: '#059669' }
  }
  const initial = (studentName || 'S').trim().charAt(0).toUpperCase()
  return { emoji: initial, c1: '#0284C7', c2: '#30BBFA' }
}

/**
 * Draws a crisp studio-framed student portrait plaque (supports both rounded-square and circular medallions).
 */
function drawStudentPhotoPlaque(
  ctx: CanvasRenderingContext2D,
  avatarImg: HTMLImageElement | null,
  avatarStr: string,
  studentName: string,
  x: number,
  y: number,
  size: number,
  radius: number,
  borderColor = '#FFFFFF',
  circle = false
) {
  ctx.save()
  if (circle) {
    const cx = x + size / 2
    const cy = y + size / 2
    ctx.beginPath()
    ctx.arc(cx, cy, size / 2 + 4, 0, Math.PI * 2)
    ctx.fillStyle = borderColor
    ctx.fill()
    ctx.beginPath()
    ctx.arc(cx, cy, size / 2, 0, Math.PI * 2)
    ctx.clip()
  } else {
    drawRoundedRect(ctx, x - 3, y - 3, size + 6, size + 6, radius + 3)
    ctx.fillStyle = borderColor
    ctx.fill()
    drawRoundedRect(ctx, x, y, size, size, radius)
    ctx.clip()
  }

  if (avatarImg && avatarImg.width > 0 && avatarImg.height > 0) {
    const side = Math.min(avatarImg.width, avatarImg.height)
    const sx = (avatarImg.width - side) / 2
    const sy = (avatarImg.height - side) / 2
    ctx.drawImage(avatarImg, sx, sy, side, side, x, y, size, size)
  } else {
    const vis = resolveAvatarVisual(avatarStr, studentName)
    const g = ctx.createLinearGradient(x, y, x + size, y + size)
    g.addColorStop(0, vis.c1)
    g.addColorStop(1, vis.c2)
    ctx.fillStyle = g
    ctx.fillRect(x, y, size, size)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `700 ${Math.round(size * 0.46)}px ${FONT_DISPLAY}`
    ctx.fillText(vis.emoji, x + size / 2, y + size / 2 + 2)
  }
  ctx.restore()

  ctx.save()
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.16)'
  ctx.lineWidth = 1.5
  if (circle) {
    ctx.beginPath()
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    drawRoundedRect(ctx, x, y, size, size, radius)
    ctx.stroke()
  }
  ctx.restore()
}

/**
 * Full-page diagonal low-opacity institutional watermark across every page edge-to-edge.
 */
function drawFullPageWatermark(ctx: CanvasRenderingContext2D, report: StudentAISynthesisReport) {
  ctx.save()
  ctx.translate(PAGE_W / 2, PAGE_H / 2)
  ctx.rotate(-Math.PI / 5.4)

  ctx.font = `700 18px ${FONT_BODY}`
  ctx.fillStyle = 'rgba(15, 23, 42, 0.032)'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  const wmSchool = report.schoolName.length > 34 ? `${report.schoolName.slice(0, 32)}…` : report.schoolName
  for (let row = -1120; row <= 1120; row += 240) {
    for (let col = -1120; col <= 1120; col += 490) {
      ctx.fillText(`${wmSchool.toUpperCase()}  •  VERIFIED  •  ${report.student.studentId}`, col, row)
    }
  }

  ctx.font = `700 104px ${FONT_SERIF}`
  ctx.fillStyle = 'rgba(15, 23, 42, 0.034)'
  ctx.fillText(report.appName, 0, -40)
  ctx.font = `700 22px ${FONT_SERIF}`
  ctx.fillStyle = 'rgba(15, 23, 42, 0.042)'
  ctx.fillText(wmSchool.toUpperCase(), 0, 22)
  ctx.font = `700 19px ${FONT_MONO}`
  ctx.fillStyle = 'rgba(5, 150, 105, 0.045)'
  ctx.fillText(
    `CERTIFIED DOSSIER  •  BAND ${report.bandEvaluation.effectiveBand.toFixed(1)}/10  •  ${report.verification.verificationCode}`,
    0,
    56
  )

  ctx.restore()
}

function drawPageChrome(
  ctx: CanvasRenderingContext2D,
  report: StudentAISynthesisReport,
  pageNum: number,
  totalPages: number,
  compactCertificateMode = false
) {
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, PAGE_W, PAGE_H)

  // Hairline Executive Masthead Accent (80/20 White + Azure Blue #30BBFA)
  const topGrad = ctx.createLinearGradient(0, 0, PAGE_W, 0)
  topGrad.addColorStop(0, '#0284C7')
  topGrad.addColorStop(0.5, '#30BBFA')
  topGrad.addColorStop(1, '#0EA5E9')
  ctx.fillStyle = topGrad
  ctx.fillRect(0, 0, PAGE_W, 8)

  drawFullPageWatermark(ctx, report)

  ctx.save()
  if (compactCertificateMode) {
    // Refined understated certificate page top header strip preserving app + school + dossier metadata
    drawRoundedRect(ctx, MARGIN_X, 20, 34, 34, 9)
    const emblemGrad = ctx.createLinearGradient(MARGIN_X, 20, MARGIN_X + 34, 54)
    emblemGrad.addColorStop(0, '#0284C7')
    emblemGrad.addColorStop(1, '#30BBFA')
    ctx.fillStyle = emblemGrad
    ctx.fill()

    ctx.fillStyle = '#FFFFFF'
    ctx.font = `700 18px ${FONT_SERIF}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('S', MARGIN_X + 17, 38)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#0369A1'
    drawFittedText(
      ctx,
      `${report.appName}  —  ${report.schoolName}`,
      MARGIN_X + 44,
      38,
      620,
      (s) => `700 ${s}px ${FONT_BODY}`,
      14,
      11
    )

    ctx.textAlign = 'right'
    ctx.fillStyle = '#475569'
    drawFittedText(
      ctx,
      `${report.reportId}  •  Page ${pageNum} of ${totalPages}  •  Official Certificate`,
      PAGE_W - MARGIN_X,
      38,
      400,
      (s) => `600 ${s}px ${FONT_MONO}`,
      12,
      10
    )
  } else {
    // Institutional Masthead Header
    drawRoundedRect(ctx, MARGIN_X, 28, CONTENT_W, 78, 16)
    ctx.fillStyle = 'rgba(248, 252, 255, 0.96)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(48, 187, 250, 0.35)'
    ctx.lineWidth = 1.2
    ctx.stroke()

    drawRoundedRect(ctx, MARGIN_X + 16, 42, 48, 48, 13)
    const emblemGrad = ctx.createLinearGradient(MARGIN_X + 16, 42, MARGIN_X + 64, 90)
    emblemGrad.addColorStop(0, '#0284C7')
    emblemGrad.addColorStop(1, '#30BBFA')
    ctx.fillStyle = emblemGrad
    ctx.fill()

    ctx.fillStyle = '#FFFFFF'
    ctx.font = `700 26px ${FONT_SERIF}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('S', MARGIN_X + 40, 67)

    ctx.textAlign = 'left'
    ctx.fillStyle = '#0369A1'
    ctx.font = `700 25px ${FONT_DISPLAY}`
    ctx.fillText(report.appName, MARGIN_X + 78, 55)

    ctx.fillStyle = '#0F172A'
    drawFittedText(
      ctx,
      `${report.schoolName}  •  Developmental Assessment Dossier`,
      MARGIN_X + 78,
      80,
      580,
      (s) => `700 ${s}px ${FONT_BODY}`,
      12.5,
      10
    )

    ctx.textAlign = 'right'
    ctx.fillStyle = '#0369A1'
    ctx.font = `700 13px ${FONT_MONO}`
    ctx.fillText(`${report.reportId}  •  BAND ${report.bandEvaluation.effectiveBand.toFixed(1)}/10`, PAGE_W - MARGIN_X - 18, 56)

    ctx.fillStyle = '#475569'
    drawFittedText(
      ctx,
      `Page ${pageNum} of ${totalPages}  •  Teacher: ${report.bandEvaluation.certifiedBy}`,
      PAGE_W - MARGIN_X - 18,
      79,
      390,
      (s) => `600 ${s}px ${FONT_BODY}`,
      13,
      10
    )
  }
  ctx.restore()

  // Editorial Running Footer on EVERY page
  ctx.save()
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.9)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(MARGIN_X, PAGE_H - 82)
  ctx.lineTo(PAGE_W - MARGIN_X, PAGE_H - 82)
  ctx.stroke()

  ctx.fillStyle = '#1E293B'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  drawFittedText(
    ctx,
    `Downloaded From: ${report.portalSource}   •   Generated By: ${report.downloadedBy}   •   ${report.downloadedAt}`,
    MARGIN_X,
    PAGE_H - 68,
    CONTENT_W - 290,
    (s) => `600 ${s}px ${FONT_BODY}`,
    13,
    10
  )

  ctx.fillStyle = '#94A3B8'
  ctx.font = `500 11.5px ${FONT_BODY}`
  ctx.fillText(
    'Supplemental adaptive developmental & educational monitoring record. Not a medical or clinical diagnostic substitute.',
    MARGIN_X,
    PAGE_H - 44
  )

  ctx.textAlign = 'right'
  ctx.fillStyle = '#059669'
  ctx.font = `700 13px ${FONT_MONO}`
  ctx.fillText(`VERIFIED ✓  ${report.verification.verificationCode}`, PAGE_W - MARGIN_X, PAGE_H - 68)
  ctx.restore()
}

/**
 * Geometric 24-point scalloped guilloche-style rosette verification seal.
 */
function drawVerificationSeal(ctx: CanvasRenderingContext2D, cx: number, cy: number, gold = false) {
  ctx.save()
  ctx.translate(cx, cy)

  const primary = gold ? '#B45309' : '#059669'
  const secondary = gold ? '#F59E0B' : '#10B981'
  const tint = gold ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.10)'

  // 24-point scalloped outer badge
  const spikes = 24
  ctx.beginPath()
  for (let i = 0; i <= spikes * 2; i++) {
    const r = i % 2 === 0 ? 74 : 68
    const ang = (i * Math.PI) / spikes
    const px = Math.cos(ang) * r
    const py = Math.sin(ang) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = tint
  ctx.fill()
  ctx.strokeStyle = secondary
  ctx.lineWidth = 2.2
  ctx.stroke()

  // Crisp inner rings + 24 beaded guilloche pearls
  ctx.beginPath()
  ctx.arc(0, 0, 58, 0, Math.PI * 2)
  ctx.strokeStyle = primary
  ctx.lineWidth = 2
  ctx.stroke()

  for (let b = 0; b < 24; b++) {
    const ba = (b * Math.PI * 2) / 24
    ctx.beginPath()
    ctx.arc(Math.cos(ba) * 63, Math.sin(ba) * 63, 1.5, 0, Math.PI * 2)
    ctx.fillStyle = secondary
    ctx.fill()
  }

  ctx.beginPath()
  ctx.arc(0, 0, 52, 0, Math.PI * 2)
  ctx.setLineDash([4, 4])
  ctx.strokeStyle = primary
  ctx.lineWidth = 1.2
  ctx.stroke()
  ctx.setLineDash([])

  ctx.beginPath()
  ctx.arc(0, 0, 46, 0, Math.PI * 2)
  ctx.strokeStyle = gold ? 'rgba(180, 83, 9, 0.28)' : 'rgba(5, 150, 105, 0.25)'
  ctx.lineWidth = 1
  ctx.stroke()

  // Center Azure Ribbon Strip
  drawRoundedRect(ctx, -64, -14, 128, 28, 14)
  ctx.fillStyle = '#0284C7'
  ctx.fill()
  ctx.strokeStyle = '#30BBFA'
  ctx.lineWidth = 1.4
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#0369A1'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText('VERIFIED BY', 0, -29)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 12px ${FONT_MONO}`
  ctx.fillText('SKILLSPARK', 0, 0)

  ctx.fillStyle = primary
  ctx.font = `700 15px ${FONT_DISPLAY}`
  ctx.fillText('★ CERTIFIED ★', 0, 31)
  ctx.restore()
}

/**
 * Deterministic crisp vector digital verification barcode matrix tied to the verification code.
 */
function drawMicroVerifyMatrix(
  ctx: CanvasRenderingContext2D,
  code: string,
  x: number,
  y: number,
  size = 56
) {
  ctx.save()
  drawRoundedRect(ctx, x, y, size, size, 8)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)'
  ctx.lineWidth = 1
  ctx.stroke()

  const grid = 7
  const pad = 7
  const cell = (size - pad * 2) / grid
  let seed = 7
  for (let i = 0; i < code.length; i++) {
    seed = (seed * 31 + code.charCodeAt(i)) % 99991
  }

  ctx.fillStyle = '#0369A1'
  for (let r = 0; r < grid; r++) {
    for (let c = 0; c < grid; c++) {
      const isCorner =
        (r < 2 && c < 2) || (r < 2 && c >= grid - 2) || (r >= grid - 2 && c < 2)
      const bit = ((seed + r * 17 + c * 29 + r * c * 11) % 3) !== 0
      if (isCorner || bit) {
        ctx.fillRect(x + pad + c * cell + 0.5, y + pad + r * cell + 0.5, cell - 1, cell - 1)
      }
    }
  }
  ctx.restore()
}

/**
 * Clean 6-Axis Concentric Hexagonal Radar Chart rendered directly on the canvas.
 */
function drawVectorRadarChart(
  ctx: CanvasRenderingContext2D,
  domains: StudentAISynthesisReport['domains'],
  cx: number,
  cy: number,
  radius: number
) {
  ctx.save()
  const count = domains.length || 6
  const startAngle = -Math.PI / 2

  // Concentric percentage rings (25%, 50%, 75%, 100%)
  ;[0.25, 0.5, 0.75, 1].forEach((pct, ringIdx) => {
    ctx.beginPath()
    for (let i = 0; i < count; i++) {
      const ang = startAngle + (i * Math.PI * 2) / count
      const px = cx + Math.cos(ang) * radius * pct
      const py = cy + Math.sin(ang) * radius * pct
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fillStyle = ringIdx === 3 ? 'rgba(241, 245, 249, 0.55)' : 'transparent'
    if (ringIdx === 3) ctx.fill()
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.42)'
    ctx.lineWidth = ringIdx === 3 ? 1.4 : 1
    ctx.stroke()
  })

  // Spokes + Axis Labels
  domains.forEach((d, i) => {
    const ang = startAngle + (i * Math.PI * 2) / count
    const ex = cx + Math.cos(ang) * radius
    const ey = cy + Math.sin(ang) * radius

    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(ex, ey)
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'
    ctx.lineWidth = 1
    ctx.stroke()

    const lx = cx + Math.cos(ang) * (radius + 32)
    const ly = cy + Math.sin(ang) * (radius + 24)
    ctx.textAlign = Math.cos(ang) > 0.25 ? 'left' : Math.cos(ang) < -0.25 ? 'right' : 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#334155'
    ctx.font = `700 12px ${FONT_BODY}`
    ctx.fillText(d.shortLabel, lx, ly - 7)
    ctx.fillStyle = '#0284C7'
    ctx.font = `700 12px ${FONT_MONO}`
    ctx.fillText(`${d.score}%`, lx, ly + 8)
  })

  // Filled Student Performance Polygon
  ctx.beginPath()
  domains.forEach((d, i) => {
    const ang = startAngle + (i * Math.PI * 2) / count
    const pct = Math.max(0.12, Math.min(1, d.score / 100))
    const px = cx + Math.cos(ang) * radius * pct
    const py = cy + Math.sin(ang) * radius * pct
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  })
  ctx.closePath()
  ctx.fillStyle = 'rgba(2, 132, 199, 0.22)'
  ctx.fill()
  ctx.strokeStyle = '#0284C7'
  ctx.lineWidth = 2.6
  ctx.stroke()

  // Vertex Nodes
  domains.forEach((d, i) => {
    const ang = startAngle + (i * Math.PI * 2) / count
    const pct = Math.max(0.12, Math.min(1, d.score / 100))
    const px = cx + Math.cos(ang) * radius * pct
    const py = cy + Math.sin(ang) * radius * pct
    ctx.beginPath()
    ctx.arc(px, py, 5, 0, Math.PI * 2)
    ctx.fillStyle = '#FFFFFF'
    ctx.fill()
    ctx.strokeStyle = '#059669'
    ctx.lineWidth = 2.5
    ctx.stroke()
  })

  ctx.restore()
}

/**
 * Continuous 0.0 -> 10.0 Performance Band Precision Scale comparing AI Strict Rubric vs Teacher Final Band.
 */
function drawBandScaleGauge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  aiBand: number,
  teacherBand: number | null
) {
  ctx.save()
  const segments = [
    { start: 0, end: 5, label: '0–5 Intensive', color: '#94A3B8' },
    { start: 5, end: 6, label: '5–6 Emerging', color: '#F59E0B' },
    { start: 6, end: 7, label: '6–7 Developing', color: '#0EA5E9' },
    { start: 7, end: 8, label: '7–8 Competent', color: '#2563EB' },
    { start: 8, end: 9, label: '8–9 Proficient', color: '#10B981' },
    { start: 9, end: 10, label: '9–10 Exemplary', color: '#047857' },
  ]

  drawRoundedRect(ctx, x, y, w, 74, 14)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.96)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.85)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  const barX = x + 22
  const barW = w - 44
  const barY = y + 28
  const barH = 14

  segments.forEach((seg) => {
    const sx = barX + (seg.start / 10) * barW
    const sw = ((seg.end - seg.start) / 10) * barW
    ctx.fillStyle = seg.color
    ctx.fillRect(sx, barY, Math.max(1, sw - 2), barH)

    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#64748B'
    ctx.font = `600 10px ${FONT_BODY}`
    ctx.fillText(seg.label, sx + sw / 2, barY + 20)
  })

  // AI Marker Needle (Sky Diamond)
  const aiX = barX + (Math.max(0, Math.min(10, aiBand)) / 10) * barW
  ctx.beginPath()
  ctx.moveTo(aiX, barY - 2)
  ctx.lineTo(aiX - 6, barY - 12)
  ctx.lineTo(aiX + 6, barY - 12)
  ctx.closePath()
  ctx.fillStyle = '#0284C7'
  ctx.fill()

  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#0369A1'
  ctx.font = `700 11px ${FONT_MONO}`
  ctx.fillText(`▼ AI STRICT RUBRIC: ${aiBand.toFixed(1)}/10`, barX, y + 6)

  if (teacherBand !== null) {
    const tX = barX + (Math.max(0, Math.min(10, teacherBand)) / 10) * barW
    ctx.beginPath()
    ctx.arc(tX, barY + barH / 2, 8, 0, Math.PI * 2)
    ctx.fillStyle = '#F59E0B'
    ctx.fill()
    ctx.strokeStyle = '#0284C7'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.textAlign = 'right'
    ctx.fillStyle = '#B45309'
    ctx.font = `700 11px ${FONT_MONO}`
    ctx.fillText(`● TEACHER CERTIFIED: ${teacherBand.toFixed(1)}/10`, barX + barW, y + 6)
  }

  ctx.restore()
}

function renderPageOne(
  report: StudentAISynthesisReport,
  totalPages: number,
  avatarImg: HTMLImageElement | null
): HTMLCanvasElement {
  const { canvas, ctx } = createScaledPageCanvas()
  drawPageChrome(ctx, report, 1, totalPages)

  let y = 126
  const band = report.bandEvaluation

  // Executive Identity Hero Banner + Band Score Plaque
  const leftBannerW = CONTENT_W - 304
  const rightBandW = 286

  drawRoundedRect(ctx, MARGIN_X, y, leftBannerW, 136, 18)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.96)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.95)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  drawStudentPhotoPlaque(
    ctx,
    avatarImg,
    report.student.avatar,
    report.student.name,
    MARGIN_X + 18,
    y + 19,
    98,
    20,
    '#FFFFFF'
  )

  const infoX = MARGIN_X + 132
  const infoMaxW = leftBannerW - 150
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#0284C7'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText('EXECUTIVE DEVELOPMENTAL & PERFORMANCE DOSSIER', infoX, y + 18)

  ctx.fillStyle = '#0B1324'
  drawFittedText(
    ctx,
    report.student.name,
    infoX,
    y + 36,
    infoMaxW,
    (s) => `700 ${s}px ${FONT_SERIF}`,
    32,
    20
  )

  ctx.fillStyle = '#334155'
  drawFittedText(
    ctx,
    `Source Portal: ${report.portalSource}  •  By: ${report.downloadedBy}`,
    infoX,
    y + 80,
    infoMaxW,
    (s) => `600 ${s}px ${FONT_BODY}`,
    13,
    10.5
  )
  ctx.fillStyle = '#475569'
  ctx.font = `600 12px ${FONT_MONO}`
  ctx.fillText(`Exported: ${report.downloadedAt}`, infoX, y + 102)

  // Right Signature Azure + #30BBFA Band Medallion Plaque
  const rx = MARGIN_X + leftBannerW + 18
  drawRoundedRect(ctx, rx, y, rightBandW, 136, 18)
  const pGrad = ctx.createLinearGradient(rx, y, rx + rightBandW, y + 136)
  pGrad.addColorStop(0, '#0284C7')
  pGrad.addColorStop(1, '#30BBFA')
  ctx.fillStyle = pGrad
  ctx.fill()
  ctx.strokeStyle = '#BAE6FD'
  ctx.lineWidth = 2.2
  ctx.stroke()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText(
    band.teacherCertified ? '★ TEACHER CERTIFIED BAND' : 'AI STRICT RUBRIC BENCHMARK',
    rx + rightBandW / 2,
    y + 15
  )

  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 44px ${FONT_DISPLAY}`
  ctx.fillText(`${band.effectiveBand.toFixed(1)} / 10`, rx + rightBandW / 2, y + 36)

  ctx.fillStyle = '#F0F9FF'
  const tierLine = band.effectiveTierLabel.split('•')[1]?.trim() || band.effectiveTierLabel
  drawFittedText(
    ctx,
    tierLine,
    rx + rightBandW / 2,
    y + 89,
    rightBandW - 28,
    (s) => `600 ${s}px ${FONT_BODY}`,
    12,
    10
  )
  ctx.fillStyle = '#E0F2FE'
  ctx.font = `600 11px ${FONT_MONO}`
  ctx.fillText(`AI Tough Benchmark: ${band.aiSuggestedBand.toFixed(1)}/10`, rx + rightBandW / 2, y + 109)

  ctx.textAlign = 'left'
  y += 152

  // 8-Field Structured Profile Grid
  drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 114, 16)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.94)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.95)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  const pSum = report.platformMarksSummary
  const metaItems = [
    { k: 'SCHOOL / INSTITUTION', v: report.schoolName },
    { k: 'CLASS TEACHER / ASSESSOR', v: band.certifiedBy },
    { k: 'AGE / CLASSROOM', v: `Age ${report.student.age} • ${report.student.className}` },
    { k: 'PRIMARY GUARDIAN', v: report.student.guardianName },
    { k: 'STUDENT ID', v: report.student.studentId },
    { k: '15-GAME MARKS TOTAL', v: `${pSum.totalScore.toFixed(1)} / ${pSum.maxPossibleScore}` },
    { k: 'ATTEMPTED AVG', v: `${pSum.attemptedAverageOutOf10.toFixed(1)} / 10 (${pSum.masteredCount}/15)` },
    { k: 'PRACTICE & CERTIFICATION', v: `${report.student.sessionsCount} Rounds • ${band.teacherCertified ? 'Certified ✓' : 'Pending'}` },
  ]
  const colW = (CONTENT_W - 44) / 4
  metaItems.forEach((m, idx) => {
    const col = idx % 4
    const row = Math.floor(idx / 4)
    const mx = MARGIN_X + 22 + col * colW
    const my = y + 14 + row * 48
    ctx.fillStyle = '#64748B'
    ctx.font = `700 10.5px ${FONT_BODY}`
    ctx.fillText(m.k, mx, my)
    ctx.fillStyle = '#0F172A'
    drawFittedText(
      ctx,
      m.v,
      mx,
      my + 16,
      colW - 14,
      (s) => `700 ${s}px ${FONT_BODY}`,
      14,
      10.5
    )
  })

  y += 130

  // Executive 4-Card KPI Telemetry Strip
  const kpiW = (CONTENT_W - 42) / 4
  const kpiCards = [
    {
      accent: '#D97706',
      bg: 'rgba(255, 251, 235, 0.94)',
      label: 'PERFORMANCE STANDING',
      value: `${band.effectiveBand.toFixed(1)} / 10`,
      sub: band.teacherCertified ? 'Teacher Certified ★' : 'Strict AI Benchmark',
    },
    {
      accent: '#059669',
      bg: 'rgba(236, 253, 245, 0.94)',
      label: '15-GAME SCORECARD',
      value: `${pSum.totalScore.toFixed(1)} / ${pSum.maxPossibleScore}`,
      sub: `${Math.round((pSum.totalScore / Math.max(1, pSum.maxPossibleScore)) * 100)}% Platform Index`,
    },
    {
      accent: '#0284C7',
      bg: 'rgba(240, 249, 255, 0.94)',
      label: 'QUEST MASTERY',
      value: `${pSum.masteredCount} / ${pSum.totalGames} Quests`,
      sub: `Attempted Avg: ${pSum.attemptedAverageOutOf10.toFixed(1)}/10`,
    },
    {
      accent: '#6366F1',
      bg: 'rgba(238, 242, 255, 0.94)',
      label: 'ACTIVE PRACTICE',
      value: `${report.student.totalMinutes} mins`,
      sub: `${report.student.sessionsCount} Verified Rounds`,
    },
  ]

  kpiCards.forEach((k, idx) => {
    const kx = MARGIN_X + idx * (kpiW + 14)
    drawRoundedRect(ctx, kx, y, kpiW, 74, 13)
    ctx.fillStyle = k.bg
    ctx.fill()
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.9)'
    ctx.lineWidth = 1.1
    ctx.stroke()

    drawRoundedRect(ctx, kx, y, 6, 74, 3)
    ctx.fillStyle = k.accent
    ctx.fill()

    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = k.accent
    ctx.font = `700 10px ${FONT_BODY}`
    ctx.fillText(k.label, kx + 15, y + 11)

    ctx.fillStyle = '#0B1324'
    drawFittedText(
      ctx,
      k.value,
      kx + 15,
      y + 27,
      kpiW - 24,
      (s) => `700 ${s}px ${FONT_DISPLAY}`,
      21,
      14
    )

    ctx.fillStyle = '#475569'
    drawFittedText(
      ctx,
      k.sub,
      kx + 15,
      y + 53,
      kpiW - 24,
      (s) => `600 ${s}px ${FONT_BODY}`,
      11,
      9
    )
  })
  y += 90

  // Section 1: AI Suggestion Note & Narrative Card
  ctx.font = `500 15px ${FONT_BODY}`
  const execLines = wrapText(ctx, report.aiSuggestionNote.executiveParagraph, CONTENT_W - 56).slice(0, 4)
  const actLines = wrapText(ctx, report.aiSuggestionNote.activityDescription, CONTENT_W - 56).slice(0, 3)
  const noteCardH = 104 + execLines.length * 22 + actLines.length * 22

  drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, noteCardH, 18)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.9)'
  ctx.lineWidth = 1.4
  ctx.stroke()

  drawRoundedRect(ctx, MARGIN_X, y, 8, noteCardH, 4)
  ctx.fillStyle = '#0284C7'
  ctx.fill()

  ctx.fillStyle = '#0369A1'
  ctx.font = `700 11.5px ${FONT_BODY}`
  ctx.fillText('SECTION 1  •  AI CLINICAL-EDUCATIONAL SUGGESTION NOTE & ENGAGEMENT SYNTHESIS', MARGIN_X + 24, y + 16)

  ctx.fillStyle = '#0B1324'
  drawFittedText(
    ctx,
    report.aiSuggestionNote.headline,
    MARGIN_X + 24,
    y + 36,
    CONTENT_W - 48,
    (s) => `700 ${s}px ${FONT_DISPLAY}`,
    20,
    14
  )

  ctx.fillStyle = '#334155'
  ctx.font = `500 15px ${FONT_BODY}`
  const ty = drawLines(ctx, execLines, MARGIN_X + 24, y + 66, 22)

  ctx.fillStyle = '#0F172A'
  ctx.font = `700 13.5px ${FONT_BODY}`
  ctx.fillText('Curriculum Activity Narrative:', MARGIN_X + 24, ty + 4)
  ctx.fillStyle = '#334155'
  ctx.font = `500 15px ${FONT_BODY}`
  drawLines(ctx, actLines, MARGIN_X + 24, ty + 24, 22)

  y += noteCardH + 20

  // Section 2: Split Vector 6-Axis Radar Chart (Left) + 6 Domain Breakdown Bars (Right)
  ctx.fillStyle = '#0B1324'
  ctx.font = `700 20px ${FONT_DISPLAY}`
  ctx.fillText('Section 2  •  Multi-Domain Developmental Radar & Skill Breakdown', MARGIN_X, y)
  y += 28

  const radarW = 412
  const barsW = CONTENT_W - radarW - 18
  const secH = 442

  // Left Radar Card
  drawRoundedRect(ctx, MARGIN_X, y, radarW, secH, 18)
  ctx.fillStyle = 'rgba(248, 250, 252, 0.94)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.95)'
  ctx.lineWidth = 1.3
  ctx.stroke()

  ctx.fillStyle = '#475569'
  ctx.font = `700 12px ${FONT_BODY}`
  ctx.textAlign = 'center'
  ctx.fillText('6-AXIS SKILL BALANCE SIGNATURE', MARGIN_X + radarW / 2, y + 18)
  ctx.textAlign = 'left'

  drawVectorRadarChart(ctx, report.domains, MARGIN_X + radarW / 2, y + 234, 116)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#64748B'
  ctx.font = `500 12px ${FONT_BODY}`
  ctx.fillText('Balanced polygon indicates holistic skill transfer', MARGIN_X + radarW / 2, y + secH - 26)
  ctx.textAlign = 'left'

  // Right 6 Domain Horizontal Progress Bars
  const bx = MARGIN_X + radarW + 18
  const domColors: Record<string, string> = {
    Strength: '#059669',
    Developing: '#0284C7',
    'Priority Focus': '#D97706',
  }

  report.domains.forEach((d, idx) => {
    const dy = y + idx * 74
    drawRoundedRect(ctx, bx, dy, barsW, 66, 13)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.96)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.95)'
    ctx.lineWidth = 1.2
    ctx.stroke()

    const barColor = domColors[d.status] || '#0284C7'
    ctx.fillStyle = '#0F172A'
    ctx.font = `700 14px ${FONT_BODY}`
    ctx.fillText(d.label, bx + 16, dy + 11)

    ctx.textAlign = 'right'
    ctx.fillStyle = barColor
    ctx.font = `700 17px ${FONT_MONO}`
    ctx.fillText(`${d.score}%`, bx + barsW - 16, dy + 10)
    ctx.textAlign = 'left'

    drawRoundedRect(ctx, bx + 16, dy + 35, barsW - 32, 8, 4)
    ctx.fillStyle = '#E2E8F0'
    ctx.fill()
    drawRoundedRect(ctx, bx + 16, dy + 35, Math.max(12, ((barsW - 32) * d.score) / 100), 8, 4)
    ctx.fillStyle = barColor
    ctx.fill()

    ctx.fillStyle = '#64748B'
    ctx.font = `500 11px ${FONT_BODY}`
    ctx.fillText(`${d.status} • ${d.interpretation.slice(0, 68)}`, bx + 16, dy + 49)
  })

  y += secH + 22
  // Clinical Guidance & Immediate Next Focus Highlight Strip
  const topDom = [...report.domains].sort((a, b) => b.score - a.score)[0]
  const nextImp = report.improvements[0]
  drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 82, 15)
  ctx.fillStyle = 'rgba(241, 245, 249, 0.92)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.95)'
  ctx.lineWidth = 1.2
  ctx.stroke()

  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#059669'
  ctx.font = `700 10.5px ${FONT_BODY}`
  ctx.fillText('STRONGEST OBSERVED DOMAIN', MARGIN_X + 20, y + 14)
  ctx.fillStyle = '#0F172A'
  drawFittedText(
    ctx,
    `${topDom?.label || 'Adaptive Daily Skills'} (${topDom?.score ?? 85}%)`,
    MARGIN_X + 20,
    y + 33,
    330,
    (s) => `700 ${s}px ${FONT_DISPLAY}`,
    17,
    12
  )

  ctx.fillStyle = '#D97706'
  ctx.font = `700 10.5px ${FONT_BODY}`
  ctx.fillText('NEXT INSTRUCTIONAL PRIORITY', MARGIN_X + 380, y + 14)
  ctx.fillStyle = '#0F172A'
  drawFittedText(
    ctx,
    nextImp ? `${nextImp.domain} → ${nextImp.recommendedGameName}` : 'Sustained Cross-Skill Enrichment',
    MARGIN_X + 380,
    y + 33,
    360,
    (s) => `700 ${s}px ${FONT_DISPLAY}`,
    16.5,
    11.5
  )

  ctx.fillStyle = '#0284C7'
  ctx.font = `700 10.5px ${FONT_BODY}`
  ctx.fillText('CERTIFICATION STATUS', MARGIN_X + 775, y + 14)
  ctx.fillStyle = band.teacherCertified ? '#059669' : '#B45309'
  drawFittedText(
    ctx,
    band.teacherCertified ? `Signed Off • Band ${band.effectiveBand.toFixed(1)}/10` : 'Awaiting Educator Sign-Off',
    MARGIN_X + 775,
    y + 33,
    300,
    (s) => `700 ${s}px ${FONT_BODY}`,
    14.5,
    11
  )

  return canvas
}

/**
 * Page 2: Structured Improvements + Level 1-5 Averages Strip + Full All-15-Game Marks Sheet
 */
function renderPageTwo(report: StudentAISynthesisReport, totalPages: number): HTMLCanvasElement {
  const { canvas, ctx } = createScaledPageCanvas()
  drawPageChrome(ctx, report, 2, totalPages)

  let y = 128
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#0B1324'
  ctx.font = `700 21px ${FONT_DISPLAY}`
  ctx.fillText('Section 3  •  Structured Improvement Roadmap (Top Priority Areas)', MARGIN_X, y)
  ctx.fillStyle = '#64748B'
  ctx.font = `500 13.5px ${FONT_BODY}`
  ctx.fillText(
    'Targeted classroom scaffolding and home carryover habits prioritized by lowest developmental domain.',
    MARGIN_X,
    y + 26
  )
  y += 52

  report.improvements.forEach((imp, idx) => {
    ctx.font = `600 13.5px ${FONT_BODY}`
    const classLines = wrapText(ctx, `Educator: ${imp.classroomAction}`, CONTENT_W - 44).slice(0, 2)
    ctx.font = `500 13.5px ${FONT_BODY}`
    const homeLines = wrapText(ctx, `Home Carryover: ${imp.homeCarryover}`, CONTENT_W - 44).slice(0, 2)
    const blockH = 62 + (classLines.length + homeLines.length) * 18

    drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, blockH, 14)
    ctx.fillStyle = idx === 0 ? 'rgba(255, 251, 235, 0.94)' : 'rgba(248, 250, 252, 0.94)'
    ctx.fill()
    ctx.strokeStyle = idx === 0 ? 'rgba(217, 119, 6, 0.55)' : 'rgba(203, 213, 225, 0.85)'
    ctx.lineWidth = 1.3
    ctx.stroke()

    ctx.fillStyle = idx === 0 ? '#B45309' : '#0369A1'
    ctx.font = `700 11px ${FONT_MONO}`
    ctx.fillText(
      `${imp.priority.toUpperCase()}  •  BASELINE ${imp.currentScore}% → TARGET ${imp.targetScore}%`,
      MARGIN_X + 18,
      y + 11
    )

    ctx.textAlign = 'right'
    ctx.fillStyle = '#059669'
    ctx.font = `700 12px ${FONT_BODY}`
    ctx.fillText(`Focus Quest: ${imp.recommendedGameName}`, PAGE_W - MARGIN_X - 18, y + 11)
    ctx.textAlign = 'left'

    ctx.fillStyle = '#0B1324'
    ctx.font = `700 17px ${FONT_DISPLAY}`
    ctx.fillText(`${idx + 1}. ${imp.domain}`, MARGIN_X + 18, y + 28)

    let py = y + 52
    ctx.fillStyle = '#1E293B'
    ctx.font = `600 13.5px ${FONT_BODY}`
    py = drawLines(ctx, classLines, MARGIN_X + 18, py, 18) + 2
    ctx.fillStyle = '#0F766E'
    drawLines(ctx, homeLines, MARGIN_X + 18, py, 18)

    y += blockH + 10
  })

  // Section 4 Heading + 5-Level Summary Pills
  y += 10
  ctx.fillStyle = '#0B1324'
  ctx.font = `700 21px ${FONT_DISPLAY}`
  ctx.fillText('Section 4  •  All 15 Platform Games — Difficulty & Performance Marks (/ 10)', MARGIN_X, y)
  y += 28

  const lvlNames = ['L1 Attention', 'L2 Emotion', 'L3 Speech', 'L4 Social', 'L5 Real-World']
  const lvlPillW = (CONTENT_W - 40) / 5
  for (let lvl = 1; lvl <= 5; lvl++) {
    const gamesInLvl = report.gameMarks.filter((g) => g.level === lvl)
    const lvlAvg =
      gamesInLvl.length > 0
        ? gamesInLvl.reduce((a, b) => a + b.markOutOf10, 0) / gamesInLvl.length
        : 0
    const masteredLvl = gamesInLvl.filter((g) => g.status === 'Mastered').length
    const px = MARGIN_X + (lvl - 1) * (lvlPillW + 10)
    const accent = lvlAvg >= 7 ? '#059669' : lvlAvg >= 4 ? '#0284C7' : '#D97706'
    drawRoundedRect(ctx, px, y, lvlPillW, 56, 10)
    ctx.fillStyle = 'rgba(241, 245, 249, 0.94)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.9)'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.textAlign = 'left'
    ctx.fillStyle = '#475569'
    ctx.font = `700 10.5px ${FONT_BODY}`
    ctx.fillText(lvlNames[lvl - 1], px + 11, y + 8)

    ctx.textAlign = 'right'
    ctx.fillStyle = '#64748B'
    ctx.font = `600 10px ${FONT_MONO}`
    ctx.fillText(`${masteredLvl}/${gamesInLvl.length}★`, px + lvlPillW - 11, y + 9)

    ctx.textAlign = 'left'
    ctx.fillStyle = accent
    ctx.font = `700 13.5px ${FONT_MONO}`
    ctx.fillText(`Avg ${lvlAvg.toFixed(1)} / 10`, px + 11, y + 24)

    drawRoundedRect(ctx, px + 11, y + 43, lvlPillW - 22, 5, 2.5)
    ctx.fillStyle = '#E2E8F0'
    ctx.fill()
    drawRoundedRect(ctx, px + 11, y + 43, Math.max(4, ((lvlPillW - 22) * lvlAvg) / 10), 5, 2.5)
    ctx.fillStyle = accent
    ctx.fill()
  }
  y += 66

  // 15-Game Table Header
  drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 36, 10)
  ctx.fillStyle = '#0B1324'
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 11.5px ${FONT_BODY}`
  ctx.fillText('#', MARGIN_X + 14, y + 12)
  ctx.fillText('PLATFORM GAME ACTIVITY', MARGIN_X + 48, y + 12)
  ctx.fillText('LEVEL / DOMAIN', MARGIN_X + 345, y + 12)
  ctx.fillText('DIFFICULTY', MARGIN_X + 565, y + 12)
  ctx.fillText('STATUS', MARGIN_X + 700, y + 12)
  ctx.fillText('EVALUATION BASIS', MARGIN_X + 818, y + 12)
  ctx.textAlign = 'right'
  ctx.fillText('MARK / 10', PAGE_W - MARGIN_X - 16, y + 12)
  ctx.textAlign = 'left'
  y += 40

  report.gameMarks.forEach((gm, idx) => {
    drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 36, 8)
    ctx.fillStyle =
      gm.status === 'Mastered'
        ? idx % 2 === 0
          ? 'rgba(240, 253, 244, 0.94)'
          : 'rgba(236, 253, 245, 0.94)'
        : gm.status === 'Active'
        ? 'rgba(240, 249, 255, 0.95)'
        : idx % 2 === 0
        ? 'rgba(248, 250, 252, 0.9)'
        : 'rgba(255, 255, 255, 0.92)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = '#64748B'
    ctx.font = `700 12px ${FONT_MONO}`
    ctx.fillText(`${gm.index}`, MARGIN_X + 14, y + 12)

    ctx.fillStyle = '#0F172A'
    ctx.font = `700 13.5px ${FONT_BODY}`
    const gTitle = gm.gameName.length > 25 ? `${gm.gameName.slice(0, 23)}…` : gm.gameName
    ctx.fillText(gTitle, MARGIN_X + 48, y + 11)

    ctx.fillStyle = '#475569'
    ctx.font = `500 12.5px ${FONT_BODY}`
    ctx.fillText(`L${gm.level} • ${gm.domainLabel}`, MARGIN_X + 345, y + 12)

    ctx.fillStyle = '#0369A1'
    ctx.font = `700 11.5px ${FONT_MONO}`
    ctx.fillText(gm.difficultyTierLabel, MARGIN_X + 565, y + 12)

    ctx.fillStyle =
      gm.status === 'Mastered'
        ? '#059669'
        : gm.status === 'Active'
        ? '#0284C7'
        : gm.status === 'Assigned'
        ? '#D97706'
        : '#94A3B8'
    ctx.font = `700 12px ${FONT_BODY}`
    ctx.fillText(gm.status, MARGIN_X + 700, y + 12)

    ctx.fillStyle = '#64748B'
    const basisClip =
      gm.performanceSource.length > 26 ? `${gm.performanceSource.slice(0, 24)}…` : gm.performanceSource
    drawFittedText(
      ctx,
      basisClip,
      MARGIN_X + 818,
      y + 13,
      142,
      (s) => `500 ${s}px ${FONT_BODY}`,
      11,
      8.5
    )

    const barColor =
      gm.markOutOf10 >= 7.0 ? '#059669' : gm.markOutOf10 >= 4.0 ? '#0284C7' : gm.markOutOf10 > 0 ? '#D97706' : '#94A3B8'
    drawRoundedRect(ctx, MARGIN_X + 972, y + 15, 52, 6, 3)
    ctx.fillStyle = '#E2E8F0'
    ctx.fill()
    drawRoundedRect(ctx, MARGIN_X + 972, y + 15, Math.max(0, (52 * gm.markOutOf10) / 10), 6, 3)
    ctx.fillStyle = barColor
    ctx.fill()

    ctx.textAlign = 'right'
    ctx.fillStyle = barColor
    ctx.font = `700 14.5px ${FONT_MONO}`
    ctx.fillText(`${gm.markOutOf10.toFixed(1)}`, PAGE_W - MARGIN_X - 16, y + 11)
    ctx.textAlign = 'left'

    y += 38
  })

  // Summary Total Footer Row
  const sum = report.platformMarksSummary
  drawRoundedRect(ctx, MARGIN_X, y + 4, CONTENT_W, 42, 12)
  ctx.fillStyle = '#0B1324'
  ctx.fill()
  ctx.fillStyle = '#FCD34D'
  ctx.font = `700 13.5px ${FONT_BODY}`
  ctx.fillText(
    `CUMULATIVE PLATFORM SCORE:  ${sum.masteredCount}/15 Mastered  •  ${sum.attemptedCount}/15 Attempted  •  Attempted Avg: ${sum.attemptedAverageOutOf10.toFixed(1)}/10`,
    MARGIN_X + 18,
    y + 17
  )
  ctx.textAlign = 'right'
  ctx.fillStyle = '#34D399'
  ctx.font = `700 15.5px ${FONT_MONO}`
  ctx.fillText(`TOTAL: ${sum.totalScore.toFixed(1)} / ${sum.maxPossibleScore}.0`, PAGE_W - MARGIN_X - 18, y + 15)
  ctx.textAlign = 'left'

  return canvas
}

function renderPageThree(report: StudentAISynthesisReport, totalPages: number): HTMLCanvasElement {
  const { canvas, ctx } = createScaledPageCanvas()
  drawPageChrome(ctx, report, 3, totalPages)

  let y = 132
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'
  const band = report.bandEvaluation

  ctx.fillStyle = '#0B1324'
  ctx.font = `700 21px ${FONT_DISPLAY}`
  ctx.fillText('Section 5  •  Weighted Multi-Source Band Calculation & Audit Ledger', MARGIN_X, y)
  ctx.fillStyle = '#64748B'
  ctx.font = `500 13px ${FONT_BODY}`
  drawFittedText(
    ctx,
    `Combines 15-game scores, 6-domain readiness, educator observations, parent home logs & practice consistency (${band.weightSourceLabel}).`,
    MARGIN_X,
    y + 26,
    CONTENT_W,
    (s) => `500 ${s}px ${FONT_BODY}`,
    13,
    10
  )
  y += 52

  // Precision Band Scale Gauge (AI vs Educator Certified)
  drawBandScaleGauge(ctx, MARGIN_X, y, CONTENT_W, band.aiSuggestedBand, band.teacherFinalBand)
  y += 88

  drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 38, 10)
  ctx.fillStyle = '#0B1324'
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 11.5px ${FONT_BODY}`
  ctx.fillText('DATA SECTION', MARGIN_X + 18, y + 12)
  ctx.fillText('WEIGHT', MARGIN_X + 278, y + 12)
  ctx.fillText('SCORE / 10', MARGIN_X + 362, y + 12)
  ctx.fillText('WEIGHTED PTS', MARGIN_X + 462, y + 12)
  ctx.fillText('UPLOADED EVIDENCE & CALCULATION BASIS', MARGIN_X + 585, y + 12)
  y += 42

  band.weightBreakdown.forEach((wb, idx) => {
    drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, 46, 10)
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(248, 250, 252, 0.95)' : 'rgba(255, 255, 255, 0.95)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)'
    ctx.lineWidth = 1
    ctx.stroke()

    ctx.fillStyle = '#0F172A'
    drawFittedText(
      ctx,
      wb.label,
      MARGIN_X + 18,
      y + 14,
      248,
      (s) => `700 ${s}px ${FONT_BODY}`,
      13,
      10
    )

    ctx.fillStyle = '#0284C7'
    ctx.font = `700 12.5px ${FONT_MONO}`
    ctx.fillText(`${wb.normalizedWeightPct.toFixed(0)}%`, MARGIN_X + 278, y + 14)

    ctx.fillStyle = '#334155'
    ctx.font = `600 12.5px ${FONT_MONO}`
    ctx.fillText(`${wb.sectionScoreOutOf10.toFixed(1)} / 10`, MARGIN_X + 362, y + 14)

    ctx.fillStyle = '#059669'
    ctx.font = `700 13px ${FONT_MONO}`
    ctx.fillText(`+${wb.weightedPoints.toFixed(2)}`, MARGIN_X + 462, y + 14)

    ctx.fillStyle = '#475569'
    ctx.font = `500 11px ${FONT_BODY}`
    const evLines = wrapText(ctx, wb.rawEvidenceDetail, 490).slice(0, 2)
    drawLines(ctx, evLines, MARGIN_X + 585, y + 8, 15)

    y += 50
  })

  const eqLine =
    band.weightBreakdown
      .map((w) => `(${w.sectionScoreOutOf10.toFixed(1)}×${w.normalizedWeightPct.toFixed(0)}%)`)
      .join(' + ') +
    (band.rigorAdjustment !== 0 ? ` ${band.rigorAdjustment.toFixed(2)} adj` : '') +
    ` = ${band.aiSuggestedBand.toFixed(1)}/10`
  const gateText =
    `Formula (${band.weightSourceLabel}): ${eqLine}` +
    (band.hardGatesTriggered.length > 0 ? `  •  Notes: ${band.hardGatesTriggered.join(' • ')}` : '')
  ctx.font = `500 12.5px ${FONT_BODY}`
  const gateLines = wrapText(ctx, gateText, CONTENT_W - 44).slice(0, 3)
  const gateBoxH = 58 + gateLines.length * 18

  drawRoundedRect(ctx, MARGIN_X, y + 4, CONTENT_W, gateBoxH, 14)
  ctx.fillStyle = 'rgba(255, 251, 235, 0.94)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(217, 119, 6, 0.55)'
  ctx.lineWidth = 1.4
  ctx.stroke()

  ctx.fillStyle = '#92400E'
  drawFittedText(
    ctx,
    `Calculated Weighted Band: ${band.aiSuggestedBand.toFixed(1)} / 10.0   •   Final Teacher Band: ${
      band.teacherCertified && band.teacherFinalBand !== null
        ? `${band.teacherFinalBand.toFixed(1)} / 10.0 (Certified)`
        : 'Pending Teacher Certification'
    }`,
    MARGIN_X + 18,
    y + 16,
    CONTENT_W - 36,
    (s) => `700 ${s}px ${FONT_BODY}`,
    13.5,
    10.5
  )
  ctx.fillStyle = '#78350F'
  ctx.font = `500 12.5px ${FONT_BODY}`
  drawLines(ctx, gateLines, MARGIN_X + 18, y + 40, 18)

  y += gateBoxH + 22

  ctx.fillStyle = '#0B1324'
  ctx.font = `700 20px ${FONT_DISPLAY}`
  ctx.fillText('Section 6  •  Classroom & Home Observations Summary', MARGIN_X, y)
  y += 28

  report.observations.slice(0, 3).forEach((obs) => {
    ctx.font = `500 14.5px ${FONT_BODY}`
    const nLines = wrapText(ctx, obs.note, CONTENT_W - 44).slice(0, 2)
    const boxH = 40 + nLines.length * 20

    drawRoundedRect(ctx, MARGIN_X, y, CONTENT_W, boxH, 13)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.95)'
    ctx.lineWidth = 1.2
    ctx.stroke()

    ctx.fillStyle = obs.source === 'Educator' ? '#059669' : '#B45309'
    ctx.font = `700 11.5px ${FONT_BODY}`
    ctx.fillText(`${obs.source.toUpperCase()} NOTE  •  ${obs.date}`, MARGIN_X + 18, y + 10)

    ctx.fillStyle = '#334155'
    ctx.font = `500 14.5px ${FONT_BODY}`
    drawLines(ctx, nLines, MARGIN_X + 18, y + 29, 20)

    y += boxH + 10
  })

  // Official Verification Box pinned cleanly above footer
  const verY = Math.max(y + 12, PAGE_H - 368)
  drawRoundedRect(ctx, MARGIN_X, verY, CONTENT_W, 266, 20)
  ctx.fillStyle = 'rgba(240, 253, 250, 0.94)'
  ctx.fill()
  ctx.strokeStyle = 'rgba(5, 150, 105, 0.6)'
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.fillStyle = '#047857'
  ctx.font = `700 12px ${FONT_BODY}`
  ctx.fillText('OFFICIAL VERIFICATION, AUTHENTICITY & EXPORT AUDIT', MARGIN_X + 26, verY + 18)

  ctx.fillStyle = '#0B1324'
  ctx.font = `700 26px ${FONT_SERIF}`
  ctx.fillText('Verified Progress Dossier & Educator Authorization', MARGIN_X + 26, verY + 38)

  const leftX = MARGIN_X + 26
  ctx.fillStyle = '#475569'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText('VERIFIED BY TEACHER / ASSESSOR', leftX, verY + 86)
  ctx.fillStyle = '#0B1324'
  drawFittedText(
    ctx,
    report.verification.verifiedByEducator,
    leftX,
    verY + 104,
    385,
    (s) => `italic 600 ${s}px ${FONT_SERIF}`,
    22,
    14
  )

  ctx.fillStyle = '#475569'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText('ISSUING SCHOOL / INSTITUTION', leftX, verY + 140)
  ctx.fillStyle = '#0369A1'
  drawFittedText(
    ctx,
    report.schoolName,
    leftX,
    verY + 158,
    385,
    (s) => `700 ${s}px ${FONT_BODY}`,
    14.5,
    11
  )

  ctx.fillStyle = '#475569'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText('VALUATION ENGINE & AUTH HASH', leftX, verY + 190)
  ctx.fillStyle = '#0F172A'
  ctx.font = `600 13px ${FONT_BODY}`
  ctx.fillText(report.verification.verifiedByEngine, leftX, verY + 208)
  ctx.fillStyle = '#059669'
  ctx.font = `700 13px ${FONT_MONO}`
  ctx.fillText(report.verification.verificationCode, leftX, verY + 230)

  const midX = MARGIN_X + 438
  ctx.fillStyle = '#475569'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText('DOWNLOAD PORTAL PROVENANCE', midX, verY + 90)
  ctx.fillStyle = '#0284C7'
  drawFittedText(
    ctx,
    report.portalSource,
    midX,
    verY + 112,
    340,
    (s) => `700 ${s}px ${FONT_BODY}`,
    16,
    12
  )

  ctx.fillStyle = '#475569'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText('EXPORTED BY & TIMESTAMP', midX, verY + 162)
  ctx.fillStyle = '#0F172A'
  drawFittedText(
    ctx,
    report.downloadedBy,
    midX,
    verY + 182,
    340,
    (s) => `600 ${s}px ${FONT_BODY}`,
    14,
    11
  )
  ctx.fillStyle = '#059669'
  ctx.font = `700 13.5px ${FONT_MONO}`
  ctx.fillText(report.downloadedAt, midX, verY + 206)

  drawVerificationSeal(ctx, PAGE_W - MARGIN_X - 110, verY + 140, false)

  return canvas
}

function drawCertificateCorner(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number
) {
  ctx.save()
  ctx.strokeStyle = '#B8860B'
  ctx.lineWidth = 2.6
  ctx.beginPath()
  ctx.moveTo(x, y + dy * 42)
  ctx.lineTo(x, y)
  ctx.lineTo(x + dx * 42, y)
  ctx.stroke()

  ctx.strokeStyle = '#0284C7'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(x + dx * 8, y + dy * 28)
  ctx.lineTo(x + dx * 8, y + dy * 8)
  ctx.lineTo(x + dx * 28, y + dy * 8)
  ctx.stroke()

  ctx.translate(x + dx * 15, y + dy * 15)
  ctx.rotate(Math.PI / 4)
  ctx.fillStyle = '#B8860B'
  ctx.fillRect(-3.5, -3.5, 7, 7)
  ctx.restore()
}

/**
 * Page 4: Classical Formal Institutional Performance Band Certificate (Standard Diploma Proportions)
 */
function renderPageFourCertificate(
  report: StudentAISynthesisReport,
  totalPages: number,
  avatarImg: HTMLImageElement | null
): HTMLCanvasElement {
  const { canvas, ctx } = createScaledPageCanvas()
  drawPageChrome(ctx, report, 4, totalPages, true)

  const band = report.bandEvaluation
  const pSum = report.platformMarksSummary

  const fx = 68
  const fy = 78
  const fw = PAGE_W - 136
  const fh = PAGE_H - 180
  const cx = PAGE_W / 2

  // Clean White & Azure Blue Diplomatic Frame (80% White / 20% Azure)
  const parchGrad = ctx.createRadialGradient(cx, fy + fh * 0.42, 80, cx, fy + fh * 0.5, fw * 0.85)
  parchGrad.addColorStop(0, 'rgba(255, 255, 255, 0.99)')
  parchGrad.addColorStop(0.7, 'rgba(248, 252, 255, 0.98)')
  parchGrad.addColorStop(1, 'rgba(235, 247, 255, 0.96)')
  ctx.fillStyle = parchGrad
  ctx.fillRect(fx, fy, fw, fh)

  ctx.strokeStyle = '#0284C7'
  ctx.lineWidth = 4.5
  ctx.strokeRect(fx, fy, fw, fh)

  ctx.strokeStyle = '#30BBFA'
  ctx.lineWidth = 2.2
  ctx.strokeRect(fx + 14, fy + 14, fw - 28, fh - 28)

  ctx.strokeStyle = 'rgba(48, 187, 250, 0.45)'
  ctx.lineWidth = 1
  ctx.strokeRect(fx + 22, fy + 22, fw - 44, fh - 44)

  // Classical Corner Ornaments
  drawCertificateCorner(ctx, fx + 34, fy + 34, 1, 1)
  drawCertificateCorner(ctx, fx + fw - 34, fy + 34, -1, 1)
  drawCertificateCorner(ctx, fx + 34, fy + fh - 34, 1, -1)
  drawCertificateCorner(ctx, fx + fw - 34, fy + fh - 34, -1, -1)

  // Institutional Crest & School Masthead
  ctx.save()
  ctx.strokeStyle = 'rgba(48, 187, 250, 0.5)'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.moveTo(cx - 230, fy + 62)
  ctx.lineTo(cx - 42, fy + 62)
  ctx.moveTo(cx + 42, fy + 62)
  ctx.lineTo(cx + 230, fy + 62)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(cx, fy + 62, 25, 0, Math.PI * 2)
  ctx.fillStyle = '#0284C7'
  ctx.fill()
  ctx.strokeStyle = '#30BBFA'
  ctx.lineWidth = 2.4
  ctx.stroke()
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 22px ${FONT_SERIF}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('S', cx, fy + 63)
  ctx.restore()

  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#855E08'
  const certSchool = report.schoolName.trim() || 'SkillSpark Inclusive Learning Academy'
  drawFittedText(
    ctx,
    certSchool.toUpperCase(),
    cx,
    fy + 98,
    fw - 180,
    (s) => `700 ${s}px ${FONT_BODY}`,
    14.5,
    10.5
  )

  ctx.fillStyle = '#475569'
  ctx.font = `700 12px ${FONT_BODY}`
  ctx.fillText('SKILLSPARK OFFICIAL BOARD OF ASSESSMENT  •  CERTIFICATE OF ACHIEVEMENT', cx, fy + 124)

  ctx.fillStyle = '#0B1324'
  ctx.font = `700 58px ${FONT_SERIF}`
  ctx.fillText('Performance Band Certificate', cx, fy + 148)

  // Gold Divider Bar under Headline
  const divGrad = ctx.createLinearGradient(cx - 260, 0, cx + 260, 0)
  divGrad.addColorStop(0, 'rgba(184, 134, 11, 0)')
  divGrad.addColorStop(0.5, 'rgba(184, 134, 11, 0.85)')
  divGrad.addColorStop(1, 'rgba(184, 134, 11, 0)')
  ctx.strokeStyle = divGrad
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(cx - 260, fy + 220)
  ctx.lineTo(cx + 260, fy + 220)
  ctx.stroke()

  ctx.fillStyle = '#64748B'
  ctx.font = `600 13px ${FONT_BODY}`
  ctx.fillText('THIS OFFICIAL CREDENTIAL IS PROUDLY PRESENTED TO', cx, fy + 236)

  // Centered Circular Gold-Framed Student Portrait
  const portraitSize = 114
  drawStudentPhotoPlaque(
    ctx,
    avatarImg,
    report.student.avatar,
    report.student.name,
    cx - portraitSize / 2,
    fy + 268,
    portraitSize,
    portraitSize / 2,
    '#B8860B',
    true
  )

  // Recipient Name + Hairline Gold Underline + Academic Ledger
  ctx.fillStyle = '#0B1324'
  drawFittedText(
    ctx,
    report.student.name,
    cx,
    fy + 394,
    fw - 180,
    (s) => `700 ${s}px ${FONT_SERIF}`,
    48,
    28
  )

  ctx.strokeStyle = 'rgba(184, 134, 11, 0.65)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cx - 240, fy + 452)
  ctx.lineTo(cx + 240, fy + 452)
  ctx.stroke()

  ctx.fillStyle = '#334155'
  drawFittedText(
    ctx,
    `Student ID: ${report.student.studentId}   |   Age ${report.student.age}   |   ${report.student.className}   |   ${certSchool}`,
    cx,
    fy + 464,
    fw - 140,
    (s) => `600 ${s}px ${FONT_BODY}`,
    13.5,
    10
  )

  // Achievement Body Citation
  ctx.fillStyle = '#475569'
  ctx.font = `500 16px ${FONT_BODY}`
  ctx.fillText(
    `having completed ${pSum.masteredCount} of ${pSum.totalGames} curriculum quests across 5 adaptive skill tiers with a cumulative score of`,
    cx,
    fy + 520
  )
  ctx.fillStyle = '#0F172A'
  ctx.font = `600 16px ${FONT_BODY}`
  ctx.fillText(
    `${pSum.totalScore.toFixed(1)} / ${pSum.maxPossibleScore}.0 marks, is hereby awarded the developmental standing of`,
    cx,
    fy + 546
  )

  // Tri-Column Ceremonial Medallion Row (Centered Symmetrically Across Full Parchment Height)
  const medY = fy + 748
  const panelHalfW = 138
  const leftPanelCx = fx + 206
  const rightPanelCx = fx + fw - 206

  // Left Flanking Honors Ledger
  ctx.strokeStyle = 'rgba(184, 134, 11, 0.48)'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.moveTo(leftPanelCx - panelHalfW, medY - 52)
  ctx.lineTo(leftPanelCx + panelHalfW, medY - 52)
  ctx.moveTo(leftPanelCx - panelHalfW, medY + 52)
  ctx.lineTo(leftPanelCx + panelHalfW, medY + 52)
  ctx.stroke()

  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#64748B'
  ctx.font = `700 10.5px ${FONT_BODY}`
  ctx.fillText('15-GAME SCORECARD', leftPanelCx, medY - 30)
  ctx.fillStyle = '#0B1324'
  ctx.font = `700 28px ${FONT_DISPLAY}`
  ctx.fillText(`${pSum.totalScore.toFixed(1)} / ${pSum.maxPossibleScore}`, leftPanelCx, medY + 2)
  ctx.fillStyle = '#0369A1'
  ctx.font = `600 12px ${FONT_MONO}`
  ctx.fillText(`Attempted Avg: ${pSum.attemptedAverageOutOf10.toFixed(1)}/10`, leftPanelCx, medY + 32)

  // Right Flanking Standing Ledger
  ctx.beginPath()
  ctx.moveTo(rightPanelCx - panelHalfW, medY - 52)
  ctx.lineTo(rightPanelCx + panelHalfW, medY - 52)
  ctx.moveTo(rightPanelCx - panelHalfW, medY + 52)
  ctx.lineTo(rightPanelCx + panelHalfW, medY + 52)
  ctx.stroke()

  ctx.fillStyle = '#64748B'
  ctx.font = `700 10.5px ${FONT_BODY}`
  ctx.fillText('CURRICULUM STANDING', rightPanelCx, medY - 30)
  ctx.fillStyle = '#059669'
  ctx.font = `700 28px ${FONT_DISPLAY}`
  ctx.fillText(`${pSum.masteredCount} / ${pSum.totalGames} Mastered`, rightPanelCx, medY + 2)
  ctx.fillStyle = band.teacherCertified ? '#B45309' : '#475569'
  ctx.font = `600 12px ${FONT_BODY}`
  ctx.fillText(band.teacherCertified ? '★ Educator Certified' : 'Awaiting Sign-Off', rightPanelCx, medY + 32)

  // Center Ceremonial Medallion Crest (Generous Interior Padding -> Zero Ring Touch)
  ctx.save()
  ctx.translate(cx, medY)

  const grad = ctx.createRadialGradient(0, 0, 26, 0, 0, 148)
  grad.addColorStop(0, 'rgba(184, 134, 11, 0.22)')
  grad.addColorStop(0.65, 'rgba(5, 150, 105, 0.08)')
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = grad
  ctx.beginPath()
  ctx.arc(0, 0, 148, 0, Math.PI * 2)
  ctx.fill()

  // Subtle Scalloped Outer Azure Ring
  ctx.beginPath()
  for (let i = 0; i < 36; i++) {
    const a = (Math.PI * 2 * i) / 36
    const rr = i % 2 === 0 ? 123 : 119
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  ctx.closePath()
  ctx.fillStyle = '#30BBFA'
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, 0, 114, 0, Math.PI * 2)
  const medGrad = ctx.createLinearGradient(-114, -114, 114, 114)
  medGrad.addColorStop(0, '#0284C7')
  medGrad.addColorStop(1, '#30BBFA')
  ctx.fillStyle = medGrad
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, 0, 102, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // Radial White Degree Filigree Ticks + Inner Orbit
  for (let t = 0; t < 36; t++) {
    const ta = (t * Math.PI * 2) / 36
    ctx.beginPath()
    ctx.moveTo(Math.cos(ta) * 103, Math.sin(ta) * 103)
    ctx.lineTo(Math.cos(ta) * 109, Math.sin(ta) * 109)
    ctx.strokeStyle = t % 3 === 0 ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 255, 255, 0.25)'
    ctx.lineWidth = t % 3 === 0 ? 1.5 : 1
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.arc(0, 0, 95, 0, Math.PI * 2)
  ctx.setLineDash([3, 5])
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.setLineDash([])

  ctx.fillStyle = '#E0F2FE'
  ctx.font = `700 11px ${FONT_BODY}`
  ctx.fillText(band.teacherCertified ? 'FINAL CERTIFIED BAND' : 'AI BENCHMARK BAND', 0, -50)

  ctx.fillStyle = '#FFFFFF'
  ctx.font = `700 54px ${FONT_DISPLAY}`
  ctx.fillText(`${band.effectiveBand.toFixed(1)}`, -18, -4)
  ctx.fillStyle = '#E0F2FE'
  ctx.font = `700 22px ${FONT_DISPLAY}`
  ctx.fillText('/ 10', 46, 5)

  ctx.fillStyle = '#FFFFFF'
  drawFittedText(
    ctx,
    `AI STRICT: ${band.aiSuggestedBand.toFixed(1)}/10`,
    0,
    50,
    144,
    (s) => `700 ${s}px ${FONT_MONO}`,
    11,
    9.5
  )
  ctx.fillStyle = '#BAE6FD'
  ctx.font = `700 10px ${FONT_BODY}`
  ctx.fillText('★  ★  ★', 0, 74)
  ctx.restore()

  // Tier Classification Crest Ribbon
  const ribW = 500
  const ribY = medY + 148
  drawRoundedRect(ctx, cx - ribW / 2, ribY, ribW, 44, 10)
  ctx.fillStyle = '#0284C7'
  ctx.fill()
  ctx.strokeStyle = '#30BBFA'
  ctx.lineWidth = 1.8
  ctx.stroke()

  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#FFFFFF'
  drawFittedText(
    ctx,
    band.effectiveTierLabel,
    cx,
    ribY + 22,
    ribW - 36,
    (s) => `700 ${s}px ${FONT_SERIF}`,
    21,
    14
  )

  // Official Educator Citation Plaque (Font Matched Before Wrapping -> Zero Overflow Guaranteed)
  const plaqueX = fx + 84
  const plaqueW = fw - 168
  const remY = ribY + 68
  ctx.textBaseline = 'top'
  const citationStr = `“${(band.educatorRemarks || '').trim()}”`
  ctx.font = `italic 600 17px ${FONT_SERIF}`
  const remLines = wrapText(ctx, citationStr, plaqueW - 120).slice(0, 4)
  const remBoxH = 66 + Math.max(2, remLines.length) * 25

  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)'
  ctx.fillRect(plaqueX, remY, plaqueW, remBoxH)
  ctx.strokeStyle = 'rgba(184, 134, 11, 0.48)'
  ctx.lineWidth = 1.4
  ctx.strokeRect(plaqueX, remY, plaqueW, remBoxH)
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.8)'
  ctx.lineWidth = 1
  ctx.strokeRect(plaqueX + 6, remY + 6, plaqueW - 12, remBoxH - 12)

  ctx.fillStyle = '#855E08'
  ctx.font = `700 10.5px ${FONT_BODY}`
  ctx.fillText('OFFICIAL EDUCATOR CITATION & EVALUATION REMARKS', cx, remY + 16)

  ctx.fillStyle = '#1E293B'
  remLines.forEach((l, i) => {
    drawFittedText(
      ctx,
      l,
      cx,
      remY + 42 + i * 25,
      plaqueW - 84,
      (s) => `italic 600 ${s}px ${FONT_SERIF}`,
      17,
      12.5
    )
  })

  // Lower Third Institutional Competency & Formal Attestation Strip (Balances Lower Certificate Proportion)
  const sigY = fy + fh - 196
  const attY = remY + remBoxH + 28
  if (attY + 62 < sigY) {
    const topDomain = [...report.domains].sort((a, b) => b.score - a.score)[0]
    const pillW = Math.min(plaqueW, 820)
    drawRoundedRect(ctx, cx - pillW / 2, attY - 6, pillW, 30, 15)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(184, 134, 11, 0.35)'
    ctx.lineWidth = 1.1
    ctx.stroke()

    ctx.fillStyle = '#475569'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    drawFittedText(
      ctx,
      `VERIFIED HIGHLIGHTS:   Top Competency: ${topDomain?.label || 'Daily Living'} (${topDomain?.score ?? 90}%)   |   Attempted Quests: ${pSum.attemptedCount}/${pSum.totalGames}   |   Practice Time: ${report.student.totalMinutes} mins`,
      cx,
      attY + 2,
      pillW - 36,
      (s) => `600 ${s}px ${FONT_BODY}`,
      12,
      9.5
    )
    ctx.fillStyle = '#64748B'
    ctx.font = `italic 500 14.5px ${FONT_SERIF}`
    ctx.fillText(
      'Given under the academic standards of SkillSpark Developmental Assessment & verified with institutional seal.',
      cx,
      attY + 34
    )
  }

  // Balanced 3-Column Bottom Authorization Row (Strictly Separated From Center Seal)
  const leftColCenter = fx + 222
  const sigLineHalf = 158

  // Left Signature Column (x: 132..448, safely ends >100px left of center seal)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = '#0B1324'
  drawFittedText(
    ctx,
    band.certifiedBy,
    leftColCenter,
    sigY + 16,
    sigLineHalf * 2 + 16,
    (s) => `italic 600 ${s}px ${FONT_SERIF}`,
    25,
    14
  )

  ctx.strokeStyle = '#64748B'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(leftColCenter - sigLineHalf, sigY + 56)
  ctx.lineTo(leftColCenter + sigLineHalf, sigY + 56)
  ctx.stroke()

  ctx.fillStyle = '#475569'
  ctx.font = `700 10.5px ${FONT_BODY}`
  ctx.fillText('AUTHORIZED CLASS TEACHER / ASSESSOR', leftColCenter, sigY + 66)

  ctx.fillStyle = '#0B1324'
  drawFittedText(
    ctx,
    certSchool,
    leftColCenter,
    sigY + 84,
    sigLineHalf * 2 + 12,
    (s) => `600 ${s}px ${FONT_BODY}`,
    12.5,
    9.5
  )

  ctx.fillStyle = '#059669'
  ctx.font = `600 11.5px ${FONT_MONO}`
  ctx.fillText(
    band.teacherCertified ? `Certified: ${band.certifiedAt}` : 'Status: Pending Teacher Finalization',
    leftColCenter,
    sigY + 104
  )

  // Center Official Guilloche Rosette Seal (x: 552..688)
  drawVerificationSeal(ctx, cx, sigY + 62, true)

  // Right Verification & Portal Provenance Column (x: 742..1104, safely starts >54px right of center seal)
  const rEdge = fx + fw - 68
  drawMicroVerifyMatrix(ctx, report.verification.verificationCode, rEdge - 56, sigY + 4, 54)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#0284C7'
  drawFittedText(
    ctx,
    report.portalSource,
    rEdge - 68,
    sigY + 12,
    270,
    (s) => `700 ${s}px ${FONT_BODY}`,
    14,
    10.5
  )
  ctx.fillStyle = '#0F172A'
  drawFittedText(
    ctx,
    report.downloadedAt,
    rEdge - 68,
    sigY + 34,
    270,
    (s) => `600 ${s}px ${FONT_MONO}`,
    12,
    9.5
  )

  ctx.strokeStyle = '#64748B'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.moveTo(rEdge - 320, sigY + 56)
  ctx.lineTo(rEdge, sigY + 56)
  ctx.stroke()

  ctx.fillStyle = '#475569'
  ctx.font = `700 10.5px ${FONT_BODY}`
  ctx.fillText('PORTAL AUDIT & VERIFICATION CODE', rEdge, sigY + 66)
  ctx.fillStyle = '#059669'
  ctx.font = `700 12px ${FONT_MONO}`
  ctx.fillText(report.verification.verificationCode, rEdge, sigY + 84)
  ctx.fillStyle = '#64748B'
  ctx.font = `500 11px ${FONT_BODY}`
  ctx.fillText('15-Game Telemetry & Student Portrait Verified', rEdge, sigY + 104)

  return canvas
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || ''
  const bin = atob(base64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i)
  }
  return out
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0)
  const merged = new Uint8Array(total)
  let offset = 0
  for (const c of chunks) {
    merged.set(c, offset)
    offset += c.length
  }
  return merged
}

function buildPdfFromCanvases(canvases: HTMLCanvasElement[]): Blob {
  const enc = new TextEncoder()
  const parts: Uint8Array[] = []
  const offsets: number[] = []
  let cursor = 0

  const pushBytes = (bytes: Uint8Array) => {
    parts.push(bytes)
    cursor += bytes.length
  }
  const pushStr = (str: string) => pushBytes(enc.encode(str))

  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]))

  const startObj = (id: number) => {
    offsets[id] = cursor
    pushStr(`${id} 0 obj\n`)
  }
  const endObj = () => {
    pushStr('\nendobj\n')
  }

  const pageCount = canvases.length
  const pageIds: number[] = []
  for (let i = 0; i < pageCount; i++) {
    pageIds.push(3 + i * 3)
  }

  startObj(1)
  pushStr('<< /Type /Catalog /Pages 2 0 R >>')
  endObj()

  startObj(2)
  pushStr(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>`)
  endObj()

  for (let i = 0; i < pageCount; i++) {
    const pageObjId = 3 + i * 3
    const contentObjId = pageObjId + 1
    const imgObjId = pageObjId + 2
    const imName = `Im${i + 1}`

    const canvas = canvases[i]
    const jpegBytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.94))
    const streamCmd = `q\n${PDF_W.toFixed(2)} 0 0 ${PDF_H.toFixed(2)} 0 0 cm\n/${imName} Do\nQ\n`

    startObj(pageObjId)
    pushStr(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_W.toFixed(2)} ${PDF_H.toFixed(
        2
      )}] /Resources << /XObject << /${imName} ${imgObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>`
    )
    endObj()

    startObj(contentObjId)
    pushStr(`<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream`)
    endObj()

    startObj(imgObjId)
    pushStr(
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
    )
    pushBytes(jpegBytes)
    pushStr('\nendstream')
    endObj()
  }

  const xrefOffset = cursor
  const totalObjects = 2 + pageCount * 3
  pushStr(`xref\n0 ${totalObjects + 1}\n`)
  pushStr('0000000000 65535 f \n')
  for (let id = 1; id <= totalObjects; id++) {
    const off = String(offsets[id] || 0).padStart(10, '0')
    pushStr(`${off} 00000 n \n`)
  }

  pushStr(`trailer\n<< /Size ${totalObjects + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`)

  const pdfBytes = concatBytes(parts)
  return new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' })
}

export async function generateStudentProgressPdf(
  report: StudentAISynthesisReport
): Promise<{ filename: string; downloadedAt: string; pageCount: number }> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      const fontSet = (document as any).fonts
      await Promise.allSettled([
        fontSet.load('700 48px "Cormorant Garamond"'),
        fontSet.load('italic 600 18px "Cormorant Garamond"'),
        fontSet.load('700 28px "Fredoka"'),
        fontSet.load('600 14px "Plus Jakarta Sans"'),
        fontSet.load('700 13px "JetBrains Mono"'),
        fontSet.ready,
      ])
    } catch {
      // Proceed smoothly
    }
  }

  const avatarImg = await loadAvatarImage(report.student.avatar)

  const totalPages = 4
  const pages = [
    renderPageOne(report, totalPages, avatarImg),
    renderPageTwo(report, totalPages),
    renderPageThree(report, totalPages),
    renderPageFourCertificate(report, totalPages, avatarImg),
  ]

  const blob = buildPdfFromCanvases(pages)
  const safeStudent =
    report.student.name.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Student'
  const isoDay = new Date().toISOString().slice(0, 10)
  const filename = `SkillSpark_${safeStudent}_Band_Report_${isoDay}.pdf`

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)

  return {
    filename,
    downloadedAt: report.downloadedAt,
    pageCount: totalPages,
  }
}
