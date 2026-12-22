import type { Block, BlockKind, CondKey, LevelDefinition, Program } from '../game/types'

/** Un mini-niveau des pages de contenu. Il ne touche ni à l'API ni à la progression du joueur. */
export interface MiniLevel {
  goal: string
  hint: string
  win: string
  optimal: number
  def: LevelDefinition
  /** programme de départ (page « réparer ») ou début de code (page Python) */
  starter?: Program
  code?: string
  solution: Program
}
export interface MiniGame { mode: 'blocks' | 'python'; levels: [MiniLevel, MiniLevel] }

let seq = 0
export const block = (k: BlockKind, extra: Partial<Block> = {}): Block => ({ id: `m${++seq}`, k, ...extra })
const move = (n: number) => block('move', { n })
const left = () => block('left')
const right = () => block('right')
const repeat = (n: number, ...body: Program) => block('repeat', { n, body })
const cond = (c: CondKey, then: Program, other: Program) => block('cond', { c, then, other })
const def = (map: string[], start: [number, number], palette: BlockKind[], extra: Partial<LevelDefinition> = {}): LevelDefinition =>
  ({ map, start, palette, conds: [], worlds: [{}], ...extra })

const STAIRS_3 = ['   E', '  .c', ' .c ', '..  ']
const stairs = (n: number) => repeat(n, move(1), left(), move(1), right())

