import map from '../assets/level1.json'

export type Point = { x: number; y: number }
export const { width: mapColumns, height: mapRows } = map
const collision = map.layers.find(layer => layer.name === 'collision')!.data!
const locations = map.layers.find(layer => layer.name === 'locations')!.objects!

function location(name: string): Point {
  const marker = locations.find(object => object.name === name)
  if (!marker) throw new Error(`Missing forest location: ${name}`)
  return { x: Math.floor(marker.x / map.tilewidth), y: Math.floor(marker.y / map.tileheight) }
}

export const spawn = location('spawn')
export const tavern = location('tavern')

export function walkable({ x, y }: Point) {
  return x >= 0 && x < mapColumns && y >= 0 && y < mapRows && collision[y * mapColumns + x] === 0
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

export type EnemyAppearance = 'moss' | 'root' | 'shade' | 'guardian'

export interface Enemy extends Point {
  id: string
  appearance: EnemyAppearance
  name: string
  hp: number
  damage: number
  reward: number
  boss?: boolean
}

export const enemies: readonly Enemy[] = [
  { id: 'moss', appearance: 'moss', name: 'Моховик', ...location('moss'), hp: 18, damage: 3, reward: 4 },
  { id: 'root', appearance: 'root', name: 'Корешок', ...location('root'), hp: 24, damage: 4, reward: 5 },
  { id: 'shade', appearance: 'shade', name: 'Тихий дух', ...location('shade'), hp: 26, damage: 4, reward: 6 },
  { id: 'moss-west', appearance: 'moss', name: 'Мшистый бродяга', ...location('moss-west'), hp: 20, damage: 3, reward: 4 },
  { id: 'root-south', appearance: 'root', name: 'Сухой корень', ...location('root-south'), hp: 22, damage: 4, reward: 5 },
  { id: 'moss-east', appearance: 'moss', name: 'Каменный моховик', ...location('moss-east'), hp: 24, damage: 4, reward: 5 },
  { id: 'shade-east', appearance: 'shade', name: 'Блуждающий дух', ...location('shade-east'), hp: 28, damage: 4, reward: 6 },
  { id: 'guardian', appearance: 'guardian', name: 'Хранитель рощи', ...location('guardian'), hp: 36, damage: 5, reward: 0, boss: true },
]
