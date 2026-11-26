const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '')
let accessToken: string | null = null
let refreshRequest: Promise<string> | null = null

export function setAccessToken(token: string) {
  accessToken = token
}

export function clearAccessToken() {
  accessToken = null
}

function expireAccessToken() {
  clearAccessToken()
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('auth:expired'))
}

export class ApiError extends Error {
  readonly status: number
  readonly code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

function getErrorCode(payload: unknown) {
  if (typeof payload !== 'object' || payload === null) return undefined

  if ('error' in payload) {
    const { error } = payload
    if (typeof error === 'string') return error
    if (typeof error === 'object' && error && 'code' in error && typeof error.code === 'string') return error.code
  }

  if ('code' in payload && typeof payload.code === 'string') return payload.code

  return undefined
}

function getErrorMessageFromPayload(payload: unknown) {
  if (typeof payload !== 'object' || payload === null) return undefined

  if ('message' in payload && typeof payload.message === 'string' && payload.message.trim().length > 0) return payload.message

  if ('details' in payload && Array.isArray(payload.details)) {
    const details = payload.details.flatMap((detail) => {
      if (typeof detail !== 'object' || detail === null) return []
      const path = 'path' in detail && typeof detail.path === 'string' ? detail.path : ''
      const message = 'message' in detail && typeof detail.message === 'string' ? detail.message : ''
      return message ? [path ? `${path}: ${message}` : message] : []
    })
    if (details.length) return details.join('; ')
  }

  if ('error' in payload) {
    const { error } = payload
    if (typeof error === 'string' && error.trim().length > 0) return error
    if (typeof error === 'object' && error && 'message' in error && typeof error.message === 'string' && error.message.trim().length > 0) return error.message
  }

  return undefined
}

function normalizeErrorText(value: string) {
  const withoutHtml = value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  if (!withoutHtml) return undefined
  return withoutHtml.length > 180 ? `${withoutHtml.slice(0, 177).trim()}...` : withoutHtml
}

function getErrorMessage(status: number, code?: string, payload?: unknown, rawText?: string) {
  if (code === 'invalid_credentials') return 'The email or password is incorrect.'
  if (code === 'email_not_verified') return 'Please verify your email address before signing in.'
  if (code === 'account_already_exists') return 'An account with this email already exists.'
  if (code === 'invalid_or_expired_token') return 'This verification link is invalid or has expired. Request a new email and try again.'
  if (code === 'invalid_or_expired_invitation') return 'This invitation is invalid, expired, or has already been used. Ask your manager to send a new one.'
  if (code === 'verification_email_delivery_failed') return 'Your account was created, but the verification email could not be sent. Please request a new email.'
  if (code === 'invitation_email_delivery_failed') return 'The invitation could not be emailed. Please try again or contact your hotel administrator.'
  if (code === 'staff_invitation_already_exists') return 'An invitation for this email is already pending.'
  if (code === 'subscription_selection_locked') return 'A plan has already been selected for this hotel.'
  if (code === 'plan_not_found' || code === 'invalid_plan') return 'That plan is unavailable. Please choose another plan.'
  if (code === 'authentication_required' || code === 'invalid_token') return 'Your session has expired. Please sign in again.'
  if (code === 'platform_operator_required') return 'This account does not have platform administrator access.'
  if (code === 'subscription_not_active') return 'This hotel cannot be activated until its subscription is active.'

  const payloadMessage = getErrorMessageFromPayload(payload)
  if (payloadMessage) return payloadMessage

  const textMessage = rawText ? normalizeErrorText(rawText) : undefined
  if (textMessage) return textMessage

  if (status === 429) return 'Too many attempts. Please wait a while and try again.'
  if (status >= 500) return 'The server encountered an error. Please try again later.'
  return code ? `The request could not be completed (${code}).` : `The request failed (HTTP ${status}).`
}

async function sendRequest(path: string, init: RequestInit, token: string | null) {
  const headers = new Headers(init.headers)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  try {
    return await fetch(`${API_BASE_URL}${path}`, { ...init, headers, credentials: 'include', cache: 'no-store' })
  } catch {
    throw new Error(`Could not reach the hotel API at ${API_BASE_URL}. Make sure the backend is running.`)
  }
}

async function readResponse(response: Response) {
  const responseText = await response.text()
  let payload: unknown
  let unreadable = false
  if (responseText) {
    try {
      payload = JSON.parse(responseText)
    } catch {
      unreadable = true
    }
  }
  return { payload, responseText, unreadable }
}

async function refreshAccessToken() {
  if (!refreshRequest) {
    refreshRequest = (async () => {
      let response: Response
      try {
        response = await fetch(`${API_BASE_URL}/auth/refresh`, { method: 'POST', credentials: 'include', cache: 'no-store' })
      } catch {
        throw new Error(`Could not reach the hotel API at ${API_BASE_URL}. Make sure the backend is running.`)
      }

      const { payload, responseText, unreadable } = await readResponse(response)
      if (response.status === 401) {
        expireAccessToken()
        throw new ApiError(getErrorMessage(401, getErrorCode(payload), payload, responseText), 401, getErrorCode(payload))
      }
      if (!response.ok) {
        const code = getErrorCode(payload)
        throw new ApiError(getErrorMessage(response.status, code, payload, responseText), response.status, code)
      }
      if (unreadable || typeof payload !== 'object' || payload === null || !('token' in payload) || typeof payload.token !== 'string' || !payload.token) {
        throw new Error('The hotel API returned an invalid refresh response.')
      }

      setAccessToken(payload.token)
      return payload.token
    })().finally(() => { refreshRequest = null })
  }
  return refreshRequest
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isLoginRequest = path.split('?')[0] === '/auth/login'
  const tokenForRequest = isLoginRequest ? null : accessToken
  let response = await sendRequest(path, init, tokenForRequest)
  let result = await readResponse(response)

  if ((response.status === 401 || getErrorCode(result.payload) === 'authentication_required') && !isLoginRequest) {
    const refreshedToken = accessToken && accessToken !== tokenForRequest
      ? accessToken
      : await refreshAccessToken()
    response = await sendRequest(path, init, refreshedToken)
    result = await readResponse(response)
    if (response.status === 401) expireAccessToken()
  }

  const { payload, responseText, unreadable } = result

  if (!response.ok) {
    const code = getErrorCode(payload)
    throw new ApiError(getErrorMessage(response.status, code, payload, responseText), response.status, code)
  }
  if (unreadable) throw new Error('The hotel API returned an unreadable response.')

  return payload as T
}

export async function publicApiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.delete('Authorization')
  const response = await sendRequest(path, { ...init, headers }, null)
  const { payload, responseText, unreadable } = await readResponse(response)