export const GAMES: Record<string, MiniGame> = {
  'jeu-de-programmation': {
    mode: 'blocks',
    levels: [
      {
        goal: 'Un drone bloque le couloir. Zappe-le, puis fonce à la sortie !',
        hint: "Le zap porte à 3 cases : tu peux tirer tout de suite. Ensuite, compte les cases jusqu'à l'anneau vert.",
        win: 'Drone grillé !',
        optimal: 2,
        def: def(['..c..E'], [0, 0], ['move', 'zap'], { drones: [{ from: [3, 0], to: [3, 0] }] }),
        solution: [block('zap'), move(5)],
      },
      {
        goal: 'Un piège, un virage, un drone. Tout y est.',
        hint: "Avance de 2, saute le piège, tourne à gauche… et regarde bien ce qui t'attend avant d'avancer.",
        win: 'Quel pilote !',
        optimal: 6,
        def: def(['    E', '    .', '..c..'], [0, 2], ['move', 'left', 'right', 'jump', 'zap'], { worlds: [{ trapsAt: [[3, 2]] }], drones: [{ from: [4, 1], to: [4, 1] }] }),
        solution: [move(2), block('jump'), left(), block('zap'), move(2)],
      },
    ],
  },
  'apprendre-python': {
    mode: 'python',
    levels: [
      {
        goal: 'Écris le code qui mène Bip à la sortie, en passant par le cristal.',
        hint: 'Avance de 3, tourne à gauche avec turn_left(), puis avance encore de 2.',
        win: 'Tu viens de coder !',
        optimal: 3,
        def: def(['   E', '   .', '..c.'], [0, 2], ['move', 'left', 'right']),
        code: 'forward(1)\n',
        solution: [move(3), left(), move(2)],
      },
      {
        goal: "Trois marches identiques. N'écris le mouvement qu'une fois !",
        hint: 'Dans la boucle, décalées de 4 espaces : forward(1), turn_left(), forward(1), turn_right().',
        win: 'Ta première boucle !',
        optimal: 5,
        def: def(STAIRS_3, [0, 3], ['move', 'left', 'right', 'repeat']),
        code: 'for i in range(3):\n    forward(1)\n',
        solution: [stairs(3)],
      },
    ],
  },
  'boucle-python': {
    mode: 'blocks',
    levels: [
      {
        goal: 'Trois pièges à sauter. Tu y arrives avec 2 blocs seulement ?',
        hint: 'Ajoute « répéter », règle-le sur 3, puis mets sauter() dedans.',
        win: 'Boing, boing, boing !',
        optimal: 2,
        def: def(['..c.c.E'], [0, 0], ['jump', 'repeat'], { worlds: [{ traps: [1, 3, 5] }] }),
        solution: [repeat(3, block('jump'))],
      },
      {
        goal: "Un escalier de 4 marches. Trouve le mouvement d'une seule marche, puis répète-le.",
        hint: 'Une marche : avancer(1), gauche(), avancer(1), droite(). À la fin, Bip regarde de nouveau vers la droite.',
        win: 'Escalier avalé !',
        optimal: 5,
        def: def(['    E', '   .c', '  .c ', ' .c  ', '..   '], [0, 4], ['move', 'left', 'right', 'repeat']),
        solution: [stairs(4)],
      },
    ],
  },
  'condition-python': {
    mode: 'blocks',
    levels: [
      {
        goal: "Parfois il y a un piège, parfois non. Un seul programme doit réussir dans les deux cas.",
        hint: "Si piège devant : sauter(). Sinon : avancer(2). Après le si, il reste une case jusqu'à la sortie.",
        win: 'Bip sait décider !',
        optimal: 4,
        def: def(['..cE'], [0, 0], ['move', 'jump', 'cond'], { conds: ['trapA'], worlds: [{ traps: [1] }, { map: ['.ccE'] }] }),
        solution: [cond('trapA', [block('jump')], [move(2)]), move(1)],
      },
      {
        goal: 'Feu vert : le pont du haut est solide. Feu rouge : celui du bas.',
        hint: "Avance jusqu'au feu. Si vert, tourne à gauche, sinon à droite. Puis avance de 2, dans les deux cas.",
        win: 'Aucun pont ne te résiste !',
        optimal: 5,
        def: def(['  E', '  u', '..S', '  d', '  E'], [0, 2], ['move', 'left', 'right', 'cond'], { conds: ['sigG'], worlds: [{ signal: 'vert', safe: 'haut' }, { signal: 'rouge', safe: 'bas' }] }),
        solution: [move(2), cond('sigG', [left()], [right()]), move(2)],
      },
    ],
  },
  'apres-scratch': {
    mode: 'blocks',
    levels: [
      {
        goal: 'Ce programme a un bug. Lance-le, regarde où Bip se trompe, puis répare-le.',
        hint: 'Bip tourne une case trop tôt : change le premier nombre.',
        win: 'Bug écrasé !',
        optimal: 3,
        def: def(['   E', '   c', '....'], [0, 2], ['move', 'left', 'right']),
        starter: [move(2), left(), move(2)],
        solution: [move(3), left(), move(2)],
      },
      {
        goal: "Deux bugs se cachent dans cette boucle. Regarde aussi le Python changer.",
        hint: "Il y a 3 marches, pas 2. Et à la fin d'une marche, Bip doit se retourner vers la droite.",
        win: 'Débogueur confirmé !',
        optimal: 5,
        def: def(STAIRS_3, [0, 3], ['move', 'left', 'right', 'repeat']),
        starter: [repeat(2, move(1), left(), move(1), left())],
        solution: [stairs(3)],
      },
    ],
  },
  profs: {
    mode: 'blocks',
    levels: [
      {
        goal: 'La première mission de vos élèves : mener Bip à la sortie en ramassant le cristal.',
        hint: 'Un seul bloc suffit : avancer, réglé sur 4.',
        win: 'Premier programme !',
        optimal: 1,
        def: def(['..c.E'], [0, 0], ['move']),
        solution: [move(4)],
      },
      {
        goal: 'Un virage : la gauche de Bip est-elle aussi la vôtre ?',
        hint: 'Avancer de 4, tourner à gauche, avancer de 2.',
        win: 'La classe !',
        optimal: 3,
        def: def(['    E', '    .', '..c..'], [0, 2], ['move', 'left', 'right']),
        solution: [move(4), left(), move(2)],
      },
    ],
  },
}
