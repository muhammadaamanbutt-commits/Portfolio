/*
 * Runtime frame governor for medium/low tiers (plan Phase 5).
 * Call sample(now) once per rendered frame. Every ~2 s it computes the p75 frame time.
 * Only reacts when p75 > slowMs (about 22 fps), so 30 fps throttled devices (iOS Low Power Mode) are left alone.
 * Steps: 1 = pixel ratio 1, 2 = hide dust/halos, 3 = give up (2D fallback after ~6 s of sustained slowness).
 * Never steps quality back up.
 */
export function createFrameGovernor({ onStep, sampleMs = 2000, slowMs = 45, warmupFrames = 10, giveUpMs = 6000 }) {
  let last = 0
  let frames = 0
  let windowStart = 0
  let deltas = []
  let level = 0
  let badSince = 0

  return {
    sample(now) {
      if (level >= 3) return
      if (last) {
        const dt = now - last
        if (dt < 250) {
          frames += 1
          if (frames > warmupFrames) deltas.push(dt)
        } else {
          // Hidden tab or paused loop: ignore the gap and restart the window.
          deltas = []
          windowStart = 0
        }
      }
      last = now
      if (frames <= warmupFrames) return
      if (!windowStart) windowStart = now
      if (now - windowStart < sampleMs || deltas.length < 10) return

      const sorted = deltas.slice().sort((a, b) => a - b)
      const p75 = sorted[Math.floor(sorted.length * 0.75)] ?? 0
      deltas = []
      windowStart = now

      if (p75 <= slowMs) {
        badSince = 0
        return
      }
      if (!badSince) badSince = now
      if (level === 0) { level = 1; onStep(1) }
      else if (level === 1) { level = 2; onStep(2) }
      else if (now - badSince >= giveUpMs) { level = 3; onStep(3) }
    },
    get level() { return level },
  }
}
