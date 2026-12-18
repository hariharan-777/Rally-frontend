type Request = {
  method?: string
  query: Record<string, string | string[] | undefined>
}

type Response = {
  status: (code: number) => Response
  json: (body: unknown) => void
  send: (body: string) => void
  setHeader: (name: string, value: string) => void
}

const VENUE_SERVICE_URL = 'https://venue-service-827184542579.asia-south1.run.app/venues/search'

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).send('Method not allowed')
  }

  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(req.query)) {
    if (typeof value === 'string') params.set(key, value)
    else if (Array.isArray(value) && value[0]) params.set(key, value[0])
  }

  try {
    const upstream = await fetch(`${VENUE_SERVICE_URL}?${params.toString()}`)
    const body = await upstream.text()
    res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json')
    return res.status(upstream.status).send(body)
  } catch (error) {
    console.error('Venue service request failed:', error)
    return res.status(502).json({ error: 'Venue service unavailable' })
  }
}
