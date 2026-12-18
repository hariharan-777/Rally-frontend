// Finds sports venues near a point using Rally's own venue-service.
//
// In development, Vite forwards /api/venues/... to the venue-service (see vite.config.ts).
// The drive time (ETA) to a venue still comes from Ola's Directions API (directions.ts).

export type Venue = {
  id: string
  name: string
  address: string // short area name — the backend only stores the city for now
  fullAddress: string // used for the Google Maps search link
  sport: Sport
  distanceMeters: number // straight-line distance, worked out by the backend (PostGIS)
  position: [number, number] // [longitude, latitude], same order as the map
}

export type Sport = { name: string; emoji: string }

// The backend's Sport enum values, turned into what we show on screen.
const SPORTS: Record<string, Sport> = {
  BADMINTON: { name: 'Badminton', emoji: '🏸' },
  TENNIS: { name: 'Tennis', emoji: '🎾' },
  PICKLEBALL: { name: 'Pickleball', emoji: '🏓' },
  TABLE_TENNIS: { name: 'Table Tennis', emoji: '🏓' },
  SQUASH: { name: 'Squash', emoji: '🎾' },
  PADEL: { name: 'Padel', emoji: '🎾' },
}
const MULTI_SPORT: Sport = { name: 'Multi-sport', emoji: '🏟️' }

// One sport → that sport. Several (or only OTHER) → "Multi-sport".
function toSport(sports: string[]): Sport {
  return sports.length === 1 ? (SPORTS[sports[0]] ?? MULTI_SPORT) : MULTI_SPORT
}

// The fields of venue-service's VenueResponse that we use.
type VenueResponse = {
  id: string
  name: string
  city: string
  latitude: number
  longitude: number
  sports: string[]
  distanceMeters: number | null // always set here, because we search by location
}

// --- Saving searches in the browser ---------------------------------------------------------
// People mostly open Rally from the same few places (home, work), so we remember the last few
// searches in localStorage. It survives reloads and closing the browser, and belongs to this
// browser only — nothing is shared between users or devices.
const CACHE_KEY = 'rally:nearby-venues'

// One saved search. `center` is rounded (about 1 km) before saving, so we never store
// exactly where the person was.
type CachedSearch = {
  center: [number, number] // [lng, lat], rounded
  radiusMeters: number
  savedAt: number // Date.now() when saved, so old searches can expire
  venues: Venue[]
}

// localStorage can throw (private browsing, storage full) and the saved text could be broken or
// from an older version of the app. In any of those cases we act as if nothing was saved.
function readCache(): CachedSearch[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CACHE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

function writeCache(searches: CachedSearch[]) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(searches))
  } catch {
    // Couldn't save — fine, we'll just ask the backend again next time.
  }
}

// Rounds a position to 2 decimal places (0.01° ≈ 1.1 km). Two spots that round to the same
// numbers count as "the same place", and only this rough position is ever saved.
function roundCenter([lng, lat]: [number, number]): [number, number] {
  const round = (degrees: number) => Math.round(degrees * 100) / 100
  return [round(lng), round(lat)]
}

// Straight-line distance in metres between two [lng, lat] points, using the haversine formula
// (distance along the curve of the Earth, treating it as a ball).
function metersBetween([lng1, lat1]: [number, number], [lng2, lat2]: [number, number]): number {
  const EARTH_RADIUS_METERS = 6371000
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180 // Math.sin/cos work in radians
  const dLat = toRadians(lat2 - lat1)
  const dLng = toRadians(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a))
}

const CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000 // a day; after that we ask the backend again, so new venues show up
const CACHE_MAX_PLACES = 5 // remember up to 5 places (home, work…); the oldest is dropped

export async function fetchNearbyVenues(center: [number, number], radiusMeters = 5000): Promise<Venue[]> {
  const now = Date.now()
  const square = roundCenter(center) // the ~1 km square the person is in

  // 1. Forget searches older than a day.
  const searches = readCache().filter((search) => now - search.savedAt < CACHE_MAX_AGE_MS)

  // 2. Already searched from this square (with the same radius)? Reuse it — no network request.
  const saved = searches.find(
    (search) =>
      search.center[0] === square[0] && search.center[1] === square[1] && search.radiusMeters === radiusMeters,
  )
  if (saved) {
    // The saved distances were measured from where that earlier search was made. Measure again
    // from where the person is now, and put the nearest first again.
    return saved.venues
      .map((venue) => ({ ...venue, distanceMeters: metersBetween(center, venue.position) }))
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
  }

  // 3. Not saved: ask the backend (with the exact position, for the best results), then save the
  //    answer under the rounded square, newest first, keeping at most CACHE_MAX_PLACES.
  const venues = await fetchFromBackend(center, radiusMeters)
  writeCache([{ center: square, radiusMeters, savedAt: now, venues }, ...searches].slice(0, CACHE_MAX_PLACES))
  return venues
}

// Asks venue-service for the nearest venues (at most 50) within `radiusMeters` of `center`.
async function fetchFromBackend(center: [number, number], radiusMeters: number): Promise<Venue[]> {
  const [lng, lat] = center

  // No search text → the backend returns the nearest venues first, at most `limit` of them.
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
    radiusKm: String(radiusMeters / 1000),
    limit: '50', // the backend's maximum per request
  })
  // Use the Vite proxy in development so the browser does not need CORS permission.
  const response = await fetch(`/api/venues/search?${params}`)
  if (!response.ok) throw new Error(`Venue search failed (HTTP ${response.status})`)
  const venues: VenueResponse[] = await response.json()

  return venues.map((venue) => ({
    id: venue.id,
    name: venue.name,
    address: venue.city,
    fullAddress: venue.city,
    sport: toSport(venue.sports),
    distanceMeters: venue.distanceMeters ?? 0,
    position: [venue.longitude, venue.latitude],
  }))
}
