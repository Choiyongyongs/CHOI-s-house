import { useEffect, useMemo, useState } from 'react'
import { X, Printer, Download, Sparkles, CheckSquare, Square, Wallet, CalendarDays, Luggage } from 'lucide-react'
import { CATEGORIES, formatMoney, getCurrency, won } from '../data'

const WEEK_KO = ['일', '월', '화', '수', '목', '금', '토']

const DAY_THEMES = [
  {
    headerBg: 'bg-[#e6f7f1]',
    headerText: 'text-[#0f766e]',
    border: 'border-[#bce8d8]',
    cardBg: 'bg-[#f7fdfb]',
    hexBg: '#f7fdfb',
    hexHeader: '#e6f7f1',
    hexBorder: '#bce8d8',
    hexAccent: '#0f766e',
    emoji: '🧳',
  },
  {
    headerBg: 'bg-[#fff1e6]',
    headerText: 'text-[#c2410c]',
    border: 'border-[#fcd5b5]',
    cardBg: 'bg-[#fffbf7]',
    hexBg: '#fffbf7',
    hexHeader: '#fff1e6',
    hexBorder: '#fcd5b5',
    hexAccent: '#c2410c',
    emoji: '🌴',
  },
  {
    headerBg: 'bg-[#fef9e3]',
    headerText: 'text-[#a16207]',
    border: 'border-[#f7e396]',
    cardBg: 'bg-[#fffef7]',
    hexBg: '#fffef7',
    hexHeader: '#fef9e3',
    hexBorder: '#f7e396',
    hexAccent: '#a16207',
    emoji: '☀️',
  },
  {
    headerBg: 'bg-[#eaf4ff]',
    headerText: 'text-[#1d4ed8]',
    border: 'border-[#bfdafa]',
    cardBg: 'bg-[#f8fbff]',
    hexBg: '#f8fbff',
    hexHeader: '#eaf4ff',
    hexBorder: '#bfdafa',
    hexAccent: '#1d4ed8',
    emoji: '⭐',
  },
  {
    headerBg: 'bg-[#f3eeff]',
    headerText: 'text-[#6d28d9]',
    border: 'border-[#d8c7fc]',
    cardBg: 'bg-[#faf8ff]',
    hexBg: '#faf8ff',
    hexHeader: '#f3eeff',
    hexBorder: '#d8c7fc',
    hexAccent: '#6d28d9',
    emoji: '✈️',
  },
]

function getDayDateInfo(startDate, dayNum) {
  if (!startDate) return { short: '', full: '' }
  const dt = new Date(`${startDate}T00:00:00`)
  if (isNaN(dt.getTime())) return { short: '', full: '' }
  dt.setDate(dt.getDate() + Number(dayNum || 1) - 1)
  const m = dt.getMonth() + 1
  const d = dt.getDate()
  const w = WEEK_KO[dt.getDay()]
  return {
    short: `${m}/${d} (${w})`,
    full: `${dt.getFullYear()}.${String(m).padStart(2, '0')}.${String(d).padStart(2, '0')}`,
  }
}

function timeToMin(t) {
  if (!t || typeof t !== 'string') return 9999
  const [h, m] = t.split(':').map((n) => parseInt(n, 10))
  return isNaN(h) ? 9999 : h * 60 + (isNaN(m) ? 0 : m)
}

function getItemAmount(item, mode) {
  if (mode === 'actual') {
    if (item.actualExpense !== undefined && item.actualExpense !== null && item.actualExpense !== '') {
      return Number(item.actualExpense) || 0
    }
    return 0
  }
  return Number(item.expense) || 0
}

function toKrwAmount(amount, currencyCode, exchangeRate) {
  const num = Number(amount) || 0
  if (!currencyCode || currencyCode === 'KRW') return Math.round(num)
  const rate = Number(exchangeRate) || getCurrency(currencyCode).rate || 1
  return Math.round(num * rate)
}

// ============================================================
// 고해상도 1장 PNG 이미지 내보내기 (HTML5 Canvas 직접 렌더링)
// Tailwind v4 oklch / 외부 웹폰트 CORS 문제 없이 모바일·PC 100% 동작
// ============================================================
function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 3) {
  if (!text) return []
  const chars = Array.from(String(text))
  const lines = []
  let current = ''
  for (const ch of chars) {
    if (ch === '\n') {
      lines.push(current)
      current = ''
      if (lines.length >= maxLines) break
      continue
    }
    const test = current + ch
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current)
      current = ch
      if (lines.length >= maxLines) {
        lines[lines.length - 1] = lines[lines.length - 1].slice(0, -1) + '…'
        current = ''
        break
      }
    } else {
      current = test
    }
  }
  if (current && lines.length < maxLines) lines.push(current)
  return lines
}

