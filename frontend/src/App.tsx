import { createContext, FormEvent, useContext, useEffect, useMemo, useState } from "react"
import { Link, NavLink, Navigate, Outlet, Route, Routes, useNavigate, useParams } from "react-router-dom"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { motion } from "framer-motion"
import { ArrowRight, CalendarDays, ShieldCheck, TicketCheck } from "lucide-react"
import { HoldCountdown } from "./components/holds/hold-countdown"

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000"
const TOKEN_KEY = "seatflow-token"

type User = { id: string; full_name: string; email: string; role: string; is_active: boolean; created_at: string }
type EventRecord = {
  id: string; organizer_id: string; title: string; description: string | null; capacity: number
  starts_at: string | null; ends_at: string | null; status: string; available: number
  created_at: string; updated_at: string
}
type Hold = {
  id: string; event_id: string; event_title: string | null; user_id: string; quantity: number
  status: "ACTIVE" | "CONFIRMED" | "CANCELLED" | "EXPIRED"; expires_at: string
  confirmed_at: string | null; cancelled_at: string | null; created_at: string
}
type Booking = {
  id: string; hold_id: string; event_id: string; event_title: string | null; quantity: number
  status: "CONFIRMED" | "CANCELLED"; confirmed_at: string; cancelled_at: string | null
  expires_at: string | null; created_at: string
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json")
  const token = localStorage.getItem(TOKEN_KEY)
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`)
  const response = await fetch(`${API_URL}${path}`, { ...init, headers })
  const body = response.status === 204 ? null : await response.json().catch(() => null)
  if (!response.ok) {
    const detail = body?.detail
    const message = typeof detail === "string" ? detail : detail?.message || detail?.code
    throw new Error(message || `Request failed (${response.status})`)
  }
  return body as T
}

type AuthValue = {
  user: User | null; loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (full_name: string, email: string, password: string) => Promise<void>
  logout: () => void
}
const AuthContext = createContext<AuthValue | null>(null)
function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error("Auth context is missing")
  return value
}

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY)
    if (!token) { setLoading(false); return }
    request<User>("/api/auth/me")
      .then(setUser)
      .catch(() => { localStorage.removeItem(TOKEN_KEY); setUser(null) })
      .finally(() => setLoading(false))
  }, [])

  async function login(email: string, password: string) {
    const result = await request<{ access_token: string; token_type: string }>("/api/auth/login", {
      method: "POST", body: JSON.stringify({ email, password }),
    })
    localStorage.setItem(TOKEN_KEY, result.access_token)
    setUser(await request<User>("/api/auth/me"))
  }

  async function register(full_name: string, email: string, password: string) {
    await request<User>("/api/auth/register", {
      method: "POST", body: JSON.stringify({ full_name, email, password }),
    })
    await login(email, password)
  }

  function logout() {
    localStorage.removeItem(TOKEN_KEY)
    setUser(null)
  }

  const auth = { user, loading, login, register, logout }
  return (
    <AuthContext.Provider value={auth}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<LandingPage />} />
          <Route path="events" element={<EventsPage />} />
          <Route path="events/:eventId" element={<EventPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="my-holds" element={<MyHoldsPage />} />
          <Route path="my-bookings" element={<MyBookingsPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="organizer/events/new" element={<CreateEventPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </AuthContext.Provider>
  )
}

function Layout() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()
  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link className="brand" to="/"><span className="brand-mark">S</span> SeatFlow</Link>
          <nav className="nav" aria-label="Main navigation">
            <NavLink to="/events">Discover</NavLink>
            {user && <NavLink className="optional" to="/my-holds">My holds</NavLink>}
            {user && <NavLink className="optional" to="/my-bookings">Bookings</NavLink>}
            {user && <NavLink className="optional" to="/profile">Profile</NavLink>}
          </nav>
          <div className="nav-actions">
            {user && ["ORGANIZER", "ADMIN"].includes(user.role) && <Link className="button secondary small optional" to="/organizer/events/new">Create event</Link>}
            {loading ? <span className="muted">Loading</span> : user
              ? <button className="button ghost small" onClick={() => { logout(); navigate("/") }}>Sign out</button>
              : <><Link className="button ghost small" to="/login">Sign in</Link><Link className="button small" to="/register">Get started</Link></>}
          </div>
        </div>
      </header>
      <main className="main"><Outlet /></main>
      <footer className="footer">SeatFlow <span>·</span> Your next great plan starts here.</footer>
    </div>
  )
}

function LandingPage() {
  const { user } = useAuth()
  const { data: events = [], isLoading, isError, error } = useQuery({
    queryKey: ["events", "featured"],
    queryFn: () => request<EventRecord[]>("/api/events?limit=6&offset=0"),
    staleTime: 30_000,
  })

  return <>
    <motion.section className="hero landing-hero" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
      <div className="hero-content">
        <span className="eyebrow">Discover · Reserve · Enjoy</span>
        <h1>Your next experience starts with a seat.</h1>
        <p>Discover events, reserve your seats, and book with confidence.</p>
        <div className="hero-actions">
          <Link className="button" to="/events">Explore events <ArrowRight size={16} aria-hidden="true" /></Link>
          <Link className="button secondary" to={user?.role === "ORGANIZER" || user?.role === "ADMIN" ? "/organizer/events/new" : user ? "/profile" : "/login"}>Organize an event</Link>
        </div>
      </div>
    </motion.section>

    <section aria-labelledby="featured-title">
      <div className="section-head"><div><h2 id="featured-title">Find your next plan</h2><p>Events currently available to reserve.</p></div><Link className="text-link" to="/events">All events <ArrowRight size={15} aria-hidden="true" /></Link></div>
      {isLoading ? <div className="loading" role="status">Loading events…</div>
        : isError ? <Notice message={error instanceof Error ? error.message : "Events could not be loaded."} />
          : events.length === 0 ? <div className="card empty"><h3>No published events yet</h3><p>Check back when organizers publish their next event.</p></div>
            : <div className="grid">{events.slice(0, 3).map((event, i) => <EventCard key={event.id} event={event} index={i} />)}</div>}
    </section>

    <section className="how-section" aria-labelledby="how-title">
      <div className="section-head"><div><h2 id="how-title">A clear path to your seat</h2><p>Every step is backed by the booking service.</p></div></div>
      <div className="how-grid">
        <article className="card how-card"><CalendarDays aria-hidden="true" /><h3>Discover</h3><p>Browse event details and current availability from the server.</p></article>
        <article className="card how-card"><TicketCheck aria-hidden="true" /><h3>Reserve</h3><p>Place a timed hold while you decide, with its expiry shown clearly.</p></article>
        <article className="card how-card"><ShieldCheck aria-hidden="true" /><h3>Confirm</h3><p>Confirm securely. SeatFlow protects each event's limited inventory.</p></article>
      </div>
    </section>
  </>
}

type EventSort = "soonest" | "title" | "availability"
type EventFilter = "all" | "available" | "sold-out"

function EventsPage() {
  const [search, setSearch] = useState("")
  const [sort, setSort] = useState<EventSort>("soonest")
  const [filter, setFilter] = useState<EventFilter>("all")
  const [page, setPage] = useState(1)
  const pageSize = 9
  const { data: events = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ["events", "list"],
    queryFn: () => request<EventRecord[]>("/api/events?limit=100&offset=0"),
    staleTime: 15_000,
  })
  const matchingEvents = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    const filtered = events.filter((event) => {
      const matchesTerm = !term || `${event.title} ${event.description ?? ""}`.toLocaleLowerCase().includes(term)
      const matchesInventory = filter === "all" || (filter === "available" ? event.available > 0 : event.available === 0)
      return matchesTerm && matchesInventory
    })
    return filtered.sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title)
      if (sort === "availability") return b.available - a.available
      return (a.starts_at ? Date.parse(a.starts_at) : Number.MAX_SAFE_INTEGER)
        - (b.starts_at ? Date.parse(b.starts_at) : Number.MAX_SAFE_INTEGER)
    })
  }, [events, filter, search, sort])
  const pageCount = Math.max(1, Math.ceil(matchingEvents.length / pageSize))
  const visibleEvents = matchingEvents.slice((page - 1) * pageSize, page * pageSize)
  useEffect(() => setPage(1), [filter, search, sort])

  return <>
    <section className="discovery-intro"><span className="eyebrow green-eyebrow">SeatFlow events</span><h1>Make room for something memorable.</h1><p>Browse real events and check current seat availability.</p></section>
    <section aria-labelledby="events-title">
      <div className="section-head"><div><h2 id="events-title">Explore events</h2><p>{matchingEvents.length} {matchingEvents.length === 1 ? "event" : "events"} found</p></div><button className="button ghost small" onClick={() => void refetch()} aria-label="Refresh event availability">Refresh</button></div>
      <div className="discovery-controls">
        <div className="field"><label htmlFor="event-search">Search events</label><input id="event-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or description" /></div>
        <div className="field"><label htmlFor="event-filter">Availability</label><select id="event-filter" value={filter} onChange={(e) => setFilter(e.target.value as EventFilter)}><option value="all">All events</option><option value="available">Seats available</option><option value="sold-out">Fully reserved</option></select></div>
        <div className="field"><label htmlFor="event-sort">Sort by</label><select id="event-sort" value={sort} onChange={(e) => setSort(e.target.value as EventSort)}><option value="soonest">Upcoming date</option><option value="title">Event name</option><option value="availability">Most seats available</option></select></div>
      </div>
      {isLoading ? <div className="loading" role="status">Loading events…</div>
        : isError ? <div><Notice message={error instanceof Error ? error.message : "Events could not be loaded."} /><button className="button secondary" onClick={() => void refetch()}>Try again</button></div>
          : matchingEvents.length === 0 ? <div className="card empty"><h2>{events.length ? "No matching events" : "Nothing on the calendar yet"}</h2><p>{events.length ? "Change your search or filters to see more events." : "Check back soon when organizers publish events."}</p></div>
            : <>
              <div className="grid">{visibleEvents.map((event, i) => <EventCard key={event.id} event={event} index={(page - 1) * pageSize + i} />)}</div>
              {pageCount > 1 && <nav className="pagination" aria-label="Event pages"><button className="button secondary small" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span aria-live="polite">Page {page} of {pageCount}</span><button className="button secondary small" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button></nav>}
            </>}
    </section>
  </>
}

function EventsPageLegacy() {
  const [events, setEvents] = useState<EventRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  useEffect(() => {
    request<EventRecord[]>("/api/events?limit=100&offset=0")
      .then(setEvents).catch((e: Error) => setError(e.message)).finally(() => setLoading(false))
  }, [])

  return <>
    <section className="hero"><div className="hero-content">
      <span className="eyebrow">✦ Find your next favorite</span>
      <h1>Make room for<br />something memorable.</h1>
      <p>Discover local experiences, save your seats, and spend more time looking forward to it.</p>
    </div></section>
    <div className="section-head"><div><h2>Explore events</h2><p>Fresh plans, picked for you.</p></div><span className="muted">{events.length ? `${events.length} events` : ""}</span></div>
    {loading ? <div className="loading">Finding events…</div> : error ? <Notice message={error} /> : events.length === 0
      ? <div className="card empty"><h2>Nothing on the calendar yet</h2><p>Check back soon for new events.</p></div>
      : <div className="grid">{events.map((event, i) => <EventCard key={event.id} event={event} index={i} />)}</div>}
  </>
}

function EventCard({ event, index }: { event: EventRecord; index: number }) {
  const date = event.starts_at ? new Date(event.starts_at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Date to be announced"
  return <Link to={`/events/${event.id}`} className="card event-card">
    <div className={`event-art art-${index % 3 + 1}`}><span className="event-category">{event.status === "PUBLISHED" ? "FEATURED EVENT" : event.status}</span></div>
    <div className="event-body"><h3>{event.title}</h3>
      <p className="event-meta">◷ <span>{date}</span></p>
      <p className="event-meta">◎ <span>{event.capacity} total seats</span></p>
      <div className="event-footer"><span className="availability">{event.available} seats available</span><span className="button small">View event →</span></div>
    </div>
  </Link>
}

function EventPage() {
  const { eventId = "" } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: event, isLoading: loading, error: eventError } = useQuery({
    queryKey: ["event", eventId],
    queryFn: () => request<EventRecord>(`/api/events/${eventId}`),
    enabled: Boolean(eventId),
    refetchInterval: 15_000,
  })
  const { data: availability } = useQuery({
    queryKey: ["availability", eventId],
    queryFn: () => request<{ available: number }>(`/api/events/${eventId}/availability`),
    enabled: Boolean(eventId),
    refetchInterval: 15_000,
  })
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["event", eventId] }),
      queryClient.invalidateQueries({ queryKey: ["availability", eventId] }),
    ])
  }

  async function reserve(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setMessage("")
    try {
      await request<Hold>(`/api/events/${eventId}/holds`, { method: "POST", body: JSON.stringify({ quantity }) })
      setMessage("Your seats are held for a short time.")
      await refresh()
      await queryClient.invalidateQueries({ queryKey: ["my-holds"] })
      navigate("/my-holds")
    } catch (err) {
      setError((err as Error).message)
      await refresh()
    }
    finally { setBusy(false) }
  }

  async function updateEvent(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!event) return
    const form = new FormData(e.currentTarget)
    setBusy(true); setError("")
    try {
      const updated = await request<EventRecord>(`/api/events/${event.id}`, { method: "PATCH", body: JSON.stringify({ title: form.get("title"), capacity: Number(form.get("capacity")) }) })
      queryClient.setQueryData(["event", eventId], updated)
      await refresh()
      setMessage("Event details saved.")
    } catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  async function deleteEvent() {
    if (!event || !window.confirm("Delete this event? Events with reservation history cannot be deleted.")) return
    setBusy(true)
    try { await request<void>(`/api/events/${event.id}`, { method: "DELETE" }); navigate("/events") }
    catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }

  if (loading) return <div className="loading">Loading event…</div>
  if (eventError && !event) return <Notice message={eventError instanceof Error ? eventError.message : "Event could not be loaded."} />
  if (!event) return <NotFoundPage />
  const seatsAvailable = availability?.available ?? event.available
  const ownsEvent = user?.id === event.organizer_id
  const start = event.starts_at ? new Date(event.starts_at).toLocaleString() : "To be announced"
  return <>
    <p><Link className="back-link" to="/events">← All events</Link></p>
    <div className="detail-grid">
      <section>
        <div className="event-art art-2 detail-art"><span className="event-category">{event.status}</span></div>
        <div className="detail-panel card"><span className="eyebrow green-eyebrow">A SeatFlow experience</span><h1 className="detail-title">{event.title}</h1>
          <p className="event-meta">◷ <span>{start}</span></p>
          <p className="detail-description">{event.description || "Join us for this event. Reserve a seat to make sure you don’t miss out."}</p>
          <div className="stat"><span>Capacity</span><strong>{event.capacity}</strong></div>
          <div className="stat"><span>Seats available</span><strong className="green-text">{seatsAvailable}</strong></div>
        </div>
      </section>
      <aside className="detail-panel card">
        <h2>Save your spot</h2><p className="muted">Your hold reserves seats while you complete your plans.</p>
        {error && <Notice message={error} />}{message && <Notice message={message} success />}
        {event.status === "PUBLISHED" && seatsAvailable > 0 ? <form className="reservation-form" onSubmit={reserve}>
          <div className="field"><label htmlFor="quantity">Number of seats</label><input id="quantity" type="number" min={1} max={Math.min(10, seatsAvailable)} value={quantity} onChange={e => setQuantity(Math.max(1, Number(e.target.value)))} /></div>
          <button className="button full-width" disabled={busy || !user}>{busy ? "Reserving…" : user ? "Hold my seats" : "Sign in to reserve"}</button>
          {!user && <p className="help-text">Create an account or sign in to reserve.</p>}
          <p className="help-text">You can hold up to 10 seats per reservation.</p>
        </form> : <p className="sold-out">{event.status === "PUBLISHED" ? "This event is fully reserved right now." : "This event is not accepting reservations."}</p>}
      </aside>
    </div>
    {ownsEvent && <section className="card detail-panel owner-panel"><h2>Manage your event</h2>
      <form className="inline-form" onSubmit={updateEvent}><div className="field"><label>Event name</label><input name="title" defaultValue={event.title} required /></div><div className="field"><label>Capacity</label><input name="capacity" type="number" min="1" defaultValue={event.capacity} required /></div><button className="button secondary" disabled={busy}>Save changes</button></form>
      <button className="button danger small" disabled={busy} onClick={deleteEvent}>Delete event</button>
    </section>}
  </>
}

function LoginPage() {
  const { login } = useAuth(); const navigate = useNavigate()
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = new FormData(e.currentTarget)
    setBusy(true); setError("")
    try { await login(String(form.get("email")), String(form.get("password"))); navigate("/events") }
    catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }
  return <section className="card form-card"><span className="eyebrow green-eyebrow">Welcome back</span><h1>Sign in to SeatFlow</h1><p>Pick up where your next great plan begins.</p>
    {error && <Notice message={error} />}
    <form onSubmit={submit}><div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" required /></div><div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div><button className="button full-width" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button></form>
    <div className="form-footer"><span>New to SeatFlow?</span><Link to="/register">Create an account</Link></div>
  </section>
}

function RegisterPage() {
  const { register } = useAuth(); const navigate = useNavigate()
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = new FormData(e.currentTarget)
    setBusy(true); setError("")
    try { await register(String(form.get("full_name")), String(form.get("email")), String(form.get("password"))); navigate("/events") }
    catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }
  return <section className="card form-card"><span className="eyebrow green-eyebrow">A better way to go out</span><h1>Create your account</h1><p>Save your seats and keep every plan in one place.</p>
    {error && <Notice message={error} />}
    <form onSubmit={submit}><div className="field"><label htmlFor="full_name">Full name</label><input id="full_name" name="full_name" autoComplete="name" maxLength={200} required /></div><div className="field"><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="email" required /></div><div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required /><span className="help-text">Use at least 8 characters.</span></div><button className="button full-width" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button></form>
    <div className="form-footer"><span>Already registered?</span><Link to="/login">Sign in</Link></div>
  </section>
}

function MyHoldsPage() {
  const { user, loading: authLoading } = useAuth()
  const [holds, setHolds] = useState<Hold[]>([]); const [loading, setLoading] = useState(true)
  const [error, setError] = useState(""); const [busyId, setBusyId] = useState("")
  async function refresh() {
    if (!user) { setLoading(false); return }
    setLoading(true)
    try { setHolds(await request<Hold[]>("/api/me/holds")); setError("") }
    catch (err) { setError((err as Error).message) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (!authLoading) void refresh() }, [user, authLoading])
  async function confirm(holdId: string) {
    setBusyId(holdId); setError("")
    const keyStore = `seatflow-confirm:${holdId}`
    const key = sessionStorage.getItem(keyStore) || crypto.randomUUID()
    sessionStorage.setItem(keyStore, key)
    try {
      await request<Booking>(`/api/holds/${holdId}/confirm`, { method: "POST", headers: { "Idempotency-Key": key } })
      sessionStorage.removeItem(keyStore); await refresh()
    } catch (err) { setError((err as Error).message); await refresh() }
    finally { setBusyId("") }
  }
  async function cancel(holdId: string) {
    setBusyId(holdId); setError("")
    try { await request<Hold>(`/api/holds/${holdId}`, { method: "DELETE" }); await refresh() }
    catch (err) { setError((err as Error).message) }
    finally { setBusyId("") }
  }
  if (authLoading) return <div className="loading">Loading your account…</div>
  if (!user) return <SignInPrompt title="Your holds are waiting" copy="Sign in to see the seats you’ve reserved." />
  return <><PageHeading title="My holds" copy="Temporary reservations and their expiry times." />{error && <Notice message={error} />}{loading ? <div className="loading">Loading holds…</div> : holds.length ? <div className="list">{holds.map(hold => <article className="card reservation-card" key={hold.id}>
    <div><h3>{hold.event_title || "Event reservation"}</h3><p>{hold.quantity} {hold.quantity === 1 ? "seat" : "seats"} · Reserved {formatDate(hold.created_at)}</p><p>Expires {formatDate(hold.expires_at)}</p></div>
    <div className="reservation-actions"><span className={`badge ${hold.status.toLowerCase()}`}>{hold.status}</span>{hold.status === "ACTIVE" && <><button className="button small" disabled={busyId === hold.id} onClick={() => void confirm(hold.id)}>{busyId === hold.id ? "Working…" : "Confirm booking"}</button><button className="button danger small" disabled={busyId === hold.id} onClick={() => void cancel(hold.id)}>Cancel hold</button></>}</div>
  </article>)}</div> : <EmptyState title="No holds yet" copy="Choose an event and reserve your seats." href="/events" action="Explore events" />}</>
}

function MyBookingsPage() {
  const { user, loading: authLoading } = useAuth()
  const [bookings, setBookings] = useState<Booking[]>([]); const [loading, setLoading] = useState(true)
  const [error, setError] = useState(""); const [busyId, setBusyId] = useState("")
  async function refresh() {
    if (!user) { setLoading(false); return }
    setLoading(true)
    try { setBookings(await request<Booking[]>("/api/me/bookings")); setError("") }
    catch (err) { setError((err as Error).message) }
    finally { setLoading(false) }
  }
  useEffect(() => { if (!authLoading) void refresh() }, [user, authLoading])
  async function cancel(bookingId: string) {
    if (!window.confirm("Cancel this booking?")) return
    setBusyId(bookingId); setError("")
    try { await request<Booking>(`/api/bookings/${bookingId}`, { method: "DELETE" }); await refresh() }
    catch (err) { setError((err as Error).message) }
    finally { setBusyId("") }
  }
  if (authLoading) return <div className="loading">Loading your account…</div>
  if (!user) return <SignInPrompt title="Your bookings, all together" copy="Sign in to see and manage your confirmed bookings." />
  return <><PageHeading title="My bookings" copy="Your confirmed seats, all in one place." />{error && <Notice message={error} />}{loading ? <div className="loading">Loading bookings…</div> : bookings.length ? <div className="list">{bookings.map(booking => <article className="card reservation-card" key={booking.id}>
    <div><h3>{booking.event_title || "Event booking"}</h3><p>{booking.quantity} {booking.quantity === 1 ? "seat" : "seats"} · Confirmed {formatDate(booking.confirmed_at)}</p><p>Reference {booking.id.slice(0, 8).toUpperCase()}</p></div>
    <div className="reservation-actions"><span className={`badge ${booking.status.toLowerCase()}`}>{booking.status}</span>{booking.status === "CONFIRMED" && <button className="button danger small" disabled={busyId === booking.id} onClick={() => void cancel(booking.id)}>{busyId === booking.id ? "Cancelling…" : "Cancel booking"}</button>}</div>
  </article>)}</div> : <EmptyState title="No bookings yet" copy="When you confirm a hold, your booking will appear here." href="/events" action="Find an event" />}</>
}

function ProfilePage() {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading">Loading profile…</div>
  if (!user) return <SignInPrompt title="Your SeatFlow profile" copy="Sign in to view your account details." />
  return <><PageHeading title="Your profile" copy="Account details and access." /><section className="card detail-panel profile-card"><div className="avatar">{user.full_name?.slice(0, 1).toUpperCase() || "S"}</div><h2>{user.full_name || "SeatFlow member"}</h2><p className="muted">{user.email}</p><div className="stat"><span>Account type</span><strong>{user.role}</strong></div><div className="stat"><span>Member since</span><strong>{formatDate(user.created_at)}</strong></div>{user.role === "USER" && <p className="help-text">Organizer access is assigned by the platform. Public registration cannot grant organizer privileges.</p>}</section></>
}

function CreateEventPage() {
  const { user } = useAuth(); const navigate = useNavigate()
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false)
  if (!user) return <SignInPrompt title="Create an event" copy="Sign in with an organizer account to publish an event." />
  if (!["ORGANIZER", "ADMIN"].includes(user.role)) return <section className="card empty"><h2>Organizer access required</h2><p>Only event organizers can publish events.</p><Link className="button secondary" to="/events">Back to events</Link></section>
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = new FormData(e.currentTarget); setBusy(true); setError("")
    const starts = String(form.get("starts_at") || "")
    const ends = String(form.get("ends_at") || "")
    try {
      const event = await request<EventRecord>("/api/events", { method: "POST", body: JSON.stringify({
        title: form.get("title"), description: form.get("description"), capacity: Number(form.get("capacity")),
        starts_at: starts ? new Date(starts).toISOString() : null, ends_at: ends ? new Date(ends).toISOString() : null,
      }) })
      navigate(`/events/${event.id}`)
    } catch (err) { setError((err as Error).message) }
    finally { setBusy(false) }
  }
  return <section className="card form-card wide"><PageHeading title="Publish an event" copy="Give people something worth showing up for." />{error && <Notice message={error} />}<form onSubmit={submit}>
    <div className="field"><label htmlFor="title">Event name</label><input id="title" name="title" maxLength={200} required /></div>
    <div className="field"><label htmlFor="description">Description</label><textarea id="description" name="description" /></div>
    <div className="form-columns"><div className="field"><label htmlFor="capacity">Seat capacity</label><input id="capacity" name="capacity" type="number" min="1" required /></div><div className="field"><label htmlFor="starts_at">Starts at</label><input id="starts_at" name="starts_at" type="datetime-local" /></div><div className="field"><label htmlFor="ends_at">Ends at</label><input id="ends_at" name="ends_at" type="datetime-local" /></div></div>
    <button className="button" disabled={busy}>{busy ? "Publishing…" : "Publish event"}</button>
  </form></section>
}

function NotFoundPage() { return <EmptyState title="We couldn’t find that page" copy="It may have moved, or the link may be out of date." href="/events" action="Back to events" /> }
function PageHeading({ title, copy }: { title: string; copy: string }) { return <div className="section-head page-heading"><div><h1>{title}</h1><p>{copy}</p></div></div> }
function Notice({ message, success = false }: { message: string; success?: boolean }) { return <div role="status" className={`alert${success ? " success" : ""}`}>{message}</div> }
function SignInPrompt({ title, copy }: { title: string; copy: string }) { return <div className="card empty"><h2>{title}</h2><p>{copy}</p><Link className="button" to="/login">Sign in</Link></div> }
function EmptyState({ title, copy, href, action }: { title: string; copy: string; href: string; action: string }) { return <div className="card empty"><h2>{title}</h2><p>{copy}</p><Link className="button secondary" to={href}>{action}</Link></div> }
function formatDate(value: string | null | undefined) { return value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not set" }

export default App
