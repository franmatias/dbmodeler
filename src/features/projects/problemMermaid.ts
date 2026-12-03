export const MAX_MERMAID_LENGTH = 10_000
let configured = false

export async function renderProblemMermaid(source: string) {
  if (!source.trim()) throw new Error('Introduce el código Mermaid del diagrama.')
  if (source.length > MAX_MERMAID_LENGTH) throw new Error('El diagrama supera los 10 000 caracteres.')
  const { default: mermaid } = await import('mermaid')
  if (!configured) {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', htmlLabels: false,
      suppressErrorRendering: true, maxTextSize: MAX_MERMAID_LENGTH })
    configured = true
  }
  try {
    const { svg } = await mermaid.render('problem-mermaid-' + crypto.randomUUID(), source)
    return new Blob([svg], { type: 'image/svg+xml' })
  } catch {
    throw new Error('Código Mermaid no válido. Revisa la sintaxis del diagrama.')
  }
}
