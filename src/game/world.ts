import map from '../assets/level1.json'

export type Point = { x: number; y: number }
export const { width: mapColumns, height: mapRows } = map
const walls = map.layers.find(layer => layer.name === 'walls')!.data
export const spawn = { x: 1, y: mapRows - 2 }
export const tavern = { x: 29, y: 20 }

export function walkable({ x, y }: Point) {
  return x >= 0 && x < mapColumns && y >= 0 && y < mapRows && walls[y * mapColumns + x] === 0
}

const directions = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
  { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 },
]

export function canStep(start: Point, end: Point) {
  if (!walkable(end)) return false
  if (start.x === end.x || start.y === end.y) return true
  return walkable({ x: end.x, y: start.y }) && walkable({ x: start.x, y: end.y })
}

export function routeTo(start: Point, destination: Point, blocked: Point[]): Point[] {
  if (!walkable(destination)) return []
  const index = ({ x, y }: Point) => y * mapColumns + x
  const destinationIndex = index(destination)
  const startIndex = index(start)
  const visited = new Map<number, number>([[startIndex, startIndex]])
  const occupied = new Set(blocked.map(index))
  occupied.delete(destinationIndex)
  const queue = [start]
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]
    const currentIndex = index(current)
    if (currentIndex === destinationIndex) {
      const result: Point[] = []
      for (let step = destinationIndex; step !== startIndex; step = visited.get(step)!) {
        result.push({ x: step % mapColumns, y: Math.floor(step / mapColumns) })
      }
      return result.reverse()
    }

    for (const direction of directions) {
      const neighbor = { x: current.x + direction.x, y: current.y + direction.y }
      const next = index(neighbor)
      if (!canStep(current, neighbor) || visited.has(next) || occupied.has(next)) continue
      visited.set(next, currentIndex)
      queue.push(neighbor)
    }
  }
  return []
}

export const enemies = [
  { id: 'moss' as const, name: 'Моховик', x: 9, y: 32, hp: 18, damage: 3, reward: 4 },
  { id: 'root' as const, name: 'Корешок', x: 19, y: 27, hp: 24, damage: 4, reward: 5 },
  { id: 'shade' as const, name: 'Тихий дух', x: 36, y: 12, hp: 26, damage: 4, reward: 6 },
  { id: 'guardian' as const, name: 'Хранитель рощи', x: 53, y: 6, hp: 36, damage: 5, reward: 0, boss: true },
]

export type Enemy = typeof enemies[number]
