import { useEffect } from 'react'
import {
  X,
  Calendar,
  Clock,
  MapPin,
  Phone,
  StickyNote,
  ExternalLink,
  Wallet,
  Receipt,
  Sparkles,
  Pencil,
  Ban,
  EyeOff,
  CheckCircle2,
  Coins,
  Link2,
} from 'lucide-react'
import { CATEGORIES, formatMoney, getCurrency, won } from '../data'

const WEEK_KO = ['일', '월', '화', '수', '목', '금', '토']

function formatFullDateAndDay(startDate, dayNum) {
  const d = Number(dayNum || 1)
  if (!startDate) return { dateText: '', weekday: '' }
  const dt = new Date(`${startDate}T00:00:00`)
  if (isNaN(dt.getTime())) return { dateText: '', weekday: '' }
  dt.setDate(dt.getDate() + d - 1)
  const y = dt.getFullYear()
  const m = dt.getMonth() + 1
  const day = dt.getDate()
  const weekday = WEEK_KO[dt.getDay()]
  return {
    dateText: `${y}년 ${m}월 ${day}일`,
    weekday: `${weekday}요일`,
  }
}

/**
 * 일정 상세 보기 모달 (읽기 전용 뷰어)
 * - 편집창(input) 형태가 아닌, 모바일/PC에서 긴 메모와 일정 정보를 한눈에 깔끔하게 읽기 위한 카드 뷰
 */
