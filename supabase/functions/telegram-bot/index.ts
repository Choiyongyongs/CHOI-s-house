// Supabase Edge Function: telegram-bot
// 일상 비서(날씨 · 주식 · AI 브리핑 · 어린이집 일정 · 어린이집 식단) 텔레그램 봇 Webhook & 아침 자동 발송
// 주의: Telegram Webhook 요청에는 Supabase JWT 헤더가 없으므로 배포 시 --no-verify-jwt 옵션을 사용하세요.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-telegram-bot-api-secret-token',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}

// 충남 아산시 좌표
const ASAN_LAT = 36.7898
const ASAN_LNG = 127.0018

// 자주 검색하는 국내/해외 인기 종목 한글 매핑
const KOREAN_STOCK_MAP: Record<string, { symbol: string; name: string }> = {
  // 국내 주요 종목
  삼성전자: { symbol: '005930.KS', name: '삼성전자' },
  삼전: { symbol: '005930.KS', name: '삼성전자' },
  삼성전자우: { symbol: '005935.KS', name: '삼성전자우' },
  sk하이닉스: { symbol: '000660.KS', name: 'SK하이닉스' },
  하이닉스: { symbol: '000660.KS', name: 'SK하이닉스' },
  현대차: { symbol: '005380.KS', name: '현대차' },
  현대자동차: { symbol: '005380.KS', name: '현대차' },
  기아: { symbol: '000270.KS', name: '기아' },
  네이버: { symbol: '035420.KS', name: 'NAVER' },
  카카오: { symbol: '035720.KS', name: '카카오' },
  lg에너지솔루션: { symbol: '373220.KS', name: 'LG에너지솔루션' },
  엘지에너지솔루션: { symbol: '373220.KS', name: 'LG에너지솔루션' },
  셀트리온: { symbol: '068270.KS', name: '셀트리온' },
  삼성바이오로직스: { symbol: '207940.KS', name: '삼성바이오로직스' },
  삼바: { symbol: '207940.KS', name: '삼성바이오로직스' },
  포스코홀딩스: { symbol: '005490.KS', name: 'POSCO홀딩스' },
  kb금융: { symbol: '105560.KS', name: 'KB금융' },
  신한지주: { symbol: '055550.KS', name: '신한지주' },
  하나금융지주: { symbol: '086790.KS', name: '하나금융지주' },
  삼성sdi: { symbol: '006400.KS', name: '삼성SDI' },
  lg화학: { symbol: '051910.KS', name: 'LG화학' },
  lg전자: { symbol: '066570.KS', name: 'LG전자' },
  현대모비스: { symbol: '012330.KS', name: '현대모비스' },
  한화에어로스페이스: { symbol: '012450.KS', name: '한화에어로스페이스' },
  두산에너빌리티: { symbol: '034020.KS', name: '두산에너빌리티' },
  에코프로: { symbol: '086520.KQ', name: '에코프로' },
  에코프로비엠: { symbol: '247540.KQ', name: '에코프로비엠' },
  알테오젠: { symbol: '196170.KQ', name: '알테오젠' },
  삼성물산: { symbol: '028260.KS', name: '삼성물산' },
  삼성생명: { symbol: '032830.KS', name: '삼성생명' },
  kt: { symbol: '030200.KS', name: 'KT' },
  sk텔레콤: { symbol: '017670.KS', name: 'SK텔레콤' },
  크래프톤: { symbol: '259960.KS', name: '크래프톤' },
  하이브: { symbol: '352820.KS', name: '하이브' },
  // 미국 주요 종목
  애플: { symbol: 'AAPL', name: '애플 (AAPL)' },
  테슬라: { symbol: 'TSLA', name: '테슬라 (TSLA)' },
  엔비디아: { symbol: 'NVDA', name: '엔비디아 (NVDA)' },
  마이크로소프트: { symbol: 'MSFT', name: '마이크로소프트 (MSFT)' },
  마소: { symbol: 'MSFT', name: '마이크로소프트 (MSFT)' },
  구글: { symbol: 'GOOGL', name: '알파벳/구글 (GOOGL)' },
  알파벳: { symbol: 'GOOGL', name: '알파벳/구글 (GOOGL)' },
  아마존: { symbol: 'AMZN', name: '아마존 (AMZN)' },
  메타: { symbol: 'META', name: '메타 (META)' },
  넷플릭스: { symbol: 'NFLX', name: '넷플릭스 (NFLX)' },
  브로드컴: { symbol: 'AVGO', name: '브로드컴 (AVGO)' },
  팔란티어: { symbol: 'PLTR', name: '팔란티어 (PLTR)' },
  amd: { symbol: 'AMD', name: 'AMD' },
  인텔: { symbol: 'INTC', name: '인텔 (INTC)' },
  tsmc: { symbol: 'TSM', name: 'TSMC (TSM)' },
  아이온큐: { symbol: 'IONQ', name: '아이온큐 (IONQ)' },
  슈드: { symbol: 'SCHD', name: 'SCHD ETF' },
  qqq: { symbol: 'QQQ', name: 'QQQ ETF' },
  spy: { symbol: 'SPY', name: 'SPY ETF' },
  voo: { symbol: 'VOO', name: 'VOO ETF' },
  // 지수 · 환율 · 코인
  코스피: { symbol: '^KS11', name: '코스피' },
  코스닥: { symbol: '^KQ11', name: '코스닥' },
  나스닥: { symbol: '^IXIC', name: '나스닥' },
  에스앤피: { symbol: '^GSPC', name: 'S&P 500' },
  sp500: { symbol: '^GSPC', name: 'S&P 500' },
  다우: { symbol: '^DJI', name: '다우존스' },
  환율: { symbol: 'KRW=X', name: '원/달러 환율' },
  달러: { symbol: 'KRW=X', name: '원/달러 환율' },
  비트코인: { symbol: 'BTC-USD', name: '비트코인 (USD)' },
  이더리움: { symbol: 'ETH-USD', name: '이더리움 (USD)' },
}

