// Supabase Edge Function: secretary-briefing
// 충남 아산시 실시간 날씨 + 무료 경제 뉴스 RSS + DB(어린이집 식단 & 일정) 수집 후
// Gemini 3.8 Flash(gemini-3.8-flash)로 1회 종합 브리핑 생성 및 DB 캐싱

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// 충남 아산시 좌표
const ASAN_LAT = 36.7898
const ASAN_LNG = 127.0018
const GEMINI_MODEL = 'gemini-3.8-flash'
// 무료 티어에서 3.8 Flash는 하루 호출 한도가 매우 낮음 → 한도 초과(429) 시 하루 한도가 넉넉한 3.5 Flash-Lite로 자동 전환
// (주의: 'gemini-3.8-flash-lite'라는 모델은 존재하지 않음)
const GEMINI_FALLBACK_MODEL = 'gemini-3.5-flash-lite'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

function getTodayKst(): string {
  const now = new Date()
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000)
  return kst.toISOString().slice(0, 10)
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, '')
    .trim()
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

// 1. 충남 아산시 날씨 + 미세먼지(PM10/PM2.5) + 자외선지수(UV) 수집 (무료 Open-Meteo API)
async function fetchAsanWeather() {
  let pm10: number | null = null
  let pm2_5: number | null = null
  let uvIndex: number | null = null

  // 대기질(미세먼지/초미세먼지) + Open-Meteo 일일 예보(최저/최고/강수확률/자외선지수) 병렬 조회
  try {
    const forecastUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${ASAN_LAT}&longitude=${ASAN_LNG}` +
      `&current=relative_humidity_2m,weather_code` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max` +
      `&timezone=Asia%2FSeoul&forecast_days=1`

    const airUrl =
      `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${ASAN_LAT}&longitude=${ASAN_LNG}` +
      `&current=pm10,pm2_5&timezone=Asia%2FSeoul&forecast_days=1`

    const [fcRes, airRes] = await Promise.all([fetch(forecastUrl), fetch(airUrl).catch(() => null)])

    if (airRes && airRes.ok) {
      const airData = await airRes.json()
      if (airData?.current?.pm10 !== undefined && airData?.current?.pm10 !== null) {
        pm10 = Math.round(Number(airData.current.pm10))
      }
      if (airData?.current?.pm2_5 !== undefined && airData?.current?.pm2_5 !== null) {
        pm2_5 = Math.round(Number(airData.current.pm2_5))
      }
    }

    if (fcRes.ok) {
      const data = await fcRes.json()
      const code = Number(data.daily?.weather_code?.[0] ?? data.current?.weather_code ?? 0)
      if (data.daily?.uv_index_max?.[0] !== undefined && data.daily?.uv_index_max?.[0] !== null) {
        uvIndex = Number(Number(data.daily.uv_index_max[0]).toFixed(1))
      }

      const conditionMap = (c: number) => {
        if (c === 0) return { desc: '맑음', main: 'Clear' }
        if (c <= 3) return { desc: '구름 조금 / 흐림', main: 'Clouds' }
        if (c <= 48) return { desc: '안개', main: 'Mist' }
        if (c <= 67) return { desc: '비', main: 'Rain' }
        if (c <= 77) return { desc: '눈', main: 'Snow' }
        if (c <= 82) return { desc: '소나기', main: 'Rain' }
        return { desc: '뇌우 / 흐림', main: 'Thunderstorm' }
      }
      const mapped = conditionMap(code)

      return {
        location: '충남 아산시',
        temp_min: Math.round(data.daily?.temperature_2m_min?.[0] ?? 0),
        temp_max: Math.round(data.daily?.temperature_2m_max?.[0] ?? 0),
        humidity: Math.round(data.current?.relative_humidity_2m ?? 0),
        rain_prob: Math.round(data.daily?.precipitation_probability_max?.[0] ?? 0),
        pm10,
        pm10_grade: getPm10Grade(pm10),
        pm2_5,
        pm2_5_grade: getPm25Grade(pm2_5),
        uv_index: uvIndex,
        uv_grade: getUvGrade(uvIndex),
        condition: mapped.desc,
        weather_code: mapped.main,
        source: 'Open-Meteo',
      }
    }
  } catch (err) {
    console.warn('Open-Meteo 호출 실패:', err)
  }

  return {
    location: '충남 아산시',
    temp_min: null,
    temp_max: null,
    humidity: null,
    rain_prob: 0,
    pm10: null,
    pm10_grade: '-',
    pm2_5: null,
    pm2_5_grade: '-',
    uv_index: null,
    uv_grade: '-',
    condition: '날씨 정보 수집 지연',
    weather_code: 'Unknown',
    source: 'fallback',
  }
}

