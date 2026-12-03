import type { Box } from '../../domain/layout'

export const HEADER = 36
export const ROW = 25
export const WIDTH = 272

export function tableGeometry(compact: boolean) {
  return compact ? { header: 28, row: 20, width: 220 } : { header: HEADER, row: ROW, width: WIDTH }
}

export function routeTableLink(source: Box, target: Box, from: number, to: number, sameTable: boolean, lane = 0, compact = false) {
  const { header, row } = tableGeometry(compact)
  const y1 = source.y + header + row * (from + .5)
  const y2 = target.y + header + row * (to + .5)
  const gap = 22 + Math.abs(lane % 7) * 5
  if (sameTable) {
    const side = source.x + source.width
    const top = source.y - gap
    return `M ${side} ${y1} H ${side + gap} V ${top} H ${source.x - gap} V ${y2} H ${source.x}`
  }
  const rightward = target.x >= source.x
  const x1 = rightward ? source.x + source.width : source.x
  const x2 = rightward ? target.x : target.x + target.width
  if ((rightward && x1 <= x2) || (!rightward && x1 >= x2)) {
    const mid = (x1 + x2) / 2
    return `M ${x1} ${y1} H ${mid} V ${y2} H ${x2}`
  }
  const direction = rightward ? 1 : -1
  const bend = Math.min(source.y, target.y) - gap
  return `M ${x1} ${y1} H ${x1 + direction * gap} V ${bend} H ${x2 - direction * gap} V ${y2} H ${x2}`
}