const MAJOR_INDICES = [
  { symbol: '^KS11', name: '코스피' },
  { symbol: '^KQ11', name: '코스닥' },
  { symbol: '^IXIC', name: '나스닥' },
  { symbol: '^GSPC', name: 'S&P 500' },
  { symbol: 'KRW=X', name: '원/달러' },
]

const DEFAULT_WATCHLIST = [
  { symbol: '005930.KS', name: '삼성전자' },
  { symbol: '000660.KS', name: 'SK하이닉스' },
  { symbol: 'NVDA', name: '엔비디아' },
  { symbol: 'AAPL', name: '애플' },
  { symbol: 'TSLA', name: '테슬라' },
]

const QUICK_MENU_KEYBOARD = {
  keyboard: [
    [{ text: '🌤 날씨' }, { text: '📈 주식' }, { text: '📰 브리핑' }],
    [{ text: '🎒 어린이집 일정' }, { text: '🍱 어린이집 식단' }],
  ],
  resize_keyboard: true,
  is_persistent: true,
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function escapeHtml(text: string | null | undefined): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function getKstDate(offsetDays = 0): Date {
  const now = new Date()
  return new Date(now.getTime() + 9 * 60 * 60 * 1000 + offsetDays * 86400000)
}

function formatDateYmd(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function getDayOfWeekKo(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return ['일', '월', '화', '수', '목', '금', '토'][dt.getUTCDay()]
}

function formatDisplayDate(ymd: string): string {
  const [, m, d] = ymd.split('-')
  return `${Number(m)}/${Number(d)}(${getDayOfWeekKo(ymd)})`
}

function getPm10Grade(v: number | null): string {
  if (v === null || isNaN(v)) return '-'
  if (v <= 30) return '좋음'
  if (v <= 80) return '보통'
  if (v <= 150) return '나쁨'
  return '매우나쁨'
}

function getPm25Grade(v: number | null): string {
  if (v === null || isNaN(v)) return '-'
  if (v <= 15) return '좋음'
  if (v <= 35) return '보통'
  if (v <= 75) return '나쁨'
  return '매우나쁨'
}

function getUvGrade(v: number | null): string {
  if (v === null || isNaN(v)) return '-'
  if (v < 3) return '낮음'
  if (v < 6) return '보통'
  if (v < 8) return '높음'
  if (v < 11) return '매우높음'
  return '위험'
}

function mapWeatherCode(c: number): { emoji: string; desc: string } {
  if (c === 0) return { emoji: '☀️', desc: '맑음' }
  if (c <= 3) return { emoji: '⛅', desc: '구름 조금 / 흐림' }
  if (c <= 48) return { emoji: '🌫', desc: '안개' }
  if (c <= 67) return { emoji: '🌧', desc: '비' }
  if (c <= 77) return { emoji: '❄️', desc: '눈' }
  if (c <= 82) return { emoji: '🌦', desc: '소나기' }
  return { emoji: '⛈', desc: '뇌우 / 흐림' }
}

// ============================================================
// Telegram API 발송 유틸 (4096자 초과 시 자동 분할)
// ============================================================
async function sendTelegramMessage(
  botToken: string,
  chatId: string | number,
  htmlText: string,
  includeMenu = true
) {
  const chunks: string[] = []
  let remaining = htmlText.trim()
  while (remaining.length > 3900) {
    let splitIdx = remaining.lastIndexOf('\n', 3900)
    if (splitIdx < 1000) splitIdx = 3900
    chunks.push(remaining.slice(0, splitIdx))
    remaining = remaining.slice(splitIdx).trim()
  }
  if (remaining) chunks.push(remaining)

  for (let i = 0; i < chunks.length; i++) {
    const payload: Record<string, unknown> = {
      chat_id: chatId,
      text: chunks[i],
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }
    if (includeMenu && i === chunks.length - 1) {
      payload.reply_markup = QUICK_MENU_KEYBOARD
    }
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const errBody = await res.text()
      console.error('Telegram sendMessage failed:', res.status, errBody)
    }
  }
}

// ============================================================
// 1. 실시간 날씨 조회 (충남 아산시, Open-Meteo)
// ============================================================
async function fetchLiveWeather() {
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${ASAN_LAT}&longitude=${ASAN_LNG}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max` +
    `&timezone=Asia%2FSeoul&forecast_days=2`

  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${ASAN_LAT}&longitude=${ASAN_LNG}` +
    `&current=pm10,pm2_5&timezone=Asia%2FSeoul&forecast_days=1`

  const [fcRes, airRes] = await Promise.all([
    fetch(forecastUrl),
    fetch(airUrl).catch(() => null),
  ])

  let pm10: number | null = null
  let pm25: number | null = null
  if (airRes && airRes.ok) {
    const airData = await airRes.json()
    if (airData?.current?.pm10 != null) pm10 = Math.round(Number(airData.current.pm10))
    if (airData?.current?.pm2_5 != null) pm25 = Math.round(Number(airData.current.pm2_5))
  }

  if (!fcRes.ok) throw new Error('날씨 정보를 가져오지 못했습니다.')
  const data = await fcRes.json()
  const curCode = Number(data.current?.weather_code ?? data.daily?.weather_code?.[0] ?? 0)
  const tomorrowCode = Number(data.daily?.weather_code?.[1] ?? 0)
  const uv = data.daily?.uv_index_max?.[0] != null ? Number(Number(data.daily.uv_index_max[0]).toFixed(1)) : null

  return {
    currentTemp: data.current?.temperature_2m != null ? Math.round(data.current.temperature_2m) : null,
    feelsLike: data.current?.apparent_temperature != null ? Math.round(data.current.apparent_temperature) : null,
    humidity: data.current?.relative_humidity_2m != null ? Math.round(data.current.relative_humidity_2m) : null,
    tempMin: Math.round(data.daily?.temperature_2m_min?.[0] ?? 0),
    tempMax: Math.round(data.daily?.temperature_2m_max?.[0] ?? 0),
    rainProb: Math.round(data.daily?.precipitation_probability_max?.[0] ?? 0),
    uv,
    uvGrade: getUvGrade(uv),
    pm10,
    pm10Grade: getPm10Grade(pm10),
    pm25,
    pm25Grade: getPm25Grade(pm25),
    current: mapWeatherCode(curCode),
    tomorrow: {
      tempMin: Math.round(data.daily?.temperature_2m_min?.[1] ?? 0),
      tempMax: Math.round(data.daily?.temperature_2m_max?.[1] ?? 0),
      rainProb: Math.round(data.daily?.precipitation_probability_max?.[1] ?? 0),
      ...mapWeatherCode(tomorrowCode),
    },
  }
}

async function buildWeatherMessage(supabaseUrl: string, dbHeaders: Record<string, string>): Promise<string> {
  const todayYmd = formatDateYmd(getKstDate(0))
  const [w, briefingRes] = await Promise.all([
    fetchLiveWeather(),
    fetch(
      `${supabaseUrl}/rest/v1/secretary_briefings?briefing_date=eq.${todayYmd}&select=ai_briefing_json`,
      { headers: dbHeaders }
    ).catch(() => null),
  ])

  let outfitTip = ''
  if (briefingRes && briefingRes.ok) {
    const rows = await briefingRes.json()
    outfitTip = rows?.[0]?.ai_briefing_json?.outfit_tip || ''
  }

  const lines = [
    `<b>${w.current.emoji} 충남 아산시 날씨 (${formatDisplayDate(todayYmd)})</b>`,
    ``,
    `• 현재 기온: <b>${w.currentTemp ?? '-'}°C</b> (체감 ${w.feelsLike ?? '-'}°C) · ${w.current.desc}`,
    `• 최저 / 최고: <b>${w.tempMin}°C / ${w.tempMax}°C</b>`,
    `• 강수확률: <b>${w.rainProb}%</b> · 습도 ${w.humidity ?? '-'}%`,
    `• 미세먼지: ${w.pm10 ?? '-'} (${w.pm10Grade}) · 초미세: ${w.pm25 ?? '-'} (${w.pm25Grade})`,
    `• 자외선지수: ${w.uv ?? '-'} (${w.uvGrade})`,
    ``,
    `📅 <b>내일 예보</b>: ${w.tomorrow.emoji} ${w.tomorrow.desc}, ${w.tomorrow.tempMin}°C ~ ${w.tomorrow.tempMax}°C (강수 ${w.tomorrow.rainProb}%)`,
  ]

  if (outfitTip) {
    lines.push(``, `👕 <b>옷차림 팁</b>`, escapeHtml(outfitTip))
  }

  return lines.join('\n')
}

// ============================================================
// 2. 실시간 주식 · 지수 · 환율 조회 (Yahoo Finance)
// ============================================================
interface StockQuote {
  symbol: string
  name: string
  price: number
  prevClose: number
  change: number
  changePct: number
  currency: string
  dayHigh: number | null
  dayLow: number | null
}

async function fetchYahooQuote(symbol: string, displayName?: string): Promise<StockQuote | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
    })
    if (!res.ok) return null
    const data = await res.json()
    const result = data?.chart?.result?.[0]
    const meta = result?.meta
    if (!meta || meta.regularMarketPrice == null) return null

    const price = Number(meta.regularMarketPrice)
    const closes: number[] = (result?.indicators?.quote?.[0]?.close || []).filter(
      (v: unknown) => typeof v === 'number' && !isNaN(v)
    )
    const prevClose = Number(
      meta.chartPreviousClose ??
        meta.previousClose ??
        (closes.length >= 2 ? closes[closes.length - 2] : price)
    )
    const change = price - prevClose
    const changePct = prevClose ? (change / prevClose) * 100 : 0

    return {
      symbol: meta.symbol || symbol,
      name: displayName || meta.shortName || meta.longName || symbol,
      price,
      prevClose,
      change,
      changePct,
      currency: meta.currency || 'USD',
      dayHigh: meta.regularMarketDayHigh != null ? Number(meta.regularMarketDayHigh) : null,
      dayLow: meta.regularMarketDayLow != null ? Number(meta.regularMarketDayLow) : null,
    }
  } catch (err) {
    console.warn('Yahoo quote fetch failed:', symbol, err)
    return null
  }
}

