import { useEffect, useState } from "react"
import Logo from "./Logo"
import Btn from "./Btn"
import { NAV_LINKS, PRODUCT_URL } from "../data"

const DARK_SECTIONS = ["problem", "final", "footer"]

export default function Nav() {
  const [scrolled, setScrolled] = useState(false)
  const [dark, setDark] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let raf = 0
    const update = () => {
      setScrolled(window.scrollY > 8)
      let current = null
      for (const el of document.querySelectorAll("section, footer")) {
        if (el.getBoundingClientRect().top <= 0) {
          current = el
        }
      }
      const isDark = current ? DARK_SECTIONS.includes(current.id) : false
      setDark(isDark)
    }
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <header
      className={`nav${scrolled ? " nav--scrolled" : ""}${dark ? " nav--dark" : ""}`}
    >
      <div className="nav-inner container">
        <a href="#top" className="nav-logo" aria-label="Travio — home">
          <Logo onDark={dark} />
        </a>
        <nav className="nav-links" aria-label="Primary">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="nav-actions">
          <Btn href={PRODUCT_URL} external>
            Explore Travio
          </Btn>
        </div>
        <button
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="nav-mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span />
          <span />
          <span />
        </button>
      </div>
      {open && (
        <div id="nav-mobile-menu" className="nav-mobile">
          {NAV_LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
            >
              {l.label}
            </a>
          ))}
          <Btn href={PRODUCT_URL} external>
            Explore Travio
          </Btn>
        </div>
      )}
    </header>
  )
}
