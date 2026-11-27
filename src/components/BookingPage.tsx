import { useEffect, useState } from 'react'
import type { Venue } from '../api/venues'
import { createBooking, fetchSlots, pricePerHour, type Booking, type Slot } from '../api/bookings'

type Props = {
  venue: Venue
  onBack: () => void // back to the map
}

const DAYS_AHEAD = 7 // the date strip shows today + the next 6 days

// The booking screen: pick a day, pick a free hour, confirm.
export function BookingPage({ venue, onBack }: Props) {
  // The next 7 days, worked out once when the page opens.
  const [days] = useState(() => nextDays(DAYS_AHEAD))
  const [date, setDate] = useState(days[0].key)
  const [selectedHour, setSelectedHour] = useState<number | null>(null)

  // Slots already loaded, per date — so going back to a day you've seen shows it instantly.
  // "Loading" simply means: this date isn't in here yet.
  const [slotsByDate, setSlotsByDate] = useState<Record<string, Slot[]>>({})
  const slots = slotsByDate[date]

  const [status, setStatus] = useState<'choosing' | 'saving' | 'done'>('choosing')
  const [booking, setBooking] = useState<Booking | null>(null)

  // Load the slots whenever a not-yet-loaded date is picked.
  useEffect(() => {
    if (slotsByDate[date]) return
    let cancelled = false
    fetchSlots(venue, date).then((loaded) => {
      if (!cancelled) setSlotsByDate((all) => ({ ...all, [date]: loaded }))
    })
    return () => {
      cancelled = true // the user picked another date before this one finished — ignore it
    }
  }, [venue, date, slotsByDate])

  function pickDate(key: string) {
    setDate(key)
    setSelectedHour(null) // a time picked on another day doesn't carry over
  }

  async function confirm() {
    if (selectedHour === null) return
    setStatus('saving')
    setBooking(await createBooking(venue, date, selectedHour))
    setStatus('done')
  }

  const price = pricePerHour(venue)
  const today = days[0].key
  const nowHour = days[0].nowHour

  // ── Success screen ──
  if (status === 'done' && booking) {
    const day = days.find((d) => d.key === booking.date)
    return (
      <div className="booking booking--done">
        <div className="booking__tick" aria-hidden="true">✓</div>
        <h2>Court booked!</h2>
        <p className="booking__done-venue">{venue.name}</p>
        <p>
          {day?.long} · {formatSlot(booking.hour)}
        </p>
        <p className="booking__done-ref">
          Booking ID <strong>{booking.id}</strong> · ₹{booking.priceRupees}
        </p>
        <p className="booking__demo-note">Demo booking — not saved yet (no booking backend).</p>
        <button type="button" className="booking__primary" onClick={onBack}>
          Back to map
        </button>
      </div>
    )
  }

  // ── Choosing screen ──
  return (
    <div className="booking">
      <header className="booking__header">
        <button type="button" className="booking__back" onClick={onBack} aria-label="Back to map">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M15 5 L8 12 L15 19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <div className="booking__titles">
          <h2>{venue.name}</h2>
          <p>
            {venue.sport.name} · ₹{price}/hour
          </p>
        </div>
      </header>

      {/* Date strip: scrolls sideways if it doesn't fit. */}
      <div className="booking__days" role="tablist" aria-label="Choose a day">
        {days.map((day) => (
          <button
            key={day.key}
            type="button"
            role="tab"
            aria-selected={day.key === date}
            className={`booking__day${day.key === date ? ' is-selected' : ''}`}
            onClick={() => pickDate(day.key)}
          >
            <span>{day.weekday}</span>
            <strong>{day.dayOfMonth}</strong>
          </button>
        ))}
      </div>

      <h3 className="booking__label">Pick a time</h3>
      {!slots ? (
        <p className="booking__loading">Loading slots…</p>
      ) : (
        <div className="booking__slots">
          {slots.map((slot) => {
            // Today's slots that have already started can't be booked.
            const past = date === today && slot.hour <= nowHour
            const disabled = !slot.available || past
            return (
              <button
                key={slot.hour}
                type="button"
                disabled={disabled}
                aria-pressed={selectedHour === slot.hour}
                className={`booking__slot${selectedHour === slot.hour ? ' is-selected' : ''}`}
                onClick={() => setSelectedHour(slot.hour)}
              >
                {formatHour(slot.hour)}
                {!slot.available && !past && <small>Booked</small>}
              </button>
            )
          })}
        </div>
      )}

      {/* Summary + confirm, pinned above the nav bar. Appears once a time is picked. */}
      {selectedHour !== null && (
        <div className="booking__bar">
          <div>
            <strong>{formatSlot(selectedHour)}</strong>
            <span>₹{price}</span>
          </div>
          <button type="button" className="booking__primary" onClick={confirm} disabled={status === 'saving'}>
            {status === 'saving' ? 'Booking…' : 'Confirm'}
          </button>
        </div>
      )}
    </div>
  )
}

type Day = { key: string; weekday: string; dayOfMonth: number; long: string; nowHour: number }

// Today and the following days. `key` is "YYYY-MM-DD" in the phone's own time zone.
function nextDays(count: number): Day[] {
  const now = new Date()
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return {
      key,
      weekday: i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' }),
      dayOfMonth: d.getDate(),
      long: d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' }),
      nowHour: now.getHours(),
    }
  })
}

// 18 → "6 PM", 12 → "12 PM", 6 → "6 AM"
function formatHour(hour: number): string {
  const h12 = hour % 12 === 0 ? 12 : hour % 12
  return `${h12} ${hour < 12 ? 'AM' : 'PM'}`
}

// 18 → "6 – 7 PM"
function formatSlot(hour: number): string {
  return `${formatHour(hour).split(' ')[0]} – ${formatHour(hour + 1)}`
}