async function resolveStockSymbol(rawQuery: string): Promise<{ symbol: string; name: string } | null> {
  const q = rawQuery.trim()
  if (!q) return null

  const normalized = q.toLowerCase().replace(/\s+/g, '')
  if (KOREAN_STOCK_MAP[normalized]) {
    return KOREAN_STOCK_MAP[normalized]
  }

  // 6자리 국내 종목코드 (예: 005930)
  if (/^\d{6}$/.test(q)) {
    const ks = await fetchYahooQuote(`${q}.KS`)
    if (ks) return { symbol: `${q}.KS`, name: ks.name }
    const kq = await fetchYahooQuote(`${q}.KQ`)
    if (kq) return { symbol: `${q}.KQ`, name: kq.name }
    return null
  }

  // 이미 심볼 형태인 경우 (예: AAPL, 005930.KS, ^KS11, BTC-USD)
  if (/^[A-Za-z0-9^.=_-]+$/.test(q)) {
    const upper = q.toUpperCase()
    const direct = await fetchYahooQuote(upper)
    if (direct) return { symbol: direct.symbol, name: direct.name }
  }

  // Yahoo Finance 검색 API
  try {
    const searchUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=5&newsCount=0`
    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
    })
    if (res.ok) {
      const data = await res.json()
      const first = (data?.quotes || []).find(
        (item: { symbol?: string; quoteType?: string }) =>
          item?.symbol && ['EQUITY', 'ETF', 'INDEX', 'CRYPTOCURRENCY', 'CURRENCY'].includes(item.quoteType || '')
      )
      if (first?.symbol) {
        return {
          symbol: first.symbol,
          name: first.shortname || first.longname || first.symbol,
        }
      }
    }
  } catch (err) {
    console.warn('Yahoo search failed:', q, err)
  }

  return null
}

function formatPrice(price: number, currency: string, symbol: string): string {
  if (symbol === 'KRW=X') {
    return `${price.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}원`
  }
  if (symbol.startsWith('^')) {
    return price.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }
  if (currency === 'KRW') {
    return `${Math.round(price).toLocaleString('ko-KR')}원`
  }
  if (currency === 'USD') {
    return `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  }
  return `${price.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`
}

