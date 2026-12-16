import { useEffect, useRef, useState } from "react"
import { useReducedMotion } from "motion/react"
import Btn from "./Btn"
import { PRODUCT_URL, STEPS } from "../data"

export default function HowItWorks() {
  const sectionRef = useRef<HTMLElement>(null)
  const [progress, setProgress] = useState(0)
  const reduce = useReducedMotion()

  useEffect(() => {
    let raf = 0
    const update = () => {
      if (reduce) {
        setProgress(1)
        return
      }
      const section = sectionRef.current
      if (!section) return
      const rect = section.getBoundingClientRect()
      const vh = window.innerHeight
      const p = (vh * 0.5 - rect.top) / rect.height
      setProgress(Math.min(1, Math.max(0, p)))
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
    <section id="how" className="section section--light how" ref={sectionRef}>
      <div className="container">
        <p className="section-eyebrow">How Travio works</p>
        <h2>Three steps to a planned vacation</h2>
        <div className="how-body">
          <div className="how-rail" aria-hidden="true">
            <div className="how-rail-track">
              <div
                className="how-rail-fill"
                style={{ height: `${progress * 100}%` }}
              />
            </div>
          </div>
          <ol className="how-steps">
            {STEPS.map((s) => (
              <li key={s.number}>
                <span className="how-step-number">{s.number}</span>
                <div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="how-cta">
          <Btn href={PRODUCT_URL} external>
            Explore Travio
          </Btn>
        </div>
      </div>
    </section>
  )
}
