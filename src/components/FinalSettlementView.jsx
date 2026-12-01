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
  FileText,
  Copy,
  Check,
} from 'lucide-react'
import { CATEGORIES, CATEGORY_KEYS, won, formatMoney, getCurrency, getDayColor } from '../data'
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
  const [modalSelection, setModalSelection] = useState(null)
  const [copiedNarrative, setCopiedNarrative] = useState(false)

  const isOverseas = tripType === 'overseas' && tripCurrency !== 'KRW'
  const currencyInfo = getCurrency(tripCurrency)
  const safeHeadcount = Math.max(1, Number(headcount) || 1)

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
  const collectedSpentAmount =
    isOverseas && collectedCurrency !== 'KRW'
      ? feeForeignActual
      : isOverseas
      ? feeKrwActual
      : feeActualTotal
  const collectedBalance = collectedTotalAmount - collectedSpentAmount

  const dualForeignCollected = Number(collectionData?.foreignCollected) || 0
  const dualKrwCollected = Number(collectionData?.krwCollected) || 0
  const dualForeignBalance = dualForeignCollected - feeForeignActual
  const dualKrwBalance = dualKrwCollected - feeKrwActual

  const exchangeNum = Number(exchangedAmount) || 0
  const exchangeBalance = exchangeNum - exchangeActualTotal

  // ========================================================
  // 카테고리별 지출 비율 바 데이터
  // ========================================================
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

  // ========================================================
  // 일차별 최종 지출 그래프 데이터 (카테고리별 지출비율처럼 가로 누적 바 + 금액/퍼센트)
  // ========================================================
  const dailyBars = useMemo(() => {
    return Array.from({ length: dayCount }, (_, idx) => {
      const d = idx + 1
      const dayList = validItems.filter((i) => Number(i.day) === d)
      const act = dayList.reduce((s, i) => s + getActual(i), 0)
      const exp = dayList.reduce((s, i) => s + getExpected(i), 0)
      const fAct = dayList.filter(isForeignItem).reduce((s, i) => s + getActual(i), 0)
      const fExp = dayList.filter(isForeignItem).reduce((s, i) => s + getExpected(i), 0)
      const kAct = dayList.filter(isKrwItem).reduce((s, i) => s + getActual(i), 0)
      const kExp = dayList.filter(isKrwItem).reduce((s, i) => s + getExpected(i), 0)
      return {
        day: d,
        color: getDayColor(d),
        val: isActualStarted ? act : exp,
        fVal: isForeignActualStarted ? fAct : fExp,
        kVal: isKrwActualStarted ? kAct : kExp,
      }
    })
  }, [validItems, dayCount, isActualStarted, isForeignActualStarted, isKrwActualStarted])

  const dailyTotalVal = useMemo(() => dailyBars.reduce((s, d) => s + d.val, 0), [dailyBars])
  const dailyForeignTotalVal = useMemo(() => dailyBars.reduce((s, d) => s + d.fVal, 0), [dailyBars])
  const dailyKrwTotalVal = useMemo(() => dailyBars.reduce((s, d) => s + d.kVal, 0), [dailyBars])

  // ========================================================
  // 동행자들이 이해하기 쉽게 말로 풀어쓴 최종 결산 리포트 (강조 스타일 + 복사용 텍스트)
  // ========================================================
  const nightDayLabel = dayCount > 1 ? `${dayCount - 1}박 ${dayCount}일 일정` : '당일치기 일정'

  // 회비 걷기 시 그룹 방식(그룹 균등 / 인원수 비례)을 선택했을 때 그룹별 부담금 계산
  const groupBurdenInfo = useMemo(() => {
    if (
      !collectionData ||
      collectionData.mode !== 'group' ||
      !Array.isArray(collectionData.groups) ||
      collectionData.groups.length === 0
    ) {
      return null
    }
    const groups = collectionData.groups
    const splitType = collectionData.groupSplitType === 'byPeople' ? 'byPeople' : 'equal'
    const totalMembers = groups.reduce((s, g) => s + Math.max(1, Number(g.members) || 1), 0)
    const groupCount = groups.length

    const list = groups.map((g, idx) => {
      const members = Math.max(1, Number(g.members) || 1)
      const ratio = splitType === 'byPeople' ? (totalMembers > 0 ? members / totalMembers : 0) : 1 / groupCount
      return {
        name: g.name || `그룹 ${String.fromCharCode(65 + idx)}`,
        members,
        amount: Math.round(actualTotal * ratio),
        foreignAmount: Math.round(foreignActualTotal * ratio),
        krwAmount: Math.round(krwActualTotal * ratio),
      }
    })

    return {
      splitType,
      splitTypeLabel: splitType === 'byPeople' ? '인원수 비례' : '그룹 균등',
      groupCount,
      list,
    }
  }, [collectionData, actualTotal, foreignActualTotal, krwActualTotal])

  const narrativeItems = useMemo(() => {
    const entries = []

    // 1. 총 지출 및 예산 대비 손익 (N박 M일 일정, 예상 경비 괄호 제거)
    if (isOverseas) {
      const fStr = formatMoney(foreignActualTotal, tripCurrency)
      const kStr = won(krwActualTotal)
      entries.push({
        plain: `이번 ${tripTitle} ${nightDayLabel} · 총 ${safeHeadcount}명의 최종 지출 총액은 현지 외화 ${fStr}, 원화 ${kStr}입니다.`,
        node: (
          <>
            이번 <strong className="font-black text-slate-950">{tripTitle}</strong>{' '}
            <strong className="font-extrabold text-indigo-700">{nightDayLabel}</strong> · 총{' '}
            <strong className="font-extrabold text-slate-900">{safeHeadcount}명</strong>의 최종 지출 총액은 현지 외화{' '}
            <span className="text-sm sm:text-base font-black text-indigo-700 tabular-nums">{fStr}</span>, 원화{' '}
            <span className="text-sm sm:text-base font-black text-emerald-700 tabular-nums">{kStr}</span>입니다.
          </>
        ),
      })
    } else {
      const actStr = won(actualTotal)
      const expStr = won(expectedTotal)
      const diffPlain =
        diffTotal > 0
          ? `당초 예상 경비 ${expStr}보다 ${won(diffTotal)}을 더 사용했습니다.`
          : diffTotal < 0
          ? `당초 예상 경비 ${expStr}보다 ${won(Math.abs(diffTotal))}을 절약했습니다.`
          : `당초 예상 경비 ${expStr}와 정확히 일치합니다.`

      entries.push({
        plain: `이번 ${tripTitle} ${nightDayLabel} · 총 ${safeHeadcount}명의 최종 지출 총액은 ${actStr}이며, ${diffPlain}`,
        node: (
          <>
            이번 <strong className="font-black text-slate-950">{tripTitle}</strong>{' '}
            <strong className="font-extrabold text-indigo-700">{nightDayLabel}</strong> · 총{' '}
            <strong className="font-extrabold text-slate-900">{safeHeadcount}명</strong>의 최종 지출 총액은{' '}
            <span className="text-sm sm:text-base font-black text-indigo-700 tabular-nums">{actStr}</span>이며, 당초 예상 경비{' '}
            <strong className="font-extrabold text-slate-700 tabular-nums">{expStr}</strong>
            {diffTotal > 0 ? (
              <>
                보다 <span className="text-sm sm:text-base font-black text-rose-600 tabular-nums">{won(diffTotal)} 초과</span> 사용했습니다.
              </>
            ) : diffTotal < 0 ? (
              <>
                보다 <span className="text-sm sm:text-base font-black text-emerald-600 tabular-nums">{won(Math.abs(diffTotal))} 절약</span>했습니다.
              </>
            ) : (
              <>
                와 <strong className="font-black text-emerald-600">정확히 일치</strong>합니다.
              </>
            )}
          </>
        ),
      })
    }

    // 2. 1/N 부담액 + 그룹별 회비 방식(그룹 균등 / 인원수 비례) 선택 시 그룹당 부담액 함께 표시
    if (isOverseas) {
      const perF = formatMoney(Math.round(foreignActualTotal / safeHeadcount), tripCurrency)
      const perK = won(Math.round(krwActualTotal / safeHeadcount))
      let groupPlain = ''
      let groupNode = null

      if (groupBurdenInfo) {
        if (groupBurdenInfo.splitType === 'equal') {
          const g0 = groupBurdenInfo.list[0]
          const gF = formatMoney(g0.foreignAmount, tripCurrency)
          const gK = won(g0.krwAmount)
          groupPlain = ` 회비 기준(${groupBurdenInfo.splitTypeLabel}, ${groupBurdenInfo.groupCount}그룹)으로는 그룹당 외화 ${gF}, 원화 ${gK}씩 부담됩니다.`
          groupNode = (
            <>
              {' '}회비 기준(<strong className="font-extrabold text-violet-700">{groupBurdenInfo.splitTypeLabel} · {groupBurdenInfo.groupCount}그룹</strong>)으로는 그룹당 외화{' '}
              <span className="text-sm sm:text-base font-black text-violet-700 tabular-nums">{gF}</span>, 원화{' '}
              <span className="text-sm sm:text-base font-black text-emerald-700 tabular-nums">{gK}</span>씩 부담됩니다.
            </>
          )
        } else {
          const partsPlain = groupBurdenInfo.list
            .map((g) => `${g.name}(${g.members}명) 외화 ${formatMoney(g.foreignAmount, tripCurrency)} · 원화 ${won(g.krwAmount)}`)
            .join(', ')
          groupPlain = ` 회비 기준(${groupBurdenInfo.splitTypeLabel})으로는 ${partsPlain} 부담됩니다.`
          groupNode = (
            <>
              {' '}회비 기준(<strong className="font-extrabold text-violet-700">{groupBurdenInfo.splitTypeLabel}</strong>)으로는{' '}
              {groupBurdenInfo.list.map((g, i) => (
                <span key={i}>
                  {i > 0 && ', '}
                  <strong className="font-extrabold text-slate-900">{g.name}({g.members}명)</strong>{' '}
                  <span className="font-black text-violet-700 tabular-nums">
                    {formatMoney(g.foreignAmount, tripCurrency)} / {won(g.krwAmount)}
                  </span>
                </span>
              ))}
              씩 부담됩니다.
            </>
          )
        }
      }

      entries.push({
        plain: `전체 지출을 ${safeHeadcount}명이 1/N로 나누면 1인당 현지 외화 ${perF}, 원화 ${perK}입니다.${groupPlain}`,
        node: (
          <>
            전체 지출을 <strong className="font-extrabold text-slate-900">{safeHeadcount}명</strong>이 1/N로 나누면 1인당 현지 외화{' '}
            <span className="text-sm sm:text-base font-black text-indigo-700 tabular-nums">{perF}</span>, 원화{' '}
            <span className="text-sm sm:text-base font-black text-emerald-700 tabular-nums">{perK}</span>입니다.
            {groupNode}
          </>
        ),
      })
    } else {
      const perPersonStr = won(Math.round(actualTotal / safeHeadcount))
      let groupPlain = ''
      let groupNode = null

      if (groupBurdenInfo) {
        if (groupBurdenInfo.splitType === 'equal') {
          const perGroupStr = won(groupBurdenInfo.list[0].amount)
          groupPlain = ` 그룹당 회비 기준(${groupBurdenInfo.splitTypeLabel}, ${groupBurdenInfo.groupCount}그룹)으로는 그룹당 ${perGroupStr}씩 부담됩니다.`
          groupNode = (
            <>
              {' '}그룹당 회비 기준(<strong className="font-extrabold text-violet-700">{groupBurdenInfo.splitTypeLabel} · {groupBurdenInfo.groupCount}그룹</strong>)으로는 그룹당{' '}
              <span className="text-sm sm:text-base font-black text-violet-700 tabular-nums">{perGroupStr}</span>씩 부담됩니다.
            </>
          )
        } else {
          const partsPlain = groupBurdenInfo.list
            .map((g) => `${g.name}(${g.members}명) ${won(g.amount)}`)
            .join(', ')
          groupPlain = ` 그룹당 회비 기준(${groupBurdenInfo.splitTypeLabel})으로는 ${partsPlain}씩 부담됩니다.`
          groupNode = (
            <>
              {' '}그룹당 회비 기준(<strong className="font-extrabold text-violet-700">{groupBurdenInfo.splitTypeLabel}</strong>)으로는{' '}
              {groupBurdenInfo.list.map((g, i) => (
                <span key={i}>
                  {i > 0 && ', '}
                  <strong className="font-extrabold text-slate-900">{g.name}({g.members}명)</strong>{' '}
                  <span className="text-sm sm:text-base font-black text-violet-700 tabular-nums">{won(g.amount)}</span>
                </span>
              ))}
              씩 부담됩니다.
            </>
          )
        }
      }

      entries.push({
        plain: `전체 지출을 ${safeHeadcount}명이 1/N로 나누면 1인당 최종 부담 금액은 ${perPersonStr}입니다.${groupPlain}`,
        node: (
          <>
            전체 지출을 <strong className="font-extrabold text-slate-900">{safeHeadcount}명</strong>이 1/N로 나누면 1인당 최종 부담 금액은{' '}
            <span className="text-sm sm:text-base font-black text-indigo-700 tabular-nums">{perPersonStr}</span>입니다.
            {groupNode}
          </>
        ),
      })
    }

    // 3. 회비 결산 (마지막을 "1인당 N원입니다."로 마무리)
    if (isCollected && collectionData) {
      if (isDualCollection) {
        const perF = formatMoney(Math.round(Math.abs(dualForeignBalance) / safeHeadcount), tripCurrency)
        const perK = won(Math.round(Math.abs(dualKrwBalance) / safeHeadcount))
        entries.push({
          plain: `회비는 외화 ${formatMoney(dualForeignCollected, tripCurrency)}을 걷어 ${formatMoney(
            feeForeignActual,
            tripCurrency
          )}을 사용했고(차익 ${dualForeignBalance >= 0 ? '+' : '-'}${formatMoney(
            Math.abs(dualForeignBalance),
            tripCurrency
          )}), 원화는 ${won(dualKrwCollected)}을 걷어 ${won(feeKrwActual)}을 사용했습니다(차익 ${
            dualKrwBalance >= 0 ? '+' : '-'
          }${won(Math.abs(dualKrwBalance))}). 정산 금액은 1인당 외화 ${perF}, 원화 ${perK}입니다.`,
          node: (
            <>
              회비는 외화 <strong className="font-black text-slate-900 tabular-nums">{formatMoney(dualForeignCollected, tripCurrency)}</strong>을 걷어{' '}
              <strong className="font-black text-indigo-700 tabular-nums">{formatMoney(feeForeignActual, tripCurrency)}</strong>을 사용했고(차익{' '}
              <strong className={`font-black tabular-nums ${dualForeignBalance < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {dualForeignBalance >= 0 ? '+' : '-'}{formatMoney(Math.abs(dualForeignBalance), tripCurrency)}
              </strong>
              ), 원화는 <strong className="font-black text-slate-900 tabular-nums">{won(dualKrwCollected)}</strong>을 걷어{' '}
              <strong className="font-black text-indigo-700 tabular-nums">{won(feeKrwActual)}</strong>을 사용했습니다(차익{' '}
              <strong className={`font-black tabular-nums ${dualKrwBalance < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                {dualKrwBalance >= 0 ? '+' : '-'}{won(Math.abs(dualKrwBalance))}
              </strong>
              ). 최종 {dualForeignBalance >= 0 && dualKrwBalance >= 0 ? '환급' : '정산'} 금액은{' '}
              <span className="text-sm sm:text-base font-black text-indigo-700 tabular-nums">
                1인당 외화 {perF}, 원화 {perK}입니다.
              </span>
            </>
          ),
        })
      } else {
        const colStr = formatMoney(collectedTotalAmount, collectedCurrency)
        const spentStr = formatMoney(collectedSpentAmount, collectedCurrency)
        const perValStr = formatMoney(
          Math.round(Math.abs(collectedBalance) / safeHeadcount),
          collectedCurrency
        )
        const diffStr = formatMoney(Math.abs(collectedBalance), collectedCurrency)

        if (collectedBalance > 0) {
          entries.push({
            plain: `모임 회비는 총 ${colStr}을 걷어 ${spentStr}을 사용했으며, 최종 차익은 +${diffStr} 남음으로 환급 금액은 1인당 ${perValStr}입니다.`,
            node: (
              <>
                모임 회비는 총 <strong className="font-black text-slate-900 tabular-nums">{colStr}</strong>을 걷어{' '}
                <strong className="font-black text-indigo-700 tabular-nums">{spentStr}</strong>을 사용했으며, 최종 차익은{' '}
                <span className="text-sm sm:text-base font-black text-emerald-600 tabular-nums">+{diffStr} 남음</span>으로 환급 금액은{' '}
                <span className="text-sm sm:text-base font-black text-indigo-700 underline decoration-indigo-200 underline-offset-4 tabular-nums">
                  1인당 {perValStr}입니다.
                </span>
              </>
            ),
          })
        } else if (collectedBalance < 0) {
          entries.push({
            plain: `모임 회비는 총 ${colStr}을 걷어 ${spentStr}을 사용했으며, 최종 차익은 -${diffStr} 부족으로 추가 정산 금액은 1인당 ${perValStr}입니다.`,
            node: (
              <>
                모임 회비는 총 <strong className="font-black text-slate-900 tabular-nums">{colStr}</strong>을 걷어{' '}
                <strong className="font-black text-indigo-700 tabular-nums">{spentStr}</strong>을 사용했으며, 최종 차익은{' '}
                <span className="text-sm sm:text-base font-black text-rose-600 tabular-nums">-{diffStr} 부족</span>으로 추가 정산 금액은{' '}
                <span className="text-sm sm:text-base font-black text-rose-600 underline decoration-rose-200 underline-offset-4 tabular-nums">
                  1인당 {perValStr}입니다.
                </span>
              </>
            ),
          })
        } else {
          entries.push({
            plain: `모임 회비는 총 ${colStr}을 걷어 ${spentStr}을 모두 사용했으며, 추가 정산 및 환급 금액은 1인당 ${formatMoney(0, collectedCurrency)}입니다.`,
            node: (
              <>
                모임 회비는 총 <strong className="font-black text-slate-900 tabular-nums">{colStr}</strong>을 걷어{' '}
                <strong className="font-black text-indigo-700 tabular-nums">{spentStr}</strong>을 모두 사용했으며, 추가 정산 및 환급 금액은{' '}
                <span className="text-sm sm:text-base font-black text-emerald-600 tabular-nums">
                  1인당 {formatMoney(0, collectedCurrency)}입니다.
                </span>
              </>
            ),
          })
        }
      }
    }

    // 4. 환전 금액 결산
    if (exchangeNum > 0) {
      const exStr = formatMoney(exchangeNum, tripCurrency)
      const exSpentStr = formatMoney(exchangeActualTotal, tripCurrency)
      const exDiffStr = formatMoney(Math.abs(exchangeBalance), tripCurrency)
      entries.push({
        plain: `환전한 돈 ${exStr} 중 ${exSpentStr}을 사용해 ${
          exchangeBalance >= 0 ? `${exDiffStr}이 남았습니다.` : `${exDiffStr}을 더 사용했습니다.`
        }`,
        node: (
          <>
            환전한 돈 <strong className="font-black text-slate-900 tabular-nums">{exStr}</strong> 중{' '}
            <strong className="font-black text-indigo-700 tabular-nums">{exSpentStr}</strong>을 사용해{' '}
            <span
              className={`text-sm sm:text-base font-black tabular-nums ${
                exchangeBalance >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {exchangeBalance >= 0 ? `${exDiffStr} 남음` : `${exDiffStr} 초과`}
            </span>
            입니다.
          </>
        ),
      })
    }

    // 5. 최다 지출 카테고리 & 일차
    if (!isOverseas) {
      const topCatKey = sortedAllCats[0]
      const topDay = [...dailyBars].sort((a, b) => b.val - a.val)[0]
      if (topCatKey && topDay && topDay.val > 0) {
        const topCat = CATEGORIES[topCatKey]
        const catPct = pct(baseSumsForBar[topCatKey], baseTotalForBar).toFixed(0)
        const dayPct = pct(topDay.val, dailyTotalVal).toFixed(0)
        entries.push({
          plain: `지출 비중이 가장 컸던 항목은 '${topCat.label}' ${won(
            baseSumsForBar[topCatKey]
          )} (${catPct}%)이며, 지출이 가장 많았던 날은 ${topDay.day}일차 ${won(
            topDay.val
          )} (${dayPct}%)였습니다.`,
          node: (
            <>
              지출 비중이 가장 컸던 항목은{' '}
              <strong className="text-sm font-black text-indigo-700">&lsquo;{topCat.label}&rsquo;</strong>{' '}
              <span className="font-black text-slate-900 tabular-nums">
                {won(baseSumsForBar[topCatKey])} ({catPct}%)
              </span>
              이며, 지출이 가장 많았던 날은{' '}
              <strong className="text-sm font-black text-amber-700">{topDay.day}일차</strong>{' '}
              <span className="font-black text-slate-900 tabular-nums">
                {won(topDay.val)} ({dayPct}%)
              </span>
              였습니다.
            </>
          ),
        })
      }
    }

    return entries
  }, [
    isOverseas,
    tripTitle,
    nightDayLabel,
    safeHeadcount,
    foreignActualTotal,
    tripCurrency,
    krwActualTotal,
    diffTotal,
    expectedTotal,
    actualTotal,
    groupBurdenInfo,
    isCollected,
    collectionData,
    isDualCollection,
    dualForeignBalance,
    dualKrwBalance,
    dualForeignCollected,
    feeForeignActual,
    dualKrwCollected,
    feeKrwActual,
    collectedBalance,
    collectedCurrency,
    collectedTotalAmount,
    collectedSpentAmount,
    exchangeNum,
    exchangeBalance,
    exchangeActualTotal,
    sortedAllCats,
    dailyBars,
    baseSumsForBar,
    baseTotalForBar,
    dailyTotalVal,
  ])

  const handleCopyNarrative = async () => {
    const text = `[${tripTitle} 최종 결산 안내]\n${narrativeItems.map((l) => `• ${l.plain}`).join('\n')}`
    try {
      await navigator.clipboard.writeText(text)
      setCopiedNarrative(true)
      setTimeout(() => setCopiedNarrative(false), 2000)
    } catch {
      // ignore
    }
  }

  return (
    <div className="space-y-5">
      {/* ======================================================== */}
      {/* 1. 통합 카드: 여행 결산 요약 + 회비 결산 + 카테고리별 지출 비율 + 일차별 최종 지출 그래프 */}
      {/* ======================================================== */}
      <section className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-slate-200/90 sm:p-6 space-y-6">
        {/* 1-1) 여행 결산 요약 헤더 & 핵심 금액 */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-600 text-white shadow-sm shadow-indigo-500/20">
                <Receipt className="h-5 w-5" />
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-black text-slate-900">여행 결산 요약</h2>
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
                onClick={() => {
                  setModalSelection(null)
                  setSettleModalOpen(true)
                }}
                className="flex items-center gap-1.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-xs font-black text-white shadow-sm shadow-indigo-500/20 transition active:scale-95"
              >
                <Calculator className="h-4 w-4" />
                <span>총액으로 정산하기</span>
              </button>
            )}
          </div>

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
                  <Wallet className="h-3.5 w-3.5" /> 최종 지출 총액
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
                  최종 지출 총액 ÷ {safeHeadcount}명
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 1-2) 회비 결산 (걷은 금액 / 사용한 금액 / 차익) + 환전 (있을 경우) */}
        {(isCollected || exchangeNum > 0) && (
          <div className="border-t border-slate-100 pt-5 space-y-3">
            <div className="flex items-center gap-2">
              <WalletCards className="h-4 w-4 text-emerald-600" />
              <h3 className="text-sm font-extrabold text-slate-800">회비 · 환전 결산</h3>
            </div>

            {isCollected && collectionData && (
              isDualCollection ? (
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <div className="rounded-2xl bg-indigo-50/50 p-3.5 ring-1 ring-indigo-100">
                    <p className="text-xs font-black text-indigo-700 mb-2">현지 외화 회비 ({currencyInfo.code})</p>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-white p-2.5 ring-1 ring-indigo-100">
                        <span className="text-[10px] font-bold text-slate-500 block">걷은 회비</span>
                        <p className="mt-0.5 text-sm font-black text-slate-900 tabular-nums">
                          {formatMoney(dualForeignCollected, tripCurrency)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white p-2.5 ring-1 ring-indigo-100">
                        <span className="text-[10px] font-bold text-slate-500 block">사용한 회비</span>
                        <p className="mt-0.5 text-sm font-black text-indigo-700 tabular-nums">
                          {formatMoney(feeForeignActual, tripCurrency)}
                        </p>
                      </div>
                      <div className={`rounded-xl p-2.5 ring-1 ${dualForeignBalance < 0 ? 'bg-rose-50 ring-rose-200' : 'bg-emerald-50 ring-emerald-200'}`}>
                        <span className="text-[10px] font-bold text-slate-600 block">차익</span>
                        <p className={`mt-0.5 text-sm font-black tabular-nums ${dualForeignBalance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {dualForeignBalance >= 0
                            ? `+${formatMoney(dualForeignBalance, tripCurrency)}`
                            : `-${formatMoney(Math.abs(dualForeignBalance), tripCurrency)}`}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/80">
                    <p className="text-xs font-black text-slate-700 mb-2">원화 회비 (KRW ₩)</p>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 block">걷은 회비</span>
                        <p className="mt-0.5 text-sm font-black text-slate-900 tabular-nums">
                          {won(dualKrwCollected)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200">
                        <span className="text-[10px] font-bold text-slate-500 block">사용한 회비</span>
                        <p className="mt-0.5 text-sm font-black text-indigo-700 tabular-nums">
                          {won(feeKrwActual)}
                        </p>
                      </div>
                      <div className={`rounded-xl p-2.5 ring-1 ${dualKrwBalance < 0 ? 'bg-rose-50 ring-rose-200' : 'bg-emerald-50 ring-emerald-200'}`}>
                        <span className="text-[10px] font-bold text-slate-600 block">차익</span>
                        <p className={`mt-0.5 text-sm font-black tabular-nums ${dualKrwBalance < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {dualKrwBalance >= 0 ? `+${won(dualKrwBalance)}` : `-${won(Math.abs(dualKrwBalance))}`}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-2xl bg-slate-50/90 p-3.5 ring-1 ring-slate-200/70">
                    <span className="text-[11px] font-bold text-slate-500 block">걷은 회비</span>
                    <p className="mt-1 text-xl font-black text-slate-900 tabular-nums">
                      {formatMoney(collectedTotalAmount, collectedCurrency)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      1인당 {formatMoney(Math.round(collectedTotalAmount / safeHeadcount), collectedCurrency)}씩 모금
                    </p>
                  </div>

                  <div className="rounded-2xl bg-slate-50/90 p-3.5 ring-1 ring-slate-200/70">
                    <span className="text-[11px] font-bold text-slate-500 block">사용한 회비</span>
                    <p className="mt-1 text-xl font-black text-indigo-700 tabular-nums">
                      {formatMoney(collectedSpentAmount, collectedCurrency)}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">타임라인 &apos;회비&apos; 체크 지출 합계</p>
                  </div>

                  <div
                    className={`rounded-2xl p-3.5 ring-1 ${
                      collectedBalance < 0
                        ? 'bg-rose-50/70 ring-rose-200'
                        : 'bg-emerald-50/70 ring-emerald-200'
                    }`}
                  >
                    <span className="text-[11px] font-bold text-slate-600 block">회비 차익 (남은 돈 / 부족)</span>
                    <p
                      className={`mt-1 text-xl font-black tabular-nums ${
                        collectedBalance < 0 ? 'text-rose-700' : 'text-emerald-700'
                      }`}
                    >
                      {collectedBalance >= 0
                        ? `+${formatMoney(collectedBalance, collectedCurrency)} 남음`
                        : `-${formatMoney(Math.abs(collectedBalance), collectedCurrency)} 부족`}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      1인당 {collectedBalance >= 0 ? '환급' : '추가 분담'}{' '}
                      <strong>
                        {formatMoney(Math.round(Math.abs(collectedBalance) / safeHeadcount), collectedCurrency)}
                      </strong>
                    </p>
                  </div>
                </div>
              )
            )}

            {exchangeNum > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                <div className="rounded-2xl bg-amber-50/50 p-3.5 ring-1 ring-amber-200/70">
                  <span className="text-[11px] font-bold text-amber-800 block">환전한 금액</span>
                  <p className="mt-1 text-lg font-black text-slate-900 tabular-nums">
                    {formatMoney(exchangeNum, tripCurrency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-amber-50/50 p-3.5 ring-1 ring-amber-200/70">
                  <span className="text-[11px] font-bold text-amber-800 block">환전 사용 금액</span>
                  <p className="mt-1 text-lg font-black text-indigo-700 tabular-nums">
                    {formatMoney(exchangeActualTotal, tripCurrency)}
                  </p>
                </div>
                <div className="rounded-2xl bg-amber-50/50 p-3.5 ring-1 ring-amber-200/70">
                  <span className="text-[11px] font-bold text-amber-800 block">환전 차익</span>
                  <p className={`mt-1 text-lg font-black tabular-nums ${exchangeBalance < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    {exchangeBalance >= 0
                      ? `+${formatMoney(exchangeBalance, tripCurrency)} 남음`
                      : `-${formatMoney(Math.abs(exchangeBalance), tripCurrency)} 부족`}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 1-3) 카테고리별 지출 비율 + 일차별 최종 지출 가로 그래프 (같은 통합 카드 안) */}
        <div className="border-t border-slate-100 pt-5 space-y-5">
          {/* A. 카테고리별 지출 비율 */}
          {isOverseas ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
                  <span className="flex items-center gap-1 font-bold text-indigo-700">
                    <Coins className="h-3.5 w-3.5" />
                    카테고리별 지출 비율 · 현지 외화 ({currencyInfo.symbol})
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

              <div>
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
                  <span className="flex items-center gap-1 font-bold text-slate-700">
                    <Wallet className="h-3.5 w-3.5 text-slate-600" />
                    카테고리별 지출 비율 · 원화 (₩)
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
            </div>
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
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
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

          {/* B. 일차별 최종 지출 가로 그래프 (카테고리별 지출비율처럼 밑에 금액과 퍼센트 표시) */}
          <div className="pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2 font-medium">
              <span className="flex items-center gap-1 font-bold text-slate-700">
                <CalendarDays className="h-3.5 w-3.5 text-indigo-600" />
                일차별 최종 지출 ({isOverseas ? `현지 외화 ${currencyInfo.symbol} 기준` : isActualStarted ? '실제 지출액 기준' : '예상 지출액 기준'})
              </span>
              <span>총 {dayCount}일</span>
            </div>

            {isOverseas ? (
              <div className="space-y-3">
                {/* 외화 일차별 바 */}
                <div>
                  <div className="flex h-10 w-full overflow-hidden rounded-2xl bg-slate-100 p-1 ring-1 ring-slate-200 shadow-inner">
                    {dailyBars.map((row) => {
                      const p = pct(row.fVal, dailyForeignTotalVal)
                      if (p <= 0) return null
                      return (
                        <div
                          key={row.day}
                          className="relative flex h-full items-center justify-center transition-all duration-300 first:rounded-l-xl last:rounded-r-xl"
                          style={{
                            width: `${p}%`,
                            minWidth: p > 2 ? '14px' : '4px',
                            backgroundColor: row.color,
                          }}
                          title={`${row.day}일차: ${formatMoney(row.fVal, tripCurrency)} (${p.toFixed(1)}%)`}
                        >
                          {p >= 5 && (
                            <span className="truncate px-1 text-[11px] font-extrabold text-white drop-shadow-sm select-none">
                              {row.day}일차
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {dailyBars.map((row) => {
                      const p = pct(row.fVal, dailyForeignTotalVal)
                      return (
                        <span
                          key={row.day}
                          className="flex shrink-0 items-center gap-1 rounded-md sm:rounded-xl bg-slate-100 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-slate-700 ring-1 ring-slate-200/60"
                        >
                          <span
                            className="h-1.5 w-1.5 sm:h-2.5 sm:w-2.5 rounded-full"
                            style={{ backgroundColor: row.color }}
                          />
                          <span>{row.day}일차</span>
                          <span className="font-bold tabular-nums text-slate-900">
                            {formatMoney(row.fVal, tripCurrency)}
                          </span>
                          <span className="text-[9px] sm:text-[10px] opacity-75">({p.toFixed(0)}%)</span>
                        </span>
                      )
                    })}
                  </div>
                </div>

                {/* 원화 일차별 바 (원화 지출이 있을 때) */}
                {dailyKrwTotalVal > 0 && (
                  <div>
                    <div className="flex h-9 w-full overflow-hidden rounded-2xl bg-slate-100 p-1 ring-1 ring-slate-200 shadow-inner">
                      {dailyBars.map((row) => {
                        const p = pct(row.kVal, dailyKrwTotalVal)
                        if (p <= 0) return null
                        return (
                          <div
                            key={row.day}
                            className="relative flex h-full items-center justify-center transition-all duration-300 first:rounded-l-xl last:rounded-r-xl"
                            style={{
                              width: `${p}%`,
                              minWidth: p > 2 ? '14px' : '4px',
                              backgroundColor: row.color,
                            }}
                            title={`${row.day}일차 원화: ${won(row.kVal)} (${p.toFixed(1)}%)`}
                          >
                            {p >= 5 && (
                              <span className="truncate px-1 text-[11px] font-extrabold text-white drop-shadow-sm select-none">
                                {row.day}일차
                              </span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 sm:gap-2">
                      {dailyBars.map((row) => {
                        if (row.kVal <= 0) return null
                        const p = pct(row.kVal, dailyKrwTotalVal)
                        return (
                          <span
                            key={row.day}
                            className="flex shrink-0 items-center gap-1 rounded-md sm:rounded-xl bg-slate-100 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-slate-700 ring-1 ring-slate-200/60"
                          >
                            <span
                              className="h-1.5 w-1.5 sm:h-2.5 sm:w-2.5 rounded-full"
                              style={{ backgroundColor: row.color }}
                            />
                            <span>{row.day}일차(₩)</span>
                            <span className="font-bold tabular-nums text-slate-900">
                              {formatShortMoney(row.kVal, 'KRW')}
                            </span>
                            <span className="text-[9px] sm:text-[10px] opacity-75">({p.toFixed(0)}%)</span>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div>
                <div className="flex h-11 w-full overflow-hidden rounded-2xl bg-slate-100 p-1 ring-1 ring-slate-200 shadow-inner">
                  {dailyBars.map((row) => {
                    const p = pct(row.val, dailyTotalVal)
                    if (p <= 0) return null
                    return (
                      <div
                        key={row.day}
                        className="relative flex h-full items-center justify-center transition-all duration-300 first:rounded-l-xl last:rounded-r-xl"
                        style={{
                          width: `${p}%`,
                          minWidth: p > 2 ? '14px' : '4px',
                          backgroundColor: row.color,
                        }}
                        title={`${row.day}일차 (${dayLabel?.(row.day) || ''}): ${won(row.val)} (${p.toFixed(1)}%)`}
                      >
                        {p >= 5 && (
                          <span className="truncate px-1 text-[11px] font-extrabold text-white drop-shadow-sm select-none">
                            {row.day}일차
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {dailyBars.map((row) => {
                    const p = pct(row.val, dailyTotalVal)
                    return (
                      <span
                        key={row.day}
                        className="flex shrink-0 items-center gap-1 rounded-md sm:rounded-xl bg-slate-100 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-xs font-semibold text-slate-700 ring-1 ring-slate-200/60"
                      >
                        <span
                          className="h-1.5 w-1.5 sm:h-2.5 sm:w-2.5 rounded-full"
                          style={{ backgroundColor: row.color }}
                        />
                        <span>{row.day}일차</span>
                        <span className="font-bold tabular-nums text-slate-900">
                          {formatShortMoney(row.val, 'KRW')}
                        </span>
                        <span className="text-[9px] sm:text-[10px] opacity-75">({p.toFixed(0)}%)</span>
                      </span>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ======================================================== */}
      {/* 2. 동행자들이 한눈에 이해할 수 있도록 말로 풀어쓴 최종 결산 안내 */}
      {/* ======================================================== */}
      <section className="rounded-3xl bg-indigo-50/60 p-5 shadow-sm ring-1 ring-indigo-200/80 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/60 pb-3">
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-black text-slate-900">여행 최종 결산 안내</h3>
              <p className="text-[11px] font-medium text-slate-500">
                함께 여행한 동행자들이 바로 이해할 수 있게 핵심 정산 내용을 정리했습니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyNarrative}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold shadow-xs transition active:scale-95 ${
              copiedNarrative
                ? 'bg-emerald-600 text-white'
                : 'bg-white text-indigo-700 ring-1 ring-indigo-200 hover:bg-indigo-100/70'
            }`}
          >
            {copiedNarrative ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedNarrative ? '복사됨!' : '공유 문구 복사'}</span>
          </button>
        </div>

        <ul className="space-y-2.5">
          {narrativeItems.map((entry, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 rounded-2xl bg-white/95 px-4 py-3 text-xs sm:text-[13.5px] font-semibold text-slate-700 leading-relaxed ring-1 ring-indigo-100 shadow-2xs"
            >
              <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-indigo-600 text-[11px] font-black text-white">
                {idx + 1}
              </span>
              <span>{entry.node}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* ======================================================== */}
      {/* 3. 최종 결산 하단 통합 카드 (체크된 일정 정산 요약 + 필터 선택 + 카테고리별 지출 금액 + 상세내역) */}
      {/* ======================================================== */}
      <CheckedSettlementPanel
        items={items}
        dayCount={dayCount}
        dayLabel={dayLabel}
        tripType={tripType}
        tripCurrency={tripCurrency}
        readOnly={readOnly}
        onOpenSettle={(sel) => {
          setModalSelection(sel)
          setSettleModalOpen(true)
        }}
        showActionButtons={!readOnly}
      />

      {/* 총액 / 체크된 일정 정산 모달 */}
      {!readOnly && (
        <SplitSettlementModal
          open={settleModalOpen}
          onClose={() => {
            setSettleModalOpen(false)
            setModalSelection(null)
          }}
          isCollection={false}
          total={modalSelection ? modalSelection.actualTotal : actualTotal}
          foreignTotal={modalSelection ? modalSelection.foreignActual : foreignActualTotal}
          krwTotal={modalSelection ? modalSelection.krwActual : krwActualTotal}
          defaultHeadcount={safeHeadcount}
          tripTitle={
            modalSelection
              ? `${tripTitle} (체크된 ${modalSelection.count}개 일정 정산)`
              : `${tripTitle} 총액 정산`
          }
          isSettled={isSettled}
          initialData={settlementData}
          onSave={(data) => {
            onSaveSettlement?.(data)
            setSettleModalOpen(false)
            setModalSelection(null)
          }}
          onClear={() => {
            onClearSettlement?.()
            setSettleModalOpen(false)
            setModalSelection(null)
          }}
          tripType={tripType}
          tripCurrency={tripCurrency}
          collectionData={collectionData}
          onSaveCollection={(data) => {
            onSaveCollection?.(data)
            setSettleModalOpen(false)
            setModalSelection(null)
          }}
        />
      )}
    </div>
  )
}
