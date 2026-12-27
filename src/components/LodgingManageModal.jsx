import { useEffect, useState } from 'react'
import {
  X,
  BedDouble,
  Plus,
  Pencil,
  Trash2,
  MapPin,
  Phone,
  Clock,
  Search,
  Loader2,
  StickyNote,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { uid } from '../data'
import { searchKakaoKeyword } from '../services/kakaoService'
import { searchOverseasPlaces } from '../services/googleService'

/**
 * 여행별 숙소 정보 따로 등록/관리 모달
 * - 숙소명, 장소 검색(주소·위도·경도·전화번호 자동 입력), 체크인/체크아웃 일차·시간, 메모 저장
 * - 저장된 숙소는 일정 추가 시 '숙박' 카테고리 선택 시 자동으로 불러올 수 있으며,
 *   한 장 여행 요약본에도 자동 반영됨
 */
export default function LodgingManageModal({
  open,
  onClose,
  lodgings = [],
  onSaveLodgings,
  dayCount = 1,
  dayLabel,
  tripType = 'domestic',
  readOnly = false,
}) {
  const createEmptyForm = () => ({
    id: null,
    name: '',
    checkInDay: 1,
    checkOutDay: Math.max(1, dayCount),
    checkInTime: '15:00',
    checkOutTime: '11:00',
    placeName: '',
    address: '',
    roadAddress: '',
    addressName: '',
    phone: '',
    lat: '',
    lng: '',
    memo: '',
  })

  const [isFormOpen, setIsFormOpen] = useState(false)
  const [form, setForm] = useState(createEmptyForm)
  const [searchQuery, setSearchQuery] = useState('')
  const [isSearching, setIsSearching] = useState(false)
  const [searchResults, setSearchResults] = useState([])
  const [searchError, setSearchError] = useState('')
  const [hasSearched, setHasSearched] = useState(false)

  useEffect(() => {
    if (!open) return
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [open, onClose])

  useEffect(() => {
    if (open) {
      setIsFormOpen(lodgings.length === 0 && !readOnly)
      setForm(createEmptyForm())
      setSearchQuery('')
      setSearchResults([])
      setSearchError('')
      setHasSearched(false)
    }
  }, [open, dayCount])

  if (!open) return null

  const openAddForm = () => {
    setForm(createEmptyForm())
    setSearchQuery('')
    setSearchResults([])
    setSearchError('')
    setHasSearched(false)
    setIsFormOpen(true)
  }

  const openEditForm = (item) => {
    setForm({
      id: item.id,
      name: item.name || '',
      checkInDay: Number(item.checkInDay) || 1,
      checkOutDay: Number(item.checkOutDay) || Math.max(1, dayCount),
      checkInTime: item.checkInTime || '15:00',
      checkOutTime: item.checkOutTime || '11:00',
      placeName: item.placeName || '',
      address: item.address || '',
      roadAddress: item.roadAddress || '',
      addressName: item.addressName || '',
      phone: item.phone || '',
      lat: item.lat ? String(item.lat) : '',
      lng: item.lng ? String(item.lng) : '',
      memo: item.memo || '',
    })
    setSearchQuery(item.placeName || item.name || '')
    setSearchResults([])
    setSearchError('')
    setHasSearched(false)
    setIsFormOpen(true)
  }

  const handleSearchPlace = async () => {
    const q = searchQuery.trim()
    if (!q || isSearching) return
    setIsSearching(true)
    setSearchError('')
    setHasSearched(true)
    try {
      const results =
        tripType === 'overseas' ? await searchOverseasPlaces(q) : await searchKakaoKeyword(q)
      setSearchResults(Array.isArray(results) ? results : [])
    } catch (err) {
      setSearchResults([])
      setSearchError(err instanceof Error ? err.message : '장소 검색 중 오류가 발생했습니다.')
    } finally {
      setIsSearching(false)
    }
  }

  const applySearchResult = (place) => {
    const resolvedName = place.placeName || place.title || place.name || ''
    const resolvedRoad = place.roadAddress || place.address || ''
    const resolvedAddr = place.addressName || place.address || resolvedRoad
    setForm((prev) => ({
      ...prev,
      name: prev.name.trim() ? prev.name : resolvedName,
      placeName: resolvedName,
      address: resolvedRoad || resolvedAddr,
      roadAddress: resolvedRoad,
      addressName: resolvedAddr,
      phone: place.phone || prev.phone || '',
      lat: place.lat ? String(Number(place.lat).toFixed(6)) : prev.lat,
      lng: place.lng ? String(Number(place.lng).toFixed(6)) : prev.lng,
    }))
    setSearchResults([])
    setHasSearched(false)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (readOnly) return
    const trimmedName = form.name.trim()
    if (!trimmedName) return

    const inDay = Math.max(1, Math.min(dayCount, Number(form.checkInDay) || 1))
    const outDay = Math.max(inDay, Math.min(dayCount, Number(form.checkOutDay) || inDay))
    const latNum = parseFloat(form.lat)
    const lngNum = parseFloat(form.lng)

    const payload = {
      id: form.id || `lodging-${uid()}`,
      name: trimmedName,
      checkInDay: inDay,
      checkOutDay: outDay,
      checkInTime: form.checkInTime || '15:00',
      checkOutTime: form.checkOutTime || '11:00',
      placeName: form.placeName.trim() || trimmedName,
      address: form.address.trim() || form.roadAddress.trim() || form.addressName.trim(),
      roadAddress: form.roadAddress.trim(),
      addressName: form.addressName.trim(),
      phone: form.phone.trim(),
      lat: !isNaN(latNum) ? latNum : 0,
      lng: !isNaN(lngNum) ? lngNum : 0,
      memo: form.memo.trim(),
    }

    const nextList = form.id
      ? lodgings.map((l) => (l.id === form.id ? payload : l))
      : [...lodgings, payload]

    nextList.sort((a, b) => (Number(a.checkInDay) || 1) - (Number(b.checkInDay) || 1))
    onSaveLodgings?.(nextList)
    setIsFormOpen(false)
    setForm(createEmptyForm())
  }

  const handleDelete = (item) => {
    if (readOnly) return
    if (!confirm(`'${item.name}' 숙소 정보를 삭제할까요?`)) return
    onSaveLodgings?.(lodgings.filter((l) => l.id !== item.id))
  }

  const fieldCls =
    'w-full rounded-xl border-0 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-900 ring-1 ring-slate-200 focus:bg-white focus:ring-2 focus:ring-violet-500 focus:outline-none'
  const labelCls = 'mb-1 block text-xs font-bold text-slate-600'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="숙소 정보 관리"
    >
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs" onClick={onClose} />
      <div
        className="relative flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl ring-1 ring-slate-200 sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 헤더 */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-gradient-to-r from-violet-50/80 via-white to-white px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-600">
              <BedDouble className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-black text-slate-900 truncate">숙소 정보 관리</h2>
              <p className="text-[11px] font-medium text-slate-500 truncate">
                미리 등록해두면 &lsquo;숙박&rsquo; 일정 추가 시 위치·정보를 바로 불러옵니다.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 본문 */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
          {/* 등록된 숙소 목록 */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-slate-700">
                등록된 숙소 ({lodgings.length})
              </h3>
              {!readOnly && !isFormOpen && (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="inline-flex items-center gap-1 rounded-xl bg-violet-600 hover:bg-violet-700 px-3 py-1.5 text-xs font-extrabold text-white shadow-xs transition active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>숙소 추가</span>
                </button>
              )}
            </div>

            {lodgings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 py-6 px-4 text-center">
                <p className="text-xs font-bold text-slate-500">아직 등록된 숙소가 없습니다.</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  아래에서 숙소 위치와 체크인·체크아웃 정보를 미리 등록해 보세요.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {lodgings.map((item) => {
                  const inDate = dayLabel ? dayLabel(item.checkInDay) : ''
                  const outDate = dayLabel ? dayLabel(item.checkOutDay) : ''
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-violet-50/40 p-3.5 ring-1 ring-violet-200/80 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-black text-white">
                              {item.checkInDay}일차 ~ {item.checkOutDay}일차
                            </span>
                            {(inDate || outDate) && (
                              <span className="text-[11px] font-bold text-violet-700">
                                {inDate} ~ {outDate}
                              </span>
                            )}
                          </div>
                          <h4 className="mt-1 text-sm font-black text-slate-900">{item.name}</h4>
                        </div>

                        {!readOnly && (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditForm(item)}
                              className="grid h-7 w-7 place-items-center rounded-lg bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-violet-50 hover:text-violet-600 transition"
                              title="숙소 수정"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="grid h-7 w-7 place-items-center rounded-lg bg-white text-slate-400 ring-1 ring-slate-200 hover:bg-rose-50 hover:text-rose-600 transition"
                              title="숙소 삭제"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-violet-500" />
                          체크인 <strong className="text-slate-900">{item.checkInTime || '15:00'}</strong> · 체크아웃{' '}
                          <strong className="text-slate-900">{item.checkOutTime || '11:00'}</strong>
                        </span>
                        {item.phone && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Phone className="h-3 w-3 text-violet-400" />
                            {item.phone}
                          </span>
                        )}
                      </div>

                      {item.address && (
                        <p className="flex items-start gap-1 text-[11px] font-medium text-slate-600">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-500" />
                          <span>
                            {item.address}
                            {item.lat && item.lng ? (
                              <span className="ml-1.5 text-[10px] font-bold text-emerald-600">
                                (지도 좌표 저장됨)
                              </span>
                            ) : null}
                          </span>
                        </p>
                      )}

                      {item.memo && (
                        <p className="flex items-start gap-1 rounded-xl bg-white/80 px-2.5 py-2 text-xs text-slate-700 ring-1 ring-violet-100 whitespace-pre-wrap">
                          <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                          <span className="leading-relaxed">{item.memo}</span>
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* 숙소 추가 / 수정 폼 */}
          {!readOnly && isFormOpen && (
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl bg-slate-50/90 p-4 ring-1 ring-slate-200 space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black text-violet-800">
                  {form.id ? '숙소 정보 수정' : '새 숙소 등록'}
                </h3>
                {lodgings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="text-[11px] font-bold text-slate-400 hover:text-slate-600"
                  >
                    접기
                  </button>
                )}
              </div>

              {/* 장소 검색으로 위치·주소 자동 입력 */}
              <div>
                <label className={labelCls}>
                  숙소 위치 검색 ({tripType === 'overseas' ? '해외 장소 검색' : '카카오 장소 검색'})
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleSearchPlace()
                      }
                    }}
                    placeholder="호텔·리조트 이름 검색 (예: 신라호텔 제주, 뉴월드 리조트)"
                    className={`${fieldCls} flex-1 bg-white`}
                  />
                  <button
                    type="button"
                    onClick={handleSearchPlace}
                    disabled={isSearching || !searchQuery.trim()}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 px-3.5 py-2 text-xs font-extrabold text-white transition"
                  >
                    {isSearching ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    <span>검색</span>
                  </button>
                </div>

                {searchError && (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] font-bold text-rose-600">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {searchError}
                  </p>
                )}

                {searchResults.length > 0 && (
                  <ul className="mt-2 max-h-44 overflow-y-auto divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200 shadow-sm">
                    {searchResults.slice(0, 6).map((p, idx) => (
                      <li key={idx}>
                        <button
                          type="button"
                          onClick={() => applySearchResult(p)}
                          className="w-full px-3 py-2 text-left hover:bg-violet-50 transition"
                        >
                          <p className="text-xs font-extrabold text-slate-900">
                            {p.placeName || p.title || p.name}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {p.roadAddress || p.address || p.addressName}
                          </p>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {hasSearched && !isSearching && searchResults.length === 0 && !searchError && (
                  <p className="mt-1.5 text-[11px] font-medium text-slate-400">
                    검색 결과가 없습니다. 아래에 숙소명과 주소를 직접 입력해 주세요.
                  </p>
                )}
              </div>

              {/* 숙소명 */}
              <div>
                <label className={labelCls}>숙소 이름 *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="예: 서귀포 오션뷰 호텔"
                  className={`${fieldCls} bg-white`}
                />
              </div>

              {/* 체크인/체크아웃 일차 & 시간 */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className={labelCls}>체크인 일차</label>
                  <select
                    value={form.checkInDay}
                    onChange={(e) => {
                      const nextIn = Number(e.target.value)
                      setForm((p) => ({
                        ...p,
                        checkInDay: nextIn,
                        checkOutDay: Math.max(nextIn, Number(p.checkOutDay) || nextIn),
                      }))
                    }}
                    className={`${fieldCls} bg-white`}
                  >
                    {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d}일차 {dayLabel ? dayLabel(d) : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>체크아웃 일차</label>
                  <select
                    value={form.checkOutDay}
                    onChange={(e) => setForm((p) => ({ ...p, checkOutDay: Number(e.target.value) }))}
                    className={`${fieldCls} bg-white`}
                  >
                    {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d} disabled={d < Number(form.checkInDay)}>
                        {d}일차 {dayLabel ? dayLabel(d) : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>체크인 시간</label>
                  <input
                    type="time"
                    value={form.checkInTime}
                    onChange={(e) => setForm((p) => ({ ...p, checkInTime: e.target.value }))}
                    className={`${fieldCls} bg-white`}
                  />
                </div>
                <div>
                  <label className={labelCls}>체크아웃 시간</label>
                  <input
                    type="time"
                    value={form.checkOutTime}
                    onChange={(e) => setForm((p) => ({ ...p, checkOutTime: e.target.value }))}
                    className={`${fieldCls} bg-white`}
                  />
                </div>
              </div>

              {/* 주소 & 전화번호 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className={labelCls}>주소</label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                    placeholder="장소 검색 시 자동 입력"
                    className={`${fieldCls} bg-white`}
                  />
                </div>
                <div>
                  <label className={labelCls}>전화번호 (선택)</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="예: 064-123-4567"
                    className={`${fieldCls} bg-white`}
                  />
                </div>
              </div>

              {form.lat && form.lng && (
                <p className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  지도 좌표 연결됨 ({Number(form.lat).toFixed(4)}, {Number(form.lng).toFixed(4)})
                </p>
              )}

              {/* 메모 */}
              <div>
                <label className={labelCls}>숙소 메모 (조식, 부대시설, 예약번호 등)</label>
                <textarea
                  rows={3}
                  value={form.memo}
                  onChange={(e) => setForm((p) => ({ ...p, memo: e.target.value }))}
                  placeholder="예: 조식 07:30~10:00 포함, 수영장 무료, 무료 셔틀 운행"
                  className={`${fieldCls} bg-white resize-none`}
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                {lodgings.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                  >
                    취소
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!form.name.trim()}
                  className="rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-40 px-5 py-2 text-xs font-black text-white shadow-xs transition active:scale-95"
                >
                  {form.id ? '숙소 수정 완료' : '숙소 저장하기'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* 하단 닫기 */}
        <div className="flex justify-end border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2 text-xs font-black text-white transition active:scale-95"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  )
}
