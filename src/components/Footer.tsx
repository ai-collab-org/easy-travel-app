import Logo from "./Logo"
import Grain from "./Grain"
import { EMAIL, NAV_LINKS, PRODUCT_URL, WHATSAPP_URL } from "../data"

export default function Footer() {
  return (
    <footer className="footer">
      <Grain />
      <div className="container footer-inner">
        <div className="footer-brand">
          <Logo onDark />
          <div>
            <p className="footer-name">Travio</p>
            <p className="footer-city">Toronto</p>
          </div>
        </div>
        <nav className="footer-nav" aria-label="Footer">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="footer-links">
          <a href={PRODUCT_URL} target="_blank" rel="noreferrer">
            travio-app-steel.vercel.app
          </a>
          <a href={WHATSAPP_URL} target="_blank" rel="noreferrer">
            WhatsApp
          </a>
          <a href={EMAIL}>{EMAIL.replace("mailto:", "")}</a>
        </div>
        <p className="footer-year">{new Date().getFullYear()}</p>
      </div>
    </footer>
  )
}