  if (!response.ok) {
    const code = getErrorCode(payload)
    throw new ApiError(getErrorMessage(response.status, code, payload, responseText), response.status, code)
  }
  if (unreadable) throw new Error('The hotel API returned an unreadable response.')

  return payload as T
}

export type PublicHotel = {
  name: string
  slug: string
  phone: string
  coverImageUrl: string | null
  secondaryImageUrl: string | null
  bankDetails?: HotelBankDetails | null
  address: {
    line1: string
    line2: string
    city: string
    region: string
    postalCode: string
    country: string
  }
  type: string
  settings: {
    timezone: string
    locale: string | null
    currency: string
    checkInTime: string
    checkOutTime: string
  }
}

export type HotelBankDetails = {
  bankName: string
  bankAccountNumber: string
  accountName: string
}

export type HotelSettings = {
  timezone: string
  locale: string
  currency: string
  checkInTime: string
  checkOutTime: string
  bankDetails: HotelBankDetails
}

export type HotelSettingsResponse = {
  settings: Partial<HotelSettings>
}

export type PublicHotelsResponse = {
  hotels: Array<Pick<PublicHotel, 'name' | 'slug'> & {
    address?: Partial<Pick<PublicHotel['address'], 'city' | 'region' | 'country'>>
  }>
}

export type PublicRoomPricing = {
  nights: number
  rateMinorPerNight: number
  subtotalMinor: number
  feesMinor: number
  fees: Array<{ name?: string; amountMinor?: number }>
  totalMinor: number
  currency: string
}

export type PublicRoomType = {
  id: string
  name: string
  description: string
  sizeSqm: number
  maxGuests: number
  bedSetup: Array<{ type: string; count: number }>
  amenities: string[]
  photos: Array<{ secureUrl: string }>
  availableRoomCount: number
  pricing: PublicRoomPricing
}

export type PublicAvailabilityResponse = {
  hotel: PublicHotel
  stay: {
    checkIn: string
    checkOut: string
    nights: number
  }
  guests: {
    adults: number
    children: number
  }
  roomTypes: PublicRoomType[]
}

