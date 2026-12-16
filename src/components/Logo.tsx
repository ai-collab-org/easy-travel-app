export default function Logo({ onDark = false }: { onDark?: boolean }) {
  return (
    <span className={onDark ? "logo logo--panel" : "logo"}>
      <img src="/logo.png" alt="Travio" />
    </span>
  )
}
