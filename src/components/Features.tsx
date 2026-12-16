import { useEffect, useRef } from "react"
import { motion, useReducedMotion } from "motion/react"
import { FEATURE_CARDS } from "../data"

export default function Features() {
  const sectionRef = useRef<HTMLElement>(null)
  const reduce = useReducedMotion()
  const reduceImg = useReducedMotion()
  const stageRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let raf = 0
    const update = () => {
      const section = sectionRef.current
      const track = trackRef.current
      const stage = stageRef.current
      if (reduce) return
      if (!section || !track || !stage) return
      const total = section.offsetHeight
      let p = 0
      if (total > 0) {
        p = (window.scrollY - section.offsetTop) / total
        p = Math.min(1, Math.max(0, p))
      }
      const trackWidth = track.scrollWidth
      const stageWidth = stage.clientWidth
      const shift = p * Math.max(0, trackWidth - stageWidth)
      track.style.transform = `translateX(${-shift}px)`
    }
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        update()
        ticking = false
      })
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
    <section
      id="features"
      className={`features-section${reduce ? " features-section--static" : ""}`}
      ref={sectionRef}
    >
      <div className="container features-inner">
        <div className="features-heading">
          <p className="section-eyebrow">What Travio does</p>
          <h2>One place for your whole vacation planning</h2>
          <p className="section-sub">
            Discover destinations, plan your trip and organise your vacation
            with Travio.
          </p>
          <p className="features-note">
            Travio's current product release determines which of these are
            available.
          </p>
        </div>
        <div className="features-stage" ref={stageRef}>
          <div className="features-track" ref={trackRef}>
            {FEATURE_CARDS.map((c) => (
              <article className="feature-card" key={c.number}>
                <div className="feature-card-media">
                  {reduceImg ? (
                    <img src={c.image} alt={c.alt} />
                  ) : (
                  <motion.img
                    src={c.image}
                    alt={c.alt}
                    initial={{ clipPath: "inset(0 0 100% 0)" }}
                    animate={{ clipPath: "inset(0 0 0% 0)" }}
                    transition={{ duration: 1.2, ease: "easeInOut" }}
                  />
                  )}
                </div>
                <div className="feature-card-body">
                  <span className="feature-card-number">{c.number}</span>
                  <h3>{c.title}</h3>
                  <p className="feature-card-today">
                    <strong>Today:</strong> {c.today}
                  </p>
                  <p className="feature-card-with">
                    <strong>With Travio:</strong> {c.withTravio}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
