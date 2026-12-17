import { pawnScale } from './pawn-scale'
import { connectChessCamera } from './camera'
import { use, useEffect, useRef } from 'react'
import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { authoredCabinet, authoredPiece, authoredSet, discardFailedAuthoredSet } from './authored'
import { carvedPiece, getCarvedSet } from './carved'
import { addSculptureOutline, discardFailedSculptures, disposeSculptureOutline, loadSculptures, placeCustomSculpture,
  sculptureOutlineMaterial, sculptureStencilMaterial } from './sculptures'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { file, rank } from '@chess-2/engine-sdk/geometry'
import { lights, sculpture } from './model'
import type { BoardProps } from './Board'
import { layerMarkerCanvas, layerMarkerWidth } from './layer-marker'
import { createKeyboardFrame } from './keyboard-frame'
import { priceLabel } from './price-label'

const size = 8.84
const world = (s: number, height = .012) => new T.Vector3(file(s) - 3.5, height, 3.5 - rank(s))
const atNames = 'abcdefgh'
function stripLabel(text: string, score: boolean) {
  const tile = document.createElement('canvas')
  tile.width = score ? 226 : 160
  tile.height = 104
  const ctx = tile.getContext('2d')!
  ctx.fillStyle = score ? '#30252b' : '#38273e'
  ctx.beginPath()
  ctx.roundRect(2, 2, tile.width - 4, 100, 19)
  ctx.fill()
  ctx.fillStyle = score ? '#fff4d8' : '#fff2e6'
  ctx.font = 'bold 85px system-ui'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, tile.width / 2, 55)
  const map = new T.CanvasTexture(tile)
  map.colorSpace = T.SRGBColorSpace
  return new T.SpriteMaterial({map, transparent: true, toneMapped: false, depthTest: false, depthWrite: false})
}
function roundTag(ctx: CanvasRenderingContext2D, tag: string, colors: BoardProps['palette'], factor: number) {
  const circle = tag === '⚪' || tag === '⚫'
  ctx.beginPath(); ctx.arc(0, 0, (circle ? 36 : 33) * factor, 0, Math.PI * 2)
  ctx.fillStyle = circle ? '#897e89' : colors.frame; ctx.fill()
  ctx.strokeStyle = colors.rim; ctx.lineWidth = 3 * factor; ctx.stroke()
  ctx.font = circle ? (56 * factor) + 'px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui' : 'bold ' + 52 * factor + 'px system-ui'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillStyle = tag === '⚫' ? '#17151b' : '#fff6db'; ctx.fillText(tag, 0, factor * 2)
}

function raisedTag(tag: string, colors: BoardProps['palette']) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 80
  const ctx = tile.getContext('2d')!
  ctx.translate(40,40)
  roundTag(ctx, tag, colors, 1)
  return tile
}

