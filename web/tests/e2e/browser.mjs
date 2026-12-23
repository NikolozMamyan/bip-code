// Pilote Chrome par son protocole de débogage, sans dépendance (WebSocket est intégré à Node 22).
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const PATHS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
]
const TIMEOUT = 15_000

/** Attend qu'une fonction rende une valeur vraie, sinon échoue en disant ce qu'on attendait. */
export async function until(what, fn, timeout = TIMEOUT) {
  const end = Date.now() + timeout
  for (;;) {
    const v = await fn()
    if (v) return v
    if (Date.now() > end) throw new Error(`Délai dépassé : ${what}`)
    await sleep(60)
  }
}

export async function launchBrowser() {
  const exe = PATHS.find((p) => p && existsSync(p))
  if (!exe) throw new Error('Chrome introuvable : indique son chemin dans CHROME_PATH.')
  // Profil jetable : jamais celui de l'utilisateur
  const profile = mkdtempSync(join(tmpdir(), 'bip-e2e-'))
  // Se présente comme un visiteur ordinaire : le site n'enregistre pas les visites des robots
  const chrome = spawn(exe, [
    '--headless=new', '--disable-blink-features=AutomationControlled', '--user-agent=Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--lang=fr-FR', '--accept-lang=fr-FR',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank',
  ], { stdio: 'ignore' })
  const portFile = join(profile, 'DevToolsActivePort')
  const [port, path] = await until('le démarrage de Chrome', () => existsSync(portFile) && readFileSync(portFile, 'utf8').includes('/') && readFileSync(portFile, 'utf8').trim().split('\n'))
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`)
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('Connexion à Chrome impossible')) })

  let id = 0
  const waiting = new Map()
  const listeners = new Map()
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) {
      const { ok, ko } = waiting.get(m.id)
      waiting.delete(m.id)
      if (m.error) ko(new Error(m.error.message))
      else ok(m.result)
    } else listeners.get(m.sessionId)?.(m)
  }
  const send = (method, params = {}, sessionId) => new Promise((ok, ko) => {
    waiting.set(++id, { ok, ko })
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })

  return {
    /** Nouveau joueur : navigation privée à part (ni session, ni stockage partagés avec les autres). */
    async player(origin, { width = 1280, height = 900 } = {}) {
      const { browserContextId } = await send('Target.createBrowserContext')
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
      const page = new Page((m, p) => send(m, p, sessionId), origin)
      listeners.set(sessionId, (m) => page.onEvent(m))
      for (const d of ['Page', 'Runtime', 'Network']) await page.cdp(`${d}.enable`)
      await page.cdp('Emulation.setFocusEmulationEnabled', { enabled: true })
      await page.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
      await page.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      page.close = async () => {
        listeners.delete(sessionId)
        await send('Target.disposeBrowserContext', { browserContextId })
      }
      return page
    },
    async close() {
      await send('Browser.close').catch(() => {})
      ws.close()
      await until('la fermeture de Chrome', () => chrome.exitCode !== null || chrome.signalCode !== null, 5000).catch(() => chrome.kill())
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 })
    },
  }
}

/** Cherche un élément visible : sélecteur CSS, et texte contenu si demandé. Exécuté dans la page. */
const FIND = `(sel, text) => [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length && (text === null || (e.textContent + ' ' + (e.getAttribute('aria-label') ?? '')).includes(text)))`

class Page {
  errors = []
  constructor(cdp, origin) {
    this.cdp = cdp
    this.origin = origin
  }

  onEvent({ method, params }) {
    if (method === 'Runtime.exceptionThrown') this.errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text)
    if (method === 'Network.responseReceived' && params.response.status >= 500) this.errors.push(`${params.response.status} ${params.response.url}`)
  }

  async eval(fn, ...args) {
    const { result, exceptionDetails } = await this.cdp('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }

  async open(path = '/') {
    await this.cdp('Page.navigate', { url: 'about:blank' })
    await this.cdp('Page.navigate', { url: this.origin + path })
  }

  resize({ width, height }) { return this.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }) }
  /** Change d'écran comme un lien du menu. */
  hash(h) { return this.eval((x) => { window.location.hash = x }, h) }

  has(sel, text = null) { return this.eval(`(s, t) => !!(${FIND})(s, t)`, sel, text).catch(() => false) }
  see(sel, text = null, timeout) {
    return until(`voir « ${text ?? sel} »`, () => this.has(sel, text), timeout).catch(async (e) => {
      throw new Error(`${e.message}\nÀ l'écran : ${(await this.eval(() => `${location.hash} ${document.body.innerText}`).catch(() => '')).replace(/\s+/g, ' ').slice(0, 500)}`)
    })
  }
  gone(sel, text = null) { return until(`ne plus voir « ${text ?? sel} »`, async () => !(await this.has(sel, text))) }
  text(sel) { return this.eval((s) => document.querySelector(s)?.innerText ?? '', sel) }

  /** Vrai clic de souris : échoue si l'élément est désactivé ou recouvert par un autre. */
  async click(sel, text = null) {
    await this.see(sel, text)
    const at = await until(`pouvoir cliquer sur « ${text ?? sel} »`, () => this.eval(`async (s, t) => {
      const e = (${FIND})(s, t)
      if (!e || e.disabled) return null
      e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' })
      const before = e.getBoundingClientRect()
      await new Promise((r) => setTimeout(r, 50))
      const r = e.getBoundingClientRect()
      if (r.x !== before.x || r.y !== before.y) return null
      const [x, y] = [r.x + r.width / 2, r.y + r.height / 2]
      return e.contains(document.elementFromPoint(x, y)) ? { x, y } : null
    }`, sel, text))
    const mouse = (type) => this.cdp('Input.dispatchMouseEvent', { type, ...at, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 })
    await mouse('mouseMoved')
    await mouse('mousePressed')
    await mouse('mouseReleased')
  }

  /** Remplace le contenu d'un champ, au clavier. */
  async fill(sel, value) {
    await this.click(sel)
    await this.eval((s) => document.querySelector(s).select(), sel)
    await this.cdp('Input.insertText', { text: String(value) })
  }

  /** Touche du clavier, sur l'élément qui a le focus : « Tab », « Enter », « Alt+ArrowUp »… */
  async press(combo, times = 1) {
    const names = combo.split(/\+(?=.)/)
    const key = names.pop()
    const modifiers = names.reduce((n, m) => n | { Alt: 1, Control: 2, Shift: 8 }[m], 0)
    const [code, text] = { Enter: [13, '\r'], ' ': [32, ' '], Tab: [9], Escape: [27], End: [35], Home: [36], ArrowLeft: [37], ArrowUp: [38], ArrowRight: [39], ArrowDown: [40], Delete: [46], Backspace: [8] }[key] ?? [key.toUpperCase().charCodeAt(0), key]
    for (let i = 0; i < times; i++) {
      const e = { key, code: key, windowsVirtualKeyCode: code, modifiers }
      await this.cdp('Input.dispatchKeyEvent', { type: text && !modifiers ? 'keyDown' : 'rawKeyDown', ...e, ...(text && !modifiers && { text }) })
      await this.cdp('Input.dispatchKeyEvent', { type: 'keyUp', ...e })
    }
  }
  /** Élément qui a le focus : son nom lu à voix haute. */
  focused() { return this.eval(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent) }
  /** Avance avec Tab jusqu'à l'élément voulu, comme un joueur sans souris. */
  async tabTo(sel, key = 'Tab') {
    for (let i = 0; i < 120; i++) {
      if (await this.eval((s) => document.activeElement.matches(s), sel)) return
      await this.press(key)
    }
    throw new Error(`« ${sel} » est inaccessible avec ${key}`)
  }

  /** Coupe ou rétablit l'accès à l'API. */
  block(on) { return this.cdp('Network.setBlockedURLs', { urls: on ? ['*/api/*'] : [] }) }
  async screenshot(file) {
    const { writeFileSync } = await import('node:fs')
    writeFileSync(file, Buffer.from((await this.cdp('Page.captureScreenshot')).data, 'base64'))
  }
}
