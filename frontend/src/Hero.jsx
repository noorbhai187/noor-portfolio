import { useEffect, useRef, useState } from 'react'
import Contributions from './Contributions.jsx'

const COUNT = 314
const END = 0.35 // scroll plays only the opening of the video: up to coding at the desk (frame 111)
const N = Math.round(END * (COUNT - 1)) + 1 // frames actually used
const INSET = 0.007 // some frames carry a thin black bar top and bottom; crop it
const FADE_MS = 200 // cross-fade when the theme's frame set swaps in
const INTRO = 0.07 // scroll progress over which the avatar box grows into the full-screen video
// Same frames, timing and names in both sets. `bg`: the frames' background, also filled
// around the avatar box and around the shrunken frame on phones.
const THEMES = {
  light: { dir: '', bg: '#FBFBF6', ring: 'rgba(29,29,27,0.16)' },
  dark: { dir: '/dark', bg: '#141517', ring: 'rgba(233,230,221,0.2)' },
}
// Where to centre the crop (fraction of frame width) over scroll progress p, measured from
// his t-shirt in every frame: walks left to the desk, sits (framed a bit left to keep the
// laptop in view), then stands centred after the page-peel. Matters on narrow screens.
const FOCUS = [[0, 0.72], [0.019, 0.73], [0.038, 0.66], [0.058, 0.57], [0.077, 0.51], [0.096, 0.475],
  [0.115, 0.53], [0.134, 0.59], [0.9, 0.6], [0.939, 0.55], [0.975, 0.5], [1, 0.5]]
function focusAt(p) {
  let i = 1
  while (i < FOCUS.length - 1 && FOCUS[i][0] < p) i++
  const [p0, f0] = FOCUS[i - 1], [p1, f1] = FOCUS[i]
  return f0 + (f1 - f0) * Math.min(1, Math.max(0, (p - p0) / (p1 - p0)))
}
const lerpRect = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t })

