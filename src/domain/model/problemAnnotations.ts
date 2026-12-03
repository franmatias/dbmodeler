import type { ProjectFile } from './project'

export const annotations = {
  entity: { label: 'Entidad normal', color: '#b9defa' },
  weak: { label: 'Entidad débil', color: '#ffd4ad' },
  attribute: { label: 'Atributo', color: '#bcebd0' },
  relationship: { label: 'Relación', color: '#f6c6e4' },
  hierarchy: { label: 'Jerarquía', color: '#ddd0fa' },
  rule: { label: 'Regla o cardinalidad', color: '#f9e79b' },
} as const

export type Annotation = keyof typeof annotations
export type HighlightedFragment = { category: Annotation; text: string }
export type ExampleKeywords = Partial<Record<Annotation, readonly string[]>>

export function isAnnotation(value: string): value is Annotation {
  return Object.hasOwn(annotations, value)
}

export function annotationAttributes(key: Annotation) {
  const { label, color } = annotations[key]
  return { 'data-annotation': key, style: 'background-color: ' + color + '; color: #172433', title: label }
}

function escapeHtml(text: string) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

export function highlightExampleStatement(project: ProjectFile, keywords: ExampleKeywords) {
  const description = project.project.description
  if (!description) return
  const categories = new Map<string, Annotation>()
  for (const [category, phrases] of Object.entries(keywords)) {
    if (isAnnotation(category)) for (const phrase of phrases) categories.set(phrase.toLowerCase(), category)
  }
  if (!categories.size) return
  const terms = [...categories.keys()].sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp('(?<![\\p{L}\\p{N}_])(' + terms.join('|') + ')(?![\\p{L}\\p{N}_])', 'giu')
  project.project.descriptionHtml = description.split('\n\n').map((paragraph) => {
    let html = ''
    let end = 0
    for (const match of paragraph.matchAll(pattern)) {
      const start = match.index
      const word = match[0]
      const category = categories.get(word.toLowerCase())
      if (!category) continue
      const attrs = annotationAttributes(category)
      html += escapeHtml(paragraph.slice(end, start))
        + `<mark data-annotation="${category}" style="${attrs.style}" title="${attrs.title}">${escapeHtml(word)}</mark>`
      end = start + word.length
    }
    return '<p>' + html + escapeHtml(paragraph.slice(end)) + '</p>'
  }).join('')
}
