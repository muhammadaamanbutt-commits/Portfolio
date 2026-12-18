/*
 * Device profile for the 3D hallway. Single source of truth for 2D vs 3D gating.
 * No React in here. See .kilo/plans/mobile-touch-3d-hallway-plan.md (section 4.1).
 *
 * Dev/QA URL overrides (harmless in production):
 *   ?hallway=3d | ?hallway=2d          force the mode
 *   ?hallway-tier=high|medium|low      force a quality tier
 */

// Rollback switches. Stage 2 flips touchPhonePortrait to true.
export const HALLWAY_FLAGS = {
  touchTablet: true,
  touchPhoneLandscape: true,
  touchPhonePortrait: true,
}

export const DESKTOP_QUERY = '(min-width: 54rem) and (hover: hover) and (pointer: fine)'
export const TOUCH_QUERY = '(hover: none) and (pointer: coarse)'
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'
const REDUCED_DATA_QUERY = '(prefers-reduced-data: reduce)'

const USER_KEY = 'hallway-mode'
const SESSION_KEY = 'hallway-forced-2d'
const CHANGE_EVENT = 'hallway-profile-change'
const TIERS = ['high', 'medium', 'low']

const hasWindow = () => typeof window !== 'undefined'

function media(query) {
  if (!hasWindow() || typeof window.matchMedia !== 'function') return null
  return window.matchMedia(query)
}
function matches(query) {
  return Boolean(media(query)?.matches)
}

function readStorage(kind, key) {
  try { return window[kind].getItem(key) } catch { return null }
}
function writeStorage(kind, key, value) {
  try {
    if (value === null) window[kind].removeItem(key)
    else window[kind].setItem(key, value)
  } catch { /* storage can be blocked; ignore */ }
}

let webgl2Cache = null
function hasWebGL2() {
  if (webgl2Cache !== null) return webgl2Cache
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    webgl2Cache = Boolean(gl)
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch {
    webgl2Cache = false
  }
  return webgl2Cache
}

function getParams() {
  try { return new URLSearchParams(window.location.search) } catch { return new URLSearchParams() }
}

// Touch detection. ?hallway-touch=1|0 forces it (for emulators that do not report touch).
// Device emulators and embedded browsers often report a fine pointer, so also trust a mobile user agent, or touch points without hover.
function detectTouch(params) {
  const override = params.get('hallway-touch')
  if (override === '1') return true
  if (override === '0') return false
  if (matches(TOUCH_QUERY)) return true
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')) return true
  // Device-preview tools show narrow frames as iframes that inherit the host mouse and hover. Treat a narrow embedded page as touch.
  try { if (window.self !== window.top && window.innerWidth < 1100) return true } catch { return true }
  return (navigator.maxTouchPoints || 0) > 0 && !matches('(hover: hover) and (pointer: fine)')
}

// Touch devices decide once per page load (D3): rotating never swaps modes.
let touchLock = null
function getTouchLock() {
  if (touchLock) return touchLock
  // Smaller of the screen and viewport short sides, so device emulators (whose screen is the host monitor) classify correctly.
  const shortSide = Math.min(window.screen?.width || window.innerWidth, window.screen?.height || window.innerHeight, window.innerWidth, window.innerHeight)
  touchLock = {
    deviceClass: shortSide >= 600 ? 'tablet' : 'phone',
    loadedLandscape: window.innerWidth > window.innerHeight,
  }
  return touchLock
}

function isDataSaver() {
  const connection = navigator.connection
  if (connection?.saveData === true) return true
  if (['slow-2g', '2g', '3g'].includes(connection?.effectiveType)) return true
  return matches(REDUCED_DATA_QUERY)
}

function off(reason, extra = {}) {
  return { enabled: false, deviceClass: 'desktop', tier: 'high', touch: false, reason, ...extra }
}

