const formattingTags = new Set(['b', 'strong', 'i', 'em', 'u', 'p', 'div', 'br', 'h3', 'h4', 'ul', 'ol', 'li'])
const discardedTags = new Set(['script', 'style', 'template', 'iframe', 'object', 'svg', 'math'])

export function sanitizeProblemHtml(html: string) {
  const parsed = document.createElement('template')
  parsed.innerHTML = html
  const output = document.createElement('div')
  function append(source: Node, target: Node) {
    if (source.nodeType === Node.TEXT_NODE) {
      target.appendChild(document.createTextNode(source.textContent ?? ''))
      return
    }
    if (!(source instanceof Element) || discardedTags.has(source.localName)) return
    if (formattingTags.has(source.localName)) {
      const element = document.createElement(source.localName)
      target.appendChild(element)
      target = element
    }
    source.childNodes.forEach((child) => append(child, target))
  }
  parsed.content.childNodes.forEach((node) => append(node, output))
  return output.innerHTML
}
