import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { toast } from '@/components/liquid-glass/glass-toast'
import {
  fetchApiHealth,
  fetchELocalCatalog,
  fetchIndicatorData,
  fetchRealtimeData,
  fetchRegionsMeta,
} from '@/lib/api-client'
import {
  DEFAULT_COMPARE_CODES,
  DEFAULT_COMPARE_INDICATORS,
  DEFAULT_PINNED_INDICATORS,
  DEFAULT_PINNED_REGION_CODE,
  INDICATOR_MAP,
  MAX_COMPARE_INDICATORS,
  MAX_PINNED_INDICATORS,
  MIN_COMPARE_INDICATORS,
  MIN_PINNED_INDICATORS,
  type ThemePackId,
} from '@/lib/indicators'
import {
  listBookmarks,
  removeBookmark,
  upsertBookmark,
} from '@/lib/pocketbook-db'
import type {
  ApiEnvelope,
  ApiHealthResponse,
  ELocalCatalogDataset,
  IndicatorDataset,
  PinnedIndicatorPref,
  PocketbookBookmark,
  RealtimeBundle,
  RegionsMeta,
  SidoMeta,
  SigunguMeta,
  TabId,
  ThemeMode,
} from '@/lib/types'

export type IndicatorDrawerContext = 'briefing' | 'map' | 'themes' | 'compare'

interface LoadIndicatorOptions {
  label?: string
  orgId?: string
  subCode?: string | null
}

interface AppStateContextValue {
  activeTab: TabId
  setActiveTab: (tab: TabId) => void
  theme: ThemeMode
  toggleTheme: () => void
  isOnline: boolean
  regionsMeta: RegionsMeta | null
  pinnedRegionCode: string
  pinnedRegion: SigunguMeta | null
  pinnedSido: SidoMeta | null
  setPinnedRegionCode: (code: string) => void
  compareCodes: string[]
  setCompareCodes: (codes: string[]) => void
  toggleCompareCode: (code: string) => void
  health: ApiHealthResponse | null
  refreshHealth: (clearServerCache?: boolean) => Promise<void>
  eLocalCatalog: ApiEnvelope<ELocalCatalogDataset> | null
  loadingCatalog: boolean
  loadELocalCatalog: (forceRefresh?: boolean) => Promise<ApiEnvelope<ELocalCatalogDataset>>
  pinnedIndicators: PinnedIndicatorPref[]
  isIndicatorPinned: (id: string) => boolean
  togglePinIndicator: (pref: PinnedIndicatorPref) => void
  resetPinnedIndicators: () => void
  compareIndicators: PinnedIndicatorPref[]
  isCompareIndicator: (id: string) => boolean
  toggleCompareIndicator: (pref: PinnedIndicatorPref) => void
  resetCompareIndicators: () => void
  indicatorsById: Record<string, ApiEnvelope<IndicatorDataset>>
  loadingIndicators: Record<string, boolean>
  loadIndicator: (
    indicatorId: string,
    forceRefresh?: boolean,
    opts?: LoadIndicatorOptions,
  ) => Promise<ApiEnvelope<IndicatorDataset>>
  getIndicatorLabel: (indicatorId: string) => string
  realtime: RealtimeBundle | null
  loadingRealtime: boolean
  refreshRealtime: (forceRefresh?: boolean) => Promise<void>
  bookmarks: PocketbookBookmark[]
  isBookmarked: (id: string) => boolean
  toggleBookmark: (item: Omit<PocketbookBookmark, 'savedAt'>) => Promise<void>
  focusedMapRegionCode: string | null
  setFocusedMapRegionCode: (code: string | null) => void
  activeMapIndicatorId: string
  setActiveMapIndicatorId: (id: string) => void
  activeThemePack: ThemePackId
  setActiveThemePack: (pack: ThemePackId) => void
  activeThemeIndicatorId: string
  setActiveThemeIndicatorId: (id: string) => void
  openMapWithIndicator: (indicatorId: string, opts?: LoadIndicatorOptions) => void
  openThemePack: (pack: ThemePackId) => void
  indicatorDrawerOpen: boolean
  indicatorDrawerContext: IndicatorDrawerContext
  openIndicatorDrawer: (context: IndicatorDrawerContext) => void
  closeIndicatorDrawer: () => void
  selectIndicatorFromDrawer: (pref: PinnedIndicatorPref) => void
}