function compute({ ignoreUser = false, ignoreSession = false } = {}) {
  if (!hasWindow() || !media(REDUCED_MOTION_QUERY)) return off('no-window')
  if (matches(REDUCED_MOTION_QUERY)) return off('reduced-motion')

  const params = getParams()
  const forced = params.get('hallway')
  const forcedTier = params.get('hallway-tier')
  const touch = detectTouch(params)
  const lock = touch ? getTouchLock() : null
  const deviceClass = touch ? lock.deviceClass : 'desktop'
  const baseTier = deviceClass === 'desktop' ? 'high' : deviceClass === 'tablet' ? 'medium' : 'low'
  const tier = TIERS.includes(forcedTier) ? forcedTier : baseTier
  const on = reason => ({ enabled: true, deviceClass, tier, touch, reason })

  if (forced === '2d') return off('override', { deviceClass, touch })
  if (forced === '3d') return hasWebGL2() ? on('override') : off('no-webgl2', { deviceClass, touch })

  if (!ignoreUser && readStorage('localStorage', USER_KEY) === '2d') return off('user-2d', { deviceClass, touch })
  if (!ignoreSession && readStorage('sessionStorage', SESSION_KEY) === '1') return off('forced-2d', { deviceClass, touch })
  if (!hasWebGL2()) return off('no-webgl2', { deviceClass, touch })
  if (touch && isDataSaver()) return off('save-data', { deviceClass, touch })

  if (!touch) {
    return on(matches(DESKTOP_QUERY) ? 'desktop' : 'narrow-desktop')
  }
  if (deviceClass === 'tablet') {
    return HALLWAY_FLAGS.touchTablet ? on('tablet') : off('tablet-flag-off', { deviceClass, touch })
  }
  if (lock.loadedLandscape) {
    return HALLWAY_FLAGS.touchPhoneLandscape ? on('phone-landscape') : off('phone-landscape-flag-off', { deviceClass, touch })
  }
  return HALLWAY_FLAGS.touchPhonePortrait ? on('phone-portrait') : off('phone-portrait-flag-off', { deviceClass, touch })
}

// Cache the last profile so repeated calls return a stable object (safe for React state/deps).
let lastKey = ''
let lastProfile = null
function stable(profile) {
  const key = `${profile.enabled}|${profile.deviceClass}|${profile.tier}|${profile.touch}|${profile.reason}`
  if (key !== lastKey) {
    lastKey = key
    lastProfile = profile
    if (getParams().has('hallway-debug')) {
      window.__hallwayProfile = profile
      console.info('[hallway] profile', profile, { maxTouchPoints: navigator.maxTouchPoints, coarse: matches(TOUCH_QUERY), finePointer: matches('(hover: hover) and (pointer: fine)'), width: window.innerWidth, screen: [window.screen && window.screen.width, window.screen && window.screen.height] })
    }
  }
  return lastProfile
}

/** Current profile: { enabled, deviceClass, tier, touch, reason }. */
export function getHallwayProfile() {
  return stable(compute())
}

/** True when the device could run 3D if the user or session had not chosen 2D (drives the 'View in 3D' toggle). */
export function canRunHallway() {
  return compute({ ignoreUser: true, ignoreSession: true }).enabled
}

/** Persist the visitor's choice. '3d' clears any slow-device flag so they can retry; null clears the choice. */
export function setUserHallwayMode(mode) {
  writeStorage('localStorage', USER_KEY, mode === '2d' || mode === '3d' ? mode : null)
  if (mode === '3d') writeStorage('sessionStorage', SESSION_KEY, null)
  if (hasWindow()) window.dispatchEvent(new Event(CHANGE_EVENT))
}

/** Called by the runtime governor when a device cannot keep up: stay 2D for the rest of the session. */
export function reportHallwayFallback() {
  writeStorage('sessionStorage', SESSION_KEY, '1')
  if (hasWindow()) window.dispatchEvent(new Event(CHANGE_EVENT))
}

/** Subscribe to live changes (desktop media queries, user toggle, fallback). Returns an unsubscribe function. */
export function subscribeHallwayProfile(callback) {
  if (!hasWindow()) return () => {}
  const queries = [media(DESKTOP_QUERY), media(REDUCED_MOTION_QUERY)].filter(Boolean)
  const notify = () => callback(getHallwayProfile())
  queries.forEach(query => query.addEventListener('change', notify))
  window.addEventListener(CHANGE_EVENT, notify)
  return () => {
    queries.forEach(query => query.removeEventListener('change', notify))
    window.removeEventListener(CHANGE_EVENT, notify)
  }
}