function exportPosterAsPng({
  tripTitle,
  subtitle,
  periodLabel,
  headcount,
  dayCount,
  startDate,
  tripCurrency,
  exchangeRate,
  expenseMode,
  daysData,
  expenseDays,
  grandTotalKrw,
  perPersonKrw,
  packingHighlights,
  tripPoints,
  checklistItems,
}) {
  const W = 1400
  const PAD = 48
  const CONTENT_W = W - PAD * 2
  const FONT = '"Pretendard Variable", Pretendard, "Malgun Gothic", "Apple SD Gothic Neo", sans-serif'

  // 높이 사전 계산을 위해 측정용 캔버스 생성
  const measureCanvas = document.createElement('canvas')
  const mctx = measureCanvas.getContext('2d')

  // 1) 헤더 높이
  const headerH = 165
  // 2) 상단 3개 카드 높이
  const topCardH = 175
  // 3) 일차별 타임라인 행/열 계산 (최대 5열)
  const dayCols = Math.min(Math.max(dayCount, 1), 5)
  const dayRows = Math.ceil(daysData.length / dayCols)
  const dayGap = 14
  const dayColW = (CONTENT_W - dayGap * (dayCols - 1)) / dayCols

  const dayRowHeights = []
  for (let r = 0; r < dayRows; r++) {
    const slice = daysData.slice(r * dayCols, (r + 1) * dayCols)
    let maxH = 150
    for (const d of slice) {
      let h = 66 // 헤더
      if (d.items.length === 0) {
        h += 40
      } else {
        mctx.font = `600 13px ${FONT}`
        for (const it of d.items) {
          const titleLines = wrapTextLines(mctx, it.title, dayColW - 76, 2)
          h += Math.max(24, titleLines.length * 18 + 8)
        }
      }
      if (h + 18 > maxH) maxH = h + 18
    }
    dayRowHeights.push(maxH)
  }
  const timelineTotalH = dayRowHeights.reduce((s, h) => s + h, 0) + Math.max(0, dayRows - 1) * 14

  // 4) 일차별 지출 내역 높이
  const expCols = Math.min(Math.max(expenseDays.length, 1), 3)
  const expRows = expenseDays.length > 0 ? Math.ceil(expenseDays.length / expCols) : 0
  const expGap = 16
  const expColW = (CONTENT_W - expGap * (expCols - 1)) / expCols
  const expRowHeights = []
  for (let r = 0; r < expRows; r++) {
    const slice = expenseDays.slice(r * expCols, (r + 1) * expCols)
    let maxH = 160
    for (const ed of slice) {
      const linesCount = Math.min(ed.items.length, 10)
      const h = 58 + linesCount * 22 + 96
      if (h > maxH) maxH = h
    }
    expRowHeights.push(maxH)
  }
  const expSectionH =
    expenseDays.length > 0
      ? 48 + expRowHeights.reduce((s, h) => s + h, 0) + Math.max(0, expRows - 1) * 14 + 54
      : 0

  // 5) 예약 & 메모 체크리스트 높이
  const chkCols = 3
  const chkVisible = checklistItems.slice(0, 9)
  const chkRows = chkVisible.length > 0 ? Math.ceil(chkVisible.length / chkCols) : 0
  const chkGap = 14
  const chkColW = (CONTENT_W - chkGap * (chkCols - 1)) / chkCols
  const chkCardH = 98
  const chkSectionH = chkVisible.length > 0 ? 48 + chkRows * chkCardH + Math.max(0, chkRows - 1) * 12 : 0

  const totalH =
    PAD +
    headerH +
    22 +
    topCardH +
    24 +
    timelineTotalH +
    (expSectionH > 0 ? 28 + expSectionH : 0) +
    (chkSectionH > 0 ? 28 + chkSectionH : 0) +
    PAD

  const scale = 1.5
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(W * scale)
  canvas.height = Math.round(totalH * scale)
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)

  // 배경 크림 페이퍼
  ctx.fillStyle = '#fffdf9'
  ctx.fillRect(0, 0, W, totalH)

  // 외곽 장식 테두리
  drawRoundedRect(ctx, 18, 18, W - 36, totalH - 36, 28)
  ctx.strokeStyle = '#e7e2d8'
  ctx.lineWidth = 2
  ctx.stroke()

  let curY = PAD

  // ---- 1. 상단 배너 ----
  const bannerGrad = ctx.createLinearGradient(PAD, curY, PAD + CONTENT_W, curY + headerH)
  bannerGrad.addColorStop(0, '#e6f6ff')
  bannerGrad.addColorStop(0.5, '#fffcf5')
  bannerGrad.addColorStop(1, '#fff0e5')
  drawRoundedRect(ctx, PAD, curY, CONTENT_W, headerH, 24)
  ctx.fillStyle = bannerGrad
  ctx.fill()
  ctx.strokeStyle = '#dbeafe'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // 좌/우 장식 이모지
  ctx.font = `44px ${FONT}`
  ctx.textAlign = 'left'
  ctx.fillText('🌴', PAD + 30, curY + 72)
  ctx.font = `28px ${FONT}`
  ctx.fillText('☀️', PAD + 88, curY + 52)
  ctx.textAlign = 'right'
  ctx.font = `44px ${FONT}`
  ctx.fillText('✈️', PAD + CONTENT_W - 32, curY + 72)
  ctx.font = `30px ${FONT}`
  ctx.fillText('🧳', PAD + CONTENT_W - 92, curY + 95)

  // 메인 타이틀
  ctx.textAlign = 'center'
  ctx.font = `900 44px ${FONT}`
  ctx.fillStyle = '#1e293b'
  ctx.fillText(`${tripTitle} 계획`, W / 2, curY + 68)

  // 서브타이틀
  ctx.font = `700 16px ${FONT}`
  ctx.fillStyle = '#475569'
  ctx.fillText(subtitle, W / 2, curY + 104)

  // 기간 · 인원 뱃지
  const pillText = `${periodLabel}  ·  ${headcount}명  ·  ${
    expenseMode === 'actual' ? '실제 지출 기준' : '예상 경비 기준'
  }`
  ctx.font = `800 14px ${FONT}`
  const pillW = ctx.measureText(pillText).width + 36
  drawRoundedRect(ctx, W / 2 - pillW / 2, curY + 120, pillW, 30, 15)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = '#334155'
  ctx.fillText(pillText, W / 2, curY + 140)

  curY += headerH + 22

  // ---- 2. 상단 3개 파스텔 정보 카드 ----
  const topGap = 16
  const topColW = (CONTENT_W - topGap * 2) / 3
  const topBoxes = [
    {
      title: '✨ 여행 한눈에 보기',
      bg: '#f2fbf7',
      pill: '#10b981',
      border: '#bbf7d0',
      lines: [
        `📅 기간: ${periodLabel}`,
        `👥 인원: 총 ${headcount}명`,
        `💰 총 ${expenseMode === 'actual' ? '실제' : '예상'}경비: ${won(grandTotalKrw)}`,
        `👤 1인당 약 ${won(perPersonKrw)}`,
        ...(tripCurrency !== 'KRW'
          ? [`💱 적용 환율: 1 ${tripCurrency} ≈ ${exchangeRate}원`]
          : []),
      ],
    },
    {
      title: '🎒 필수 준비물 요약',
      bg: '#f0f7ff',
      pill: '#3b82f6',
      border: '#bfdbfe',
      lines:
        packingHighlights.length > 0
          ? packingHighlights.slice(0, 5).map((p) => `${p.checked ? '☑' : '☐'} ${p.name}`)
          : ['체크리스트에 준비물을 등록해 보세요.'],
    },
    {
      title: '💖 여행 포인트',
      bg: '#fff3f5',
      pill: '#f43f5e',
      border: '#fecdd3',
      lines: tripPoints.slice(0, 5).map((pt) => `☑ ${pt}`),
    },
  ]

  topBoxes.forEach((box, i) => {
    const bx = PAD + i * (topColW + topGap)
    drawRoundedRect(ctx, bx, curY, topColW, topCardH, 18)
    ctx.fillStyle = box.bg
    ctx.fill()
    ctx.strokeStyle = box.border
    ctx.lineWidth = 1.5
    ctx.stroke()

    // 헤더 필
    drawRoundedRect(ctx, bx + 14, curY + 12, topColW - 28, 30, 15)
    ctx.fillStyle = box.pill
    ctx.fill()
    ctx.textAlign = 'center'
    ctx.font = `800 14px ${FONT}`
    ctx.fillStyle = '#ffffff'
    ctx.fillText(box.title, bx + topColW / 2, curY + 32)

    ctx.textAlign = 'left'
    ctx.font = `600 13.5px ${FONT}`
    ctx.fillStyle = '#334155'
    box.lines.forEach((ln, idx) => {
      const clipped = wrapTextLines(ctx, ln, topColW - 32, 1)[0] || ''
      ctx.fillText(clipped, bx + 16, curY + 66 + idx * 21)
    })
  })

  curY += topCardH + 24

  // ---- 3. 일차별 타임라인 컬럼 ----
  for (let r = 0; r < dayRows; r++) {
    const rowH = dayRowHeights[r]
    const slice = daysData.slice(r * dayCols, (r + 1) * dayCols)
    slice.forEach((d, cIdx) => {
      const theme = DAY_THEMES[(d.day - 1) % DAY_THEMES.length]
      const x = PAD + cIdx * (dayColW + dayGap)

      drawRoundedRect(ctx, x, curY, dayColW, rowH, 18)
      ctx.fillStyle = theme.hexBg
      ctx.fill()
      ctx.strokeStyle = theme.hexBorder
      ctx.lineWidth = 1.5
      ctx.stroke()

      // 일차 헤더
      drawRoundedRect(ctx, x + 8, curY + 8, dayColW - 16, 46, 12)
      ctx.fillStyle = theme.hexHeader
      ctx.fill()

      ctx.textAlign = 'center'
      ctx.font = `900 17px ${FONT}`
      ctx.fillStyle = theme.hexAccent
      ctx.fillText(`${theme.emoji} ${d.day}일차`, x + dayColW / 2, curY + 29)
      ctx.font = `700 12px ${FONT}`
      ctx.fillStyle = '#64748b'
      ctx.fillText(d.dateShort || '', x + dayColW / 2, curY + 47)

      // 일정 목록
      let iy = curY + 74
      ctx.textAlign = 'left'
      if (d.items.length === 0) {
        ctx.font = `600 12px ${FONT}`
        ctx.fillStyle = '#94a3b8'
        ctx.fillText('등록된 일정 없음', x + 16, iy)
      } else {
        for (const it of d.items) {
          ctx.font = `800 12.5px ${FONT}`
          ctx.fillStyle = theme.hexAccent
          ctx.fillText(it.time || '--:--', x + 12, iy)

          ctx.font = `600 13px ${FONT}`
          ctx.fillStyle = '#1e293b'
          const lines = wrapTextLines(ctx, it.title, dayColW - 76, 2)
          lines.forEach((ln, lIdx) => {
            ctx.fillText(ln, x + 62, iy + lIdx * 18)
          })
          iy += Math.max(24, lines.length * 18 + 8)
        }
      }
    })
    curY += rowH + 14
  }

  // ---- 4. 각 일차별 지출 내역 ----
  if (expenseDays.length > 0) {
    curY += 14
    ctx.textAlign = 'left'
    ctx.font = `900 20px ${FONT}`
    ctx.fillStyle = '#1e293b'
    ctx.fillText(
      `💼 각 일차별 지출 내역 (${expenseMode === 'actual' ? '실제 지출 기준' : '예상 지출 기준'})`,
      PAD,
      curY + 24
    )
    curY += 42

    for (let r = 0; r < expRows; r++) {
      const rowH = expRowHeights[r]
      const slice = expenseDays.slice(r * expCols, (r + 1) * expCols)
      slice.forEach((ed, cIdx) => {
        const theme = DAY_THEMES[(ed.day - 1) % DAY_THEMES.length]
        const x = PAD + cIdx * (expColW + expGap)

        drawRoundedRect(ctx, x, curY, expColW, rowH, 16)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.strokeStyle = theme.hexBorder
        ctx.lineWidth = 1.5
        ctx.stroke()

        // 일차 타이틀 바
        drawRoundedRect(ctx, x + 10, curY + 10, expColW - 20, 32, 10)
        ctx.fillStyle = theme.hexHeader
        ctx.fill()
        ctx.textAlign = 'center'
        ctx.font = `800 14px ${FONT}`
        ctx.fillStyle = theme.hexAccent
        ctx.fillText(`${ed.day}일차 ${ed.dateShort ? `(${ed.dateShort})` : ''}`, x + expColW / 2, curY + 31)

        // 항목 리스트
        let ey = curY + 62
        for (const it of ed.items.slice(0, 10)) {
          ctx.textAlign = 'left'
          ctx.font = `600 12.5px ${FONT}`
          ctx.fillStyle = '#334155'
          const shortTitle = wrapTextLines(ctx, `• ${it.title}`, expColW - 125, 1)[0] || ''
          ctx.fillText(shortTitle, x + 14, ey)

          ctx.textAlign = 'right'
          ctx.font = `700 12.5px ${FONT}`
          ctx.fillStyle = '#0f172a'
          ctx.fillText(formatMoney(it.amount, it.currency), x + expColW - 14, ey)
          ey += 22
        }

        // 하단 합계
        const footerY = curY + rowH - 80
        ctx.strokeStyle = '#e2e8f0'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(x + 14, footerY)
        ctx.lineTo(x + expColW - 14, footerY)
        ctx.stroke()

        let sumY = footerY + 20
        if (ed.foreignList.length > 0) {
          ctx.textAlign = 'left'
          ctx.font = `700 12px ${FONT}`
          ctx.fillStyle = '#64748b'
          ctx.fillText('외화 합계', x + 14, sumY)
          ctx.textAlign = 'right'
          ctx.fillStyle = '#be123c'
          const fStr = ed.foreignList.map((f) => formatMoney(f.amount, f.code)).join(' + ')
          ctx.fillText(fStr, x + expColW - 14, sumY)
          sumY += 18
        }
        if (ed.krwDirect > 0) {
          ctx.textAlign = 'left'
          ctx.font = `700 12px ${FONT}`
          ctx.fillStyle = '#64748b'
          ctx.fillText('한국 돈(KRW)', x + 14, sumY)
          ctx.textAlign = 'right'
          ctx.fillStyle = '#334155'
          ctx.fillText(won(ed.krwDirect), x + expColW - 14, sumY)
        }

        // 총 한국 돈 하이라이트 바
        drawRoundedRect(ctx, x + 10, curY + rowH - 36, expColW - 20, 26, 8)
        ctx.fillStyle = theme.hexHeader
        ctx.fill()
        ctx.textAlign = 'center'
        ctx.font = `900 13px ${FONT}`
        ctx.fillStyle = theme.hexAccent
        ctx.fillText(`${ed.day}일차 총 한국 돈: ${won(ed.totalKrw)}`, x + expColW / 2, curY + rowH - 18)
      })
      curY += rowH + 14
    }

    // 전체 지출 합계 바
    drawRoundedRect(ctx, PAD, curY, CONTENT_W, 40, 12)
    ctx.fillStyle = '#eef2ff'
    ctx.fill()
    ctx.strokeStyle = '#c7d2fe'
    ctx.lineWidth = 1.5
    ctx.stroke()
    ctx.textAlign = 'center'
    ctx.font = `900 16px ${FONT}`
    ctx.fillStyle = '#312e81'
    ctx.fillText(
      `전체 총 ${expenseMode === 'actual' ? '실제' : '예상'} 경비: ${won(grandTotalKrw)}  (1인당 약 ${won(
        perPersonKrw
      )})`,
      W / 2,
      curY + 26
    )
    curY += 54
  }

  // ---- 5. 예약 & 메모 체크리스트 ----
  if (chkVisible.length > 0) {
    curY += 14
    ctx.textAlign = 'left'
    ctx.font = `900 20px ${FONT}`
    ctx.fillStyle = '#1e293b'
    ctx.fillText('📋 예약 & 메모 체크리스트', PAD, curY + 24)
    curY += 42

    for (let r = 0; r < chkRows; r++) {
      const slice = chkVisible.slice(r * chkCols, (r + 1) * chkCols)
      slice.forEach((chk, cIdx) => {
        const x = PAD + cIdx * (chkColW + chkGap)
        drawRoundedRect(ctx, x, curY, chkColW, chkCardH, 14)
        ctx.fillStyle = '#ffffff'
        ctx.fill()
        ctx.strokeStyle = '#e2e8f0'
        ctx.lineWidth = 1.2
        ctx.stroke()

        ctx.textAlign = 'left'
        ctx.font = `800 13.5px ${FONT}`
        ctx.fillStyle = '#0f172a'
        const titleStr = wrapTextLines(ctx, `☐ [${chk.day}일차] ${chk.title}`, chkColW - 24, 1)[0] || ''
        ctx.fillText(titleStr, x + 12, curY + 26)

        ctx.font = `500 12px ${FONT}`
        ctx.fillStyle = '#475569'
        const memoLines = wrapTextLines(ctx, chk.memo, chkColW - 24, 3)
        memoLines.forEach((ln, lIdx) => {
          ctx.fillText(ln, x + 14, curY + 48 + lIdx * 17)
        })
      })
      curY += chkCardH + 12
    }
  }

  const link = document.createElement('a')
  link.download = `${tripTitle.replace(/[\\/:*?"<>|]/g, '_')}_한장요약본.png`
  link.href = canvas.toDataURL('image/png')
  link.click()
}

