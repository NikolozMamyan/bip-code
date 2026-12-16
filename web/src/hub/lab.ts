import { toPython } from '../game/python'
import type { LevelDefinition, Program } from '../game/types'

/** Terrains du Labo (mêmes noms que LabController::TERRAINS côté serveur). Toutes les règles de l'aventure, sans objectif imposé. */
export type Terrain = 'room' | 'maze' | 'vault'
export const TERRAINS: Terrain[] = ['room', 'maze', 'vault']

const base: Pick<LevelDefinition, 'palette' | 'conds' | 'worlds'> = {
  palette: ['move', 'left', 'right', 'jump', 'repeat', 'loopwhile', 'cond', 'func', 'call', 'setvar', 'read', 'open'],
  conds: ['trapA', 'clearA', 'wallA', 'notArr'],
  worlds: [{}],
}
export const LAB: Record<Terrain, LevelDefinition> = {
  room: { ...base, map: ['c.......c', '.........', '.........', '.........', 'c.......E'], start: [4, 2] },
  maze: { ...base, map: ['...#....', '.#.#.##.', '.#...#..', '.####.#.', '......#E'], start: [0, 0], worlds: [{ trapsAt: [[2, 4], [6, 0]] }] },
  vault: { ...base, map: ['####T####', '#...#..c#', '#...D...#', '#...#..E#', '#########'], start: [1, 2], doorCode: 58 },
}

/** Les commandes de Bip en Python : le fichier téléchargé rejoue le programme sur le même terrain, sans installation. */
const RUNTIME = `SIDES = ["right", "down", "left", "up"]
DX, DY = [1, 0, -1, 0], [0, 1, 0, -1]
facing, code, door_open, actions = 0, None, False, 0
crystals = {(cx, cy) for cy, row in enumerate(MAP) for cx, c in enumerate(row) if c == "c"}

def show(text):
    global actions
    actions += 1
    print(f"{actions:3}. {text:<18} x={x} y={y} {SIDES[facing]}")

def stop(text):
    print(text)
    sys.exit()

def tile(n=1):
    cx, cy = x + DX[facing] * n, y + DY[facing] * n
    if not (0 <= cy < len(MAP) and 0 <= cx < len(MAP[cy])):
        return "empty"
    if (cx, cy) in TRAPS:
        return "trap"
    if MAP[cy][cx] in "#T" or (MAP[cy][cx] == "D" and not door_open):
        return "wall"
    return "empty"

def go(n, text):
    global x, y
    if tile(n) == "wall":
        stop("Bump! A wall.")
    x, y = x + DX[facing] * n, y + DY[facing] * n
    if not (0 <= y < len(MAP) and 0 <= x < len(MAP[y])) or MAP[y][x] == " ":
        stop("Bip fell into the void.")
    if (x, y) in TRAPS:
        stop("Ouch, a trap!")
    crystals.discard((x, y))
    show(text)
    if MAP[y][x] == "E" and not crystals:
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

def arrived():
    if actions > 400:
        stop("This loop never ends.")
    return MAP[y][x] == "E"

def read_terminal():
    show("read_terminal")
    return DOOR_CODE

def open_door(code):
    global door_open
    cx, cy = x + DX[facing], y + DY[facing]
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
    // Dans le jeu, la variable code est partagée par tout le programme
    if (l.text.startsWith('def ')) lines.push(`${'    '.repeat(l.depth + 1)}global code`)
  }
  const traps = (def.worlds[0].trapsAt ?? []).map(([x, y]) => `(${x}, ${y})`)
  return [
    `# ${name} - Bip-Code - https://playbipcode.com`,
    'import sys', '',
    'MAP = [', ...def.map.map((r) => `    ${JSON.stringify(r)},`), ']',
    `TRAPS = {${traps.join(', ')}}`.replace('{}', 'set()'),
    `DOOR_CODE = ${def.doorCode ?? 0}`,
    `x, y = ${def.start.join(', ')}`, '',
    RUNTIME, '', '',
    '# ---------- program ----------',
    ...lines,
    'print("The end.")', '',
  ].join('\n')
}

export function downloadText(file: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/x-python;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = file
  a.click()
  URL.revokeObjectURL(url)
}
