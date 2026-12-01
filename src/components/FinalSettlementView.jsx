import { useMemo, useState } from 'react'
import {
  Receipt,
  CheckCircle2,
  Wallet,
  Coins,
  Users,
  CalendarDays,
  TrendingDown,
  TrendingUp,
  Calculator,
  WalletCards,
  Ban,
} from 'lucide-react'
import { CATEGORIES, CATEGORY_KEYS, won, formatMoney, getCurrency } from '../data'
import SplitSettlementModal from './SplitSettlementModal'
import CheckedSettlementPanel from './CheckedSettlementPanel'

const pct = (v, t) => (t > 0 ? (v / t) * 100 : 0)

const formatShortMoney = (n, currencyCode = 'KRW') => {
  if (!n) return `0${currencyCode === 'KRW' ? '원' : ''}`
  if (currencyCode === 'KRW') {
    const man = n / 10000
    if (Math.abs(n) >= 10000) {
      const formatted = Number.isInteger(man) ? man : Number(man.toFixed(1))
      return `${formatted.toLocaleString()}만원`
    }
    return `${n.toLocaleString()}원`
  }
  return formatMoney(n, currencyCode)
}

export default function FinalSettlementView({
  items = [],
  dayCount = 1,
  headcount = 2,
  dayLabel,
  tripTitle = '여행',
  tripType = 'domestic',
  tripCurrency = 'KRW',
  exchangedAmount = 0,
  isSettled = false,
  settlementData = null,
  onSaveSettlement,
  onClearSettlement,
  isCollected = false,
  collectionData = null,
  onSaveCollection,
  readOnly = false,
}) {
  const [settleModalOpen, setSettleModalOpen] = useState(false)
  const isOverseas = tripType === 'overseas' && tripCurrency !== 'KRW'
  const currencyInfo = getCurrency(tripCurrency)

  const validItems = useMemo(() => items.filter((i) => !i?.isSkipped), [items])
  const skippedCount = useMemo(() => items.filter((i) => Boolean(i?.isSkipped)).length, [items])

  const getActual = (i) =>
    i.actualExpense !== undefined && i.actualExpense !== null && i.actualExpense !== ''
      ? Number(i.actualExpense) || 0
      : 0
  const getExpected = (i) => Number(i.expense || 0)
  const hasActual = (i) =>
    i.actualExpense !== undefined && i.actualExpense !== null && i.actualExpense !== ''

  const isForeignItem = (i) => Boolean(i.currency && i.currency !== 'KRW')
  const isKrwItem = (i) => !i.currency || i.currency === 'KRW'

  // 전체 / 외화 / 원화 최종 합계
  const actualTotal = useMemo(() => validItems.reduce((s, i) => s + getActual(i), 0), [validItems])
  const expectedTotal = useMemo(() => validItems.reduce((s, i) => s + getExpected(i), 0), [validItems])
  const diffTotal = actualTotal - expectedTotal

  const foreignActualTotal = useMemo(
    () => validItems.filter(isForeignItem).reduce((s, i) => s + getActual(i), 0),
    [validItems]
  )
  const foreignExpectedTotal = useMemo(
    () => validItems.filter(isForeignItem).reduce((s, i) => s + getExpected(i), 0),
    [validItems]
  )
  const krwActualTotal = useMemo(
    () => validItems.filter(isKrwItem).reduce((s, i) => s + getActual(i), 0),
    [validItems]
  )
  const krwExpectedTotal = useMemo(
    () => validItems.filter(isKrwItem).reduce((s, i) => s + getExpected(i), 0),
    [validItems]
  )

  const actualEnteredCount = useMemo(() => validItems.filter(hasActual).length, [validItems])

  // 회비 / 환전 최종 잔액 (타임라인에서 체크된 항목만 차감)
  const feeActualTotal = useMemo(
    () => validItems.filter((i) => i.deductFrom === 'fee').reduce((s, i) => s + getActual(i), 0),
    [validItems]
  )
  const feeForeignActual = useMemo(
    () =>
      validItems
        .filter((i) => i.deductFrom === 'fee' && isForeignItem(i))
        .reduce((s, i) => s + getActual(i), 0),
    [validItems]
  )
  const feeKrwActual = useMemo(
    () =>
      validItems
        .filter((i) => i.deductFrom === 'fee' && isKrwItem(i))
        .reduce((s, i) => s + getActual(i), 0),
    [validItems]
  )
  const exchangeActualTotal = useMemo(
    () =>
      validItems.filter((i) => i.deductFrom === 'exchange').reduce((s, i) => s + getActual(i), 0),
    [validItems]
  )

  const isDualCollection = Boolean(
    isOverseas &&
      collectionData &&
      collectionData.isDual !== false &&
      (collectionData.isDual ||
        collectionData.foreignCollected !== undefined ||
        collectionData.krwCollected !== undefined)
  )
  const collectedTotalAmount = Number(collectionData?.totalCollected) || 0
  const collectedCurrency = collectionData?.currency || (isOverseas ? tripCurrency : 'KRW')
  const collectedBalance = collectedTotalAmount - (isOverseas && collectedCurrency !== 'KRW' ? feeForeignActual : isOverseas ? feeKrwActual : feeActualTotal)
  const dualForeignBalance = (Number(collectionData?.foreignCollected) || 0) - feeForeignActual
  const dualKrwBalance = (Number(collectionData?.krwCollected) || 0) - feeKrwActual

  const exchangeNum = Number(exchangedAmount) || 0
  const exchangeBalance = exchangeNum - exchangeActualTotal

  // 일차별 최종 결산 요약
  const dailySummary = useMemo(() => {
    return Array.from({ length: dayCount }, (_, idx) => {
      const d = idx + 1
      const dayList = validItems.filter((i) => Number(i.day) === d)
      const act = dayList.reduce((s, i) => s + getActual(i), 0)
      const exp = dayList.reduce((s, i) => s + getExpected(i), 0)
      const fAct = dayList.filter(isForeignItem).reduce((s, i) => s + getActual(i), 0)
      const kAct = dayList.filter(isKrwItem).reduce((s, i) => s + getActual(i), 0)
      return { day: d, count: dayList.length, act, exp, fAct, kAct }
    })
  }, [validItems, dayCount])

  // 카테고리별 최종 실제 지출 요약
  const categorySummary = useMemo(() => {
    return CATEGORY_KEYS.map((k) => {
      const list = validItems.filter((i) => i.category === k)
      const act = list.reduce((s, i) => s + getActual(i), 0)
      const exp = list.reduce((s, i) => s + getExpected(i), 0)
      const fAct = list.filter(isForeignItem).reduce((s, i) => s + getActual(i), 0)
      const kAct = list.filter(isKrwItem).reduce((s, i) => s + getActual(i), 0)
      return { key: k, cat: CATEGORIES[k], count: list.length, act, exp, fAct, kAct }
    })
      .filter((row) => row.act > 0 || row.exp > 0)
      .sort((a, b) => b.act - a.act || b.exp - a.exp)
  }, [validItems])

  const safeHeadcount = Math.max(1, Number(headcount) || 1)

  // 카테고리별 지출 비율 바 데이터 (실시간 정산에서 최종 결산으로 이동)
  const isActualStarted = actualTotal > 0
  const allCatActualSums = useMemo(() => {
    const m = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0]))
    validItems.forEach((i) => {
      const act = getActual(i)
      if (act > 0 && m[i.category] !== undefined) m[i.category] += act
    })
    return m
  }, [validItems])
  const allCatExpectedSums = useMemo(() => {
    const m = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0]))
    validItems.forEach((i) => {
      const exp = getExpected(i)
      if (exp > 0 && m[i.category] !== undefined) m[i.category] += exp
    })
    return m
  }, [validItems])
  const baseTotalForBar = isActualStarted ? actualTotal : expectedTotal
  const baseSumsForBar = isActualStarted ? allCatActualSums : allCatExpectedSums
  const sortedAllCats = useMemo(
    () =>
      CATEGORY_KEYS.filter((k) => baseSumsForBar[k] > 0).sort(
        (a, b) => baseSumsForBar[b] - baseSumsForBar[a]
      ),
    [baseSumsForBar]
  )

  const isForeignActualStarted = foreignActualTotal > 0
  const foreignCatActualSums = useMemo(() => {
    const m = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0]))
    validItems.filter(isForeignItem).forEach((i) => {
      const act = getActual(i)
      if (act > 0 && m[i.category] !== undefined) m[i.category] += act
    })
    return m
  }, [validItems])
  const foreignCatExpectedSums = useMemo(() => {
    const m = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0]))
    validItems.filter(isForeignItem).forEach((i) => {
      const exp = getExpected(i)
      if (exp > 0 && m[i.category] !== undefined) m[i.category] += exp
    })
    return m
  }, [validItems])
  const baseForeignTotalForBar = isForeignActualStarted ? foreignActualTotal : foreignExpectedTotal
  const baseForeignSumsForBar = isForeignActualStarted ? foreignCatActualSums : foreignCatExpectedSums
  const sortedForeignCats = useMemo(
    () =>
      CATEGORY_KEYS.filter((k) => baseForeignSumsForBar[k] > 0).sort(
        (a, b) => baseForeignSumsForBar[b] - baseForeignSumsForBar[a]
      ),
    [baseForeignSumsForBar]
  )

  const isKrwActualStarted = krwActualTotal > 0
  const krwCatActualSums = useMemo(() => {
    const m = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0]))
    validItems.filter(isKrwItem).forEach((i) => {
      const act = getActual(i)
      if (act > 0 && m[i.category] !== undefined) m[i.category] += act
    })
    return m
  }, [validItems])
  const krwCatExpectedSums = useMemo(() => {
    const m = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, 0]))
    validItems.filter(isKrwItem).forEach((i) => {
      const exp = getExpected(i)
      if (exp > 0 && m[i.category] !== undefined) m[i.category] += exp
    })
    return m
  }, [validItems])
  const baseKrwTotalForBar = isKrwActualStarted ? krwActualTotal : krwExpectedTotal
  const baseKrwSumsForBar = isKrwActualStarted ? krwCatActualSums : krwCatExpectedSums
  const sortedKrwCats = useMemo(
    () =>
      CATEGORY_KEYS.filter((k) => baseKrwSumsForBar[k] > 0).sort(
        (a, b) => baseKrwSumsForBar[b] - baseKrwSumsForBar[a]
      ),
    [baseKrwSumsForBar]
  )

  return (
    <div className="space-y-5">
      {/* ======================================================== */}
      {/* 1. 최종 결산 요약 히어로 카드 */}
      {/* ======================================================== */}
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/90 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-600 text-white shadow-sm shadow-indigo-500/20">
              <Receipt className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-slate-900">여행 최종 결산</h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-black ring-1 ${
                    isSettled
                      ? 'bg-amber-100 text-amber-900 ring-amber-300'
                      : 'bg-slate-100 text-slate-600 ring-slate-200'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {isSettled ? '최종 정산완료' : '결산 진행중'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {tripTitle} · 총 {safeHeadcount}명 · 실제 입력 {actualEnteredCount}건 / 방문 제외 {skippedCount}건
              </p>
            </div>
          </div>

          {!readOnly && (
            <button
              type="button"
              onClick={() => setSettleModalOpen(true)}
              className="flex items-center gap-1.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-xs font-black text-white shadow-sm shadow-indigo-500/20 transition active:scale-95"
            >
              <Calculator className="h-4 w-4" />
              <span>{isSettled ? '최종 정산 수정' : '1/N 최종 정산하기'}</span>
            </button>
          )}
        </div>

        {/* 총 실제 지출 / 예상 대비 차이 / 1인당 최종 부담액 */}
        {isOverseas ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl bg-indigo-50/70 p-4 ring-1 ring-indigo-200/70">
              <span className="flex items-center gap-1 text-[11px] font-bold text-indigo-700">
                <Coins className="h-3.5 w-3.5" /> 현지 외화 최종 지출 ({currencyInfo.code})
              </span>
              <p className="mt-1.5 text-2xl font-black text-slate-900 tabular-nums">
                {formatMoney(foreignActualTotal, tripCurrency)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 font-semibold">
                예상 {formatMoney(foreignExpectedTotal, tripCurrency)}
              </p>
            </div>

            <div className="rounded-2xl bg-emerald-50/70 p-4 ring-1 ring-emerald-200/70">
              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                <Wallet className="h-3.5 w-3.5" /> 원화(KRW) 최종 지출
              </span>
              <p className="mt-1.5 text-2xl font-black text-slate-900 tabular-nums">
                {won(krwActualTotal)}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 font-semibold">
                예상 {won(krwExpectedTotal)}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
              <span className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                <Users className="h-3.5 w-3.5 text-indigo-500" /> 1인당 현지 외화 ({safeHeadcount}명)
              </span>
              <p className="mt-1.5 text-2xl font-black text-indigo-700 tabular-nums">
                {formatMoney(Math.round(foreignActualTotal / safeHeadcount), tripCurrency)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">실제 외화 지출 1/N 기준</p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
              <span className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                <Users className="h-3.5 w-3.5 text-emerald-600" /> 1인당 원화 ({safeHeadcount}명)
              </span>
              <p className="mt-1.5 text-2xl font-black text-emerald-700 tabular-nums">
                {won(Math.round(krwActualTotal / safeHeadcount))}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">실제 원화 지출 1/N 기준</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-indigo-50/70 p-4 ring-1 ring-indigo-200/70">
              <span className="flex items-center gap-1 text-[11px] font-bold text-indigo-700">
                <Wallet className="h-3.5 w-3.5" /> 최종 실제 지출 총액
              </span>
              <p className="mt-1.5 text-2xl sm:text-3xl font-black text-slate-900 tabular-nums">
                {won(actualTotal)}
              </p>
              <p className="mt-1 text-xs text-slate-500 font-semibold">
                당초 예상 경비: {won(expectedTotal)}
              </p>
            </div>

            <div
              className={`rounded-2xl p-4 ring-1 ${
                diffTotal > 0
                  ? 'bg-rose-50/70 ring-rose-200'
                  : diffTotal < 0
                  ? 'bg-emerald-50/70 ring-emerald-200'
                  : 'bg-slate-50 ring-slate-200'
              }`}
            >
              <span className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                {diffTotal > 0 ? (
                  <TrendingUp className="h-3.5 w-3.5 text-rose-600" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 text-emerald-600" />
                )}
                예산 대비 최종 손익
              </span>
              <p
                className={`mt-1.5 text-2xl sm:text-3xl font-black tabular-nums ${
                  diffTotal > 0
                    ? 'text-rose-700'
                    : diffTotal < 0
                    ? 'text-emerald-700'
                    : 'text-slate-800'
                }`}
              >
                {diffTotal > 0
                  ? `+${won(diffTotal)} 초과`
                  : diffTotal < 0
                  ? `-${won(Math.abs(diffTotal))} 절약`
                  : '0원 일치'}
              </p>
              <p className="mt-1 text-xs text-slate-500">전체 본 일정 실제 vs 예상 비교</p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/80">
              <span className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                <Users className="h-3.5 w-3.5 text-indigo-600" /> 1인당 최종 부담액 ({safeHeadcount}명)
              </span>
              <p className="mt-1.5 text-2xl sm:text-3xl font-black text-indigo-700 tabular-nums">
                {won(Math.round(actualTotal / safeHeadcount))}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                실제 지출 총액 ÷ {safeHeadcount}명
              </p>
            </div>
          </div>
        )}
      </section>

      {/* ======================================================== */}
      {/* 1-2. 카테고리별 지출 비율 바 & 범례 (실시간 정산에서 이동) */}
      {/* ======================================================== */}
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/90 sm:p-6 space-y-5">
        {isOverseas ? (
          <>
            <div>
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
                <span className="flex items-center gap-1 font-bold text-indigo-700">
                  <Coins className="h-3.5 w-3.5" />
                  현지 외화 ({currencyInfo.symbol}) 지출 비율 ({isForeignActualStarted ? '실제 외화 기준' : '예상 외화 기준'})
                </span>
                <span>{sortedForeignCats.length}개 카테고리</span>
              </div>
              <div className="flex h-10 w-full overflow-hidden rounded-2xl bg-slate-100 p-1 ring-1 ring-slate-200 shadow-inner">
                {sortedForeignCats.map((k) => {
                  const catObj = CATEGORIES[k]
                  const p = pct(baseForeignSumsForBar[k], baseForeignTotalForBar)
                  if (p <= 0) return null
                  return (
                    <div
                      key={k}
                      className={`${catObj.bar} relative flex h-full items-center justify-center transition-all duration-300 first:rounded-l-xl last:rounded-r-xl`}
                      style={{ width: `${p}%`, minWidth: p > 2 ? '14px' : '4px' }}
                      title={`${catObj.label}: ${formatMoney(baseForeignSumsForBar[k], tripCurrency)} (${p.toFixed(1)}%)`}
                    >
                      {p >= 5 && (
                        <span className="truncate px-1 text-[11px] font-extrabold text-white drop-shadow-sm select-none">
                          {catObj.label}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                {sortedForeignCats.map((k) => {
                  const catObj = CATEGORIES[k]
                  const val = baseForeignSumsForBar[k]
                  const p = pct(val, baseForeignTotalForBar)
                  return (
                    <span
                      key={k}
                      className="flex shrink-0 items-center gap-1 rounded-md sm:rounded-xl bg-slate-100 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-slate-700 ring-1 ring-slate-200/60"
                    >
                      <span className={`h-1.5 w-1.5 sm:h-2.5 sm:w-2.5 rounded-full ${catObj.bar}`} />
                      <span>{catObj.label}</span>
                      <span className="font-bold tabular-nums text-slate-900">
                        {formatMoney(val, tripCurrency)}
                      </span>
                      <span className="text-[9px] sm:text-[10px] opacity-75">({p.toFixed(0)}%)</span>
                    </span>
                  )
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
                <span className="flex items-center gap-1 font-bold text-slate-700">
                  <Wallet className="h-3.5 w-3.5 text-slate-600" />
                  원화 (₩) 지출 비율 ({isKrwActualStarted ? '실제 원화 기준' : '예상 원화 기준'})
                </span>
                <span>{sortedKrwCats.length}개 카테고리</span>
              </div>
              <div className="flex h-10 w-full overflow-hidden rounded-2xl bg-slate-100 p-1 ring-1 ring-slate-200 shadow-inner">
                {sortedKrwCats.map((k) => {
                  const catObj = CATEGORIES[k]
                  const p = pct(baseKrwSumsForBar[k], baseKrwTotalForBar)
                  if (p <= 0) return null
                  return (
                    <div
                      key={k}
                      className={`${catObj.bar} relative flex h-full items-center justify-center transition-all duration-300 first:rounded-l-xl last:rounded-r-xl`}
                      style={{ width: `${p}%`, minWidth: p > 2 ? '14px' : '4px' }}
                      title={`${catObj.label}: ${won(baseKrwSumsForBar[k])} (${p.toFixed(1)}%)`}
                    >
                      {p >= 5 && (
                        <span className="truncate px-1 text-[11px] font-extrabold text-white drop-shadow-sm select-none">
                          {catObj.label}
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                {sortedKrwCats.map((k) => {
                  const catObj = CATEGORIES[k]
                  const val = baseKrwSumsForBar[k]
                  const p = pct(val, baseKrwTotalForBar)
                  return (
                    <span
                      key={k}
                      className="flex shrink-0 items-center gap-1 rounded-md sm:rounded-xl bg-slate-100 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-slate-700 ring-1 ring-slate-200/60"
                    >
                      <span className={`h-1.5 w-1.5 sm:h-2.5 sm:w-2.5 rounded-full ${catObj.bar}`} />
                      <span>{catObj.label}</span>
                      <span className="font-bold tabular-nums text-slate-900">
                        {formatShortMoney(val, 'KRW')}
                      </span>
                      <span className="text-[9px] sm:text-[10px] opacity-75">({p.toFixed(0)}%)</span>
                    </span>
                  )
                })}
              </div>
            </div>
          </>
        ) : (
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
              <span className="font-bold text-slate-700">
                카테고리별 지출 비율 ({isActualStarted ? '실제 지출액 기준' : '예상 지출액 기준'})
              </span>
              <span>{sortedAllCats.length}개 카테고리</span>
            </div>
            <div className="flex h-11 w-full overflow-hidden rounded-2xl bg-slate-100 p-1 ring-1 ring-slate-200 shadow-inner">
              {sortedAllCats.map((k) => {
                const catObj = CATEGORIES[k]
                const p = pct(baseSumsForBar[k], baseTotalForBar)
                if (p <= 0) return null
                return (
                  <div
                    key={k}
                    className={`${catObj.bar} relative flex h-full items-center justify-center transition-all duration-300 first:rounded-l-xl last:rounded-r-xl`}
                    style={{ width: `${p}%`, minWidth: p > 2 ? '14px' : '4px' }}
                    title={`${catObj.label}: ${won(baseSumsForBar[k])} (${p.toFixed(1)}%)`}
                  >
                    {p >= 4 && (
                      <span className="truncate px-1 text-[11px] font-extrabold text-white drop-shadow-sm select-none">
                        {catObj.label}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="mt-2.5 sm:mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
              {sortedAllCats.map((k) => {
                const catObj = CATEGORIES[k]
                const val = baseSumsForBar[k]
                const p = pct(val, baseTotalForBar)
                return (
                  <span
                    key={k}
                    className="flex shrink-0 items-center gap-1 rounded-md sm:rounded-xl bg-slate-100 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-slate-700 ring-1 ring-slate-200/60"
                  >
                    <span className={`h-1.5 w-1.5 sm:h-2.5 sm:w-2.5 rounded-full ${catObj.bar}`} />
                    <span>{catObj.label}</span>
                    <span className="font-bold tabular-nums text-slate-900">
                      {formatShortMoney(val, 'KRW')}
                    </span>
                    <span className="text-[9px] sm:text-[10px] opacity-75">({p.toFixed(0)}%)</span>
                  </span>
                )
              })}
            </div>
          </div>
        )}
      </section>

      {/* ======================================================== */}
      {/* 2. 회비 · 환전 최종 잔액 정산 (등록된 경우) */}
      {/* ======================================================== */}
      {(isCollected || exchangeNum > 0) && (
        <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/90 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <WalletCards className="h-4.5 w-4.5 text-emerald-600" />
            <h3 className="text-sm font-extrabold text-slate-900">회비 · 환전 최종 잔액</h3>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {isCollected && collectionData && (
              <div className="rounded-2xl bg-emerald-50/50 p-4 ring-1 ring-emerald-200/70 space-y-2">
                <p className="text-xs font-extrabold text-emerald-900">최종 남은 회비 (환급/정산 기준)</p>
                {isDualCollection ? (
                  <div className="space-y-1 text-sm font-black tabular-nums">
                    <p className={dualForeignBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}>
                      외화: {formatMoney(dualForeignBalance, tripCurrency)}{' '}
                      <span className="text-xs font-semibold text-slate-500">
                        (1인당 {formatMoney(Math.round(dualForeignBalance / safeHeadcount), tripCurrency)})
                      </span>
                    </p>
                    <p className={dualKrwBalance < 0 ? 'text-rose-600' : 'text-teal-700'}>
                      원화: {won(dualKrwBalance)}{' '}
                      <span className="text-xs font-semibold text-slate-500">
                        (1인당 {won(Math.round(dualKrwBalance / safeHeadcount))})
                      </span>
                    </p>
                  </div>
                ) : (
                  <div>
                    <p
                      className={`text-xl font-black tabular-nums ${
                        collectedBalance < 0 ? 'text-rose-600' : 'text-emerald-700'
                      }`}
                    >
                      {formatMoney(collectedBalance, collectedCurrency)}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      1인당 {collectedBalance >= 0 ? '환급액' : '추가 분담액'}:{' '}
                      <strong className="text-slate-800">
                        {formatMoney(Math.round(Math.abs(collectedBalance) / safeHeadcount), collectedCurrency)}
                      </strong>
                    </p>
                  </div>
                )}
              </div>
            )}

            {exchangeNum > 0 && (
              <div className="rounded-2xl bg-amber-50/50 p-4 ring-1 ring-amber-200/70 space-y-2">
                <p className="text-xs font-extrabold text-amber-900">최종 남은 환전 금액</p>
                <p
                  className={`text-xl font-black tabular-nums ${
                    exchangeBalance < 0 ? 'text-rose-600' : 'text-amber-800'
                  }`}
                >
                  {formatMoney(exchangeBalance, tripCurrency)}
                </p>
                <p className="text-xs text-slate-500">
                  환전액 {formatMoney(exchangeNum, tripCurrency)} − 환전 차감 지출{' '}
                  {formatMoney(exchangeActualTotal, tripCurrency)}
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* 3. 일차별 & 카테고리별 최종 지출 리포트 */}
      {/* ======================================================== */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* 좌측 6칸: 일차별 결산 */}
        <section className="lg:col-span-6 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/90 space-y-3">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <CalendarDays className="h-4 w-4 text-indigo-600" />
            <h3 className="text-sm font-extrabold text-slate-900">일차별 최종 지출</h3>
          </div>

          <div className="divide-y divide-slate-100">
            {dailySummary.map((row) => (
              <div key={row.day} className="flex items-center justify-between py-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-indigo-50 px-2 py-1 font-black text-indigo-700">
                    {row.day}일차
                  </span>
                  <span className="font-semibold text-slate-500">{dayLabel?.(row.day)}</span>
                  <span className="text-[11px] text-slate-400">({row.count}건)</span>
                </div>
                <div className="text-right tabular-nums">
                  {isOverseas ? (
                    <>
                      <p className="font-extrabold text-indigo-700">
                        {formatMoney(row.fAct, tripCurrency)}
                      </p>
                      <p className="text-[11px] font-bold text-emerald-700">{won(row.kAct)}</p>
                    </>
                  ) : (
                    <>
                      <p className="font-extrabold text-slate-900">{won(row.act)}</p>
                      <p className="text-[11px] text-slate-400">예상 {won(row.exp)}</p>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 우측 6칸: 카테고리별 결산 */}
        <section className="lg:col-span-6 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/90 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-extrabold text-slate-900">카테고리별 최종 지출</h3>
            {skippedCount > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                <Ban className="h-3 w-3" /> 건너뜀 {skippedCount}건 제외
              </span>
            )}
          </div>

          {categorySummary.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">지출 내역이 없습니다.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {categorySummary.map(({ key, cat, count, act, exp, fAct, kAct }) => {
                const Icon = cat.icon
                const share = actualTotal > 0 ? Math.round((act / actualTotal) * 100) : 0
                return (
                  <div key={key} className="flex items-center justify-between py-2.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className={`grid h-7 w-7 place-items-center rounded-lg ${cat.soft}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div>
                        <p className="font-extrabold text-slate-800">{cat.label}</p>
                        <p className="text-[10px] text-slate-400">
                          {count}건{!isOverseas && actualTotal > 0 ? ` · ${share}%` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      {isOverseas ? (
                        <>
                          <p className="font-extrabold text-indigo-700">
                            {formatMoney(fAct, tripCurrency)}
                          </p>
                          <p className="text-[11px] font-bold text-emerald-700">{won(kAct)}</p>
                        </>
                      ) : (
                        <>
                          <p className="font-extrabold text-slate-900">{won(act)}</p>
                          <p className="text-[11px] text-slate-400">예상 {won(exp)}</p>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* ======================================================== */}
      {/* 4. 최종 결산 하단 통합 카드 (체크된 일정 정산 요약 + 필터 선택 + 카테고리별 지출 금액 + 상세내역) */}
      {/* ======================================================== */}
      <CheckedSettlementPanel
        items={items}
        dayCount={dayCount}
        dayLabel={dayLabel}
        tripType={tripType}
        tripCurrency={tripCurrency}
        readOnly={readOnly}
        onOpenSettle={() => setSettleModalOpen(true)}
        showActionButtons={!readOnly}
      />

      {/* 1/N 최종 정산 모달 */}
      {!readOnly && (
        <SplitSettlementModal
          open={settleModalOpen}
          onClose={() => setSettleModalOpen(false)}
          isCollection={false}
          total={actualTotal}
          foreignTotal={foreignActualTotal}
          krwTotal={krwActualTotal}
          defaultHeadcount={safeHeadcount}
          tripTitle={`${tripTitle} 최종 결산`}
          isSettled={isSettled}
          initialData={settlementData}
          onSave={(data) => {
            onSaveSettlement?.(data)
            setSettleModalOpen(false)
          }}
          onClear={() => {
            onClearSettlement?.()
            setSettleModalOpen(false)
          }}
          tripType={tripType}
          tripCurrency={tripCurrency}
          collectionData={collectionData}
          onSaveCollection={(data) => {
            onSaveCollection?.(data)
            setSettleModalOpen(false)
          }}
        />
      )}
    </div>
  )
}
