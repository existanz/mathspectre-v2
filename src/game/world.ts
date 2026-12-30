import winterMapData from '../assets/level1/map.json'
import forestMapData from '../assets/level2/map.json'
import jungleMapData from '../assets/level3/map.json'
import beachMapData from '../assets/level4/map.json'
import desertMapData from '../assets/level5/map.json'
import caveMapData from '../assets/level6/map.json'
import volcanoMapData from '../assets/level7/map.json'
import winterTiles from '../assets/level1/tiles.png'
import forestTiles from '../assets/level2/tiles.png'
import jungleTiles from '../assets/level3/tiles.png'
import beachTiles from '../assets/level4/tiles.png'
import desertTiles from '../assets/level5/tiles.png'
import caveTiles from '../assets/level6/tiles.png'
import volcanoTiles from '../assets/level7/tiles.png'
import winterExterior from '../assets/level1/tavern/exterior.png'
import forestExterior from '../assets/level2/tavern/exterior.png'
import jungleExterior from '../assets/level3/tavern/exterior.png'
import beachExterior from '../assets/level4/tavern/exterior.png'
import desertExterior from '../assets/level5/tavern/exterior.png'
import caveExterior from '../assets/level6/tavern/exterior.png'
import volcanoExterior from '../assets/level7/tavern/exterior.png'
import winterBar from '../assets/level1/tavern/bar.png'
import forestBar from '../assets/level2/tavern/bar.png'
import jungleBar from '../assets/level3/tavern/bar.png'
import beachBar from '../assets/level4/tavern/bar.png'
import desertBar from '../assets/level5/tavern/bar.png'
import caveBar from '../assets/level6/tavern/bar.png'
import volcanoBar from '../assets/level7/tavern/bar.png'
import winterRoom from '../assets/level1/tavern/room.png'
import forestRoom from '../assets/level2/tavern/room.png'
import jungleRoom from '../assets/level3/tavern/room.png'
import beachRoom from '../assets/level4/tavern/room.png'
import desertRoom from '../assets/level5/tavern/room.png'
import caveRoom from '../assets/level6/tavern/room.png'
import volcanoRoom from '../assets/level7/tavern/room.png'
import winterBartender from '../assets/level1/tavern/bartender.png'
import forestBartender from '../assets/level2/tavern/bartender.png'
import jungleBartender from '../assets/level3/tavern/bartender.png'
import beachBartender from '../assets/level4/tavern/bartender.png'
import desertBartender from '../assets/level5/tavern/bartender.png'
import caveBartender from '../assets/level6/tavern/bartender.png'
import volcanoBartender from '../assets/level7/tavern/bartender.png'
import { enemies1, enemies2, enemies3, enemies4, enemies5, enemies6, enemies7 } from '../scenes/sprites'
import type { Spell } from './math'

export type Point = { x: number; y: number }
type MapData = typeof forestMapData