const AppStateContext = createContext<AppStateContextValue | null>(null)

const STORAGE_PINNED = 'kstat:pinnedRegionCode:v1'
const STORAGE_COMPARE = 'kstat:compareCodes:v1'
const STORAGE_THEME = 'kstat:theme:v1'
const STORAGE_PINNED_INDICATORS = 'kstat:pinnedIndicators:v1'
const STORAGE_COMPARE_INDICATORS = 'kstat:compareIndicators:v1'

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [activeTab, setActiveTab] = useState<TabId>('briefing')
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_THEME)
      if (saved === 'dark' || saved === 'light') return saved
    } catch {
      // ignore
    }
    return 'light'
  })
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [regionsMeta, setRegionsMeta] = useState<RegionsMeta | null>(null)
  const [pinnedRegionCode, setPinnedRegionCodeState] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_PINNED) || DEFAULT_PINNED_REGION_CODE
    } catch {
      return DEFAULT_PINNED_REGION_CODE
    }
  })
  const [compareCodes, setCompareCodesState] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_COMPARE)
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(String)
      }
    } catch {
      // ignore
    }
    return [...DEFAULT_COMPARE_CODES]
  })
  const [pinnedIndicators, setPinnedIndicatorsState] = useState<PinnedIndicatorPref[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PINNED_INDICATORS)
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed) && parsed.length >= MIN_PINNED_INDICATORS) {
          const valid = parsed.filter(
            (x): x is PinnedIndicatorPref =>
              Boolean(x) &&
              typeof x === 'object' &&
              typeof (x as PinnedIndicatorPref).id === 'string' &&
              typeof (x as PinnedIndicatorPref).label === 'string',
          )
          if (valid.length >= MIN_PINNED_INDICATORS) return valid.slice(0, MAX_PINNED_INDICATORS)
        }
      }
    } catch {
      // ignore
    }
    return [...DEFAULT_PINNED_INDICATORS]
  })
  const [compareIndicators, setCompareIndicatorsState] = useState<PinnedIndicatorPref[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_COMPARE_INDICATORS)
      if (raw) {
        const parsed = JSON.parse(raw) as unknown
        if (Array.isArray(parsed) && parsed.length >= MIN_COMPARE_INDICATORS) {
          const valid = parsed.filter(
            (x): x is PinnedIndicatorPref =>
              Boolean(x) &&
              typeof x === 'object' &&
              typeof (x as PinnedIndicatorPref).id === 'string' &&
              typeof (x as PinnedIndicatorPref).label === 'string',
          )
          if (valid.length >= MIN_COMPARE_INDICATORS) return valid.slice(0, MAX_COMPARE_INDICATORS)
        }
      }
    } catch {
      // ignore
    }
    return [...DEFAULT_COMPARE_INDICATORS]
  })

  const [health, setHealth] = useState<ApiHealthResponse | null>(null)
  const [eLocalCatalog, setELocalCatalog] = useState<ApiEnvelope<ELocalCatalogDataset> | null>(null)
  const [loadingCatalog, setLoadingCatalog] = useState(false)
  const [indicatorsById, setIndicatorsById] = useState<Record<string, ApiEnvelope<IndicatorDataset>>>({})
  const [loadingIndicators, setLoadingIndicators] = useState<Record<string, boolean>>({})
  const [realtime, setRealtime] = useState<RealtimeBundle | null>(null)
  const [loadingRealtime, setLoadingRealtime] = useState<boolean>(false)
  const [bookmarks, setBookmarks] = useState<PocketbookBookmark[]>([])
  const [focusedMapRegionCode, setFocusedMapRegionCode] = useState<string | null>(null)
  const [activeMapIndicatorId, setActiveMapIndicatorId] = useState<string>('population')
  const [activeThemePack, setActiveThemePack] = useState<ThemePackId>('demographics')
  const [activeThemeIndicatorId, setActiveThemeIndicatorId] = useState<string>('aging_rate')
  const [indicatorDrawerOpen, setIndicatorDrawerOpen] = useState(false)
  const [indicatorDrawerContext, setIndicatorDrawerContext] =
    useState<IndicatorDrawerContext>('briefing')

  // Keep refs so loadIndicator can resolve dynamic labels/orgIds without re-creating callback
  const catalogItemsRef = useRef<Map<string, { label: string; orgId: string }>>(new Map())
  const pinnedRef = useRef<PinnedIndicatorPref[]>(pinnedIndicators)
  pinnedRef.current = pinnedIndicators
  const compareIndRef = useRef<PinnedIndicatorPref[]>(compareIndicators)
  compareIndRef.current = compareIndicators

  useEffect(() => {
    const map = new Map<string, { label: string; orgId: string }>()
    if (eLocalCatalog?.status === 'live' && eLocalCatalog.data) {
      for (const item of eLocalCatalog.data.items) {
        map.set(item.id, { label: item.shortTitle, orgId: item.orgId })
      }
    }
    catalogItemsRef.current = map
  }, [eLocalCatalog])

  const loadELocalCatalog = useCallback(
    async (forceRefresh = false): Promise<ApiEnvelope<ELocalCatalogDataset>> => {
      setLoadingCatalog(true)
      try {
        const res = await fetchELocalCatalog(forceRefresh)
        setELocalCatalog(res)
        return res
      } finally {
        setLoadingCatalog(false)
      }
    },
    [],
  )

  const loadIndicator = useCallback(
    async (
      indicatorId: string,
      forceRefresh = false,
      opts?: LoadIndicatorOptions,
    ): Promise<ApiEnvelope<IndicatorDataset>> => {
      setLoadingIndicators((prev) => ({ ...prev, [indicatorId]: true }))
      try {
        const catHit = catalogItemsRef.current.get(indicatorId)
        const pinHit =
          pinnedRef.current.find((p) => p.id === indicatorId) ??
          compareIndRef.current.find((p) => p.id === indicatorId)
        const resolvedOpts: LoadIndicatorOptions = {
          label: opts?.label ?? catHit?.label ?? pinHit?.label,
          orgId: opts?.orgId ?? catHit?.orgId ?? pinHit?.orgId,
          subCode: opts?.subCode,
        }
        const res = await fetchIndicatorData(indicatorId, forceRefresh, resolvedOpts)
        setIndicatorsById((prev) => ({ ...prev, [indicatorId]: res }))
        return res
      } finally {
        setLoadingIndicators((prev) => ({ ...prev, [indicatorId]: false }))
      }
    },
    [],
  )

  const openMapWithIndicator = useCallback(
    (indicatorId: string, opts?: LoadIndicatorOptions) => {
      setActiveMapIndicatorId(indicatorId)
      setActiveTab('map')
      if (!indicatorsById[indicatorId] || opts?.subCode) {
        void loadIndicator(indicatorId, false, opts)
      }
    },
    [indicatorsById, loadIndicator],
  )

  const openThemePack = useCallback((pack: ThemePackId) => {
    setActiveThemePack(pack)
    setActiveTab('themes')
  }, [])

  const openIndicatorDrawer = useCallback(
    (context: IndicatorDrawerContext) => {
      setIndicatorDrawerContext(context)
      setIndicatorDrawerOpen(true)
      if (!eLocalCatalog || eLocalCatalog.status !== 'live') {
        void loadELocalCatalog(false)
      }
    },
    [eLocalCatalog, loadELocalCatalog],
  )

  const closeIndicatorDrawer = useCallback(() => {
    setIndicatorDrawerOpen(false)
  }, [])

  const selectIndicatorFromDrawer = useCallback(
    (pref: PinnedIndicatorPref) => {
      void loadIndicator(pref.id, false, { label: pref.label, orgId: pref.orgId })
      setIndicatorDrawerOpen(false)
      if (indicatorDrawerContext === 'themes') {
        setActiveThemeIndicatorId(pref.id)
        if (activeThemePack === 'safety') {
          setActiveThemePack('demographics')
        }
      } else {
        setActiveMapIndicatorId(pref.id)
        setActiveTab('map')
      }
    },
    [indicatorDrawerContext, activeThemePack, loadIndicator],
  )

  const pinnedIdSet = useMemo(() => new Set(pinnedIndicators.map((p) => p.id)), [pinnedIndicators])

  const isIndicatorPinned = useCallback((id: string) => pinnedIdSet.has(id), [pinnedIdSet])

  const togglePinIndicator = useCallback(
    (pref: PinnedIndicatorPref) => {
      setPinnedIndicatorsState((prev) => {
        const exists = prev.some((p) => p.id === pref.id)
        let next: PinnedIndicatorPref[]
        if (exists) {
          if (prev.length <= MIN_PINNED_INDICATORS) {
            toast(`핵심지표는 최소 ${MIN_PINNED_INDICATORS}개 이상 유지해야 합니다`)
            return prev
          }
          next = prev.filter((p) => p.id !== pref.id)
          toast('홈 핵심지표에서 해제했습니다', { description: pref.label })
        } else {
          if (prev.length >= MAX_PINNED_INDICATORS) {
            toast(`홈 핵심지표는 최대 ${MAX_PINNED_INDICATORS}개까지 고정할 수 있습니다`, {
              description: '기존 지표 하나를 해제한 뒤 추가해 주세요.',
            })
            return prev
          }
          next = [...prev, pref]
          toast.success('홈 핵심지표에 추가했습니다', { description: pref.label })
          void loadIndicator(pref.id, false, { label: pref.label, orgId: pref.orgId })
        }
        try {
          localStorage.setItem(STORAGE_PINNED_INDICATORS, JSON.stringify(next))
        } catch {
          // ignore
        }
        return next
      })
    },
    [loadIndicator],
  )

  const resetPinnedIndicators = useCallback(() => {
    const defaults = [...DEFAULT_PINNED_INDICATORS]
    setPinnedIndicatorsState(defaults)
    try {
      localStorage.setItem(STORAGE_PINNED_INDICATORS, JSON.stringify(defaults))
    } catch {
      // ignore
    }
    toast.success('기본 핵심지표 4종으로 복원했습니다')
  }, [])

  const compareIndIdSet = useMemo(
    () => new Set(compareIndicators.map((c) => c.id)),
    [compareIndicators],
  )

  const isCompareIndicator = useCallback((id: string) => compareIndIdSet.has(id), [compareIndIdSet])

  const toggleCompareIndicator = useCallback(
    (pref: PinnedIndicatorPref) => {
      setCompareIndicatorsState((prev) => {
        const exists = prev.some((p) => p.id === pref.id)
        let next: PinnedIndicatorPref[]
        if (exists) {
          if (prev.length <= MIN_COMPARE_INDICATORS) {
            toast(`비교 지표는 레이더 차트를 위해 최소 ${MIN_COMPARE_INDICATORS}개 이상 필요합니다`)
            return prev
          }
          next = prev.filter((p) => p.id !== pref.id)
          toast('비교 지표에서 제거했습니다', { description: pref.label })
        } else {
          if (prev.length >= MAX_COMPARE_INDICATORS) {
            toast(`비교 지표는 최대 ${MAX_COMPARE_INDICATORS}개까지 담을 수 있습니다`, {
              description: '기존 지표 하나를 해제한 뒤 추가해 주세요.',
            })
            return prev
          }
          next = [pref, ...prev]
          toast.success('비교 탭에 추가했습니다', { description: pref.label })
          void loadIndicator(pref.id, false, { label: pref.label, orgId: pref.orgId })
        }
        try {
          localStorage.setItem(STORAGE_COMPARE_INDICATORS, JSON.stringify(next))
        } catch {
          // ignore
        }
        return next
      })
    },
    [loadIndicator],
  )

  const resetCompareIndicators = useCallback(() => {
    const defaults = [...DEFAULT_COMPARE_INDICATORS]
    setCompareIndicatorsState(defaults)
    try {
      localStorage.setItem(STORAGE_COMPARE_INDICATORS, JSON.stringify(defaults))
    } catch {
      // ignore
    }
    toast.success('기본 비교지표 6종으로 복원했습니다')
  }, [])

  const getIndicatorLabel = useCallback(
    (indicatorId: string): string => {
      const env = indicatorsById[indicatorId]
      if (env?.data?.shortLabel) return env.data.shortLabel
      const curated = INDICATOR_MAP.get(indicatorId)
      if (curated) return curated.shortLabel
      const pin =
        pinnedIndicators.find((p) => p.id === indicatorId) ??
        compareIndicators.find((p) => p.id === indicatorId)
      if (pin) return pin.label
      const cat = catalogItemsRef.current.get(indicatorId)
      if (cat) return cat.label
      return indicatorId.replace(/^tbl:/, '')
    },
    [indicatorsById, pinnedIndicators, compareIndicators],
  )

  // Apply light/dark root class
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'dark') root.classList.add('dark')
    else root.classList.remove('dark')
    try {
      localStorage.setItem(STORAGE_THEME, theme)
    } catch {
      // ignore
    }
  }, [theme])

  // Online / offline PWA notification via GlassToaster
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true)
      toast.success('온라인으로 전환되었습니다', {
        description: '최신 공식 Open API 데이터를 실시간 조회할 수 있습니다.',
      })
    }
    const onOffline = () => {
      setIsOnline(false)
      toast('오프라인 모드로 전환되었습니다', {
        description: '포켓북에 캐시된 실제 API 수신 기록을 열람할 수 있습니다.',
      })
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  // Initial load: regions metadata + API health + saved bookmarks + 162 catalog (parallel!)
  useEffect(() => {
    let active = true
    void Promise.all([
      fetchRegionsMeta().catch(() => null),
      fetchApiHealth().catch(() => null),
      listBookmarks().catch(() => []),
      fetchELocalCatalog(false).catch(() => null),
    ]).then(([meta, apiHealth, savedBookmarks, catalog]) => {
      if (!active) return
      if (meta) setRegionsMeta(meta)
      if (apiHealth) setHealth(apiHealth)
      setBookmarks(savedBookmarks)
      if (catalog) setELocalCatalog(catalog)
    })
    return () => {
      active = false
    }
  }, [])

  const pinnedRegion = useMemo(() => {
    if (!regionsMeta) return null
    return (
      regionsMeta.sigungus.find((s) => s.code === pinnedRegionCode) ??
      regionsMeta.sigungus.find((s) => s.code === DEFAULT_PINNED_REGION_CODE) ??
      regionsMeta.sigungus[0] ??
      null
    )
  }, [regionsMeta, pinnedRegionCode])

  const pinnedSido = useMemo(() => {
    if (!regionsMeta || !pinnedRegion) return null
    return regionsMeta.sidos.find((s) => s.code === pinnedRegion.sidoCode) ?? null
  }, [regionsMeta, pinnedRegion])

  const setPinnedRegionCode = useCallback((code: string) => {
    setPinnedRegionCodeState(code)
    setFocusedMapRegionCode(null)
    try {
      localStorage.setItem(STORAGE_PINNED, code)
    } catch {
      // ignore
    }
  }, [])

  const setCompareCodes = useCallback((codes: string[]) => {
    const unique = [...new Set(codes)].slice(0, 5)
    setCompareCodesState(unique)
    try {
      localStorage.setItem(STORAGE_COMPARE, JSON.stringify(unique))
    } catch {
      // ignore
    }
  }, [])

  const toggleCompareCode = useCallback((code: string) => {
    setCompareCodesState((prev) => {
      let next: string[]
      if (prev.includes(code)) {
        if (prev.length <= 1) return prev
        next = prev.filter((c) => c !== code)
      } else {
        if (prev.length >= 5) {
          toast('최대 5개 지자체까지 비교할 수 있습니다', {
            description: '기존 지자체 하나를 해제한 뒤 추가해 주세요.',
          })
          return prev
        }
        next = [...prev, code]
      }
      try {
        localStorage.setItem(STORAGE_COMPARE, JSON.stringify(next))
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }, [])

  const refreshHealth = useCallback(async (clearServerCache = false) => {
    try {
      const next = await fetchApiHealth(clearServerCache)
      setHealth(next)
    } catch {
      // ignore offline
    }
  }, [])

  const refreshRealtime = useCallback(
    async (forceRefresh = false) => {
      if (!pinnedRegion || !pinnedSido) return
      setLoadingRealtime(true)
      try {
        const keywords = [
          pinnedRegion.name.replace(/(시|군|구)$/, ''),
          ...pinnedRegion.subDistricts.map((d) => d.name.replace(/(구|군|시)$/, '')),
        ]
          .filter(Boolean)
          .join(',')

        const bundle = await fetchRealtimeData({
          airKoreaSido: pinnedRegion.airKoreaName || pinnedSido.airKoreaName,
          keyword: keywords,
          nx: pinnedRegion.nx,
          ny: pinnedRegion.ny,
          refresh: forceRefresh,
        })
        setRealtime(bundle)
      } finally {
        setLoadingRealtime(false)
      }
    },
    [pinnedRegion, pinnedSido],
  )

  // Auto-fetch real-time feed whenever pinned region resolves/changes
  useEffect(() => {
    if (pinnedRegion && pinnedSido) {
      void refreshRealtime(false)
    }
  }, [pinnedRegion, pinnedSido, refreshRealtime])

  // Auto-fetch all user-pinned KPI indicators on mount (parallel, deduplicated)
  useEffect(() => {
    const initialIds = [...new Set(['population', ...pinnedRef.current.map((p) => p.id)])]
    void Promise.all(
      initialIds.map((id) => {
        const pin = pinnedRef.current.find((p) => p.id === id)
        return loadIndicator(id, false, pin ? { label: pin.label, orgId: pin.orgId } : undefined)
      }),
    )
  }, [loadIndicator])

  const bookmarkIds = useMemo(() => new Set(bookmarks.map((b) => b.id)), [bookmarks])

  const isBookmarked = useCallback((id: string) => bookmarkIds.has(id), [bookmarkIds])

  const toggleBookmark = useCallback(
    async (item: Omit<PocketbookBookmark, 'savedAt'>) => {
      if (bookmarkIds.has(item.id)) {
        await removeBookmark(item.id)
        setBookmarks((prev) => prev.filter((b) => b.id !== item.id))
        toast('포켓북 즐겨찾기에서 제거했습니다', { description: item.title })
      } else {
        const next: PocketbookBookmark = { ...item, savedAt: new Date().toISOString() }
        await upsertBookmark(next)
        setBookmarks((prev) => [next, ...prev.filter((b) => b.id !== item.id)])
        toast.success('오프라인 포켓북에 저장했습니다', { description: item.title })
      }
    },
    [bookmarkIds],
  )

  const value = useMemo<AppStateContextValue>(
    () => ({
      activeTab,
      setActiveTab,
      theme,
      toggleTheme,
      isOnline,
      regionsMeta,
      pinnedRegionCode,
      pinnedRegion,
      pinnedSido,
      setPinnedRegionCode,
      compareCodes,
      setCompareCodes,
      toggleCompareCode,
      health,
      refreshHealth,
      eLocalCatalog,
      loadingCatalog,
      loadELocalCatalog,
      pinnedIndicators,
      isIndicatorPinned,
      togglePinIndicator,
      resetPinnedIndicators,
      compareIndicators,
      isCompareIndicator,
      toggleCompareIndicator,
      resetCompareIndicators,
      indicatorsById,
      loadingIndicators,
      loadIndicator,
      getIndicatorLabel,
      realtime,
      loadingRealtime,
      refreshRealtime,
      bookmarks,
      isBookmarked,
      toggleBookmark,
      focusedMapRegionCode,
      setFocusedMapRegionCode,
      activeMapIndicatorId,
      setActiveMapIndicatorId,
      activeThemePack,
      setActiveThemePack,
      activeThemeIndicatorId,
      setActiveThemeIndicatorId,
      openMapWithIndicator,
      openThemePack,
      indicatorDrawerOpen,
      indicatorDrawerContext,
      openIndicatorDrawer,
      closeIndicatorDrawer,
      selectIndicatorFromDrawer,
    }),
    [
      activeTab,
      theme,
      toggleTheme,
      isOnline,
      regionsMeta,
      pinnedRegionCode,
      pinnedRegion,
      pinnedSido,
      setPinnedRegionCode,
      compareCodes,
      setCompareCodes,
      toggleCompareCode,
      health,
      refreshHealth,
      eLocalCatalog,
      loadingCatalog,
      loadELocalCatalog,
      pinnedIndicators,
      isIndicatorPinned,
      togglePinIndicator,
      resetPinnedIndicators,
      compareIndicators,
      isCompareIndicator,
      toggleCompareIndicator,
      resetCompareIndicators,
      indicatorsById,
      loadingIndicators,
      loadIndicator,
      getIndicatorLabel,
      realtime,
      loadingRealtime,
      refreshRealtime,
      bookmarks,
      isBookmarked,
      toggleBookmark,
      focusedMapRegionCode,
      activeMapIndicatorId,
      activeThemePack,
      activeThemeIndicatorId,
      openMapWithIndicator,
      openThemePack,
      indicatorDrawerOpen,
      indicatorDrawerContext,
      openIndicatorDrawer,
      closeIndicatorDrawer,
      selectIndicatorFromDrawer,
    ],
  )

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext)
  if (!ctx) throw new Error('useAppState must be used within AppStateProvider')
  return ctx
}