// Falling meteor lines: shown over the intro and, as shooting stars, over the night scene.
// Deterministic positions so renders match.
const METEORS = Array.from({ length: 14 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100 + 8}%`,
  top: `${(i * 53) % 60 - 20}%`,
  animationDelay: `${((i * 1.7) % 7).toFixed(2)}s`,
  animationDuration: `${(4 + ((i * 2.3) % 4)).toFixed(2)}s`,
}))

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (t) => t * t * (3 - 2 * t)
const frameUrl = (theme, set, i) => `${THEMES[theme].dir}/frames-${set}/f_${String(i + 1).padStart(4, '0')}.webp`
const themeNow = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')

// Loading screen styled as an editor window. The counter follows real work: fonts plus the
// hero's opening frames (counted by the hero's own loader below, so nothing downloads twice),
// eased so it climbs smoothly and never flashes past in under MIN_MS. Then it slides up like a
// curtain onto the hero. Click skips; CAP_MS means a slow network never traps the page.
const WARM = 20 // hero frames 0..19 load first (see loadAll), enough to start scrolling
const MIN_MS = 1400
const CAP_MS = 8000
const BAR = 20 // characters in the text progress bar
const PRE_MSGS = ['booting up…', 'fetching frames…', 'warming up the canvas…', 'compiling a smile…', 'ready ✓']
let warmed = 0 // incremented by the hero's frame loader

function Preloader() {
  const [state, setState] = useState('play') // play → out → gone
  const pct = useRef(null), bar = useRef(null), msg = useRef(null)
  const out = () => setState((s) => (s === 'play' ? 'out' : s))

  useEffect(() => {
    // The curtain lifts onto the top of the hero, so don't restore an old scroll position.
    history.scrollRestoration = 'manual'
    if (!location.hash) scrollTo(0, 0)
  }, [])

  useEffect(() => {
    if (state !== 'out') return
    const t = setTimeout(() => setState('gone'), 800) // the CSS slide is 0.7s
    return () => clearTimeout(t)
  }, [state])

  useEffect(() => {
    if (state === 'gone') return
    const html = document.documentElement
    html.style.overflow = 'hidden'
    return () => { html.style.overflow = '' }
  }, [state])

  useEffect(() => {
    if (state !== 'play') return
    let fonts = false, shown = 0, raf = 0, done = 0
    document.fonts.ready.then(() => { fonts = true })
    const start = performance.now()
    const tick = (now) => {
      const target = (fonts ? 0.1 : 0) + 0.9 * Math.min(1, warmed / WARM)
      const elapsed = now - start
      shown = Math.min(shown + (target - shown) * 0.12 + 0.002, target, elapsed / MIN_MS)
      if (elapsed > CAP_MS) shown = 1
      const n = Math.floor(shown * 100 + 0.001)
      const k = Math.round(shown * BAR)
      pct.current.textContent = `${n}%`
      bar.current.textContent = '█'.repeat(k) + '░'.repeat(BAR - k)
      msg.current.textContent = n >= 100 ? PRE_MSGS[4] : PRE_MSGS[Math.min(3, Math.floor(shown * 4))]
      if (n >= 100) {
        done ||= now
        if (now - done > 250) return out() // hold "ready ✓" for a beat
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [state])

  if (state === 'gone') return null
  return (
    <div className={`preloader${state === 'out' ? ' out' : ''}`} onClick={out} role="status" aria-label="Loading">
      <div className="pl-win" aria-hidden="true">
        <div className="pl-bar"><span className="dots"><i /><i /><i /></span><span>~/noor/portfolio</span></div>
        <div className="pl-body">
          <p className="pl-name">noor<span className="cur">▋</span></p>
          <p className="pl-cmd"><span className="pl-acc">$</span> npm run portfolio</p>
          <p className="pl-prog"><span ref={bar} className="pl-acc">{'░'.repeat(BAR)}</span> <span ref={pct} className="pl-pct">0%</span></p>
          <p className="pl-msg">// <span ref={msg}>{PRE_MSGS[0]}</span></p>
        </div>
      </div>
    </div>
  )
}

export default function Hero() {
  const root = useRef(null)
  const sticky = useRef(null)
  const canvas = useRef(null)
  const [reduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const el = root.current
    const box = sticky.current
    const cv = canvas.current
    const ctx = cv.getContext('2d')
    const set = innerWidth * devicePixelRatio >= 1600 ? 1920 : 1280
    const store = { light: { frames: new Array(N) }, dark: { frames: new Array(N) } }
    let theme = themeNow()
    let alive = true
    let gen = 0 // bumps on theme switch so the old set stops loading
    let shown = null, fade = null, idx = 0

    const introEl = el.querySelector('.intro')
    let W = 0, H = 0, dpr = 1, top = 0, total = 1, narrow = false, introTop = 0
    let cur = null, target = 0, raf = 0, last = 0, lastKey = ''

    const tag = (img, t) => { img.theme = t; return img }
    function stillFor(t) {
      const s = store[t]
      if (!s.still) {
        s.still = tag(new Image(), t)
        s.still.src = `${THEMES[t].dir}/poster.jpg`
        s.still.decode().then(() => { lastKey = ''; kick() }, () => {})
      }
      return s.still
    }

    // ---- loading: only the active theme's set. Frames near the current one first,
    // then coarse-to-fine so any scroll position has a near frame.
    const load = (t, i) => new Promise((res) => {
      if (store[t].frames[i]) return res(true)
      const img = tag(new Image(), t)
      img.src = frameUrl(t, set, i)
      img.decode().then(() => { store[t].frames[i] = img; if (i < WARM) warmed++; res(true); kick() }, () => { if (i < WARM) warmed++; res(false) })
    })

    async function loadAll(t, from) {
      const g = ++gen
      const order = [], seen = new Set()
      const push = (i) => { if (i >= 0 && i < N && !seen.has(i)) { seen.add(i); order.push(i) } }
      push(from)
      for (let k = 1; k < 20; k++) { push(from + k); push(from - k) }
      for (const step of [16, 8, 4, 2, 1]) for (let i = 0; i < N; i += step) push(i)
      let next = 0
      const worker = async () => { while (alive && g === gen && next < order.length) await load(t, order[next++]) }
      await Promise.all(Array.from({ length: 6 }, worker))
    }

    function nearest(frames, i, reach = N) {
      for (let k = 0; k < reach; k++) {
        if (frames[i - k]) return frames[i - k]
        if (frames[i + k]) return frames[i + k]
      }
      return null
    }

    // New set's frame if it's close; otherwise keep the other set's frame so nothing blanks.
    function pick() {
      if (reduced) return stillFor(theme)
      const other = theme === 'dark' ? 'light' : 'dark'
      const near = (reach) => nearest(store[theme].frames, idx, reach) || nearest(store[other].frames, idx, reach)
      return near(4) || near(N) || (stillFor(theme).naturalWidth ? stillFor(theme) : store[other].still)
    }

    function onTheme() {
      const t = themeNow()
      if (t === theme) return
      theme = t
      if (reduced) stillFor(t)
      else loadAll(t, idx)
      lastKey = ''
      kick()
    }

    // ---- layout
    function resize() {
      dpr = Math.min(devicePixelRatio || 1, 2)
      W = box.clientWidth
      H = box.clientHeight
      narrow = matchMedia('(max-aspect-ratio: 6/5)').matches // same breakpoint as styles.css
      introTop = introEl.offsetTop // phones: the intro card's top edge, the box must fit above it
      cv.width = Math.round(W * dpr)
      cv.height = Math.round(H * dpr)
      top = el.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(box).top) || 0)
      total = Math.max(1, el.offsetHeight - H)
      lastKey = ''
      target = clamp(scrollY - top, 0, total)
      // Lay out synchronously so the overlay positions exist before the first paint.
      if (raf) kick()
      else tick(performance.now())
    }

    // Cover the viewport around a horizontal focus point.
    function place(fx) {
      const s = Math.max(W / 16, H / 9), w = 16 * s, h = 9 * s
      return { x: clamp(W / 2 - fx * w, W - w, 0), y: (H - h) / 2, w, h }
    }

    // Opening state: the video sits in a small rounded box (top right on desktop, top centre
    // on phones), cropped to his head and chest. Returns the box and where the frame is drawn.
    function avatar() {
      // Desktop: text + box share a centred 1280px-wide column (matches .intro's --tl in CSS).
      const edge = Math.max(clamp(W * 0.05, 16, 72), (W - 1280) / 2)
      // Phones: the box takes whatever height is left above the intro card (16px clear of it),
      // centred in that space, so the two never overlap however tall the card gets.
      const S = narrow
        ? clamp(Math.min(W * 0.56, H * 0.3, introTop - 32), 80, W)
        : Math.min(W * 0.34, H * 0.62, 560)
      const x = narrow ? (W - S) / 2 : W - edge - S
      const y = narrow ? Math.max(8, (introTop - 16 - S) / 2) : (H - S) / 2 // desktop: centred beside the intro text
      const fw = S / 0.36, fh = (fw * 9) / 16 // box spans ~36% of the frame width
      return { edge, clip: { x, y, w: S, h: S }, img: { x: x + S / 2 - 0.7 * fw, y: y - 0.005 * fh, w: fw, h: fh } }
    }

    function tick(now) {
      raf = 0
      const dt = last ? Math.min(now - last, 64) : 16
      last = now
      cur = cur == null ? target : cur + (target - cur) * (1 - Math.exp(-dt / 90))
      if (Math.abs(target - cur) < 0.5) cur = target

      const p = reduced ? 0 : clamp(cur / total) * END // fraction of the full video
      let r = place(focusAt(p))
      // Box starts growing as the intro text starts fading (p 0.02), so they never overlap.
      const t0 = ease(clamp((p - 0.02) / INTRO))
      const a = avatar()
      let clip = null
      if (t0 < 1) {
        clip = lerpRect(a.clip, { x: 0, y: 0, w: W, h: H }, t0)
        r = lerpRect(a.img, r, t0)
      }
      // Intro text is sized to the box's resting position, so it fades without reflowing.
      el.style.setProperty('--bx', `${a.clip.x.toFixed(1)}px`)
      el.style.setProperty('--edge', `${a.edge.toFixed(1)}px`)

      el.style.setProperty('--p', p.toFixed(4))
      el.style.setProperty('--fx', `${r.x.toFixed(1)}px`)
      el.style.setProperty('--fy', `${r.y.toFixed(1)}px`)
      el.style.setProperty('--fw', `${r.w.toFixed(1)}px`)
      el.style.setProperty('--fh', `${r.h.toFixed(1)}px`)

      idx = Math.round(p * (COUNT - 1))
      const img = pick()
      const dims = (m) => (m && m.complete ? [m.naturalWidth, m.naturalHeight] : [0, 0])
      const [iw, ih] = dims(img)

      let fading = false
      if (iw) {
        if (shown && shown.theme !== img.theme && !fade) fade = { from: shown, start: now }
        const k = fade ? clamp((now - fade.start) / FADE_MS) : 1
        const key = `${img.src}|${k}|${r.x}|${r.y}|${r.w}|${W}|${H}|${t0}`
        if (key !== lastKey) {
          lastKey = key
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
          ctx.imageSmoothingQuality = 'high'
          const T = THEMES[img.theme || theme]
          if (clip) {
            ctx.fillStyle = T.bg
            ctx.fillRect(0, 0, W, H)
            ctx.save()
            ctx.beginPath()
            ctx.roundRect(clip.x, clip.y, clip.w, clip.h, 22 * (1 - t0))
            ctx.clip()
          }
          const paint = (m, [w, h2]) => ctx.drawImage(m, 0, h2 * INSET, w, h2 * (1 - 2 * INSET), r.x, r.y, r.w, r.h)
          if (k < 1) { paint(fade.from, dims(fade.from)); ctx.globalAlpha = k }
          paint(img, [iw, ih])
          ctx.globalAlpha = 1
          if (clip) {
            ctx.restore()
            ctx.globalAlpha = 1 - t0
            ctx.strokeStyle = T.ring
            ctx.lineWidth = 1.5
            ctx.beginPath()
            ctx.roundRect(clip.x + 0.75, clip.y + 0.75, clip.w - 1.5, clip.h - 1.5, 22 * (1 - t0))
            ctx.stroke()
            ctx.globalAlpha = 1
          }
        }
        if (k < 1) fading = true
        else fade = null
        shown = img
      }

      if (cur !== target || fading) raf = requestAnimationFrame(tick)
      else last = 0
    }

    function kick() { if (alive && !raf) raf = requestAnimationFrame(tick) }
    function onScroll() { target = clamp(scrollY - top, 0, total); kick() }

    const ro = new ResizeObserver(resize)
    ro.observe(box)
    ro.observe(el)
    ro.observe(introEl) // card height changes (fonts, heat map) move the box
    addEventListener('scroll', onScroll, { passive: true })
    const mo = new MutationObserver(onTheme)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    resize()
    stillFor(theme)
    if (!reduced) loadAll(theme, 0)

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      ro.disconnect()
      mo.disconnect()
      removeEventListener('scroll', onScroll)
    }
  }, [reduced])

  return (
    <>
    {!reduced && <Preloader />}
    <header id="top" ref={root} className={`hero${reduced ? ' reduced' : ''}`}>
      <div ref={sticky} className="hero-sticky">
        <canvas ref={canvas} className="hero-canvas" aria-hidden="true" />
        <div className="meteors" aria-hidden="true">
          {METEORS.map((m, i) => <span key={i} style={m} />)}
        </div>

        <div className="overlay">
          <div className="line intro" style={{ '--a': -1, '--b': 0.045 }}>
            <h1 className="name">hi, i'm Noor<span className="cur">▋</span></h1>
            <p className="lede">Software developer. I build production websites and intelligent systems, and I'm getting into data engineering.</p>
            <p className="status">Available · open to internships and freelance web projects</p>
            <Contributions />
          </div>

          <p className="line story" style={{ '--a': 0.15, '--b': 99 }}>
            Pipelines, queries, and the long quiet stretch where it finally runs clean.
          </p>

          <div className="scroll-hint" aria-hidden="true">
            <span>scroll</span>
            <i />
          </div>
        </div>
        <div className="hero-fade" />
      </div>
    </header>
    </>
  )
}
