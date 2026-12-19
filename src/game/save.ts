import type { Attempt, Difficulty, Skill } from './math'
import { firstBiome, isPlayable, worlds } from './world'
import type { Enemy, WorldId } from './world'

const key = 'mathspectre-v2:1'
export const maxHealth = 30
export const potionCost = 3
export const roomCost = 2

interface Bag { coins: number; potions: number }
export interface LevelProgress {
  stolen: Record<string, Bag>
  defeated: string[]
  roomRented: boolean
  checkpoint: string[] | null
}

export interface Save {
  version: 2
  biome: WorldId
  visited: WorldId[]
  levels: Partial<Record<WorldId, LevelProgress>>
  learned: Skill[]
  hp: number
  bag: Bag
  safe: Bag
  difficulty: Difficulty
  motion: boolean
  soundVolume: number
  attempts: Attempt[]
}

type LegacySave = Omit<Save, 'version' | 'biome' | 'visited' | 'levels' | 'learned'> & LevelProgress & {
  version: 1
  addition: boolean
}

const emptyBag = (): Bag => ({ coins: 0, potions: 0 })
const emptyLevel = (): LevelProgress => ({ stolen: {}, defeated: [], roomRented: false, checkpoint: null })
const fresh = (): Save => ({
  version: 2, biome: firstBiome, visited: [firstBiome], levels: { [firstBiome]: emptyLevel() }, learned: ['compare'],
  hp: maxHealth, bag: { coins: 3, potions: 1 }, safe: emptyBag(),
  difficulty: 'adaptive', soundVolume: .35, motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, attempts: [],
})

export function levelProgress(save: Save, id = save.biome): LevelProgress {
  return save.levels[id] ?? emptyLevel()
}

export function completed(save: Save, id = save.biome) {
  return worlds[id].enemies.some(enemy => enemy.boss && levelProgress(save, id).defeated.includes(enemy.id))
}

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
        const saved = JSON.parse(raw) as Save | LegacySave
        if (saved?.version === 1) {
          this.state = migrate(saved)
          this.persist()
        } else if (saved?.version === 2) this.state = restore(saved)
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

function restoreLevel(saved: Partial<LevelProgress>): LevelProgress {
  return {
    stolen: saved.stolen ?? {},
    defeated: Array.isArray(saved.defeated) ? saved.defeated : [],
    roomRented: saved.roomRented === true || Array.isArray(saved.checkpoint),
    checkpoint: Array.isArray(saved.checkpoint) ? saved.checkpoint : null,
  }
}

function restore(saved: Save): Save {
  const defaults = fresh()
  const biome = isPlayable(saved.biome) ? saved.biome : firstBiome
  const levels: Save['levels'] = {}
  for (const id of Object.keys(worlds).filter(isPlayable)) {
    if (saved.levels?.[id]) levels[id] = restoreLevel(saved.levels[id])
  }
  levels[biome] ??= emptyLevel()
  const visited = Array.isArray(saved.visited) ? saved.visited.filter(isPlayable) : []
  if (!visited.includes(firstBiome)) visited.unshift(firstBiome)
  if (!visited.includes(biome)) visited.push(biome)
  return {
    ...defaults, ...saved, biome, levels, visited,
    learned: Array.isArray(saved.learned) ? Array.from(new Set<Skill>(['compare', ...saved.learned])) : ['compare'],
    hp: Number.isFinite(saved.hp) ? Math.min(maxHealth, Math.max(1, saved.hp)) : maxHealth,
    soundVolume: Number.isFinite(saved.soundVolume) ? Math.min(1, Math.max(0, saved.soundVolume)) : defaults.soundVolume,
    bag: saved.bag ?? defaults.bag,
    safe: saved.safe ?? defaults.safe,
    attempts: Array.isArray(saved.attempts) ? saved.attempts : [],
  }
}

function migrate(saved: LegacySave): Save {
  const { hp, bag, safe, difficulty, motion, soundVolume, attempts } = saved
  const forest = restoreLevel(saved)
  const learned: Skill[] = ['compare']
  if (saved.addition) learned.push('add')
  if (forest.defeated.includes('guardian')) learned.push('subtract')
  return restore({
    ...fresh(), hp, bag, safe, difficulty, motion, soundVolume, attempts, learned,
    levels: { winter: emptyLevel(), forest },
  })
}

export function win(save: Save, enemy: Enemy, hp: number) {
  const level = levelProgress(save)
  if (level.defeated.includes(enemy.id)) return
  level.defeated.push(enemy.id)
  save.hp = enemy.boss ? maxHealth : hp
  save.bag.coins += enemy.reward
  const loot = level.stolen[enemy.id]
  if (loot) {
    save.bag.coins += loot.coins
    save.bag.potions += loot.potions
    delete level.stolen[enemy.id]
  }
  const skill = worlds[save.biome].unlock
  if (enemy.boss && !save.learned.includes(skill)) save.learned.push(skill)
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
