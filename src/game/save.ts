import { spells } from './math'
import type { Difficulty, RecordedAttempt, Skill, Spell, SpellRanks } from './math'
import { firstBiome, isPlayable, worlds } from './world'
import type { Enemy, Point, WorldId } from './world'
import { puzzles } from './puzzle'
import type { PuzzleProgress } from './puzzle'

const key = 'mathspectre-v2:1'
export const maxHealth = 30
export const potionCost = 3
export const roomCost = 2

interface Bag { coins: number; potions: number }
export interface LootDrop extends Bag {
  enemyId: string
  point: Point
  puzzlePiece: boolean
  spellPage: boolean
}

export interface LevelProgress {
  stolen: Record<string, Bag>
  defeated: string[]
  drops: LootDrop[]
  roomRented: boolean
  checkpoint: string[] | null
  puzzle: PuzzleProgress
}

export interface Save {
  version: 3
  biome: WorldId
  visited: WorldId[]
  levels: Partial<Record<WorldId, LevelProgress>>
  spellRanks: SpellRanks
  hp: number
  bag: Bag
  safe: Bag
  difficulty: Difficulty
  motion: boolean
  soundVolume: number
  musicVolume: number
  attempts: RecordedAttempt[]
}

type LegacySave = Omit<Save, 'version' | 'biome' | 'visited' | 'levels' | 'spellRanks' | 'musicVolume'> & Omit<LevelProgress, 'puzzle' | 'drops'> & {
  version: 1
  addition: boolean
}

type VersionTwoSave = Omit<Save, 'version' | 'spellRanks' | 'musicVolume'> & {
  version: 2
  learned: RecordedAttempt['skill'][]
}

const emptyBag = (): Bag => ({ coins: 0, potions: 0 })
const emptyLevel = (): LevelProgress => ({
  stolen: {}, defeated: [], drops: [], roomRented: false, checkpoint: null, puzzle: { found: [], placed: [] },
})
const fresh = (): Save => ({
  version: 3, biome: firstBiome, visited: [firstBiome], levels: { [firstBiome]: emptyLevel() }, spellRanks: { compare: 1 },
  hp: maxHealth, bag: { coins: 3, potions: 1 }, safe: emptyBag(),
  difficulty: 'adaptive', soundVolume: .35, musicVolume: .25,
  motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, attempts: [],
})

export function levelProgress(save: Save, id = save.biome): LevelProgress {
  return save.levels[id] ?? emptyLevel()
}

export function completed(save: Save, id = save.biome) {
  const { defeated, drops } = levelProgress(save, id)
  return worlds[id].enemies.some(enemy => enemy.boss === 'final' &&
    defeated.includes(enemy.id) && !hasPendingSpellPage(drops, enemy.id))
}

export const hasPendingSpellPage = (drops: readonly LootDrop[], enemyId: string) =>
  drops.some(drop => drop.enemyId === enemyId && drop.spellPage)

const sameLootTile = ({ point }: LootDrop, { x, y }: Point) => point.x === x && point.y === y

export const lootAt = (drops: readonly LootDrop[], point: Point) => drops.filter(drop => sameLootTile(drop, point))

export function enterBiome(save: Save, id: WorldId) {
  save.biome = id
  save.levels[id] ??= emptyLevel()
  if (!save.visited.includes(id)) save.visited.push(id)
}

export class SaveStore {
  state = fresh()
  available = true

  constructor() {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const saved = JSON.parse(raw) as Save | VersionTwoSave | LegacySave
        if (saved?.version === 1) {
          this.state = migrate(saved)
          this.persist()
        } else if (saved?.version === 2) {
          this.state = migrateVersionTwo(saved)
          this.persist()
        } else if (saved?.version === 3) this.state = restore(saved)
      }
    } catch { this.available = false }
  }

  update(change: (save: Save) => void) {
    const next = structuredClone(this.state)
    change(next)
    this.state = next
    this.persist()
  }

  reset(includeStatisticsAndSettings = false) {
    const next = fresh()
    if (!includeStatisticsAndSettings) {
      next.difficulty = this.state.difficulty
      next.motion = this.state.motion
      next.soundVolume = this.state.soundVolume
      next.musicVolume = this.state.musicVolume
      next.attempts = this.state.attempts
    }
    this.state = next
    this.persist()
  }

  private persist() {
    try {
      localStorage.setItem(key, JSON.stringify(this.state))
      this.available = true
    } catch { this.available = false }
  }
}

