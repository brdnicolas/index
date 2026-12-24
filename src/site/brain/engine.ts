import * as THREE from 'three'

/*
 * The single WebGL renderer of /brain, alive for the whole visit (brain, worlds, minimap share it),
 * with its size and its frame loop. Nothing is drawn while the tab is hidden.
 */

export type Engine = ReturnType<typeof createEngine>

export const createEngine = (container: HTMLElement) => {
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' })
  const dpr = Math.min(window.devicePixelRatio, 2)
  renderer.setPixelRatio(dpr)
  renderer.setClearColor(0x000000, 0)
  renderer.autoClear = false
  container.appendChild(renderer.domElement)
  renderer.domElement.style.width = '100%'
  renderer.domElement.style.height = '100%'
  renderer.domElement.style.display = 'block'

  const size = { width: 1, height: 1, dpr }
  const resizeListeners = new Set<() => void>()
  const resize = () => {
    size.width = container.clientWidth || 1
    size.height = container.clientHeight || 1
    renderer.setSize(size.width, size.height, false)
    resizeListeners.forEach((listener) => listener())
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)

  const frameListeners = new Set<(delta: number, time: number) => void>()
  const clock = new THREE.Clock()
  let time = 0
  let frame = 0
  const loop = () => {
    frame = requestAnimationFrame(loop)
    if (document.hidden) return
    const delta = Math.min(clock.getDelta(), 0.05)
    time += delta
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, size.width, size.height)
    renderer.clear()
    frameListeners.forEach((listener) => listener(delta, time))
  }

  return {
    renderer,
    canvas: renderer.domElement,
    size,
    start: () => {
      resize()
      loop()
    },
    onResize: (listener: () => void) => {
      resizeListeners.add(listener)
      listener()
      return () => resizeListeners.delete(listener)
    },
    onFrame: (listener: (delta: number, time: number) => void) => {
      frameListeners.add(listener)
      return () => frameListeners.delete(listener)
    },
    dispose: () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      frameListeners.clear()
      resizeListeners.clear()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }
}
