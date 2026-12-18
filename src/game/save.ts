import type { Attempt, Difficulty } from './math'
import type { Enemy } from './world'

const key = 'mathspectre-v2:1'
export const maxHealth = 30
export const potionCost = 3
export const roomCost = 2

interface Bag { coins: number; potions: number }

export interface Save {
  version: 1
  hp: number
  bag: Bag
  safe: Bag
  stolen: Record<string, Bag>
  defeated: string[]
  roomRented: boolean
  checkpoint: string[] | null
  addition: boolean
  difficulty: Difficulty
  motion: boolean
  soundVolume: number
  attempts: Attempt[]
}

const emptyBag = (): Bag => ({ coins: 0, potions: 0 })
const fresh = (): Save => ({
  version: 1, hp: maxHealth, bag: { coins: 3, potions: 1 }, safe: emptyBag(), stolen: {},
  defeated: [], roomRented: false, checkpoint: null, addition: false,
  difficulty: 'adaptive', soundVolume: .35, motion: !matchMedia('(prefers-reduced-motion: reduce)').matches, attempts: [],
})

export class SaveStore {
  state = fresh()
  available = true

  constructor() {
    try {
      const raw = localStorage.getItem(key)
      if (raw) {
        const saved = JSON.parse(raw) as Save
        if (saved?.version === 1) this.state = restore(saved)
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

function restore(saved: Save): Save {
  const defaults = fresh()
  return {
    ...defaults, ...saved,
    hp: Number.isFinite(saved.hp) ? Math.min(maxHealth, Math.max(1, saved.hp)) : maxHealth,
    soundVolume: Number.isFinite(saved.soundVolume) ? Math.min(1, Math.max(0, saved.soundVolume)) : defaults.soundVolume,
    roomRented: saved.roomRented === true || Array.isArray(saved.checkpoint),
    bag: saved.bag ?? defaults.bag,
    safe: saved.safe ?? defaults.safe,
    stolen: saved.stolen ?? defaults.stolen,
    defeated: Array.isArray(saved.defeated) ? saved.defeated : [],
    attempts: Array.isArray(saved.attempts) ? saved.attempts : [],
  }
}

export function win(save: Save, enemy: Enemy, hp: number) {
  save.defeated.push(enemy.id)
  save.hp = enemy.boss ? maxHealth : hp
  save.bag.coins += enemy.reward
  const loot = save.stolen[enemy.id]
  if (loot) {
    save.bag.coins += loot.coins
    save.bag.potions += loot.potions
    delete save.stolen[enemy.id]
  }
  if (enemy.boss && !save.addition) {
    save.addition = true
  }
}

export function lose(save: Save, enemy: Enemy) {
  const loot = save.stolen[enemy.id] ?? emptyBag()
  loot.coins += save.bag.coins
  loot.potions += save.bag.potions
  save.stolen[enemy.id] = loot
  save.bag = emptyBag()
  save.hp = maxHealth
  save.defeated = [...(save.checkpoint ?? [])]
  if (save.addition && !save.defeated.includes('guardian')) save.defeated.push('guardian')
}
