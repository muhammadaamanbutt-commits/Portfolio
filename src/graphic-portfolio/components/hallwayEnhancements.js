import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CircleGeometry,
  DataTexture,
  Group,
  InstancedMesh,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  RGBAFormat,
  SRGBColorSpace,
  Vector3,
} from 'three'

/*
 * Additive hallway features. Nothing here replaces or edits the existing
 * scene: every object is added to its own group under `hallway`, and
 * `dispose()` removes it all again.
 *
 *  - soft plaster wall texture + faint maroon-tinted crown / base shading
 *  - slim parchment wall sconces with a dark red light wash
 *  - dark red ceiling downlights
 *  - drifting dark-red dust motes in the light (GPU-animated single Points draw call)
 *  - very gentle mouse parallax
 *  - nav pill + hint text that follow the poster you are standing at
 */

const LIGHT_RED = 0x8a0f1c    // lamp tips + downlight cores (dark red)
const GLOW_RED = 0x5c0e16     // additive halos and washes (the site's maroon)

// Mouse sway. Lower = calmer. Set PARALLAX_X / PARALLAX_Y to 0 to turn it off.
const PARALLAX_X = 0.45
const PARALLAX_Y = 0.2
const PARALLAX_EASE = 0.04

const HINTS = {
  start: 'SCROLL TO EXPLORE ↓',
  travel: 'KEEP GOING ↓',
  near: 'SELECT THE FRAMED WORK',
  focused: 'PRESS ESC TO RETURN',
  end: 'END OF THE HALL · BACK TO START ↑',
}

const TOUCH_HINTS = {
  start: 'SWIPE UP TO EXPLORE ↓',
  travel: 'KEEP GOING ↓',
  near: 'TAP THE FRAMED WORK',
  focused: 'TAP RETURN TO LEAVE',
  end: 'END OF THE HALL · BACK TO START ↑',
}

