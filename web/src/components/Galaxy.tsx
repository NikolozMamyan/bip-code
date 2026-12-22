/** Poussière de la galaxie : deux bras d'étoiles en spirale, toujours les mêmes. */
const DUST = Array.from({ length: 620 }, (_, k) => {
  const far = Math.sqrt(k / 620)
  const chance = (n: number) => (Math.sin(k * n) * 43758.5453) % 1
  const angle = 0.6 + far * 8.4 + (k % 2) * Math.PI + (k % 5 === 0 ? chance(39.425) * 1.6 : 0)
  const spread = 0.8 + far * 2.6
  return { x: Math.cos(angle) * far * 54 + chance(12.9898) * spread, y: Math.sin(angle) * far * 54 + chance(78.233) * spread, r: 0.07 + Math.abs(chance(26.651)) ** 3 * 0.16, c: ['#FFFFFF', '#CFC4FF', '#FFFFFF', '#9FE3FF', '#FFE3A0', '#CFC4FF', '#FFB9DF'][k % 7] }
})

/** La galaxie qui tourne lentement derrière la route. */
export function Galaxy() {
  return (
    <div className="map-space" aria-hidden="true">
      <div className="map-galaxy"><svg viewBox="-60 -60 120 120">{DUST.map((d, k) => <circle key={k} cx={d.x.toFixed(2)} cy={d.y.toFixed(2)} r={d.r.toFixed(2)} fill={d.c} />)}</svg></div>
    </div>
  )
}