export default function TripSummaryModal({
  open,
  onClose,
  trip,
  dayCount = 1,
  startDate = '',
  headcount = 1,
}) {
  const [expenseMode, setExpenseMode] = useState('expected') // 'expected' | 'actual'
  const [showTimelineMemo, setShowTimelineMemo] = useState(false)
  const [customSubtitle, setCustomSubtitle] = useState('')
  const [savingPng, setSavingPng] = useState(false)

  useEffect(() => {
    if (!open) return
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  const items = trip?.items || []
  const packingList = trip?.packingList || []
  const tripCurrency = trip?.currency || 'KRW'
  const exchangeRate = Number(trip?.exchangeRate) || getCurrency(tripCurrency).rate || 1
  const tripTitle = trip?.title || '나의 여행'

  const defaultSubtitle = `행복한 추억 가득한 ${tripTitle}, 우리 함께 떠나요! ✈️🌴`
  const subtitle = customSubtitle.trim() || defaultSubtitle

  const periodLabel = useMemo(() => {
    const nights = Math.max(0, dayCount - 1)
    const duration = nights > 0 ? `${nights}박 ${dayCount}일` : '당일치기'
    if (!startDate) return duration
    const first = getDayDateInfo(startDate, 1)
    const last = getDayDateInfo(startDate, dayCount)
    if (!first.full) return duration
    return `${duration} (${first.full} ~ ${last.full})`
  }, [startDate, dayCount])

  // 일차별 정식 일정 데이터
  const daysData = useMemo(() => {
    return Array.from({ length: dayCount }, (_, idx) => {
      const d = idx + 1
      const dayItems = items
        .filter((i) => Number(i.day) === d && !i.isAlternative && !i.isSkipped)
        .sort((a, b) => timeToMin(a.time) - timeToMin(b.time))
      const dateInfo = getDayDateInfo(startDate, d)
      return {
        day: d,
        dateShort: dateInfo.short,
        items: dayItems,
      }
    })
  }, [items, dayCount, startDate])

  // 일차별 지출 내역 집계
  const { expenseDays, grandTotalKrw, perPersonKrw } = useMemo(() => {
    let totalKrwAll = 0
    const list = []

    daysData.forEach((d) => {
      const expItems = []
      const foreignMap = new Map()
      let krwDirect = 0
      let dayKrwTotal = 0

      d.items.forEach((it) => {
        const amt = getItemAmount(it, expenseMode)
        if (amt <= 0) return
        const cur = it.currency || tripCurrency || 'KRW'
        const krwVal = toKrwAmount(amt, cur, exchangeRate)
        expItems.push({ id: it.id, title: it.title, amount: amt, currency: cur, krwVal })
        dayKrwTotal += krwVal
        if (cur === 'KRW') {
          krwDirect += Math.round(amt)
        } else {
          foreignMap.set(cur, (foreignMap.get(cur) || 0) + amt)
        }
      })

      if (expItems.length > 0) {
        totalKrwAll += dayKrwTotal
        list.push({
          day: d.day,
          dateShort: d.dateShort,
          items: expItems,
          foreignList: Array.from(foreignMap.entries()).map(([code, amount]) => ({
            code,
            amount,
            krw: toKrwAmount(amount, code, exchangeRate),
          })),
          krwDirect,
          totalKrw: dayKrwTotal,
        })
      }
    })

    const safeHead = Math.max(1, Number(headcount) || 1)
    return {
      expenseDays: list,
      grandTotalKrw: totalKrwAll,
      perPersonKrw: Math.round(totalKrwAll / safeHead),
    }
  }, [daysData, expenseMode, tripCurrency, exchangeRate, headcount])

  // 필수 준비물 요약 (필수 카테고리 우선 + 미체크 우선)
  const packingHighlights = useMemo(() => {
    const sorted = [...packingList].sort((a, b) => {
      const aEss = a.category === '필수' ? 0 : 1
      const bEss = b.category === '필수' ? 0 : 1
      if (aEss !== bEss) return aEss - bEss
      return Number(Boolean(a.checked)) - Number(Boolean(b.checked))
    })
    return sorted.slice(0, 6)
  }, [packingList])

  // 여행 포인트 자동 생성 (카테고리 분포 기반)
  const tripPoints = useMemo(() => {
    const activeMain = items.filter((i) => !i.isAlternative && !i.isSkipped)
    const counts = {}
    activeMain.forEach((i) => {
      const k = i.category || 'etc'
      counts[k] = (counts[k] || 0) + 1
    })
    const points = []
    if (counts.sightseeing) points.push(`관광 · 핵심 명소 투어 (${counts.sightseeing}곳)`)
    if (counts.food) points.push(`현지 맛집 · 카페 탐방 (${counts.food}곳)`)
    if (counts.hotel) points.push(`숙소 · 여유로운 휴식 (${counts.hotel}건)`)
    if (counts.shopping) points.push(`쇼핑 · 기념품 투어 (${counts.shopping}곳)`)
    if (counts.transport) points.push(`항공 · 교통 이동 일정 (${counts.transport}건)`)
    if (points.length === 0) points.push('일정 여유롭게 즐기며 추억 만들기')
    return points
  }, [items])

  // 예약 & 메모 체크리스트 (메모나 링크가 등록된 정식 일정)
  const checklistItems = useMemo(() => {
    return daysData.flatMap((d) =>
      d.items
        .filter((it) => {
          const hasMemo = Boolean((it.memo || it.note || '').trim())
          const hasLinks = Array.isArray(it.links) && it.links.some((l) => l?.url?.trim())
          return hasMemo || hasLinks
        })
        .map((it) => ({
          id: it.id,
          day: d.day,
          title: it.title,
          category: it.category,
          memo: (it.memo || it.note || '').trim() || '참고 링크 확인',
        }))
    )
  }, [daysData])

  if (!open || !trip) return null

  const handleSavePng = () => {
    setSavingPng(true)
    try {
      exportPosterAsPng({
        tripTitle,
        subtitle,
        periodLabel,
        headcount,
        dayCount,
        startDate,
        tripCurrency,
        exchangeRate,
        expenseMode,
        daysData,
        expenseDays,
        grandTotalKrw,
        perPersonKrw,
        packingHighlights,
        tripPoints,
        checklistItems,
      })
    } finally {
      setTimeout(() => setSavingPng(false), 300)
    }
  }

  const dayGridColsClass =
    dayCount <= 2
      ? 'sm:grid-cols-2'
      : dayCount === 3
      ? 'sm:grid-cols-2 md:grid-cols-3'
      : dayCount === 4
      ? 'sm:grid-cols-2 lg:grid-cols-4'
      : 'sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5'

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-900/65 backdrop-blur-xs overflow-y-auto print:static print:bg-white print:overflow-visible"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="여행 한 장 요약본"
    >
      {/* 상단 컨트롤 바 (인쇄 시 자동 숨김) */}
      <div
        className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 bg-slate-900/95 px-4 py-3 text-white shadow-md backdrop-blur print:hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-4.5 w-4.5 text-amber-400" />
          <span className="text-sm font-black">여행 한 장 요약본</span>
          <span className="hidden sm:inline text-[11px] text-slate-400">
            · 이미지 저장 또는 인쇄(PDF)로 보관해 보세요
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* 예상/실제 전환 */}
          <div className="inline-flex rounded-xl bg-slate-800 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setExpenseMode('expected')}
              className={`rounded-lg px-2.5 py-1 transition ${
                expenseMode === 'expected' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              예상 지출
            </button>
            <button
              type="button"
              onClick={() => setExpenseMode('actual')}
              className={`rounded-lg px-2.5 py-1 transition ${
                expenseMode === 'actual' ? 'bg-indigo-500 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              실제 지출
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowTimelineMemo((v) => !v)}
            className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
              showTimelineMemo
                ? 'bg-amber-400 text-slate-950'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
          >
            일정 메모 {showTimelineMemo ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={handleSavePng}
            disabled={savingPng}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 px-3 py-1.5 text-xs font-black text-white shadow-xs transition active:scale-95"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{savingPng ? '저장 중...' : '이미지로 저장'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 px-3 py-1.5 text-xs font-black text-white shadow-xs transition active:scale-95"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>인쇄 / PDF</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-8 w-8 place-items-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 한 장 요약본 본문 (포스터 종이 영역) */}
      <div
        className="mx-auto w-full max-w-[1040px] p-3 sm:p-6 print:max-w-none print:p-0"
        onClick={(e) => e.stopPropagation()}
      >
        <article
          id="trip-summary-sheet"
          className="rounded-3xl bg-[#fffdf9] p-4 sm:p-7 shadow-2xl ring-2 ring-[#ebe5d8] space-y-5 print:rounded-none print:shadow-none print:ring-0 print:p-4"
        >
          {/* 1. 상단 일러스트 배너 */}
          <header className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#e6f6ff] via-[#fffdf6] to-[#fff0e5] px-4 py-5 sm:px-8 sm:py-6 text-center ring-1 ring-sky-200/70">
            <span className="pointer-events-none absolute left-4 top-3 text-2xl sm:text-4xl select-none opacity-90">
              🌴
            </span>
            <span className="pointer-events-none absolute left-12 sm:left-16 top-2 text-lg sm:text-2xl select-none">
              ☀️
            </span>
            <span className="pointer-events-none absolute right-4 top-3 text-2xl sm:text-4xl select-none opacity-90">
              ✈️
            </span>
            <span className="pointer-events-none absolute right-12 sm:right-16 bottom-2 text-lg sm:text-2xl select-none">
              🧳
            </span>

            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-800">
              <span>{tripTitle} </span>
              <span className="text-rose-500">계획</span>
            </h1>

            <div className="mt-2 flex justify-center">
              <input
                type="text"
                value={customSubtitle}
                onChange={(e) => setCustomSubtitle(e.target.value)}
                placeholder={defaultSubtitle}
                className="w-full max-w-lg bg-transparent text-center text-xs sm:text-sm font-bold text-slate-600 placeholder:text-slate-600 focus:outline-none focus:bg-white/70 rounded-lg px-2 py-0.5 print:placeholder:text-slate-600"
              />
            </div>

            <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-white/90 px-4 py-1 text-[11px] sm:text-xs font-extrabold text-slate-700 ring-1 ring-slate-200/90 shadow-2xs">
              <span className="inline-flex items-center gap-1">
                <CalendarDays className="h-3.5 w-3.5 text-indigo-500" />
                {periodLabel}
              </span>
              <span className="text-slate-300">|</span>
              <span>총 {headcount}명</span>
              <span className="text-slate-300">|</span>
              <span className="text-indigo-600">
                {expenseMode === 'actual' ? '실제 지출 기준' : '예상 경비 기준'}
              </span>
            </div>
          </header>

          {/* 2. 상단 3개 파스텔 요약 카드 */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* 카드 1: 여행 한눈에 보기 */}
            <div className="rounded-2xl bg-[#f2fbf7] p-3.5 ring-1 ring-emerald-200/80 space-y-2.5">
              <div className="rounded-full bg-emerald-500 px-3 py-1 text-center text-xs font-black text-white shadow-2xs">
                ✨ 여행 한눈에 보기
              </div>
              <ul className="space-y-1.5 text-xs font-semibold text-slate-700">
                <li className="flex justify-between gap-2">
                  <span className="text-slate-500">일정 수</span>
                  <span className="font-extrabold text-slate-900">
                    총 {daysData.reduce((s, d) => s + d.items.length, 0)}개 일정
                  </span>
                </li>
                <li className="flex justify-between gap-2">
                  <span className="text-slate-500">
                    총 {expenseMode === 'actual' ? '실제' : '예상'} 경비
                  </span>
                  <span className="font-black text-emerald-700 tabular-nums">{won(grandTotalKrw)}</span>
                </li>
                <li className="flex justify-between gap-2">
                  <span className="text-slate-500">1인당 예상</span>
                  <span className="font-extrabold text-slate-900 tabular-nums">{won(perPersonKrw)}</span>
                </li>
                {tripCurrency !== 'KRW' && (
                  <li className="flex justify-between gap-2">
                    <span className="text-slate-500">적용 환율</span>
                    <span className="font-bold text-slate-700 tabular-nums">
                      1 {tripCurrency} ≈ {exchangeRate}원
                    </span>
                  </li>
                )}
              </ul>
            </div>

            {/* 카드 2: 필수 준비물 요약 */}
            <div className="rounded-2xl bg-[#f0f7ff] p-3.5 ring-1 ring-sky-200/80 space-y-2.5">
              <div className="rounded-full bg-sky-500 px-3 py-1 text-center text-xs font-black text-white shadow-2xs flex items-center justify-center gap-1">
                <Luggage className="h-3.5 w-3.5" />
                <span>필수 준비물 요약</span>
              </div>
              {packingHighlights.length > 0 ? (
                <ul className="grid grid-cols-2 gap-x-2 gap-y-1 text-xs font-semibold text-slate-700">
                  {packingHighlights.map((p) => (
                    <li key={p.id} className="flex items-center gap-1 min-w-0">
                      {p.checked ? (
                        <CheckSquare className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                      ) : (
                        <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      )}
                      <span className={`truncate ${p.checked ? 'line-through text-slate-400' : ''}`}>
                        {p.name}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400 text-center py-3">
                  체크리스트에 준비물을 등록해 보세요.
                </p>
              )}
            </div>

            {/* 카드 3: 여행 포인트 */}
            <div className="rounded-2xl bg-[#fff3f5] p-3.5 ring-1 ring-rose-200/80 space-y-2.5">
              <div className="rounded-full bg-rose-500 px-3 py-1 text-center text-xs font-black text-white shadow-2xs">
                💖 여행 포인트
              </div>
              <ul className="space-y-1.5 text-xs font-semibold text-slate-700">
                {tripPoints.map((pt, idx) => (
                  <li key={idx} className="flex items-start gap-1.5">
                    <span className="text-rose-500 font-black">✓</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* 3. 일차별 타임라인 컬럼 그리드 (1일차 ~ N일차) */}
          <section className="space-y-2">
            <div className={`grid grid-cols-1 gap-2.5 ${dayGridColsClass} print:grid-cols-5`}>
              {daysData.map((d) => {
                const theme = DAY_THEMES[(d.day - 1) % DAY_THEMES.length]
                return (
                  <div
                    key={d.day}
                    className={`flex flex-col rounded-2xl border ${theme.border} ${theme.cardBg} overflow-hidden`}
                  >
                    <div className={`${theme.headerBg} px-3 py-2 text-center border-b ${theme.border}`}>
                      <p className={`text-sm font-black ${theme.headerText}`}>
                        {theme.emoji} {d.day}일차
                      </p>
                      {d.dateShort && (
                        <p className="text-[11px] font-bold text-slate-500">{d.dateShort}</p>
                      )}
                    </div>

                    <div className="flex-1 p-2.5 space-y-2">
                      {d.items.length === 0 ? (
                        <p className="py-6 text-center text-[11px] font-semibold text-slate-400">
                          일정 없음
                        </p>
                      ) : (
                        d.items.map((it) => (
                          <div key={it.id} className="flex items-start gap-1.5 text-[11.5px] leading-snug">
                            <span className={`shrink-0 font-black tabular-nums ${theme.headerText}`}>
                              {it.time || '--:--'}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-slate-800 break-words">{it.title}</p>
                              {showTimelineMemo && (it.memo || it.note) && (
                                <p className="mt-0.5 text-[10px] text-slate-500 line-clamp-2">
                                  {it.memo || it.note}
                                </p>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {/* 4. 각 일차별 지출 내역 */}
          {expenseDays.length > 0 && (
            <section className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-sm sm:text-base font-black text-slate-800">
                  <Wallet className="h-4 w-4 text-amber-600" />
                  <span>각 일차별 지출 내역</span>
                </h2>
                <span className="text-[11px] font-bold text-slate-500">
                  총 {won(grandTotalKrw)} · 1인당 {won(perPersonKrw)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
                {expenseDays.map((ed) => {
                  const theme = DAY_THEMES[(ed.day - 1) % DAY_THEMES.length]
                  return (
                    <div
                      key={ed.day}
                      className={`flex flex-col justify-between rounded-2xl border ${theme.border} bg-white p-3 space-y-2.5`}
                    >
                      <div>
                        <div
                          className={`rounded-xl ${theme.headerBg} px-2.5 py-1 text-center text-xs font-black ${theme.headerText}`}
                        >
                          {ed.day}일차 {ed.dateShort ? `(${ed.dateShort})` : ''}
                        </div>

                        <ul className="mt-2.5 space-y-1 text-[11.5px]">
                          {ed.items.map((it) => (
                            <li key={it.id} className="flex items-baseline justify-between gap-2">
                              <span className="truncate font-semibold text-slate-700">
                                • {it.title}
                              </span>
                              <span className="shrink-0 font-bold text-slate-900 tabular-nums">
                                {formatMoney(it.amount, it.currency)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="border-t border-dashed border-slate-200 pt-2 space-y-1 text-[11px]">
                        {ed.foreignList.map((f) => (
                          <div key={f.code} className="flex items-baseline justify-between gap-2">
                            <span className="font-bold text-slate-500">외화 합계 ({f.code})</span>
                            <span className="font-extrabold text-rose-600 tabular-nums text-right">
                              {formatMoney(f.amount, f.code)}
                              <span className="ml-1 text-[10px] font-semibold text-slate-400">
                                (약 {won(f.krw)})
                              </span>
                            </span>
                          </div>
                        ))}
                        {ed.krwDirect > 0 && (
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-bold text-slate-500">한국 돈(KRW)</span>
                            <span className="font-extrabold text-slate-700 tabular-nums">
                              {won(ed.krwDirect)}
                            </span>
                          </div>
                        )}
                        <div
                          className={`mt-1.5 rounded-xl ${theme.headerBg} px-2.5 py-1.5 text-center text-xs font-black ${theme.headerText} tabular-nums`}
                        >
                          {ed.day}일차 총 한국 돈: {won(ed.totalKrw)}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>
          )}

          {/* 5. 예약 & 메모 체크리스트 */}
          {checklistItems.length > 0 && (
            <section className="space-y-2.5 pt-1">
              <h2 className="flex items-center gap-1.5 text-sm sm:text-base font-black text-slate-800">
                <span>📋</span>
                <span>예약 &amp; 주요 메모 체크리스트</span>
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
                {checklistItems.map((chk) => {
                  const cat = CATEGORIES[chk.category] ?? CATEGORIES.etc
                  return (
                    <div
                      key={chk.id}
                      className="rounded-2xl bg-white p-3 ring-1 ring-slate-200/90 space-y-1"
                    >
                      <div className="flex items-center gap-1.5">
                        <Square className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-black text-indigo-700">
                          {chk.day}일차
                        </span>
                        <span className="truncate text-xs font-extrabold text-slate-900">
                          {chk.title}
                        </span>
                        <span className="ml-auto shrink-0 text-[10px] font-bold text-slate-400">
                          {cat.label}
                        </span>
                      </div>
                      <p className="pl-5 text-[11px] leading-relaxed text-slate-600 whitespace-pre-line line-clamp-3">
                        {chk.memo}
                      </p>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </article>
      </div>
    </div>
  )
}
