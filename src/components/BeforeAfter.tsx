import { useState } from "react"
import { motion, useReducedMotion } from "motion/react"
import { WITHOUT_LINES, WITH_LINES } from "../data"

export default function BeforeAfter() {
  const [mode, setMode] = useState<"without" | "with">("without")
  const reduce = useReducedMotion()

  return (
    <section id="before-after" className="section section--light">
      <div className="container">
        <p className="section-eyebrow">Before and after</p>
        <h2>One travel companion for your vacation planning</h2>
        <p className="section-sub">
          Without Travio, your planning is scattered. With Travio, it is one
          place.
        </p>
        <div className="ba-toggle" role="group" aria-label="Travio comparison">
          <button
            className={mode === "without" ? "ba-btn ba-btn--active" : "ba-btn"}
            aria-pressed={mode === "without"}
            onClick={() => setMode("without")}
          >
            Without Travio
          </button>
          <button
            className={mode === "with" ? "ba-btn ba-btn--active" : "ba-btn"}
            aria-pressed={mode === "with"}
            onClick={() => setMode("with")}
          >
            With Travio
          </button>
        </div>
        <div className="ba-stage">
          {reduce ? (
            <div className="ba-panel">
              <ul>
                {(mode === "without" ? WITHOUT_LINES : WITH_LINES).map((l, i) => (
                  <li key={i}>{l}</li>
                ))}
              </ul>
            </div>
          ) : (
            <>
              <motion.div
                className="ba-panel"
                initial={false}
                animate={{ opacity: mode === "without" ? 1 : 0 }}
                transition={{ duration: 0.6, ease: "easeInOut" }}
              >
                <ul>
                  {WITHOUT_LINES.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </motion.div>
              <motion.div
                className="ba-panel"
                initial={false}
                animate={{ opacity: mode === "with" ? 1 : 0 }}
                transition={{ duration: 0.6, ease: "easeInOut" }}
              >
                <ul>
                  {WITH_LINES.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </motion.div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
