import { useState } from 'react'

interface Props { value: number; onChange: (v: number) => void; label?: string; className: string; readOnly?: boolean }

/**
 * Nombre de 0 à 999 écrit au clavier. Pendant la saisie, la case peut rester vide : le 0 de départ s'efface
 * dès qu'on la touche et ne revient qu'en la quittant, sinon il se colle au nombre tapé.
 */
export function NumInput({ value, onChange, label, className, readOnly }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  // Valeur changée ailleurs pendant la saisie (annuler, Python) : c'est elle qui compte
  const text = draft !== null && Number(draft) === value ? draft : String(value)
  return (
    <input className={className} type="text" inputMode="numeric" autoComplete="off" maxLength={3} value={text} readOnly={readOnly} aria-label={label}
      onFocus={(e) => { if (readOnly) return; if (value) e.target.select(); else setDraft('') }}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
        setDraft(digits)
        onChange(Number(digits))
      }} />
  )
}