export default function ScheduleDetailModal({
  item,
  stayInfo = null,
  startDate = '',
  tripCurrency = 'KRW',
  exchangeRate = 1,
  readOnly = false,
  onClose,
  onEdit,
}) {
  useEffect(() => {
    if (!item) return
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [item, onClose])

  if (!item) return null

  const cat = CATEGORIES[item.category] ?? CATEGORIES.etc
  const CatIcon = cat.icon
  const itemCurrency = item.currency || tripCurrency || 'KRW'
  const currencyMeta = getCurrency(itemCurrency)
  const isForeign = itemCurrency !== 'KRW'

  const { dateText, weekday } = formatFullDateAndDay(startDate, item.day)

  const hasExpected = item.expense !== undefined && item.expense !== null && item.expense !== ''
  const expectedVal = hasExpected ? Number(item.expense) || 0 : 0
  const hasActual =
    item.actualExpense !== undefined && item.actualExpense !== null && item.actualExpense !== ''
  const actualVal = hasActual ? Number(item.actualExpense) || 0 : null

  const memoText = (item.memo || item.note || '').trim()

  // 등록된 링크 수집
  const userLinks =
    Array.isArray(item.links) && item.links.length > 0
      ? item.links.filter((l) => l && l.url && l.url.trim())
      : item.customNaverUrl
      ? [{ name: '상세보기', url: item.customNaverUrl }]
      : []

  // 특이사항 항목 자동 정리
  const specialNotes = []
  if (item.isAlternative) {
    specialNotes.push({
      label: '대체 일정',
      detail: '본 일정 대신 선택할 수 있는 대체 후보 일정입니다.',
      tone: 'bg-amber-50 text-amber-800 ring-amber-200',
      icon: Sparkles,
    })
  }
  if (item.isSkipped) {
    specialNotes.push({
      label: '방문 건너뜀',
      detail: '실제 방문하지 않은 일정으로 체크되어 있습니다.',
      tone: 'bg-rose-50 text-rose-700 ring-rose-200',
      icon: Ban,
    })
  }
  if (!item.showOnMap && !item.isAlternative) {
    specialNotes.push({
      label: '지도 미표시',
      detail: '코스 지도 및 길찾기 동선에는 표시되지 않습니다.',
      tone: 'bg-slate-100 text-slate-700 ring-slate-200',
      icon: EyeOff,
    })
  }
  if (item.deductFrom === 'pool') {
    specialNotes.push({
      label: '회비 차감',
      detail: '공동 회비에서 차감되는 지출 항목입니다.',
      tone: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
      icon: CheckCircle2,
    })
  } else if (item.deductFrom === 'exchange') {
    specialNotes.push({
      label: '환전 차감',
      detail: '환전한 현금(외화)에서 차감되는 지출 항목입니다.',
      tone: 'bg-amber-50 text-amber-900 ring-amber-200',
      icon: Coins,
    })
  }
  if (!item.isAlternative && stayInfo?.isShort) {
    specialNotes.push({
      label: '이동시간 주의',
      detail: stayInfo.stayDurationText,
      tone: 'bg-rose-50 text-rose-700 ring-rose-200',
      icon: Clock,
    })
  }
  if (item.roadAddress || item.address || item.addressName) {
    specialNotes.push({
      label: '주소',
      detail: item.roadAddress || item.address || item.addressName,
      tone: 'bg-indigo-50/70 text-indigo-900 ring-indigo-200/80',
      icon: MapPin,
    })
  }
  if (item.phone) {
    specialNotes.push({
      label: '전화번호',
      detail: item.phone,
      tone: 'bg-sky-50 text-sky-900 ring-sky-200/80',
      icon: Phone,
    })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="일정 상세 보기"
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl ring-1 ring-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 상단 헤더 */}
        <div className="shrink-0 border-b border-slate-100 bg-gradient-to-br from-indigo-50/80 via-white to-slate-50 px-5 pt-5 pb-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              {/* 일차 · 카테고리 뱃지 */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-black text-white shadow-2xs">
                  {item.day || 1}일차
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${cat.badge}`}
                >
                  <CatIcon className="h-3 w-3" />
                  {cat.label}
                </span>
                {item.isAlternative && (
                  <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-800 ring-1 ring-amber-300">
                    대체 일정
                  </span>
                )}
              </div>

              {/* 일정 이름 */}
              <h2
                className={`text-lg sm:text-xl font-black leading-snug break-words ${
                  item.isSkipped ? 'line-through text-slate-400' : 'text-slate-900'
                }`}
              >
                {item.title}
              </h2>

              {item.placeName && item.placeName !== item.title && (
                <p className="flex items-center gap-1 text-xs font-semibold text-indigo-600">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  <span>{item.placeName}</span>
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-100 hover:text-slate-800 transition active:scale-95"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        {/* 스크롤 본문 */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
          {/* 1. 날짜 · 요일 · 시간 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
              <p className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                <span>날짜 · 요일</span>
              </p>
              <p className="mt-1 text-sm font-extrabold text-slate-900">
                {dateText ? `${dateText} (${weekday})` : `${item.day || 1}일차`}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
              <p className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                <Clock className="h-3.5 w-3.5 text-indigo-500" />
                <span>시간</span>
              </p>
              <p className="mt-1 text-sm font-extrabold text-slate-900">
                {!item.isAlternative && stayInfo ? (
                  <>
                    <span>{item.time || '시간 미정'}</span>
                    <span className="mx-1 text-indigo-400">~</span>
                    <span className="text-indigo-600">{stayInfo.untilTime}</span>
                    {!stayInfo.isShort && (
                      <span className="ml-1.5 text-[11px] font-semibold text-indigo-500">
                        ({stayInfo.stayDurationText} 체류)
                      </span>
                    )}
                  </>
                ) : (
                  <span>{item.time || '시간 미정'}</span>
                )}
              </p>
            </div>
          </div>

          {/* 2. 예상 지출액 · 실제 지출액 */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-slate-50 p-3.5 ring-1 ring-slate-200/70">
              <p className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                <Wallet className="h-3.5 w-3.5 text-slate-500" />
                <span>예상 지출액</span>
              </p>
              <p className="mt-1 text-base font-black text-slate-900 tabular-nums">
                {formatMoney(expectedVal, itemCurrency)}
              </p>
              {isForeign && expectedVal > 0 && exchangeRate > 0 && (
                <p className="mt-0.5 text-[11px] font-semibold text-slate-400 tabular-nums">
                  ≈ {won(Math.round(expectedVal * exchangeRate))}
                </p>
              )}
            </div>

            <div className="rounded-2xl bg-indigo-50/70 p-3.5 ring-1 ring-indigo-200/80">
              <p className="flex items-center gap-1 text-[11px] font-bold text-indigo-600">
                <Receipt className="h-3.5 w-3.5 text-indigo-600" />
                <span>실제 지출액</span>
              </p>
              <p
                className={`mt-1 text-base font-black tabular-nums ${
                  actualVal !== null ? 'text-indigo-700' : 'text-slate-400'
                }`}
              >
                {actualVal !== null ? formatMoney(actualVal, itemCurrency) : '미입력'}
              </p>
              {isForeign && actualVal !== null && actualVal > 0 && exchangeRate > 0 && (
                <p className="mt-0.5 text-[11px] font-semibold text-indigo-500/80 tabular-nums">
                  ≈ {won(Math.round(actualVal * exchangeRate))}
                </p>
              )}
              {!isForeign && currencyMeta && actualVal === null && (
                <p className="mt-0.5 text-[11px] font-medium text-slate-400">
                  결제 후 금액을 기록해 보세요
                </p>
              )}
            </div>
          </div>

          {/* 3. 특이사항 */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
              <Sparkles className="h-3.5 w-3.5 text-amber-500" />
              <span>특이사항</span>
            </h3>
            {specialNotes.length > 0 ? (
              <div className="space-y-1.5">
                {specialNotes.map((note, idx) => {
                  const Icon = note.icon
                  return (
                    <div
                      key={idx}
                      className={`flex items-start gap-2 rounded-xl px-3 py-2 text-xs ring-1 ${note.tone}`}
                    >
                      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <div className="min-w-0 flex-1 leading-relaxed">
                        <span className="font-extrabold mr-1.5">{note.label}</span>
                        <span className="font-medium break-words">{note.detail}</span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-400 ring-1 ring-slate-200/70">
                등록된 특이사항이 없습니다.
              </div>
            )}
          </div>

          {/* 4. 메모 (줄바꿈 유지 · 전체 보기) */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
              <StickyNote className="h-3.5 w-3.5 text-indigo-500" />
              <span>메모</span>
            </h3>
            <div className="rounded-2xl bg-amber-50/50 p-4 ring-1 ring-amber-200/70">
              {memoText ? (
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800 font-medium">
                  {memoText}
                </p>
              ) : (
                <p className="text-xs font-medium text-slate-400">등록된 메모가 없습니다.</p>
              )}
            </div>
          </div>

          {/* 5. 링크 */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
              <Link2 className="h-3.5 w-3.5 text-indigo-500" />
              <span>링크 ({userLinks.length})</span>
            </h3>
            {userLinks.length > 0 ? (
              <div className="space-y-1.5">
                {userLinks.map((link, idx) => (
                  <a
                    key={idx}
                    href={link.url.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between gap-2 rounded-xl bg-indigo-50/70 hover:bg-indigo-100/80 px-3.5 py-2.5 ring-1 ring-indigo-200/70 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-indigo-900 truncate">
                        {link.name || `링크 ${idx + 1}`}
                      </p>
                      <p className="text-[11px] font-medium text-indigo-600/80 truncate mt-0.5">
                        {link.url.trim()}
                      </p>
                    </div>
                    <ExternalLink className="h-4 w-4 shrink-0 text-indigo-500 group-hover:text-indigo-700" />
                  </a>
                ))}
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-400 ring-1 ring-slate-200/70">
                등록된 링크가 없습니다.
              </div>
            )}
          </div>
        </div>

        {/* 하단 버튼 */}
        <div className="shrink-0 flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5">
          {!readOnly && onEdit && (
            <button
              type="button"
              onClick={() => {
                onClose?.()
                onEdit(item)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white hover:bg-indigo-50 px-3.5 py-2 text-xs font-extrabold text-indigo-600 ring-1 ring-indigo-200 transition active:scale-95"
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>편집하기</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2 text-xs font-black text-white shadow-xs transition active:scale-95"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  )
}
