import winterMapData from '../assets/level1/map.json'
import forestMapData from '../assets/level2/map.json'
import winterTiles from '../assets/level1/tiles.png'
import forestTiles from '../assets/level2/tiles.png'
import winterExterior from '../assets/level1/tavern/exterior.png'
import forestExterior from '../assets/level2/tavern/exterior.png'
import winterBar from '../assets/level1/tavern/bar.png'
import forestBar from '../assets/level2/tavern/bar.png'
import winterRoom from '../assets/level1/tavern/room.png'
import forestRoom from '../assets/level2/tavern/room.png'
import winterBartender from '../assets/level1/tavern/bartender.png'
import forestBartender from '../assets/level2/tavern/bartender.png'
import { enemies1, enemies2 } from '../scenes/sprites'
import type { Skill } from './math'

export type Point = { x: number; y: number }
type MapData = typeof forestMapData

export const biomes = [
  { id: 'winter', name: 'Зима', x: .13, y: .40 },
  { id: 'forest', name: 'Лес', x: .29, y: .68 },
  { id: 'jungle', name: 'Джунгли', x: .44, y: .35 },
  { id: 'beach', name: 'Пляж', x: .57, y: .68 },
  { id: 'desert', name: 'Пустыня', x: .70, y: .33 },
  { id: 'cave', name: 'Пещера', x: .83, y: .68 },
  { id: 'volcano', name: 'Вулкан', x: .92, y: .35 },
] as const
export type BiomeId = typeof biomes[number]['id']
export const firstBiome = biomes[0].id

const directions = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
  { x: 1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: 1 }, { x: -1, y: -1 },
]

class WorldMap {
  readonly data: MapData
  readonly columns: number
  readonly rows: number
  private collision: number[]

  constructor(data: MapData) {
    this.data = data
    this.columns = data.width
    this.rows = data.height
    this.collision = data.layers.find(layer => layer.name === 'collision')!.data!
  }

  location(name: string): Point {
    const marker = this.data.layers.find(layer => layer.name === 'locations')!.objects!.find(object => object.name === name)
    if (!marker) throw new Error(`Missing location: ${name}`)
    return { x: Math.floor(marker.x / this.data.tilewidth), y: Math.floor(marker.y / this.data.tileheight) }
  }

  walkable({ x, y }: Point) {
    return x >= 0 && x < this.columns && y >= 0 && y < this.rows && this.collision[y * this.columns + x] === 0
  }

  canStep(start: Point, end: Point) {
    if (!this.walkable(end)) return false
    if (start.x === end.x || start.y === end.y) return true
    return this.walkable({ x: end.x, y: start.y }) && this.walkable({ x: start.x, y: end.y })
  }

  routeTo(start: Point, destination: Point, blocked: Point[]): Point[] {
    if (!this.walkable(destination)) return []
    const index = ({ x, y }: Point) => y * this.columns + x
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
          result.push({ x: step % this.columns, y: Math.floor(step / this.columns) })
        }
        return result.reverse()
      }

      for (const direction of directions) {
        const neighbor = { x: current.x + direction.x, y: current.y + direction.y }
        const next = index(neighbor)
        if (!this.canStep(current, neighbor) || visited.has(next) || occupied.has(next)) continue
        visited.set(next, currentIndex)
        queue.push(neighbor)
      }
    }
    return []
  }
}

export type EnemyAppearance = 'moss' | 'root' | 'shade' | 'guardian' | 'snowling' | 'frost-imp' | 'ice-spirit' | 'ice-guardian'

export interface Enemy extends Point {
  id: string
  appearance: EnemyAppearance
  name: string
  hp: number
  damage: number
  reward: number
  boss?: boolean
}

const forestMap = new WorldMap(forestMapData)
const winterMap = new WorldMap(winterMapData)
const forestEnemies: readonly Enemy[] = [
  { id: 'moss', appearance: 'moss', name: 'Моховик', ...forestMap.location('moss'), hp: 18, damage: 3, reward: 4 },
  { id: 'root', appearance: 'root', name: 'Корешок', ...forestMap.location('root'), hp: 24, damage: 4, reward: 5 },
  { id: 'shade', appearance: 'shade', name: 'Тихий дух', ...forestMap.location('shade'), hp: 26, damage: 4, reward: 6 },
  { id: 'moss-west', appearance: 'moss', name: 'Мшистый бродяга', ...forestMap.location('moss-west'), hp: 20, damage: 3, reward: 4 },
  { id: 'root-south', appearance: 'root', name: 'Сухой корень', ...forestMap.location('root-south'), hp: 22, damage: 4, reward: 5 },
  { id: 'moss-east', appearance: 'moss', name: 'Каменный моховик', ...forestMap.location('moss-east'), hp: 24, damage: 4, reward: 5 },
  { id: 'shade-east', appearance: 'shade', name: 'Блуждающий дух', ...forestMap.location('shade-east'), hp: 28, damage: 4, reward: 6 },
  { id: 'guardian', appearance: 'guardian', name: 'Хранитель рощи', ...forestMap.location('guardian'), hp: 36, damage: 5, reward: 0, boss: true },
]

const winterEnemies: readonly Enemy[] = [
  { id: 'snowling', appearance: 'snowling', name: 'Снежок', ...winterMap.location('snowling'), hp: 12, damage: 2, reward: 4 },
  { id: 'frost-imp', appearance: 'frost-imp', name: 'Морозный бесёнок', ...winterMap.location('frost-imp'), hp: 16, damage: 2, reward: 5 },
  { id: 'ice-spirit', appearance: 'ice-spirit', name: 'Ледяной дух', ...winterMap.location('ice-spirit'), hp: 18, damage: 3, reward: 5 },
  { id: 'snowling-east', appearance: 'snowling', name: 'Зимний голем', ...winterMap.location('snowling-east'), hp: 20, damage: 3, reward: 6 },
  { id: 'guardian', appearance: 'ice-guardian', name: 'Хранитель льда', ...winterMap.location('guardian'), hp: 28, damage: 3, reward: 3, boss: true },
]

export interface WorldConfig {
  name: string
  map: WorldMap
  tiles: string
  enemySheet: typeof enemies1
  enemies: readonly Enemy[]
  tavern: { exterior: string; bar: string; room: string; bartender: string; name: string }
  unlock: Skill
  groundOrigin: Point
}

export const worlds = {
  winter: {
    name: 'Снежная долина', map: winterMap, tiles: winterTiles,
    enemySheet: enemies1, enemies: winterEnemies,
    tavern: { exterior: winterExterior, bar: winterBar, room: winterRoom, bartender: winterBartender, name: 'Снежный очаг' },
    unlock: 'add', groundOrigin: { x: 5, y: 25 },
  },
  forest: {
    name: 'Лесная роща', map: forestMap, tiles: forestTiles,
    enemySheet: enemies2, enemies: forestEnemies,
    tavern: { exterior: forestExterior, bar: forestBar, room: forestRoom, bartender: forestBartender, name: 'Лесная таверна' },
    unlock: 'subtract', groundOrigin: { x: 16, y: 25 },
  },
} satisfies Partial<Record<BiomeId, WorldConfig>>

export type WorldId = keyof typeof worlds
export function isPlayable(id: string): id is WorldId { return Object.hasOwn(worlds, id) }
export function neighborBiome(id: WorldId, direction: -1 | 1) {
  return biomes[biomes.findIndex(biome => biome.id === id) + direction]
}