export const biomes = [
  { id: 'winter', name: 'Зима', passage: 'В зимнюю долину', x: .13, y: .40 },
  { id: 'forest', name: 'Лес', passage: 'В лес', x: .29, y: .68 },
  { id: 'jungle', name: 'Джунгли', passage: 'В джунгли', x: .44, y: .35 },
  { id: 'beach', name: 'Пляж', passage: 'На пляж', x: .57, y: .68 },
  { id: 'desert', name: 'Пустыня', passage: 'В пустыню', x: .70, y: .33 },
  { id: 'cave', name: 'Пещера', passage: 'В пещеру', x: .83, y: .68 },
  { id: 'volcano', name: 'Вулкан', passage: 'К вулкану', x: .92, y: .35 },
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

export type EnemyAppearance = 'moss' | 'root' | 'shade' | 'guardian' | 'snowling' | 'frost-imp' | 'ice-spirit' | 'ice-guardian' |
  'chameleon' | 'vine' | 'orchid' | 'jungle-guardian' | 'crab' | 'hermit' | 'tide' | 'crab-guardian' |
  'scorpion' | 'scarab' | 'sand-spirit' | 'sand-guardian' | 'bat' | 'cave-crawler' | 'crystal-wisp' | 'crystal-guardian' |
  'cinder-bat' | 'lava-beetle' | 'ember-wisp' | 'forge-golem' | 'caldera-drake'

export interface Enemy extends Point {
  id: string
  appearance: EnemyAppearance
  name: string
  hp: number
  damage: number
  reward: number
  boss?: 'intermediate' | 'final'
  spellReward?: Spell
}

const forestMap = new WorldMap(forestMapData)
const winterMap = new WorldMap(winterMapData)
const jungleMap = new WorldMap(jungleMapData)
const beachMap = new WorldMap(beachMapData)
const desertMap = new WorldMap(desertMapData)
const caveMap = new WorldMap(caveMapData)
const volcanoMap = new WorldMap(volcanoMapData)

const winterEnemies: readonly Enemy[] = [
  { id: 'snowling', appearance: 'snowling', name: 'Снежок', ...winterMap.location('snowling'), hp: 12, damage: 2, reward: 4 },
  { id: 'frost-imp', appearance: 'frost-imp', name: 'Морозный бесёнок', ...winterMap.location('frost-imp'), hp: 16, damage: 2, reward: 5 },
  { id: 'ice-spirit', appearance: 'ice-spirit', name: 'Ледяной дух', ...winterMap.location('ice-spirit'), hp: 18, damage: 3, reward: 5 },
  { id: 'snowling-east', appearance: 'snowling', name: 'Зимний голем', ...winterMap.location('snowling-east'), hp: 20, damage: 3, reward: 6 },
  { id: 'guardian', appearance: 'ice-guardian', name: 'Хранитель льда', ...winterMap.location('guardian'), hp: 28, damage: 3, reward: 3, boss: 'final', spellReward: { skill: 'add', rank: 1 } },
]

const forestEnemies: readonly Enemy[] = [
  { id: 'moss', appearance: 'moss', name: 'Моховик', ...forestMap.location('moss'), hp: 18, damage: 3, reward: 4 },
  { id: 'root', appearance: 'root', name: 'Корешок', ...forestMap.location('root'), hp: 24, damage: 4, reward: 5 },
  { id: 'shade', appearance: 'shade', name: 'Тихий дух', ...forestMap.location('shade'), hp: 26, damage: 4, reward: 6 },
  { id: 'moss-west', appearance: 'moss', name: 'Мшистый бродяга', ...forestMap.location('moss-west'), hp: 20, damage: 3, reward: 4 },
  { id: 'root-south', appearance: 'root', name: 'Сухой корень', ...forestMap.location('root-south'), hp: 22, damage: 4, reward: 5 },
  { id: 'moss-east', appearance: 'moss', name: 'Каменный моховик', ...forestMap.location('moss-east'), hp: 24, damage: 4, reward: 5 },
  { id: 'shade-east', appearance: 'shade', name: 'Блуждающий дух', ...forestMap.location('shade-east'), hp: 28, damage: 4, reward: 6 },
  { id: 'guardian', appearance: 'guardian', name: 'Хранитель рощи', ...forestMap.location('guardian'), hp: 36, damage: 5, reward: 0, boss: 'final', spellReward: { skill: 'subtract', rank: 1 } },
]


const jungleEnemies: readonly Enemy[] = [
  { id: 'chameleon', appearance: 'chameleon', name: 'Хамелеон', ...jungleMap.location('chameleon'), hp: 26, damage: 4, reward: 6 },
  { id: 'vine', appearance: 'vine', name: 'Зубастая лиана', ...jungleMap.location('vine'), hp: 30, damage: 4, reward: 6 },
  { id: 'orchid', appearance: 'orchid', name: 'Дух орхидеи', ...jungleMap.location('orchid'), hp: 32, damage: 5, reward: 7 },
  { id: 'chameleon-east', appearance: 'chameleon', name: 'Изумрудный ловкач', ...jungleMap.location('chameleon-east'), hp: 30, damage: 4, reward: 6 },
  { id: 'vine-west', appearance: 'vine', name: 'Колючая лоза', ...jungleMap.location('vine-west'), hp: 32, damage: 5, reward: 7 },
  { id: 'orchid-north', appearance: 'orchid', name: 'Цветочный призрак', ...jungleMap.location('orchid-north'), hp: 34, damage: 5, reward: 8 },
  { id: 'chameleon-north', appearance: 'chameleon', name: 'Пятнистый страж', ...jungleMap.location('chameleon-north'), hp: 34, damage: 5, reward: 7 },
  { id: 'vine-east', appearance: 'vine', name: 'Ловчий цветок', ...jungleMap.location('vine-east'), hp: 36, damage: 5, reward: 8 },
  { id: 'guardian', appearance: 'jungle-guardian', name: 'Хранитель храма', ...jungleMap.location('guardian'), hp: 48, damage: 6, reward: 5, boss: 'final', spellReward: { skill: 'compare', rank: 2 } },
]

const beachEnemies: readonly Enemy[] = [
  { id: 'crab', appearance: 'crab', name: 'Песчаный краб', ...beachMap.location('crab'), hp: 32, damage: 4, reward: 7 },
  { id: 'hermit', appearance: 'hermit', name: 'Рак-отшельник', ...beachMap.location('hermit'), hp: 36, damage: 5, reward: 8 },
  { id: 'tide', appearance: 'tide', name: 'Дух прилива', ...beachMap.location('tide'), hp: 36, damage: 5, reward: 8 },
  { id: 'crab-pier', appearance: 'crab', name: 'Страж причала', ...beachMap.location('crab-pier'), hp: 38, damage: 5, reward: 8 },
  { id: 'hermit-north', appearance: 'hermit', name: 'Коралловый отшельник', ...beachMap.location('hermit-north'), hp: 38, damage: 5, reward: 8 },
  { id: 'tide-west', appearance: 'tide', name: 'Брызговик', ...beachMap.location('tide-west'), hp: 40, damage: 5, reward: 9 },
  { id: 'crab-dunes', appearance: 'crab', name: 'Краб из дюн', ...beachMap.location('crab-dunes'), hp: 40, damage: 5, reward: 9 },
  { id: 'tide-gate', appearance: 'tide', name: 'Страж отмели', ...beachMap.location('tide-gate'), hp: 42, damage: 6, reward: 10 },
  { id: 'guardian', appearance: 'crab-guardian', name: 'Коралловый король', ...beachMap.location('guardian'), hp: 56, damage: 6, reward: 7, boss: 'final', spellReward: { skill: 'add', rank: 2 } },
]

const desertEnemies: readonly Enemy[] = [
  { id: 'scorpion', appearance: 'scorpion', name: 'Песчаный скорпион', ...desertMap.location('scorpion'), hp: 38, damage: 5, reward: 8 },
  { id: 'scarab', appearance: 'scarab', name: 'Золотой скарабей', ...desertMap.location('scarab'), hp: 42, damage: 5, reward: 9 },
  { id: 'sand-spirit', appearance: 'sand-spirit', name: 'Дух оазиса', ...desertMap.location('sand-spirit'), hp: 44, damage: 6, reward: 9 },
  { id: 'scorpion-east', appearance: 'scorpion', name: 'Рыжий клешень', ...desertMap.location('scorpion-east'), hp: 44, damage: 6, reward: 9 },
  { id: 'scarab-west', appearance: 'scarab', name: 'Страж колодца', ...desertMap.location('scarab-west'), hp: 44, damage: 5, reward: 9 },
  { id: 'spirit-west', appearance: 'sand-spirit', name: 'Дух миража', ...desertMap.location('spirit-west'), hp: 46, damage: 6, reward: 10 },
  { id: 'scarab-north', appearance: 'scarab', name: 'Нефритовый скарабей', ...desertMap.location('scarab-north'), hp: 48, damage: 6, reward: 10 },
  { id: 'scorpion-gate', appearance: 'scorpion', name: 'Страж перевала', ...desertMap.location('scorpion-gate'), hp: 50, damage: 6, reward: 11 },
  { id: 'guardian', appearance: 'sand-guardian', name: 'Хранитель барханов', ...desertMap.location('guardian'), hp: 64, damage: 7, reward: 9, boss: 'final', spellReward: { skill: 'subtract', rank: 2 } },
]

const caveEnemies: readonly Enemy[] = [
  { id: 'bat', appearance: 'bat', name: 'Пещерная мышь', ...caveMap.location('bat'), hp: 44, damage: 5, reward: 9 },
  { id: 'crawler', appearance: 'cave-crawler', name: 'Камнеход', ...caveMap.location('crawler'), hp: 48, damage: 6, reward: 10 },
  { id: 'crystal-wisp', appearance: 'crystal-wisp', name: 'Огонёк глубин', ...caveMap.location('crystal-wisp'), hp: 50, damage: 6, reward: 10 },
  { id: 'crawler-east', appearance: 'cave-crawler', name: 'Слюдяной камнеход', ...caveMap.location('crawler-east'), hp: 50, damage: 6, reward: 10 },
  { id: 'bat-west', appearance: 'bat', name: 'Тихое крыло', ...caveMap.location('bat-west'), hp: 48, damage: 6, reward: 10 },
  { id: 'wisp-north', appearance: 'crystal-wisp', name: 'Аметистовый дух', ...caveMap.location('wisp-north'), hp: 52, damage: 6, reward: 11 },
  { id: 'crawler-bridge', appearance: 'cave-crawler', name: 'Страж переправы', ...caveMap.location('crawler-bridge'), hp: 54, damage: 7, reward: 11 },
  { id: 'bat-gate', appearance: 'bat', name: 'Фиолетовый дозорный', ...caveMap.location('bat-gate'), hp: 56, damage: 7, reward: 12 },
  { id: 'guardian', appearance: 'crystal-guardian', name: 'Хранитель глубин', ...caveMap.location('guardian'), hp: 72, damage: 7, reward: 10, boss: 'final', spellReward: { skill: 'multiply', rank: 1 } },
]

const volcanoEnemies: readonly Enemy[] = [
  { id: 'cinder-bat', appearance: 'cinder-bat', name: 'Пепельная мышь', ...volcanoMap.location('cinder-bat'), hp: 54, damage: 6, reward: 11 },
  { id: 'lava-beetle', appearance: 'lava-beetle', name: 'Лавовый жук', ...volcanoMap.location('lava-beetle'), hp: 56, damage: 7, reward: 12 },
  { id: 'ember-wisp', appearance: 'ember-wisp', name: 'Огонёк из пепла', ...volcanoMap.location('ember-wisp'), hp: 56, damage: 6, reward: 11 },
  { id: 'bat-west', appearance: 'cinder-bat', name: 'Дымчатое крыло', ...volcanoMap.location('bat-west'), hp: 56, damage: 7, reward: 12 },
  { id: 'beetle-west', appearance: 'lava-beetle', name: 'Обсидиановый жук', ...volcanoMap.location('beetle-west'), hp: 58, damage: 7, reward: 12 },
  { id: 'wisp-bridge', appearance: 'ember-wisp', name: 'Страж переправы', ...volcanoMap.location('wisp-bridge'), hp: 60, damage: 7, reward: 13 },
  { id: 'bat-south', appearance: 'cinder-bat', name: 'Огненное крыло', ...volcanoMap.location('bat-south'), hp: 58, damage: 6, reward: 12 },
  { id: 'beetle-forge', appearance: 'lava-beetle', name: 'Дозорный кузницы', ...volcanoMap.location('beetle-forge'), hp: 62, damage: 7, reward: 13 },
  { id: 'forge-golem', appearance: 'forge-golem', name: 'Кузнечный голем', ...volcanoMap.location('forge-golem'), hp: 84, damage: 8, reward: 18, boss: 'intermediate', spellReward: { skill: 'multiply', rank: 2 } },
  { id: 'wisp-pass', appearance: 'ember-wisp', name: 'Дух перевала', ...volcanoMap.location('wisp-pass'), hp: 62, damage: 7, reward: 13 },
  { id: 'bat-pass', appearance: 'cinder-bat', name: 'Крыло кальдеры', ...volcanoMap.location('bat-pass'), hp: 64, damage: 7, reward: 13 },
  { id: 'beetle-east', appearance: 'lava-beetle', name: 'Камнеед', ...volcanoMap.location('beetle-east'), hp: 64, damage: 8, reward: 14 },
  { id: 'wisp-east', appearance: 'ember-wisp', name: 'Блуждающая искра', ...volcanoMap.location('wisp-east'), hp: 64, damage: 7, reward: 13 },
  { id: 'bat-north', appearance: 'cinder-bat', name: 'Багровая мышь', ...volcanoMap.location('bat-north'), hp: 66, damage: 8, reward: 14 },
  { id: 'beetle-rim', appearance: 'lava-beetle', name: 'Страж жерла', ...volcanoMap.location('beetle-rim'), hp: 68, damage: 8, reward: 15 },
  { id: 'wisp-rim', appearance: 'ember-wisp', name: 'Дух вершины', ...volcanoMap.location('wisp-rim'), hp: 68, damage: 8, reward: 15 },
  { id: 'bat-summit', appearance: 'cinder-bat', name: 'Крыло вершины', ...volcanoMap.location('bat-summit'), hp: 70, damage: 8, reward: 15 },
  { id: 'guardian', appearance: 'caldera-drake', name: 'Дракон кальдеры', ...volcanoMap.location('guardian'), hp: 108, damage: 9, reward: 25, boss: 'final' },
]

export interface WorldConfig {
  name: string
  map: WorldMap
  tiles: string
  enemySheet: typeof enemies1
  enemies: readonly Enemy[]
  tavern: { exterior: string; bar: string; room: string; bartender: string; name: string }
  gate?: { point: Point; opensAfter: string; label: string; message: string }
  groundOrigin: Point
}

export const worlds = {
  winter: {
    name: 'Снежная долина', map: winterMap, tiles: winterTiles,
    enemySheet: enemies1, enemies: winterEnemies,
    tavern: { exterior: winterExterior, bar: winterBar, room: winterRoom, bartender: winterBartender, name: 'Снежный очаг' },
    groundOrigin: { x: 5, y: 25 },
  },
  forest: {
    name: 'Лесная роща', map: forestMap, tiles: forestTiles,
    enemySheet: enemies2, enemies: forestEnemies,
    tavern: { exterior: forestExterior, bar: forestBar, room: forestRoom, bartender: forestBartender, name: 'Лесная таверна' },
    groundOrigin: { x: 16, y: 25 },
  },
  jungle: {
    name: 'Изумрудные джунгли', map: jungleMap, tiles: jungleTiles,
    enemySheet: enemies3, enemies: jungleEnemies,
    tavern: { exterior: jungleExterior, bar: jungleBar, room: jungleRoom, bartender: jungleBartender, name: 'Пальмовый приют' },
    groundOrigin: { x: 15, y: 25 },
  },
  beach: {
    name: 'Лазурный берег', map: beachMap, tiles: beachTiles,
    enemySheet: enemies4, enemies: beachEnemies,
    tavern: { exterior: beachExterior, bar: beachBar, room: beachRoom, bartender: beachBartender, name: 'Морской фонарь' },
    groundOrigin: { x: 13, y: 25 },
  },
  desert: {
    name: 'Янтарные барханы', map: desertMap, tiles: desertTiles,
    enemySheet: enemies5, enemies: desertEnemies,
    tavern: { exterior: desertExterior, bar: desertBar, room: desertRoom, bartender: desertBartender, name: 'Караванный приют' },
    groundOrigin: { x: 10, y: 27 },
  },
  cave: {
    name: 'Аметистовые гроты', map: caveMap, tiles: caveTiles,
    enemySheet: enemies6, enemies: caveEnemies,
    tavern: { exterior: caveExterior, bar: caveBar, room: caveRoom, bartender: caveBartender, name: 'Подземный огонёк' },
    groundOrigin: { x: 18, y: 25 },
  },
  volcano: {
    name: 'Огненная кальдера', map: volcanoMap, tiles: volcanoTiles,
    enemySheet: enemies7, enemies: volcanoEnemies,
    tavern: { exterior: volcanoExterior, bar: volcanoBar, room: volcanoRoom, bartender: volcanoBartender, name: 'Медный уголь' },
    gate: { point: volcanoMap.location('forge-gate'), opensAfter: 'forge-golem', label: 'Ворота кальдеры', message: 'Ворота откроются после победы над Кузнечным големом.' },
    groundOrigin: { x: 48, y: 7 },
  },
} satisfies Partial<Record<BiomeId, WorldConfig>>

export type WorldId = keyof typeof worlds
export function isPlayable(id: string): id is WorldId { return Object.hasOwn(worlds, id) }
export function neighborBiome(id: WorldId, direction: -1 | 1) {
  return biomes[biomes.findIndex(biome => biome.id === id) + direction]
}
