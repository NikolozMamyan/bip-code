import { useLayoutEffect, useRef, useState } from 'react'

/** Échelle du plateau (60 px par case) pour qu'il tienne dans la scène, sans jamais l'agrandir. */
export function useFitScale(cols: number, rows: number, padX = 24, padY = 48) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.6)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      const w = el.clientWidth - padX
      const h = el.clientHeight - padY
      setScale(Math.max(0.3, Math.min(1, w / (cols * 60), h / (rows * 60))))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [cols, rows, padX, padY])
  return { ref, scale }
}
