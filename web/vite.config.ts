import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

/** Pages de contenu, lisibles sans JavaScript : un dossier par adresse (web/<adresse>/index.html). */
const PAGES = ['jeu-de-programmation', 'apprendre-python', 'boucle-python', 'condition-python', 'apres-scratch', 'profs', 'mentions-legales', 'conditions', 'confidentialite']

/** Morceaux communs aux pages : <!-- @header --> est remplacé par landing/header.html. */
const parts: Plugin = {
  name: 'bip-parts',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/<!-- @(\w+) -->/g, (_, name: string) => readFileSync(`landing/${name}.html`, 'utf8')),
  },
}

/** Identité de l'éditeur (%LEGAL_NAME%…) : elle vit dans web/.env.local, jamais dans Git. Modèle : .env.example. */
const legal = (env: Record<string, string>): Plugin => ({
  name: 'bip-legal',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace(/%(LEGAL_\w+)%/g, (_, key: string) => {
      if (!env[key]) console.warn(`${key} manque dans web/.env.local`)
      return (env[key] || '[à compléter]').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    }),
  },
})

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), parts, legal(env)],
    build: { rolldownOptions: { input: ['index.html', ...PAGES.map((p) => `${p}/index.html`)] } },
    server: {
      // Même origine que l'API en dev : /api est relayé vers Symfony
      proxy: { '/api': { target: env.API_TARGET || 'http://127.0.0.1:8000', changeOrigin: true } },
    },
  }
})
