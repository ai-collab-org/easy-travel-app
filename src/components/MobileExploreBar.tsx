import { useEffect, useState } from "react"
import Btn from "./Btn"
import { PRODUCT_URL } from "../data"

export default function MobileExploreBar() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    const hero = document.getElementById("top")
    if (!hero) return
    let raf = 0
    const update = () => {
      const r = hero.getBoundingClientRect()
      setShow(r.bottom < 0)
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

  if (!show) return null

  return (
    <div className="mobile-cta-bar">
      <Btn href={PRODUCT_URL} external>Explore Travio</Btn>
    </div>
  )
}