// 2. 무료 국내외 경제 뉴스 RSS 수집 (Google News RSS)
async function fetchEconomyHeadlines() {
  const feeds = [
    'https://news.google.com/rss/search?q=%EC%BD%94%EC%8A%A4%ED%94%BC+%EA%B2%BD%EC%A0%9C+%EC%A6%9D%EC%8B%9C&hl=ko&gl=KR&ceid=KR:ko',
    'https://news.google.com/rss/search?q=%EB%AF%B8%EA%B5%AD+%EC%A6%9D%EC%8B%9C+%EB%82%98%EC%8A%A4%EB%8B%A5+%ED%99%98%EC%9C%A8+%EA%B8%88%EB%A6%AC&hl=ko&gl=KR&ceid=KR:ko',
  ]

  const headlines: Array<{ title: string; link: string; source: string }> = []
  const seen = new Set<string>()

  await Promise.all(
    feeds.map(async (feedUrl) => {
      try {
        const res = await fetch(feedUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SecretaryBot/1.0)' },
        })
        if (!res.ok) return
        const xml = await res.text()
        const itemRegex = /<item>([\s\S]*?)<\/item>/g
        let match: RegExpExecArray | null
        let count = 0
        while ((match = itemRegex.exec(xml)) !== null && count < 6) {
          const block = match[1]
          const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/)
          const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/)
          const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/)
          const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : ''
          const link = linkMatch ? decodeHtmlEntities(linkMatch[1]) : ''
          const source = sourceMatch ? decodeHtmlEntities(sourceMatch[1]) : '경제뉴스'
          if (title && !seen.has(title)) {
            seen.add(title)
            headlines.push({ title, link, source })
            count++
          }
        }
      } catch (err) {
        console.warn('RSS 수집 실패:', feedUrl, err)
      }
    })
  )

  return headlines.slice(0, 10)
}

// ============================================================
// 3. 관심종목 시세(Yahoo Finance) & 종목별 최근 관련뉴스(Google News RSS)
// ============================================================
const KOREAN_STOCK_MAP: Record<string, { symbol: string; name: string }> = {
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
  셀트리온: { symbol: '068270.KS', name: '셀트리온' },
  삼성바이오로직스: { symbol: '207940.KS', name: '삼성바이오로직스' },
  포스코홀딩스: { symbol: '005490.KS', name: 'POSCO홀딩스' },
  kb금융: { symbol: '105560.KS', name: 'KB금융' },
  신한지주: { symbol: '055550.KS', name: '신한지주' },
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
  크래프톤: { symbol: '259960.KS', name: '크래프톤' },
  하이브: { symbol: '352820.KS', name: '하이브' },
  애플: { symbol: 'AAPL', name: '애플' },
  테슬라: { symbol: 'TSLA', name: '테슬라' },
  엔비디아: { symbol: 'NVDA', name: '엔비디아' },
  마이크로소프트: { symbol: 'MSFT', name: '마이크로소프트' },
  마소: { symbol: 'MSFT', name: '마이크로소프트' },
  구글: { symbol: 'GOOGL', name: '구글 (알파벳)' },
  알파벳: { symbol: 'GOOGL', name: '구글 (알파벳)' },
  아마존: { symbol: 'AMZN', name: '아마존' },
  메타: { symbol: 'META', name: '메타' },
  넷플릭스: { symbol: 'NFLX', name: '넷플릭스' },
  브로드컴: { symbol: 'AVGO', name: '브로드컴' },
  팔란티어: { symbol: 'PLTR', name: '팔란티어' },
  amd: { symbol: 'AMD', name: 'AMD' },
  인텔: { symbol: 'INTC', name: '인텔' },
  tsmc: { symbol: 'TSM', name: 'TSMC' },
  아이온큐: { symbol: 'IONQ', name: '아이온큐' },
  슈드: { symbol: 'SCHD', name: 'SCHD ETF' },
  qqq: { symbol: 'QQQ', name: 'QQQ ETF' },
  spy: { symbol: 'SPY', name: 'SPY ETF' },
  voo: { symbol: 'VOO', name: 'VOO ETF' },
  코스피: { symbol: '^KS11', name: '코스피' },
  코스닥: { symbol: '^KQ11', name: '코스닥' },
  나스닥: { symbol: '^IXIC', name: '나스닥' },
  환율: { symbol: 'KRW=X', name: '원/달러 환율' },
  비트코인: { symbol: 'BTC-USD', name: '비트코인' },
}

