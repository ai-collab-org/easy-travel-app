import { useId } from "react"

export default function Grain({ className = "" }: { className?: string }) {
  const id = useId()
  return (
    <svg
      className={`grain ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <filter id={id}>
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.8"
          numOctaves="2"
          stitchTiles="stitch"
        />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width="100%" height="100%" filter={`url(#${id})`} />
    </svg>
  )
}
