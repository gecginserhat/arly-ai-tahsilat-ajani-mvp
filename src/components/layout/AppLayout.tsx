import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { useStore } from '../../store/useStore'
import { Skeleton } from '../ui/Skeleton'
import { Toaster } from '../ui/Toaster'
import { Onboarding } from '../onboarding/Onboarding'
import { Presentation } from '../presentation/Presentation'
import { BottomNav } from './BottomNav'
import { CommandPalette } from './CommandPalette'
import { DemoBanner } from './DemoBanner'
import { MobileDrawer } from './MobileDrawer'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'

/** Uygulamanın ana iskeleti: demo bandı + yan menü + içerik alanı */
export function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const openMenu = useCallback(() => setDrawerOpen(true), [])
  const closeMenu = useCallback(() => setDrawerOpen(false), [])
  const { pathname } = useLocation()
  const scrollRef = useRef<HTMLDivElement>(null)
  const runDailyAutomation = useStore((s) => s.runDailyAutomation)

  // Açılışta günlük otomasyon: tarihi geçen sözleri değerlendir
  useEffect(() => {
    runDailyAutomation()
  }, [runDailyAutomation])

  // Sayfa değişince başa kaydır
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 })
  }, [pathname])

  // Ctrl/⌘ + K → hızlı arama
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((o) => !o)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="flex h-dvh flex-col">
      <DemoBanner />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <div ref={scrollRef} className="flex min-w-0 flex-1 flex-col overflow-y-auto">
          <Topbar onOpenMenu={openMenu} onOpenSearch={() => setSearchOpen(true)} />
          <main key={pathname} className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-24 pt-6 animate-enter sm:px-6 lg:px-8 lg:pb-10">
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </main>
          <footer className="hidden px-8 pb-6 text-xs text-slate-400 lg:block">
            Arly MVP · Tüm veriler örnek veridir · Mesaj gönderimi ve banka/ERP bağlantıları simülasyondur · Karar her zaman insandadır.
          </footer>
        </div>
      </div>
      <BottomNav onOpenMenu={openMenu} />
      <MobileDrawer open={drawerOpen} onClose={closeMenu} />
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
      <Toaster />
      <Onboarding />
      <Presentation />
    </div>
  )
}

function PageSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Ekran yükleniyor">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-96 max-w-full" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
      </div>
      <Skeleton className="h-80" />
    </div>
  )
}