function texture(props: BoardProps, tile: number) {
  const edge = tile * 7 / 16
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = tile * 8 + 2 * edge
  const factor = tile / 256
  const ctx = canvas.getContext('2d')!, dimension = canvas.width, colors = props.palette
  ctx.fillStyle = colors.frame; ctx.fillRect(0, 0, dimension, dimension)
  ctx.strokeStyle = colors.rim; ctx.lineWidth = 2
  ctx.strokeRect(edge - 5, edge - 5, 8 * tile + 10, 8 * tile + 10)
  if (colors.inlay) {
    ctx.strokeStyle = colors.inlay
    ctx.lineWidth = Math.max(2, 3 * factor)
    for (const margin of [tile * .025, edge - tile * .036]) {
      ctx.strokeRect(margin, margin, dimension - 2 * margin, dimension - 2 * margin)
    }
    const corner = tile * .16
    for (const [x, y, dx, dy] of [[0,0,1,1],[dimension,0,-1,1],[0,dimension,1,-1],[dimension,dimension,-1,-1]]) {
      ctx.beginPath()
      ctx.moveTo(x + dx * corner, y + dy * tile * .026)
      ctx.lineTo(x + dx * tile * .026, y + dy * corner)
      ctx.stroke()
    }
  }
  for (let at = 0; at < 64; at++) {
    const row = 7 - rank(at), col = file(at), x = edge + col * tile, y = edge + row * tile
    const light = (row + col) % 2 === 0, cell = props.cells[at]
    ctx.fillStyle = cell.hidden ? light ? colors.fogLight : colors.fog : light ? colors.light : colors.dark
    ctx.fillRect(x, y, tile, tile)
    if (cell.hidden) {
      ctx.save()
      ctx.beginPath(); ctx.rect(x, y, tile, tile); ctx.clip()
      ctx.lineWidth = 3 * factor
      ctx.strokeStyle = '#cce0f026'
      for (let step = -tile; step <= tile; step += 64 * factor) {
        ctx.beginPath(); ctx.moveTo(x + step, y + tile); ctx.lineTo(x + step + tile, y); ctx.stroke()
      }
      ctx.restore()
    }
    if (cell.tag && !props.drawBadge && !props.badgeIcon && !cell.fragment && !cell.layerMarker && cell.tagStyle !== 'price' &&
      !(props.lesson && cell.tagStyle === 'score')) {
      ctx.save()
      const circle = props.badgeTags && (cell.tag === '⚪' || cell.tag === '⚫')
      const score = cell.tagStyle === 'score'
      const inset = (circle ? 42 : 30) * factor
      const horizontal = score ? tile / 2 : props.flipped ? inset : tile - inset
      ctx.translate(x + horizontal, y + (props.flipped ? inset : tile - inset))
      if (props.flipped) ctx.rotate(Math.PI)
      if (score) {
        ctx.font = 'bold ' + 40 * factor + 'px system-ui'
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        const width = ctx.measureText(cell.tag).width + 20 * factor
        ctx.fillStyle = '#30252b'
        ctx.beginPath(); ctx.roundRect(-width / 2, -22 * factor, width, 44 * factor, 8 * factor); ctx.fill()
        ctx.fillStyle = '#fff4d8'; ctx.fillText(cell.tag, 0, factor)
      } else if (props.badgeTags) {
        roundTag(ctx, cell.tag, colors, factor)
      } else {
        ctx.font = 'bold ' + 40 * factor + 'px system-ui'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'
        ctx.strokeStyle = '#081520'; ctx.lineWidth = 4; ctx.strokeText(cell.tag, 0, 0)
        ctx.fillStyle = '#fff6db'; ctx.fillText(cell.tag, 0, 0)
      }
      ctx.restore()
    }
  }
  if (props.drawFrame) props.drawFrame(ctx, tile, edge)
  else props.art?.drawFrame(ctx, tile, edge, props.openRank)
  if (props.drawBadge) for (const [at, cell] of props.cells.entries()) {
    if (!cell.tag) continue
    ctx.save()
    ctx.translate(edge + (file(at) + .5) * tile, edge + (7.5 - rank(at)) * tile)
    ctx.scale(tile, tile)
    if (props.flipped) ctx.rotate(Math.PI)
    props.drawBadge(ctx, cell.tag)
    ctx.restore()
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = colors.rim
  ctx.font = '500 ' + 58 * factor + 'px system-ui'
  const labelInset = props.art ? edge * .69 : edge / 2
  for (let i = 0; i < 8; i++) {
    const p = edge + tile * (i + .5)
    for (const [x, y, label] of [[p, labelInset, atNames[i]], [p, dimension - labelInset, atNames[i]],
      [labelInset, p, String(8 - i)], [dimension - labelInset, p, String(8 - i)]] as const) {
      ctx.save(); ctx.translate(x, y)
      if (props.flipped) ctx.rotate(Math.PI)
      ctx.fillText(label, 0, 0); ctx.restore()
    }
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  return map
}
function cornerShape(outer = .425, inner = .365, end = .225) {
  const shape = new T.Shape()
  shape.moveTo(-outer, -end); shape.lineTo(-outer, -outer); shape.lineTo(-end, -outer)
  shape.lineTo(-end, -inner); shape.lineTo(-inner, -inner); shape.lineTo(-inner, -end); shape.closePath()
  return new T.ShapeGeometry(shape)
}
export default function Board3D(props: BoardProps & { focus?: number }) {
  const customSculpture = props.loadSculptures ? use(props.loadSculptures()) : undefined
  const art = props.art
  const set = art || customSculpture ? undefined : props.palette.sculptures
  const boardUnits = typeof set === 'object' && set.units === 'squares'
  const exposure = typeof set === 'object' ? set.exposure : undefined
  const outline = typeof set === 'object' ? set.outline : undefined
  const source = typeof set === 'string' ? set : set?.url
  const authored = art ? use(authoredSet(art.url)) : null
  const originals = source ? use(loadSculptures(source)) : null
  const carved = art || source || customSculpture ? null : use(getCarvedSet())
  const host = useRef<HTMLDivElement>(null)
  const live = useRef(props)
  const canInspect = !!props.onInspect
  const update = useRef<() => void>(() => undefined)
  live.current = props
  useEffect(() => {
    const mount = host.current
    if (!mount) return
    if (art && !authored) {
      live.current.onFail()
      discardFailedAuthoredSet(art.url)
      return
    }
    if (source && !originals) {
      live.current.onFail()
      discardFailedSculptures(source)
      return
    }
    const colors = live.current.palette
    const pieceBase = customSculpture || boardUnits || art ? 0 : .012
    let renderer: T.WebGLRenderer
    try { renderer = new T.WebGLRenderer({
      antialias: true, alpha: true, stencil: Boolean(outline), powerPreference: 'high-performance',
    }) }
    catch { live.current.onFail(); return }
    const canvas = renderer.domElement
    mount.append(canvas)
    canvas.setAttribute('aria-hidden', 'true')
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = exposure ?? 1.06
    renderer.shadowMap.enabled = true
    // This filter blurs the light's depth map in two fixed passes. Randomly
    // rotated per-pixel shadow samples sparkle along the trim on a moving piece.
    const softShadows = renderer.extensions.has('EXT_color_buffer_float')
    renderer.shadowMap.type = softShadows ? T.VSMShadowMap : T.PCFShadowMap
    const gl = renderer.getContext()
    const limits = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array
    const maxSide = Math.min(4096, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number, limits[0], limits[1])
    const scene = new T.Scene(), group = new T.Group(), people = new T.Group(), marks = new T.Group()
    const camera = new T.OrthographicCamera(-5, 5, 5, -5, .1, 50)
    let facing = 0
    const orbit = connectChessCamera(camera, turn => {
      if (art?.frontFacing && turn !== facing) {
        for (const pool of [place, ghosts, under]) for (const node of pool.values()) {
          if (Math.abs(node.userData.piece) !== 2) node.rotation.y = turn
        }
      }
      facing = turn
      renderer.render(scene, camera)
    })
    scene.add(group); group.add(people, marks)
    let environment: T.WebGLRenderTarget | undefined
    if (art || boardUnits) {
      const room = new RoomEnvironment()
      const generator = new T.PMREMGenerator(renderer)
      environment = generator.fromScene(room, .04)
      scene.environment = environment.texture
      scene.environmentIntensity = colors.reflectionIntensity ?? (boardUnits ? .65 : .24)
      generator.dispose(); room.dispose()
      const softbox = new T.DirectionalLight('#fff1df', .25)
      softbox.position.set(1,3,7); scene.add(softbox)
    }
    const sun = lights(scene, colors, true, mount.clientWidth < 480 ? 1024 : 2048)
    if (art) { sun.intensity=1.79; sun.position.set(-5.4,8.5,4.0) }
    sun.shadow.radius = softShadows ? 3.5 : 0
    sun.shadow.blurSamples = 8
    sun.shadow.intensity = colors.shadowIntensity ?? .62
    const quotes = new Map<string,T.SpriteMaterial>()
    const ownedGeometries = new Set<T.BufferGeometry>()
    const ownedMaterials = new Set<T.Material>()
    function geo<G extends T.BufferGeometry>(g: G) { ownedGeometries.add(g); return g }
    function mat<M extends T.Material>(m: M) { ownedMaterials.add(m); return m }
    const outlineWidth = new T.Vector2()
    const outlineFinishes = originals && outline ? {
      white: mat(sculptureOutlineMaterial(outline.white, outlineWidth)),
      black: mat(sculptureOutlineMaterial(outline.black, outlineWidth)),
    } : undefined
    const strips = new Map<string, T.SpriteMaterial>()
    const stencilFinishes = new Map<T.Material, T.Material>()
    function stencilFinish(original: T.Material) {
      let finish = stencilFinishes.get(original)
      if (!finish) {
        finish = mat(sculptureStencilMaterial(original))
        stencilFinishes.set(original, finish)
      }
      return finish
    }
    const rim = new T.Mesh(geo(new RoundedBoxGeometry(size + .08, .235, size + .08, 3, .04)),
      mat(new T.MeshStandardMaterial({ color: colors.frame, roughness: .48, metalness: .22 })))
    rim.position.y = -.138; rim.receiveShadow = true
    const line = new T.Mesh(geo(new RoundedBoxGeometry(size + .1, .024, size + .1, 2, .013)),
      mat(new T.MeshStandardMaterial({ color: colors.rim, roughness: .42, metalness: .4 })))
    line.position.y = -.07
    const faceMaterial = mat(new T.MeshStandardMaterial({ roughness:.91, color:colors.boardTint ?? (art ? '#d3cec5' : '#ffffff') }))
    const face = new T.Mesh(geo(new T.PlaneGeometry(size + .035, size + .035).rotateX(-Math.PI / 2)), faceMaterial)
    face.receiveShadow = true
    group.add(rim, line, face)
    if (art && authored) {
      const cabinet = authoredCabinet(authored,art)
      for (const mesh of cabinet.children as T.Mesh<T.BufferGeometry,T.Material>[]) { geo(mesh.geometry); mat(mesh.material) }
      group.add(cabinet)
    }
    const place = new Map<number, T.Object3D>()
    const ghosts = new Map<number, T.Object3D>()
    const under = new Map<number, T.Object3D>()
    const layerMaterials = new Map<number,T.Material>()
    for(const side of [-1,1]) layerMaterials.set(side,mat(new T.MeshStandardMaterial({
      color:side>0?'#b6dadc':'#385875', emissive:side>0?'#5c8b96':'#274b60', emissiveIntensity:.24, metalness:.26, roughness:.39,
    })))
    const memoryTint = new T.Color('#8aafb8')
    const memoryFinishes = new Map<T.Material, T.Material>()
    function memoryFinish(original: T.Material) {
      let finish = memoryFinishes.get(original)
      if (!finish) {
        const color = original instanceof T.MeshStandardMaterial
          ? original.color.clone().lerp(memoryTint, .60)
          : memoryTint
        finish = mat(new T.MeshStandardMaterial({
          color, roughness: .72, metalness: .04, transparent: true, opacity: .58,
          emissive: '#17252c', emissiveIntensity: .28,
        }))
        memoryFinishes.set(original, finish)
      }
      return finish
    }
    const shadowFinishes = new Map<T.Material, T.Material>()
    const badges = new Map<string, T.SpriteMaterial>()
    function badge<T extends string>(marker: T, paint: (tag: T) => HTMLCanvasElement) {
      let material = badges.get(marker)
      if (!material) {
        const map = new T.CanvasTexture(paint(marker))
        map.colorSpace = T.SRGBColorSpace
        material = mat(new T.SpriteMaterial({map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false}))
        badges.set(marker, material)
      }
      return material
    }
    function shadowFinish(original: T.Material, side: number) {
      const glaze = colors.shadowMaterials?.[original.name]
      if (!glaze || !(original instanceof T.MeshStandardMaterial)) return layerMaterials.get(side)!
      let finish = shadowFinishes.get(original)
      if (!finish) {
        const stone = mat(original.clone())
        stone.color.set(glaze)
        shadowFinishes.set(original, stone)
        finish = stone
      }
      return finish
    }
    const splitFinishes = new Map<T.Material, T.Material>()
    function splitFinish(original: T.Material) {
      let finish = splitFinishes.get(original)
      if (!finish) {
        finish = mat(original.clone())
        finish.transparent = true
        finish.opacity *= .81
        splitFinishes.set(original, finish)
      }
      return finish
    }
    const models = new Map<number, T.Group>()
    for (let kind = 1; kind < 7; kind++) for (const side of [-1, 1]) {
      const key = side * kind
      const original = originals?.get(key)
      if (original) { models.set(key, original); continue }
      const master = carved?.get(kind)
      const model = customSculpture ? customSculpture(kind, side > 0, colors) :
        art && authored ? authoredPiece(authored,kind,side > 0,art) :
        master ? carvedPiece(master, kind, side > 0, colors) : sculpture(kind, side > 0, colors)
      for (const mesh of model.children as T.Mesh<T.BufferGeometry, T.Material>[]) { geo(mesh.geometry); mat(mesh.material) }
      models.set(key, model)
    }
    if (originals) mount.dataset.sculptures = String(originals.size)
    const cornerBack = geo(cornerShape(.448, .342))
    const corner = geo(cornerShape()), dot = geo(new T.CircleGeometry(.12, 24))
    const dotOutline = geo(new T.CircleGeometry(.15, 24))
    const lessonEdge = geo(cornerShape(.466, .307, .125))
    const lessonCorner = geo(cornerShape(.431, .34, .156))
    const keyFrame = createKeyboardFrame()
    const panel = geo(new T.PlaneGeometry(.96, .96))
    const accents = new Map<string, T.MeshBasicMaterial>()
    let lastTexture = '', lastPosition = '', densityKey = '', display = 0, animation = 0
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    function ink(color: string, opacity: number) {
      // Keep overlays in one transparent pass during instruction. Sorting
      // opaque inks by material id could bury the light target under its
      // border and then tint both with the translucent selection square.
      const transparent = !!live.current.lesson || opacity < 1
      const key = color + opacity + transparent
      let cache = accents.get(key)
      if (!cache) {
        cache = mat(new T.MeshBasicMaterial({ color, opacity, transparent, polygonOffset: true, polygonOffsetFactor: -1, depthWrite: false }))
        accents.set(key, cache)
      }
      return cache
    }
    function overlay(node: T.Mesh, height: number) {
      if (live.current.lesson) node.renderOrder = Math.round(height * 1000) - 100
      marks.add(node)
    }
    function paint(at: number, geom: T.BufferGeometry, color: string, opacity: number, height: number, angle = 0) {
      const node = new T.Mesh(geom, ink(color, opacity))
      node.position.copy(world(at)); node.position.y = height
      node.rotation.set(-Math.PI / 2, 0, angle)
      overlay(node, height)
      return node
    }
    function brackets(at: number, color: string, height: number, back?: string) {
      for (let n = 0; n < 4; n++) {
        const angle = n * Math.PI / 2
        const strong = live.current.lesson && !!back
        if (back) paint(at, strong ? lessonEdge : cornerBack, back, 1, height - .004, angle)
        paint(at, strong ? lessonCorner : corner, color, 1, height, angle)
      }
    }
    function figure(at: number, piece: number, ghost: boolean, half: boolean, shadow = false) {
      const pool = shadow ? under : ghost ? ghosts : place
      let node = pool.get(at)
      if (node?.userData.piece !== piece || node.userData.half !== half) {
        if (node) {
          node.removeFromParent()
          if (outlineFinishes) disposeSculptureOutline(node)
        }
        node = models.get(piece)!.clone(true)
        if (shadow || ghost || half) for (const child of node.children as T.Mesh[]) {
          if (shadow) child.material = Array.isArray(child.material)
            ? child.material.map(material => shadowFinish(material, Math.sign(piece)))
            : shadowFinish(child.material, Math.sign(piece))
          else if (ghost) child.material = Array.isArray(child.material)
            ? child.material.map(memoryFinish)
            : memoryFinish(child.material)
          else child.material = Array.isArray(child.material)
            ? child.material.map(splitFinish)
            : splitFinish(child.material)
          child.castShadow = !ghost
        }
        if (outlineFinishes && outline?.kind === Math.abs(piece) && !shadow && !ghost && !half) {
          addSculptureOutline(node, outlineFinishes[piece > 0 ? 'white' : 'black'], stencilFinish)
        }
        node.userData = { at, piece, half }
        pool.set(at, node)
      }
      const centre = world(at, pieceBase)
      if (customSculpture || boardUnits) {
        placeCustomSculpture(node, centre, piece > 0, ghost)
      } else {
        node.position.copy(centre)
        const ownerFacing = piece > 0 ? 0 : Math.PI
        node.rotation.y = art?.frontFacing && Math.abs(piece) !== 2 ? facing : ownerFacing
        if (art) node.scale.set(ghost ? .82 : 1, ghost ? .52 : 1, ghost ? .82 : 1)
        else node.scale.setScalar(ghost ? .69 : .86)
      }
      // Reset by the placement above on every frame, including pooled and moving pieces.
      if (Math.abs(piece) === 1) node.scale.multiplyScalar(pawnScale(live.current.id, '3d'))
      return node
    }
    let disposed = false
    function draw() {
      if (disposed || !mount) return
      const p = live.current, width = mount.clientWidth, height = mount.clientHeight
      if (width < 2 || height < 2) return
      display = devicePixelRatio || 1
      const area = width * height
      const pixelBudget = Math.max(8_000_000, Math.min(16_000_000, area * display ** 2))
      const density = Math.min(Math.max(2, display * 1.5), 4.5, Math.sqrt(pixelBudget / area), maxSide / width, maxSide / height)
      const key = [width, height, density].join(':')
      if (densityKey !== key) {
        densityKey = key
        if (renderer.getPixelRatio() !== density) renderer.setPixelRatio(density)
        renderer.setSize(width, height, false)
        // A 1.35 CSS pixel radius, independent of pixel ratio and the camera angle.
        outlineWidth.set(2.7 / width, 2.7 / height)
        canvas.dataset.dpr = String(display)
        canvas.dataset.samples = String(gl.getParameter(gl.SAMPLES))
      }
      facing = orbit.fit(width, height, { flipped: p.flipped })
      // Put the lesson clue above the capture corners, including on a flipped board.
      const raised = p.lesson && p.badgeTags
      const badgeIcon = raised ? (tag: string) => raisedTag(tag, colors) : p.badgeIcon
      const mapKey = [p.flipped, !!p.lesson, !!p.badgeTags, !!p.drawBadge, !!badgeIcon, p.openRank ?? '-', ...p.cells.map(c => (c.hidden ? '1' : '0') + (c.tag ?? '') + (c.tagStyle ?? ''))].join('/')
      if (mapKey !== lastTexture) {
        lastTexture = mapKey
        faceMaterial.map?.dispose()
        faceMaterial.map = texture({ ...p, badgeIcon }, renderer.capabilities.maxTextureSize >= 2272 ? 256 : 128)
        faceMaterial.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
        faceMaterial.needsUpdate = true
      }
      marks.clear(); people.clear()
      for (const [at, cell] of p.cells.entries()) {
        const clash = p.lesson && cell.tagStyle === 'score'
        if ((cell.fragment || clash) && cell.tag) {
          let material = strips.get(cell.tag)
          if (!material) {
            material = mat(stripLabel(cell.tag, !!clash))
            strips.set(cell.tag, material)
          }
          const label = new T.Sprite(material)
          const seat = p.flipped ? -1 : 1
          const target = !p.lesson && p.targets?.includes(at)
          const height = p.lesson ? T.MathUtils.clamp(13 / camera.zoom, .22, .40) : .195
          label.position.copy(world(at, .042))
          label.position.x += target ? seat * .30 : 0
          label.position.z += seat * (target ? .14 : .36)
          label.scale.set(height * (clash ? 226 : 160) / 104, height, 1)
          label.renderOrder = 20
          marks.add(label)
        }
        if (cell.tag && badgeIcon) {
          const icon = new T.Sprite(badge(cell.tag, badgeIcon))
          const sign = p.flipped ? -1 : 1
          const size = !raised ? T.MathUtils.clamp(13 / camera.zoom, .36, .48)
            : p.frameHighlights ? T.MathUtils.clamp(10 / camera.zoom, .30, .36)
            : T.MathUtils.clamp(16 / camera.zoom, .32, .52)
          icon.position.copy(world(at,.038))
          icon.position.x += sign * (.49 - size / 2)
          icon.position.z += sign * (.5 - size * .6)
          icon.scale.set(size,size,1)
          icon.renderOrder = 20
          marks.add(icon)
        }
        if (cell.layerMarker) {
          const icon = new T.Sprite(badge(cell.layerMarker, layerMarkerCanvas))
          const height = p.lesson ? T.MathUtils.clamp(12 / camera.zoom, .24, .40) : .24
          const width = height * layerMarkerWidth(cell.layerMarker) / 24
          const sign = p.flipped ? -1 : 1
          icon.position.copy(world(at,.045))
          icon.position.x += sign * (.47 - width / 2)
          icon.position.z += sign * (p.lesson ? .5 - height * .53 : .35)
          icon.scale.set(width,height,1)
          icon.renderOrder = 20
          marks.add(icon)
        }
        // In the Market lesson the number is the decision. Keep the two
        // characters readable between the capture corners on a short board.
        if (cell.tag && cell.tagStyle === 'price') {
          let material = quotes.get(cell.tag)
          if (!material) {
            material = mat(priceLabel(cell.tag))
            quotes.set(cell.tag,material)
          }
          const label = new T.Sprite(material)
          const wide = cell.tag.length > 2
          const height = p.lesson ? T.MathUtils.clamp(14 / camera.zoom, .24, wide ? .38 : .48) : .24
          const width = p.lesson ? height * (wide ? 2 : 1.58) : wide ? .48 : .38
          const sign = p.flipped ? -1 : 1
          label.scale.set(width,height,1)
          label.position.copy(world(at,.053))
          if (!p.lesson) label.position.x += sign * (.48 - width/2)
          label.position.z += sign * (p.lesson ? .42 : .34)
          label.renderOrder = 20
          marks.add(label)
        }
        if (cell.piece) {
          const waking = figure(at, cell.piece, false, !!cell.fragment)
          if (cell.shadowPiece) { waking.scale.multiplyScalar(.72); waking.position.x += p.flipped ? .22 : -.22 }
          people.add(waking)
        }
        else if (cell.ghost) group.add(figure(at, cell.ghost, true, false))
        if (cell.shadowPiece) {
          const shade = figure(at, cell.shadowPiece, false, false, true)
          if (cell.piece) {
            const facing = p.flipped ? -1 : 1
            shade.scale.multiplyScalar(.71)
            shade.position.x += facing * .23
            shade.position.z += facing * .10
          }
          people.add(shade)
        }
        if (cell.locked) brackets(at, colors.danger, .038)
      }
      for (const [at, ghost] of ghosts) if (!p.cells[at].ghost || p.cells[at].piece) group.remove(ghost)
      if (p.link) {
        const a = world(p.link.from), b = world(p.link.to)
        const distance = a.distanceTo(b)
        for (const [width, height, color] of [[.075, .047, colors.frame], [.036, .050, colors.signal]] as const) {
          const line = new T.Mesh(panel, ink(color, 1))
          line.position.addVectors(a,b).multiplyScalar(.5)
          line.position.y = height
          line.rotation.set(-Math.PI / 2, 0, Math.atan2(a.z - b.z, b.x - a.x))
          line.scale.set(distance / .96, width / .96, 1)
          overlay(line, height)
        }
      }
      const frameEdge = p.frameHighlights ? colors.targetEdge ?? '#08121d' : undefined
      for (const at of p.accent ?? []) {
        if (!p.frameHighlights) paint(at, panel, colors.signal, .29, .017)
        brackets(at, colors.signal, .028, frameEdge)
      }
      for (const at of p.marked ?? []) {
        if (p.frameHighlights) brackets(at, colors.rim, .021)
        else paint(at, panel, colors.rim, .43, .021)
      }
      for (const at of p.danger ?? []) brackets(at, colors.danger, .03)
      if (p.selected !== undefined) {
        if (!p.frameHighlights) paint(p.selected, panel, colors.signal, .42, .025)
        brackets(p.selected, colors.signal, .037, frameEdge)
      }
      if (p.focus !== undefined) {
        if (p.lesson) keyFrame.show(marks, world(p.focus))
        else brackets(p.focus, '#fff3bb', .041)
      }
      for (const at of p.targets ?? []) {
        const cell = p.cells[at]
        if (cell.captureTarget ?? Boolean(cell.piece || cell.shadowPiece)) {
          brackets(at, colors.target, .044, colors.targetEdge ?? (p.lesson ? '#08121d' : undefined))
        } else {
          const ring = paint(at, dotOutline, '#08121d', .88, .032)
          const middle = paint(at, dot, colors.target, .92, .033)
          if (cell.piece || cell.shadowPiece) {
            const sign = p.flipped ? -1 : 1
            for (const mark of [ring,middle]) {
              mark.position.x -= sign * .32
              mark.position.z += sign * .32
            }
          }
        }
      }
      for (const [a,b] of p.links ?? []) {
        const start = world(a), end = world(b), dx=end.x-start.x, dz=end.z-start.z
        const length = Math.hypot(dx,dz)-.60
        if(length<=0)continue
        for(const [color,width,height] of [['#282637',.095,.048],[colors.signal,.052,.050]] as const) {
          const thread=new T.Mesh(panel,ink(color,1))
          thread.position.set((start.x+end.x)/2,height,(start.z+end.z)/2)
          thread.rotation.set(-Math.PI/2,0,-Math.atan2(dz,dx))
          thread.scale.set(length/.96,width/.96,1)
          overlay(thread, height)
        }
      }
      const newPosition = p.cells.map(c => c.piece ?? 0).join(',')
      const transitions = newPosition !== lastPosition && lastPosition && !reduced.matches
        ? (p.motion ?? []).flatMap(move => {
          const object = place.get(move.to)
          return move.from !== move.to && object && object.parent === people ? [{ object, from: world(move.from, pieceBase), to: world(move.to, pieceBase), wrap: move.wrap ?? 0, offsetZ: move.offsetZ }] : []
        }) : []
      lastPosition = newPosition
      cancelAnimationFrame(animation)
      if (transitions.length) {
        const start = performance.now()
        const crossing = transitions.some(move => move.offsetZ)
        function frame(time: number) {
          const t = Math.max(0, Math.min(1, (time - start) / (crossing ? 350 : 230)))
          for (const { object, from, to, wrap, offsetZ } of transitions) {
            const progress = crossing ? t * t * (3 - 2 * t) : 1 - (1 - t) ** 3
            object.position.lerpVectors(from, to, progress)
            if (offsetZ) object.position.z += offsetZ(progress)
            if (wrap) object.position.x = T.MathUtils.euclideanModulo(object.position.x + 8 * wrap * progress + 4, 8) - 4
            object.position.y += .10 * Math.sin(t * Math.PI)
          }
          renderer.render(scene, camera)
          if (t < 1) animation = requestAnimationFrame(frame)
        }
        animation = requestAnimationFrame(frame)
      } else renderer.render(scene, camera)
      mount.dataset.ready = 'true'
      if (art) mount.dataset.sculpture = art.name
    }
    update.current = draw
    const observer = new ResizeObserver(draw)
    observer.observe(mount)
    const monitor = window.setInterval(() => { if (!document.hidden && display !== devicePixelRatio) draw() }, 600)
    const ray = new T.Raycaster(), cursor = new T.Vector2()
    const modelBounds = new Map<number, T.Box3>(), bounds = new T.Box3()
    function squareAt(event: Pick<PointerEvent, 'clientX' | 'clientY'>, inspect: boolean) {
      const box = canvas.getBoundingClientRect()
      cursor.set(2 * (event.clientX - box.left) / box.width - 1, 1 - 2 * (event.clientY - box.top) / box.height)
      ray.setFromCamera(cursor, camera)
      const onFace = ray.intersectObject(face)[0]
      let square: number | undefined
      if (onFace) {
        const local = group.worldToLocal(onFace.point)
        const x = Math.floor(local.x + 4), y = Math.floor(4 - local.z)
        if (x >= 0 && x < 8 && y >= 0 && y < 8) square = y * 8 + x
      }
      const p = live.current
      if (!p.pickTile && (inspect || square === undefined || !p.targets?.includes(square))) {
        // Only raycast the detailed sculptures under the pointer during hover.
        const candidates = inspect ? people.children.filter(node => {
          const piece: number = node.userData.piece
          let local = modelBounds.get(piece)
          if (!local) {
            local = new T.Box3().setFromObject(models.get(piece)!)
            modelBounds.set(piece, local)
          }
          return ray.ray.intersectsBox(bounds.copy(local).applyMatrix4(node.matrixWorld))
        }) : people.children
        let hit: T.Object3D | null = ray.intersectObjects(candidates, true)[0]?.object ?? null
        while (hit && hit.parent !== people) hit = hit.parent
        if (hit) square = hit.userData.at
      }
      return square
    }
    const touchPoints = new Map<number, { clientX: number; clientY: number }>()
    function trackTouch(event: PointerEvent) {
      if (event.pointerType === 'touch') touchPoints.set(event.pointerId, { clientX: event.clientX, clientY: event.clientY })
    }
    function forgetTouch(event: PointerEvent) {
      touchPoints.delete(event.pointerId)
    }
    function pick(event: PointerEvent) {
      const previous = touchPoints.get(event.pointerId)
      forgetTouch(event)
      // Safari can send a touch release at (0, 0) even when the finger is on the board.
      const point = previous && event.clientX === 0 && event.clientY === 0 ? previous : event
      const square = squareAt(point, false)
      if (square !== undefined) live.current.onPick(square)
    }
    let hoverFrame = 0, latest: PointerEvent | undefined
    function stopHover() {
      cancelAnimationFrame(hoverFrame); hoverFrame = 0; latest = undefined
    }
    function hover(event: PointerEvent) {
      if (event.pointerType === 'touch' || event.buttons) return
      latest = event
      if (!hoverFrame) hoverFrame = requestAnimationFrame(() => {
        hoverFrame = 0
        if (latest) live.current.onInspect?.(squareAt(latest, true))
      })
    }
    function touchInspect(event: PointerEvent) {
      stopHover()
      if (event.pointerType === 'touch') live.current.onInspect?.(squareAt(event, true), true)
    }
    const onLost = (event: Event) => { event.preventDefault(); live.current.onFail() }
    canvas.addEventListener('pointerdown', trackTouch)
    canvas.addEventListener('pointermove', trackTouch)
    canvas.addEventListener('pointercancel', forgetTouch)
    canvas.addEventListener('pointerup', pick)
    if (canInspect) {
      canvas.addEventListener('pointermove', hover)
      canvas.addEventListener('pointerdown', touchInspect)
      canvas.addEventListener('pointerleave', stopHover)
    }
    canvas.addEventListener('webglcontextlost', onLost)
    draw()
    return () => {
      orbit.dispose()
      disposed = true; cancelAnimationFrame(animation); window.clearInterval(monitor); observer.disconnect()
      canvas.removeEventListener('pointerdown', trackTouch)
      canvas.removeEventListener('pointermove', trackTouch)
      canvas.removeEventListener('pointercancel', forgetTouch)
      canvas.removeEventListener('pointerup', pick); canvas.removeEventListener('webglcontextlost', onLost)
      stopHover()
      canvas.removeEventListener('pointermove', hover)
      canvas.removeEventListener('pointerdown', touchInspect)
      canvas.removeEventListener('pointerleave', stopHover)
      mount.removeChild(canvas); faceMaterial.map?.dispose(); sun.shadow.dispose()
      for (const label of strips.values()) label.map?.dispose()
      for (const badge of badges.values()) badge.map?.dispose()
      if (outlineFinishes) for (const node of place.values()) disposeSculptureOutline(node)
      keyFrame.dispose()
      for (const geometry of ownedGeometries) geometry.dispose()
      for (const material of quotes.values()) material.map?.dispose()
      for (const material of ownedMaterials) material.dispose()
      environment?.dispose(); renderer.dispose()
      delete mount.dataset.ready; delete mount.dataset.sculptures; delete mount.dataset.sculpture
      update.current = () => undefined
    }
  }, [customSculpture, art, authored, boardUnits, exposure, outline, source, originals, carved, canInspect])
  useEffect(() => update.current(), [props])
  return <div ref={host} className="ct-canvas" data-testid="board-3d" />
}
