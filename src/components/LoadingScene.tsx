import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

type LoadingSceneProps = { visible: boolean; exiting?: boolean }

export function LoadingScene({ visible, exiting = false }: LoadingSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!visible || !hostRef.current) return
    const host = hostRef.current
    const canvas = document.createElement('canvas')
    canvas.className = 'loading-scene__globe'
    host.append(canvas)
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000)
    camera.position.set(0, 0.2, 5.5)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x102e40, 2.5))
    const light = new THREE.PointLight(0x7cf6ff, 12, 20)
    light.position.set(2, 3, 4)
    scene.add(light)
    const pivot = new THREE.Group()
    scene.add(pivot)
    let frame = 0
    let disposed = false

    const resize = () => {
      const size = Math.min(host.clientWidth, host.clientHeight, 420)
      renderer.setSize(size, size, false)
      camera.aspect = 1
      camera.updateProjectionMatrix()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    new GLTFLoader().load('/loading-globe/scene.gltf', (gltf) => {
      if (disposed) return
      const model = gltf.scene
      model.traverse((object) => {
        if (object.name === 'HoloSupport_Objet_0') object.visible = false
      })
      const box = new THREE.Box3().setFromObject(model)
      const size = box.getSize(new THREE.Vector3())
      model.scale.setScalar(2.5 / Math.max(size.x, size.y, size.z))
      const scaledBox = new THREE.Box3().setFromObject(model)
      const center = scaledBox.getCenter(new THREE.Vector3())
      model.position.sub(center)
      pivot.add(model)
    })
    let lastTime = performance.now()
    const tick = (now: number) => {
      if (disposed) return
      const delta = Math.min((now - lastTime) / 1000, 0.05)
      lastTime = now
      pivot.rotation.y += delta * 0.55
      renderer.render(scene, camera)
      frame = requestAnimationFrame(tick)
    }
    tick(performance.now())
    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return
        object.geometry.dispose()
        const materials = Array.isArray(object.material) ? object.material : [object.material]
        materials.forEach((material) => material.dispose())
      })
      renderer.dispose()
      canvas.remove()
    }
  }, [visible])

  return visible ? (
    <div className={`loading-scene${exiting ? ' is-exiting' : ''}`} ref={hostRef} aria-label="Loading Rally">
      <span className="shooting-star shooting-star--one" />
      <span
        className="shooting-star shooting-star--two"
        style={{
          top: `${18 + Math.random() * 35}%`,
          left: `${15 + Math.random() * 55}%`,
          animationDelay: `${1.5 + Math.random() * 2.5}s`,
        }}
      />
    </div>
  ) : null
}