function formatQuoteLine(q: StockQuote): string {
  const arrow = q.change > 0 ? '🔺' : q.change < 0 ? '🔹' : '▫️'
  const sign = q.change > 0 ? '+' : ''
  const pct = `${sign}${q.changePct.toFixed(2)}%`
  const priceStr = formatPrice(q.price, q.currency, q.symbol)
  return `${arrow} <b>${escapeHtml(q.name)}</b>: ${priceStr} (${pct})`
}

async function getWatchlist(
  supabaseUrl: string,
  dbHeaders: Record<string, string>
): Promise<Array<{ symbol: string; name: string }>> {
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/secretary_watchlist?order=sort_order.asc,created_at.asc&select=symbol,name`,
      { headers: dbHeaders }
    )
    if (res.ok) {
      const rows = await res.json()
      if (Array.isArray(rows) && rows.length > 0) return rows
    }
  } catch {
    // 테이블 미생성 시 기본 목록으로 폴백
  }
  return DEFAULT_WATCHLIST
}

async function buildStockSummaryMessage(
  supabaseUrl: string,
  dbHeaders: Record<string, string>,
  query?: string
): Promise<string> {
  if (query && query.trim()) {
    const resolved = await resolveStockSymbol(query)
    if (!resolved) {
      return `❌ '<b>${escapeHtml(query)}</b>' 종목을 찾지 못했습니다.\n\n예시: <code>/주식 삼성전자</code>, <code>/주식 TSLA</code>, <code>/주식 005930</code>`
    }
    const quote = await fetchYahooQuote(resolved.symbol, resolved.name)
    if (!quote) {
      return `⚠️ <b>${escapeHtml(resolved.name)}</b>(${escapeHtml(resolved.symbol)}) 시세를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.`
    }
    const arrow = quote.change > 0 ? '🔺' : quote.change < 0 ? '🔹' : '▫️'
    const sign = quote.change > 0 ? '+' : ''
    const changeVal =
      quote.currency === 'KRW' && !quote.symbol.startsWith('^')
        ? `${sign}${Math.round(quote.change).toLocaleString('ko-KR')}원`
        : `${sign}${quote.change.toFixed(2)}`
    const lines = [
      `<b>📈 ${escapeHtml(quote.name)}</b> (<code>${escapeHtml(quote.symbol)}</code>)`,
      ``,
      `• 현재가: <b>${formatPrice(quote.price, quote.currency, quote.symbol)}</b>`,
      `• 전일대비: ${arrow} ${changeVal} (<b>${sign}${quote.changePct.toFixed(2)}%</b>)`,
    ]
    if (quote.dayLow != null && quote.dayHigh != null) {
      lines.push(
        `• 일중 범위: ${formatPrice(quote.dayLow, quote.currency, quote.symbol)} ~ ${formatPrice(
          quote.dayHigh,
          quote.currency,
          quote.symbol
        )}`
      )
    }
    lines.push(``, `💡 관심종목 등록: <code>/관심추가 ${escapeHtml(query)}</code>`)
    return lines.join('\n')
  }

  const watchlist = await getWatchlist(supabaseUrl, dbHeaders)
  const [indexQuotes, watchQuotes] = await Promise.all([
    Promise.all(MAJOR_INDICES.map((item) => fetchYahooQuote(item.symbol, item.name))),
    Promise.all(watchlist.map((item) => fetchYahooQuote(item.symbol, item.name))),
  ])

  const lines = [`<b>📈 실시간 증시 & 관심종목</b>`, ``, `<b>[주요 지수 · 환율]</b>`]
  for (const q of indexQuotes) {
    if (q) lines.push(formatQuoteLine(q))
  }

  lines.push(``, `<b>[관심 종목]</b>`)
  const validWatch = watchQuotes.filter((q): q is StockQuote => q !== null)
  if (validWatch.length === 0) {
    lines.push('시세를 불러올 수 있는 관심 종목이 없습니다.')
  } else {
    for (const q of validWatch) {
      lines.push(formatQuoteLine(q))
    }
  }

  lines.push(
    ``,
    `💡 개별 조회: <code>/주식 삼성전자</code> 또는 <code>/주식 AAPL</code>`,
    `⭐ 관리: <code>/관심추가 종목</code> · <code>/관심삭제 종목</code>`
  )
  return lines.join('\n')
}

async function handleWatchlistAdd(
  supabaseUrl: string,
  dbHeaders: Record<string, string>,
  query: string
): Promise<string> {
  if (!query.trim()) {
    return '추가할 종목을 함께 입력해 주세요.\n예: <code>/관심추가 삼성전자</code> 또는 <code>/관심추가 NVDA</code>'
  }
  const resolved = await resolveStockSymbol(query)
  if (!resolved) {
    return `❌ '<b>${escapeHtml(query)}</b>' 종목을 찾지 못했습니다.`
  }

  const res = await fetch(`${supabaseUrl}/rest/v1/secretary_watchlist?on_conflict=symbol`, {
    method: 'POST',
    headers: {
      ...dbHeaders,
      Prefer: 'resolution=merge-duplicates,return=representation',
    },
    body: JSON.stringify([{ symbol: resolved.symbol, name: resolved.name }]),
  })

  if (!res.ok) {
    return `⚠️ 관심종목 저장에 실패했습니다. Supabase SQL Editor에서 <code>secretary_watchlist</code> 테이블을 먼저 생성해 주세요.`
  }
  return `⭐ <b>${escapeHtml(resolved.name)}</b> (<code>${escapeHtml(resolved.symbol)}</code>)을(를) 관심 종목에 추가했습니다!\n<code>/주식</code>으로 바로 확인해 보세요.`
}

async function handleWatchlistDelete(
  supabaseUrl: string,
  dbHeaders: Record<string, string>,
  query: string
): Promise<string> {
  if (!query.trim()) {
    return '삭제할 종목을 함께 입력해 주세요.\n예: <code>/관심삭제 삼성전자</code>'
  }
  const resolved = await resolveStockSymbol(query)
  const targetSymbol = resolved?.symbol || query.trim().toUpperCase()

  const res = await fetch(
    `${supabaseUrl}/rest/v1/secretary_watchlist?or=(symbol.eq.${encodeURIComponent(
      targetSymbol
    )},name.ilike.*${encodeURIComponent(query.trim())}*)`,
    {
      method: 'DELETE',
      headers: { ...dbHeaders, Prefer: 'return=representation' },
    }
  )

  if (!res.ok) {
    return `⚠️ 관심종목 삭제 중 오류가 발생했습니다.`
  }
  const deleted = await res.json()
  if (!Array.isArray(deleted) || deleted.length === 0) {
    return `ℹ️ 관심종목 목록에 '<b>${escapeHtml(query)}</b>'이(가) 없습니다.`
  }
  return `🗑 <b>${escapeHtml(deleted[0].name || targetSymbol)}</b>을(를) 관심 종목에서 삭제했습니다.`
}

// ============================================================
// 3. AI 종합 브리핑 조회 (없으면 secretary-briefing 자동 생성)
// ============================================================
async function getOrCreateBriefing(
  supabaseUrl: string,
  serviceRoleKey: string,
  dbHeaders: Record<string, string>,
  dateYmd: string
) {
  const res = await fetch(
    `${supabaseUrl}/rest/v1/secretary_briefings?briefing_date=eq.${dateYmd}&select=*`,
    { headers: dbHeaders }
  )
  if (res.ok) {
    const rows = await res.json()
    if (Array.isArray(rows) && rows.length > 0) return rows[0]
  }

  // 캐시가 없으면 secretary-briefing Edge Function 호출하여 생성
  const genRes = await fetch(`${supabaseUrl}/functions/v1/secretary-briefing`, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ date: dateYmd, force: false }),
  })
  if (genRes.ok) {
    const payload = await genRes.json()
    return payload?.data || null
  }
  return null
}

async function buildBriefingMessage(
  supabaseUrl: string,
  serviceRoleKey: string,
  dbHeaders: Record<string, string>
): Promise<string> {
  const todayYmd = formatDateYmd(getKstDate(0))
  const row = await getOrCreateBriefing(supabaseUrl, serviceRoleKey, dbHeaders, todayYmd)
  if (!row) {
    return '⚠️ 오늘의 AI 브리핑을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
  }

  const w = row.weather_json || {}
  const ai = row.ai_briefing_json || {}
  const econBullets: string[] = Array.isArray(row.economy_json?.summary_bullets)
    ? row.economy_json.summary_bullets
    : Array.isArray(ai.economy_summary)
      ? ai.economy_summary
      : []

  const lines = [`<b>📰 오늘의 일상 브리핑 (${formatDisplayDate(todayYmd)})</b>`]
  if (ai.greeting) lines.push(``, `💬 <i>${escapeHtml(ai.greeting)}</i>`)

  lines.push(
    ``,
    `<b>🌤 아산시 날씨</b>`,
    `• ${escapeHtml(w.condition || '-')} · ${w.temp_min ?? '-'}°C ~ ${w.temp_max ?? '-'}°C · 강수 ${w.rain_prob ?? 0}%`,
    `• 미세먼지 ${w.pm10_grade || '-'} · 초미세 ${w.pm2_5_grade || '-'} · 자외선 ${w.uv_grade || '-'}`
  )
  if (ai.outfit_tip) lines.push(`• ${escapeHtml(ai.outfit_tip)}`)

  if (ai.schedule_summary) {
    lines.push(``, `<b>📅 오늘 일정 요약</b>`, escapeHtml(ai.schedule_summary))
  }

  if (ai.nutrition_analysis || (Array.isArray(ai.recommended_dinner_menus) && ai.recommended_dinner_menus.length > 0)) {
    lines.push(``, `<b>🍽 아이 식단 & 저녁 추천</b>`)
    if (ai.nutrition_analysis) lines.push(escapeHtml(ai.nutrition_analysis))
    if (Array.isArray(ai.recommended_dinner_menus)) {
      for (const m of ai.recommended_dinner_menus) {
        lines.push(`• <b>${escapeHtml(m.name)}</b>: ${escapeHtml(m.reason)}`)
      }
    }
  }

  if (econBullets.length > 0) {
    lines.push(``, `<b>💼 경제 · 증시 핵심</b>`)
    for (const b of econBullets.slice(0, 4)) {
      lines.push(`• ${escapeHtml(b)}`)
    }
  }

  return lines.join('\n')
}

// ============================================================
// 4. 어린이집 & 개인 일정 조회
// ============================================================
function getCategoryEmoji(cat: string): string {
  switch (cat) {
    case 'daycare':
      return '🎒'
    case 'supplies':
      return '🧾'
    case 'event':
      return '🎉'
    default:
      return '📌'
  }
}

async function buildScheduleMessage(supabaseUrl: string, dbHeaders: Record<string, string>): Promise<string> {
  const todayYmd = formatDateYmd(getKstDate(0))
  const endYmd = formatDateYmd(getKstDate(14))

  const res = await fetch(
    `${supabaseUrl}/rest/v1/secretary_schedules?schedule_date=gte.${todayYmd}&schedule_date=lte.${endYmd}&order=schedule_date.asc,schedule_time.asc&select=*`,
    { headers: dbHeaders }
  )

  if (!res.ok) return '⚠️ 일정 데이터를 불러오지 못했습니다.'
  const rows = await res.json()

  if (!Array.isArray(rows) || rows.length === 0) {
    return `<b>🎒 어린이집 · 일상 일정</b>\n\n오늘(${formatDisplayDate(todayYmd)})부터 2주간 등록된 일정이 없습니다.`
  }

  // 날짜별 그룹화
  const byDate = new Map<string, typeof rows>()
  for (const r of rows) {
    const list = byDate.get(r.schedule_date) || []
    list.push(r)
    byDate.set(r.schedule_date, list)
  }

  const lines = [`<b>🎒 다가오는 일정 (${formatDisplayDate(todayYmd)} ~ 2주)</b>`]
  for (const [dateStr, items] of byDate.entries()) {
    const isToday = dateStr === todayYmd
    lines.push(``, `${isToday ? '🔴 <b>[오늘] ' : '📅 <b>'}${formatDisplayDate(dateStr)}</b>`)
    for (const item of items) {
      const icon = getCategoryEmoji(item.category)
      const timePrefix = item.schedule_time ? `[${escapeHtml(item.schedule_time)}] ` : ''
      const doneMark = item.is_done ? ' ✅' : ''
      lines.push(`  ${icon} ${timePrefix}<b>${escapeHtml(item.title)}</b>${doneMark}`)
      if (item.memo) {
        lines.push(`     └ ${escapeHtml(item.memo)}`)
      }
    }
  }

  return lines.join('\n')
}

// ============================================================
// 5. 어린이집 식단 조회
// ============================================================
async function buildMealMessage(
  supabaseUrl: string,
  dbHeaders: Record<string, string>,
  offsetDays = 0
): Promise<string> {
  const targetYmd = formatDateYmd(getKstDate(offsetDays))
  const label = offsetDays === 0 ? '오늘' : offsetDays === 1 ? '내일' : formatDisplayDate(targetYmd)

  const [mealRes, briefingRes] = await Promise.all([
    fetch(`${supabaseUrl}/rest/v1/secretary_meals?meal_date=eq.${targetYmd}&select=*`, {
      headers: dbHeaders,
    }),
    offsetDays === 0
      ? fetch(
          `${supabaseUrl}/rest/v1/secretary_briefings?briefing_date=eq.${targetYmd}&select=ai_briefing_json`,
          { headers: dbHeaders }
        ).catch(() => null)
      : Promise.resolve(null),
  ])

  const meals = mealRes.ok ? await mealRes.json() : []
  let meal = Array.isArray(meals) && meals.length > 0 ? meals[0] : null
  let fallbackNotice = ''

  // 오늘(주말/공휴일 등) 식단이 없으면 앞으로 7일 내 가장 가까운 식단 자동 조회
  if (!meal && offsetDays === 0) {
    const endYmd = formatDateYmd(getKstDate(7))
    const nextRes = await fetch(
      `${supabaseUrl}/rest/v1/secretary_meals?meal_date=gt.${targetYmd}&meal_date=lte.${endYmd}&order=meal_date.asc&limit=1&select=*`,
      { headers: dbHeaders }
    )
    if (nextRes.ok) {
      const nextRows = await nextRes.json()
      if (Array.isArray(nextRows) && nextRows.length > 0) {
        meal = nextRows[0]
        fallbackNotice = `ℹ️ 오늘(${formatDisplayDate(targetYmd)})은 등록된 식단이 없어 가장 가까운 등원일 식단을 보여드려요.\n\n`
      }
    }
  }

  if (!meal) {
    return `<b>🍱 어린이집 식단 (${label} · ${formatDisplayDate(targetYmd)})</b>\n\n등록된 식단표가 없습니다. 일상탭에서 월간 식단표를 업로드해 주세요.`
  }

  const lunchList: string[] = Array.isArray(meal.lunch_menu) ? meal.lunch_menu : []
  const lines = [
    `${fallbackNotice}<b>🍱 어린이집 식단 (${formatDisplayDate(meal.meal_date)})</b>`,
    ``,
    `<b>☀️ 오전 간식</b>`,
    `• ${escapeHtml(meal.morning_snack || '정보 없음')}`,
    ``,
    `<b>🍚 점심 식사</b>`,
    lunchList.length > 0 ? lunchList.map((m) => `• ${escapeHtml(m)}`).join('\n') : '• 정보 없음',
    ``,
    `<b>🍪 오후 간식</b>`,
    `• ${escapeHtml(meal.afternoon_snack || '정보 없음')}`,
  ]

  if (briefingRes && briefingRes.ok && meal.meal_date === targetYmd) {
    const bRows = await briefingRes.json()
    const dinners = bRows?.[0]?.ai_briefing_json?.recommended_dinner_menus
    if (Array.isArray(dinners) && dinners.length > 0) {
      lines.push(``, `<b>🌙 오늘 저녁 추천</b>`)
      for (const d of dinners) {
        lines.push(`• <b>${escapeHtml(d.name)}</b>: ${escapeHtml(d.reason)}`)
      }
    }
  }

  lines.push(``, `💡 내일 식단 보기: <code>/식단 내일</code>`)
  return lines.join('\n')
}

// ============================================================
// 6. 매일 아침 자동 브리핑 메시지 조합
// ============================================================
async function buildMorningAutoMessage(
  supabaseUrl: string,
  serviceRoleKey: string,
  dbHeaders: Record<string, string>
): Promise<string> {
  const todayYmd = formatDateYmd(getKstDate(0))
  const threeDaysLater = formatDateYmd(getKstDate(3))

  const [briefingRow, liveWeather, mealRes, schedRes, indexQuotes] = await Promise.all([
    getOrCreateBriefing(supabaseUrl, serviceRoleKey, dbHeaders, todayYmd).catch(() => null),
    fetchLiveWeather().catch(() => null),
    fetch(`${supabaseUrl}/rest/v1/secretary_meals?meal_date=eq.${todayYmd}&select=*`, {
      headers: dbHeaders,
    }).catch(() => null),
    fetch(
      `${supabaseUrl}/rest/v1/secretary_schedules?schedule_date=gte.${todayYmd}&schedule_date=lte.${threeDaysLater}&order=schedule_date.asc,schedule_time.asc&select=*`,
      { headers: dbHeaders }
    ).catch(() => null),
    Promise.all(MAJOR_INDICES.slice(0, 5).map((i) => fetchYahooQuote(i.symbol, i.name))),
  ])

  const ai = briefingRow?.ai_briefing_json || {}
  const meals = mealRes && mealRes.ok ? await mealRes.json() : []
  const todayMeal = Array.isArray(meals) && meals.length > 0 ? meals[0] : null
  const schedules = schedRes && schedRes.ok ? await schedRes.json() : []

  const lines = [`<b>☀️ 좋은 아침입니다! (${formatDisplayDate(todayYmd)})</b>`]
  if (ai.greeting) {
    lines.push(`<i>${escapeHtml(ai.greeting)}</i>`)
  }

  // 날씨
  if (liveWeather) {
    lines.push(
      ``,
      `<b>${liveWeather.current.emoji} 충남 아산시 날씨</b>`,
      `• 현재 ${liveWeather.currentTemp ?? '-'}°C · 최저 ${liveWeather.tempMin}°C / 최고 ${liveWeather.tempMax}°C · 강수 ${liveWeather.rainProb}%`,
      `• 미세먼지 ${liveWeather.pm10Grade} · 초미세 ${liveWeather.pm25Grade} · 자외선 ${liveWeather.uvGrade}`
    )
    if (ai.outfit_tip) lines.push(`• ${escapeHtml(ai.outfit_tip)}`)
  }

  // 어린이집 식단
  if (todayMeal) {
    const lunch = Array.isArray(todayMeal.lunch_menu) ? todayMeal.lunch_menu.join(', ') : ''
    lines.push(
      ``,
      `<b>🍱 오늘 어린이집 식단</b>`,
      `• 점심: ${escapeHtml(lunch || '-')}`,
      `• 간식: 오전(${escapeHtml(todayMeal.morning_snack || '-')}) / 오후(${escapeHtml(todayMeal.afternoon_snack || '-')})`
    )
  }

  // 오늘~3일 일정
  if (Array.isArray(schedules) && schedules.length > 0) {
    lines.push(``, `<b>🎒 주요 일정 (오늘 ~ 3일)</b>`)
    for (const s of schedules.slice(0, 6)) {
      const tag = s.schedule_date === todayYmd ? '오늘' : formatDisplayDate(s.schedule_date)
      const timeStr = s.schedule_time ? ` ${s.schedule_time}` : ''
      lines.push(`• [${tag}${timeStr}] ${getCategoryEmoji(s.category)} <b>${escapeHtml(s.title)}</b>`)
    }
  }

  // 주요 증시/환율
  const validIndices = indexQuotes.filter((q): q is StockQuote => q !== null)
  if (validIndices.length > 0) {
    lines.push(``, `<b>📈 증시 · 환율 요약</b>`)
    for (const q of validIndices) {
      lines.push(formatQuoteLine(q))
    }
  }

  // 경제 핵심 3줄
  const econBullets: string[] = Array.isArray(briefingRow?.economy_json?.summary_bullets)
    ? briefingRow.economy_json.summary_bullets
    : Array.isArray(ai.economy_summary)
      ? ai.economy_summary
      : []
  if (econBullets.length > 0) {
    lines.push(``, `<b>💼 경제 브리핑</b>`)
    for (const b of econBullets.slice(0, 3)) {
      lines.push(`• ${escapeHtml(b)}`)
    }
  }

  lines.push(``, `👇 아래 버튼이나 <code>/주식 삼성전자</code>처럼 언제든 물어보세요!`)
  return lines.join('\n')
}

function buildHelpMessage(): string {
  return [
    `<b>🤖 최가네 일상 비서 텔레그램 봇</b>`,
    ``,
    `아래 명령어나 하단 버튼을 눌러 원하는 정보를 바로 받아보세요!`,
    ``,
    `• <code>/날씨</code> — 충남 아산시 실시간 날씨 · 미세먼지 · 내일 예보`,
    `• <code>/주식</code> — 주요 지수(코스피/나스닥/환율) & 관심종목`,
    `• <code>/주식 삼성전자</code> 또는 <code>/주식 TSLA</code> — 개별 종목 시세`,
    `• <code>/관심추가 종목</code> · <code>/관심삭제 종목</code> — 관심종목 관리`,
    `• <code>/브리핑</code> — 오늘의 AI 종합 브리핑`,
    `• <code>/일정</code> — 어린이집 · 일상 다가오는 일정`,
    `• <code>/식단</code> (또는 <code>/식단 내일</code>) — 어린이집 식단 & 저녁 추천`,
  ].join('\n')
}

// ============================================================
// 메인 핸들러
// ============================================================
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }
  if (req.method === 'GET') {
    return jsonResponse({ ok: true, service: 'telegram-bot' })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN')?.trim() || ''
    const allowedIdsRaw = Deno.env.get('TELEGRAM_ALLOWED_CHAT_IDS')?.trim() || ''
    const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')?.trim() || ''

    const allowedChatIds = allowedIdsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    const dbHeaders = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    }

    const body = await req.json().catch(() => ({}))

    // --------------------------------------------------------
    // Mode A: 매일 아침 자동 발송 (GitHub Actions 호출)
    // --------------------------------------------------------
    if (body?.action === 'morning_briefing') {
      if (!botToken || allowedChatIds.length === 0) {
        return jsonResponse({
          ok: true,
          skipped: true,
          reason: 'TELEGRAM_BOT_TOKEN 또는 TELEGRAM_ALLOWED_CHAT_IDS가 아직 설정되지 않았습니다.',
        })
      }

      const morningText = await buildMorningAutoMessage(supabaseUrl, serviceRoleKey, dbHeaders)
      await Promise.all(
        allowedChatIds.map((cid) => sendTelegramMessage(botToken, cid, morningText, true))
      )
      return jsonResponse({ ok: true, sent_to: allowedChatIds.length })
    }

    // --------------------------------------------------------
    // Mode B: Telegram Webhook 업데이트 처리
    // --------------------------------------------------------
    if (!botToken) {
      return jsonResponse({ error: 'TELEGRAM_BOT_TOKEN이 설정되지 않았습니다.' }, 500)
    }

    if (webhookSecret) {
      const incomingSecret = req.headers.get('x-telegram-bot-api-secret-token') || ''
      if (incomingSecret !== webhookSecret) {
        return jsonResponse({ error: 'Unauthorized webhook secret' }, 401)
      }
    }

    const message = body?.message || body?.edited_message
    if (!message || !message.chat?.id) {
      return jsonResponse({ ok: true, ignored: true })
    }

    const chatId = String(message.chat.id)
    const rawText = String(message.text || '').trim()

    // 초기 설정 편의: Chat ID 확인 명령어 또는 허용 목록 미설정 시 본인 Chat ID 안내
    if (rawText === '/id' || rawText === '/myid' || allowedChatIds.length === 0) {
      if (allowedChatIds.length === 0) {
        await sendTelegramMessage(
          botToken,
          chatId,
          `🔑 <b>내 Telegram Chat ID:</b> <code>${chatId}</code>\n\nSupabase Edge Function Secrets에\n<code>TELEGRAM_ALLOWED_CHAT_IDS=${chatId}</code>\n를 등록하시면 봇이 활성화됩니다.`,
          false
        )
        return jsonResponse({ ok: true, setup_chat_id: chatId })
      }
    }

    // 허용된 사용자(가족) 외 접근 차단
    if (allowedChatIds.length > 0 && !allowedChatIds.includes(chatId)) {
      return jsonResponse({ ok: true, blocked: true })
    }

    if (rawText === '/id' || rawText === '/myid') {
      await sendTelegramMessage(botToken, chatId, `🔑 내 Chat ID: <code>${chatId}</code>`, true)
      return jsonResponse({ ok: true })
    }

    // 명령어 파싱 (@botname 제거)
    const cleaned = rawText.replace(/^\/([a-zA-Z0-9_가-힣]+)@[a-zA-Z0-9_]+/, '/$1').trim()
    const [firstToken, ...restTokens] = cleaned.split(/\s+/)
    const cmd = firstToken.toLowerCase()
    const arg = restTokens.join(' ').trim()

    let replyHtml = ''

    if (['/start', '/help', '/도움', '/메뉴', '메뉴', '도움말'].includes(cmd)) {
      replyHtml = buildHelpMessage()
    } else if (['/날씨', '/weather', '날씨'].includes(cmd) || cleaned === '🌤 날씨') {
      replyHtml = await buildWeatherMessage(supabaseUrl, dbHeaders)
    } else if (['/주식', '/stock', '주식'].includes(cmd) || cleaned === '📈 주식') {
      replyHtml = await buildStockSummaryMessage(supabaseUrl, dbHeaders, arg)
    } else if (['/관심추가', '/add'].includes(cmd)) {
      replyHtml = await handleWatchlistAdd(supabaseUrl, dbHeaders, arg)
    } else if (['/관심삭제', '/del', '/remove'].includes(cmd)) {
      replyHtml = await handleWatchlistDelete(supabaseUrl, dbHeaders, arg)
    } else if (['/브리핑', '/briefing', '브리핑'].includes(cmd) || cleaned === '📰 브리핑') {
      replyHtml = await buildBriefingMessage(supabaseUrl, serviceRoleKey, dbHeaders)
    } else if (
      ['/일정', '/schedule', '일정', '어린이집일정'].includes(cmd) ||
      cleaned === '어린이집 일정' ||
      cleaned === '🎒 어린이집 일정'
    ) {
      replyHtml = await buildScheduleMessage(supabaseUrl, dbHeaders)
    } else if (
      ['/식단', '/meal', '식단', '어린이집식단'].includes(cmd) ||
      cleaned === '어린이집 식단' ||
      cleaned === '🍱 어린이집 식단' ||
      cleaned === '내일 식단'
    ) {
      const offset = arg.includes('내일') || cleaned.includes('내일') ? 1 : 0
      replyHtml = await buildMealMessage(supabaseUrl, dbHeaders, offset)
    } else {
      replyHtml =
        `🤔 인식하지 못한 명령어입니다: <code>${escapeHtml(rawText)}</code>\n\n` + buildHelpMessage()
    }

    await sendTelegramMessage(botToken, chatId, replyHtml, true)
    return jsonResponse({ ok: true })
  } catch (err) {
    console.error('telegram-bot error:', err)
    return jsonResponse({ error: err instanceof Error ? err.message : '알 수 없는 오류' }, 500)
  }
})
