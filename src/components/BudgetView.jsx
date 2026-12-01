import { useMemo, useState } from 'react'
import {
  Wallet,
  WalletCards,
  Coins,
} from 'lucide-react'
import { won, formatMoney, getCurrency } from '../data'
import SplitSettlementModal from './SplitSettlementModal'
import CheckedSettlementPanel from './CheckedSettlementPanel'

export default function BudgetView({
  items,
  dayCount,
  headcount,
  dayLabel,
  tripTitle = '여행',
  tripType = 'domestic',
  tripCurrency = 'KRW',
  exchangedAmount = 0,
  onUpdateTrip,
  isSettled = false,
  settlementData = null,
  onSaveSettlement,
  onClearSettlement,
  isCollected = false,
  collectionData = null,
  onSaveCollection,
  onClearCollection,
  readOnly = false,
}) {
  const isOverseas = tripType === 'overseas' && tripCurrency !== 'KRW'
  const currencyInfo = getCurrency(tripCurrency)

  // 모달 모드: 'settle' | 'collection' | null + 모달로 넘길 체크된 선택 합계
  const [splitModalMode, setSplitModalMode] = useState(null)
  const [modalSelection, setModalSelection] = useState(null)

  const [localExchanged, setLocalExchanged] = useState(
    exchangedAmount !== undefined && exchangedAmount !== null ? String(exchangedAmount) : ''
  )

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
  const hasActual = (i) =>
    !i?.isSkipped &&
    i.actualExpense !== undefined &&
    i.actualExpense !== null &&
    i.actualExpense !== ''

  const isForeignItem = (i) => Boolean(i.currency && i.currency !== 'KRW')
  const isKrwItem = (i) => !i.currency || i.currency === 'KRW'

  // 건수 집계: 예상(실제지출건/예상지출건), 방문하지 않은건, 추가된 지출(예상 0원인데 실제 지출 > 0)
  const calcStats = (list) => {
    const expectedCount = list.filter((i) => !i.isSkipped && Number(i.expense || 0) > 0).length
    const plannedActualCount = list.filter(
      (i) => !i.isSkipped && Number(i.expense || 0) > 0 && hasActual(i)
    ).length
    const skipped = list.filter((i) => Boolean(i.isSkipped)).length
    const extraCount = list.filter(
      (i) => !i.isSkipped && Number(i.expense || 0) === 0 && getActual(i) > 0
    ).length
    return { plannedActualCount, expectedCount, skipped, extraCount }
  }

  const allStats = useMemo(() => calcStats(items), [items])
  const foreignItems = useMemo(() => items.filter(isForeignItem), [items])
  const krwItems = useMemo(() => items.filter(isKrwItem), [items])
  const foreignStats = useMemo(() => calcStats(foreignItems), [foreignItems])
  const krwStats = useMemo(() => calcStats(krwItems), [krwItems])

  // 총 지출액 계산
  const actualTotal = useMemo(() => items.reduce((s, i) => s + getActual(i), 0), [items])
  const expectedTotal = useMemo(() => items.reduce((s, i) => s + getExpected(i), 0), [items])
  const itemsWithActual = useMemo(() => items.filter(hasActual), [items])
  const actualSumForDiff = useMemo(
    () => itemsWithActual.reduce((s, i) => s + Number(i.actualExpense), 0),
    [itemsWithActual]
  )
  const expectedSumForDiff = useMemo(
    () => itemsWithActual.reduce((s, i) => s + (Number(i.expense) || 0), 0),
    [itemsWithActual]
  )
  const diffTotal = actualSumForDiff - expectedSumForDiff
  const hasActualCount = itemsWithActual.length

  // 해외 외화/원화 합계
  const foreignActualTotal = useMemo(
    () => foreignItems.reduce((s, i) => s + getActual(i), 0),
    [foreignItems]
  )
  const foreignExpectedTotal = useMemo(
    () => foreignItems.reduce((s, i) => s + getExpected(i), 0),
    [foreignItems]
  )
  const foreignItemsWithActual = useMemo(() => foreignItems.filter(hasActual), [foreignItems])
  const foreignDiffTotal = useMemo(
    () =>
      foreignItemsWithActual.reduce((s, i) => s + Number(i.actualExpense), 0) -
      foreignItemsWithActual.reduce((s, i) => s + (Number(i.expense) || 0), 0),
    [foreignItemsWithActual]
  )
  const foreignHasActualCount = foreignItemsWithActual.length

  const krwActualTotal = useMemo(
    () => krwItems.reduce((s, i) => s + getActual(i), 0),
    [krwItems]
  )
  const krwExpectedTotal = useMemo(
    () => krwItems.reduce((s, i) => s + getExpected(i), 0),
    [krwItems]
  )
  const krwItemsWithActual = useMemo(() => krwItems.filter(hasActual), [krwItems])
  const krwDiffTotal = useMemo(
    () =>
      krwItemsWithActual.reduce((s, i) => s + Number(i.actualExpense), 0) -
      krwItemsWithActual.reduce((s, i) => s + (Number(i.expense) || 0), 0),
    [krwItemsWithActual]
  )
  const krwHasActualCount = krwItemsWithActual.length

  // 환전 잔액 계산 (타임라인 '환전' 체크 내역만 반영)
  const currentExchangedNum = Number(localExchanged) || 0
  const exchangeItems = useMemo(
    () => items.filter((i) => !i.isSkipped && i.deductFrom === 'exchange'),
    [items]
  )
  const exchangeActualTotal = useMemo(
    () => exchangeItems.reduce((s, i) => s + getActual(i), 0),
    [exchangeItems]
  )
  const foreignBalance = currentExchangedNum - exchangeActualTotal
  const upcomingExchangeItems = useMemo(
    () => exchangeItems.filter((i) => !hasActual(i)),
    [exchangeItems]
  )
  const upcomingExchangeExpected = useMemo(
    () => upcomingExchangeItems.reduce((s, i) => s + getExpected(i), 0),
    [upcomingExchangeItems]
  )
  const foreignRemainingDiff = foreignBalance - upcomingExchangeExpected

  const handleExchangedBlur = () => {
    if (readOnly) return
    const val = Number(localExchanged) || 0
    onUpdateTrip?.({ exchangedAmount: val })
  }

  // 회비 잔액 계산 (타임라인 '회비' 체크 내역만 반영)
  const feeItems = useMemo(
    () => items.filter((i) => !i.isSkipped && i.deductFrom === 'fee'),
    [items]
  )
  const feeActualTotal = useMemo(() => feeItems.reduce((s, i) => s + getActual(i), 0), [feeItems])
  const feeExpectedTotal = useMemo(
    () => feeItems.reduce((s, i) => s + getExpected(i), 0),
    [feeItems]
  )
  const feeForeignItems = useMemo(() => feeItems.filter(isForeignItem), [feeItems])
  const feeForeignActualTotal = useMemo(
    () => feeForeignItems.reduce((s, i) => s + getActual(i), 0),
    [feeForeignItems]
  )
  const feeForeignExpectedTotal = useMemo(
    () => feeForeignItems.reduce((s, i) => s + getExpected(i), 0),
    [feeForeignItems]
  )
  const upcomingFeeForeignItems = useMemo(
    () => feeForeignItems.filter((i) => !hasActual(i)),
    [feeForeignItems]
  )
  const upcomingFeeForeignExpected = useMemo(
    () => upcomingFeeForeignItems.reduce((s, i) => s + getExpected(i), 0),
    [upcomingFeeForeignItems]
  )

  const feeKrwItems = useMemo(() => feeItems.filter(isKrwItem), [feeItems])
  const feeKrwActualTotal = useMemo(
    () => feeKrwItems.reduce((s, i) => s + getActual(i), 0),
    [feeKrwItems]
  )
  const feeKrwExpectedTotal = useMemo(
    () => feeKrwItems.reduce((s, i) => s + getExpected(i), 0),
    [feeKrwItems]
  )
  const upcomingFeeKrwItems = useMemo(
    () => feeKrwItems.filter((i) => !hasActual(i)),
    [feeKrwItems]
  )
  const upcomingFeeKrwExpected = useMemo(
    () => upcomingFeeKrwItems.reduce((s, i) => s + getExpected(i), 0),
    [upcomingFeeKrwItems]
  )

  const isDualCollection = Boolean(
    isOverseas &&
      collectionData &&
      collectionData.isDual !== false &&
      (collectionData.isDual ||
        collectionData.foreignCollected !== undefined ||
        collectionData.krwCollected !== undefined)
  )
  const dualForeignCollected = Number(collectionData?.foreignCollected) || 0
  const dualKrwCollected = Number(collectionData?.krwCollected) || 0
  const dualForeignBalance = dualForeignCollected - feeForeignActualTotal
  const dualForeignDiff = dualForeignBalance - upcomingFeeForeignExpected
  const dualKrwBalance = dualKrwCollected - feeKrwActualTotal
  const dualKrwDiff = dualKrwBalance - upcomingFeeKrwExpected

  const collectedTotalAmount = Number(collectionData?.totalCollected) || 0
  const collectedCurrency = collectionData?.currency || (isOverseas ? tripCurrency : 'KRW')
  const isCollectedForeign = Boolean(isOverseas && collectedCurrency !== 'KRW')
  const collectedActualSpent = useMemo(() => {
    if (!collectionData) return 0
    if (isOverseas) return isCollectedForeign ? feeForeignActualTotal : feeKrwActualTotal
    return feeActualTotal
  }, [collectionData, isOverseas, isCollectedForeign, feeForeignActualTotal, feeKrwActualTotal, feeActualTotal])
  const collectedBalance = collectedTotalAmount - collectedActualSpent
  const upcomingCollectedItems = useMemo(() => {
    if (!collectionData) return []
    const targetSet = isOverseas ? (isCollectedForeign ? feeForeignItems : feeKrwItems) : feeItems
    return targetSet.filter((i) => !hasActual(i))
  }, [collectionData, isOverseas, isCollectedForeign, feeForeignItems, feeKrwItems, feeItems])
  const upcomingCollectedExpected = useMemo(
    () => upcomingCollectedItems.reduce((s, i) => s + getExpected(i), 0),
    [upcomingCollectedItems]
  )
  const collectedRemainingDiff = collectedBalance - upcomingCollectedExpected

  const renderStatsBadge = (stats, tone = 'slate') => (
    <span
      className={`inline-flex flex-wrap items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold ring-1 ${
        tone === 'indigo'
          ? 'bg-indigo-50 text-indigo-800 ring-indigo-200'
          : 'bg-slate-100 text-slate-700 ring-slate-200'
      }`}
    >
      <span>
        예상:{' '}
        <strong className="font-extrabold text-indigo-600">{stats.plannedActualCount}</strong>/
        <strong className="font-extrabold text-amber-600">{stats.expectedCount}</strong>
      </span>
      <span>
        방문하지 않은건 <strong className="font-extrabold text-rose-600">{stats.skipped}건</strong>
      </span>
      <span>
        추가된 지출 <strong className="font-extrabold text-emerald-600">{stats.extraCount}건</strong>
      </span>
    </span>
  )

  return (
    <div className="space-y-5">
      {/* ======================================================== */}
      {/* 1. 상단 실시간 지출 */}
      {/* ======================================================== */}
      {isOverseas ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* A. 현지 외화 실시간 지출 */}
          <section className="relative overflow-hidden rounded-3xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200/90 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
                  <Coins className="h-4 w-4 text-indigo-600" /> 실시간 지출 · 현지 외화 ({currencyInfo.name} {currencyInfo.symbol})
                </p>
                {renderStatsBadge(foreignStats, 'indigo')}
              </div>

              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <p className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl tabular-nums">
                  {formatMoney(foreignActualTotal, tripCurrency)}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                    <span className="text-slate-400 font-medium">예상:</span>
                    <span className="font-extrabold text-amber-600">
                      {formatMoney(foreignExpectedTotal, tripCurrency)}
                    </span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-black ring-1 ${
                      foreignHasActualCount === 0
                        ? 'bg-slate-100 text-slate-500 ring-slate-200'
                        : foreignDiffTotal > 0
                        ? 'bg-rose-50 text-rose-700 ring-rose-200'
                        : foreignDiffTotal < 0
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-slate-100 text-slate-700 ring-slate-200'
                    }`}
                  >
                    <span className="font-medium opacity-80">차이:</span>
                    <span>
                      {foreignHasActualCount === 0
                        ? '0 (미입력)'
                        : foreignDiffTotal > 0
                        ? `+${formatMoney(foreignDiffTotal, tripCurrency)} 초과`
                        : foreignDiffTotal < 0
                        ? `-${formatMoney(Math.abs(foreignDiffTotal), tripCurrency)} 절약`
                        : '0 (일치)'}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>1인당 현지 외화 ({headcount}명 기준)</span>
              <span className="font-extrabold text-indigo-600 text-sm tabular-nums">
                {formatMoney(Math.round(foreignActualTotal / (headcount || 1)), tripCurrency)}
              </span>
            </div>
          </section>

          {/* B. 원화 실시간 지출 */}
          <section className="relative overflow-hidden rounded-3xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200/90 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                  <Wallet className="h-4 w-4 text-slate-600" /> 실시간 지출 · 원화 (KRW ₩)
                </p>
                {renderStatsBadge(krwStats)}
              </div>

              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <p className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl tabular-nums">
                  {won(krwActualTotal)}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                    <span className="text-slate-400 font-medium">예상:</span>
                    <span className="font-extrabold text-amber-600">{won(krwExpectedTotal)}</span>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-xs font-black ring-1 ${
                      krwHasActualCount === 0
                        ? 'bg-slate-100 text-slate-500 ring-slate-200'
                        : krwDiffTotal > 0
                        ? 'bg-rose-50 text-rose-700 ring-rose-200'
                        : krwDiffTotal < 0
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-slate-100 text-slate-700 ring-slate-200'
                    }`}
                  >
                    <span className="font-medium opacity-80">차이:</span>
                    <span>
                      {krwHasActualCount === 0
                        ? '0원 (미입력)'
                        : krwDiffTotal > 0
                        ? `+${won(krwDiffTotal)} 초과`
                        : krwDiffTotal < 0
                        ? `-${won(Math.abs(krwDiffTotal))} 절약`
                        : '0원 (일치)'}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>1인당 원화 ({headcount}명 기준)</span>
              <span className="font-extrabold text-slate-800 text-sm tabular-nums">
                {won(Math.round(krwActualTotal / (headcount || 1)))}
              </span>
            </div>
          </section>
        </div>
      ) : (
        /* 국내여행: 단일 실시간 지출 카드 */
        <section className="relative overflow-hidden rounded-3xl bg-white p-5 text-slate-900 shadow-sm ring-1 ring-slate-200/90 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
                <Wallet className="h-4 w-4 text-indigo-600" /> 실시간 지출
              </p>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
                <p className="text-3xl font-black tracking-tight text-slate-900 sm:text-4xl tabular-nums">
                  {won(actualTotal)}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-xl bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 ring-1 ring-slate-200">
                    <span className="text-slate-400 font-medium">예상:</span>
                    <span className="font-extrabold text-amber-600">{won(expectedTotal)}</span>
                  </span>

                  <span
                    className={`inline-flex items-center gap-1 rounded-xl px-3 py-1 text-xs font-black ring-1 ${
                      hasActualCount === 0
                        ? 'bg-slate-100 text-slate-500 ring-slate-200'
                        : diffTotal > 0
                        ? 'bg-rose-50 text-rose-700 ring-rose-200'
                        : diffTotal < 0
                        ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                        : 'bg-slate-100 text-slate-700 ring-slate-200'
                    }`}
                  >
                    <span className="font-medium opacity-80">차이:</span>
                    <span>
                      {hasActualCount === 0
                        ? '0원 (실제 미입력)'
                        : diffTotal > 0
                        ? `+${won(diffTotal)} 초과`
                        : diffTotal < 0
                        ? `-${won(Math.abs(diffTotal))} 절약`
                        : '0원 (일치)'}
                    </span>
                    {hasActualCount > 0 && (
                      <span className="text-[10px] opacity-75 font-normal">
                        ({hasActualCount}건 기준)
                      </span>
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right">{renderStatsBadge(allStats)}</div>
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* 2. 환전 잔액 (타임라인 '환전' 체크 내역만 반영) */}
      {/* ======================================================== */}
      {(isOverseas || currentExchangedNum > 0 || exchangeItems.length > 0) && (
        <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-slate-200 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
                <Coins className="h-4 w-4" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-slate-800">
                    환전 잔액 {isOverseas ? '(원화제외)' : ''}
                  </h2>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800">
                    환전 체크 {exchangeItems.length}건 반영
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  타임라인에서 &apos;환전&apos;을 체크한 지출 내역만 환전한 금액에서 차감하여 계산합니다.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-1.5 ring-1 ring-slate-200 shadow-inner">
              <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
                환전한 돈 ({currencyInfo.symbol}):
              </span>
              <input
                type="number"
                inputMode="numeric"
                readOnly={readOnly}
                disabled={readOnly}
                value={localExchanged}
                onChange={(e) => {
                  if (!readOnly) setLocalExchanged(e.target.value)
                }}
                onBlur={handleExchangedBlur}
                placeholder="0"
                className={`w-28 text-sm font-black text-slate-900 outline-none bg-transparent tabular-nums placeholder:text-slate-300 text-right ${
                  readOnly ? 'cursor-default' : ''
                }`}
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-slate-50/80 p-3.5 ring-1 ring-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500">잔액</p>
              <p className={`mt-1 text-xl font-black tabular-nums ${foreignBalance < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                {formatMoney(foreignBalance, tripCurrency)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-400">
                환전 차감 실제 지출: {formatMoney(exchangeActualTotal, tripCurrency)}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50/80 p-3.5 ring-1 ring-slate-200/70">
              <p className="text-[11px] font-semibold text-slate-500">
                남은 지출금액(예상)
                <span className="ml-1 text-[10px] text-slate-400">({upcomingExchangeItems.length}건 미입력)</span>
              </p>
              <p className="mt-1 text-xl font-black text-amber-600 tabular-nums">
                {formatMoney(upcomingExchangeExpected, tripCurrency)}
              </p>
            </div>

            <div
              className={`rounded-2xl p-3.5 ring-1 ${
                foreignRemainingDiff < 0
                  ? 'bg-rose-50/70 ring-rose-200'
                  : 'bg-emerald-50/70 ring-emerald-200'
              }`}
            >
              <p className="text-[11px] font-bold text-slate-600 flex items-center justify-between">
                <span>차이</span>
                <span
                  className={`rounded-md px-1.5 py-0.2 text-[10px] font-black ${
                    foreignRemainingDiff < 0 ? 'bg-rose-200 text-rose-800' : 'bg-emerald-200 text-emerald-800'
                  }`}
                >
                  {foreignRemainingDiff < 0 ? '추가 필요' : '여유 남음'}
                </span>
              </p>
              <p
                className={`mt-1 text-xl font-black tabular-nums ${
                  foreignRemainingDiff < 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {foreignRemainingDiff < 0
                  ? `-${formatMoney(Math.abs(foreignRemainingDiff), tripCurrency)} 부족`
                  : `+${formatMoney(foreignRemainingDiff, tripCurrency)} 남음`}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* ======================================================== */}
      {/* 3. 회비 카드 (회비 크게 + (원화) 작게 / 잔액 / 남은 지출금액(예상) / 차이) */}
      {/* ======================================================== */}
      {isCollected && collectionData && (
        <section className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-emerald-200 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
                <WalletCards className="h-4.5 w-4.5" />
              </span>
              <div>
                <div className="flex items-baseline gap-1.5">
                  <h2 className="text-base sm:text-lg font-black text-slate-900">회비</h2>
                  <span className="text-xs font-semibold text-slate-400">
                    {isDualCollection
                      ? `(${currencyInfo.code} 외화 & KRW 원화)`
                      : `(${isCollectedForeign ? currencyInfo.code : '원화'})`}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                    회비 체크 {feeItems.length}건 반영
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  타임라인에서 &apos;회비&apos;를 체크한 지출 내역만 걷은 총 회비에서 차감하여 계산합니다.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {isDualCollection ? (
                <div className="flex items-center gap-2">
                  <span className="text-slate-500 font-medium">외화:</span>
                  <span className="font-extrabold text-emerald-700 text-sm tabular-nums">
                    {formatMoney(dualForeignCollected, tripCurrency)}
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="text-slate-500 font-medium">원화:</span>
                  <span className="font-extrabold text-teal-700 text-sm tabular-nums">
                    {won(dualKrwCollected)}
                  </span>
                </div>
              ) : (
                <>
                  <span className="text-slate-500 font-medium">걷은 총 회비:</span>
                  <span className="font-extrabold text-emerald-700 text-sm tabular-nums">
                    {formatMoney(collectedTotalAmount, collectedCurrency)}
                  </span>
                </>
              )}
              {!readOnly && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setModalSelection(null)
                      setSplitModalMode('collection')
                    }}
                    className="ml-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition"
                  >
                    회비 수정
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('저장된 회비 걷기 내역을 해제하시겠습니까?')) {
                        onClearCollection?.()
                      }
                    }}
                    className="rounded-xl px-2 py-1 text-[11px] font-bold text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition"
                  >
                    해제
                  </button>
                </>
              )}
            </div>
          </div>

          {isDualCollection ? (
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* 현지 외화 회비 */}
              <div className="rounded-2xl bg-indigo-50/50 p-4 ring-1 ring-indigo-100 flex flex-col justify-between">
                <div className="flex items-center justify-between pb-2.5 border-b border-indigo-100">
                  <span className="text-xs font-black text-indigo-700 flex items-center gap-1.5">
                    <Coins className="h-4 w-4" /> 현지 외화 ({currencyInfo.symbol})
                  </span>
                  <span className="text-xs font-extrabold text-indigo-900 tabular-nums">
                    걷은 총액: {formatMoney(dualForeignCollected, tripCurrency)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl bg-white p-3 ring-1 ring-indigo-100">
                    <p className="text-[11px] font-bold text-slate-500">잔액</p>
                    <p className={`mt-1 text-base font-black tabular-nums ${dualForeignBalance < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                      {formatMoney(dualForeignBalance, tripCurrency)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      지출: {formatMoney(feeForeignActualTotal, tripCurrency)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white p-3 ring-1 ring-indigo-100">
                    <p className="text-[11px] font-bold text-slate-500">
                      남은 지출금액(예상)
                      <span className="ml-1 text-[9px] text-slate-400">({upcomingFeeForeignItems.length}건)</span>
                    </p>
                    <p className="mt-1 text-base font-black text-amber-600 tabular-nums">
                      {formatMoney(upcomingFeeForeignExpected, tripCurrency)}
                    </p>
                  </div>
                  <div className={`rounded-xl p-3 ring-1 ${dualForeignDiff < 0 ? 'bg-rose-50 text-rose-700 ring-rose-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}`}>
                    <p className="text-[11px] font-bold">차이</p>
                    <p className="mt-1 text-base font-black tabular-nums">
                      {dualForeignDiff < 0
                        ? `-${formatMoney(Math.abs(dualForeignDiff), tripCurrency)} 부족`
                        : `+${formatMoney(dualForeignDiff, tripCurrency)} 남음`}
                    </p>
                  </div>
                </div>
              </div>

              {/* 원화 회비 */}
              <div className="rounded-2xl bg-slate-50/70 p-4 ring-1 ring-slate-200/70 flex flex-col justify-between">
                <div className="flex items-center justify-between pb-2.5 border-b border-slate-200/60">
                  <span className="text-xs font-black text-slate-700 flex items-center gap-1.5">
                    <WalletCards className="h-4 w-4 text-slate-600" /> 원화 (KRW ₩)
                  </span>
                  <span className="text-xs font-extrabold text-slate-900 tabular-nums">
                    걷은 총액: {won(dualKrwCollected)}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">잔액</p>
                    <p className={`mt-1 text-base font-black tabular-nums ${dualKrwBalance < 0 ? 'text-rose-600' : 'text-slate-900'}`}>
                      {won(dualKrwBalance)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">지출: {won(feeKrwActualTotal)}</p>
                  </div>
                  <div className="rounded-xl bg-white p-3 ring-1 ring-slate-200">
                    <p className="text-[11px] font-bold text-slate-500">
                      남은 지출금액(예상)
                      <span className="ml-1 text-[9px] text-slate-400">({upcomingFeeKrwItems.length}건)</span>
                    </p>
                    <p className="mt-1 text-base font-black text-amber-600 tabular-nums">
                      {won(upcomingFeeKrwExpected)}
                    </p>
                  </div>
                  <div className={`rounded-xl p-3 ring-1 ${dualKrwDiff < 0 ? 'bg-rose-50 text-rose-700 ring-rose-200' : 'bg-emerald-50 text-emerald-700 ring-emerald-200'}`}>
                    <p className="text-[11px] font-bold">차이</p>
                    <p className="mt-1 text-base font-black tabular-nums">
                      {dualKrwDiff < 0
                        ? `-${won(Math.abs(dualKrwDiff))} 부족`
                        : `+${won(dualKrwDiff)} 남음`}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {/* 1) 잔액 */}
              <div className="rounded-2xl bg-slate-50/80 p-3.5 ring-1 ring-slate-200/70">
                <p className="text-xs font-bold text-slate-600">잔액</p>
                <p
                  className={`mt-1 text-xl font-black tabular-nums ${
                    collectedBalance < 0 ? 'text-rose-600' : 'text-slate-900'
                  }`}
                >
                  {formatMoney(collectedBalance, collectedCurrency)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  회비 차감 실제 지출: {formatMoney(collectedActualSpent, collectedCurrency)}
                </p>
              </div>

              {/* 2) 남은 지출금액(예상) */}
              <div className="rounded-2xl bg-slate-50/80 p-3.5 ring-1 ring-slate-200/70">
                <p className="text-xs font-bold text-slate-600">
                  남은 지출금액(예상)
                  <span className="ml-1 text-[10px] font-semibold text-slate-400">
                    ({upcomingCollectedItems.length}건)
                  </span>
                </p>
                <p className="mt-1 text-xl font-black text-amber-600 tabular-nums">
                  {formatMoney(upcomingCollectedExpected, collectedCurrency)}
                </p>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  회비 체크된 일정 중 앞으로 지출 예정 경비
                </p>
              </div>

              {/* 3) 차이 */}
              <div
                className={`rounded-2xl p-3.5 ring-1 ${
                  collectedRemainingDiff < 0
                    ? 'bg-rose-50/70 ring-rose-200'
                    : 'bg-emerald-50/70 ring-emerald-200'
                }`}
              >
                <p className="text-xs font-bold text-slate-600 flex items-center justify-between">
                  <span>차이</span>
                  <span
                    className={`rounded-md px-1.5 py-0.2 text-[10px] font-black ${
                      collectedRemainingDiff < 0
                        ? 'bg-rose-200 text-rose-800'
                        : 'bg-emerald-200 text-emerald-800'
                    }`}
                  >
                    {collectedRemainingDiff < 0 ? '추가 회비 필요' : '여유 남음'}
                  </span>
                </p>
                <p
                  className={`mt-1 text-xl font-black tabular-nums ${
                    collectedRemainingDiff < 0 ? 'text-rose-700' : 'text-emerald-700'
                  }`}
                >
                  {collectedRemainingDiff < 0
                    ? `-${formatMoney(Math.abs(collectedRemainingDiff), collectedCurrency)} 부족`
                    : `+${formatMoney(collectedRemainingDiff, collectedCurrency)} 남음`}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ======================================================== */}
      {/* 4. 통합 카드 (체크된 일정 정산 요약 + 필터 선택 + 카테고리별 지출 금액) + 지출 상세내역 */}
      {/* ======================================================== */}
      <CheckedSettlementPanel
        items={items}
        dayCount={dayCount}
        dayLabel={dayLabel}
        tripType={tripType}
        tripCurrency={tripCurrency}
        readOnly={readOnly}
        onOpenCollection={(sel) => {
          setModalSelection(sel)
          setSplitModalMode('collection')
        }}
        onOpenSettle={(sel) => {
          setModalSelection(sel)
          setSplitModalMode('settle')
        }}
      />

      {/* 정산하기 / 회비 걷기 공용 모달 */}
      <SplitSettlementModal
        open={Boolean(splitModalMode)}
        onClose={() => setSplitModalMode(null)}
        isCollection={splitModalMode === 'collection'}
        total={
          splitModalMode === 'collection'
            ? modalSelection?.count > 0
              ? modalSelection.expectedTotal
              : feeItems.length > 0
              ? feeExpectedTotal
              : expectedTotal
            : modalSelection?.count > 0
            ? modalSelection.actualTotal
            : actualTotal
        }
        foreignTotal={
          splitModalMode === 'collection'
            ? modalSelection?.count > 0
              ? modalSelection.foreignExpected
              : feeItems.length > 0
              ? feeForeignExpectedTotal
              : foreignExpectedTotal
            : modalSelection?.count > 0
            ? modalSelection.foreignActual
            : foreignActualTotal
        }
        krwTotal={
          splitModalMode === 'collection'
            ? modalSelection?.count > 0
              ? modalSelection.krwExpected
              : feeItems.length > 0
              ? feeKrwExpectedTotal
              : krwExpectedTotal
            : modalSelection?.count > 0
            ? modalSelection.krwActual
            : krwActualTotal
        }
        defaultHeadcount={headcount}
        tripTitle={
          modalSelection?.count > 0
            ? `${tripTitle} (선택된 ${modalSelection.count}개 일정)`
            : tripTitle
        }
        isSettled={isSettled}
        initialData={splitModalMode === 'settle' ? settlementData : null}
        onSave={(data) => {
          if (splitModalMode === 'settle') onSaveSettlement?.(data)
          setSplitModalMode(null)
        }}
        onClear={() => {
          onClearSettlement?.()
          setSplitModalMode(null)
        }}
        tripType={tripType}
        tripCurrency={tripCurrency}
        collectionData={collectionData}
        onSaveCollection={(data) => {
          onSaveCollection?.(data)
          setSplitModalMode(null)
        }}
      />
    </div>
  )
}