export type PublicReservation = {
  reference: string
  status: string
  paymentStatus: string
  pricing: PublicRoomPricing
  room?: string | {
    roomNumber?: string
    number?: string
    code?: string
    name?: string
  }
  assignedRoom?: string | {
    roomNumber?: string
    number?: string
    code?: string
    name?: string
  }
  roomNumber?: string
}

export type PublicReservationLookup = {
  reference: string
  status?: string
  paymentStatus?: string
  pricing?: PublicRoomPricing
  checkIn?: string
  checkOut?: string
  adults?: number
  children?: number
  guestName?: string
  guestEmail?: string
  guestPhone?: string
  hotel?: { name?: string; slug?: string }
  roomType?: { name?: string }
  room?: PublicReservation['room']
  assignedRoom?: PublicReservation['assignedRoom']
  roomNumber?: string
}

export type PublicReservationLookupResponse =
  | { reservation: PublicReservationLookup }
  | PublicReservationLookup

export type CreatePublicReservationRequest = {
  hotelSlug: string
  roomTypeId: string
  checkIn: string
  checkOut: string
  adults: number
  children: number
  guestName: string
  guestEmail: string
  guestPhone: string
}

export type CreatePublicReservationResponse = {
  reservation: PublicReservation
}

export type PlatformUser = {
  id: string
  name: string
  email: string
}

export type PlatformLoginResponse = {
  token: string
  user: PlatformUser
}

export type PlatformProfileResponse = {
  user: PlatformUser
  isPlatformOperator: boolean
  memberships: HotelMembership[]
}

export type HotelMembership = {
  hotelId: string
  hotelName: string
  hotelStatus: string
  hotelSlug: string
  role: string
  permissions?: string[]
}

export type HotelPlan = {
  _id: string
  name: string
  code: string
  amountMinor: number
  currency: string
  interval: 'month' | 'year'
  trialDays: number
  features: string[]
}

export type HotelOnboardingResponse = {
  hotelStatus: string
  currentStep: 'choose_plan' | 'configure_hotel' | 'complete'
  completedSteps: string[]
  subscription: {
    status: string
    plan: Pick<HotelPlan, 'name' | 'code'> | null
    trialEndsAt?: string
  } | null
}

export type PlatformHotel = {
  id?: string
  _id?: string
  name: string
  email: string
  phone: string
  address: {
    country: string
    city?: string
    line1?: string
    line2?: string
    region?: string
    postalCode?: string
  }
  slug: string
  status: 'pending_approval' | 'active' | 'suspended'
  type?: string
  roomCount?: number
  manager?: {
    name?: string
    email?: string
    phone?: string
  }
  settings?: {
    timezone?: string
    locale?: string
    currency?: string
    checkInTime?: string
    checkOutTime?: string
  }
  setupCompletedSteps?: string[]
  subscription?: {
    id?: string
    status?: string
    plan?: {
      id?: string
      name?: string
      code?: string
    } | null
    plan_snapshot?: {
      name?: string
      code?: string
      amountMinor?: number
      currency?: string
      billingInterval?: string
    } | null
    plan_price?: {
      billing_interval?: string
      amount?: number
      currency?: string
    } | null
    billing_interval?: string
    trial_end_date?: string
    expires_at?: string
    payments?: Array<{
      id: string
      provider: string
      provider_reference: string
      amount: number
      currency: string
      status: string
      verified_at?: string
      created_at: string
      updated_at: string
    }>
    trialEndsAt?: string
  } | null
  createdAt?: string
}

export type PlatformHotelsResponse = {
  data: PlatformHotel[]
  pagination: {
    page: number
    limit: number
    total: number
  }
}

export type PlatformPayment = {
  id: string
  hotel: { id: string; name: string; slug: string } | null
  provider: string
  providerReference: string
  amountMinor: number
  currency: string
  status: 'pending' | 'successful' | 'failed' | 'cancelled'
  verifiedAt?: string | null
  createdAt: string
}

export type PlatformPaymentsResponse = {
  data: PlatformPayment[]
  summary: {
    totalPayments: number
    successfulPayments: number
    pendingPayments: number
    failedPayments: number
    cancelledPayments: number
    revenueByCurrency: Array<{
      currency: string
      amountMinor: number
      paymentCount: number
    }>
  }
  pagination: {
    page: number
    limit: number
    total: number
  }
}