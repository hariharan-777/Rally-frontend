// Court slots and bookings.
//
// ⚠️ SAMPLE DATA: the Rally backend has no booking endpoints yet, so these functions invent
// believable slots on the device and pretend to save bookings. They're async and shaped like
// real API calls on purpose — when the backend is ready, only the insides of these two
// functions change (to `fetch(...)`); the booking page that uses them stays the same.

import type { Venue } from './venues'

export type Slot = {
  hour: number // start hour, 24h clock: 18 = 6 PM; each slot is one hour
  available: boolean
}

export type Booking = {
  id: string
  venueId: string
  date: string // "2026-11-18"
  hour: number
  priceRupees: number
}

const OPENING_HOUR = 6 // first slot 6 AM
const CLOSING_HOUR = 22 // last slot starts 9 PM, ends 10 PM

// Sample hourly prices by sport, in rupees.
const PRICE_PER_HOUR: Record<string, number> = {
  Badminton: 400,
  'Table Tennis': 250,
  Tennis: 600,
  Football: 1200,
  Cricket: 1500,
  Hockey: 1000,
  Basketball: 800,
  Swimming: 200,
  Golf: 1500,
  Shooting: 700,
  Dance: 300,
}

export function pricePerHour(venue: Venue): number {
  return PRICE_PER_HOUR[venue.sport.name] ?? 500
}

// The slots for one venue on one date. (Sample: about 1 in 3 slots is already taken. The choice
// is calculated from the venue, date and hour, so the same slot is always taken or free — it
// doesn't change every time you look.)
export async function fetchSlots(venue: Venue, date: string): Promise<Slot[]> {
  await wait(350) // feel like a network call
  const slots: Slot[] = []
  for (let hour = OPENING_HOUR; hour < CLOSING_HOUR; hour++) {
    slots.push({ hour, available: hash(`${venue.id}|${date}|${hour}`) % 3 !== 0 })
  }
  return slots
}

// Books one slot. (Sample: nothing is saved anywhere yet.)
export async function createBooking(venue: Venue, date: string, hour: number): Promise<Booking> {
  await wait(700)
  return {
    id: `RLY-${hash(`${venue.id}|${date}|${hour}|${Date.now()}`).toString(36).toUpperCase().slice(0, 6)}`,
    venueId: venue.id,
    date,
    hour,
    priceRupees: pricePerHour(venue),
  }
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// Turns a string into a stable number (same text → same number, every time).
function hash(text: string): number {
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0
  return h
}
