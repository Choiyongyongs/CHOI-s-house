import { useMemo, useState } from 'react'
import {
  Wallet,
  Clock,
  ReceiptText,
  CalendarDays,
  Check,
  TrendingUp,
  Calculator,
  WalletCards,
  CheckSquare,
  Square,
  Coins,
} from 'lucide-react'
import { CATEGORIES, CATEGORY_KEYS, won, formatMoney, getCurrency } from '../data'
import { CategoryBadge } from './ScheduleCard'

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

/**
 * [체크된 일정 정산 요약 + 필터 선택 + 카테고리별 지출 금액] 통합 카드 + 하단 지출 상세내역
 * - 실시간 정산 탭과 최종 결산 탭 하단에서 공용으로 사용
 */
export default function CheckedSettlementPanel({
  items = [],
  dayCount = 1,
  dayLabel,
  tripType = 'domestic',
  tripCurrency = 'KRW',
  readOnly = false,
  onOpenCollection = null,
  onOpenSettle = null,
  showActionButtons = true,
  showDetailList = true,
}) {
  const isOverseas = tripType === 'overseas' && tripCurrency !== 'KRW'
  const currencyInfo = getCurrency(tripCurrency)

  const [selectedDays, setSelectedDays] = useState(['all'])
  const [amountFilter, setAmountFilter] = useState('all') // 'all' | 'actual' | 'expected'
  const [selectedCats, setSelectedCats] = useState([])

  const getActual = (i) => {
    if (i?.isSkipped) return 0
    return i.actualExpense !== undefined && i.actualExpense !== null && i.actualExpense !== ''
      ? Number(i.actualExpense)
      : 0
  }
  const getExpected = (i) => {
    if (i?.isSkipped) return 0
    return Number(i.expense || 0)
  }

  const isForeignItem = (i) => Boolean(i.currency && i.currency !== 'KRW')
  const isKrwItem = (i) => !i.currency || i.currency === 'KRW'

  const [selectedItemIds, setSelectedItemIds] = useState(() => {
    const initialIds = (items || [])
      .filter((i) => {
        if (i?.isSkipped) return false
        const act =
          i.actualExpense !== undefined && i.actualExpense !== null && i.actualExpense !== ''
            ? Number(i.actualExpense)
            : 0
        const exp = Number(i.expense || 0)
        return act > 0 || exp > 0
      })
      .map((i) => i.id)
    return new Set(initialIds)
  })

  const filterByAmountMode = (list, mode = amountFilter) => {
    return list.filter((i) => {
      const act = getActual(i)
      const exp = getExpected(i)
      if (mode === 'actual') return act > 0
      if (mode === 'expected') return exp > 0
      return act > 0 || exp > 0
    })
  }

  const dayFilteredItems = useMemo(() => {
    if (selectedDays.includes('all')) return items
    return items.filter((i) => selectedDays.includes(i.day))
  }, [items, selectedDays])

  const handleToggleDay = (dayNum) => {
    let nextDays
    if (dayNum === 'all') {
      nextDays = ['all']
    } else {
      const next = selectedDays.filter((d) => d !== 'all')
      const exists = next.includes(dayNum)
      const updated = exists ? next.filter((d) => d !== dayNum) : [...next, dayNum].sort((a, b) => a - b)
      nextDays = updated.length === 0 ? ['all'] : updated
    }
    setSelectedDays(nextDays)

    const nextDayItems = nextDays.includes('all')
      ? items
      : items.filter((i) => nextDays.includes(i.day))
    const nextVisible = filterByAmountMode(nextDayItems, amountFilter).filter((i) =>
      selectedCats.length === 0 ? true : selectedCats.includes(i.category)
    )
    setSelectedItemIds(new Set(nextVisible.map((i) => i.id)))
  }

  const handleAmountFilterChange = (nextMode) => {
    setAmountFilter(nextMode)
    const nextVisible = filterByAmountMode(dayFilteredItems, nextMode).filter((i) =>
      selectedCats.length === 0 ? true : selectedCats.includes(i.category)
    )
    setSelectedItemIds(new Set(nextVisible.map((i) => i.id)))
  }

  const handleToggleCategory = (catKey) => {
    const amountFilteredDayList = filterByAmountMode(dayFilteredItems, amountFilter)

    if (catKey === 'all') {
      setSelectedCats([])
      setSelectedItemIds(new Set(amountFilteredDayList.map((i) => i.id)))
      return
    }

    const isAlreadySelected = selectedCats.includes(catKey)
    const nextCats = isAlreadySelected
      ? selectedCats.filter((k) => k !== catKey)
      : [...selectedCats, catKey]
    setSelectedCats(nextCats)

    if (!isAlreadySelected) {
      const catIds = amountFilteredDayList.filter((i) => i.category === catKey).map((i) => i.id)
      setSelectedItemIds((prev) => {
        const base = selectedCats.length === 0 ? new Set() : new Set(prev)
        catIds.forEach((id) => base.add(id))
        return base
      })
    } else if (nextCats.length === 0) {
      setSelectedItemIds(new Set(amountFilteredDayList.map((i) => i.id)))
    } else {
      const catIds = amountFilteredDayList.filter((i) => i.category === catKey).map((i) => i.id)
      setSelectedItemIds((prev) => {
        const next = new Set(prev)
        catIds.forEach((id) => next.delete(id))
        return next
      })
    }
  }

  const dayFilteredActualTotal = useMemo(
    () => dayFilteredItems.reduce((s, i) => s + getActual(i), 0),
    [dayFilteredItems]
  )
  const dayFilteredExpectedTotal = useMemo(
    () => dayFilteredItems.reduce((s, i) => s + getExpected(i), 0),
    [dayFilteredItems]
  )
  const dayFilteredForeignActualTotal = useMemo(
    () => dayFilteredItems.filter(isForeignItem).reduce((s, i) => s + getActual(i), 0),
    [dayFilteredItems]
  )
  const dayFilteredForeignExpectedTotal = useMemo(
    () => dayFilteredItems.filter(isForeignItem).reduce((s, i) => s + getExpected(i), 0),
    [dayFilteredItems]
  )
  const dayFilteredKrwActualTotal = useMemo(
    () => dayFilteredItems.filter(isKrwItem).reduce((s, i) => s + getActual(i), 0),
    [dayFilteredItems]
  )
  const dayFilteredKrwExpectedTotal = useMemo(
    () => dayFilteredItems.filter(isKrwItem).reduce((s, i) => s + getExpected(i), 0),
    [dayFilteredItems]
  )

  const catSumsForSelectedDays = useMemo(() => {
    const m = Object.fromEntries(
      CATEGORY_KEYS.map((k) => [k, { actualSum: 0, expectedSum: 0, actualCount: 0, expectedCount: 0 }])
    )
    dayFilteredItems.forEach((i) => {
      const act = getActual(i)
      const exp = getExpected(i)
      if (m[i.category]) {
        m[i.category].actualSum += act
        m[i.category].expectedSum += exp
        if (act > 0) m[i.category].actualCount += 1
        if (exp > 0) m[i.category].expectedCount += 1
      }
    })
    return m
  }, [dayFilteredItems])

  const catSumsForeignForSelectedDays = useMemo(() => {
    const m = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, { actualSum: 0, expectedSum: 0, count: 0 }]))
    dayFilteredItems.filter(isForeignItem).forEach((i) => {
      const act = getActual(i)
      const exp = getExpected(i)
      if (m[i.category]) {
        m[i.category].actualSum += act
        m[i.category].expectedSum += exp
        if (act > 0 || exp > 0) m[i.category].count += 1
      }
    })
    return m
  }, [dayFilteredItems])

  const catSumsKrwForSelectedDays = useMemo(() => {
    const m = Object.fromEntries(CATEGORY_KEYS.map((k) => [k, { actualSum: 0, expectedSum: 0, count: 0 }]))
    dayFilteredItems.filter(isKrwItem).forEach((i) => {
      const act = getActual(i)
      const exp = getExpected(i)
      if (m[i.category]) {
        m[i.category].actualSum += act
        m[i.category].expectedSum += exp
        if (act > 0 || exp > 0) m[i.category].count += 1
      }
    })
    return m
  }, [dayFilteredItems])

  const finalExpenses = useMemo(() => {
    return dayFilteredItems
      .filter((i) => {
        const act = getActual(i)
        const exp = getExpected(i)
        if (amountFilter === 'actual') return act > 0
        if (amountFilter === 'expected') return exp > 0
        return act > 0 || exp > 0
      })
      .filter((i) => (selectedCats.length === 0 ? true : selectedCats.includes(i.category)))
      .sort((a, b) => a.day - b.day || (a.time || '').localeCompare(b.time || ''))
  }, [dayFilteredItems, selectedCats, amountFilter])

  const handleToggleItemCheck = (id) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSelectAllVisible = () => {
    if (finalExpenses.length === 0) return
    setSelectedItemIds((prev) => {
      const next = new Set(prev)
      finalExpenses.forEach((i) => next.add(i.id))
      return next
    })
  }

  const handleClearAllVisible = () => {
    if (finalExpenses.length === 0) {
      setSelectedItemIds(new Set())
      return
    }
    setSelectedItemIds((prev) => {
      const next = new Set(prev)
      finalExpenses.forEach((i) => next.delete(i.id))
      return next
    })
  }

  const targetItemsForSettlement = useMemo(
    () => finalExpenses.filter((i) => selectedItemIds.has(i.id)),
    [finalExpenses, selectedItemIds]
  )

  const targetActualTotal = useMemo(
    () => targetItemsForSettlement.reduce((s, i) => s + getActual(i), 0),
    [targetItemsForSettlement]
  )
  const targetExpectedTotal = useMemo(
    () => targetItemsForSettlement.reduce((s, i) => s + getExpected(i), 0),
    [targetItemsForSettlement]
  )
  const targetForeignActual = useMemo(
    () => targetItemsForSettlement.filter(isForeignItem).reduce((s, i) => s + getActual(i), 0),
    [targetItemsForSettlement]
  )
  const targetForeignExpected = useMemo(
    () => targetItemsForSettlement.filter(isForeignItem).reduce((s, i) => s + getExpected(i), 0),
    [targetItemsForSettlement]
  )
  const targetKrwActual = useMemo(
    () => targetItemsForSettlement.filter(isKrwItem).reduce((s, i) => s + getActual(i), 0),
    [targetItemsForSettlement]
  )
  const targetKrwExpected = useMemo(
    () => targetItemsForSettlement.filter(isKrwItem).reduce((s, i) => s + getExpected(i), 0),
    [targetItemsForSettlement]
  )

  const currentSelectionSummary = {
    count: targetItemsForSettlement.length,
    actualTotal: targetActualTotal,
    expectedTotal: targetExpectedTotal,
    foreignActual: targetForeignActual,
    foreignExpected: targetForeignExpected,
    krwActual: targetKrwActual,
    krwExpected: targetKrwExpected,
  }

  return (
    <div className="space-y-5">
      {/* ======================================================== */}
      {/* 통합 카드: 체크된 일정 정산 요약 + 필터 선택 + 카테고리별 지출 금액 */}
      {/* ======================================================== */}
      <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5 space-y-5">
        {/* 1) 체크된 일정 정산 요약 */}
        <div className="rounded-2xl bg-indigo-50/70 p-4 ring-1 ring-indigo-200/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-2xl bg-indigo-600 text-white shadow-sm shrink-0">
                <CheckSquare className="h-5 w-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    체크된 일정 정산 요약
                  </h3>
                  <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-extrabold text-indigo-700">
                    선택 {targetItemsForSettlement.length}건
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  하단 지출 상세내역에서 선택(체크)된 일정의 금액만 합산되어 표시됩니다.
                </p>
              </div>
            </div>

            {!readOnly && showActionButtons && (onOpenCollection || onOpenSettle) && (
              <div className="flex items-center gap-2">
                {onOpenCollection && (
                  <button
                    type="button"
                    onClick={() => onOpenCollection(currentSelectionSummary)}
                    className="flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition active:scale-95"
                  >
                    <WalletCards className="h-3.5 w-3.5" />
                    <span>회비걷기</span>
                  </button>
                )}
                {onOpenSettle && (
                  <button
                    type="button"
                    onClick={() => onOpenSettle(currentSelectionSummary)}
                    className="flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white shadow-sm transition active:scale-95"
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    <span>정산하기</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {isOverseas ? (
              <>
                <div className="rounded-2xl bg-white p-3 ring-1 ring-indigo-100">
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-xs sm:text-sm font-black text-indigo-700 flex items-center gap-1.5">
                      <Coins className="h-3.5 w-3.5 text-indigo-600" />
                      <span>외화 ({currencyInfo.symbol})</span>
                    </p>
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-indigo-600 ring-1 ring-indigo-200">
                      현지 지출
                    </span>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-slate-100 pt-0.5">
                    <div className="pr-2">
                      <span className="text-[10px] font-bold text-indigo-500 block truncate">선택 일정 실제 총액</span>
                      <p className="text-sm sm:text-base font-black text-indigo-700 tabular-nums truncate">
                        {formatMoney(targetForeignActual, tripCurrency)}
                      </p>
                    </div>
                    <div className="pl-2">
                      <span className="text-[10px] font-bold text-slate-700 block truncate">선택 일정 예상 총액</span>
                      <p className="text-sm sm:text-base font-black text-slate-900 tabular-nums truncate">
                        {formatMoney(targetForeignExpected, tripCurrency)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white p-3 ring-1 ring-emerald-100">
                  <div className="flex items-center justify-between mb-1.5">
                    <p className="text-xs sm:text-sm font-black text-emerald-700 flex items-center gap-1.5">
                      <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                      <span>원화 (₩)</span>
                    </p>
                  </div>
                  <div className="grid grid-cols-2 divide-x divide-slate-100 pt-0.5">
                    <div className="pr-2">
                      <span className="text-[10px] font-bold text-emerald-600 block truncate">선택 일정 실제 총액</span>
                      <p className="text-sm sm:text-base font-black text-emerald-700 tabular-nums truncate">
                        {won(targetKrwActual)}
                      </p>
                    </div>
                    <div className="pl-2">
                      <span className="text-[10px] font-bold text-slate-700 block truncate">선택 일정 예상 총액</span>
                      <p className="text-sm sm:text-base font-black text-slate-900 tabular-nums truncate">
                        {won(targetKrwExpected)}
                      </p>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl bg-white p-3 ring-1 ring-indigo-100">
                  <p className="text-xs sm:text-sm font-black text-slate-800 mb-1.5">선택 일정 실제 총액</p>
                  <p className="text-base sm:text-lg font-black text-indigo-700 tabular-nums">
                    {won(targetActualTotal)}
                  </p>
                </div>

                <div className="rounded-2xl bg-white p-3 ring-1 ring-indigo-100">
                  <p className="text-xs sm:text-sm font-black text-slate-800 mb-1.5">선택 일정 예상 총액</p>
                  <p className="text-base sm:text-lg font-black text-amber-600 tabular-nums">
                    {won(targetExpectedTotal)}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 2) 필터 선택 */}
        <div className="border-t border-slate-100 pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-800">필터 선택</h2>
            </div>

            <div className="inline-flex rounded-2xl bg-slate-100 p-1 ring-1 ring-slate-200/60">
              {[
                { id: 'all', label: '전체 (실제+예상)' },
                { id: 'actual', label: '실제 지출액' },
                { id: 'expected', label: '예상 지출액' },
              ].map(({ id, label }) => {
                const active = amountFilter === id
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleAmountFilterChange(id)}
                    className={`rounded-xl px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-extrabold transition active:scale-95 ${
                      active
                        ? 'bg-white text-indigo-600 shadow-sm ring-1 ring-indigo-200'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="no-scrollbar flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleToggleDay('all')}
              className={`shrink-0 rounded-2xl px-4 py-2 text-xs font-extrabold transition active:scale-95 ${
                selectedDays.includes('all')
                  ? 'bg-slate-900 text-white shadow-md'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              전체일정
            </button>

            {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => {
              const isSelected = selectedDays.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleToggleDay(d)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold transition active:scale-95 ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {isSelected && <Check className="h-3.5 w-3.5" />}
                  <span>{d}일차</span>
                  <span className={`text-[10px] ${isSelected ? 'text-indigo-200' : 'text-slate-400'}`}>
                    {dayLabel?.(d)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* 3) 카테고리별 지출 금액 */}
        <div className="border-t border-slate-100 pt-4">
          <div className="mb-3 flex items-center gap-2">
            <TrendingUp className="h-4 w-4 shrink-0 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-800 whitespace-nowrap">
              카테고리별 지출 금액
            </h2>
          </div>

          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 lg:grid-cols-8">
            {/* ALL 카드 */}
            <button
              type="button"
              onClick={() => handleToggleCategory('all')}
              className={`rounded-xl p-1.5 sm:p-3 text-left ring-1 transition hover:-translate-y-0.5 active:scale-95 flex flex-col justify-between ${
                selectedCats.length === 0
                  ? 'bg-indigo-50/90 ring-2 ring-indigo-500 shadow-sm'
                  : 'bg-slate-50 ring-slate-200 hover:bg-white hover:ring-slate-300'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-0.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="grid h-4 w-4 sm:h-6 sm:w-6 place-items-center rounded bg-indigo-600 text-[8px] sm:text-xs font-black text-white shrink-0">
                      ALL
                    </span>
                    <span className="text-[10px] sm:text-xs font-extrabold text-slate-800 whitespace-nowrap shrink-0">전체</span>
                  </div>
                  <span className="text-[8px] sm:text-[10px] font-semibold text-slate-400 shrink-0 tabular-nums tracking-tighter whitespace-nowrap">
                    {amountFilter === 'expected'
                      ? `${dayFilteredItems.filter((i) => getExpected(i) > 0).length}건`
                      : `${dayFilteredItems.filter((i) => getActual(i) > 0).length}건`}
                  </span>
                </div>

                <div className="mt-1 space-y-0.5 text-left">
                  {isOverseas ? (
                    <>
                      <p className="text-[9px] sm:text-[11px] font-black text-indigo-700 truncate tabular-nums">
                        {formatMoney(
                          amountFilter === 'expected' ? dayFilteredForeignExpectedTotal : dayFilteredForeignActualTotal,
                          tripCurrency
                        )}
                      </p>
                      <p className="text-[8px] sm:text-[10px] font-bold text-emerald-700 truncate tabular-nums">
                        {won(amountFilter === 'expected' ? dayFilteredKrwExpectedTotal : dayFilteredKrwActualTotal)}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="text-[10px] sm:text-xs font-black text-slate-900 truncate tabular-nums">
                        {amountFilter === 'expected' ? won(dayFilteredExpectedTotal) : won(dayFilteredActualTotal)}
                      </p>
                      <p className="text-[8px] sm:text-[10px] font-semibold text-slate-400 truncate tabular-nums">
                        예상 {formatShortMoney(dayFilteredExpectedTotal, 'KRW')}
                      </p>
                    </>
                  )}
                </div>
              </div>
              <div className="mt-1 h-0.5 sm:h-1 w-full rounded-full bg-indigo-500" />
            </button>

            {/* 각 카테고리별 카드 */}
            {CATEGORY_KEYS.map((k) => {
              const c = CATEGORIES[k]
              const Icon = c.icon
              const catInfo = catSumsForSelectedDays[k]
              const catForeign = catSumsForeignForSelectedDays[k]
              const catKrw = catSumsKrwForSelectedDays[k]
              const isOn = selectedCats.includes(k)

              const displayVal = amountFilter === 'expected' ? catInfo.expectedSum : catInfo.actualSum
              const totalForPct = amountFilter === 'expected' ? dayFilteredExpectedTotal : dayFilteredActualTotal
              const p = pct(displayVal, totalForPct)
              const foreignVal = amountFilter === 'expected' ? catForeign.expectedSum : catForeign.actualSum
              const krwVal = amountFilter === 'expected' ? catKrw.expectedSum : catKrw.actualSum

              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleToggleCategory(k)}
                  className={`relative rounded-xl p-1.5 sm:p-3 text-left ring-1 transition hover:-translate-y-0.5 active:scale-95 flex flex-col justify-between ${
                    isOn
                      ? 'bg-white ring-2 ring-indigo-500 shadow-sm'
                      : 'bg-slate-50/70 ring-slate-200 hover:bg-white hover:ring-slate-300'
                  }`}
                >
                  {isOn && (
                    <span className="absolute top-1 right-1 flex h-3 w-3 sm:h-4 sm:w-4 items-center justify-center rounded-full bg-indigo-600 text-white shadow-xs">
                      <Check className="h-2 w-2 stroke-[3]" />
                    </span>
                  )}
                  <div>
                    <div className="flex items-center justify-between gap-0.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <span className={`grid h-4 w-4 sm:h-6 sm:w-6 place-items-center rounded ${c.soft} shrink-0`}>
                          <Icon className="h-2.5 w-2.5 sm:h-3.5 sm:w-3.5" />
                        </span>
                        <span className="text-[10px] sm:text-xs font-bold text-slate-700 whitespace-nowrap shrink-0">
                          {c.label}
                        </span>
                      </div>
                      {!isOn && (
                        <span className="text-[8px] sm:text-[10px] font-semibold text-slate-400 shrink-0 tabular-nums tracking-tighter whitespace-nowrap">
                          {amountFilter === 'expected' ? catInfo.expectedCount : catInfo.actualCount}건,{p.toFixed(0)}%
                        </span>
                      )}
                    </div>

                    <div className="mt-1 space-y-0.5 text-left">
                      {isOverseas ? (
                        <>
                          <p className="text-[9px] sm:text-[11px] font-black text-indigo-700 truncate tabular-nums">
                            {formatMoney(foreignVal, tripCurrency)}
                          </p>
                          <p className="text-[8px] sm:text-[10px] font-bold text-emerald-700 truncate tabular-nums">
                            {won(krwVal)}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="text-[10px] sm:text-xs font-black text-slate-900 truncate tabular-nums">
                            {won(displayVal)}
                          </p>
                          <p className="text-[8px] sm:text-[10px] font-semibold text-slate-400 truncate tabular-nums">
                            예상 {formatShortMoney(catInfo.expectedSum, 'KRW')}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="mt-1 h-0.5 sm:h-1 w-full overflow-hidden rounded-full bg-slate-200">
                    <div className={`h-full ${c.bar} rounded-full transition-all duration-500`} style={{ width: `${p}%` }} />
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* 하단 지출 상세내역 */}
      {/* ======================================================== */}
      {showDetailList && (
        <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ReceiptText className="h-4 w-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-800">
                {selectedCats.length === 0
                  ? '전체'
                  : selectedCats.map((k) => CATEGORIES[k]?.label).join(', ')}{' '}
                지출 상세내역
              </h2>
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-extrabold text-indigo-600">
                총 {finalExpenses.length}건
              </span>
            </div>

            {finalExpenses.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAllVisible}
                  className="flex items-center gap-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 px-2.5 py-1.5 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200/80 transition active:scale-95"
                >
                  <CheckSquare className="h-3.5 w-3.5 text-indigo-600" />
                  <span>모두 선택</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearAllVisible}
                  className="flex items-center gap-1 rounded-xl bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-600 ring-1 ring-slate-200/80 transition active:scale-95"
                >
                  <Square className="h-3.5 w-3.5 text-slate-400" />
                  <span>모두 해제</span>
                </button>
              </div>
            )}
          </div>

          {finalExpenses.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-semibold text-slate-400">선택한 조건의 지출 내역이 없습니다.</p>
              <p className="mt-1 text-xs text-slate-400">다른 일차나 카테고리, 금액 필터를 선택해보세요.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {finalExpenses.map((item) => {
                const act = getActual(item)
                const exp = getExpected(item)
                const isChecked = selectedItemIds.has(item.id)
                const itemCurrency = item.currency || (isOverseas ? tripCurrency : 'KRW')
                const isKrw = itemCurrency === 'KRW'

                return (
                  <div
                    key={item.id}
                    onClick={() => handleToggleItemCheck(item.id)}
                    className={`flex items-start gap-3 py-3 transition rounded-xl px-2.5 -mx-2.5 cursor-pointer ${
                      isChecked ? 'bg-indigo-50/70 hover:bg-indigo-50' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleToggleItemCheck(item.id)
                      }}
                      className="mt-1 text-slate-400 hover:text-indigo-600 transition shrink-0"
                      aria-label="일정 선택"
                    >
                      {isChecked ? (
                        <CheckSquare className="h-4 w-4 text-indigo-600" />
                      ) : (
                        <Square className="h-4 w-4 text-slate-300" />
                      )}
                    </button>

                    <span className="mt-0.5 shrink-0 rounded-lg bg-indigo-50 px-2 py-1 text-xs font-black text-indigo-600">
                      D{item.day}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-slate-900 leading-snug">{item.title}</p>
                        <CategoryBadge category={item.category} />
                        {isOverseas && (
                          <span
                            className={`rounded-md px-1.5 py-0.2 text-[10px] font-extrabold ring-1 ${
                              isKrw
                                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                                : 'bg-indigo-50 text-indigo-700 ring-indigo-200'
                            }`}
                          >
                            {itemCurrency}
                          </span>
                        )}
                        {item.deductFrom === 'fee' && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-100 px-1.5 py-0.2 text-[10px] font-extrabold text-emerald-800 ring-1 ring-emerald-300">
                            <Check className="h-2.5 w-2.5 stroke-[3]" /> 회비 차감
                          </span>
                        )}
                        {item.deductFrom === 'exchange' && (
                          <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.2 text-[10px] font-extrabold text-amber-800 ring-1 ring-amber-300">
                            <Check className="h-2.5 w-2.5 stroke-[3]" /> 환전 차감
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="inline-flex items-center gap-1 font-medium">
                          <Clock className="h-3 w-3" />
                          {item.time || '--:--'}
                        </span>
                        {item.memo && <span className="line-clamp-1 text-slate-500">· {item.memo}</span>}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {amountFilter === 'all' && (
                        <div>
                          <p
                            className={`text-sm tabular-nums ${
                              act > 0
                                ? `font-black ${isOverseas && isKrw ? 'text-emerald-600' : 'text-indigo-600'}`
                                : 'text-slate-400 font-medium'
                            }`}
                          >
                            {act > 0 ? formatMoney(act, itemCurrency) : '실제: 미입력'}
                          </p>
                          <p className="text-xs font-bold text-slate-400 tabular-nums">
                            예상: {formatMoney(exp, itemCurrency)}
                          </p>
                        </div>
                      )}
                      {amountFilter === 'actual' && (
                        <p
                          className={`text-sm font-black tabular-nums ${
                            isOverseas && isKrw ? 'text-emerald-600' : 'text-indigo-600'
                          }`}
                        >
                          {act > 0 ? formatMoney(act, itemCurrency) : '0원'}
                        </p>
                      )}
                      {amountFilter === 'expected' && (
                        <p className="text-sm font-black text-slate-400 tabular-nums">
                          {formatMoney(exp, itemCurrency)}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
