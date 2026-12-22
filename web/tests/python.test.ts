import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parsePython, signature } from '../src/game/pyParse'
import { tokens, toPython } from '../src/game/python'
import type { BlockKind, CondKey, Program } from '../src/game/types'

const ALL = {
  palette: ['move', 'left', 'right', 'jump', 'open', 'setvar', 'repeat', 'loopwhile', 'cond', 'read', 'activate', 'wait', 'zap', 'shield', 'nova', 'zoe', 'func', 'call', 'list', 'readlist', 'append', 'reverse', 'item', 'foreach', 'movex', 'openx', 'scan', 'calc', 'setr', 'addr', 'inc', 'keep', 'mover', 'funcx', 'callx', 'ret', 'getr'] as BlockKind[],
  conds: ['sigG', 'sigR', 'trapA', 'clearA', 'notArr', 'wallA', 'laserA', 'droneA', 'cometA', 'fitX', 'gtN', 'ltN', 'eqN', 'gtR', 'ltR'] as CondKey[],
}
const text = (p: Program) => toPython(p).map((l) => '    '.repeat(l.depth) + l.text).join('\n')
const parse = (s: string) => parsePython(s, ALL)
const fails = (s: string, key: string, line: number) => {
  const r = parse(s)
  assert.equal(r.ok, false, s)
  if (!r.ok) assert.deepEqual([r.error.msg.key, r.error.line], [`py.${key}`, line], s)
}

test('aller-retour blocs → Python → blocs sur tous les programmes du jeu', () => {
  const { cases: levels } = JSON.parse(readFileSync('../api/tests/fixtures/engine.json', 'utf8')) as { cases: { programs: { program: Program }[] }[] }
  const cases = levels.flatMap((l) => l.programs)
  assert.ok(cases.length > 20)
  for (const c of cases) {
    const r = parse(text(c.program))
    assert.ok(r.ok, text(c.program))
    if (r.ok) assert.equal(signature(r.prog), signature(c.program))
  }
})

test('écritures tolérées', () => {
  const same = (a: string, b: string) => {
    const [x, y] = [parse(a), parse(b)]
    assert.ok(x.ok && y.ok, a)
    if (x.ok && y.ok) assert.equal(signature(x.prog), signature(y.prog))
  }
  same('forward( 3 )  # avance\n\n\nturn_left()', 'forward(3)\nturn_left()')
  same("if signal=='green':\n  jump()", 'if signal == "green":\n    jump()\nelse:\n    pass')
  same('if ahead() == "trap":\n    jump()\nelif ahead() == "wall":\n    turn_left()\nelse:\n    forward(1)', 'if ahead() == "trap":\n    jump()\nelse:\n    if ahead() == "wall":\n        turn_left()\n    else:\n        forward(1)')
  same('numbers = [ 2,3 ]\nfor x in numbers :\n  forward( x )', 'numbers = [2, 3]\nfor x in numbers:\n    forward(x)')
  same('numbers=[]\nnumbers . append( 4 )\nx = numbers [0]', 'numbers = []\nnumbers.append(4)\nx = numbers[0]')
  same('x=distance( )\nx -= 1\nx//=2\nresult += x\nresult = x+result\nresult+=1', 'x = distance()\nx = x - 1\nx = x // 2\nresult = result + x\nresult = result + x\nresult = result + 1')
  same('while (x>0):\n  if x==result :\n    jump()'.replace('x==result', 'x<result'), 'while x > 0:\n    if x < result:\n        jump()\n    else:\n        pass')
  same('def helper( x ) :\n  x//=2\n  return   x\nhelper( 3 )\nresult=helper( x )', 'def helper(x):\n    x = x // 2\n    return x\nhelper(3)\nresult = helper(x)')
  same('for pas in range(2):\n\tforward()', 'for i in range(2):\n    forward(1)')
})

