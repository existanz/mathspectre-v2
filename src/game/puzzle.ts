import winterArt from '../assets/level1/puzzle.png'
import forestArt from '../assets/level2/puzzle.png'
import jungleArt from '../assets/level3/puzzle.png'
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
  celebration?: 'snowball' | 'campfire' | 'ripples'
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

function gridPieces(columns: number, rows: number, slots: readonly Omit<PuzzlePiece, 'outline'>[]): PuzzlePiece[] {
  const width = puzzleSize.width / columns, height = puzzleSize.height / rows
  const point = (column: number, row: number): Point => ({ x: column * width, y: row * height })
  const edge = (column: number, row: number, horizontal: boolean) => {
    const start = point(column, row)
    const end = point(column + Number(horizontal), row + Number(!horizontal))
    const border = horizontal ? row === 0 || row === rows : column === 0 || column === columns
    const direction = (column + row) % 2 === 0 ? 1 : -1
    const depth = Math.min(width, height) * (.11 + ((column + 2 * row) % 3) * .025)
    return border ? [start, end] : seam(start, end, depth * direction)
  }
  return slots.map((slot, index) => {
    const column = index % columns, row = Math.floor(index / columns)
    return {
      ...slot,
      outline: [
        ...edge(column, row, true),
        ...edge(column + 1, row, false),
        ...reverse(edge(column, row + 1, true)),
        ...reverse(edge(column, row, false)),
      ],
    }
  })
}

const forestPieces = gridPieces(4, 2, [
  { enemyId: 'root', slot: 'Верхний левый угол' },
  { enemyId: 'shade', slot: 'Верхний ряд, вторая слева' },
  { enemyId: 'guardian', slot: 'Верхний ряд, вторая справа' },
  { enemyId: 'shade-east', slot: 'Верхний правый угол' },
  { enemyId: 'moss-west', slot: 'Нижний левый угол' },
  { enemyId: 'moss', slot: 'Нижний ряд, вторая слева' },
  { enemyId: 'moss-east', slot: 'Нижний ряд, вторая справа' },
  { enemyId: 'root-south', slot: 'Нижний правый угол' },
])

const junglePieces = gridPieces(3, 3, [
  { enemyId: 'orchid-north', slot: 'Верхний левый угол' },
  { enemyId: 'vine-west', slot: 'Сверху посередине' },
  { enemyId: 'vine-east', slot: 'Верхний правый угол' },
  { enemyId: 'chameleon-north', slot: 'Слева посередине' },
  { enemyId: 'chameleon', slot: 'Центр' },
  { enemyId: 'guardian', slot: 'Справа посередине' },
  { enemyId: 'vine', slot: 'Нижний левый угол' },
  { enemyId: 'orchid', slot: 'Снизу посередине' },
  { enemyId: 'chameleon-east', slot: 'Нижний правый угол' },
])

export const puzzles: Partial<Record<WorldId, PuzzleDefinition>> = {
  winter: {
    title: 'Снежки в долине',
    artwork: winterArt,
    celebration: 'snowball',
    pieces: [
      { enemyId: 'ice-spirit', slot: 'Нижний левый угол', outline: [{ x: 0, y: 280 }, ...westEdge, ...reverse(southWest), ...reverse(southEdge)] },
      { enemyId: 'snowling-east', slot: 'Нижний правый угол', outline: [{ x: 420, y: 280 }, ...southEdge, ...reverse(southEast), ...reverse(eastEdge)] },
      { enemyId: 'guardian', slot: 'Центр', outline: [...northEast, ...southEast, ...southWest, ...northWest] },
      { enemyId: 'snowling', slot: 'Верхний левый угол', outline: [{ x: 0, y: 0 }, ...northEdge, ...reverse(northWest), ...reverse(westEdge)] },
      { enemyId: 'frost-imp', slot: 'Верхний правый угол', outline: [{ x: 420, y: 0 }, ...eastEdge, ...reverse(northEast), ...reverse(northEdge)] },
    ],
  },
  forest: {
    title: 'Вечер у костра',
    artwork: forestArt,
    celebration: 'campfire',
    pieces: [5, 2, 7, 0, 3, 6, 1, 4].map(index => forestPieces[index]),
  },
  jungle: {
    title: 'Качели у водопада',
    artwork: jungleArt,
    celebration: 'ripples',
    pieces: [5, 6, 1, 8, 3, 0, 7, 2, 4].map(index => junglePieces[index]),
  },
}
