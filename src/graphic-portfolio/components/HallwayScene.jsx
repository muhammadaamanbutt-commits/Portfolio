import { memo, useCallback, useEffect, useRef, useState } from 'react'
import {
  ACESFilmicToneMapping,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  Euler,
  Fog,
  FrontSide,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Raycaster,
  RGBAFormat,
  Scene,
  SpotLight,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { addHallwayEnhancements } from './hallwayEnhancements'
import { createFrameGovernor } from './hallwayGovernor.js'

gsap.registerPlugin(ScrollTrigger)

const POSTERS = [
  { id: 'nightpulse', title: 'NightPulse', image: '/1.webp', side: 'left', z: -15 },
  { id: 'ember-ash', title: 'Ember & Ash', image: '/2.webp', side: 'right', z: -35 },
  { id: 'ferro-coffee', title: 'Ferro Coffee', image: '/3.webp', side: 'left', z: -55 },
]

// Precompute numeric constants for the hot scroll-camera loop (avoids object lookups/closures per tick).
const POSTER_CAMERA_DATA = POSTERS.map(poster => ({
  side: poster.side === 'left' ? -1 : 1,
  centerZ: poster.z + 5,
}))

// Everything here comes from the site's own palette: ash, parchment, maroon, crimson.
const PALETTE = {
  ash: 0xcfc7be,
  parchment: 0xf3e2b8,
  maroon: 0x5c0e16,
  crimson: 0xc81e2c,
  ember: 0x8a0f1c,       // poster hover glow (dark red)
  wall: 0xbfb6ab,
  floor: 0xb2a89d,
  ceiling: 0xcfc6bb,
  trim: 0xcdbf9f,        // muted parchment trim
  reveal: 0xa89e93,      // deeper ash for rails and joints
  endWall: 0xd9d0c5,
  portal: 0xe0d5bb,
  lightRed: 0x8a0f1c,
  glowRed: 0x5c0e16,
}

const EXPOSURE = 0.92
const FILL_LIGHT = 1.3
const KEY_LIGHT = 0.9

const POSTER_DRIFT = 0.7
const POSTER_LOOK = 1.1
const POSTER_REACH = 16

function makeMaterial(color, roughness = 0.82, metalness = 0.02) {
  return new MeshStandardMaterial({ color, roughness, metalness })
}

// Merge multiple static indexed geometries (with optional transforms & UV atlas slices) into one draw call.
function mergeStaticGeometries(items, disposeSources = true) {
  let vertexCount = 0
  let indexCount = 0
  for (let i = 0; i < items.length; i += 1) {
    const g = items[i].geometry
    vertexCount += g.attributes.position.count
    indexCount += g.index ? g.index.count : g.attributes.position.count
  }

  const positions = new Float32Array(vertexCount * 3)
  const normals = new Float32Array(vertexCount * 3)
  const uvs = new Float32Array(vertexCount * 2)
  const indices = vertexCount > 65535 ? new Uint32Array(indexCount) : new Uint16Array(indexCount)

  const mat4 = new Matrix4()
  const rotMat = new Matrix4()
  const euler = new Euler()
  const posVec = new Vector3()
  const normVec = new Vector3()
  let vOffset = 0
  let iOffset = 0

  for (let i = 0; i < items.length; i += 1) {
    const { geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, uvRect } = items[i]
    const hasRot = Boolean(rx || ry || rz)
    if (hasRot) {
      euler.set(rx, ry, rz)
      mat4.makeRotationFromEuler(euler)
      rotMat.copy(mat4)
    } else {
      mat4.identity()
    }
    mat4.setPosition(x, y, z)

    const posAttr = geometry.attributes.position
    const normAttr = geometry.attributes.normal
    const uvAttr = geometry.attributes.uv
    const count = posAttr.count

    for (let v = 0; v < count; v += 1) {
      const dst3 = (vOffset + v) * 3
      posVec.fromBufferAttribute(posAttr, v).applyMatrix4(mat4)
      positions[dst3] = posVec.x
      positions[dst3 + 1] = posVec.y
      positions[dst3 + 2] = posVec.z

      if (normAttr) {
        normVec.fromBufferAttribute(normAttr, v)
        if (hasRot) normVec.applyMatrix4(rotMat).normalize()
        normals[dst3] = normVec.x
        normals[dst3 + 1] = normVec.y
        normals[dst3 + 2] = normVec.z
      }

      if (uvAttr) {
        const dst2 = (vOffset + v) * 2
        let u = uvAttr.getX(v)
        let w = uvAttr.getY(v)
        if (uvRect) {
          u = uvRect[0] + u * (uvRect[2] - uvRect[0])
          w = uvRect[1] + w * (uvRect[3] - uvRect[1])
        }
        uvs[dst2] = u
        uvs[dst2 + 1] = w
      }
    }

    if (geometry.index) {
      const idx = geometry.index
      for (let k = 0; k < idx.count; k += 1) {
        indices[iOffset + k] = idx.getX(k) + vOffset
      }
      iOffset += idx.count
    } else {
      for (let k = 0; k < count; k += 1) {
        indices[iOffset + k] = vOffset + k
      }
      iOffset += count
    }
    vOffset += count
  }

  if (disposeSources) {
    const disposedSet = new Set()
    for (let i = 0; i < items.length; i += 1) {
      const g = items[i].geometry
      if (!disposedSet.has(g)) {
        disposedSet.add(g)
        g.dispose()
      }
    }
  }

  const merged = new BufferGeometry()
  merged.setAttribute('position', new BufferAttribute(positions, 3))
  merged.setAttribute('normal', new BufferAttribute(normals, 3))
  merged.setAttribute('uv', new BufferAttribute(uvs, 2))
  merged.setIndex(new BufferAttribute(indices, 1))
  merged.computeBoundingSphere()
  return merged
}

// Create a PlaneGeometry whose UVs are sliced into a texture atlas rectangle [u0, v0, u1, v1].
function makeSlicedPlaneGeometry(width, height, uvRect) {
  const geometry = new PlaneGeometry(width, height)
  const uv = geometry.attributes.uv
  for (let i = 0; i < uv.count; i += 1) {
    const u = uv.getX(i)
    const v = uv.getY(i)
    uv.setXY(i, uvRect[0] + u * (uvRect[2] - uvRect[0]), uvRect[1] + v * (uvRect[3] - uvRect[1]))
  }
  return geometry
}

const HallwayScene = memo(function HallwayScene({ profile, onProjectSelect, onSceneReady, onFallback }) {
  const touch = Boolean(profile?.touch)
  // Tier and touch are read once when the effect runs; the parent remounts via key={tier} if the tier changes.
  const profileRef = useRef({ touch, tier: profile?.tier ?? 'high' })
  const onFallbackRef = useRef(onFallback)
  const sectionRef = useRef(null)
  const mountRef = useRef(null)
  const actionsRef = useRef(null)
  const [focusedId, setFocusedId] = useState(null)
  const [atEnd, setAtEnd] = useState(false)
  const progressRef = useRef(null)

  // Keep latest callbacks in refs so parent prop identity changes never rebuild the WebGL context.
  const onProjectSelectRef = useRef(onProjectSelect)
  const onSceneReadyRef = useRef(onSceneReady)
  useEffect(() => {
    onProjectSelectRef.current = onProjectSelect
    onSceneReadyRef.current = onSceneReady
    onFallbackRef.current = onFallback
  }, [onProjectSelect, onSceneReady, onFallback])

  useEffect(() => {
    const mount = mountRef.current
    const section = sectionRef.current
    if (!mount || !section) return undefined
    const { touch: isTouch, tier: qTier } = profileRef.current

    let renderer
    try {
      renderer = new WebGLRenderer({
        antialias: true,
        alpha: false,
        stencil: false, // Unused in this scene; saves GPU framebuffer memory.
        // 'default' avoids the ~0.5-1s hybrid-GPU dGPU wake-up stall on Windows laptops while keeping 60fps.
        powerPreference: 'default',
      })
    } catch {
      mount.dataset.webgl = 'unavailable'
      section.classList.add('is-static-fallback')
      return undefined
    }

    const scene = new Scene()
    scene.background = new Color(PALETTE.ash)
    scene.fog = new Fog(PALETTE.ash, 38, 100)

    const camera = new PerspectiveCamera(58, 1, 0.1, 120)
    const updateCameraFOV = () => {
      const aspect = camera.aspect
      let fov = 58
      if (aspect < 1) {
        const hFov = (62 * Math.PI) / 180
        const vFov = (2 * Math.atan(Math.tan(hFov / 2) / aspect) * 180) / Math.PI
        fov = Math.min(82, Math.max(72, vFov))
      } else if (aspect < 1.35) fov = Math.min(72, Math.max(58, 58 + (1.35 - aspect) * 20))
      else if (aspect > 2.1) fov = 54 - Math.min(1, (aspect - 2.1) / 0.6) * 2
      if (Math.abs(camera.fov - fov) > 0.01) camera.fov = fov
    }
    camera.position.set(0, 0, 0)
    const lookTarget = new Vector3(0, 0, -12)

    const anisoCap = qTier === 'low' ? 1 : qTier === 'medium' ? 2 : 4
    const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), anisoCap)
    const lowPowerDevice = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4)
    const dprCap = qTier === 'low' ? 1 : qTier === 'medium' ? 1.25 : 1.5
    renderer.setPixelRatio(qTier === 'high' && lowPowerDevice ? 1 : Math.min(window.devicePixelRatio || 1, dprCap))
    renderer.shadowMap.enabled = false
    renderer.outputColorSpace = SRGBColorSpace
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = EXPOSURE
    renderer.domElement.className = 'hallway-canvas'
    renderer.domElement.setAttribute('aria-label', isTouch
      ? 'Interactive three-dimensional hallway. Swipe to travel through the gallery, or select a project below.'
      : 'Interactive three-dimensional hallway. Scroll to travel through the gallery, or select a project below.')
    renderer.domElement.setAttribute('role', 'img')
    mount.appendChild(renderer.domElement)

    // Touch browsers drop WebGL contexts when a tab is backgrounded. Allow a moment to restore, otherwise show the 2D list.
    let lostTimer = 0
    const onContextLost = event => {
      event.preventDefault()
      window.clearTimeout(lostTimer)
      lostTimer = window.setTimeout(() => onFallbackRef.current?.('context-lost'), 3000)
    }
    const onContextRestored = () => window.clearTimeout(lostTimer)
    if (isTouch) {
      renderer.domElement.addEventListener('webglcontextlost', onContextLost)
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored)
    }

    // Track disposable resources cleanly in dedicated lists (prevents leaks & redundant disposal).
    const trackedGeometries = []
    const trackedMaterials = []
    const trackedTextures = []
    const trackGeo = g => { trackedGeometries.push(g); return g }
    const trackMat = m => { trackedMaterials.push(m); return m }
    const trackTex = t => { trackedTextures.push(t); return t }

    const hallwayWidth = 8
    const hallwayHeight = 6
    const hallwayLength = 80
    const posterWidth = 3.2
    const posterHeight = 4.5
    const corridorCenterZ = -hallwayLength / 2 + 5

    const hallway = new Group()
    const posterGroups = []
    const posterMeshes = []
    const imageMeshes = []
    const frameMaterials = []
    const spotLights = []

    const wallMaterial = trackMat(makeMaterial(PALETTE.wall, 0.94, 0))
    const ceilingMaterial = trackMat(makeMaterial(PALETTE.ceiling, 0.9, 0))
    const floorMaterial = trackMat(makeMaterial(PALETTE.floor, 0.82, 0.01))

    const floorCeilingGeometry = trackGeo(new PlaneGeometry(hallwayWidth, hallwayLength))
    const floor = new Mesh(floorCeilingGeometry, floorMaterial)
    floor.rotation.x = -Math.PI / 2
    floor.position.set(0, -hallwayHeight / 2, corridorCenterZ)
    hallway.add(floor)

    const ceiling = new Mesh(floorCeilingGeometry, ceilingMaterial)
    ceiling.rotation.x = Math.PI / 2
    ceiling.position.set(0, hallwayHeight / 2, corridorCenterZ)
    hallway.add(ceiling)

    const wallGeometry = trackGeo(new PlaneGeometry(hallwayLength, hallwayHeight))
    const leftWall = new Mesh(wallGeometry, wallMaterial)
    leftWall.rotation.y = Math.PI / 2
    leftWall.position.set(-hallwayWidth / 2, 0, corridorCenterZ)
    hallway.add(leftWall)

    const rightWall = new Mesh(wallGeometry, wallMaterial)
    rightWall.rotation.y = -Math.PI / 2
    rightWall.position.set(hallwayWidth / 2, 0, corridorCenterZ)
    hallway.add(rightWall)

    // Batch static architectural trims into 1 draw call per material instead of 40+ individual meshes.
    const revealMaterial = trackMat(makeMaterial(PALETTE.reveal, 0.88, 0.015))
    const brassMaterial = trackMat(makeMaterial(PALETTE.trim, 0.55, 0.04))
    const coveLightMaterial = trackMat(new MeshBasicMaterial({ color: PALETTE.lightRed, toneMapped: false }))
    const wallJointMaterial = trackMat(makeMaterial(PALETTE.reveal, 0.96, 0))
    const innerFrameMaterial = trackMat(makeMaterial(PALETTE.reveal, 0.68, 0.08))

    const revealItems = []
    const brassItems = []
    const coveItems = []
    const jointItems = []

    const revealRailGeometry = new BoxGeometry(0.075, 0.055, hallwayLength - 2.2)
    const upperRailGeometry = new BoxGeometry(0.07, 0.035, hallwayLength - 2.2)
    const baseboardGeometry = new BoxGeometry(0.075, 0.14, hallwayLength - 2.2)
    const pilasterGeometry = new BoxGeometry(0.11, 4.85, 0.13)
    const pilasterInlayGeometry = new BoxGeometry(0.018, 4.55, 0.018)
    const ceilingRevealGeometry = new BoxGeometry(0.028, 0.025, hallwayLength - 2.2)
    const coveLightGeometry = new BoxGeometry(0.035, 0.012, hallwayLength - 3.2)
    const wallJointGeometry = new BoxGeometry(0.025, 3.95, 0.035)
    const floorBorderGeometry = new BoxGeometry(0.018, 0.012, hallwayLength - 3.2)
    const thresholdGeometry = new BoxGeometry(hallwayWidth - 0.55, 0.024, 0.045)

    const pilasterZs = [-5, -25, -45, -65]
    const jointZs = [-10, -30, -50, -70]
    for (let s = 0; s < 2; s += 1) {
      const side = s === 0 ? -1 : 1
      brassItems.push({ geometry: ceilingRevealGeometry, x: side * (hallwayWidth / 2 - 0.85), y: hallwayHeight / 2 - 0.035, z: corridorCenterZ })
      coveItems.push({ geometry: coveLightGeometry, x: side * (hallwayWidth / 2 - 1.02), y: hallwayHeight / 2 - 0.075, z: corridorCenterZ })
      revealItems.push({ geometry: revealRailGeometry, x: side * (hallwayWidth / 2 - 0.035), y: -2.28, z: corridorCenterZ })
      revealItems.push({ geometry: baseboardGeometry, x: side * (hallwayWidth / 2 - 0.045), y: -2.91, z: corridorCenterZ })
      brassItems.push({ geometry: upperRailGeometry, x: side * (hallwayWidth / 2 - 0.04), y: 2.28, z: corridorCenterZ })
      revealItems.push({ geometry: floorBorderGeometry, x: side * (hallwayWidth / 2 - 0.28), y: -2.965, z: corridorCenterZ })

      for (let i = 0; i < pilasterZs.length; i += 1) {
        const z = pilasterZs[i]
        revealItems.push({ geometry: pilasterGeometry, x: side * (hallwayWidth / 2 - 0.045), y: 0, z })
        brassItems.push({ geometry: pilasterInlayGeometry, x: side * (hallwayWidth / 2 - 0.105), y: 0, z })
      }
      for (let i = 0; i < jointZs.length; i += 1) {
        jointItems.push({ geometry: wallJointGeometry, x: side * (hallwayWidth / 2 - 0.018), y: 0, z: jointZs[i] })
      }
    }

    for (let i = 0; i < POSTERS.length; i += 1) {
      const posterZ = POSTERS[i].z
      brassItems.push({ geometry: thresholdGeometry, x: 0, y: -2.974, z: posterZ - 0.11 })
      brassItems.push({ geometry: thresholdGeometry, x: 0, y: -2.974, z: posterZ + 0.11 })
    }

    const portalZ = -hallwayLength + 5.30
    // A framed architectural portal, scaled to leave a generous plaster margin around it.
    const portalSideGeometry = new BoxGeometry(0.075, 4.55, 0.11)
    const portalTopGeometry = new BoxGeometry(5.9, 0.075, 0.11)
    const portalBottomGeometry = new BoxGeometry(5.9, 0.075, 0.11)
    brassItems.push({ geometry: portalSideGeometry, x: -2.9, y: 0.08, z: portalZ })
    brassItems.push({ geometry: portalSideGeometry, x: 2.9, y: 0.08, z: portalZ })
    brassItems.push({ geometry: portalTopGeometry, x: 0, y: 2.355, z: portalZ })
    revealItems.push({ geometry: portalBottomGeometry, x: 0, y: -2.195, z: portalZ })

    const innerZ = portalZ + 0.055
    const innerSideGeometry = new BoxGeometry(0.028, 4.12, 0.07)
    const innerEdgeGeometry = new BoxGeometry(5.52, 0.028, 0.07)
    const innerFrameMesh = new Mesh(
      trackGeo(mergeStaticGeometries([
        { geometry: innerSideGeometry, x: -2.71, y: 0.08, z: innerZ },
        { geometry: innerSideGeometry, x: 2.71, y: 0.08, z: innerZ },
        { geometry: innerEdgeGeometry, x: 0, y: 2.14, z: innerZ },
        { geometry: innerEdgeGeometry, x: 0, y: -1.98, z: innerZ },
      ])),
      innerFrameMaterial,
    )

    const revealMesh = new Mesh(trackGeo(mergeStaticGeometries(revealItems)), revealMaterial)
    const brassMesh = new Mesh(trackGeo(mergeStaticGeometries(brassItems)), brassMaterial)
    const coveMesh = new Mesh(trackGeo(mergeStaticGeometries(coveItems)), coveLightMaterial)
    const jointMesh = new Mesh(trackGeo(mergeStaticGeometries(jointItems)), wallJointMaterial)
    hallway.add(revealMesh, brassMesh, coveMesh, jointMesh, innerFrameMesh)

    // 256x256 radial glow texture (4x smaller than 512x512; bilinear filtering keeps gradient identical).
    const glowCanvas = document.createElement('canvas')
    glowCanvas.width = 256
    glowCanvas.height = 256
    const glowContext = glowCanvas.getContext('2d')
    const radialGlow = glowContext.createRadialGradient(128, 128, 12, 128, 128, 125)
    radialGlow.addColorStop(0, 'rgba(255, 255, 255, 0.72)')
    radialGlow.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)')
    radialGlow.addColorStop(1, 'rgba(255, 255, 255, 0)')
    glowContext.fillStyle = radialGlow
    glowContext.fillRect(0, 0, 256, 256)
    const glowTexture = trackTex(new CanvasTexture(glowCanvas))

    const glowMaterial = trackMat(new MeshBasicMaterial({
      map: glowTexture, color: 0xc79a98, transparent: true, depthWrite: false, toneMapped: false,
    }))
    const portalHalo = new Mesh(trackGeo(new PlaneGeometry(7.2, 5.2)), glowMaterial)
    portalHalo.position.set(0, 0.08, -hallwayLength + 5.31)
    hallway.add(portalHalo)

    // Merge the 3 floor glow pools into 1 draw call and use FrontSide (always viewed from above).
    const floorGlowMaterial = trackMat(new MeshBasicMaterial({
      map: glowTexture,
      color: PALETTE.glowRed,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      toneMapped: false,
      side: FrontSide,
    }))
    const floorPoolGeometry = new PlaneGeometry(3.9, 5.8)
    const floorGlowMesh = new Mesh(
      trackGeo(mergeStaticGeometries(
        POSTERS.map(poster => ({
          geometry: floorPoolGeometry,
          x: 0,
          y: -2.958,
          z: poster.z + 0.45,
          rx: -Math.PI / 2,
        })),
      )),
      floorGlowMaterial,
    )
    hallway.add(floorGlowMesh)

    const endWall = new Mesh(
      trackGeo(new PlaneGeometry(hallwayWidth, hallwayHeight)),
      trackMat(makeMaterial(PALETTE.endWall, 0.96, 0)),
    )
    endWall.position.set(0, 0, -hallwayLength + 5.15)
    hallway.add(endWall)

    const portalBacking = new Mesh(
      trackGeo(new PlaneGeometry(6.0, 4.62)),
      trackMat(makeMaterial(PALETTE.portal, 0.94, 0)),
    )
    portalBacking.position.set(0, 0.08, -hallwayLength + 5.28)
    hallway.add(portalBacking)

    // Dark bronze-maroon outer surround with a softly illuminated inset reveal.
    const surroundMaterial = trackMat(makeMaterial(0x49362b, 0.42, 0.24))
    const surroundSide = new BoxGeometry(0.14, 4.5, 0.16)
    const surroundEdge = new BoxGeometry(5.95, 0.14, 0.16)
    const surroundMesh = new Mesh(trackGeo(mergeStaticGeometries([
      { geometry: surroundSide, x: -2.9, y: 0.08, z: -hallwayLength + 5.39 },
      { geometry: surroundSide, x: 2.9, y: 0.08, z: -hallwayLength + 5.39 },
      { geometry: surroundEdge, x: 0, y: 2.26, z: -hallwayLength + 5.39 },
      { geometry: surroundEdge, x: 0, y: -2.10, z: -hallwayLength + 5.39 },
    ])), surroundMaterial)
    hallway.add(surroundMesh)

    // A high-resolution panel atlas recreates the reference's illuminated stone,
    // horizontal slab joints, paired fluted details and centered sign typography.
    const signatureCanvas = document.createElement('canvas')
    signatureCanvas.width = 1200
    signatureCanvas.height = 900
    const signatureContext = signatureCanvas.getContext('2d')
    const panelGradient = signatureContext.createLinearGradient(0, 0, 1200, 900)
    panelGradient.addColorStop(0, '#f5eee2')
    panelGradient.addColorStop(0.5, '#e9dfcf')
    panelGradient.addColorStop(1, '#f4ecdf')
    signatureContext.fillStyle = panelGradient
    signatureContext.fillRect(0, 0, 1200, 900)
    const edgeGlow = signatureContext.createLinearGradient(0, 0, 0, 900)
    edgeGlow.addColorStop(0, 'rgba(255,248,225,.95)')
    edgeGlow.addColorStop(.08, 'rgba(255,248,225,.08)')
    edgeGlow.addColorStop(.92, 'rgba(255,248,225,.08)')
    edgeGlow.addColorStop(1, 'rgba(255,248,225,.95)')
    signatureContext.fillStyle = edgeGlow
    signatureContext.fillRect(0, 0, 1200, 900)
    signatureContext.strokeStyle = 'rgba(111,83,59,.28)'
    signatureContext.lineWidth = 2
    ;[150, 750].forEach(y => { signatureContext.beginPath(); signatureContext.moveTo(0, y); signatureContext.lineTo(1200, y); signatureContext.stroke() })
    ;[150, 1050].forEach(x => { signatureContext.beginPath(); signatureContext.moveTo(x, 0); signatureContext.lineTo(x, 900); signatureContext.stroke() })
    signatureContext.strokeStyle = 'rgba(117,91,67,.28)'
    signatureContext.lineWidth = 3
    ;[174, 190, 206, 994, 1010, 1026].forEach(x => { signatureContext.beginPath(); signatureContext.moveTo(x, 165); signatureContext.lineTo(x, 735); signatureContext.stroke() })
    signatureContext.textAlign = 'center'
    signatureContext.textBaseline = 'middle'
    signatureContext.fillStyle = '#49362b'
    signatureContext.font = '700 190px Georgia, serif'
    signatureContext.fillText('AB', 600, 360)
    signatureContext.fillRect(455, 465, 290, 5)
    signatureContext.fillStyle = '#5c0e16'
    signatureContext.font = '700 36px Arial, sans-serif'
    signatureContext.letterSpacing = '8px'
    signatureContext.fillText('THANK YOU FOR VISITING', 600, 535)
    const signatureTexture = trackTex(new CanvasTexture(signatureCanvas))
    signatureTexture.colorSpace = SRGBColorSpace
    signatureTexture.anisotropy = maxAnisotropy
    const signatureMaterial = trackMat(new MeshBasicMaterial({ map: signatureTexture, toneMapped: false, side: FrontSide }))
    const signature = new Mesh(trackGeo(new PlaneGeometry(5.45, 4.1)), signatureMaterial)
    signature.position.set(0, 0.08, -hallwayLength + 5.46)
    hallway.add(signature)

    // Batch the 3 ceiling luminaires into 2 draw calls (housings + glowing lenses).
    const fixtureHousingMaterial = trackMat(makeMaterial(PALETTE.trim, 0.5, 0.05))
    const fixtureLensMaterial = trackMat(new MeshStandardMaterial({
      color: 0xb98a8a,
      emissive: PALETTE.lightRed,
      emissiveIntensity: 0.9,
      roughness: 0.48,
      metalness: 0.04,
    }))
    const fixtureHousingGeometry = new BoxGeometry(1.35, 0.055, 0.42)
    const fixtureLensGeometry = new BoxGeometry(1.17, 0.018, 0.29)
    const fixtureHousings = new Mesh(
      trackGeo(mergeStaticGeometries(
        POSTERS.map(poster => ({
          geometry: fixtureHousingGeometry,
          x: 0,
          y: hallwayHeight / 2 - 0.055,
          z: poster.z + 1.6,
        })),
      )),
      fixtureHousingMaterial,
    )
    const fixtureLenses = new Mesh(
      trackGeo(mergeStaticGeometries(
        POSTERS.map(poster => ({
          geometry: fixtureLensGeometry,
          x: 0,
          y: hallwayHeight / 2 - 0.091,
          z: poster.z + 1.6,
        })),
      )),
      fixtureLensMaterial,
    )
    hallway.add(fixtureHousings, fixtureLenses)

    scene.add(hallway)

    const ambient = new HemisphereLight(0xf3eee8, PALETTE.ash, FILL_LIGHT)
    const keyLight = new DirectionalLight(0xfff4ea, KEY_LIGHT)
    keyLight.position.set(-2, 5.5, 3)
    const portalGlow = new PointLight(PALETTE.glowRed, 5, 17, 2)
    portalGlow.position.set(0, 1.35, -69)
    scene.add(ambient, keyLight)
    if (qTier === 'high') scene.add(portalGlow) // medium and low drop the point light

    // Share one merged frame geometry and one merged pinstripe geometry across all 3 posters (24 -> 6 meshes).
    const posterGeometry = trackGeo(new PlaneGeometry(posterWidth, posterHeight))
    const frameRailWidth = 0.07
    const frameDepth = 0.065
    const frameSideGeometry = new BoxGeometry(frameRailWidth, posterHeight + frameRailWidth, frameDepth)
    const frameEdgeGeometry = new BoxGeometry(posterWidth + frameRailWidth * 2, frameRailWidth, frameDepth)
    const sharedFrameGeometry = trackGeo(mergeStaticGeometries([
      { geometry: frameSideGeometry, x: -(posterWidth / 2 + frameRailWidth / 2) },
      { geometry: frameSideGeometry, x: posterWidth / 2 + frameRailWidth / 2 },
      { geometry: frameEdgeGeometry, y: posterHeight / 2 + frameRailWidth / 2 },
      { geometry: frameEdgeGeometry, y: -(posterHeight / 2 + frameRailWidth / 2) },
    ]))

    const pinZ = frameDepth / 2 + 0.006
    const framePinstripeSideGeometry = new BoxGeometry(0.016, posterHeight + 0.045, 0.012)
    const framePinstripeEdgeGeometry = new BoxGeometry(posterWidth + 0.045, 0.016, 0.012)
    const sharedPinstripeGeometry = trackGeo(mergeStaticGeometries([
      { geometry: framePinstripeSideGeometry, x: -(posterWidth / 2 + frameRailWidth / 2), z: pinZ },
      { geometry: framePinstripeSideGeometry, x: posterWidth / 2 + frameRailWidth / 2, z: pinZ },
      { geometry: framePinstripeEdgeGeometry, y: posterHeight / 2 + frameRailWidth / 2, z: pinZ },
      { geometry: framePinstripeEdgeGeometry, y: -(posterHeight / 2 + frameRailWidth / 2), z: pinZ },
    ]))

    // Pack all 3 poster labels into a single 1024x512 atlas texture (1 material & 1 texture instead of 3).
    const labelAtlasCanvas = document.createElement('canvas')
    labelAtlasCanvas.width = 1024
    labelAtlasCanvas.height = 512
    const labelCtx = labelAtlasCanvas.getContext('2d')
    labelCtx.fillStyle = '#f3e2b8'
    labelCtx.fillRect(0, 0, 1024, 512)
    labelCtx.textBaseline = 'middle'
    const labelUvRects = []
    for (let index = 0; index < POSTERS.length; index += 1) {
      const yOffset = 8 + index * 168
      labelCtx.textAlign = 'left'
      labelCtx.fillStyle = '#5c0e16'
      labelCtx.font = '700 48px Arial, sans-serif'
      labelCtx.fillText(`0${index + 1}  /  ${POSTERS[index].title.toUpperCase()}`, 42, yOffset + 75)
      labelCtx.textAlign = 'right'
      labelCtx.fillStyle = '#c81e2c'
      labelCtx.font = '700 30px Arial, sans-serif'
      labelCtx.fillText('VIEW PROJECT  ↗', 982, yOffset + 75)
      labelUvRects.push([0, 1 - (yOffset + 150) / 512, 1, 1 - yOffset / 512])
    }
    const labelAtlasTexture = trackTex(new CanvasTexture(labelAtlasCanvas))
    labelAtlasTexture.colorSpace = SRGBColorSpace
    labelAtlasTexture.anisotropy = maxAnisotropy
    const labelMaterial = trackMat(new MeshBasicMaterial({
      map: labelAtlasTexture,
      transparent: false,
      side: FrontSide,
    }))

    // Pack all 3 wayfinding plaques into one 768x768 atlas & merge into 1 static mesh (3 draw calls -> 1).
    const plaqueAtlasCanvas = document.createElement('canvas')
    plaqueAtlasCanvas.width = 768
    plaqueAtlasCanvas.height = 768
    const plaqueCtx = plaqueAtlasCanvas.getContext('2d')
    plaqueCtx.fillStyle = '#f3e2b8'
    plaqueCtx.fillRect(0, 0, 768, 768)
    plaqueCtx.textBaseline = 'middle'
    plaqueCtx.lineWidth = 5
    plaqueCtx.strokeStyle = '#5c0e16'
    const plaqueSourceGeo = new PlaneGeometry(1.55, 0.48)
    const plaqueMergeItems = []
    for (let index = 0; index < POSTERS.length; index += 1) {
      const poster = POSTERS[index]
      const yOffset = 8 + index * 256
      plaqueCtx.strokeRect(8, yOffset + 8, 752, 224)
      plaqueCtx.fillStyle = '#d93829'
      plaqueCtx.font = '700 92px Arial, sans-serif'
      plaqueCtx.fillText(`0${index + 1}`, 38, yOffset + 122)
      plaqueCtx.fillStyle = '#5c0e16'
      plaqueCtx.font = '700 42px Arial, sans-serif'
      plaqueCtx.fillText(poster.title.toUpperCase(), 210, yOffset + 122)

      const side = poster.side === 'left' ? -1 : 1
      plaqueMergeItems.push({
        geometry: plaqueSourceGeo,
        x: side * (hallwayWidth / 2 - 0.075),
        y: 1.82,
        z: poster.z + 2.8,
        ry: side === -1 ? Math.PI / 2 : -Math.PI / 2,
        uvRect: [0, 1 - (yOffset + 240) / 768, 1, 1 - yOffset / 768],
      })
    }
    const plaqueAtlasTexture = trackTex(new CanvasTexture(plaqueAtlasCanvas))
    plaqueAtlasTexture.colorSpace = SRGBColorSpace
    plaqueAtlasTexture.anisotropy = maxAnisotropy
    const plaqueMaterial = trackMat(new MeshBasicMaterial({
      map: plaqueAtlasTexture,
      side: FrontSide,
      toneMapped: false,
    }))
    const plaqueMesh = new Mesh(trackGeo(mergeStaticGeometries(plaqueMergeItems)), plaqueMaterial)
    hallway.add(plaqueMesh)

    // 1x1 white placeholder pre-compiles the USE_MAP shader upfront so async texture loads cause zero shader-compile stutter.
    const placeholderTexture = trackTex(new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, RGBAFormat))
    placeholderTexture.colorSpace = SRGBColorSpace
    placeholderTexture.needsUpdate = true

    const textureLoader = new TextureLoader()
    let disposed = false
    let focusedPoster = null
    let focusTween = null
    let activePoster = null
    const lastPointer = new Vector2()
    const raycaster = new Raycaster()

    POSTERS.forEach((poster, index) => {
      const isLeft = poster.side === 'left'
      const x = isLeft ? -hallwayWidth / 2 + 0.11 : hallwayWidth / 2 - 0.11
      const group = new Group()
      group.position.set(x, 0, poster.z)
      group.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2
      group.userData.projectId = poster.id
      group.userData.posterIndex = index

      const frameMaterial = trackMat(makeMaterial(PALETTE.parchment, 0.38, 0.08))
      frameMaterials.push(frameMaterial)
      const frameMesh = new Mesh(sharedFrameGeometry, frameMaterial)
      const pinstripeMesh = new Mesh(sharedPinstripeGeometry, brassMaterial)
      group.add(frameMesh, pinstripeMesh)

      // Low tier has no spot lights, so posters use an unlit material with a colour multiplier (tune against desktop).
      const imageMaterial = trackMat(qTier === 'low'
        ? new MeshBasicMaterial({ color: 0xf0ece6, map: placeholderTexture, side: FrontSide })
        : new MeshStandardMaterial({
          color: 0xffffff,
          map: placeholderTexture,
          roughness: 0.72,
          metalness: 0,
          side: FrontSide,
        }))
      const imagePlane = new Mesh(posterGeometry, imageMaterial)
      imagePlane.position.z = 0.091
      imagePlane.userData.projectId = poster.id
      imagePlane.userData.posterIndex = index
      group.add(imagePlane)
      posterMeshes.push(imagePlane)
      imageMeshes.push(imagePlane)

      const labelPlane = new Mesh(
        trackGeo(makeSlicedPlaneGeometry(2.55, 0.38, labelUvRects[index])),
        labelMaterial,
      )
      labelPlane.position.set(0, -2.55, 0.105)
      labelPlane.userData.projectId = poster.id
      labelPlane.userData.posterIndex = index
      group.add(labelPlane)
      posterMeshes.push(labelPlane)

      // Touch only: an invisible, larger hit area (frame + label + margin) so taps near the edge still register.
      // Raycaster does not check material.visible, so this mesh is hit-tested but never drawn.
      if (isTouch) {
        const hitMesh = new Mesh(
          trackGeo(new PlaneGeometry(3.7, 5.4)),
          trackMat(new MeshBasicMaterial({ visible: false, side: DoubleSide })),
        )
        hitMesh.position.set(0, -0.25, 0.12)
        hitMesh.userData.projectId = poster.id
        hitMesh.userData.posterIndex = index
        group.add(hitMesh)
        posterMeshes.push(hitMesh)
      }

      // Child transforms inside posterGroup are fixed relative to the group; only group.scale animates.
      group.updateMatrixWorld(true)
      frameMesh.matrixAutoUpdate = false
      pinstripeMesh.matrixAutoUpdate = false
      imagePlane.matrixAutoUpdate = false
      labelPlane.matrixAutoUpdate = false

      scene.add(group)
      posterGroups.push(group)

      // Low tier loads the lighter WebP from /m/ and falls back to the main WebP if it is missing.
      const mobileSrc = poster.image.replace('/', '/m/').replace(/\.(png|webp)$/i, '.webp')
      const loadPoster = (src, canFallback) => textureLoader.load(src, texture => {
        if (disposed) {
          texture.dispose()
          return
        }
        texture.colorSpace = SRGBColorSpace
        texture.anisotropy = maxAnisotropy
        trackTex(texture)
        imageMaterial.map = texture
        // Refresh the canvas immediately if idle/offscreen so posters are already painted when scrolled into view.
        if (!framePending && !document.hidden) renderer.render(scene, camera)
      }, undefined, () => {
        if (canFallback && !disposed) { loadPoster(poster.image, false); return }
        if (!disposed) {
          imageMaterial.map = null
          imageMaterial.color.set(index === 1 ? PALETTE.parchment : PALETTE.crimson)
          imageMaterial.needsUpdate = true
        }
      })
      if (qTier === 'low') loadPoster(mobileSrc, true)
      else loadPoster(poster.image, false)

      // Low tier skips spot lights entirely (lights are fixed at build time to avoid shader recompiles).
      if (qTier !== 'low') {
        const spot = new SpotLight(0xfff8f2, 42, 15, Math.PI / 5.5, 0.58, 1.4)
        spot.position.set(isLeft ? -1.8 : 1.8, 2.72, poster.z + 1.9)
        spot.target = group
        spot.updateMatrixWorld(true)
        spot.matrixAutoUpdate = false
        scene.add(spot)
        spotLights.push(spot)
      }
    })

    // Cache canvas bounding rect and invalidate only on resize or scroll (eliminates forced layouts in pointermove).
    let cachedBounds = null
    let boundsDirty = true
    const getBounds = () => {
      if (boundsDirty || !cachedBounds) {
        cachedBounds = renderer.domElement.getBoundingClientRect()
        boundsDirty = false
      }
      return cachedBounds
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const enhancements = addHallwayEnhancements({
      renderer,
      camera,
      lookTarget,
      hallway,
      section,
      posters: POSTERS,
      dims: {
        width: hallwayWidth,
        height: hallwayHeight,
        length: hallwayLength,
        posterWidth,
        posterHeight,
        centerZ: corridorCenterZ,
      },
      glowTexture,
      wallMaterial,
      isFocused: () => Boolean(focusedPoster),
      getBounds,
      prefersReducedMotion,
      isFinePointer: !isTouch,
      tier: qTier,
      touch: isTouch,
    })

    // Freeze all static transforms across hallway + lights so Three.js skips ~85+ matrix recomputations every frame.
    hallway.updateMatrixWorld(true)
    hallway.traverse(object => {
      object.matrixAutoUpdate = false
    })
    ambient.updateMatrixWorld(true)
    ambient.matrixAutoUpdate = false
    keyLight.updateMatrixWorld(true)
    keyLight.matrixAutoUpdate = false
    portalGlow.updateMatrixWorld(true)
    portalGlow.matrixAutoUpdate = false

    const setHover = nextMesh => {
      const nextIndex = nextMesh ? nextMesh.userData.posterIndex : -1
      const nextGroup = nextIndex >= 0 ? posterGroups[nextIndex] : null
      if (activePoster === nextGroup) return
      if (activePoster) {
        const oldIndex = activePoster.userData.posterIndex
        gsap.to(activePoster.scale, { x: 1, y: 1, z: 1, duration: 0.28, ease: 'power2.out', overwrite: true })
        if (oldIndex >= 0) {
          gsap.to(frameMaterials[oldIndex], { emissiveIntensity: 0, duration: 0.3, ease: 'power2.out', overwrite: true })
          if (spotLights[oldIndex]) gsap.to(spotLights[oldIndex], { intensity: 42, duration: 0.3, overwrite: true })
        }
      }
      activePoster = nextGroup
      if (activePoster) {
        gsap.to(activePoster.scale, { x: 1.025, y: 1.025, z: 1.025, duration: 0.38, ease: 'power2.out', overwrite: true })
        if (nextIndex >= 0) {
          frameMaterials[nextIndex].emissive.setHex(PALETTE.ember)
          gsap.to(frameMaterials[nextIndex], { emissiveIntensity: 0.35, duration: 0.38, ease: 'power2.out', overwrite: true })
          if (spotLights[nextIndex]) gsap.to(spotLights[nextIndex], { intensity: 54, duration: 0.38, overwrite: true })
        }
      }
      renderer.domElement.style.cursor = activePoster ? 'pointer' : 'default'
    }

    const focusPoster = id => {
      const index = POSTERS.findIndex(poster => poster.id === id)
      if (index < 0) return
      const poster = POSTERS[index]
      const group = posterGroups[index]
      focusedPoster = id
      setFocusedId(id)
      if (focusTween) focusTween.kill()
      gsap.killTweensOf(camera.position)
      gsap.killTweensOf(lookTarget)
      const sideSign = poster.side === 'left' ? -1 : 1
      const baseDX = Math.abs(group.position.x - sideSign * (hallwayWidth / 2 - 2.95))
      const baseDZ = 3.2
      const baseDist = Math.hypot(baseDX, baseDZ)
      const vHalf = Math.tan(camera.fov * Math.PI / 360)
      const hHalf = vHalf * camera.aspect
      const apparentWidth = posterWidth * (baseDX / baseDist)
      const neededDist = Math.max((posterHeight / 2) / vHalf, (apparentWidth / 2) * 1.15 / hHalf)
      const maxPullback = camera.aspect < 0.8 ? 3 : 2
      const pullback = Math.min(maxPullback, Math.max(1, neededDist / baseDist))
      const maxCamX = hallwayWidth / 2 - 0.6
      const insideX = Math.max(-maxCamX, Math.min(maxCamX, group.position.x - sideSign * baseDX * pullback))
      const focusZ = poster.z + baseDZ * pullback
      focusTween = gsap.to(camera.position, {
        x: insideX,
        y: 0.12,
        z: focusZ,
        duration: 1.05,
        ease: 'power3.inOut',
      })
      gsap.to(lookTarget, {
        x: group.position.x,
        y: 0,
        z: poster.z,
        duration: 1.05,
        ease: 'power3.inOut',
      })
    }

    const resetFocus = () => {
      if (!focusedPoster) return
      focusedPoster = null
      setFocusedId(null)
      if (focusTween) focusTween.kill()
      gsap.killTweensOf(camera.position)
      gsap.killTweensOf(lookTarget)
      applyScrollCamera()
    }

    actionsRef.current = { focusPoster, resetFocus }
    onSceneReadyRef.current?.({ focusProject: focusPoster, resetFocus })

    // Coalesce pointermove raycasting into the animation frame instead of running on raw high-Hz mouse events.
    let pointerInside = false
    let pointerDirty = false
    let pointerClientX = 0
    let pointerClientY = 0
    const updateNdcFromClient = (clientX, clientY) => {
      const bounds = getBounds()
      if (!bounds.width || !bounds.height) return false
      lastPointer.set(
        ((clientX - bounds.left) / bounds.width) * 2 - 1,
        -((clientY - bounds.top) / bounds.height) * 2 + 1,
      )
      return true
    }

    const onPointerMove = event => {
      pointerInside = true
      pointerDirty = true
      pointerClientX = event.clientX
      pointerClientY = event.clientY
    }
    const onPointerLeave = () => {
      pointerInside = false
      pointerDirty = false
      setHover(null)
    }

    const rectTemp = new Vector3()
    const getPosterScreenRect = projectId => {
      const posterIndex = POSTERS.findIndex(item => item.id === projectId)
      const posterMesh = posterIndex >= 0 ? imageMeshes[posterIndex] : null
      if (!posterMesh) return null
      posterMesh.updateWorldMatrix(true, false)
      camera.updateMatrixWorld()
      const halfW = posterWidth / 2
      const halfH = posterHeight / 2
      const bounds = getBounds()
      let left = Infinity
      let top = Infinity
      let right = -Infinity
      let bottom = -Infinity
      for (let i = 0; i < 4; i += 1) {
        const cx = (i === 0 || i === 3) ? -halfW : halfW
        const cy = i < 2 ? -halfH : halfH
        rectTemp.set(cx, cy, 0).applyMatrix4(posterMesh.matrixWorld).project(camera)
        const sx = bounds.left + (rectTemp.x + 1) * 0.5 * bounds.width
        const sy = bounds.top + (1 - rectTemp.y) * 0.5 * bounds.height
        if (sx < left) left = sx
        if (sx > right) right = sx
        if (sy < top) top = sy
        if (sy > bottom) bottom = sy
      }
      return { left, top, width: right - left, height: bottom - top }
    }

    // Dev only (?hallway-debug): prints each poster's screen rect as a percentage of the canvas at 5 scroll positions.
    if (new URLSearchParams(window.location.search).has('hallway-debug')) {
      window.__hallwayDebug = () => {
        const previous = scrollPath.progress
        const rows = []
        ;[0, 0.25, 0.45, 0.75, 1].forEach(p => {
          scrollPath.progress = p
          applyScrollCamera()
          camera.lookAt(lookTarget)
          camera.updateMatrixWorld(true)
          const bounds = getBounds()
          POSTERS.forEach(poster => {
            const r = getPosterScreenRect(poster.id)
            if (!r) return
            rows.push({
              progress: p,
              poster: poster.id,
              widthPct: Math.round((r.width / bounds.width) * 100),
              leftPct: Math.round(((r.left - bounds.left) / bounds.width) * 100),
              rightPct: Math.round(((r.left + r.width - bounds.left) / bounds.width) * 100),
            })
          })
        })
        scrollPath.progress = previous
        applyScrollCamera()
        lastCamX = NaN // force the render loop to re-aim the camera
        console.table(rows)
        return rows
      }
    }

    const onClick = event => {
      if (!updateNdcFromClient(event.clientX, event.clientY)) return
      raycaster.setFromCamera(lastPointer, camera)
      const hit = raycaster.intersectObjects(posterMeshes, false)[0]
      if (hit?.object?.userData.projectId) {
        const projectId = hit.object.userData.projectId
        const poster = POSTERS[hit.object.userData.posterIndex]
        if (onProjectSelectRef.current) onProjectSelectRef.current(projectId, getPosterScreenRect(projectId), poster?.image)
        else focusPoster(projectId)
      }
    }
    const onKeyDown = event => {
      if (event.key === 'Escape') resetFocus()
    }
    const onScrollBounds = () => { boundsDirty = true }

    // Touch has no hover: skip pointer listeners and the per-frame hover raycast (proximity highlight is used instead).
    if (!isTouch) {
      renderer.domElement.addEventListener('pointermove', onPointerMove, { passive: true })
      renderer.domElement.addEventListener('pointerleave', onPointerLeave, { passive: true })
    }
    renderer.domElement.addEventListener('click', onClick)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('scroll', onScrollBounds, { passive: true })

    let driftScale = 1
    const resize = () => {
      const width = Math.max(1, mount.clientWidth)
      const height = Math.max(1, mount.clientHeight)
      camera.aspect = width / height
      updateCameraFOV()
      driftScale = camera.aspect < 1 ? 1 + Math.min(1, Math.max(0, (1 - camera.aspect) / 0.4)) : 1
      camera.updateProjectionMatrix()
      renderer.setSize(width, height, false)
      boundsDirty = true
    }
    let refreshTimer = 0
    const scheduleRefresh = () => {
      window.clearTimeout(refreshTimer)
      refreshTimer = window.setTimeout(() => {
        if (disposed) return
        if (focusedPoster) {
          focusPoster(focusedPoster)
          return
        }
        ScrollTrigger.refresh()
      }, 150)
    }
    const resizeObserver = new ResizeObserver(() => {
      resize()
      scheduleRefresh()
    })
    resizeObserver.observe(mount)
    resize()

    const scrollPath = { progress: 0 }
    let lastScrollProgress = -1
    let lastAriaProgress = -1
    const progressFillEl = progressRef.current
    const progressBarEl = progressFillEl?.parentElement

    const applyScrollCamera = () => {
      const z = -scrollPath.progress * 65
      let x = 0
      let look = 0
      for (let i = 0; i < POSTER_CAMERA_DATA.length; i += 1) {
        const item = POSTER_CAMERA_DATA[i]
        const dist = Math.abs(z - item.centerZ)
        if (dist < POSTER_REACH) {
          const t = 1 - dist / POSTER_REACH
          const weight = t * t * (3 - 2 * t)
          x += item.side * weight * POSTER_DRIFT * driftScale
          look += item.side * weight * POSTER_LOOK * driftScale
        }
      }
      camera.position.set(x, 0, z)
      lookTarget.set(x + look, 0, z - 12)
    }

    const scrollTween = gsap.timeline({
      scrollTrigger: {
        trigger: section,
        start: 'top top',
        end: 'bottom bottom',
        scrub: prefersReducedMotion ? true : qTier === 'low' ? 0.4 : qTier === 'medium' ? 0.5 : 0.85,
      },
      onUpdate: () => {
        const currentProgress = scrollPath.progress
        if (currentProgress === lastScrollProgress && !focusedPoster) return
        lastScrollProgress = currentProgress
        const reachedEnd = currentProgress >= 0.95  // Show button when posters are gone from screen
        setAtEnd(previous => previous === reachedEnd ? previous : reachedEnd)

        if (progressFillEl) {
          progressFillEl.style.transform = `scaleX(${currentProgress})`
          const pct = Math.round(currentProgress * 100)
          if (pct !== lastAriaProgress && progressBarEl) {
            lastAriaProgress = pct
            progressBarEl.setAttribute('aria-valuenow', String(pct))
            progressBarEl.setAttribute('aria-valuetext', `${pct}% through the exhibition`)
          }
        }
        if (focusedPoster) {
          focusedPoster = null
          setFocusedId(null)
          if (focusTween) focusTween.kill()
          gsap.killTweensOf(camera.position)
          gsap.killTweensOf(lookTarget)
        }
        applyScrollCamera()
      },
    })
    scrollTween.to(scrollPath, { progress: 0, duration: 0.14, ease: 'none' })
      .to(scrollPath, { progress: 1, duration: 0.81, ease: 'none' })
      .to(scrollPath, { progress: 1, duration: 0.05, ease: 'none' })  // Hold at end for 2 scrolls after button

    let animationFrame = 0
    let framePending = false
    let isInView = false
    let lastCamX = NaN
    let lastCamY = NaN
    let lastCamZ = NaN
    let lastAimX = NaN
    let lastAimY = NaN
    let lastAimZ = NaN

    // Paint Frame 0 synchronously at the active scroll position so the canvas never shows a blank background on mount.
    applyScrollCamera()
    enhancements.update(performance.now())
    camera.lookAt(enhancements.aim)
    lastCamX = camera.position.x
    lastCamY = camera.position.y
    lastCamZ = camera.position.z
    lastAimX = enhancements.aim.x
    lastAimY = enhancements.aim.y
    lastAimZ = enhancements.aim.z
    renderer.render(scene, camera)

    const governor = qTier !== 'high'
      ? createFrameGovernor({
        onStep: level => {
          if (level === 1) { renderer.setPixelRatio(1); resize() }
          else if (level === 2) enhancements.setLite?.()
          else onFallbackRef.current?.('slow-device')
        },
      })
      : null

    const render = now => {
      framePending = false
      if (!isInView || document.hidden) return

      governor?.sample(now)
      enhancements.update(now)

      const aim = enhancements.aim
      const camChanged =
        camera.position.x !== lastCamX ||
        camera.position.y !== lastCamY ||
        camera.position.z !== lastCamZ
      const aimChanged =
        aim.x !== lastAimX ||
        aim.y !== lastAimY ||
        aim.z !== lastAimZ

      if (camChanged || aimChanged) {
        camera.lookAt(aim)
        lastCamX = camera.position.x
        lastCamY = camera.position.y
        lastCamZ = camera.position.z
        lastAimX = aim.x
        lastAimY = aim.y
        lastAimZ = aim.z
      }

      if (pointerInside && (pointerDirty || camChanged || aimChanged)) {
        pointerDirty = false
        if (updateNdcFromClient(pointerClientX, pointerClientY)) {
          raycaster.setFromCamera(lastPointer, camera)
          const hit = raycaster.intersectObjects(posterMeshes, false)[0]
          setHover(hit?.object ?? null)
        }
      }

      // Touch proximity highlight: light the poster the camera is standing at (replaces hover).
      if (isTouch && (camChanged || aimChanged)) {
        let nearIndex = -1
        if (!focusedPoster) {
          for (let i = 0; i < POSTER_CAMERA_DATA.length; i += 1) {
            if (Math.abs(camera.position.z - POSTER_CAMERA_DATA[i].centerZ) < 4.5) nearIndex = i
          }
        }
        setHover(nearIndex >= 0 ? { userData: { posterIndex: nearIndex } } : null)
      }

      renderer.render(scene, camera)
      framePending = true
      animationFrame = window.requestAnimationFrame(render)
    }

    const wakeRender = () => {
      if (isInView && !document.hidden && !framePending) {
        framePending = true
        animationFrame = window.requestAnimationFrame(render)
      }
    }
    const visibilityObserver = new IntersectionObserver(entries => {
      isInView = entries[0]?.isIntersecting ?? false
      if (isInView) {
        if (!document.hidden) renderer.render(scene, camera)
        wakeRender()
      } else {
        window.cancelAnimationFrame(animationFrame)
        framePending = false
      }
    }, { threshold: 0 })
    visibilityObserver.observe(section)

    // Start the rAF loop immediately if already in view on reload instead of waiting for the async observer tick.
    const initialRect = section.getBoundingClientRect()
    if (initialRect.bottom > 0 && initialRect.top < window.innerHeight) {
      isInView = true
      wakeRender()
    }

    const onVisibilityChange = () => {
      if (document.hidden) {
        window.cancelAnimationFrame(animationFrame)
        framePending = false
      } else wakeRender()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      disposed = true
      if (focusTween) focusTween.kill()
      for (let i = 0; i < posterGroups.length; i += 1) gsap.killTweensOf(posterGroups[i].scale)
      for (let i = 0; i < frameMaterials.length; i += 1) gsap.killTweensOf(frameMaterials[i])
      for (let i = 0; i < spotLights.length; i += 1) gsap.killTweensOf(spotLights[i])
      scrollTween.scrollTrigger?.kill()
      scrollTween.kill()
      gsap.killTweensOf(camera.position)
      gsap.killTweensOf(lookTarget)
      if (actionsRef.current) actionsRef.current = null
      onSceneReadyRef.current?.(null)
      window.cancelAnimationFrame(animationFrame)
      visibilityObserver.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('scroll', onScrollBounds)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave)
      renderer.domElement.removeEventListener('click', onClick)
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost)
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored)
      window.clearTimeout(lostTimer)
      delete window.__hallwayDebug
      resizeObserver.disconnect()
      window.clearTimeout(refreshTimer)
      enhancements.dispose()

      ambient.dispose?.()
      keyLight.dispose?.()
      portalGlow.dispose?.()
      for (let i = 0; i < spotLights.length; i += 1) {
        spotLights[i].shadow?.map?.dispose()
        spotLights[i].dispose?.()
      }
      for (let i = 0; i < trackedTextures.length; i += 1) trackedTextures[i].dispose()
      for (let i = 0; i < trackedMaterials.length; i += 1) trackedMaterials[i].dispose()
      for (let i = 0; i < trackedGeometries.length; i += 1) trackedGeometries[i].dispose()
      scene.clear()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  const handleProjectButtonClick = useCallback(event => {
    const projectId = event.currentTarget.dataset.projectId
    if (!projectId) return
    if (onProjectSelectRef.current) onProjectSelectRef.current(projectId)
    else actionsRef.current?.focusPoster(projectId)
  }, [])

  const handleResetClick = useCallback(() => {
    actionsRef.current?.resetFocus()
  }, [])

  return (
    <section className={touch ? 'hallway-preview hallway-preview--touch' : 'hallway-preview'} ref={sectionRef} aria-label="Interactive three-dimensional portfolio gallery">
      <div className="hallway-preview__stage">
        <div className="hallway-preview__heading">
          <span className="hallway-preview__eyebrow">THE EXHIBITION · 01—03</span>
          <p>{touch ? 'Swipe to move through the gallery. Tap a framed work to take a closer look.' : 'Scroll to move through the gallery. Select a framed work to take a closer look.'}</p>
        </div>
        <div className="hallway-scene" ref={mountRef} data-webgl="ready">
          <div className="hallway-scene__fallback">
            <span>Three-dimensional preview requires WebGL.</span>
            <span>The project gallery below remains available.</span>
          </div>
        </div>
        {atEnd && (
          <button
            className="hallway-back-to-start"
            type="button"
            onClick={() => window.scrollTo({
              top: window.scrollY + sectionRef.current.getBoundingClientRect().top,
              behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
            })}
          >
            BACK TO START <span aria-hidden="true">↑</span>
          </button>
        )}
        <div className="hallway-progress" role="progressbar" aria-label="Exhibition progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" aria-valuetext="0% through the exhibition"><span className="hallway-progress__fill" ref={progressRef} /></div>
        <div className="hallway-preview__controls" aria-label="Gallery project navigation">
          <div className="hallway-preview__caption">
            {POSTERS.map((poster, index) => (
              <button
                className="hallway-project-button"
                type="button"
                key={poster.id}
                data-project-id={poster.id}
                aria-label={`Open ${poster.title} project details`}
                onClick={handleProjectButtonClick}
              >
                <span>0{index + 1}</span> {poster.title}
              </button>
            ))}
          </div>
          {focusedId && (
            <button className="hallway-reset-button" type="button" onClick={handleResetClick}>
              Return to hallway <span aria-hidden="true">↗</span>
            </button>
          )}
          <span className="hallway-preview__hint" aria-hidden="true">{touch ? 'SWIPE UP TO EXPLORE ↓' : 'SCROLL TO EXPLORE ↓'}</span>
        </div>
      </div>
    </section>
  )
})

export default HallwayScene
