import { toPython } from '../game/python'
import type { LevelDefinition, Program } from '../game/types'
import { downloadBlob } from './download'

/** Terrains du Labo (mêmes noms que LabController::TERRAINS côté serveur). Toutes les règles de l'aventure, sans objectif imposé. */
export type Terrain = 'room' | 'maze' | 'vault' | 'depot'
export const TERRAINS: Terrain[] = ['room', 'maze', 'vault', 'depot']

const base: Pick<LevelDefinition, 'palette' | 'conds' | 'worlds'> = {
  palette: ['move', 'left', 'right', 'jump', 'repeat', 'loopwhile', 'cond', 'func', 'call', 'setvar', 'read', 'open'],
  conds: ['trapA', 'clearA', 'wallA', 'notArr'],
  worlds: [{}],
}
export const LAB: Record<Terrain, LevelDefinition> = {
  room: { ...base, map: ['c.......c', '.........', '.........', '.........', 'c.......E'], start: [4, 2] },
  maze: { ...base, map: ['...#....', '.#.#.##.', '.#...#..', '.####.#.', '......#E'], start: [0, 0], worlds: [{ trapsAt: [[2, 4], [6, 0]] }] },
  vault: { ...base, map: ['####T####', '#...#..c#', '#...D...#', '#...#..E#', '#########'], start: [1, 2], doorCode: 58 },
  // Entrepôt : les blocs de liste, à la place des pièges et des portes
  depot: {
    map: ['T.......E', '....c....', '...c.....', '.........'], start: [0, 3], worlds: [{ list: [3, 1, 4] }], conds: [],
    palette: ['move', 'left', 'right', 'jump', 'list', 'readlist', 'append', 'reverse', 'item', 'foreach', 'movex', 'repeat', 'func', 'call'],
  },
}

/** Les commandes de Bip en Python : le fichier téléchargé rejoue le programme sur le même terrain, sans installation. */
const RUNTIME = `SIDES = ["right", "down", "left", "up"]
DX, DY = [1, 0, -1, 0], [0, 1, 0, -1]
facing, code, door_open, actions, turns = 0, None, False, 0, 0
crystals = {(cx, cy) for cy, row in enumerate(MAP) for cx, c in enumerate(row) if c == "c"}

def show(text):
    global actions
    actions += 1
    print(f"{actions:3}. {text:<18} x={bip_x} y={bip_y} {SIDES[facing]}")

def stop(text):
    print(text)
    sys.exit()

def tile(n=1):
    cx, cy = bip_x + DX[facing] * n, bip_y + DY[facing] * n
    if not (0 <= cy < len(MAP) and 0 <= cx < len(MAP[cy])):
        return "empty"
    if (cx, cy) in TRAPS:
        return "trap"
    if MAP[cy][cx] in "#T" or (MAP[cy][cx] == "D" and not door_open):
        return "wall"
    return "empty"

def go(n, text):
    global bip_x, bip_y
    if tile(n) == "wall":
        stop("Bump! A wall.")
    bip_x, bip_y = bip_x + DX[facing] * n, bip_y + DY[facing] * n
    if not (0 <= bip_y < len(MAP) and 0 <= bip_x < len(MAP[bip_y])) or MAP[bip_y][bip_x] == " ":
        stop("Bip fell into the void.")
    if (bip_x, bip_y) in TRAPS:
        stop("Ouch, a trap!")
    crystals.discard((bip_x, bip_y))
    show(text)
    if MAP[bip_y][bip_x] == "E" and not crystals:
        stop("Yay, the exit!")

def forward(n=1):
    for _ in range(n):
        go(1, "forward")

def jump():
    if tile() == "wall":
        stop("Bump! Too high to jump.")
    go(2, "jump")

def turn_left():
    global facing
    facing = (facing + 3) % 4
    show("turn_left")

def turn_right():
    global facing
    facing = (facing + 1) % 4
    show("turn_right")

def ahead():
    return tile()

def once_more():
    global turns
    turns += 1
    if turns > 400 or actions > 400:
        stop("This loop never ends.")

def arrived():
    once_more()
    return MAP[bip_y][bip_x] == "E"

def read_list():
    show("read_list")
    return list(MESSAGE)

def read_terminal():
    show("read_terminal")
    return DOOR_CODE

def open_door(code):
    global door_open
    cx, cy = bip_x + DX[facing], bip_y + DY[facing]
    if not (0 <= cy < len(MAP) and 0 <= cx < len(MAP[cy])) or MAP[cy][cx] != "D":
        stop("Which door?")
    if code != DOOR_CODE:
        stop("Wrong code!")
    door_open = True
    show("open_door")`

export function standalonePython(name: string, terrain: Terrain, program: Program): string {
  const def = LAB[terrain]
  const lines: string[] = []
  for (const l of toPython(program)) {
    lines.push('    '.repeat(l.depth) + l.text)
    // Dans le jeu, les variables sont partagées par tout le programme
    if (l.text.startsWith('def ')) lines.push(`${'    '.repeat(l.depth + 1)}global code, numbers, x`)
    // Une liste qui s'allonge pendant qu'on la parcourt ne finirait jamais
    if (l.text.startsWith('for x in')) lines.push(`${'    '.repeat(l.depth + 1)}once_more()`)
  }
  const traps = (def.worlds[0].trapsAt ?? []).map(([x, y]) => `(${x}, ${y})`)
  return [
    `# ${name} - Bip-Code - https://playbipcode.com`,
    'import sys', '',
    'MAP = [', ...def.map.map((r) => `    ${JSON.stringify(r)},`), ']',
    `TRAPS = {${traps.join(', ')}}`.replace('{}', 'set()'),
    `DOOR_CODE = ${def.doorCode ?? 0}`,
    `MESSAGE = [${(def.worlds[0].list ?? []).join(', ')}]`,
    `bip_x, bip_y = ${def.start.join(', ')}`, '',
    RUNTIME, '', '',
    '# ---------- program ----------',
    ...lines,
    'print("The end.")', '',
  ].join('\n')
}

export const downloadText = (file: string, text: string) => downloadBlob(file, new Blob([text], { type: 'text/x-python;charset=utf-8' }))