export function addHallwayEnhancements({
  renderer,
  camera,
  lookTarget,
  hallway,
  section,
  posters,
  dims,
  glowTexture,
  wallMaterial,
  isFocused = () => false,
  getBounds,
  prefersReducedMotion,
  isFinePointer,
  tier = 'high',
  touch = false,
}) {
  const { width: W, height: H, length: L, centerZ } = dims
  const hints = touch ? TOUCH_HINTS : HINTS
  const lowTier = tier === 'low'
  const liteTargets = [] // objects the governor hides when the device is struggling
  const mediumTier = tier === 'medium'
  const half = W / 2
  const root = new Group()
  root.name = 'hallway-enhancements'
  hallway.add(root)

  const geometries = []
  const materials = []
  const textures = []
  const track = (list, item) => { list.push(item); return item }
  const geo = g => track(geometries, g)
  const mat = m => track(materials, m)
  const anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4)
  const reduceMotion = prefersReducedMotion ?? window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const finePointer = isFinePointer ?? window.matchMedia('(pointer: fine)').matches
  const readBounds = getBounds || (() => renderer.domElement.getBoundingClientRect())

  const makeCanvas = (w, h) => {
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    return { canvas, ctx: canvas.getContext('2d') }
  }
  const toTexture = (canvas, useAnisotropy = true) => {
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    if (useAnisotropy) texture.anisotropy = anisotropy
    return track(textures, texture)
  }
  // Wall planes in this scene face into the hall with rotation.y = ±90°.
  const faceInward = side => (side < 0 ? Math.PI / 2 : -Math.PI / 2)
  const sides = [-1, 1]
  const dummy = new Object3D()

  /* ---------- 1. soft plaster texture via DataTexture (fast LCG PRNG; avoids Canvas 2D + Math.random overhead) ---------- */
  {
    const size = 256
    const data = new Uint8Array(size * size * 4)
    let seed = 0x5c0e16
    for (let i = 0; i < data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      const v = 249 + ((seed >>> 29) % 7)
      data[i] = v
      data[i + 1] = v
      data[i + 2] = v
      data[i + 3] = 255
    }
    const plaster = track(textures, new DataTexture(data, size, size, RGBAFormat))
    plaster.colorSpace = SRGBColorSpace
    plaster.magFilter = LinearFilter
    plaster.minFilter = LinearMipmapLinearFilter
    plaster.generateMipmaps = true
    plaster.wrapS = plaster.wrapT = RepeatWrapping
    plaster.repeat.set(L / 3, H / 3)
    plaster.anisotropy = anisotropy
    plaster.needsUpdate = true
    wallMaterial.map = plaster
    wallMaterial.needsUpdate = true
  }

  /* ---------- 2. maroon crown shadow + base shading (1px-wide gradient + InstancedMesh) ---------- */
  {
    const gradient = stops => {
      const { canvas, ctx } = makeCanvas(1, 128)
      const g = ctx.createLinearGradient(0, 0, 0, 128)
      for (let i = 0; i < stops.length; i += 1) g.addColorStop(stops[i][0], stops[i][1])
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 1, 128)
      return toTexture(canvas, false)
    }
    const shadeMaterial = map => mat(new MeshBasicMaterial({
      map, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }))
    const crown = shadeMaterial(gradient([[0, 'rgba(60,10,16,0.22)'], [0.45, 'rgba(60,10,16,0.07)'], [1, 'rgba(60,10,16,0)']]))
    const base = shadeMaterial(gradient([[0, 'rgba(60,10,16,0)'], [1, 'rgba(60,10,16,0.12)']]))
    const crownMesh = new InstancedMesh(geo(new PlaneGeometry(L, 1.1)), crown, 2)
    const baseMesh = new InstancedMesh(geo(new PlaneGeometry(L, 2.2)), base, 2)
    dummy.scale.set(1, 1, 1)
    for (let s = 0; s < sides.length; s += 1) {
      const side = sides[s]
      const x = side * (half - 0.01)
      const ry = faceInward(side)
      dummy.rotation.set(0, ry, 0)
      dummy.position.set(x, H / 2 - 0.55, centerZ)
      dummy.updateMatrix()
      crownMesh.setMatrixAt(s, dummy.matrix)
      dummy.position.set(x, -H / 2 + 1.1, centerZ)
      dummy.updateMatrix()
      baseMesh.setMatrixAt(s, dummy.matrix)
    }
    crownMesh.frustumCulled = false
    baseMesh.frustumCulled = false
    root.add(crownMesh, baseMesh)
    track(geometries, crownMesh)
    track(geometries, baseMesh)
  }

  /* ---------- 3. dark red ceiling downlights (two instanced draw calls) ---------- */
  {
    const zs = []
    for (let z = -6; z > -L + 12; z -= 8) zs.push(z)
    const count = zs.length * 2
    const dots = new InstancedMesh(
      geo(new CircleGeometry(0.075, 20)),
      mat(new MeshBasicMaterial({ color: LIGHT_RED, toneMapped: false })),
      count,
    )
    const halos = new InstancedMesh(
      geo(new PlaneGeometry(1, 1)),
      mat(new MeshBasicMaterial({
        map: glowTexture, color: GLOW_RED, transparent: true, opacity: 0.6,
        blending: AdditiveBlending, depthWrite: false, toneMapped: false,
      })),
      count,
    )
    let i = 0
    for (let zi = 0; zi < zs.length; zi += 1) {
      const z = zs[zi]
      for (let si = 0; si < sides.length; si += 1) {
        const side = sides[si]
        dummy.rotation.set(Math.PI / 2, 0, 0)
        dummy.scale.set(1, 1, 1)
        dummy.position.set(side * (half - 0.55), H / 2 - 0.008, z)
        dummy.updateMatrix()
        dots.setMatrixAt(i, dummy.matrix)
        dummy.scale.set(1.15, 1.15, 1)
        dummy.position.y = H / 2 - 0.012
        dummy.updateMatrix()
        halos.setMatrixAt(i, dummy.matrix)
        i += 1
      }
    }
    dots.frustumCulled = false
    halos.frustumCulled = false
    root.add(dots)
    if (!lowTier) { root.add(halos); liteTargets.push(halos) } // additive halos are large-overdraw: off on low
    track(geometries, dots)
    track(geometries, halos)
  }

  /* ---------- 4. parchment sconces via InstancedMesh (20 meshes -> 3 draw calls) ---------- */
  {
    const lampMaterial = mat(new MeshStandardMaterial({ color: 0xe6d8b4, roughness: 0.5, metalness: 0.05 }))
    const tipMaterial = mat(new MeshBasicMaterial({ color: LIGHT_RED, toneMapped: false }))
    const washMaterial = mat(new MeshBasicMaterial({
      map: glowTexture, color: GLOW_RED, transparent: true, opacity: 0.5,
      blending: AdditiveBlending, depthWrite: false, toneMapped: false,
    }))
    const spots = [[-1, -35], [-1, -67], [1, -15], [1, -55], [1, -67]]
    const washes = new InstancedMesh(geo(new PlaneGeometry(3.4, 4.8)), washMaterial, spots.length)
    const lamps = new InstancedMesh(geo(new BoxGeometry(0.26, 0.62, 0.1)), lampMaterial, spots.length)
    const tips = new InstancedMesh(geo(new BoxGeometry(0.2, 0.03, 0.03)), tipMaterial, spots.length * 2)

    const parentMatrix = new Matrix4()
    const localMatrix = new Matrix4()
    const instanceMatrix = new Matrix4()
    dummy.scale.set(1, 1, 1)

    for (let i = 0; i < spots.length; i += 1) {
      const [side, z] = spots[i]
      dummy.position.set(side * (half - 0.1), 0.55, z)
      dummy.rotation.set(0, faceInward(side), 0)
      dummy.updateMatrix()
      parentMatrix.copy(dummy.matrix)

      localMatrix.makeTranslation(0, 0.25, 0.012)
      instanceMatrix.multiplyMatrices(parentMatrix, localMatrix)
      washes.setMatrixAt(i, instanceMatrix)

      localMatrix.makeTranslation(0, 0, 0.06)
      instanceMatrix.multiplyMatrices(parentMatrix, localMatrix)
      lamps.setMatrixAt(i, instanceMatrix)

      localMatrix.makeTranslation(0, 0.32, 0.115)
      instanceMatrix.multiplyMatrices(parentMatrix, localMatrix)
      tips.setMatrixAt(i * 2, instanceMatrix)

      localMatrix.makeTranslation(0, -0.32, 0.115)
      instanceMatrix.multiplyMatrices(parentMatrix, localMatrix)
      tips.setMatrixAt(i * 2 + 1, instanceMatrix)
    }

    washes.frustumCulled = false
    lamps.frustumCulled = false
    tips.frustumCulled = false
    root.add(lamps, tips)
    if (!lowTier) { root.add(washes); liteTargets.push(washes) } // additive sconce washes: off on low
    track(geometries, washes)
    track(geometries, lamps)
    track(geometries, tips)
  }

  /* ---------- 5. drifting dust motes (GPU vertex animation; zero per-frame CPU loop/upload) ---------- */
  const dustUniforms = { uTime: { value: 0 } }
  {
    const count = lowTier ? 0 : mediumTier ? 60 : 110
    const positions = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() * 2 - 1) * (half - 0.6)
      positions[i * 3 + 1] = (Math.random() * 2 - 1) * (H / 2 - 0.5)
      positions[i * 3 + 2] = -Math.random() * (L - 8)
      phase[i] = Math.random() * Math.PI * 2
    }
    const geometry = geo(new BufferGeometry())
    geometry.setAttribute('position', new BufferAttribute(positions, 3))
    geometry.setAttribute('aPhase', new BufferAttribute(phase, 1))
    const material = mat(new PointsMaterial({
      map: glowTexture, color: GLOW_RED, size: 0.3, transparent: true, opacity: 0.4,
      blending: AdditiveBlending, depthWrite: false, toneMapped: false, sizeAttenuation: true,
    }))
    material.customProgramCacheKey = () => 'hallway-dust-motes'
    material.onBeforeCompile = shader => {
      shader.uniforms.uTime = dustUniforms.uTime
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nattribute float aPhase;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.x += sin(uTime + aPhase) * 0.25;\ntransformed.y += sin(uTime * 1.3 + aPhase * 2.0) * 0.18;\ntransformed.z += cos(uTime * 0.8 + aPhase) * 0.3;',
        )
    }
    const motes = new Points(geometry, material)
    motes.frustumCulled = false
    if (count > 0) { root.add(motes); liteTargets.push(motes) }
  }

  /* ---------- 6. parallax + poster-aware nav ---------- */
  const aim = new Vector3()
  const useParallax = finePointer && !reduceMotion
  let mx = 0
  let my = 0
  let px = 0
  let py = 0
  const onWindowPointer = event => {
    const bounds = readBounds()
    if (!bounds.width || !bounds.height) return
    mx = MathUtils.clamp(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -1, 1)
    my = MathUtils.clamp(((event.clientY - bounds.top) / bounds.height) * 2 - 1, -1, 1)
  }
  if (useParallax) window.addEventListener('pointermove', onWindowPointer, { passive: true })

  const buttons = section ? [...section.querySelectorAll('.hallway-project-button')] : []
  const hint = section ? section.querySelector('.hallway-preview__hint') : null
  const posterCenters = posters.map(poster => poster.z + 5)
  let lastNear = -2
  let lastState = ''
  let lastSyncZ = NaN
  let lastSyncFocused = null
  const syncNav = () => {
    const z = camera.position.z
    const focused = Boolean(isFocused())
    if (z === lastSyncZ && focused === lastSyncFocused) return
    lastSyncZ = z
    lastSyncFocused = focused

    let near = -1
    for (let i = 0; i < posterCenters.length; i += 1) {
      if (Math.abs(z - posterCenters[i]) < 4.5) near = i
    }
    if (near !== lastNear) {
      lastNear = near
      for (let i = 0; i < buttons.length; i += 1) {
        if (i === near) buttons[i].setAttribute('data-near', 'true')
        else buttons[i].removeAttribute('data-near')
      }
    }
    const state = focused ? 'focused' : near >= 0 ? 'near' : z < -(L - 17) ? 'end' : z < -1 ? 'travel' : 'start'
    if (state !== lastState && hint) {
      lastState = state
      hint.textContent = hints[state]
    }
  }

  const update = (now = performance.now()) => {
    const focused = Boolean(isFocused())
    const targetX = useParallax && !focused ? mx : 0
    const targetY = useParallax && !focused ? my : 0
    px += (targetX - px) * PARALLAX_EASE
    py += (targetY - py) * PARALLAX_EASE
    aim.set(lookTarget.x + px * PARALLAX_X, lookTarget.y - py * PARALLAX_Y, lookTarget.z)
    if (!reduceMotion) dustUniforms.uTime.value = now * 0.00035
    syncNav()
  }

  const dispose = () => {
    window.removeEventListener('pointermove', onWindowPointer)
    for (let i = 0; i < buttons.length; i += 1) buttons[i].removeAttribute('data-near')
    if (hint) hint.textContent = hints.start
    hallway.remove(root)
    wallMaterial.map = null
    wallMaterial.needsUpdate = true
    for (let i = 0; i < geometries.length; i += 1) geometries[i].dispose()
    for (let i = 0; i < materials.length; i += 1) materials[i].dispose()
    for (let i = 0; i < textures.length; i += 1) textures[i].dispose()
  }

  const setLite = () => { for (let i = 0; i < liteTargets.length; i += 1) liteTargets[i].visible = false }

  return { aim, update, dispose, setLite }
}