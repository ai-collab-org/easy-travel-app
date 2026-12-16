import { useRef, type ReactNode } from "react"
import { motion, useMotionValue, useReducedMotion, useSpring } from "motion/react"

type BtnProps = {
  href: string
  children: ReactNode
  variant?: "amber" | "ink" | "outline" | "cream"
  external?: boolean
  className?: string
}

export default function Btn({
  href,
  children,
  variant = "amber",
  external = true,
  className = "",
}: BtnProps) {
  const ref = useRef<HTMLAnchorElement>(null)
  const reduce = useReducedMotion()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const sx = useSpring(x, { stiffness: 180, damping: 16, mass: 0.2 })
  const sy = useSpring(y, { stiffness: 180, damping: 16, mass: 0.2 })

  const handleMove = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!ref.current) return
    const r = ref.current.getBoundingClientRect()
    const dx = ((e.clientX - (r.left + r.width / 2)) / r.width) * 2
    const dy = ((e.clientY - (r.top + r.height / 2)) / r.height) * 2
    x.set(dx * 10)
    y.set(dy * 10)
  }

  return (
    <motion.a
      ref={ref}
      href={href}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      className={`btn btn--${variant}${className ? " " + className : ""}`}
      onMouseMove={reduce ? undefined : handleMove}
      whileTap={reduce ? undefined : { scale: 0.96 }}
      style={reduce ? undefined : { x: sx, y: sy }}
    >
      {children}
    </motion.a>
  )
}