async function fetchYahooQuote(symbol: string, displayName?: string) {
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
      prev_close: prevClose,
      change,
      change_pct: Number(changePct.toFixed(2)),
      currency: meta.currency || 'USD',
      day_high: meta.regularMarketDayHigh != null ? Number(meta.regularMarketDayHigh) : null,
      day_low: meta.regularMarketDayLow != null ? Number(meta.regularMarketDayLow) : null,
    }
  } catch (err) {
    console.warn('Yahoo quote failed:', symbol, err)
    return null
  }
}

async function resolveStockSymbol(rawQuery: string): Promise<{ symbol: string; name: string } | null> {
  const q = rawQuery.trim()
  if (!q) return null

  const normalized = q.toLowerCase().replace(/\s+/g, '')
  if (KOREAN_STOCK_MAP[normalized]) return KOREAN_STOCK_MAP[normalized]

  if (/^\d{6}$/.test(q)) {
    const ks = await fetchYahooQuote(`${q}.KS`)
    if (ks) return { symbol: `${q}.KS`, name: ks.name }
    const kq = await fetchYahooQuote(`${q}.KQ`)
    if (kq) return { symbol: `${q}.KQ`, name: kq.name }
    return null
  }

  if (/^[A-Za-z0-9^.=_-]+$/.test(q)) {
    const direct = await fetchYahooQuote(q.toUpperCase())
    if (direct) return { symbol: direct.symbol, name: direct.name }
  }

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

async function fetchStockNews(name: string, symbol: string) {
  const cleanName = name.replace(/\([^)]*\)/g, '').trim() || symbol
  const searchQuery = `${cleanName} 주가 OR 실적`
  const feedUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(searchQuery)}&hl=ko&gl=KR&ceid=KR:ko`
  const items: Array<{ title: string; link: string; source: string; pub_date: string }> = []
  const seen = new Set<string>()

  try {
    const res = await fetch(feedUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SecretaryBot/1.0)' },
    })
    if (!res.ok) return items
    const xml = await res.text()
    const itemRegex = /<item>([\s\S]*?)<\/item>/g
    let match: RegExpExecArray | null
    while ((match = itemRegex.exec(xml)) !== null && items.length < 3) {
      const block = match[1]
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/)
      const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/)
      const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/)
      const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)
      const rawTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]) : ''
      const source = sourceMatch ? decodeHtmlEntities(sourceMatch[1]) : '관련뉴스'
      // Google News RSS 제목 끝의 " - 언론사명" 중복 제거
      const title = rawTitle.replace(/\s*-\s*[^-]+$/, '').trim() || rawTitle
      const link = linkMatch ? decodeHtmlEntities(linkMatch[1]) : ''
      let pubDate = ''
      if (pubMatch) {
        const dt = new Date(decodeHtmlEntities(pubMatch[1]))
        if (!isNaN(dt.getTime())) {
          const kst = new Date(dt.getTime() + 9 * 60 * 60 * 1000)
          pubDate = `${kst.getUTCMonth() + 1}/${kst.getUTCDate()}`
        }
      }
      if (title && !seen.has(title)) {
        seen.add(title)
        items.push({ title, link, source, pub_date: pubDate })
      }
    }
  } catch (err) {
    console.warn('Stock news RSS failed:', cleanName, err)
  }

  return items
}

async function buildSingleStockSnapshot(row: { id?: string; symbol: string; name: string }) {
  const [quote, news] = await Promise.all([
    fetchYahooQuote(row.symbol, row.name),
    fetchStockNews(row.name, row.symbol),
  ])
  return {
    id: row.id || row.symbol,
    symbol: row.symbol,
    name: row.name,
    price: quote?.price ?? null,
    prev_close: quote?.prev_close ?? null,
    change: quote?.change ?? null,
    change_pct: quote?.change_pct ?? null,
    currency: quote?.currency || (row.symbol.endsWith('.KS') || row.symbol.endsWith('.KQ') ? 'KRW' : 'USD'),
    day_high: quote?.day_high ?? null,
    day_low: quote?.day_low ?? null,
    news,
    updated_at: new Date().toISOString(),
  }
}

async function collectWatchlistSnapshots(supabaseUrl: string, dbHeaders: Record<string, string>) {
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/secretary_watchlist?order=sort_order.asc,created_at.asc&select=id,symbol,name`,
      { headers: dbHeaders }
    )
    if (!res.ok) return []
    const rows = await res.json()
    if (!Array.isArray(rows) || rows.length === 0) return []
    return await Promise.all(rows.map((r) => buildSingleStockSnapshot(r)))
  } catch (err) {
    console.warn('collectWatchlistSnapshots failed:', err)
    return []
  }
}

