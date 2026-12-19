import { useCallback, useEffect, useId, useRef, useState } from 'react'
import projects from '../data/projects.js'
import '../poster-menu.css'

// How many poster rows the drop-up shows before it starts to scroll. With three posters the
// list never scrolls; once a fourth poster is added, the list scrolls inside the card.
const VISIBLE_ROWS = 3

const pad = value => String(value).padStart(2, '0')

// One POSTERS pill that opens a drop-up with every poster. Rows keep the class
// poster-menu__item because hallwayEnhancements.js marks the row for the poster you are
// standing at with data-near="true".
export default function PosterMenu({ posters, onSelect }) {
  const [open, setOpen] = useState(false)
  const [edge, setEdge] = useState({ top: true, bottom: false })
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const listRef = useRef(null)
  const menuId = useId()
  const scrollable = posters.length > VISIBLE_ROWS

  const getItems = () => (listRef.current ? [...listRef.current.querySelectorAll('.poster-menu__item')] : [])

  const close = useCallback((returnFocus = false) => {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }, [])

  // While open: close on an outside tap, on Escape, or when the page scrolls (the hallway moves).
  useEffect(() => {
    if (!open) return undefined
    const onPointerDown = event => {
      if (rootRef.current && !rootRef.current.contains(event.target)) close()
    }
    const onWindowScroll = () => close()
    const onKeyDown = event => {
      if (event.key === 'Escape') close(true)
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('scroll', onWindowScroll, { passive: true })
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('scroll', onWindowScroll)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, close])

  // Tracks whether more rows are hidden above or below, for the edge fades and the footer.
  const updateEdges = useCallback(() => {
    const list = listRef.current
    if (!list) return
    const top = list.scrollTop <= 1
    const bottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 1
    setEdge(previous => (previous.top === top && previous.bottom === bottom ? previous : { top, bottom }))
  }, [])

  const handleToggle = event => {
    if (open) {
      setOpen(false)
      return
    }
    setOpen(true)
    // Keyboard activation reports detail 0: move focus into the list. Mouse and touch keep it on the pill.
    if (event.detail === 0) {
      window.requestAnimationFrame(() => getItems()[0]?.focus({ preventScroll: true }))
    }
  }

  const handleSelect = projectId => {
    setOpen(false)
    onSelect?.(projectId)
  }

  const handleKeyDown = event => {
    if (event.key === 'Tab') {
      if (open) setOpen(false)
      return
    }
    const items = getItems()
    if (!open) {
      if (event.target === triggerRef.current && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault()
        setOpen(true)
        window.requestAnimationFrame(() => items[event.key === 'ArrowUp' ? items.length - 1 : 0]?.focus({ preventScroll: true }))
      }
      return
    }
    const index = items.indexOf(document.activeElement)
    let next = -1
    if (event.key === 'ArrowDown') next = index < 0 ? 0 : Math.min(items.length - 1, index + 1)
    else if (event.key === 'ArrowUp') next = index < 0 ? items.length - 1 : Math.max(0, index - 1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = items.length - 1
    if (next >= 0) {
      event.preventDefault()
      items[next]?.focus()
    }
  }

  return (
    <div
      ref={rootRef}
      className={`poster-menu${open ? ' is-open' : ''}`}
      style={{ '--pm-visible': VISIBLE_ROWS }}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={triggerRef}
        type="button"
        className="hallway-project-button poster-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={handleToggle}
      >
        <span className="poster-menu__count" aria-hidden="true">{pad(posters.length)}</span>
        POSTERS
        <svg className="poster-menu__chevron" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true" focusable="false">
          <path d="M2 8l4-4 4 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <div className="poster-menu__panel" id={menuId} aria-hidden={!open}>
        <div className="poster-menu__card">
          <div className="poster-menu__head" aria-hidden="true">
            <span className="poster-menu__head-title">The Exhibition</span>
            <span className="poster-menu__head-count">{pad(posters.length)} works</span>
          </div>
          <div
            className="poster-menu__scroller"
            data-scroll={scrollable ? 'true' : 'false'}
            data-top={edge.top ? 'true' : 'false'}
            data-bottom={edge.bottom ? 'true' : 'false'}
          >
            <div
              ref={listRef}
              className="poster-menu__list"
              role="menu"
              aria-label="Posters"
              data-scroll={scrollable ? 'true' : 'false'}
              onScroll={updateEdges}
            >
              {posters.map((poster, index) => {
                const meta = projects.find(item => item.id === poster.id)
                return (
                  <button
                    key={poster.id}
                    type="button"
                    role="menuitem"
                    className="poster-menu__item"
                    style={{ '--i': index }}
                    tabIndex={open ? 0 : -1}
                    aria-label={`Open ${poster.title} project details`}
                    onClick={() => handleSelect(poster.id)}
                  >
                    <span className="poster-menu__num" aria-hidden="true">{pad(index + 1)}</span>
                    <span className="poster-menu__text">
                      <span className="poster-menu__title">{poster.title}</span>
                      {meta?.category && <span className="poster-menu__cat">{meta.category}</span>}
                    </span>
                    <span className="poster-menu__go" aria-hidden="true">↗</span>
                  </button>
                )
              })}
            </div>
          </div>
          {scrollable && (
            <div className="poster-menu__foot" data-end={edge.bottom ? 'true' : 'false'} aria-hidden="true">
              <span>{edge.bottom ? 'End of list' : 'Scroll for more'}</span>
              <span className="poster-menu__foot-arrow">↓</span>
            </div>
          )}
        </div>
        <span className="poster-menu__caret" aria-hidden="true" />
      </div>
    </div>
  )
}
