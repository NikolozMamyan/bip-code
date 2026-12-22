// Régénère la carte de la galaxie de /jeu-de-programmation/ avec les dessins du jeu : node landing/build.mjs galaxy
/* oxlint-disable react/only-export-components -- script, jamais chargé par la page */
import { readFileSync, writeFileSync } from 'node:fs'
import type { CSSProperties } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Galaxy } from '../src/components/Galaxy'
import { Sky } from '../src/components/Sky'
import { WorldArt } from '../src/components/WorldArt'

interface Info { id: string; color: string; i18n: { fr: { name: string } } }
const WORLDS = (JSON.parse(readFileSync('../api/content/catalog/worlds.json', 'utf8')) as { worlds: Info[] }).worlds
const TEACHES: Record<string, string> = {
  tutorial: 'Les bases, pas à pas', world1: 'Boucles, variables, conditions', world2: 'Capteurs, lasers et drones', echo: 'Fonctions', cargo: 'Listes', zenith: 'Calculs et compteurs', dedale: 'Algorithmes',
}
// Même route que la carte du jeu (MapScreen.tsx) : de gauche à droite, ou de haut en bas sur téléphone
const WIDE = [67, 31, 59, 27, 66, 33, 61]
const TALL = [50, 76, 50, 24]
const n = WORLDS.length
const spots = WORLDS.map((_, i) => ({ wide: [((i + 0.5) / n) * 100, WIDE[i % 7]], tall: [TALL[i % 4], ((i + 0.42) / n) * 100] }))

function Road({ way }: { way: 'wide' | 'tall' }) {
  return (
    <svg className={`map-line ${way}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {WORLDS.slice(1).map((w, k) => {
        const [[ax, ay], [bx, by]] = [spots[k][way], spots[k + 1][way]]
        const bend = way === 'wide' ? `${(ax + bx) / 2} ${ay} ${(ax + bx) / 2} ${by}` : `${ax} ${(ay + by) / 2} ${bx} ${(ay + by) / 2}`
        return <path key={w.id} className="on here" style={{ '--c': w.color } as CSSProperties} d={`M${ax} ${ay} C${bend} ${bx} ${by}`} />
      })}
    </svg>
  )
}

// La spirale (620 étoiles) devient une image : la page reste légère
const dust = /<svg[\s\S]*<\/svg>/.exec(renderToStaticMarkup(<Galaxy />))![0]
writeFileSync('public/art/galaxy.svg', dust.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"'))

writeFileSync('landing/galaxy.html', renderToStaticMarkup(
  <section className="galaxy">
    <Sky />
    <div className="map-galaxy" aria-hidden="true"><img src="/art/galaxy.svg" alt="" width="1200" height="1200" loading="lazy" /></div>
    <div className="in">
      <h2>60 missions, de la première case aux algorithmes</h2>
      <p>Chaque monde apporte une nouvelle idée de programmation et de nouveaux ennuis pour Bip.</p>
      <div className="galaxy-road">
        <Road way="wide" /><Road way="tall" />
        <ol>
          {WORLDS.map((w, i) => (
            <li key={w.id} className={`map-world${i ? '' : ' here'}`} style={{ '--c': w.color, '--x': `${spots[i].wide[0]}%`, '--y': `${spots[i].wide[1]}%`, '--tx': `${spots[i].tall[0]}%`, '--ty': `${spots[i].tall[1]}%`, '--i': i } as CSSProperties}>
              <span className="map-globe"><WorldArt id={w.id} live />{!i && <img className="map-bip" src="/art/bip-happy.svg" alt="" width="64" height="64" />}</span>
              <h3>{w.i18n.fr.name}</h3>
              <span>{TEACHES[w.id]}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  </section>,
) + '\n')