test('erreurs expliquées à la bonne ligne', () => {
  fails('forward(3)\nfoward(2)', 'didYouMean', 2)
  fails('forward 3', 'parens', 1)
  fails('forward(12)', 'range', 1)
  fails('forward(y)', 'number', 1)
  fails('for i in range(3)\n    jump()', 'colon', 1)
  fails('for i in range(3):\njump()', 'emptyBody', 1)
  fails('  jump()', 'indent', 1)
  fails('jump()\n    jump()', 'indent', 2)
  fails('for i in range(2):\n    for j in range(2):\n        jump()\n      jump()', 'indent', 4)
  fails('else:\n    jump()', 'lonelyElse', 1)
  fails('while True:\n    jump()', 'condition', 1)
  fails('def saut():\n    jump()', 'defShape', 1)
  fails('y = 3', 'variable', 1)
  fails('read_terminal()', 'readAlone', 1)
  fails('for n in numbers:\n    jump()', 'forEachShape', 1)
  fails('numbers = 3', 'listShape', 1)
  fails('numbers = [2, 12]', 'range', 1)
  fails('numbers = [1, 2,]', 'number', 1)
  fails('numbers = [1,1,1,1,1,1,1,1,1]', 'listLong', 1)
  fails('x = 3', 'itemShape', 1)
  fails('x = x / 2', 'itemShape', 1)
  fails('x = x + 12', 'range', 1)
  fails('if x = 3:\n    jump()', 'condition', 1)
  fails('if x > 12:\n    jump()', 'range', 1)
  fails('while ahead() == "empty":\n    jump()', 'condition', 1)
  fails('result = result * 2', 'resultShape', 1)
  fails('def helper(y):\n    jump()', 'defShape', 1)
  fails('return', 'returnShape', 1)
  fails('return x + 1', 'returnShape', 1)
  fails('helper(x)', 'number', 1)
  fails('helper(12)', 'range', 1)
  fails('result = helper(3)', 'resultShape', 1)
  fails('numbers.reverse(1)', 'noArg', 1)
  fails('numbers.push(3)', 'unknown', 1)
})

test('aucun autre Python ne passe', () => {
  for (const s of ['import os', '__import__("os").system("ls")', 'eval("1")', 'print(1)', 'constructor()', 'toString()', '__proto__()', 'code = open("/etc/passwd")', 'lambda: 0', 'forward(1); jump()', 'def f():\n    jump()']) {
    assert.equal(parse(s).ok, false, s)
  }
  const r = parsePython('zap()', { palette: ['move'], conds: [] })
  assert.ok(!r.ok && r.error.msg.key === 'py.unavailable')
  // Hors des missions sur les listes, x n'existe pas
  const x = parsePython('forward(x)', { palette: ['move'], conds: [] })
  assert.ok(!x.ok && x.error.msg.key === 'py.number')
  // aide() et aide(x) : seule la forme proposée par la mission est acceptée
  const param = { palette: ['funcx', 'callx', 'movex'] as BlockKind[], conds: [] }
  for (const [s, key] of [['def helper():\n    forward(x)', 'defShape'], ['helper()', 'argMissing']]) {
    const r3 = parsePython(s, param)
    assert.ok(!r3.ok && r3.error.msg.key === `py.${key}`, s)
  }
  const plain = parsePython('helper(3)', { palette: ['func', 'call'], conds: [] })
  assert.ok(!plain.ok && plain.error.msg.key === 'py.noArg')
  // Une comparaison n'est acceptée que si la mission la propose
  for (const s of ['if x > 3:\n    jump()', 'while x > 3:\n    jump()']) {
    const r2 = parsePython(s, { palette: ['cond', 'loopwhile', 'jump'], conds: ['trapA'] })
    assert.ok(!r2.ok && r2.error.msg.key === 'py.condition')
  }
})

test('la coloration ne perd aucun caractère', () => {
  for (const s of ['if signal == "gre', 'forward(3', '  Avancer!! é 12a', 'return x', 'result = helper(x)', 'code = 42  # ok', '"', '']) assert.equal(tokens(s).map((t) => t.t).join(''), s)
})
