import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowDownToLine,
  BedDouble,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Crown,
  FileText,
  Globe2,
  Mail,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { fetchHotelGuestProfiles, updateHotelGuestProfile } from './adminGuestsApi'
import type { HotelGuestProfile } from './adminGuestsApi'
import { useAdminReservations } from './AdminReservationsContext'
import { useHotelSession } from './HotelSessionContext'
import { extendReservationStay } from './adminReservationsApi'
import { AdminStayExtensionDialog } from './AdminStayExtensionDialog'
import {
  formatReservationDate,
  reservationBalanceDue,
  reservationCurrency,
  reservationPaidAmount,
} from './adminReservationsData'
import type { Reservation } from './adminReservationsData'
import type { Room } from './adminRoomsData'

type Guest = {
  key: string
  id: string
  name: string
  email: string
  phone: string
  tier: string
  memberSince: string
  returning: boolean
}
type GuestDraft = Pick<Guest, 'tier'>

function createGuests(profiles: HotelGuestProfile[], reservations: Reservation[]): Guest[] {
  return profiles.map((profile) => {
    const guest = {
      key: profile.id,
      id: profile.id,
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      tier: profile.tier ?? '',
      memberSince: profile.createdAt ?? '',
      returning: false,
    }
    return {
      ...guest,
      returning: reservationsForGuest(guest, reservations).length > 1,
    }
  })
}

function reservationsForGuest(guest: Pick<Guest, 'id' | 'email' | 'phone'>, reservations: Reservation[]) {
  const email = guest.email.trim().toLowerCase()
  const phone = guest.phone.replace(/\D/g, '')
  return reservations.filter((reservation) => (
    reservation.guestId === guest.id
    || Boolean(email && reservation.email.trim().toLowerCase() === email)
    || Boolean(phone && reservation.phone.replace(/\D/g, '') === phone)
  ))
}

const pageSize = 8
const guestStatus = (reservations: Reservation[]) => reservations.some((reservation) => reservation.folio === 'Checked In')
  ? 'In-House'
  : reservations.some((reservation) => reservation.folio === 'Confirmed' || reservation.folio === 'Pending Payment')
    ? 'Upcoming'
    : 'Past Guest'

function initials(name: string) {
  return name.split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase()
}

function guestStatusClass(status: string) {
  if (status === 'In-House') return 'border-amber-200 bg-amber-50 text-amber-900'
  if (status === 'Upcoming') return 'border-sky-200 bg-sky-50 text-sky-800'
  return 'border-stone-200 bg-stone-100 text-stone-600'
}

function roomDisplayName(roomId: string | undefined, inventory: Room[], assignedRoomName?: string) {
  return inventory.find((room) => room.id === roomId)?.name ?? assignedRoomName ?? (roomId ? `Room ${roomId}` : 'Room not assigned')
}

function reservationNights(checkIn: string, checkOut: string) {
  const start = Date.parse(`${checkIn}T00:00:00Z`)
  const end = Date.parse(`${checkOut}T00:00:00Z`)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0
  return Math.max(0, Math.round((end - start) / 86_400_000))
}

