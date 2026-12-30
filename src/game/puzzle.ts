import winterArt from '../assets/level1/puzzle.png'
import type { Point, WorldId } from './world'

export const puzzleSize = { width: 420, height: 280 }

export interface PuzzlePiece {
  enemyId: string
  slot: string
  outline: readonly Point[]
}

export interface PuzzleDefinition {
  title: string
  artwork: string
  pieces: readonly PuzzlePiece[]
}

export interface PuzzleProgress {
  found: string[]
  placed: string[]
}

const tabProfile = [
  [0, 0], [.32, 0], [.39, .03], [.41, .15], [.36, .34], [.35, .57],
  [.38, .79], [.43, .94], [.5, 1], [.57, .94], [.62, .79], [.65, .57],
  [.64, .34], [.59, .15], [.61, .03], [.68, 0], [1, 0],
]

function seam(start: Point, end: Point, tab: number): Point[] {
  const dx = end.x - start.x, dy = end.y - start.y
  const length = Math.hypot(dx, dy)
  return tabProfile.map(([along, across]) => ({
    x: start.x + dx * along - (dy / length) * tab * across,
    y: start.y + dy * along + (dx / length) * tab * across,
  }))
}

// Each seam is shared by two pieces so their silhouettes fit exactly.
const top = { x: 208, y: 62 }, right = { x: 306, y: 136 }
const bottom = { x: 220, y: 217 }, left = { x: 118, y: 145 }
const northEdge = seam({ x: 203, y: 0 }, top, 11)
const eastEdge = seam({ x: 420, y: 145 }, right, -14)
const southEdge = seam({ x: 225, y: 280 }, bottom, 11)
const westEdge = seam({ x: 0, y: 149 }, left, -13)
const northEast = seam(top, right, 16)
const southEast = seam(right, bottom, -15)
const southWest = seam(bottom, left, 16)
const northWest = seam(left, top, -16)
const reverse = (points: readonly Point[]) => [...points].reverse()

export const puzzles: Partial<Record<WorldId, PuzzleDefinition>> = {
  winter: {
    title: 'Снежки в долине',
    artwork: winterArt,
    pieces: [
      { enemyId: 'ice-spirit', slot: 'Нижний левый угол', outline: [{ x: 0, y: 280 }, ...westEdge, ...reverse(southWest), ...reverse(southEdge)] },
      { enemyId: 'snowling-east', slot: 'Нижний правый угол', outline: [{ x: 420, y: 280 }, ...southEdge, ...reverse(southEast), ...reverse(eastEdge)] },
      { enemyId: 'guardian', slot: 'Центр', outline: [...northEast, ...southEast, ...southWest, ...northWest] },
      { enemyId: 'snowling', slot: 'Верхний левый угол', outline: [{ x: 0, y: 0 }, ...northEdge, ...reverse(northWest), ...reverse(westEdge)] },
      { enemyId: 'frost-imp', slot: 'Верхний правый угол', outline: [{ x: 420, y: 0 }, ...eastEdge, ...reverse(northEast), ...reverse(northEdge)] },
    ],
  },
}
