import { useCallback, useEffect, useMemo, useRef, useState, Fragment } from 'react'
import {
  Calculator,
  Wallet,
  Route,
  ListTodo,
  Plus,
  CalendarDays,
  Layers,
  ArrowLeft,
  Luggage,
  Sparkles,
  Pencil,
  MapPin,
  Users,
  ArrowLeftRight,
  ArrowUpRight,
  Trash2,
  ExternalLink,
  Link2,
  Maximize2,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Receipt,
  BedDouble,
} from 'lucide-react'
import { INITIAL_TRIPS, uid, won, formatMoney, getDayColor, calculateStayInfo } from './data'
import Collapsible from './components/Collapsible'
import MapView from './components/MapView'
import ScheduleCard, { CategoryBadge } from './components/ScheduleCard'
import TransitConnector from './components/TransitConnector'
import AddScheduleModal from './components/AddScheduleModal'
import ScheduleDetailModal from './components/ScheduleDetailModal'
import TripSummaryModal from './components/TripSummaryModal'
import LodgingManageModal from './components/LodgingManageModal'
import BudgetView from './components/BudgetView'
import FinalSettlementView from './components/FinalSettlementView'
import PackingListView from './components/PackingListView'
import TripListView, { getTripStatus } from './components/TripListView'
import EditTripModal from './components/EditTripModal'
import MainHomeView from './components/MainHomeView'
import { SecurityLockScreen, SecuritySettingsModal } from './components/SecurityModals'
import {
  fetchTripsFromSupabase,
  upsertTripsToSupabase,
  deleteTripFromSupabase,
} from './services/supabaseService'
import {
  getShareParamsFromUrl,
  getTripShareKey,
  syncUrlWithTrip,
  isOwnerAuthenticated,
  clearOwnerAuth,
  isTripAuthorizedByShareKey,
  saveAuthorizedSharedTrip,
} from './services/securityService'

const STORAGE_KEY = 'tripnote-multi-v3'

// 여행 기간(시작일~종료일, 몇박몇일) 포맷터
const getTripPeriod = (start, days = 1) => {
  if (!start) return { fullPeriod: '', shortPeriod: '', nightDay: '' }
  const dt = new Date(`${start}T00:00:00`)
  if (isNaN(dt)) return { fullPeriod: start, shortPeriod: start, nightDay: `${days}일간` }
  
  const sStr = `${dt.getMonth() + 1}.${dt.getDate()}`
  const sFull = `${dt.getFullYear()}.${String(dt.getMonth() + 1).padStart(2, '0')}.${String(dt.getDate()).padStart(2, '0')}`

  const endDt = new Date(dt)
  endDt.setDate(endDt.getDate() + days - 1)
  const eStr = `${endDt.getMonth() + 1}.${endDt.getDate()}`
  const eFull = `${endDt.getFullYear()}.${String(endDt.getMonth() + 1).padStart(2, '0')}.${String(endDt.getDate()).padStart(2, '0')}`

  const nightDay = days - 1 > 0 ? `${days - 1}박 ${days}일` : '당일치기'
  return {
    fullPeriod: `${sFull} ~ ${eFull}`,
    shortPeriod: `${sStr} ~ ${eStr}`,
    nightDay,
  }
}

const saved = (() => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
})()

const WEEK = ['일', '월', '화', '수', '목', '금', '토']

