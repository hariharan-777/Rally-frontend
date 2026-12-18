import { useEffect, useRef } from 'react'

const ease = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2)
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

function makeSprite() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const context = canvas.getContext('2d')!
  for (let i = 0; i < 16; i++) {
    const x = 128 + rnd(-52, 52), y = 128 + rnd(-42, 28), radius = rnd(36, 74)
    const gradient = context.createRadialGradient(x, y, 0, x, y, radius)
    gradient.addColorStop(0, 'rgba(255,255,255,.96)')
    gradient.addColorStop(.62, 'rgba(219,244,255,.9)')
    gradient.addColorStop(1, 'rgba(154,216,242,0)')
    context.fillStyle = gradient
    context.fillRect(0, 0, 256, 256)
  }
  context.globalCompositeOperation = 'source-over'
  return canvas
}

export function CloudCover({ open }: { open: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')!
    const sprites = Array.from({ length: 6 }, makeSprite)
    let width = 0, height = 0, start = 0, frame = 0
    let puffs: Array<{ x: number; y: number; size: number; sprite: HTMLCanvasElement; rotation: number; seed: number; direction: number; speed: number; delay: number; alpha: number }> = []
    const build = () => {
      const scale = devicePixelRatio || 1
      width = canvas.width = innerWidth * scale; height = canvas.height = innerHeight * scale
      const big = Math.max(width, height)
      puffs = []
      for (let layer = 0; layer < 3; layer++) {
        const columns = 9 + layer * 2, rows = 5 + layer
        for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
          const x = (column + rnd(.1, .9)) / columns * width * 1.2 - width * .1
          const y = (row + rnd(.1, .9)) / rows * height * 1.2 - height * .1
          puffs.push({ x, y, size: big * (.22 + layer * .04) * rnd(.8, 1.3), sprite: sprites[(Math.random() * sprites.length) | 0], rotation: rnd(-.25, .25), seed: rnd(0, 6.28), direction: x >= width / 2 ? 1 : -1, speed: rnd(.7, 1.3), delay: rnd(0, .18), alpha: .3 - layer * .04 })
        }
      }
    }
    const draw = (now: number) => {
      if (open && !start) start = now
      const progress = open ? Math.min(1, (now - start) / 3000) : 0
      context.clearRect(0, 0, width, height)
      for (const puff of puffs) {
        const local = Math.max(0, Math.min(1, (progress - puff.delay) / (1 - puff.delay)))
        const movement = ease(local) * puff.speed
        const driftX = Math.sin(now * 0.00035 + puff.seed) * 12
        const driftY = Math.cos(now * 0.00028 + puff.seed) * 7
        context.globalAlpha = puff.alpha * (1 - Math.pow(local, 2.2))
        context.save(); context.translate(puff.x + driftX + puff.direction * movement * width * .85, puff.y + driftY); context.rotate(puff.rotation)
        context.drawImage(puff.sprite, -puff.size / 2, -puff.size / 2, puff.size, puff.size); context.restore()
      }
      context.globalAlpha = 1
      if (open && progress >= 1) { canvas.remove(); return }
      frame = requestAnimationFrame(draw)
    }
    build(); addEventListener('resize', build); frame = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', build) }
  }, [open])

  return <canvas ref={canvasRef} className="cloud-cover" aria-hidden="true" />
}
