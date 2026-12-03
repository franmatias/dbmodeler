import TurndownService from 'turndown'
import { problemNoteCategories } from '../../domain/model/problemNotes'
import type { ProjectFile } from '../../domain/model/project'
import { analysisNotesSummary } from '../../domain/model/analysisNotes'
import { annotationAttributes, isAnnotation, type HighlightedFragment } from '../../domain/model/problemAnnotations'
export const maxImageData = 700_000
export const maxEmbeddedImages = 2_500_000
export const isEmbeddedPng = (url: string) => url.length <= maxImageData && /^data:image\/png;base64,[\w+/]+=*$/i.test(url)

const formattingTags = new Set(['b', 'strong', 'i', 'em', 'u', 'mark', 's', 'strike', 'del', 'p', 'div', 'br', 'hr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'img'])
const discardedTags = new Set(['script', 'style', 'template', 'iframe', 'object', 'svg', 'math'])

export function sanitizeProblemHtml(html: string, allowImages = true) {
  const parsed = document.createElement('template')
  parsed.innerHTML = html
  const output = document.createElement('div')
  let totalImageData = 0
  function append(source: Node, target: Node) {
    if (source.nodeType === Node.TEXT_NODE) {
      target.appendChild(document.createTextNode(source.textContent ?? ''))
      return
    }
    if (!(source instanceof Element) || discardedTags.has(source.localName)) return
    if (formattingTags.has(source.localName)) {
      const annotation = source.getAttribute('data-annotation') ?? ''
      const highlight = (source.localName === 'mark' || source.localName === 'u') && isAnnotation(annotation)
      const element = document.createElement(highlight ? 'mark' : source.localName)
      if (source.localName === 'img') {
        const src = source.getAttribute('src') ?? ''
        if (!allowImages || !isEmbeddedPng(src) || totalImageData + src.length > maxEmbeddedImages) return
        totalImageData += src.length
        element.setAttribute('alt', (source.getAttribute('alt') ?? '').slice(0, 250))
        element.setAttribute('src', src)
      }
      if (highlight && isAnnotation(annotation)) {
        for (const [name, value] of Object.entries(annotationAttributes(annotation))) element.setAttribute(name, value)
      }
      if (source.localName === 'code' && source.classList.contains('language-mermaid')) element.className = 'language-mermaid'
      if (source.localName === 'ol' && /^\d{1,6}$/.test(source.getAttribute('start') ?? '')) {
        element.setAttribute('start', source.getAttribute('start')!)
      }
      target.appendChild(element)
      target = element
    }
    source.childNodes.forEach((child) => append(child, target))
  }
  parsed.content.childNodes.forEach((node) => append(node, output))
  return output.innerHTML
}

export function plainProblemHtml(text: string) {
  return text.replaceAll('\r\n', '\n').split(/\n{2,}/).map((paragraph) => {
    const element = document.createElement('p')
    element.textContent = paragraph
    return element.outerHTML.replaceAll('\n', '<br>')
  }).join('')
}

export function highlightedFragments(html: string): HighlightedFragment[] {
  const parsed = document.createElement('template')
  parsed.innerHTML = sanitizeProblemHtml(html, false)
  const fragments: HighlightedFragment[] = []
  for (const mark of parsed.content.querySelectorAll('mark[data-annotation]')) {
    const category = mark.getAttribute('data-annotation') ?? ''
    const text = mark.textContent.replace(/\s+/gu, ' ').trim()
    if (text && isAnnotation(category)) fragments.push({ category, text })
  }
  return fragments
}

export async function embedProblemImage(file: File) {
  const extension = file.name.split('.').at(-1)?.toLowerCase()
  if (!['png', 'svg'].includes(extension ?? '')) throw new Error('Selecciona una imagen PNG o SVG.')
  if (file.size > 2 * 1024 * 1024) throw new Error('La imagen supera los 2 MiB.')
  return rasterizeProblemImage(new Blob([file], { type: extension === 'svg' ? 'image/svg+xml' : 'image/png' }))
}

export async function rasterizeProblemImage(blob: Blob, background?: string) {
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode().catch(() => { throw new Error('No se pudo leer la imagen.') })
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('La imagen no tiene dimensiones válidas.')
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')!
    if (background) {
      context.fillStyle = background
      context.fillRect(0, 0, canvas.width, canvas.height)
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL('image/png')
    if (!isEmbeddedPng(data)) throw new Error('La imagen es demasiado compleja. Prueba a reducir su tamaño antes de insertarla.')
    return data
  } finally { URL.revokeObjectURL(url) }
}

export function problemMarkdown(project: ProjectFile['project'], html: string) {
  const markdown = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-' })
  markdown.keep(['u', 'mark'])
  markdown.addRule('strike', { filter: (node) => ['s', 'del', 'strike'].includes(node.nodeName.toLowerCase()), replacement: (content) => '~~' + content + '~~' })
  markdown.addRule('embeddedImage', {
    filter: 'img',
    replacement: (_content, node) => {
      const alt = markdown.escape(node.getAttribute('alt') ?? '')
      return '![' + alt + '](' + node.getAttribute('src') + ')'
    },
  })
  const sections = analysisNotesSummary(project.analysisNotes).map(({ title, entries }) =>
    '### ' + title + '\n\n' + entries.map((entry) => '- ' + markdown.escape(entry)).join('\n'),
  )
  sections.push(...Object.entries(problemNoteCategories).flatMap(([key, label]) => {
    const notes = project.problemNotes?.[key as keyof typeof problemNoteCategories]?.filter((note) => note.trim()) ?? []
    return notes.length ? ['### ' + label + '\n\n' + notes.map((note) => '- ' + markdown.escape(note)).join('\n')] : []
  }))
  const description = markdown.turndown(sanitizeProblemHtml(html))
  const parts = ['# ' + markdown.escape(project.name.replace(/\s+/g, ' ')), description]
  if (sections.length) parts.push('## Notas de análisis', ...sections)
  return parts.filter(Boolean).join('\n\n') + '\n'
}
