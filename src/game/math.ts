export type Skill = 'compare' | 'add' | 'subtract' | 'multiply'
export type SpellRank = 1 | 2
export type Difficulty = 'gentle' | 'adaptive' | 'brave' | 'godmode'
export type Help = 0 | 1 | 2

export interface Spell { skill: Skill; rank: SpellRank }
export type SpellRanks = Partial<Record<Skill, SpellRank>>

interface SpellDetails { name: string; skill: string; power: number; upgradedPower?: number }
export const spells: Record<Skill, SpellDetails> = {
  compare: { name: 'Знак равновесия', skill: 'Сравнение', power: 8, upgradedPower: 12 },
  add: { name: 'Луч суммы', skill: 'Сложение', power: 16, upgradedPower: 28 },
  subtract: { name: 'Клинок разности', skill: 'Вычитание', power: 20, upgradedPower: 32 },
  multiply: { name: 'Кристалл множества', skill: 'Умножение', power: 36, upgradedPower: 44 },
}

export function spellName({ skill, rank }: Spell) {
  return rank === 2 ? `${spells[skill].name} 2` : spells[skill].name
}

export function skillLabel({ skill, rank }: Spell) {
  const range = skill === 'compare' && rank === 2 ? 'от 10 до 20' : `до ${rank === 2 ? 20 : 10}`
  return `${spells[skill].skill} ${range}`
}

export interface Task extends Spell { a: number; b: number }
interface AttemptResult { errors: number; help: Help; solved: boolean; practice: boolean }
export type Attempt = Task & AttemptResult
export type RecordedAttempt = Omit<Task, 'skill' | 'rank'> & AttemptResult & {
  skill: Skill | 'expression' | 'add20'
  rank?: SpellRank
}

export function taskFor({ skill, rank }: Spell, difficulty: Difficulty, history: RecordedAttempt[], previous?: Task): Task {
  const recent = history.filter(record => record.skill === skill && (record.rank ?? 1) === rank).slice(-5)
  const independent = recent.filter(record => record.solved && record.errors === 0 && record.help === 0).length
  const advanced = difficulty === 'brave' || (difficulty !== 'gentle' && independent >= 4)
  const wideAddition = skill === 'add' && rank === 2
  const wideSubtraction = skill === 'subtract' && rank === 2
  const multiplying = skill === 'multiply'
  const wideMultiplication = multiplying && rank === 2
  const limit = multiplying ? (wideMultiplication ? (advanced ? 20 : 16) : difficulty === 'gentle' ? 8 : 10)
    : wideAddition || wideSubtraction ? (difficulty === 'gentle' ? 15 : advanced ? 20 : 17)
    : difficulty === 'gentle' ? 5 : advanced ? 10 : 7
  const roll = (max: number) => Math.floor(Math.random() * (max + 1))
  const previousTask = previous?.skill === skill && previous.rank === rank ? previous : recent.at(-1)
  if (skill === 'compare') {
    const first = rank === 2 ? 10 : 0
    const last = rank === 2 ? 20 : limit
    const a = first + roll(last - first)
    const b = first + roll(last - first)
    return { skill, rank, a, b: a === previousTask?.a && b === previousTask.b ? (b === last ? first : b + 1) : b }
  }

  // Keep easy arithmetic facts occasional, including subtraction to zero.
  const isSimple = ({ a, b }: Pick<Task, 'a' | 'b'>) => a < 2 || b < 2 || (skill === 'subtract' && a === b)
  const simple: Task[] = []
  const standard: Task[] = []
  // Start with the second ten, then introduce crossing it.
  const first = wideSubtraction ? 11 : wideAddition && !advanced ? 10 : 0
  const last = multiplying ? (wideMultiplication ? 10 : 5) : limit
  for (let a = first; a <= last; a++) {
    const bLimit = multiplying ? Math.min(last, Math.floor(limit / Math.max(1, a))) : skill === 'subtract' ? a : limit - a
    const minB = wideAddition ? Math.max(0, 11 - a) : 0
    const maxB = wideSubtraction ? (advanced ? 10 : a - 10) : wideAddition ? Math.min(a, bLimit) : bLimit
    for (let b = minB; b <= maxB; b++) {
      if (a === 0 && b === 0) continue
      if (wideMultiplication && a * b <= 10) continue
      if (a === previousTask?.a && b === previousTask.b) continue
      const task = { skill, rank, a, b }
      const pool = isSimple(task) ? simple : standard
      pool.push(task)
    }
  }

  const previousWasSimple = previousTask && isSimple(previousTask)
  const pool = simple.length && !previousWasSimple && Math.random() < .12 ? simple : standard
  return pool[roll(pool.length - 1)]
}

export function answerFor({ skill, a, b }: Task): string {
  if (skill === 'add') return String(a + b)
  if (skill === 'subtract') return String(a - b)
  if (skill === 'multiply') return String(a * b)
  if (a === b) return '='
  return a < b ? '<' : '>'
}

export function nextHelp(help: Help): Help {
  return help === 0 ? 1 : 2
}

export function spellDamage({ skill, rank, help }: Pick<Attempt, 'skill' | 'rank' | 'help'>, startingBiome: boolean): number {
  const spell = spells[skill]
  const power = rank === 2 ? (spell.upgradedPower ?? spell.power) : spell.power
  const startingBonus = startingBiome && skill === 'compare' && rank === 1 ? 4 : 0
  return (power + startingBonus) * [1, .75, .5][help]
}
