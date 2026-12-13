import { useEffect, useRef, useState } from 'react'
import { releaseOnExit, softwareGL } from './nightline/rendering'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { T, clean, type Build } from './atelier'
import type { Id } from './meta'
import type { View } from './table'
const scenes = import.meta.glob<{ default: Build }>('./*/room.ts')
const propsByPath = import.meta.glob<string>('./*/*.glb', { eager: true, query: '?url', import: 'default' })
type Key = { state?: View; lang: 0 | 1; id: Id }
export function Theatre(props: Key) {
  const { id } = props
  const el = useRef<HTMLCanvasElement>(null),
    present = useRef(props)
  const [fallback, setFallback] = useState(false),
    [loading, setLoading] = useState(true),
    [epoch, setEpoch] = useState(0)
  present.current = props
  useEffect(() => {
    let closed = false,
      dispose = () => {}
    const node = el.current!
    function suspend(e: Event) {
      e.preventDefault()
      setFallback(true)
    }
    function restore() {
      setFallback(false)
      setEpoch((e) => e + 1)
    }
    node.addEventListener('webglcontextlost', suspend)
    node.addEventListener('webglcontextrestored', restore)
    const model = Object.entries(propsByPath).find(([path]) => path.startsWith('./' + id + '/'))?.[1]
    void Promise.all([scenes['./' + id + '/room.ts'](), model ? new GLTFLoader().loadAsync(model) : null])
      .then(([{ default: construct }, asset]) => {
        const master = asset?.scene ?? new T.Group()
        master.traverse((o) => {
          if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true
        })
        if (closed) return
        const scene = new T.Scene()
        const renderer = new T.WebGLRenderer({
          canvas: node,
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        })
        const rail = id === 'nightline'
        const software = rail && softwareGL(renderer.getContext())
        renderer.outputColorSpace = T.SRGBColorSpace
        renderer.toneMapping = T.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.12
        renderer.shadowMap.enabled = true
        renderer.shadowMap.type = T.PCFShadowMap
        const generator = new T.PMREMGenerator(renderer),
          env = new RoomEnvironment()
        const map = generator.fromScene(env, 0.04)
        scene.environment = map.texture
        scene.environmentIntensity = 0.32
        env.dispose()
        generator.dispose()
        const camera = new T.PerspectiveCamera(31, 1, 0.08, 180)
        let token = 0
        dispose = () => {
          cancelAnimationFrame(token)
          clean(scene)
          if (scene.background instanceof T.Texture) scene.background.dispose()
          map.dispose()
          renderer.dispose()
        }
        if (rail) dispose = releaseOnExit(node, renderer.getContext(), dispose)
        const stage = construct(scene, master)
        const centre = new T.Vector3(),
          dir = new T.Vector3()
        let frame = -1,
          language = -1,
          last = 0,
          age = 0,
          time = 0,
          w = 0,
          h = 0,
          scale = 0,
          dist = 0
        const media = matchMedia('(prefers-reduced-motion: reduce)')
        const draw = (stamp: number) => {
          if (closed || renderer.getContext().isContextLost()) return
          token = requestAnimationFrame(draw)
          if (document.hidden) return
          const { state: v, lang: l } = present.current
          const width = node.clientWidth,
            height = node.clientHeight
          if (!width || !height) return
          const changed = frame !== (v?.step ?? 0) || language !== l
          const density = Math.min(
            window.devicePixelRatio || 1,
            Math.sqrt((software ? 600000 : 3300000) / (height * width)),
            3,
          )
          if (width !== w || height !== h || scale !== density) {
            w = width
            h = height
            scale = density
            renderer.setPixelRatio(scale)
            renderer.setSize(w, h, false)
            camera.aspect = w / h
            camera.updateProjectionMatrix()
          } else if (!changed) {
            if (rail && (media.matches || software)) return
            if (stamp - last < (media.matches ? 230 : 1000 / (rail ? 30 : 60)) - 1) return
          }
          if (changed) {
            stage.update(v, l)
            frame = v?.step ?? 0
            language = l
            age = 0
            renderer.shadowMap.needsUpdate = true
            centre.set(...stage.focus)
            dir
              .set(...stage.eye)
              .sub(centre)
              .normalize()
          }
          dist =
            Math.max(stage.span, stage.width / camera.aspect) / (2 * Math.tan((camera.fov * Math.PI) / 360))
          const dt = Math.min(0.09, (stamp - last) / 1000)
          last = stamp
          time += dt
          age += dt
          const tm = media.matches ? 1.5 : time,
            a = media.matches ? 8 : age
          stage.tick(tm, a, v)
          const dx = (stage.drift ?? 0.23) * Math.sin(tm * 0.31)
          const pull = v?.result?.positive ? 0.05 : 0
          const shot = v && !media.matches ? stage.shot?.(a, v) : undefined
          const target = centre.clone()
          const orbit = dir.clone()
          if (shot) {
            const fit =
              Math.max(shot.span, shot.width / camera.aspect) / (2 * Math.tan((camera.fov * Math.PI) / 360))
            target.lerp(new T.Vector3(...shot.focus), shot.mix)
            orbit.lerp(new T.Vector3(...shot.direction).normalize(), shot.mix).normalize()
            dist += (fit - dist) * shot.mix
          }
          camera.position.copy(target).addScaledVector(orbit, dist * (1 - pull * Math.min(1, a)))
          camera.position.x += dx
          camera.position.y += Math.sin(tm * 0.43) * 0.048
          const shift = (shot?.mix ?? 0) * (w > 700 ? 0.19 : 0.14)
          camera.setViewOffset(w, h, 0, v ? h * (shift - (w > 700 ? 0.085 : 0.047)) : 0, w, h)
          camera.lookAt(target)
          renderer.render(scene, camera)
          if (!node.dataset.ready) {
            node.dataset.ready = 'true'
            setLoading(false)
          }
        }
        draw(performance.now())
      })
      .catch((e) => {
        if (!closed) {
          console.error('Party theatre', e)
          setFallback(true)
        }
      })
    return () => {
      closed = true
      delete node.dataset.ready
      node.removeEventListener('webglcontextlost', suspend)
      node.removeEventListener('webglcontextrestored', restore)
      dispose()
    }
  }, [id, epoch])
  return (
    <>
      <canvas aria-hidden="true" ref={el} style={{ opacity: fallback ? 0 : 1 }} />
      {(loading || fallback) && (
        <img
          src={'/party/' + id + '-1.webp' + (id === 'on-air' ? '?studio=2' : '')}
          style={{ position: 'absolute', inset: 0 }}
          alt=""
        />
      )}
    </>
  )
}
