/** Enregistre un fichier fabriqué dans la page. */
export function downloadBlob(file: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = file
  a.click()
  URL.revokeObjectURL(url)
}

/** Télécharge un tableau en CSV (séparateur « ; » et BOM : s'ouvre directement dans Excel). */
export function downloadCsv(name: string, rows: (string | number | null)[][]) {
  const cell = (v: string | number | null) => {
    // Un texte qui commence par = + - @ serait exécuté comme une formule par le tableur
    const s = String(v ?? '').replace(/^[=+\-@]/, "'$&")
    return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
  }
  downloadBlob(`bipcode-${name}.csv`, new Blob([`\uFEFF${rows.map((r) => r.map(cell).join(';')).join('\r\n')}`], { type: 'text/csv' }))
}