async function patchBriefingWatchlist(
  supabaseUrl: string,
  dbHeaders: Record<string, string>,
  targetDate: string,
  watchlist: unknown[]
) {
  try {
    const getRes = await fetch(
      `${supabaseUrl}/rest/v1/secretary_briefings?briefing_date=eq.${targetDate}&select=economy_json`,
      { headers: dbHeaders }
    )
    if (!getRes.ok) return
    const rows = await getRes.json()
    if (!Array.isArray(rows) || rows.length === 0) return
    const currentEconomy = rows[0]?.economy_json || {}
    await fetch(`${supabaseUrl}/rest/v1/secretary_briefings?briefing_date=eq.${targetDate}`, {
      method: 'PATCH',
      headers: dbHeaders,
      body: JSON.stringify({
        economy_json: {
          ...currentEconomy,
          watchlist,
          watchlist_updated_at: new Date().toISOString(),
        },
      }),
    })
  } catch (err) {
    console.warn('patchBriefingWatchlist failed:', err)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim()

    const body = await req.json().catch(() => ({}))
    const targetDate = typeof body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : getTodayKst()
    const force = Boolean(body?.force)

    const dbHeaders = {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    }

    // --------------------------------------------------------
    // Action A: 관심종목 추가 (종목명/티커 해석 -> DB 저장 -> 시세 & 뉴스 즉시 조회)
    // --------------------------------------------------------
    if (body?.action === 'add_watchlist') {
      const query = String(body?.query || '').trim()
      if (!query) {
        return jsonResponse({ error: '추가할 종목명 또는 티커를 입력해 주세요.' }, 400)
      }
      const resolved = await resolveStockSymbol(query)
      if (!resolved) {
        return jsonResponse(
          { error: `'${query}' 종목을 찾지 못했습니다. (예: 삼성전자, SK하이닉스, TSLA, NVDA, 005930)` },
          404
        )
      }

      const saveRes = await fetch(`${supabaseUrl}/rest/v1/secretary_watchlist?on_conflict=symbol`, {
        method: 'POST',
        headers: {
          ...dbHeaders,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify([{ symbol: resolved.symbol, name: resolved.name }]),
      })
      if (!saveRes.ok) {
        const errText = await saveRes.text().catch(() => '')
        return jsonResponse(
          { error: `관심종목 저장 실패 (secretary_watchlist 테이블 생성 여부를 확인하세요): ${errText}` },
          500
        )
      }
      const savedRows = await saveRes.json()
      const savedRow = savedRows?.[0] || resolved
      const allSnapshots = await collectWatchlistSnapshots(supabaseUrl, dbHeaders)
      await patchBriefingWatchlist(supabaseUrl, dbHeaders, targetDate, allSnapshots)
      return jsonResponse({
        ok: true,
        added: savedRow,
        watchlist: allSnapshots,
        watchlist_updated_at: new Date().toISOString(),
      })
    }

    // --------------------------------------------------------
    // Action B: 관심종목 시세 & 최근 관련뉴스만 빠르게 새로고침 (Gemini 미호출)
    // --------------------------------------------------------
    if (body?.action === 'refresh_watchlist') {
      const allSnapshots = await collectWatchlistSnapshots(supabaseUrl, dbHeaders)
      await patchBriefingWatchlist(supabaseUrl, dbHeaders, targetDate, allSnapshots)
      return jsonResponse({
        ok: true,
        watchlist: allSnapshots,
        watchlist_updated_at: new Date().toISOString(),
      })
    }

    // 0. 캐시 조회 (force=false 이고 오늘자 브리핑이 이미 있으면 즉시 반환)
    if (!force) {
      const cacheRes = await fetch(
        `${supabaseUrl}/rest/v1/secretary_briefings?briefing_date=eq.${targetDate}&select=*`,
        { headers: dbHeaders }
      )
      if (cacheRes.ok) {
        const rows = await cacheRes.json()
        if (Array.isArray(rows) && rows.length > 0) {
          return jsonResponse({ cached: true, data: rows[0] })
        }
      }
    }

    if (!geminiApiKey) {
      return jsonResponse(
        { error: 'GEMINI_API_KEY Secret이 Supabase Edge Functions에 설정되지 않았습니다.' },
        500
      )
    }

    // 1. 날씨, 경제 RSS, 관심종목(시세+뉴스), 오늘 식단, 오늘 일정을 병렬 수집
    const [weather, headlines, watchlistSnapshots, mealRes, schedRes] = await Promise.all([
      fetchAsanWeather(),
      fetchEconomyHeadlines(),
      collectWatchlistSnapshots(supabaseUrl, dbHeaders),
      fetch(`${supabaseUrl}/rest/v1/secretary_meals?meal_date=eq.${targetDate}&select=*`, {
        headers: dbHeaders,
      }),
      fetch(
        `${supabaseUrl}/rest/v1/secretary_schedules?schedule_date=eq.${targetDate}&order=schedule_time.asc&select=*`,
        { headers: dbHeaders }
      ),
    ])

    const meals = mealRes.ok ? await mealRes.json() : []
    const todayMeal = Array.isArray(meals) && meals.length > 0 ? meals[0] : null
    const schedules = schedRes.ok ? await schedRes.json() : []

    // 2. Gemini 3.8 Flash 단 1회 호출로 종합 브리핑 JSON 생성
    const prompt = `
당신은 한국 가정의 유능하고 다정한 개인 일상 비서입니다.
아래 오늘(${targetDate})의 데이터를 종합 분석하여 반드시 유효한 JSON 객체만 반환하세요.

[1. 오늘의 날씨 - 충남 아산시]
${JSON.stringify(weather, null, 2)}

[2. 오늘의 아이 어린이집 식단]
${todayMeal ? JSON.stringify(todayMeal, null, 2) : '등록된 식단 없음 (일반 유아 균형 저녁 식단 기준으로 추천)'}

[3. 오늘의 개인 및 육아 일정]
${schedules.length > 0 ? JSON.stringify(schedules, null, 2) : '등록된 일정 없음'}

[4. 오늘의 국내외 경제·증시 뉴스 헤드라인]
${headlines.length > 0 ? headlines.map((h, i) => `${i + 1}. [${h.source}] ${h.title}`).join('\n') : '수집된 뉴스 없음'}

반드시 아래 JSON 스키마를 정확히 지켜서 한국어로 작성하세요:
{
  "greeting": "오늘 하루를 여는 한 줄 핵심 인사 및 요약 (50자 이내)",
  "outfit_tip": "충남 아산시 최저/최고 기온, 강수확률, 미세먼지/초미세먼지, 자외선지수에 맞춘 성인 및 아이 옷차림·마스크·우산·선크림 안내 (2~3문장)",
  "nutrition_analysis": "어린이집 점심·간식을 분석해 부족하거나 보충하면 좋은 영양 균형 체크 (2~3문장)",
  "recommended_nutrients": ["보충 필요 영양소 1", "영양소 2", "영양소 3"],
  "recommended_ingredients": ["추천 저녁 재료 1", "재료 2", "재료 3", "재료 4", "재료 5"],
  "recommended_dinner_menus": [
    { "name": "추천 저녁 메뉴 1", "reason": "추천 이유 (한 문장)" },
    { "name": "추천 저녁 메뉴 2", "reason": "추천 이유 (한 문장)" }
  ],
  "schedule_summary": "오늘의 주요 개인/어린이집 일정 및 준비물 리마인드 (일정이 없으면 여유로운 하루 안내)",
  "economy_summary": [
    "국내외 시황 및 경제 리서치 핵심 요약 1",
    "핵심 요약 2",
    "핵심 요약 3",
    "핵심 요약 4"
  ]
}
`.trim()

    const geminiBody = JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: 'application/json',
      },
    })

    const modelsToTry = [GEMINI_MODEL, GEMINI_FALLBACK_MODEL]
    let geminiRes: Response | null = null
    let usedModel = GEMINI_MODEL
    let saw503 = false

    for (const model of modelsToTry) {
      const primaryUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
        geminiApiKey
      )}`
      const vertexUrl = `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(
        geminiApiKey
      )}`

      let done = false
      const maxAttempts = model === GEMINI_MODEL ? 3 : 2
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        let res = await fetch(primaryUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: geminiBody,
        })

        // Vertex AI Express 키(AQ. 등)인 경우 Vertex AI 엔드포인트로 자동 폴백
        if ((res.status === 400 || res.status === 401 || res.status === 403) && geminiApiKey.startsWith('AQ.')) {
          res = await fetch(vertexUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: geminiBody,
          })
        }

        if (res.ok) {
          geminiRes = res
          usedModel = model
          done = true
          break
        }
        if (res.status === 429) {
          // 이 모델의 무료 한도 소진 → 재시도하지 않고 다음(폴백) 모델로 넘어감
          if (!geminiRes || geminiRes.status === 404) geminiRes = res
          break
        }
        if (res.status === 503 || res.status === 502 || res.status === 500) {
          saw503 = true
          geminiRes = res
          usedModel = model
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)))
          continue
        }
        if (res.status === 404) {
          // 폴백 모델이 미지원(404)이면 기존 503 에러를 덮어쓰지 않고 종료
          if (!geminiRes) geminiRes = res
          break
        }
        geminiRes = res
        usedModel = model
        done = true
        break
      }
      if (done) break
    }

    if (!geminiRes) {
      return jsonResponse({ error: 'Gemini API 응답을 받지 못했습니다.' }, 502)
    }

    if (geminiRes.status === 429) {
      return jsonResponse(
        { error: 'Gemini 무료 API 호출 한도(429)에 도달했습니다. 잠시 후 다시 시도해주세요.' },
        429
      )
    }

    if (!geminiRes.ok) {
      if (saw503 || geminiRes.status === 503) {
        return jsonResponse(
          { error: '구글 Gemini 서버가 일시적으로 혼잡합니다(503). 10~20초 뒤 다시 시도해 주세요.' },
          503
        )
      }
      const errText = await geminiRes.text()
      return jsonResponse({ error: `Gemini API 오류 (${geminiRes.status}): ${errText}` }, 502)
    }

    const geminiData = await geminiRes.json()
    const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    let aiBriefing: Record<string, unknown> = {}
    try {
      aiBriefing = JSON.parse(rawText)
    } catch {
      const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
      aiBriefing = JSON.parse(cleaned)
    }

    const economyJson = {
      summary_bullets: Array.isArray(aiBriefing.economy_summary) ? aiBriefing.economy_summary : [],
      headlines,
      watchlist: watchlistSnapshots,
      watchlist_updated_at: new Date().toISOString(),
    }

    const rowPayload = {
      briefing_date: targetDate,
      weather_json: weather,
      economy_json: economyJson,
      ai_briefing_json: aiBriefing,
      model_used: usedModel,
      updated_at: new Date().toISOString(),
    }

    // 3. Supabase DB (secretary_briefings)에 날짜별 캐시 저장 (Upsert)
    const upsertRes = await fetch(
      `${supabaseUrl}/rest/v1/secretary_briefings?on_conflict=briefing_date`,
      {
        method: 'POST',
        headers: {
          ...dbHeaders,
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify([rowPayload]),
      }
    )

    if (!upsertRes.ok) {
      const errText = await upsertRes.text()
      return jsonResponse({ error: `DB 저장 실패: ${errText}` }, 500)
    }

    const savedRows = await upsertRes.json()
    return jsonResponse({ cached: false, data: savedRows?.[0] || rowPayload })
  } catch (err) {
    console.error('secretary-briefing error:', err)
    return jsonResponse({ error: err instanceof Error ? err.message : '알 수 없는 오류' }, 500)
  }
})
