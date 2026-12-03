import { download } from '../../services/download'
import diagramStyles from './diagram.css?raw'

export async function exportImage(scene: SVGGElement, filename: string, format: 'png' | 'svg', styles = diagramStyles) {
  const bounds = scene.getBBox()
  const padding = 32
  const width = Math.max(bounds.width, 1) + padding * 2
  const height = Math.max(bounds.height, 1) + padding * 2
  const scale = format === 'svg' ? 1 : Math.min(2, 4096 / Math.max(width, height))
  const imageWidth = Math.max(1, Math.ceil(width * scale))
  const imageHeight = Math.max(1, Math.ceil(height * scale))
  const left = bounds.x - padding
  const top = bounds.y - padding
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', `${left} ${top} ${width} ${height}`)
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.setAttribute('width', String(imageWidth))
  svg.setAttribute('height', String(imageHeight))
  const computed = getComputedStyle(scene)
  const style = document.createElementNS(ns, 'style')
  const variables = ['--text', '--surface', '--line', '--accent', '--accent-soft', '--canvas', '--background', '--border', '--muted',
    '--diagram-bg', '--diagram-stroke', '--diagram-weight', '--diagram-corner', '--diagram-dash']
  for (const token of variables) {
    const value = computed.getPropertyValue(token).trim()
    if (value) svg.style.setProperty(token, value)
  }
  svg.style.fontFamily = computed.fontFamily
  style.textContent = styles
  svg.append(style)

  const background = document.createElementNS(ns, 'rect')
  background.setAttribute('x', String(left))
  background.setAttribute('y', String(top))
  background.setAttribute('width', String(width))
  background.setAttribute('height', String(height))
  background.style.fill = 'var(--diagram-bg, var(--canvas))'
  const content = scene.cloneNode(true) as SVGGElement
  content.querySelectorAll('[data-export-ignore]').forEach((item) => item.remove())
  svg.append(background, content)

  const source = new XMLSerializer().serializeToString(svg)
  const vector = new Blob([source], { type: 'image/svg+xml;charset=utf-8' })
  if (format === 'svg') { download(vector, filename + '.svg'); return }
  const url = URL.createObjectURL(vector)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = imageWidth
    canvas.height = imageHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('El navegador no pudo preparar la imagen.')
    context.fillStyle = computed.getPropertyValue('--diagram-bg').trim() || computed.getPropertyValue('--canvas').trim()
    context.fillRect(0, 0, imageWidth, imageHeight)
    context.drawImage(image, 0, 0, imageWidth, imageHeight)
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!png) throw new Error('El navegador no pudo generar la imagen.')
    download(png, filename + '.png')
  } finally {
    URL.revokeObjectURL(url)
  }
}