function restoreLevel(saved: Partial<LevelProgress>, biome: WorldId): LevelProgress {
  const defeated = Array.isArray(saved.defeated) ? saved.defeated : []
  const checkpoint = Array.isArray(saved.checkpoint) ? saved.checkpoint : null
  const savedFound = Array.isArray(saved.puzzle?.found) ? saved.puzzle.found : []
  const savedPlaced = Array.isArray(saved.puzzle?.placed) ? saved.puzzle.placed : []
  const pieceIds = (puzzles[biome]?.pieces ?? []).map(piece => piece.enemyId)
  const { map, enemies } = worlds[biome]
  const amount = (value: number) => Number.isSafeInteger(value) && value > 0 ? value : 0
  const drops = (Array.isArray(saved.drops) ? saved.drops : []).flatMap<LootDrop>(drop => {
    const enemy = enemies.find(enemy => enemy.id === drop?.enemyId)
    if (!enemy) return []
    const { point } = drop
    const position = point && Number.isInteger(point.x) && Number.isInteger(point.y) && map.walkable(point) ? point : enemy
    const puzzlePiece = drop.puzzlePiece === true && pieceIds.includes(enemy.id) && !savedFound.includes(enemy.id)
    const spellPage = drop.spellPage === true && !!enemy.spellReward
    const coins = amount(drop.coins)
    const potions = amount(drop.potions)
    return coins || potions || puzzlePiece || spellPage
      ? [{ enemyId: enemy.id, point: { x: position.x, y: position.y }, coins, potions, puzzlePiece, spellPage }] : []
  })
  const found = pieceIds.filter(id => savedFound.includes(id) ||
    ((defeated.includes(id) || checkpoint?.includes(id)) && !drops.some(drop => drop.enemyId === id && drop.puzzlePiece)))
  return {
    stolen: saved.stolen ?? {},
    defeated,
    drops,
    roomRented: saved.roomRented === true || checkpoint !== null,
    checkpoint,
    puzzle: { found, placed: found.filter(id => savedPlaced.includes(id)) },
  }
}

function restore(saved: Save): Save {
  const defaults = fresh()
  const biome = isPlayable(saved.biome) ? saved.biome : firstBiome
  const spellRanks = defaults.spellRanks
  for (const skill of Object.keys(spells) as Skill[]) {
    const rank = saved.spellRanks?.[skill]
    if (rank === 1 || rank === 2) spellRanks[skill] = rank
  }
  const levels: Save['levels'] = {}
  for (const id of Object.keys(worlds).filter(isPlayable)) {
    const savedLevel = saved.levels?.[id]
    if (!savedLevel) continue
    const level = restoreLevel(savedLevel, id)
    levels[id] = level
    for (const { id: enemyId, spellReward } of worlds[id].enemies) {
      if (spellReward && level.defeated.includes(enemyId) && !hasPendingSpellPage(level.drops, enemyId)) {
        grantSpell(spellRanks, spellReward)
      }
    }
  }
  levels[biome] ??= emptyLevel()
  const visited = Array.isArray(saved.visited) ? saved.visited.filter(isPlayable) : []
  if (!visited.includes(firstBiome)) visited.unshift(firstBiome)
  if (!visited.includes(biome)) visited.push(biome)
  return {
    ...defaults, ...saved, biome, levels, visited, spellRanks,
    hp: Number.isFinite(saved.hp) ? Math.min(maxHealth, Math.max(1, saved.hp)) : maxHealth,
    soundVolume: Number.isFinite(saved.soundVolume) ? Math.min(1, Math.max(0, saved.soundVolume)) : defaults.soundVolume,
    musicVolume: Number.isFinite(saved.musicVolume) ? Math.min(1, Math.max(0, saved.musicVolume)) : defaults.musicVolume,
    bag: saved.bag ?? defaults.bag,
    safe: saved.safe ?? defaults.safe,
    attempts: Array.isArray(saved.attempts) ? saved.attempts : [],
  }
}

