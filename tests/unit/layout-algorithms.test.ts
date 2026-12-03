import { expect, it } from 'vitest'
import { placeNodes } from '../../src/domain/layout'

it('agrupa dependencias cíclicas en una etapa y coloca después las dependientes', () => {
  const nodes = ['a', 'b', 'c', 'd'].map((id) => ({ id, width: 100, height: 50 }))
  const links = [{ source: 'a', target: 'b' }, { source: 'b', target: 'a' }, { source: 'b', target: 'c' }]
  const pipeline = new Map(placeNodes(nodes, links, 'pipeline').map((node) => [node.id, node]))
  expect(pipeline.get('a')?.x).toBe(pipeline.get('b')?.x)
  expect(pipeline.get('a')?.y).not.toBe(pipeline.get('b')?.y)
  expect(pipeline.get('c')!.x).toBeGreaterThan(pipeline.get('b')!.x)
  expect(placeNodes(nodes, links, 'compact')).not.toEqual(placeNodes(nodes, links, 'snowflake'))
})