function formatStayDate(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

function exportGuests(guests: Guest[]) {
  const columns: (keyof Guest)[] = ['name', 'email', 'phone', 'tier', 'memberSince']
  const escapeValue = (value: string | boolean | undefined) => `"${String(value ?? '').replaceAll('"', '""')}"`
  const content = [
    columns.join(','),
    ...guests.map((guest) => columns.map((column) => escapeValue(guest[column])).join(',')),
  ].join('\r\n')
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'opzy-guest-registry.csv'
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function GuestDialog({ guest, onClose, onSave, saving, error }: {
  guest: Guest
  onClose: () => void
  onSave: (draft: GuestDraft) => void
  saving: boolean
  error: string
}) {
  const [tier, setTier] = useState(guest.tier)
  const fieldClass = 'mt-1.5 w-full border border-stone-200 bg-white px-3 py-2.5 text-[13px] text-ink outline-none focus:border-amber-800 focus:ring-2 focus:ring-amber-800/10'

  function submitGuest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSave({ tier: tier.trim() })
  }

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/50" onMouseDown={onClose}>
      <section role="dialog" aria-modal="true" aria-labelledby="guest-dialog-title" className="flex h-full w-full max-w-[440px] flex-col bg-paper shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
        <header className="flex items-start justify-between border-b border-stone-200 bg-white px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.15em] text-amber-800">GUEST DIRECTORY</p>
            <h2 id="guest-dialog-title" className="mt-1 font-display text-xl text-ink">Update Guest Profile</h2>
            <p className="mt-1 text-[12px] text-muted">Update the guest’s service tier.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close guest form" className="grid size-8 place-items-center text-muted hover:bg-stone-100"><X aria-hidden="true" className="size-4" /></button>
        </header>
        <form onSubmit={submitGuest} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            <label className="block text-[12px] font-semibold tracking-wide text-ink">GUEST TIER
              <input className={fieldClass} value={tier} onChange={(event) => setTier(event.target.value)} placeholder="Tier" />
            </label>
            {error && <p role="alert" className="border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800">{error}</p>}
          </div>
          <footer className="flex justify-end gap-2 border-t border-stone-200 bg-white p-4">
            <button type="button" onClick={onClose} className="border border-stone-300 px-4 py-2.5 text-[12px] font-semibold text-ink hover:bg-stone-50">Cancel</button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-2 bg-forest px-4 py-2.5 text-[12px] font-semibold text-white hover:bg-forest-deep disabled:opacity-60"><Check aria-hidden="true" className="size-3.5" />{saving ? 'Saving…' : 'Save Guest'}</button>
          </footer>
        </form>
      </section>
    </div>
  )
}

