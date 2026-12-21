import { Link } from 'react-router-dom'
import { Logo } from '../ui/Logo'

/** Tıklanınca Genel bakışa götüren logo */
export function HomeLogo({ className = '', onClick, ...logo }: { className?: string; inverted?: boolean; withMark?: boolean; onClick?: () => void }) {
  return (
    <Link to="/" onClick={onClick} className={`inline-flex rounded-lg transition-opacity hover:opacity-80 ${className}`} aria-label="Arly · Genel bakışa git" title="Genel bakış">
      <Logo {...logo} />
    </Link>
  )
}