// 여행 기간 중 오늘 날짜에 해당하는 일차가 있으면 그 일차 반환, 없으면 1일차 반환
const getDefaultDayForTrip = (trip) => {
  if (!trip?.startDate) return 1
  const start = new Date(`${trip.startDate}T00:00:00`)
  if (isNaN(start.getTime())) return 1
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.round((today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
  const maxDays = Number(trip.dayCount) || 1
  if (diffDays >= 1 && diffDays <= maxDays) {
    return diffDays
  }
  return 1
}

const getInitialHomeSection = (hasTripParam) => {
  if (typeof window === 'undefined') return 'home'
  const hash = window.location.hash.replace(/^#/, '')
  if (hash === '/trips' || hash === 'trips' || hasTripParam) {
    return 'trips'
  }
  return 'home'
}

export default function App() {
  // 초기 URL 공유 파라미터 (?trip=ID&k=보안키) 파싱
  const initialUrlParams = useMemo(() => getShareParamsFromUrl(), [])

  // 최상단 섹션 라우팅: 'home'(최가네 허브) | 'trips'(여행 플래너)
  const [homeSection, setHomeSection] = useState(() =>
    getInitialHomeSection(Boolean(initialUrlParams.tripId))
  )

  useEffect(() => {
    const syncRoute = () => {
      const params = getShareParamsFromUrl()
      setHomeSection(getInitialHomeSection(Boolean(params.tripId)))
    }
    window.addEventListener('hashchange', syncRoute)
    window.addEventListener('popstate', syncRoute)
    return () => {
      window.removeEventListener('hashchange', syncRoute)
      window.removeEventListener('popstate', syncRoute)
    }
  }, [])

  const openMainHome = useCallback(() => {
    setCurrentTripId(null)
    setHomeSection('home')
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.delete('trip')
      url.searchParams.delete('k')
      url.hash = ''
      if (url.pathname.endsWith('/secretary') || url.pathname.endsWith('/secretary/')) {
        url.pathname = url.pathname.replace(/\/secretary\/?$/, '/')
      }
      window.history.pushState({}, '', url.toString())
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  const openTripsView = useCallback(() => {
    setCurrentTripId(null)
    setHomeSection('trips')
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      url.searchParams.delete('trip')
      url.searchParams.delete('k')
      url.hash = '#/trips'
      window.history.pushState({}, '', url.toString())
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  // 전체 여행 플랜 목록 상태
  const [trips, setTrips] = useState(saved?.trips ?? INITIAL_TRIPS)
  // 현재 선택된 여행 플랜 ID (URL에 ?trip=... 이 있으면 해당 플랜으로 즉시 진입)
  const [currentTripId, setCurrentTripId] = useState(initialUrlParams.tripId || null)
  const [urlShareKey] = useState(initialUrlParams.shareKey || null)
  const [lastSharedTripId, setLastSharedTripId] = useState(initialUrlParams.tripId || null)

  // 관리자(본인) 인증 상태 (이 기기 기억하기 체크 시 재접속할 때 비밀번호 없이 바로 입장)
  const [isOwner, setIsOwner] = useState(() => isOwnerAuthenticated())
  const [securityModalOpen, setSecurityModalOpen] = useState(false)
  const [isCloudLoading, setIsCloudLoading] = useState(Boolean(initialUrlParams.tripId))

  // 상세 화면 탭: 'packing'(체크리스트) | 'schedule_map'(여행일정 & 지도) | 'budget'(가계부 & 정산)
  const [activeTab, setActiveTab] = useState('packing')

  // 지도 & 타임라인 관련 상태
  const [day, setDay] = useState(1)
  const [selectedId, setSelectedId] = useState(null)
  const [adding, setAdding] = useState(false)
  const [editingItem, setEditingItem] = useState(null)
  const [addDefaultDay, setAddDefaultDay] = useState(1)
  const [drag, setDrag] = useState({ id: null, over: null, insertIndex: null })
  const [mapMode, setMapMode] = useState(saved?.mapMode ?? 'naver')
  const [editTripModalOpen, setEditTripModalOpen] = useState(false)
  const [isTimelineCollapsed, setIsTimelineCollapsed] = useState(false) // PC 가로 접기 상태
  const [isMobileMapModalOpen, setIsMobileMapModalOpen] = useState(false) // 모바일 지도 크게보기 모달
  const [isMobileModalListOpen, setIsMobileModalListOpen] = useState(true) // 모바일 지도 모달 내 일정목록 접기/펼치기 상태
  const [detailView, setDetailView] = useState(null) // 일정 상세 보기 모달 ({ item, stayInfo })
  const [summaryModalOpen, setSummaryModalOpen] = useState(false) // 여행 한 장 요약본 모달
  const [lodgingModalOpen, setLodgingModalOpen] = useState(false) // 숙소 정보 별도 관리 모달
  const mapRef = useRef(null)
  const isSupabaseHydratedRef = useRef(false)
  const lastAutoDayTripIdRef = useRef(null)

  // 앱 최초 실행 시 Supabase 클라우드 DB에서 여행 플랜 동기화
  useEffect(() => {
    let cancelled = false
    fetchTripsFromSupabase().then((remoteTrips) => {
      if (cancelled) return
      if (Array.isArray(remoteTrips)) {
        if (remoteTrips.length > 0) {
          setTrips(remoteTrips)
        } else if (isOwnerAuthenticated()) {
          // 클라우드 테이블이 비어 있으면 현재 로컬 플랜들을 최초 업로드 (관리자 인증 시에만)
          upsertTripsToSupabase(saved?.trips ?? INITIAL_TRIPS)
        }
      }
      setIsCloudLoading(false)
      isSupabaseHydratedRef.current = true
    })
    return () => {
      cancelled = true
    }
  }, [])

  // 링크를 통해 들어온 사용자(관리자 미인증)는 읽기 전용 모드
  const isReadOnly = !isOwner

  // 상태 변경 시 로컬스토리지 저장 + Supabase 클라우드 자동 동기화 (디바운스, 관리자 전용)
  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ trips, mapMode })
    )
    if (!isSupabaseHydratedRef.current || !isOwner) return
    const timer = setTimeout(() => {
      upsertTripsToSupabase(trips)
    }, 400)
    return () => clearTimeout(timer)
  }, [trips, mapMode, isOwner])

  // 현재 선택된 여행 플랜 객체 (고아 대체 일정 자동 복구: 부모 본 일정이 다른 day로 이동했을 때 대체 일정도 부모 day/time으로 자동 보정)
  const currentTrip = useMemo(() => {
    const rawTrip = trips.find((t) => t.id === currentTripId) || null
    if (!rawTrip || !rawTrip.items) return rawTrip

    const mainItemMap = new Map()
    rawTrip.items.forEach((item) => {
      if (!item.isAlternative) mainItemMap.set(item.id, item)
    })

    let hasMismatch = false
    const sanitizedItems = rawTrip.items.map((item) => {
      if (item.isAlternative && item.parentScheduleId) {
        const parent = mainItemMap.get(item.parentScheduleId)
        if (parent) {
          if (item.day !== parent.day || item.time !== parent.time) {
            hasMismatch = true
            return {
              ...item,
              day: parent.day,
              time: parent.time,
            }
          }
        }
      }
      return item
    })

    if (!hasMismatch) return rawTrip
    return {
      ...rawTrip,
      items: sanitizedItems,
    }
  }, [trips, currentTripId])

  // 현재 플랜에 대한 열람 권한 여부 (관리자이거나 유효한 공유 링크 키로 접속한 지인)
  const canAccessCurrentTrip = useMemo(() => {
    if (isOwner) return true
    if (!currentTrip) return false
    return isTripAuthorizedByShareKey(currentTrip, urlShareKey)
  }, [isOwner, currentTrip, urlShareKey])

  // 유효한 공유 링크로 접속한 경우 기기에 해당 플랜 열람 권한 저장 & URL 동기화
  useEffect(() => {
    if (currentTrip && canAccessCurrentTrip) {
      saveAuthorizedSharedTrip(currentTrip.id, getTripShareKey(currentTrip))
      setLastSharedTripId(currentTrip.id)
      syncUrlWithTrip(currentTrip)
      // 해당 여행 플랜에 처음 진입할 때 오늘 날짜에 맞는 일차로 자동 설정 (없으면 1일차)
      if (lastAutoDayTripIdRef.current !== currentTrip.id) {
        lastAutoDayTripIdRef.current = currentTrip.id
        setDay(getDefaultDayForTrip(currentTrip))
      }
    } else if (!currentTripId && isOwner) {
      lastAutoDayTripIdRef.current = null
      syncUrlWithTrip(null)
    }
  }, [currentTrip, currentTripId, canAccessCurrentTrip, isOwner])

  // ---------- 현재 플랜의 파생 데이터 ----------
  const items = useMemo(() => currentTrip?.items || [], [currentTrip?.items])
  const dayCount = currentTrip?.dayCount || 3
  const headcount = currentTrip?.headcount || 2
  const tripTitle = currentTrip?.title || '여행 플랜'
  const startDate = currentTrip?.startDate || '2026-10-25'
  const packingList = currentTrip?.packingList || []
  const lodgings = currentTrip?.lodgings || []

  const tripPeriod = useMemo(
    () => getTripPeriod(startDate, dayCount),
    [startDate, dayCount]
  )
  const mapPointsCount = useMemo(
    () => items.filter((i) => i.showOnMap).length,
    [items]
  )

  // 여행 플랜 수정 헬퍼 (읽기 전용 모드일 때는 수정 차단)
  const updateCurrentTrip = useCallback(
    (patchOrUpdater) => {
      if (!currentTripId || !isOwner) return
      setTrips((prev) =>
        prev.map((t) => {
          if (t.id !== currentTripId) return t
          const patch =
            typeof patchOrUpdater === 'function' ? patchOrUpdater(t) : patchOrUpdater
          return { ...t, ...patch }
        })
      )
    },
    [currentTripId, isOwner]
  )

  // 여행 생성 & 삭제 (관리자 전용)
  const handleCreateTrip = (newTrip) => {
    if (!isOwner) return
    setTrips((prev) => [newTrip, ...prev])
    setCurrentTripId(newTrip.id)
    setActiveTab('packing')
    setDay(1)
  }

  const handleDeleteTrip = (tripId) => {
    if (!isOwner) return
    setTrips((prev) => prev.filter((t) => t.id !== tripId))
    deleteTripFromSupabase(tripId)
    if (currentTripId === tripId) {
      setCurrentTripId(null)
    }
  }

  const total = useMemo(
    () => items.filter((i) => !i.isAlternative && !i.isSkipped).reduce((s, i) => s + (i.expense || 0), 0),
    [items]
  )

  const dayTotals = useMemo(() => {
    const t = Array(dayCount + 1).fill(0)
    items.forEach((i) => {
      if (i.day <= dayCount && !i.isAlternative && !i.isSkipped) t[i.day] += i.expense || 0
    })
    return t
  }, [items, dayCount])

  // 일차별 실제 지출액 합계
  const dayActualTotals = useMemo(() => {
    const t = Array(dayCount + 1).fill(0)
    items.forEach((i) => {
      if (i.day <= dayCount && !i.isAlternative && !i.isSkipped) {
        if (i.actualExpense !== undefined && i.actualExpense !== null && i.actualExpense !== '') {
          t[i.day] += Number(i.actualExpense) || 0
        }
      }
    })
    return t
  }, [items, dayCount])

  // 시간 문자열(HH:MM)을 분(minute) 단위로 변환하여 정확한 시간순 정렬 보장
  const timeToMinutes = useCallback((t) => {
    if (!t || typeof t !== 'string') return 9999
    const [h, m] = t.split(':').map((n) => parseInt(n, 10))
    if (isNaN(h)) return 9999
    return h * 60 + (isNaN(m) ? 0 : m)
  }, [])

  // 본 일정들 (대체 일정이 아닌 정식 일정들 - 항상 시간순 자동 정렬)
  const dayItems = useMemo(
    () =>
      items
        .filter((i) => Number(i.day) === Number(day) && !i.isAlternative)
        .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time)),
    [items, day, timeToMinutes]
  )

  // 현재 일차(dayItems)의 통화별(원화 / 외화 분리) 실제·예상 지출 합계
  const currentDayCurrencyTotals = useMemo(() => {
    const map = new Map()
    const defaultCur = currentTrip?.currency || 'KRW'
    dayItems.forEach((i) => {
      if (i.isSkipped) return
      const cur = i.currency || defaultCur
      const entry = map.get(cur) || { actual: 0, expected: 0 }
      entry.expected += Number(i.expense) || 0
      if (i.actualExpense !== undefined && i.actualExpense !== null && i.actualExpense !== '') {
        entry.actual += Number(i.actualExpense) || 0
      }
      map.set(cur, entry)
    })

    const krw = map.get('KRW') || { actual: 0, expected: 0 }
    const foreign = Array.from(map.entries())
      .filter(([code, vals]) => code !== 'KRW' && (vals.actual > 0 || vals.expected > 0))
      .map(([code, vals]) => ({ code, ...vals }))

    return { krw, foreign }
  }, [dayItems, currentTrip?.currency])

  // 일정 타임라인 헤더 요약 (원화와 외화가 함께 있으면 외화는 따로 계산해 표시)
  const timelineSummary = useMemo(() => {
    const { krw, foreign } = currentDayCurrencyTotals
    const hasKrw = krw.actual > 0 || krw.expected > 0

    // 외화가 없는 경우 (기존 표시 유지)
    if (foreign.length === 0) {
      return `${dayItems.length}개 일정 · 실제 ${won(krw.actual)} / 예상 ${won(krw.expected)}`
    }

    const foreignText = foreign
      .map((f) => `실제 ${formatMoney(f.actual, f.code)} / 예상 ${formatMoney(f.expected, f.code)}`)
      .join(' · ')

    // 원화 없이 외화만 있는 경우
    if (!hasKrw) {
      return `${dayItems.length}개 일정 · ${foreignText}`
    }

    // 원화 + 외화가 모두 있는 경우: 원화와 외화를 각각 분리해 표시
    return (
      <span className="flex flex-col gap-0.5 mt-0.5">
        <span>
          {dayItems.length}개 일정 · 원화 실제 {won(krw.actual)} / 예상 {won(krw.expected)}
        </span>
        <span className="text-indigo-600 font-semibold">
          외화 {foreignText}
        </span>
      </span>
    )
  }, [currentDayCurrencyTotals, dayItems.length])
  const selectedMainItem = useMemo(() => {
    if (selectedId) {
      const found = items.find((i) => i.id === selectedId)
      if (found && !found.isAlternative) return found
      if (found && found.isAlternative) {
        return items.find((i) => i.id === found.parentScheduleId) || null
      }
    }
    return dayItems[0] || null
  }, [items, selectedId, dayItems])

  // 선택된 본 일정의 순번 (1부터 시작)
  const selectedMainIndex = useMemo(() => {
    if (!selectedMainItem) return 1
    const idx = dayItems.findIndex((i) => i.id === selectedMainItem.id)
    return idx >= 0 ? idx + 1 : 1
  }, [dayItems, selectedMainItem])

  // 선택된 본 일정에 등록된 대체 일정들
  const currentAltSchedules = useMemo(() => {
    if (!selectedMainItem) return []
    return items.filter((i) => i.isAlternative && i.parentScheduleId === selectedMainItem.id)
  }, [items, selectedMainItem])

  // 대체 일정 영역 드래그 오버 상태
  const [altSectionDragOver, setAltSectionDragOver] = useState(false)
  const [altCardDragOverId, setAltCardDragOverId] = useState(null)

  // 지도 표시 일차 필터: ['current'] | ['all'] | [1, 2] 등 중복 선택 가능
  const [mapFilterDays, setMapFilterDays] = useState(['current'])

  // 지도 일차 필터 토글 핸들러
  const handleToggleMapDay = (dayTarget) => {
    if (dayTarget === 'current') {
      setMapFilterDays(['current'])
      return
    }
    if (dayTarget === 'all') {
      setMapFilterDays(['all'])
      return
    }

    const next = mapFilterDays.filter((d) => d !== 'current' && d !== 'all')
    const exists = next.includes(dayTarget)
    let updated
    if (exists) {
      updated = next.filter((d) => d !== dayTarget)
    } else {
      updated = [...next, dayTarget].sort((a, b) => a - b)
    }

    if (updated.length === 0) {
      setMapFilterDays(['current'])
    } else {
      setMapFilterDays(updated)
    }
  }

  // 지도에 표시될 포인트들 (본 일정 + 대체 일정 번호 1-1, 1-2 계산)
  const mapPoints = useMemo(() => {
    let targetItems = []
    if (mapFilterDays.includes('current')) {
      targetItems = items.filter((i) => Number(i.day) === Number(day) && i.showOnMap)
    } else if (mapFilterDays.includes('all')) {
      targetItems = items.filter((i) => i.showOnMap)
    } else {
      targetItems = items.filter((i) => mapFilterDays.includes(Number(i.day)) && i.showOnMap)
    }

    // 본 일정들을 일차·시간순으로 정렬하여 지도 경로 및 번호도 시간 순서와 일치시킴
    targetItems = [...targetItems].sort((a, b) => {
      const dayDiff = Number(a.day || 1) - Number(b.day || 1)
      if (dayDiff !== 0) return dayDiff
      if (Boolean(a.isAlternative) !== Boolean(b.isAlternative)) {
        return a.isAlternative ? 1 : -1
      }
      return timeToMinutes(a.time) - timeToMinutes(b.time)
    })

    // 일차별 본 일정 목록 사전 산출 (시간순 정렬)
    const mainItemsByDay = {}
    items.forEach((i) => {
      if (!i.isAlternative) {
        if (!mainItemsByDay[i.day]) mainItemsByDay[i.day] = []
        mainItemsByDay[i.day].push(i)
      }
    })
    Object.keys(mainItemsByDay).forEach((dKey) => {
      mainItemsByDay[dKey].sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time))
    })

    // 일차별 대체 일정 카운터
    const altCounters = {}

    return targetItems.map((item) => {
      const d = item.day || 1
      const dayMainList = mainItemsByDay[d] || []

      if (!item.isAlternative) {
        const mIdx = dayMainList.findIndex((m) => m.id === item.id) + 1
        return {
          ...item,
          dayIndex: mIdx > 0 ? mIdx : 1,
          isAlternative: false,
        }
      } else {
        // 대체 일정인 경우
        const parentIdx = dayMainList.findIndex((m) => m.id === item.parentScheduleId) + 1
        const pNum = parentIdx > 0 ? parentIdx : 1
        const key = `${d}-${item.parentScheduleId}`
        altCounters[key] = (altCounters[key] || 0) + 1
        const altIdx = altCounters[key]

        return {
          ...item,
          dayIndex: pNum,
          altNumber: `${pNum}-${altIdx}`,
          isAlternative: true,
        }
      }
    })
  }, [items, day, mapFilterDays, timeToMinutes])

  const mapIndex = useMemo(
    () => Object.fromEntries(mapPoints.map((p, i) => [p.id, p.altNumber || p.dayIndex || i + 1])),
    [mapPoints]
  )

  // 본 일정과 대체 일정 자리 맞바꾸기 (스왑)
  const swapMainAndAlt = (mainItemId, altItemId) => {
    const mainIdx = items.findIndex((i) => i.id === mainItemId)
    const altIdx = items.findIndex((i) => i.id === altItemId)
    if (mainIdx < 0 || altIdx < 0) return

    const mainItem = items[mainIdx]
    const altItem = items[altIdx]

    const newAltFromMain = {
      ...mainItem,
      isAlternative: true,
      parentScheduleId: altItemId,
      isSkipped: false,
    }
    const newMainFromAlt = {
      ...altItem,
      isAlternative: false,
      parentScheduleId: undefined,
      time: mainItem.time || altItem.time,
      isSkipped: false,
    }

    const updated = items.map((i, idx) => {
      if (idx === mainIdx) return newMainFromAlt
      if (idx === altIdx) return newAltFromMain
      if (i.isAlternative && i.parentScheduleId === mainItemId) {
        return {
          ...i,
          parentScheduleId: altItemId,
        }
      }
      return i
    })

    setDrag({ id: null, over: null, insertIndex: null })
    updateCurrentTrip({ items: updated })
    setSelectedId(altItemId)
  }

  // 대체 일정을 본 일정으로 승격하여 타임라인 특정 위치에 삽입
  const promoteAltToMain = (altItemId, targetIndex) => {
    const altItem = items.find((i) => i.id === altItemId)
    if (!altItem) return

    const otherItems = items.filter((i) => i.id !== altItemId && (i.day !== day || i.isAlternative))
    const curMainList = [...items.filter((i) => i.day === day && !i.isAlternative)]
    const insertIdx =
      targetIndex !== undefined ? Math.max(0, Math.min(curMainList.length, targetIndex)) : curMainList.length

    let nextTime = altItem.time || '12:00'
    if (curMainList.length > 0) {
      const prev = curMainList[insertIdx - 1]
      const next = curMainList[insertIdx]
      const parseMin = (t) => {
        if (!t || typeof t !== 'string') return 720
        const [h, m] = t.split(':').map((n) => parseInt(n, 10))
        return isNaN(h) ? 720 : h * 60 + (isNaN(m) ? 0 : m)
      }
      if (prev && next) {
        const mid = Math.round((parseMin(prev.time) + parseMin(next.time)) / 2 / 5) * 5
        const clamped = Math.max(0, Math.min(23 * 60 + 55, mid))
        nextTime = `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
      } else if (prev) {
        const clamped = Math.max(0, Math.min(23 * 60 + 55, parseMin(prev.time) + 30))
        nextTime = `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
      } else if (next) {
        const clamped = Math.max(0, Math.min(23 * 60 + 55, parseMin(next.time) - 30))
        nextTime = `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`
      }
    }

    const promoted = {
      ...altItem,
      time: nextTime,
      isAlternative: false,
      parentScheduleId: undefined,
      isSkipped: false,
    }

    curMainList.splice(insertIdx, 0, promoted)

    setDrag({ id: null, over: null, insertIndex: null })
    updateCurrentTrip({ items: [...otherItems, ...curMainList] })
    setSelectedId(altItemId)
  }

  // 본 일정을 다른 일정의 대체 일정으로 변경
  const demoteMainToAlt = (mainItemId, targetParentId) => {
    if (!mainItemId || !targetParentId || mainItemId === targetParentId) return
    const updated = items.map((i) => {
      if (i.id === mainItemId) {
        return {
          ...i,
          isAlternative: true,
          parentScheduleId: targetParentId,
          isSkipped: false,
        }
      }
      return i
    })
    setDrag({ id: null, over: null, insertIndex: null })
    updateCurrentTrip({ items: updated })
    setSelectedId(targetParentId)
  }

  // 실제 일정을 대체 일정 영역으로 드롭했을 때 처리
  const handleDropToAltSection = (fromId, targetAltId = null) => {
    setAltSectionDragOver(false)
    setAltCardDragOverId(null)
    setDrag({ id: null, over: null, insertIndex: null })
    if (!fromId || !selectedMainItem) return
    const fromItem = items.find((x) => x.id === fromId)
    if (!fromItem) return

    // 1) 대체 일정 간의 드롭인 경우
    if (fromItem.isAlternative) {
      if (targetAltId && targetAltId !== fromId) {
        const targetAlt = items.find((x) => x.id === targetAltId)
        if (targetAlt?.isAlternative) {
          const fromIdx = items.indexOf(fromItem)
          const targetIdx = items.indexOf(targetAlt)
          const newItems = [...items]
          newItems[fromIdx] = targetAlt
          newItems[targetIdx] = fromItem
          updateCurrentTrip({ items: newItems })
        }
      }
      return
    }

    // 2) 실제 일정을 대체 일정으로 드롭한 경우
    if (targetAltId) {
      // 특정 대체 일정 카드 위에 드롭: 해당 대체 일정과 본 일정을 맞바꿈(스왑)
      swapMainAndAlt(fromId, targetAltId)
    } else {
      // 대체 일정 빈 영역/목록에 드롭한 경우
      if (fromId === selectedMainItem.id) {
        // 현재 선택된 본 일정 자체를 드롭한 경우:
        // 대체 일정이 있으면 첫 번째 대체 일정과 맞바꿈
        if (currentAltSchedules.length > 0) {
          swapMainAndAlt(fromId, currentAltSchedules[0].id)
        }
      } else {
        // 다른 본 일정을 드롭한 경우: 해당 본 일정을 현재 선택된 일정의 대체 일정으로 전환
        demoteMainToAlt(fromId, selectedMainItem.id)
      }
    }
  }

  const dayLabel = useCallback(
    (d) => {
      const dt = new Date(`${startDate}T00:00:00`)
      if (isNaN(dt)) return ''
      dt.setDate(dt.getDate() + d - 1)
      return `${dt.getMonth() + 1}/${dt.getDate()} (${WEEK[dt.getDay()]})`
    },
    [startDate]
  )

  // ---------- 일정 조작 액션 ----------
  const select = useCallback((id) => {
    setSelectedId((cur) => (cur === id ? null : id))
  }, [])

  const selectFromCard = (id) => {
    select(id)
  }

  // 일차 및 입력된 시간에 맞춰 본 일정 순서를 자동 정렬하는 헬퍼
  const sortItemsByDayAndTime = useCallback(
    (list) => {
      const mainItems = (list || []).filter((i) => !i.isAlternative)
      const altItems = (list || []).filter((i) => i.isAlternative)

      const sortedMain = [...mainItems].sort((a, b) => {
        const dayDiff = Number(a.day || 1) - Number(b.day || 1)
        if (dayDiff !== 0) return dayDiff
        return timeToMinutes(a.time) - timeToMinutes(b.time)
      })

      return [...sortedMain, ...altItems]
    },
    [timeToMinutes]
  )

  const updateItem = useCallback(
    (id, patch) => {
      updateCurrentTrip((t) => {
        const curItem = (t.items || []).find((i) => i.id === id)
        const isMain = curItem && !curItem.isAlternative
        const isMovingDayOrTime = isMain && (patch.day !== undefined || patch.time !== undefined)
        const targetDay = patch.day !== undefined ? patch.day : curItem?.day
        const targetTime = patch.time !== undefined ? patch.time : curItem?.time

        const mapped = (t.items || []).map((i) => {
          if (i.id === id) {
            return { ...i, ...patch }
          }
          // 본 일정이 다른 일차(day)나 시간(time)으로 변경될 때 연결된 대체 일정들도 함께 이동
          if (isMovingDayOrTime && i.isAlternative && i.parentScheduleId === id) {
            return {
              ...i,
              day: targetDay,
              time: targetTime,
            }
          }
          return i
        })

        const shouldResort = patch.time !== undefined || patch.day !== undefined
        return {
          items: shouldResort ? sortItemsByDayAndTime(mapped) : mapped,
        }
      })
    },
    [updateCurrentTrip, sortItemsByDayAndTime]
  )

  const deleteItem = useCallback(
    (id) => {
      updateCurrentTrip((t) => ({
        // 본 일정을 삭제할 경우 해당 일정에 묶여있던 대체 일정들도 함께 삭제
        items: (t.items || []).filter((i) => i.id !== id && i.parentScheduleId !== id),
      }))
      if (selectedId === id) setSelectedId(null)
    },
    [updateCurrentTrip, selectedId]
  )

  const reorder = (fromId, toIndex, targetDay = day) => {
    const list = items
      .filter((i) => Number(i.day) === Number(targetDay) && !i.isAlternative)
      .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time))
    const from = list.findIndex((i) => i.id === fromId)
    if (from < 0 || toIndex < 0 || toIndex >= list.length || from === toIndex) return

    // 각 순번 위치의 기존 시간 목록을 그대로 보존 (시간 고정)
    const originalTimes = list.map((item) => item.time)

    // 순서 재배치
    const [moved] = list.splice(from, 1)
    list.splice(toIndex, 0, moved)

    // 각 위치(순번)의 원래 시간(time)을 그대로 고정 유지하고 내용만 교체!
    const reorderedList = list.map((item, idx) => ({
      ...item,
      time: originalTimes[idx] !== undefined ? originalTimes[idx] : item.time,
    }))

    const updated = [...items.filter((i) => Number(i.day) !== Number(targetDay) || i.isAlternative), ...reorderedList]
    updateCurrentTrip({ items: updated })
  }

  const move = (id, dir, targetDay = day) => {
    const list = items
      .filter((i) => Number(i.day) === Number(targetDay) && !i.isAlternative)
      .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time))
    const curIdx = list.findIndex((i) => i.id === id)
    reorder(id, curIdx + dir, targetDay)
  }

  const toggleMap = (id) => {
    const targetItem = items.find((x) => x.id === id)
    if (!targetItem) return
    const list = items.filter((i) => i.day === targetItem.day)

    const updated = items.map((i) => {
      if (i.id !== id) return i
      if (i.showOnMap) return { ...i, showOnMap: false }
      if (!i.lat || !i.lng) {
        const idx = list.findIndex((x) => x.id === id)
        const ref =
          [...list.slice(0, idx)].reverse().find((x) => x.showOnMap) ??
          list.find((x) => x.showOnMap)
        const base = ref ?? { lat: 33.38, lng: 126.55 }
        return {
          ...i,
          showOnMap: true,
          lat: +(base.lat + 0.012).toFixed(4),
          lng: +(base.lng + 0.012).toFixed(4),
        }
      }
      return { ...i, showOnMap: true }
    })
    updateCurrentTrip({ items: updated })
  }

  // 대체 일정 추가 모드 대상 부모 일정
  const [addingAltParent, setAddingAltParent] = useState(null)

  const addItem = (data) => {
    if (addingAltParent) {
      // [요청사항] 대체 일정으로 등록
      const item = {
        id: uid(),
        ...data,
        day: addingAltParent.day,
        isAlternative: true,
        parentScheduleId: addingAltParent.id,
      }
      setAddingAltParent(null)
      updateCurrentTrip({ items: [...items, item] })
      setSelectedId(addingAltParent.id)
    } else {
      const item = { id: uid(), ...data, isAlternative: false }
      const newItems = sortItemsByDayAndTime([...items, item])
      updateCurrentTrip({ items: newItems })
      setDay(item.day)
      if (item.showOnMap) setSelectedId(item.id)
    }
  }

  const defaultCoord = useMemo(() => {
    const last = mapPoints[mapPoints.length - 1]
    return last
      ? { lat: last.lat + 0.01, lng: last.lng + 0.01 }
      : { lat: 33.4996, lng: 126.5312 }
  }, [mapPoints])

  const changeDay = (d) => {
    setDay(d)
    setSelectedId(null)
  }

  const handleOpenAdd = (targetDay = day) => {
    setEditingItem(null)
    setAddingAltParent(null)
    setAddDefaultDay(targetDay)
    setAdding(true)
  }

  const handleOpenAddAlternative = (parentItem) => {
    if (!parentItem) return
    setEditingItem(null)
    setAddDefaultDay(parentItem.day)
    setAddingAltParent(parentItem)
    setAdding(true)
  }

  const handleOpenEdit = (item) => {
    setEditingItem(item)
    setAddingAltParent(null)
    setAddDefaultDay(item.day)
    setAdding(true)
  }

  // 준비물 업데이트
  const handleUpdatePackingList = (newPackingList) => {
    updateCurrentTrip({ packingList: newPackingList })
  }

  const handleUpdateLodgings = (newLodgings) => {
    updateCurrentTrip({ lodgings: newLodgings })
  }

  // 타임라인 내 두 장소의 위치를 1:1로 맞바꾸기 (시간 고정 유지)
  const swapTimelineItems = (fromId, toIndex, targetDay = day) => {
    const fromItem = items.find((x) => x.id === fromId)
    if (!fromItem) return

    const list = items
      .filter((i) => Number(i.day) === Number(targetDay) && !i.isAlternative)
      .sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time))
    if (toIndex < 0 || toIndex >= list.length) return

    // 대체 일정을 본 일정 카드 위에 드롭한 경우: 해당 본 일정과 맞바꾸기
    if (fromItem.isAlternative) {
      const targetMain = list[toIndex]
      if (targetMain) {
        swapMainAndAlt(targetMain.id, fromId)
      }
      return
    }

    const from = list.findIndex((i) => i.id === fromId)
    if (from < 0 || from === toIndex) return

    const originalTimes = list.map((item) => item.time)
    const swappedList = [...list]
    const temp = swappedList[from]
    swappedList[from] = swappedList[toIndex]
    swappedList[toIndex] = temp

    const finalList = swappedList.map((item, idx) => ({
      ...item,
      time: originalTimes[idx] !== undefined ? originalTimes[idx] : item.time,
    }))

    const updated = [...items.filter((i) => Number(i.day) !== Number(targetDay) || i.isAlternative), ...finalList]
    updateCurrentTrip({ items: updated })
  }

  // 드래그 앤 드롭 (일정끼리 1:1 맞바꾸기)
  const dragHandlers = (id, index) => ({
    onDragStart: (e) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', id)
      setDrag({ id, over: null })
    },
    onDragOver: (e) => {
      e.preventDefault()
      if (drag.id === id) return
      if (drag.over !== id) setDrag((d) => ({ ...d, over: id }))
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) {
        setDrag((d) => (d.over === id ? { ...d, over: null } : d))
      }
    },
    onDrop: (e) => {
      e.preventDefault()
      const from = e.dataTransfer.getData('text/plain') || drag.id
      setDrag({ id: null, over: null })
      if (!from) return
      swapTimelineItems(from, index, day)
    },
    onDragEnd: () => setDrag({ id: null, over: null }),
  })

  const selected = items.find((i) => i.id === selectedId)
  const lastSharedTrip = useMemo(
    () => trips.find((t) => t.id === lastSharedTripId) || null,
    [trips, lastSharedTripId]
  )

  // 공유 링크(?trip=...)로 접속했는데 클라우드 데이터를 아직 불러오는 중인 경우 로딩 표시
  if (currentTripId && !currentTrip && isCloudLoading) {
    return (
      <div className="min-h-dvh bg-slate-50 flex flex-col items-center justify-center p-4 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600 mb-3" />
        <p className="text-sm font-extrabold text-slate-800">공유된 여행 플랜을 불러오는 중입니다...</p>
        <p className="mt-1 text-xs text-slate-400">잠시만 기다려주세요</p>
      </div>
    )
  }

  // [보안 게이트]
  // 1) 전체 목록 화면(!currentTripId)인데 관리자 인증(!isOwner)이 안 된 경우
  // 2) 특정 플랜 화면인데 관리자도 아니고 유효한 공유 링크 보안키도 없는 경우
  if ((!currentTripId && !isOwner) || (currentTripId && (!currentTrip || !canAccessCurrentTrip))) {
    return (
      <SecurityLockScreen
        onUnlockSuccess={() => setIsOwner(true)}
        sharedTripTitle={
          lastSharedTrip && isTripAuthorizedByShareKey(lastSharedTrip, urlShareKey)
            ? lastSharedTrip.title
            : null
        }
        onReturnToSharedTrip={
          lastSharedTrip && isTripAuthorizedByShareKey(lastSharedTrip, urlShareKey)
            ? () => setCurrentTripId(lastSharedTrip.id)
            : null
        }
      />
    )
  }

  // ========================================================
  // 화면 0: 최상단 메인페이지 (최가네 허브) — 관리자 전용
  // ========================================================
  if (homeSection === 'home' && isOwner && !currentTripId) {
    return (
      <MainHomeView
        tripCount={trips.length}
        onOpenTrips={openTripsView}
        onLockNow={() => {
          clearOwnerAuth()
          setIsOwner(false)
        }}
      />
    )
  }

  // ========================================================
  // 화면 1: 여행 플랜 목록 (제주여행, 경주여행 등등)
  // ========================================================
  if (!currentTripId || !currentTrip) {
    return (
      <div className="min-h-dvh bg-slate-50/50">
        <TripListView
          trips={trips}
          onBackHome={openMainHome}
          onSelectTrip={(id) => {
            setCurrentTripId(id)
            const sel = trips.find((t) => t.id === id)
            if (sel?.tripType === 'overseas') {
              if (mapMode === 'naver') setMapMode('google')
            } else {
              if (mapMode === 'google') setMapMode('naver')
            }
            setActiveTab('packing') // 상세 클릭 시 첫번째 탭인 '체크리스트'
            setDay(getDefaultDayForTrip(sel))
            window.scrollTo({ top: 0, behavior: 'smooth' })
          }}
          onCreateTrip={handleCreateTrip}
          onDeleteTrip={handleDeleteTrip}
        />
      </div>
    )
  }

  // ========================================================
  // 화면 2: 여행 플랜 상세 페이지
  // 탭 구성: 1. 여행 준비물 / 2. 여행일정 & 지도 / 3. 가계부 & 정산
  // ========================================================
  return (
    <div className="min-h-dvh bg-slate-50/50 pb-24">
      {/* ===== 상단 네비게이션 헤더 (은은하고 깔끔한 모던 라이트 톤) ===== */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md text-slate-800 border-b border-slate-200/80 shadow-xs">
        <div className="mx-auto max-w-[1700px] w-full px-4 sm:px-6 lg:px-8 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* 여행 플랜 목록으로 돌아가기 버튼 */}
            <button
              onClick={() => setCurrentTripId(null)}
              className="flex shrink-0 items-center gap-1 rounded-2xl bg-slate-100 hover:bg-slate-200/80 px-2.5 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200/80 transition active:scale-95"
              title={isOwner ? '여행 플랜 목록으로 이동' : '전체 목록 (관리자 비밀번호 필요)'}
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="hidden sm:inline">{isOwner ? '플랜 목록' : '전체 목록'}</span>
            </button>

            <span className="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-2xl bg-slate-100 ring-1 ring-slate-200 text-base sm:text-lg shadow-xs">
              {currentTrip.coverEmoji || '✈️'}
            </span>

            <div className="min-w-0 flex-1 lg:flex-initial lg:min-w-[140px] lg:max-w-[260px]">
              <div className="flex items-center gap-1.5">
                <p className="text-[10px] font-black uppercase tracking-[0.15em] text-slate-400">
                  TRIP NOTE
                </p>
                {(() => {
                  const status = getTripStatus(currentTrip)
                  const StatusIcon = status.icon
                  return (
                    <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.2 text-[9px] font-black shadow-xs ${status.className}`}>
                      <StatusIcon className="h-2.5 w-2.5" />
                      {status.label}
                    </span>
                  )
                })()}
                {isReadOnly && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-slate-200/80 px-1.5 py-0.2 text-[9px] font-black text-slate-600">
                    읽기 전용
                  </span>
                )}
              </div>
              <h1 className="truncate text-sm sm:text-lg font-black leading-tight text-slate-900 select-none">
                {tripTitle}
              </h1>
            </div>

            {/* 여행 날짜(몇일부터 몇일까지, 몇박몇일), 총 몇명, 몇곳에 들리는지 (클릭 시 수정 — 읽기전용일 때는 비활성) */}
            <button
              type="button"
              disabled={isReadOnly}
              onClick={() => {
                if (!isReadOnly) setEditTripModalOpen(true)
              }}
              className={`group hidden lg:flex items-center gap-2.5 rounded-2xl bg-slate-50 px-3.5 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200/70 transition text-left mx-auto ${
                isReadOnly ? 'cursor-default' : 'hover:bg-slate-100/80 active:scale-95'
              }`}
              title={isReadOnly ? '공유 링크 열람 중 (읽기 전용)' : '클릭하여 여행 날짜, 기간, 인원 수정'}
            >
              {/* 몇일부터 몇일까지 & 몇박몇일 */}
              <div className="flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4 text-indigo-600 shrink-0" />
                <div>
                  <p className="font-extrabold text-indigo-900 leading-tight">
                    {tripPeriod.fullPeriod}
                  </p>
                  <p className="text-[10px] text-slate-500 font-semibold">
                    {tripPeriod.nightDay}
                  </p>
                </div>
              </div>

              <span className="h-6 w-px bg-slate-200" />

              {/* 총 몇명이 가는지 */}
              <div className="flex items-center gap-1.5">
                <Users className="h-4 w-4 text-sky-600 shrink-0" />
                <div>
                  <p className="font-extrabold text-slate-800 leading-tight">
                    총 {headcount}명
                  </p>
                  <p className="text-[10px] text-slate-500 font-semibold">
                    동행인원
                  </p>
                </div>
              </div>

              <span className="h-6 w-px bg-slate-200" />

              {/* 몇곳에 들리는지 */}
              <div className="flex items-center gap-1.5">
                <MapPin className="h-4 w-4 text-rose-500 shrink-0" />
                <div>
                  <p className="font-extrabold text-slate-800 leading-tight">
                    방문지 {mapPointsCount}곳
                  </p>
                  <p className="text-[10px] text-slate-500 font-semibold">
                    {items.length}개 일정
                  </p>
                </div>
              </div>

              {!isReadOnly && (
                <span className="ml-1 rounded-lg bg-slate-200/60 p-1 text-slate-500 group-hover:bg-slate-200 group-hover:text-slate-800 transition">
                  <Pencil className="h-3 w-3" />
                </span>
              )}
            </button>

            {/* [요청사항] 개별 여행 플랜 상단 지인 공유용 '링크' 버튼 (관리자 전용) */}
            {!isReadOnly && (
              <button
                type="button"
                id="btn-open-trip-link"
                onClick={() => {
                  upsertTripsToSupabase(trips)
                  setSecurityModalOpen(true)
                }}
                className="flex shrink-0 items-center gap-1.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 px-3 py-2 text-xs font-black text-white shadow-xs shadow-indigo-500/20 transition active:scale-95"
                title="이 여행 플랜 공유 링크 복사 및 보안 관리"
              >
                <Link2 className="h-3.5 w-3.5 shrink-0" />
                <span>링크</span>
              </button>
            )}

            {/* 총 지출 뱃지 */}
            <div
              className="hidden sm:block shrink-0 rounded-2xl bg-slate-50 px-3 py-1.5 text-right ring-1 ring-slate-200/70"
              aria-live="polite"
            >
              <p className="flex items-center justify-end gap-1 text-[10px] font-semibold text-slate-500">
                <Wallet className="h-3 w-3 text-slate-400" /> 총 지출
              </p>
              <p key={total} className="animate-fade text-sm sm:text-[15px] font-black text-indigo-600 tabular-nums">
                {won(total)}
              </p>
            </div>
          </div>

          {/* lg 미만 화면용 여행 정보 요약 바 (클릭 시 수정 — 읽기전용일 때는 비활성) */}
          <button
            type="button"
            disabled={isReadOnly}
            onClick={() => {
              if (!isReadOnly) setEditTripModalOpen(true)
            }}
            className={`lg:hidden mt-2 flex w-full items-center justify-between gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-200 text-left transition ${
              isReadOnly ? 'cursor-default' : 'hover:bg-slate-100 active:scale-[0.99]'
            }`}
            title={isReadOnly ? '공유 링크 열람 중 (읽기 전용)' : '클릭하여 여행 정보 수정'}
          >
            <div className="flex items-center gap-1 text-indigo-900 truncate">
              <CalendarDays className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
              <span className="truncate">{tripPeriod.shortPeriod}</span>
              <span className="text-[11px] text-slate-500 font-semibold">({tripPeriod.nightDay})</span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0 text-[11px]">
              <span className="flex items-center gap-1 text-sky-700">
                <Users className="h-3.5 w-3.5" /> {headcount}명
              </span>
              <span className="flex items-center gap-1 text-rose-600">
                <MapPin className="h-3.5 w-3.5" /> {mapPointsCount}곳
              </span>
              {!isReadOnly && <Pencil className="h-3 w-3 text-slate-400" />}
            </div>
          </button>

          {/* 탭 네비게이션: 1. 체크리스트 / 2. 여행일정 & 지도 / 3. 실시간 정산 / 4. 최종 결산 */}
          <nav className="mt-3 grid grid-cols-4 gap-1 rounded-t-2xl bg-slate-100/70 p-1 pb-0" aria-label="상세 탭 전환">
            {[
              { k: 'packing', label: '체크리스트', icon: Luggage },
              { k: 'schedule_map', label: '여행일정 & 지도', icon: Route },
              { k: 'budget', label: '실시간 정산', icon: Calculator },
              { k: 'final_settlement', label: '최종 결산', icon: Receipt },
            ].map(({ k, label, icon: Icon }) => (
              <button
                key={k}
                id={`tab-${k}`}
                onClick={() => setActiveTab(k)}
                aria-current={activeTab === k ? 'page' : undefined}
                className={`flex items-center justify-center gap-1 sm:gap-1.5 rounded-t-xl py-2.5 px-1 text-[11px] sm:text-sm font-bold transition ${
                  activeTab === k
                    ? 'bg-white text-indigo-600 shadow-xs border-b-2 border-indigo-600 font-black'
                    : 'text-slate-500 hover:bg-white/60 hover:text-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* ===== 메인 컨텐츠 영역 ===== */}
      <main className="mx-auto max-w-[1700px] w-full px-3 pt-4 sm:px-6 lg:px-8">
        {/* ---------------------------------------------------- */}
        {/* 탭 1. 여행 준비물 (첫번째 탭: 체크박스 및 준비물 추가) */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'packing' && (
          <PackingListView
            packingList={packingList}
            onUpdatePackingList={handleUpdatePackingList}
            readOnly={isReadOnly}
          />
        )}

        {/* ---------------------------------------------------- */}
        {/* 탭 2. 여행일정 & 지도 (실시간 코스 지도 + 일정 타임라인) */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'schedule_map' && (
          <>
            {/* Day 선택 탭 바 + 한 장 요약하기 버튼 */}
            <div className="mb-2.5 flex items-center justify-between gap-2 lg:sticky lg:top-[106px] lg:z-30 bg-slate-50/95 backdrop-blur-sm py-1">
              <div className="no-scrollbar flex gap-2 overflow-x-auto py-1" role="tablist">
                {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => {
                  const on = d === day
                  return (
                    <button
                      key={d}
                      id={`day-tab-${d}`}
                      role="tab"
                      aria-selected={on}
                      onClick={() => changeDay(d)}
                      className={`shrink-0 rounded-2xl px-4 py-2 text-center transition-all active:scale-95 ${
                        on
                          ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-500/25 ring-2 ring-indigo-400/40'
                          : 'bg-white text-slate-700 shadow-xs ring-1 ring-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span className="flex items-baseline justify-center gap-1.5">
                        <span className="text-sm font-extrabold">{d}일차</span>
                        <span className={`text-[10px] font-medium ${on ? 'text-indigo-100' : 'text-slate-400'}`}>
                          {dayLabel(d)}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  id="btn-lodging-manage"
                  onClick={() => setLodgingModalOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-2xl bg-violet-600 hover:bg-violet-700 px-3 py-2 text-xs sm:text-sm font-black text-white shadow-sm shadow-violet-500/20 transition active:scale-95"
                  title="숙소 위치·체크인/체크아웃 정보 따로 등록 및 관리"
                >
                  <BedDouble className="h-4 w-4 shrink-0" />
                  <span>숙소{lodgings.length > 0 ? ` (${lodgings.length})` : ''}</span>
                </button>

                <button
                  type="button"
                  id="btn-trip-summary"
                  onClick={() => setSummaryModalOpen(true)}
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 px-3.5 py-2 text-xs sm:text-sm font-black text-white shadow-sm shadow-rose-500/20 transition active:scale-95"
                  title="전체 여행 일정을 한 장 요약본으로 보기"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>요약하기</span>
                </button>
              </div>
            </div>

            <div
              className={`grid items-start gap-3 sm:gap-4 transition-all duration-300 ${
                isTimelineCollapsed
                  ? 'lg:grid-cols-[1fr_auto]'
                  : 'lg:grid-cols-[1.4fr_1fr] xl:grid-cols-[1.55fr_1fr]'
              }`}
            >
              {/* 섹션 1: 지도 - PC에서는 좌측 전체 고정, 모바일에서는 상단 지도만 항상 화면 고정 */}
              <div
                ref={mapRef}
                className="contents lg:block lg:sticky lg:top-[174px] lg:space-y-3 min-w-0"
              >
                <Collapsible
                  id="section-map"
                  title="실시간 코스 지도"
                  icon={Route}
                  className="shrink-0 sticky top-[132px] sm:top-[142px] z-30 lg:static shadow-md lg:shadow-sm"
                  summary={`지도 표시 ${mapPoints.length}곳${
                    selected?.showOnMap ? ` · #${mapIndex[selected.id]} ${selected.title}` : ''
                  }`}
                  actions={
                    <button
                      type="button"
                      id="btn-mobile-map-expand"
                      onClick={() => setIsMobileMapModalOpen(true)}
                      className="flex lg:hidden shrink-0 items-center gap-1 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 ring-1 ring-indigo-200/80 px-2.5 py-1.5 text-xs font-bold transition active:scale-95"
                      title="지도 크게보기"
                    >
                      <Maximize2 className="h-3.5 w-3.5 text-indigo-600" />
                      <span>크게보기</span>
                    </button>
                  }
                >
                  {/* [요청사항] 지도 표시 필터 (1일차만, 2일차 같이, 3일차 같이 선택 + 일차별 고유 색상) */}
                  <div className="border-b border-slate-100 bg-slate-50/90 px-3 py-2 sm:px-4 sm:py-2.5">
                    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto lg:flex-wrap text-xs">
                      <span className="font-extrabold text-slate-600 mr-1 flex shrink-0 items-center gap-1">
                        <Layers className="h-3.5 w-3.5 text-indigo-600" /> 지도 일차 표시:
                      </span>

                      {/* 오늘만 표시 */}
                      <button
                        type="button"
                        id="map-filter-current"
                        onClick={() => handleToggleMapDay('current')}
                        className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-extrabold transition active:scale-95 ${
                          mapFilterDays.includes('current')
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        오늘
                      </button>

                      {/* 전체 일차 한 번에 표시 */}
                      <button
                        type="button"
                        id="map-filter-all"
                        onClick={() => handleToggleMapDay('all')}
                        className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-extrabold transition active:scale-95 ${
                          mapFilterDays.includes('all')
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        전체 일차
                      </button>

                      <span className="h-3.5 w-px bg-slate-300 mx-1 hidden sm:inline-block" />

                      {/* 1일차 ~ n일차 개별 / 다중 선택 (일차별 색상 뱃지 탑재) */}
                      {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => {
                        const isSelected =
                          mapFilterDays.includes(d) ||
                          (mapFilterDays.includes('current') && d === day) ||
                          mapFilterDays.includes('all')
                        const isDirectChecked = mapFilterDays.includes(d)
                        const color = getDayColor(d)

                        return (
                          <button
                            key={d}
                            type="button"
                            id={`map-filter-day-${d}`}
                            onClick={() => handleToggleMapDay(d)}
                            className={`flex shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold transition active:scale-95 ${
                              isDirectChecked
                                ? 'bg-white text-slate-900 shadow-sm ring-2 ring-indigo-500 font-black'
                                : isSelected
                                ? 'bg-indigo-50/80 text-indigo-900 ring-1 ring-indigo-200'
                                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
                            }`}
                            title={`${d}일차 코스를 지도에 함께 표시합니다`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0 shadow-xs"
                              style={{ backgroundColor: color }}
                            />
                            <span>{d}일차</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <MapView
                    points={mapPoints}
                    selectedId={selectedId}
                    onSelect={select}
                    tripType={currentTrip?.tripType || 'domestic'}
                    isExpanded={isTimelineCollapsed}
                  />
                </Collapsible>
              </div>

              {/* 섹션 2: 타임라인 */}
              {isTimelineCollapsed ? (
                /* PC 가로 접힘 상태: 좁은 세로 패널에 번호와 일정이름만 표시 */
                <aside className="hidden lg:flex flex-col w-56 shrink-0 rounded-3xl bg-white p-3 shadow-sm ring-1 ring-slate-200/90 lg:sticky lg:top-[174px] lg:max-h-[830px]">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5 mb-2 px-1">
                    <div className="min-w-0">
                      <span className="text-xs font-black text-slate-800 flex items-center gap-1.5 truncate">
                        <ListTodo className="h-4 w-4 text-indigo-600 shrink-0" />
                        <span>{day}일차 일정</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-bold block">{dayItems.length}개</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsTimelineCollapsed(false)}
                      className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition active:scale-95 shadow-xs"
                      title="일정 상세 및 가계부 펼치기"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto overscroll-contain space-y-1.5 pr-0.5">
                    {dayItems.length === 0 ? (
                      <p className="py-8 text-center text-xs text-slate-400 font-semibold">일정 없음</p>
                    ) : (
                      dayItems.map((item, idx) => {
                        const isSel = item.id === selectedId
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => select(item.id)}
                            className={`w-full flex items-center gap-2 rounded-xl p-2 text-left transition active:scale-[0.98] ${
                              isSel
                                ? 'bg-rose-50 text-rose-950 ring-1 ring-rose-300 font-extrabold shadow-xs'
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-800'
                            } ${item.isSkipped ? 'opacity-50' : ''}`}
                            title={`${item.title} (${item.time || '시간 미정'})`}
                          >
                            <span
                              className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg text-xs font-black text-white ${
                                item.isSkipped
                                  ? 'bg-slate-400'
                                  : isSel
                                  ? 'bg-rose-600'
                                  : 'bg-indigo-600'
                              }`}
                            >
                              {mapIndex[item.id] || idx + 1}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className={`truncate text-xs font-bold ${item.isSkipped ? 'line-through text-slate-400' : ''}`}>
                                {item.title}
                              </p>
                              {item.time && (
                                <p className="text-[10px] text-slate-400 font-medium">{item.time}</p>
                              )}
                            </div>
                          </button>
                        )
                      })
                    )}
                  </div>

                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => handleOpenAdd(day)}
                      className="mt-2 flex w-full items-center justify-center gap-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white py-1.5 text-xs font-black transition active:scale-95 shadow-xs"
                    >
                      <Plus className="h-3.5 w-3.5" /> 추가
                    </button>
                  )}
                </aside>
              ) : null}

              <Collapsible
                id="section-timeline"
                className={`lg:sticky lg:top-[174px] ${isTimelineCollapsed ? 'lg:hidden' : ''}`}
                title="일정 타임라인"
                icon={ListTodo}
                summary={timelineSummary}
                actions={
                  <div className="flex items-center gap-1.5">
                    {/* PC에서 타임라인을 가로로 접어 지도 영역을 극대화하는 화살표 버튼 */}
                    <button
                      type="button"
                      id="btn-collapse-timeline-horizontal"
                      onClick={() => setIsTimelineCollapsed(true)}
                      className="hidden lg:grid h-8 w-8 place-items-center rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-600 hover:text-slate-900 transition active:scale-95 shadow-xs"
                      title="타임라인을 가로로 접고 지도 크게 보기"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    {!isReadOnly && (
                      <button
                        id="open-add"
                        onClick={() => handleOpenAdd(day)}
                        className="flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white shadow-md shadow-indigo-500/30 transition hover:bg-indigo-700 active:scale-95"
                      >
                        <Plus className="h-4 w-4" /> 추가
                      </button>
                    )}
                  </div>
                }
              >
                <div className="px-3 pb-3 pt-1 lg:max-h-[830px] lg:overflow-y-auto overscroll-contain">
                  {dayItems.length === 0 ? (
                    isReadOnly ? (
                      <div className="w-full rounded-2xl border-2 border-dashed border-slate-200 py-10 text-center text-sm font-semibold text-slate-400">
                        {day}일차에 등록된 일정이 없습니다.
                      </div>
                    ) : (
                      <button
                        onClick={() => handleOpenAdd(day)}
                        className="w-full rounded-2xl border-2 border-dashed border-slate-200 py-10 text-sm font-semibold text-slate-400 hover:border-indigo-300 hover:text-indigo-500"
                      >
                        + {day}일차 첫 일정을 추가해보세요
                      </button>
                    )
                  ) : (
                    <ol>
                      {dayItems.map((item, idx) => {
                        const nextItem = dayItems[idx + 1]
                        // 1번 일정과 2번 일정(다음 일정) 및 이동 시간 기반 체류 가능 시간 계산
                        const stayInfo = calculateStayInfo(item, nextItem)

                        return (
                          <Fragment key={item.id}>
                            {idx > 0 && item?.showOnMap && (() => {
                              // 숨김(지도 미표시) 일정은 건너뛰고, 앞의 가장 가까운 지도 표시 일정에서 현재 일정으로 길찾기 연결
                              const prevVisibleItem = [...dayItems.slice(0, idx)].reverse().find((x) => x.showOnMap)
                              if (!prevVisibleItem) return null
                              const prevWithCoord = [...dayItems.slice(0, idx)]
                                .reverse()
                                .find((x) => x.showOnMap && x.lat && x.lng)
                              const effectiveFrom = {
                                ...prevVisibleItem,
                                lat: prevVisibleItem.lat || prevWithCoord?.lat || 0,
                                lng: prevVisibleItem.lng || prevWithCoord?.lng || 0,
                              }
                              const nextWithCoord = dayItems.slice(idx).find((x) => x.showOnMap && x.lat && x.lng)
                              const effectiveTo = {
                                ...item,
                                lat: item.lat || nextWithCoord?.lat || 0,
                                lng: item.lng || nextWithCoord?.lng || 0,
                              }
                              return (
                                <TransitConnector
                                  fromItem={effectiveFrom}
                                  toItem={effectiveTo}
                                  tripType={currentTrip?.tripType || 'domestic'}
                                  readOnly={isReadOnly}
                                  onUpdateTransit={(transitMethod, transitDuration, isCustomDuration = false) => {
                                    if (isReadOnly) return
                                    updateItem(item.id, { transitMethod, transitDuration, isCustomDuration })
                                  }}
                                />
                              )
                            })()}
                            <ScheduleCard
                              item={item}
                              mapIndex={mapIndex[item.id]}
                              sequenceNumber={mapIndex[item.id] || idx + 1}
                              altSchedules={items.filter(
                                (x) => x.isAlternative && x.parentScheduleId === item.id
                              )}
                              selected={item.id === selectedId}
                              isFirst={idx === 0}
                              isLast={idx === dayItems.length - 1}
                              isDragging={drag.id === item.id}
                              isDragOver={drag.over === item.id && drag.id !== item.id}
                              onSelect={selectFromCard}
                              onUpdate={updateItem}
                              onDelete={deleteItem}
                              onMove={move}
                              onToggleMap={toggleMap}
                              dragHandlers={isReadOnly ? {} : dragHandlers(item.id, idx)}
                              tripCurrency={currentTrip?.currency || 'KRW'}
                              onEdit={handleOpenEdit}
                              onViewDetail={(targetItem, targetStayInfo) =>
                                setDetailView({ item: targetItem, stayInfo: targetStayInfo })
                              }
                              onAddAlternative={() => handleOpenAddAlternative(item)}
                              onSwapAlternative={(altId) => swapMainAndAlt(item.id, altId)}
                              stayInfo={stayInfo}
                              readOnly={isReadOnly}
                            />
                          </Fragment>
                        )
                      })}
                    </ol>
                  )}
                  {!isReadOnly && (
                    <div className="mt-1 flex items-center justify-between px-1 text-[11px] text-slate-400">
                      <span>☰ 드래그하여 다른 일정과 맞바꾸기 · 시간 수정 시 자동 순서 이동</span>
                    </div>
                  )}
                </div>
              </Collapsible>
            </div>
          </>
        )}

        {/* ---------------------------------------------------- */}
        {/* 탭 3. 실시간 정산 (기존 가계부 & 정산 기능 전체) */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'budget' && (
          <BudgetView
            items={items.filter((i) => i.day <= dayCount && !i.isAlternative)}
            dayCount={dayCount}
            headcount={headcount}
            dayLabel={dayLabel}
            tripTitle={tripTitle}
            tripType={currentTrip?.tripType || 'domestic'}
            tripCurrency={currentTrip?.currency || 'KRW'}
            exchangedAmount={currentTrip?.exchangedAmount || 0}
            onUpdateTrip={(patch) => updateCurrentTrip(patch)}
            isSettled={Boolean(currentTrip?.isSettled)}
            settlementData={currentTrip?.settlementData}
            onSaveSettlement={(data) => updateCurrentTrip({ isSettled: true, settlementData: data })}
            onClearSettlement={() => updateCurrentTrip({ isSettled: false, settlementData: null })}
            isCollected={Boolean(currentTrip?.isCollected)}
            collectionData={currentTrip?.collectionData}
            onSaveCollection={(data) => updateCurrentTrip({ isCollected: true, collectionData: data })}
            onClearCollection={() => updateCurrentTrip({ isCollected: false, collectionData: null })}
            readOnly={isReadOnly}
          />
        )}

        {/* ---------------------------------------------------- */}
        {/* 탭 4. 최종 결산 (여행 전체 최종 실제 지출 · 회비/환전 최종 잔액 · 일차별/카테고리별 결산) */}
        {/* ---------------------------------------------------- */}
        {activeTab === 'final_settlement' && (
          <FinalSettlementView
            items={items.filter((i) => i.day <= dayCount && !i.isAlternative)}
            dayCount={dayCount}
            headcount={headcount}
            dayLabel={dayLabel}
            tripTitle={tripTitle}
            tripType={currentTrip?.tripType || 'domestic'}
            tripCurrency={currentTrip?.currency || 'KRW'}
            exchangedAmount={currentTrip?.exchangedAmount || 0}
            isSettled={Boolean(currentTrip?.isSettled)}
            settlementData={currentTrip?.settlementData}
            onSaveSettlement={(data) => updateCurrentTrip({ isSettled: true, settlementData: data })}
            onClearSettlement={() => updateCurrentTrip({ isSettled: false, settlementData: null })}
            isCollected={Boolean(currentTrip?.isCollected)}
            collectionData={currentTrip?.collectionData}
            onSaveCollection={(data) => updateCurrentTrip({ isCollected: true, collectionData: data })}
            readOnly={isReadOnly}
          />
        )}

        {/* 모바일 FAB (일정 추가) - 일정&지도 탭에서만 표시 (관리자 전용) */}
        {activeTab === 'schedule_map' && !isReadOnly && (
          <button
            id="fab-add"
            onClick={() => handleOpenAdd(day)}
            aria-label="새 일정 추가"
            className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-5 z-30 grid h-14 w-14 place-items-center rounded-full bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/25 transition hover:scale-105 active:scale-95 lg:hidden"
          >
            <Plus className="h-6 w-6" />
          </button>
        )}
      </main>

      {/* 일정 추가 / 편집 모달 */}
      <AddScheduleModal
        open={adding}
        onClose={() => {
          setAdding(false)
          setEditingItem(null)
          setAddingAltParent(null)
        }}
        onAdd={addItem}
        onUpdate={updateItem}
        initialData={editingItem}
        altParentItem={addingAltParent}
        defaultDay={addDefaultDay}
        dayCount={dayCount}
        defaultCoord={defaultCoord}
        dayLabel={dayLabel}
        tripType={currentTrip?.tripType || 'domestic'}
        tripCurrency={currentTrip?.currency || 'KRW'}
        items={items}
        lodgings={lodgings}
        onOpenLodgingManage={() => setLodgingModalOpen(true)}
      />

      {/* 여행 정보 수정 모달 */}
      <EditTripModal
        open={editTripModalOpen}
        onClose={() => setEditTripModalOpen(false)}
        trip={currentTrip}
        onSave={(patch) => updateCurrentTrip(patch)}
      />

      {/* 프라이빗 보안 및 공유 링크 설정 모달 */}
      <SecuritySettingsModal
        open={securityModalOpen}
        onClose={() => setSecurityModalOpen(false)}
        currentTrip={currentTrip}
        onRegenerateShareKey={(nextKey) => updateCurrentTrip({ shareKey: nextKey })}
        onLockNow={() => {
          setIsOwner(false)
          setCurrentTripId(null)
        }}
      />

      {/* 모바일 전용 지도 크게보기 전체화면 팝업 모달 */}
      {isMobileMapModalOpen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-slate-900 text-white lg:hidden">
          {/* 상단 헤더 바 */}
          <div className="flex items-center justify-between px-4 py-3 bg-slate-900/90 backdrop-blur border-b border-slate-800 shrink-0">
            <div className="flex items-center gap-2">
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-indigo-600 text-white shadow-xs">
                <Route className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-black leading-tight">실시간 코스 지도 크게보기</h3>
                <p className="text-[11px] text-slate-400 font-medium">
                  {day}일차 · 총 {mapPoints.length}곳 표시 중
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsMobileMapModalOpen(false)}
              className="grid h-8 w-8 place-items-center rounded-xl bg-slate-800 text-slate-300 hover:text-white transition active:scale-95"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* 지도 본문 영역 + 우측 상단 플로팅 일정 목록 */}
          <div className="relative flex-1 w-full overflow-hidden">
            <MapView
              points={mapPoints}
              selectedId={selectedId}
              onSelect={select}
              tripType={currentTrip?.tripType || 'domestic'}
              className="h-full w-full"
            />

            {/* 우측 모서리: 지도에 표시된 모든 일차별 일정 번호와 일정이름 목록 플로팅 박스 */}
            <div className="absolute top-3 right-3 z-20 w-48 max-w-[200px] rounded-2xl bg-white/95 text-slate-900 shadow-xl ring-1 ring-slate-900/10 backdrop-blur-md overflow-hidden transition-all duration-300">
              {/* 목록 헤더 및 접기/펼치기 화살표 버튼 */}
              <div
                onClick={() => setIsMobileModalListOpen((o) => !o)}
                className="flex items-center justify-between px-3 py-2 border-b border-slate-100/80 cursor-pointer active:bg-slate-50 transition"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-black text-slate-800">지도 일정 목록</span>
                  <span className="rounded-full bg-indigo-50 px-1.5 py-0.2 text-[10px] font-extrabold text-indigo-600">
                    {mapPoints.length}곳
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={isMobileModalListOpen ? '일정 목록 접기' : '일정 목록 펼치기'}
                  className="grid h-6 w-6 place-items-center rounded-lg text-slate-400 hover:text-slate-700 transition"
                >
                  {isMobileModalListOpen ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              </div>

              {/* 일정 목록 본문 (접힘/펼침 제어) */}
              {isMobileModalListOpen && (
                <div className="max-h-[50dvh] overflow-y-auto overscroll-contain p-2 space-y-3">
                  {(() => {
                    // 지도에 표시된 일차 목록 추출
                    const displayedDays = Array.from({ length: dayCount }, (_, i) => i + 1).filter(
                      (d) =>
                        mapFilterDays.includes('all') ||
                        (mapFilterDays.includes('current') && d === day) ||
                        mapFilterDays.includes(d)
                    )

                    if (mapPoints.length === 0) {
                      return (
                        <p className="py-4 text-center text-[11px] text-slate-400 font-medium">
                          지도에 표시할 일정이 없습니다
                        </p>
                      )
                    }

                    return displayedDays.map((d) => {
                      const dayPointsForD = mapPoints.filter((p) => p.day === d)
                      if (dayPointsForD.length === 0) return null
                      const dayColor = getDayColor(d)

                      return (
                        <div key={d} className="space-y-1">
                          <div className="flex items-center gap-1 px-1">
                            <span
                              className="h-2 w-2 rounded-full shrink-0 shadow-xs"
                              style={{ backgroundColor: dayColor }}
                            />
                            <span className="text-[10px] font-black text-slate-500">{d}일차</span>
                            <span className="text-[9px] text-slate-400 font-semibold">
                              ({dayPointsForD.length})
                            </span>
                          </div>

                          <div className="space-y-1">
                            {dayPointsForD.map((item, idx) => {
                              const isSel = item.id === selectedId
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => select(item.id)}
                                  className={`w-full flex items-center gap-1.5 rounded-xl px-2 py-1.5 text-left transition active:scale-95 ${
                                    isSel
                                      ? 'bg-rose-500 text-white font-black shadow-xs'
                                      : 'bg-slate-50 hover:bg-slate-100 text-slate-800'
                                  } ${item.isSkipped ? 'opacity-50' : ''}`}
                                >
                                  <span
                                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md text-[10px] font-black ${
                                      isSel
                                        ? 'bg-white text-rose-600'
                                        : item.isSkipped
                                        ? 'bg-slate-300 text-slate-600'
                                        : 'text-white'
                                    }`}
                                    style={!isSel && !item.isSkipped ? { backgroundColor: dayColor } : {}}
                                  >
                                    {mapIndex[item.id] || idx + 1}
                                  </span>
                                  <span
                                    className={`truncate text-xs font-bold ${
                                      item.isSkipped && !isSel ? 'line-through text-slate-400' : ''
                                    }`}
                                  >
                                    {item.title}
                                  </span>
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })
                  })()}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 일정 상세 보기 모달 (읽기 전용 뷰어) */}
      <ScheduleDetailModal
        item={detailView?.item || null}
        stayInfo={detailView?.stayInfo || null}
        startDate={startDate}
        tripCurrency={currentTrip?.currency || 'KRW'}
        exchangeRate={Number(currentTrip?.exchangeRate) || 1}
        readOnly={isReadOnly}
        onClose={() => setDetailView(null)}
        onEdit={handleOpenEdit}
      />

      {/* 여행 한 장 요약본 모달 (인포그래픽 포스터 · 이미지/PDF 저장) */}
      <TripSummaryModal
        open={summaryModalOpen}
        onClose={() => setSummaryModalOpen(false)}
        trip={currentTrip}
        dayCount={dayCount}
        startDate={startDate}
        headcount={headcount}
      />

      {/* 숙소 정보 별도 등록/관리 모달 */}
      <LodgingManageModal
        open={lodgingModalOpen}
        onClose={() => setLodgingModalOpen(false)}
        lodgings={lodgings}
        onSaveLodgings={handleUpdateLodgings}
        dayCount={dayCount}
        dayLabel={dayLabel}
        tripType={currentTrip?.tripType || 'domestic'}
        readOnly={isReadOnly}
      />
    </div>
  )
}