function GuestInspector({ guest, reservations, inventory, onEdit, onClose, onExtendStay, canManage }: {
  guest: Guest
  reservations: Reservation[]
  inventory: Room[]
  onEdit: () => void
  onClose: () => void
  onExtendStay: () => void
  canManage: boolean
}) {
  const guestReservations = reservationsForGuest(guest, reservations)
  const completedStays = guestReservations.filter((reservation) => reservation.folio === 'Checked Out')
  const cancelledStays = guestReservations.filter((reservation) => reservation.folio === 'Cancelled')
  const lifetimeRevenue = guestReservations.reduce((total, reservation) => total + reservationPaidAmount(reservation), 0)
  const nextReservation = guestReservations.find((reservation) => ['Confirmed', 'Pending Payment'].includes(reservation.folio))
  const activeReservation = guestReservations.find((reservation) => reservation.folio === 'Checked In')

  return (
    <aside className="flex max-h-[calc(100vh-118px)] min-h-0 flex-col border border-stone-200 bg-white shadow-sm xl:sticky xl:top-[84px]">
      <div className="flex items-center justify-between border-b border-stone-100 px-3 py-2.5">
        <h2 className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wide text-amber-900"><FileText aria-hidden="true" className="size-3" /> GUEST PROFILE &amp; FOLIO HISTORY</h2>
        <button type="button" onClick={onClose} aria-label="Close guest profile" className="text-muted hover:text-ink"><X aria-hidden="true" className="size-3.5" /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        <section>
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center bg-forest font-display text-base text-champagne">{initials(guest.name)}</span>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-base leading-tight text-ink">{guest.name}</h3>
            </div>
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {activeReservation && <span className="bg-amber-100 px-1.5 py-1 text-[9px] font-semibold text-amber-950">In-House · {activeReservation.room} · {roomDisplayName(activeReservation.assignedRoomId, inventory)}</span>}
            {!activeReservation && nextReservation && <span className="bg-sky-50 px-1.5 py-1 text-[9px] font-semibold text-sky-900">Upcoming Stay</span>}
            {guest.tier && <span className="inline-flex items-center gap-1 bg-amber-50 px-1.5 py-1 text-[9px] text-amber-950"><Crown aria-hidden="true" className="size-2.5" />{guest.tier} Service</span>}
          </div>
        </section>

        <section className="grid grid-cols-2 gap-x-3 gap-y-2 border border-stone-100 bg-stone-50/70 p-2.5 text-[9px]">
          <div className="min-w-0"><span className="text-muted">EMAIL ADDRESS</span><strong className="mt-0.5 block truncate font-medium text-ink">{guest.email}</strong></div>
          <div><span className="text-muted">PHONE NUMBER</span><strong className="mt-0.5 block font-medium text-ink">{guest.phone}</strong></div>
          <div><span className="text-muted">REGISTERED MEMBER SINCE</span><strong className="mt-0.5 block font-medium text-ink">{guest.memberSince ? `${formatReservationDate(guest.memberSince)} ${guest.memberSince.slice(0, 4)}` : 'Not provided'}</strong></div>
        </section>

        <section>
          <h3 className="mb-1.5 text-[10px] font-semibold tracking-wide text-muted">GUEST FOLIO STATISTICS</h3>
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { label: 'TOTAL RESERVATIONS', value: guestReservations.length },
              { label: 'COMPLETED STAYS', value: completedStays.length },
              { label: 'CANCELLED', value: cancelledStays.length },
            ].map((stat) => (
              <div key={stat.label} className="border border-stone-100 bg-paper p-2">
                <span className="block text-[9px] leading-3 text-muted">{stat.label}</span>
                <strong className="mt-1 block font-display text-base text-ink">{stat.value}</strong>
              </div>
            ))}
          </div>
          <div className={`mt-1.5 grid ${canManage ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
            {canManage && <div className="bg-forest p-2.5 text-white">
              <span className="text-[9px] tracking-wide text-white/60">LIFETIME REVENUE (NGN)</span>
              <strong className="mt-1 block font-display text-sm text-champagne">{reservationCurrency.format(lifetimeRevenue)}</strong>
              <span className="text-[9px] text-white/60">Paid guest folios</span>
            </div>}
            <div className="border border-stone-100 bg-paper p-2.5">
              <span className="text-[9px] tracking-wide text-muted">NEXT RESERVATION</span>
              {nextReservation ? (
                <>
                  <strong className="mt-1 block text-[10px] font-medium text-ink">{formatReservationDate(nextReservation.checkIn)} – {formatReservationDate(nextReservation.checkOut)}</strong>
                  <span className="mt-1 block truncate text-[9px] text-muted">{nextReservation.room} · {roomDisplayName(nextReservation.assignedRoomId, inventory)}</span>
                </>
              ) : <span className="mt-1 block text-[9px] text-muted">No upcoming stay</span>}
            </div>
          </div>
        </section>

        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <h3 className="text-[10px] font-semibold tracking-wide text-ink">RESERVATION HISTORY</h3>
            <Link to="/dashboard/reservations" className="text-[10px] text-amber-800 hover:underline">Full Folio</Link>
          </div>
          {guestReservations.length ? (
            <div className="space-y-1.5">
              {guestReservations.map((reservation) => (
                <article key={reservation.reference} className="border border-stone-100 bg-white p-2">
                  <div className="flex items-start justify-between gap-2">
                    <strong className="text-[10px] font-semibold text-ink">{reservation.reference}</strong>
                    <span className={`shrink-0 px-1.5 py-0.5 text-[9px] ${reservation.folio === 'Checked In' ? 'bg-amber-50 text-amber-900' : reservation.folio === 'Cancelled' ? 'bg-rose-50 text-rose-800' : 'bg-stone-100 text-stone-600'}`}>{reservation.folio}</span>
                  </div>
                  <p className="mt-1 text-[10px] font-medium text-ink">{reservation.room}</p>
                  <p className="mt-0.5 text-[9px] text-muted">Assigned room: {roomDisplayName(reservation.assignedRoomId, inventory, reservation.assignedRoomName)}</p>
                  <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1 text-[9px]">
                    <span className="text-muted">CHECK-IN</span>
                    <strong className="text-right font-medium text-ink">{formatStayDate(reservation.checkIn)}</strong>
                    <span className="text-muted">CHECK-OUT</span>
                    <strong className="text-right font-medium text-ink">{formatStayDate(reservation.checkOut)}</strong>
                    <span className="text-muted">LENGTH OF STAY</span>
                    <strong className="text-right font-medium text-ink">
                      {reservationNights(reservation.checkIn, reservation.checkOut)} {reservationNights(reservation.checkIn, reservation.checkOut) === 1 ? 'night' : 'nights'}
                    </strong>
                    <span className="text-muted">GUESTS</span>
                    <strong className="text-right font-medium text-ink">
                      {reservation.adults + reservation.children} total · {reservation.adults} {reservation.adults === 1 ? 'adult' : 'adults'}, {reservation.children} {reservation.children === 1 ? 'child' : 'children'}
                    </strong>
                  </div>
                  {canManage && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2 text-[9px]">
                    <span>Total {reservationCurrency.format(reservation.amount)} · Paid {reservationCurrency.format(reservationPaidAmount(reservation))}</span>
                    <span className="border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-950">Balance: {reservationCurrency.format(reservationBalanceDue(reservation))}</span>
                  </div>}
                </article>
              ))}
            </div>
          ) : <p className="border border-dashed border-stone-200 p-3 text-center text-[9px] text-muted">No reservation history yet.</p>}
        </section>
      </div>
      <footer className="grid grid-cols-2 gap-1.5 border-t border-stone-100 bg-paper p-2.5">
        {canManage && <button type="button" onClick={onEdit} className="inline-flex items-center justify-center gap-1.5 bg-amber-900 px-2 py-2.5 text-[9px] font-semibold text-white hover:bg-amber-950"><Pencil aria-hidden="true" className="size-3" /> Edit Guest Profile</button>}
        {activeReservation ? (
          <button type="button" onClick={onExtendStay} className="inline-flex items-center justify-center gap-1.5 border border-stone-300 bg-white px-2 py-2.5 text-[9px] font-semibold text-ink hover:bg-stone-50"><CalendarDays aria-hidden="true" className="size-3" /> Extend Stay</button>
        ) : nextReservation ? (
          <Link to="/dashboard/reservations" className="inline-flex items-center justify-center gap-1.5 border border-stone-300 bg-white px-2 py-2.5 text-[9px] font-semibold text-ink hover:bg-stone-50"><CalendarDays aria-hidden="true" className="size-3" /> View Reservation</Link>
        ) : canManage ? (
          <Link to="/dashboard/reservations" className="inline-flex items-center justify-center gap-1.5 border border-stone-300 bg-white px-2 py-2.5 text-[9px] font-semibold text-ink hover:bg-stone-50"><CalendarDays aria-hidden="true" className="size-3" /> Create Reservation</Link>
        ) : null}
      </footer>
    </aside>
  )
}

export function AdminGuests() {
  const { rooms, reservations, setReservations } = useAdminReservations()
  const { managerRole } = useHotelSession()
  const canManage = managerRole.toLowerCase() === 'manager'
  const [hotelId] = useState(() => sessionStorage.getItem('selectedHotelId') ?? '')
  const [profiles, setProfiles] = useState<HotelGuestProfile[]>([])
  const [guestsLoading, setGuestsLoading] = useState(Boolean(hotelId))
  const [guestsError, setGuestsError] = useState('')
  const [guestSaving, setGuestSaving] = useState(false)
  const [guestSaveError, setGuestSaveError] = useState('')
  const [extensionSaving, setExtensionSaving] = useState(false)
  const [extensionError, setExtensionError] = useState('')
  const [currentMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [selectedId, setSelectedId] = useState('')
  const [query, setQuery] = useState('')
  const [tierFilter, setTierFilter] = useState('All Guest Types')
  const [dateFilter, setDateFilter] = useState('All Dates')
  const [statusFilter, setStatusFilter] = useState('All Statuses')
  const [page, setPage] = useState(1)
  const [dialog, setDialog] = useState<'add' | 'edit' | 'extend' | null>(null)

  useEffect(() => {
    if (!hotelId) return

    let cancelled = false
    void fetchHotelGuestProfiles(hotelId)
      .then((loadedProfiles) => {
        if (cancelled) return
        setProfiles(loadedProfiles)
        setSelectedId(loadedProfiles[0]?.id ?? '')
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setGuestsError(error instanceof Error ? error.message : 'Could not load hotel guests.')
        }
      })
      .finally(() => { if (!cancelled) setGuestsLoading(false) })

    return () => { cancelled = true }
  }, [hotelId])

  const guestLoadError = !hotelId ? 'Select a hotel to load its guests.' : guestsError
  const registeredGuests = useMemo(() => createGuests(profiles, reservations), [profiles, reservations])
  const tierOptions = Array.from(new Set(registeredGuests.map((guest) => guest.tier).filter(Boolean))).sort()
  const selectedGuest = registeredGuests.find((guest) => guest.key === selectedId)
  const selectedInHouseReservation = selectedGuest
    ? reservationsForGuest(selectedGuest, reservations).find((reservation) => reservation.folio === 'Checked In')
    : undefined
  const returningCount = registeredGuests.filter((guest) => guest.returning).length
  const inHouseCount = registeredGuests.filter((guest) => guestStatus(reservationsForGuest(guest, reservations)) === 'In-House').length
  const newThisMonth = registeredGuests.filter((guest) => guest.memberSince.slice(0, 7) === currentMonth).length

  const filteredGuests = useMemo(() => registeredGuests.filter((guest) => {
    const relatedReservations = reservationsForGuest(guest, reservations)
    const status = guestStatus(relatedReservations)
    const searchValue = `${guest.name} ${guest.email} ${guest.phone}`.toLowerCase()
    return (!query.trim() || searchValue.includes(query.trim().toLowerCase()))
      && (tierFilter === 'All Guest Types' || guest.tier === tierFilter)
      && (dateFilter === 'All Dates' || guest.memberSince.slice(0, 7) === currentMonth)
      && (statusFilter === 'All Statuses' || status === statusFilter)
  }), [currentMonth, dateFilter, registeredGuests, query, reservations, statusFilter, tierFilter])

  const totalPages = Math.max(1, Math.ceil(filteredGuests.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const visibleGuests = filteredGuests.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  function updateFilter(setter: (value: string) => void, value: string) {
    setter(value)
    setPage(1)
  }

  async function saveGuest(draft: GuestDraft) {
    if (!selectedGuest || !hotelId) return
    const changes: { membershipTier?: string } = {}
    if (draft.tier !== selectedGuest.tier) changes.membershipTier = draft.tier
    if (!Object.keys(changes).length) {
      setDialog(null)
      return
    }

    setGuestSaving(true)
    setGuestSaveError('')
    try {
      await updateHotelGuestProfile(hotelId, selectedGuest.id, changes)
      setProfiles((current) => current.map((profile) => profile.id === selectedGuest.id
        ? { ...profile, tier: draft.tier }
        : profile))
      setDialog(null)
    } catch (error: unknown) {
      setGuestSaveError(error instanceof Error ? error.message : 'Could not update the guest profile.')
    } finally {
      setGuestSaving(false)
    }
  }

  async function saveStayExtension(checkOut: string) {
    if (!hotelId || !selectedInHouseReservation?.id) {
      setExtensionError('Could not extend the stay because the hotel or reservation ID is missing.')
      return
    }

    setExtensionSaving(true)
    setExtensionError('')
    try {
      const updatedReservation = await extendReservationStay(hotelId, selectedInHouseReservation.id, checkOut)
      setReservations((current) => current.map((reservation) => (
        reservation.id === updatedReservation.id ? updatedReservation : reservation
      )))
      setDialog(null)
    } catch (error: unknown) {
      setExtensionError(error instanceof Error ? error.message : 'Could not extend this stay.')
    } finally {
      setExtensionSaving(false)
    }
  }

  function clearFilters() {
    setQuery('')
    setTierFilter('All Guest Types')
    setDateFilter('All Dates')
    setStatusFilter('All Statuses')
    setPage(1)
  }

  const selectClass = 'h-9 min-w-0 appearance-none border border-stone-200 bg-stone-50 px-2 pr-7 text-[10px] text-ink outline-none focus:border-amber-800'

  return (
    <section className="mx-auto max-w-[1600px]">
      <header className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.17em] text-amber-800">GUEST DIRECTORY &amp; CRM</p>
          <h1 className="mt-1 font-display text-2xl text-ink sm:text-3xl">Guests Management</h1>
          <p className="mt-1 max-w-2xl text-[12px] text-muted sm:text-[13px]">View guest profiles, manage guest information, and monitor reservation history across Victoria Island wings.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManage && <button type="button" onClick={() => exportGuests(filteredGuests)} className="inline-flex items-center justify-center gap-2 border border-stone-300 bg-white px-3 py-2.5 text-[11px] font-semibold text-ink hover:bg-stone-50"><ArrowDownToLine aria-hidden="true" className="size-3.5" /> Export Guest Registry (.CSV)</button>}
        </div>
      </header>

      {guestLoadError && <p role="alert" className="mb-4 border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800">{guestLoadError}</p>}

      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'TOTAL GUESTS', value: guestsLoading ? '…' : registeredGuests.length.toLocaleString(), note: 'Unique guests with hotel reservations', icon: UsersRound },
          { label: 'RETURNING GUESTS', value: guestsLoading ? '…' : returningCount.toLocaleString(), note: `${registeredGuests.length ? Math.round(returningCount / registeredGuests.length * 100) : 0}% have multiple reservations`, icon: RefreshCw },
          { label: 'NEW GUESTS THIS MONTH', value: guestsLoading ? '…' : newThisMonth.toLocaleString(), note: 'Based on guest profile registration date', icon: UserRound },
          { label: 'CURRENTLY STAYING', value: guestsLoading ? '…' : inHouseCount.toLocaleString(), note: 'Guests with checked-in reservations', icon: BedDouble },
        ].map(({ label, value, note, icon: Icon }) => (
          <article key={label} className="border border-stone-200/80 bg-white p-3.5 shadow-sm sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold tracking-[0.12em] text-muted">{label}</span>
              <span className="grid size-8 place-items-center bg-paper text-forest"><Icon aria-hidden="true" className="size-4" /></span>
            </div>
            <strong className="mt-1 block font-display text-2xl text-ink">{value}</strong>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted">{note}</p>
          </article>
        ))}
      </div>

      <section className="mb-4 border border-stone-200 bg-white p-3 shadow-sm">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(190px,1.3fr)_repeat(3,minmax(120px,.8fr))_auto]">
          <label className="flex h-9 min-w-0 items-center gap-2 border border-stone-200 bg-stone-50 px-2">
            <Search aria-hidden="true" className="size-3.5 shrink-0 text-muted" />
            <span className="sr-only">Search guests</span>
            <input value={query} onChange={(event) => updateFilter(setQuery, event.target.value)} placeholder="Search guest, email or phone..." className="min-w-0 flex-1 bg-transparent text-[11px] outline-none placeholder:text-muted/70" />
          </label>
          <SelectFilter label="Guest type" value={tierFilter} options={['All Guest Types', ...tierOptions]} onChange={(value) => updateFilter(setTierFilter, value)} className={selectClass} />
          <SelectFilter label="Registration date" value={dateFilter} options={['All Dates', 'This Month']} onChange={(value) => updateFilter(setDateFilter, value)} className={selectClass} />
          <SelectFilter label="Guest status" value={statusFilter} options={['All Statuses', 'In-House', 'Upcoming', 'Past Guest']} onChange={(value) => updateFilter(setStatusFilter, value)} className={selectClass} />
          <button type="button" onClick={clearFilters} className="inline-flex h-9 items-center justify-center gap-1 border border-stone-200 px-2 text-[10px] text-muted hover:bg-stone-50 hover:text-ink"><X aria-hidden="true" className="size-3" /> Clear Filters</button>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[9px] text-muted">
          <span className="inline-flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-amber-800" />{guestsLoading ? 'Loading guests from the database…' : `Showing ${filteredGuests.length ? (currentPage - 1) * pageSize + 1 : 0}–${Math.min(currentPage * pageSize, filteredGuests.length)} of ${filteredGuests.length} guests`}</span>
          <span className="inline-flex items-center gap-1"><Clock3 aria-hidden="true" className="size-3" /> Guests loaded from hotel reservation records</span>
        </div>
      </section>

      <div className={`grid items-start gap-4 ${selectedGuest ? 'xl:grid-cols-[minmax(0,1.45fr)_minmax(285px,.9fr)]' : 'grid-cols-1'}`}>
        <section className="min-w-0 overflow-hidden border border-stone-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] table-fixed border-collapse text-left">
              <thead className="bg-stone-100 text-[11px] font-semibold tracking-wide text-stone-600">
                <tr>
                  <th className="w-[45%] px-3 py-2.5">GUEST NAME</th>
                  <th className="w-[55%] px-3 py-2.5">CONTACT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {guestsLoading && <tr><td colSpan={2} className="px-4 py-12 text-center text-[11px] text-muted">Loading guests from the database…</td></tr>}
                {!guestsLoading && guestLoadError && <tr><td colSpan={2} className="px-4 py-12 text-center text-[11px] text-rose-800">Guest data could not be loaded.</td></tr>}
                {!guestsLoading && !guestLoadError && visibleGuests.map((guest) => {
                  const relatedReservations = reservationsForGuest(guest, reservations)
                  const status = guestStatus(relatedReservations)
                  const active = selectedId === guest.key
                  const currentStay = relatedReservations.find((reservation) => reservation.folio === 'Checked In')
                    ?? relatedReservations.find((reservation) => ['Confirmed', 'Pending Payment'].includes(reservation.folio))
                  return (
                    <tr key={guest.key} onClick={() => setSelectedId(guest.key)} className={`cursor-pointer transition-colors hover:bg-amber-50/40 ${active ? 'bg-amber-50/50' : 'bg-white'}`}>
                      <td className={`border-l-2 px-3 py-2.5 align-top ${active ? 'border-amber-800' : 'border-transparent'}`}>
                        <span className="flex items-center gap-2">
                          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-stone-100 text-[10px] font-semibold text-forest">{initials(guest.name)}</span>
                          <span className="min-w-0">
                            <strong className="block text-[12px] font-medium leading-tight text-ink">{guest.name}</strong>
                            {guest.tier && <small className="mt-0.5 block truncate text-[10px] text-muted">{guest.tier}</small>}
                            {currentStay && <small className="mt-0.5 block truncate text-[10px] text-muted">{roomDisplayName(currentStay.assignedRoomId, rooms, currentStay.assignedRoomName)}</small>}
                            <span className={`mt-1 block w-fit border px-1.5 py-0.5 text-[9px] ${guestStatusClass(status)}`}>{status}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-2.5 align-top text-[11px] text-muted">
                        <span className="flex min-w-0 items-center gap-1"><Mail aria-hidden="true" className="size-2.5 shrink-0 text-amber-800" /><span className="truncate">{guest.email}</span></span>
                        <span className="mt-1 flex items-center gap-1"><Phone aria-hidden="true" className="size-2.5 shrink-0 text-muted" />{guest.phone}</span>
                      </td>
                    </tr>
                  )
                })}
                {!guestsLoading && !guestLoadError && visibleGuests.length === 0 && (
                  <tr><td colSpan={2} className="px-4 py-12 text-center">
                    <UsersRound aria-hidden="true" className="mx-auto size-6 text-muted" />
                    <p className="mt-2 font-display text-lg text-ink">No guests found</p>
                    <p className="mt-1 text-[11px] text-muted">Try adjusting your filters.</p>
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
          <footer className="flex flex-col gap-2 border-t border-stone-200 bg-white px-3 py-2.5 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
            <span>Showing {filteredGuests.length ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, filteredGuests.length)} of {filteredGuests.length} guests</span>
            <div className="flex items-center gap-1.5">
              <span className="mr-1">Rows per page: {pageSize}</span>
              <button type="button" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))} aria-label="Previous page" className="grid size-7 place-items-center border border-stone-200 disabled:opacity-40"><ChevronLeft aria-hidden="true" className="size-3.5" /></button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
                <button type="button" key={pageNumber} aria-current={currentPage === pageNumber ? 'page' : undefined} onClick={() => setPage(pageNumber)} className={`grid size-7 place-items-center border text-[10px] ${currentPage === pageNumber ? 'border-forest bg-forest font-semibold text-white' : 'border-stone-200 hover:bg-stone-50'}`}>{pageNumber}</button>
              ))}
              <button type="button" disabled={currentPage === totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))} aria-label="Next page" className="grid size-7 place-items-center border border-stone-200 disabled:opacity-40"><ChevronRight aria-hidden="true" className="size-3.5" /></button>
            </div>
          </footer>
        </section>
        {selectedGuest && <GuestInspector guest={selectedGuest} reservations={reservations} inventory={rooms} onEdit={() => { setGuestSaveError(''); setDialog('edit') }} onExtendStay={() => { setExtensionError(''); setDialog('extend') }} onClose={() => setSelectedId('')} canManage={canManage} />}
      </div>

      <footer className="mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-stone-200 py-3 text-[9px] text-muted">
        <span className="text-forest">✥ OPZY Luxury Hotel &amp; Suites — Lagos Operations</span>
        <span aria-hidden="true">|</span>
        <span>Victoria Island, Lagos, Nigeria</span>
        <span className="ml-auto hidden items-center gap-1 font-mono sm:inline-flex"><Globe2 aria-hidden="true" className="size-3" /> SYSTEM SECURE · ENCRYPTED AUDIT FOLIO V4.1</span>
      </footer>

      {canManage && dialog === 'edit' && selectedGuest && (
        <GuestDialog
          guest={selectedGuest}
          onClose={() => setDialog(null)}
          onSave={saveGuest}
          saving={guestSaving}
          error={guestSaveError}
        />
      )}
      {dialog === 'extend' && selectedInHouseReservation && (
        <AdminStayExtensionDialog reservation={selectedInHouseReservation} onClose={() => setDialog(null)} onSave={(checkOut) => { void saveStayExtension(checkOut) }} saving={extensionSaving} error={extensionError} />
      )}
    </section>
  )
}

function SelectFilter({ label, value, options, onChange, className }: {
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
  className: string
}) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select className={`${className} w-full`} value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option}>{option}</option>)}
      </select>
      <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-3 size-3 text-muted" />
    </label>
  )
}
