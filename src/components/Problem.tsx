import { Fragment, useEffect, useRef } from "react"
import { useReducedMotion } from "motion/react"
import Grain from "./Grain"
import { PROBLEM_SENTENCE, PROBLEM_TEXT } from "../data"

export default function Problem() {
  const sectionRef = useRef<HTMLElement>(null)
  const reduce = useReducedMotion()
  const wordRefs = useRef<Array<HTMLSpanElement | null>>([])

  useEffect(() => {
    let raf = 0
    const update = () => {
      if (reduce) {
        wordRefs.current.forEach((w) => {
          if (w) {
            w.style.opacity = "1"
            w.style.color = "var(--cream)"
          }
        })
        return
      }
      const vh = window.innerHeight
      wordRefs.current.forEach((w, i) => {
        if (!w) return
        const r = w.getBoundingClientRect()
        const h = r.height || 1
        const wordThreshold = vh * 0.5 + i * 40
        const t = Math.min(1, Math.max(0, (wordThreshold - r.top) / (h * 2)))
        w.style.opacity = t.toFixed(3)
        w.style.color = t > 0.5 ? "var(--cream)" : "var(--ink)"
      })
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

  const words = PROBLEM_SENTENCE.split(" ")

  return (
    <section id="problem" className="section section--dark problem" ref={sectionRef}>
      <Grain />
      <div className="container">
        <h2 className="section-title problem-title">
          {words.map((w, i) => (
            <Fragment key={i}>
              <span
                className="problem-word"
                ref={(el) => {
                  wordRefs.current[i] = el
                }}
              >
                {w}
              </span>
              {i < words.length - 1 ? " " : null}
            </Fragment>
          ))}
        </h2>
        <p className="section-sub problem-text">{PROBLEM_TEXT}</p>
      </div>
    </section>
  )
}
