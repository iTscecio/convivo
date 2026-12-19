import { createContext, useContext, useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router'
import { useAuth } from './lib/auth'
import { HouseholdProvider, pickCurrent, useMemberships, useProfile } from './lib/household'
import { ErrorNote, Spinner } from './components/ui'
import { errorText } from './lib/supabase'
import Login from './pages/Login'
import CreateHousehold from './pages/CreateHousehold'
import AcceptInvite from './pages/AcceptInvite'
import Home from './pages/Home'
import ComingSoon from './pages/ComingSoon'
import Turni from './pages/turni/Turni'
import Search from './pages/Search'
import Notifications from './pages/Notifications'
import SettingsLayout from './pages/settings/Settings'
import SettingsIndex from './pages/settings/SettingsIndex'
import Profile from './pages/settings/Profile'
import House from './pages/settings/House'
import Members from './pages/settings/Members'
import Points from './pages/settings/Points'
import Install from './pages/settings/Install'
import Notifiche from './pages/settings/Notifiche'
import Releases from './pages/settings/Releases'
import Log from './pages/settings/Log'
import { WhatsNew } from './components/WhatsNew'
import { Splash, rememberHouse, splashAtStart } from './components/Splash'

/** Vero finché l'ingresso è sullo schermo (le Novità aspettano). */
const SplashOn = createContext(false)
const START_HOUSE = splashAtStart()

function RequireAuth() {
  const { session, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <Spinner />
  if (!session) return <Navigate to={`/accesso?dopo=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  return <Outlet />
}

function RequireHousehold() {
  const { session } = useAuth()
  const memberships = useMemberships()
  const profile = useProfile()
  const loc = useLocation()
  const splashOn = useContext(SplashOn)
  const houseName = memberships.data && pickCurrent(memberships.data, profile.data?.last_household_id)?.household.name
  useEffect(() => { if (houseName) rememberHouse(houseName) }, [houseName])
  if (memberships.isLoading || profile.isLoading) return <Spinner />
  if (memberships.error) return <main className="mx-auto max-w-md p-6"><ErrorNote>{errorText(memberships.error)}</ErrorNote></main>
  const all = memberships.data ?? []
  const current = pickCurrent(all, profile.data?.last_household_id)
  if (!current) return <Navigate to="/nuova-casa" replace />
  return (
    <HouseholdProvider value={{ current, all, isAdmin: current.role === 'admin', isMinor: current.isMinor, userId: session!.user.id }}>
      <div key={loc.pathname} className="anim-page">
        <Outlet />
      </div>
      {!splashOn && <WhatsNew />}
    </HouseholdProvider>
  )
}

export default function App() {
  const [splash, setSplash] = useState(START_HOUSE)
  return (
    <SplashOn.Provider value={!!splash}>
      {splash && <Splash houseName={splash} onDone={() => setSplash(null)} />}
      <Routes>
      <Route path="/accesso" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route path="/nuova-casa" element={<CreateHousehold />} />
        <Route path="/invito/:token" element={<AcceptInvite />} />
        <Route element={<RequireHousehold />}>
          <Route index element={<Home />} />
          <Route path="/dashboard" element={<ComingSoon title="Dashboard" />} />
          <Route path="/turni" element={<Turni />} />
          <Route path="/turni/da-prendere" element={<Turni view="free" />} />
          <Route path="/calendario" element={<ComingSoon title="Calendario condiviso" />} />
          <Route path="/scadenze" element={<ComingSoon title="Scadenze & Documenti" />} />
          <Route path="/attivita" element={<ComingSoon title="Attività & Promemoria" />} />
          <Route path="/cerca" element={<Search />} />
          <Route path="/notifiche" element={<Notifications />} />
          <Route path="/impostazioni" element={<SettingsLayout />}>
            <Route index element={<SettingsIndex />} />
            <Route path="profilo" element={<Profile />} />
            <Route path="casa" element={<House />} />
            <Route path="membri" element={<Members />} />
            <Route path="punti" element={<Points />} />
            <Route path="notifiche" element={<Notifiche />} />
            <Route path="installa" element={<Install />} />
            <Route path="novita" element={<Releases />} />
            <Route path="log" element={<Log />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SplashOn.Provider>
  )
}
