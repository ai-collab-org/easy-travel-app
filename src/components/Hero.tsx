import { useEffect, useRef } from "react"
import { motion, useReducedMotion } from "motion/react"
import Btn from "./Btn"
import { BOOKING_URL, PRODUCT_URL } from "../data"

export default function Hero() {
  const frameRef = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()

  useEffect(() => {
    if (reduce) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const el = frameRef.current
        if (!el) return
        const y = window.scrollY * 0.22
        el.style.transform = `translateY(${y}px)`
      })
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(raf)
    }
  }, [reduce])

  return (
    <section id="top" className="hero">
      <div className="container hero-grid">
        <div className="hero-left">
          <p className="hero-eyebrow">Your personal AI-powered travel assistant</p>
          <h1 className="hero-title">
            {reduce ? (
              <>
                <span className="mask-line">Your next vacation</span>
                <span className="mask-line">starts with <em className="hl">Travio</em>.</span>
              </>
            ) : (
              <>
                <span className="mask-line">
                  <motion.span
                    className="mask-line-inner"
                    initial={{ y: "110%" }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.8, ease: "easeOut" }}
                  >
                    Your next vacation
                  </motion.span>
                </span>
                <span className="mask-line">
                  <motion.span
                    className="mask-line-inner"
                    initial={{ y: "110%" }}
                    animate={{ y: 0 }}
                    transition={{ duration: 0.8, delay: 0.12, ease: "easeOut" }}
                  >
                    starts with <em className="hl">Travio</em>.
                  </motion.span>
                </span>
              </>
            )}
          </h1>
          <p className="hero-sub">
            Discover destinations, plan your trip and organise your vacation
            with one intelligent travel companion.
          </p>
          <p className="hero-tagline">Plan Less. Explore More.</p>
          <div className="hero-actions">
            <Btn href={PRODUCT_URL} external>
              Explore Travio
            </Btn>
            <Btn href={BOOKING_URL} external variant="outline">
              Book a demo
            </Btn>
          </div>
        </div>
        <div className="hero-right">
          <div className="hero-frame" ref={frameRef}>
            {reduce ? (
              <img
                className="hero-img"
                src="/work-1.jpg"
                alt="Travio destination exploration"
              />
            ) : (
              <motion.img
                className="hero-img"
                src="/work-1.jpg"
                alt="Travio destination exploration"
                initial={{ clipPath: "inset(0 0 100% 0)" }}
                animate={{ clipPath: "inset(0 0 0% 0)" }}
                transition={{ duration: 1.2, ease: "easeInOut" }}
              />
            )}
          </div>
          <div className="hero-card">
            <span className="hero-card-title">Your travel companion</span>
            <span className="hero-card-sub">Travio · AI-powered travel assistant</span>
          </div>
        </div>
      </div>
    </section>
  )
}
