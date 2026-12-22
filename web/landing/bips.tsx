// Régénère public/art/bip-*.svg à partir du vrai dessin de Bip : node landing/build.mjs bips
import { writeFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { BipFigure, type BipMood } from '../src/hub/BipFigure'

const LOOKS: [string, string, BipMood][] = [
  ['bip', 'lime', ''], ['happy', 'lime', 'happy'], ['angry', 'lime', 'angry'], ['surprised', 'lime', 'surprised'], ['proud', 'lime', 'proud'], ['focus', 'lime', 'focus'],
  ...['ninja', 'astro', 'pirate', 'wizard', 'king', 'dragon', 'samurai', 'cat', 'hero', 'dj'].map((s): [string, string, BipMood] => [s, s, 'happy']),
]
const STYLE = '.bip-tip{animation:t 1.6s ease-in-out infinite;transform-origin:31px 3px}.bip-eyes{animation:b 4.2s infinite;transform-origin:30px 25px}@keyframes t{50%{transform:scale(1.18)}}@keyframes b{0%,94%,100%{transform:none}97%{transform:scaleY(.1)}}@media (prefers-reduced-motion:reduce){*{animation:none!important}}'

for (const [file, avatar, mood] of LOOKS) {
  const svg = renderToStaticMarkup(
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -16 80 80" width="320" height="320"><style>{STYLE}</style><BipFigure avatar={avatar} mood={mood} /></svg>,
  )
  writeFileSync(`public/art/bip-${file}.svg`, svg)
}