function migrate(saved: LegacySave): Save {
  const { hp, bag, safe, difficulty, motion, soundVolume, attempts } = saved
  const forest = restoreLevel(saved, 'forest')
  const spellRanks: SpellRanks = { compare: 1 }
  if (saved.addition) spellRanks.add = 1
  return restore({
    ...fresh(), hp, bag, safe, difficulty, motion, soundVolume, attempts, spellRanks,
    levels: { winter: emptyLevel(), forest },
  })
}

function migrateVersionTwo({ learned, ...saved }: VersionTwoSave): Save {
  const spellRanks: SpellRanks = { compare: 1 }
  if (Array.isArray(learned)) {
    if (learned.includes('add')) spellRanks.add = 1
    if (learned.includes('subtract')) spellRanks.subtract = 1
    if (learned.includes('expression')) spellRanks.compare = 2
    if (learned.includes('add20')) spellRanks.add = 2
  }
  const attempts = Array.isArray(saved.attempts) ? saved.attempts.map<RecordedAttempt>(attempt =>
    attempt.skill === 'add20' ? { ...attempt, skill: 'add', rank: 2 } : attempt) : []
  return restore({ ...fresh(), ...saved, version: 3, spellRanks, attempts })
}

function grantSpell(ranks: SpellRanks, { skill, rank }: Spell) {
  if ((ranks[skill] ?? 0) < rank) ranks[skill] = rank
}

export function win(save: Save, enemy: Enemy, point: Point) {
  const level = levelProgress(save)
  if (level.defeated.includes(enemy.id)) return
  level.defeated.push(enemy.id)
  if (enemy.boss) save.hp = maxHealth
  const stolen = level.stolen[enemy.id]
  delete level.stolen[enemy.id]
  const coins = enemy.reward + (stolen?.coins ?? 0)
  const potions = stolen?.potions ?? 0
  const puzzlePiece = !!puzzles[save.biome]?.pieces.some(piece => piece.enemyId === enemy.id) &&
    !level.puzzle.found.includes(enemy.id) && !level.drops.some(drop => drop.enemyId === enemy.id && drop.puzzlePiece)
  const spellPage = !!enemy.spellReward
  if (coins || potions || puzzlePiece || spellPage) {
    level.drops.push({ point: { ...point }, enemyId: enemy.id, coins, potions, puzzlePiece, spellPage })
  }
}

export function collectLoot(save: Save, point: Point) {
  const level = levelProgress(save)
  for (const drop of lootAt(level.drops, point)) {
    save.bag.coins += drop.coins
    save.bag.potions += drop.potions
    if (drop.puzzlePiece && !level.puzzle.found.includes(drop.enemyId)) level.puzzle.found.push(drop.enemyId)
    if (drop.spellPage) {
      const spell = worlds[save.biome].enemies.find(enemy => enemy.id === drop.enemyId)?.spellReward
      if (spell) grantSpell(save.spellRanks, spell)
    }
  }
  level.drops = level.drops.filter(drop => !sameLootTile(drop, point))
}

export function placePuzzlePiece(save: Save, enemyId: string) {
  const { puzzle } = levelProgress(save)
  if (puzzle.found.includes(enemyId) && !puzzle.placed.includes(enemyId)) puzzle.placed.push(enemyId)
}

export function lose(save: Save, enemy: Enemy) {
  const level = levelProgress(save)
  const loot = level.stolen[enemy.id] ?? emptyBag()
  loot.coins += save.bag.coins
  loot.potions += save.bag.potions
  level.stolen[enemy.id] = loot
  save.bag = emptyBag()
  save.hp = maxHealth
  const defeatedBosses = worlds[save.biome].enemies.filter(enemy => enemy.boss && level.defeated.includes(enemy.id))
  level.defeated = [...new Set([...(level.checkpoint ?? []), ...defeatedBosses.map(enemy => enemy.id)])]
}
