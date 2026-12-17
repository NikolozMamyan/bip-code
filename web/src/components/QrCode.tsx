import { useMemo } from 'react'
import { qrCode } from './qr'

const MARGIN = 4

/** QR code d'un lien : noir sur blanc avec sa marge, pour rester lisible sur fond sombre et à l'impression. */
export function QrCode({ url, label, size = 128 }: { url: string; label: string; size?: number }) {
  const { n, d } = useMemo(() => {
    const grid = qrCode(url)
    return { n: grid.length + 2 * MARGIN, d: grid.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x + MARGIN} ${y + MARGIN}h1v1h-1z`] : []))).join('') }
  }, [url])
  return (
    <svg className="qr" width={size} height={size} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <path d={`M0 0h${n}v${n}H0z`} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  )
}
