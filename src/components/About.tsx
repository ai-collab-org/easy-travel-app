import { motion, useReducedMotion } from "motion/react"
import Btn from "./Btn"
import { LETTER, PRODUCT_URL } from "../data"

export default function About() {
  const reduceImg = useReducedMotion()
  return (
    <section id="about" className="section section--light">
      <div className="container about-grid">
        <div className="about-portrait">
          {reduceImg ? (
            <img src="/me.jpg" alt="Portrait of Prasenjit Sarkar" />
          ) : (
            <motion.img
              src="/me.jpg"
              alt="Portrait of Prasenjit Sarkar"
              initial={{ clipPath: "inset(0 0 100% 0)" }}
              animate={{ clipPath: "inset(0 0 0% 0)" }}
              transition={{ duration: 1.2, ease: "easeInOut" }}
            />
          )}
        </div>
        <div className="about-copy">
          <h2>A note from Prasenjit Sarkar</h2>
          <p className="about-label">Founder of Travio</p>
          <div className="about-letter">
            {LETTER.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
          <p className="about-signature">Prasenjit</p>
          <div className="about-cta">
            <Btn href={PRODUCT_URL} external>
              Explore Travio
            </Btn>
          </div>
        </div>
      </div>
    </section>
  )
}
