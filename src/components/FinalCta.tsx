import Btn from "./Btn"
import Grain from "./Grain"
import {
  BOOKING_URL,
  EMAIL,
  PRODUCT_URL,
  WHATSAPP_URL,
} from "../data"

export default function FinalCta() {
  return (
    <section id="final" className="section section--dark final">
      <Grain />
      <div className="container final-inner">
        <h2 className="section-title final-title">
          Your next adventure is waiting.
        </h2>
        <p className="section-sub final-sub">
          Bring your vacation ideas together with Travio.
        </p>
        <div className="final-actions">
          <Btn href={PRODUCT_URL} external>
            Explore Travio
          </Btn>
        </div>
        <div className="final-links">
          <a href={BOOKING_URL} target="_blank" rel="noreferrer">
            Book a demo
          </a>
          <a href={WHATSAPP_URL} target="_blank" rel="noreferrer">
            Message me on WhatsApp
          </a>
          <a href={EMAIL}>{EMAIL.replace("mailto:", "")}</a>
        </div>
      </div>
    </section>
  )
}
