import { BipFigure, type BipMood } from './BipFigure'

/** Bip en grand (menu, profil, classement), avec l'apparence choisie par le joueur. */
export function BipAvatar({ avatar, size = 120, className = '', dx = 0, dy = 0, mood }: { avatar: string; size?: number; className?: string; dx?: number; dy?: number; mood?: BipMood }) {
  return (
    <svg className={`bip-avatar${avatar === 'rainbow' ? ' rainbow' : ''} ${className}`} width={size} height={size} viewBox="0 0 60 60" aria-hidden="true">
      <BipFigure avatar={avatar} dx={dx} dy={dy} mood={mood} />
    </svg>
  )
}
