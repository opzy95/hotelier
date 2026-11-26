import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Building2, MapPin, Phone } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, publicApiRequest } from '../api'
import type { PublicHotel, PublicHotelsResponse } from '../api'
import { publicBookingPath, publicHotelDetailsPath, publicHotelsPath } from '../routes/publicBooking'
import SEO from './SEO'

function getPublicHotelError(error: unknown) {
  if (error instanceof ApiError && error.status === 404 && error.code === 'hotel_not_found') {
    return 'This hotel is not available for public bookings.'
  }
  if (error instanceof Error) return error.message
  return 'The hotel information could not be loaded. Please try again.'
}

function getHotelLocation(hotel: PublicHotelsResponse['hotels'][number]) {
  const parts = [hotel.address?.city, hotel.address?.region, hotel.address?.country]
    .filter((part): part is string => Boolean(part?.trim()))

  return parts.filter((part, index) => (
    parts.findIndex((candidate) => candidate.trim().toLowerCase() === part.trim().toLowerCase()) === index
  )).join(', ')
}

function HotelAddress({ hotel }: { hotel: PublicHotel }) {
  const addressParts = [
    hotel.address.line1,
    hotel.address.line2,
    hotel.address.city,
    hotel.address.region,
    hotel.address.postalCode,
    hotel.address.country,
  ].filter(Boolean)
  const address = addressParts.filter((part, index) => (
    addressParts.findIndex((candidate) => candidate.trim().toLowerCase() === part.trim().toLowerCase()) === index
  )).join(', ')

  return (
    <div className="space-y-2 text-sm text-white/80">
      {address && <p className="flex items-start gap-2"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-champagne" />{address}</p>}
      {hotel.phone && <p className="flex items-center gap-2"><Phone aria-hidden="true" className="h-4 w-4 shrink-0 text-champagne" /><a href={`tel:${hotel.phone}`} className="hover:text-white">{hotel.phone}</a></p>}
    </div>
  )
}

function hotelLocationQuery(hotel: PublicHotel) {
  const parts = [
    hotel.address.line1,
    hotel.address.line2,
    hotel.address.city,
    hotel.address.region,
    hotel.address.postalCode,
    hotel.address.country,
  ].filter(Boolean)
  const uniqueParts = parts.filter((part, index) => (
    parts.findIndex((candidate) => candidate.trim().toLowerCase() === part.trim().toLowerCase()) === index
  ))
  return uniqueParts.join(', ') || hotel.name
}

export function PublicHotelsPage() {
  const [searchParams] = useSearchParams()
  const [hotels, setHotels] = useState<PublicHotelsResponse['hotels'] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    publicApiRequest<PublicHotelsResponse>('/public/hotels', { signal: controller.signal })
      .then(({ hotels: result }) => setHotels(result))
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(getPublicHotelError(requestError))
      })

    return () => controller.abort()
  }, [])

  return (
    <section className="min-h-[60vh] bg-paper px-5 py-12 sm:px-8 lg:px-10">
      <div className="mx-auto max-w-[1050px]">
        <header className="mb-8 text-center">
          <p className="text-[9px] font-medium tracking-[0.14em] text-[#94713a]">PUBLIC HOTEL DIRECTORY</p>
          <h1 className="mt-2 font-display text-3xl text-ink sm:text-4xl">Choose your hotel</h1>
          <p className="mt-2 text-sm text-muted">Compare hotel locations, then select one to view details and start a reservation.</p>
        </header>

        {error ? (
          <p role="alert" className="border border-red-200 bg-red-50 p-4 text-center text-sm text-red-800">{error}</p>
        ) : hotels === null ? (
          <p role="status" className="py-12 text-center text-sm text-muted">Loading active hotels…</p>
        ) : hotels.length === 0 ? (
          <p role="status" className="border border-[#e9e6df] bg-white p-6 text-center text-sm text-muted">There are no active hotels available for public booking right now.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {hotels.map((hotel) => {
              const location = getHotelLocation(hotel)
              return (
                <li key={hotel.slug}>
                  <Link
                    to={publicHotelDetailsPath(hotel.slug, searchParams)}
                    className="group flex min-h-32 items-center justify-between gap-4 border border-[#e9e6df] bg-white p-5 transition-colors hover:border-[#94713a]"
                  >
                    <span className="flex min-w-0 items-center gap-4">
                      <span className="grid h-12 w-12 shrink-0 place-items-center bg-[#f3f1eb] text-[#94713a]"><Building2 aria-hidden="true" className="h-5 w-5" /></span>
                      <span className="min-w-0">
                        <strong className="block truncate font-display text-xl text-ink">{hotel.name}</strong>
                        {location && <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-muted"><MapPin aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#94713a]" /><span className="truncate">{location}</span></span>}
                        <span className="mt-1 block text-xs text-muted">View hotel details</span>
                      </span>
                    </span>
                    <ArrowRight aria-hidden="true" className="h-5 w-5 shrink-0 text-[#94713a] transition-transform group-hover:translate-x-1" />
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

export function PublicHotelDetailsRoute() {
  const { hotelSlug = '' } = useParams()
  return <PublicHotelDetailsPage key={hotelSlug} hotelSlug={hotelSlug} />
}

function PublicHotelDetailsPage({ hotelSlug }: { hotelSlug: string }) {
  const [searchParams] = useSearchParams()
  const [hotel, setHotel] = useState<PublicHotel | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    publicApiRequest<{ hotel: PublicHotel }>(`/public/hotels/${encodeURIComponent(hotelSlug)}`, { signal: controller.signal })
      .then(({ hotel: result }) => setHotel(result))
      .catch((requestError: unknown) => {
        if (!controller.signal.aborted) setError(getPublicHotelError(requestError))
      })

    return () => controller.abort()
  }, [hotelSlug])

  if (error) {
    return (
      <>
        <SEO
          title="Hotel Unavailable | Opzy Hospitality"
          description="This hotel is not available for public booking."
          path={`/hotels/${encodeURIComponent(hotelSlug)}`}
          noindex
        />
        <section className="grid min-h-[55vh] place-items-center bg-paper px-5">
          <div role="alert" className="max-w-xl border border-stone-200 bg-white p-6 text-center">
            <h1 className="font-display text-2xl text-ink">Hotel unavailable</h1>
            <p className="mt-2 text-sm text-muted">{error}</p>
            <Link to={publicHotelsPath(searchParams)} className="mt-5 inline-flex min-h-10 items-center gap-2 bg-forest px-4 text-xs font-medium text-white hover:bg-forest-deep"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Choose another hotel</Link>
          </div>
        </section>
      </>
    )
  }

  if (!hotel) {
    return <section className="grid min-h-[55vh] place-items-center bg-paper px-5 text-sm text-muted" role="status">Loading hotel details…</section>
  }

  return (
    <>
      <SEO
        title={`${hotel.name} | Hotel Details and Booking`}
        description={`Explore ${hotel.name}${hotel.address.city ? ` in ${hotel.address.city}` : ''}: view hotel details and check live room availability and pricing.`}
        path={`/hotels/${encodeURIComponent(hotel.slug)}`}
        image={hotel.coverImageUrl ?? undefined}
      />
      <section className="min-h-[60vh] bg-paper px-5 py-10 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-[1000px]">
          <Link to={publicHotelsPath(searchParams)} className="inline-flex min-h-9 items-center gap-2 text-xs text-muted hover:text-ink"><ArrowLeft aria-hidden="true" className="h-4 w-4" />All hotels</Link>
          <article className="mt-5 overflow-hidden border border-[#e9e6df] bg-white shadow-sm">
            <div className="relative isolate flex min-h-[330px] items-end overflow-hidden bg-forest px-6 py-8 text-white sm:min-h-[410px] sm:px-9 sm:py-10">
              {hotel.coverImageUrl && <img src={hotel.coverImageUrl} alt={`${hotel.name} exterior`} className="absolute inset-0 -z-20 size-full object-cover" />}
              <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-[#071710]/95 via-[#071710]/60 to-[#071710]/10" />
              <div className="max-w-3xl">
                <p className="text-[9px] font-semibold tracking-[0.16em] text-champagne">{hotel.type.toUpperCase()}</p>
                <h1 className="mt-3 font-display text-3xl leading-tight sm:text-5xl">{hotel.name}</h1>
                <div className="mt-4"><HotelAddress hotel={hotel} /></div>
                {!hotel.coverImageUrl && <p className="mt-4 text-xs text-white/60">Hotel photos coming soon</p>}
              </div>
            </div>
            <div className={`grid gap-6 p-5 sm:p-8 ${hotel.secondaryImageUrl ? 'lg:grid-cols-[0.9fr_1.1fr] lg:items-center' : 'sm:grid-cols-[1fr_auto] sm:items-center'}`}>
              {hotel.secondaryImageUrl && <img src={hotel.secondaryImageUrl} alt={`Additional view of ${hotel.name}`} className="aspect-[4/3] w-full object-cover" />}
              <div className="min-w-0">
                <h2 className="font-display text-xl text-ink">Plan your stay</h2>
                <p className="mt-2 max-w-xl text-sm leading-6 text-muted">Check live room availability and pricing for your dates. Your selected hotel will be used throughout the booking process.</p>
                <p className="mt-3 text-xs text-muted">Check-in {hotel.settings.checkInTime} · Check-out {hotel.settings.checkOutTime}</p>
                {hotel.secondaryImageUrl && <Link to={publicBookingPath(hotel.slug, searchParams)} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 bg-forest px-6 text-xs font-semibold tracking-wide text-white transition-colors hover:bg-forest-deep">
                  BOOK A ROOM <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>}
              </div>
              {!hotel.secondaryImageUrl && <Link to={publicBookingPath(hotel.slug, searchParams)} className="inline-flex min-h-11 items-center justify-center gap-2 bg-forest px-6 text-xs font-semibold tracking-wide text-white transition-colors hover:bg-forest-deep">
                BOOK A ROOM <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>}
            </div>
          </article>
          <section className="mt-6 grid gap-4 border border-[#e9e6df] bg-white p-4 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
            <div>
              <p className="text-[9px] font-semibold tracking-[0.14em] text-amber-800">FIND THE HOTEL</p>
              <h2 className="mt-1 font-display text-xl text-ink">Location &amp; directions</h2>
              <p className="mt-1 text-xs text-muted">{hotelLocationQuery(hotel)}</p>
            </div>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(hotelLocationQuery(hotel))}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center justify-center gap-2 border border-forest px-4 text-xs font-semibold text-forest transition-colors hover:bg-forest hover:text-white"
            >
              GET DIRECTIONS <MapPin aria-hidden="true" className="size-4" />
            </a>
            <iframe
              title={`Map showing ${hotel.name}`}
              src={`https://maps.google.com/maps?q=${encodeURIComponent(hotelLocationQuery(hotel))}&output=embed`}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="h-64 w-full border-0 sm:col-span-2"
            />
          </section>
        </div>
      </section>
    </>
  )
}
