export type Skill = 'compare' | 'add' | 'subtract'
export type Difficulty = 'gentle' | 'adaptive' | 'brave'
export type Help = 0 | 1 | 2

export const spells = {
  compare: { name: 'Знак равновесия', skill: 'Сравнение', power: 12 },
  add: { name: 'Луч суммы', skill: 'Сложение', power: 16 },
  subtract: { name: 'Клинок разности', skill: 'Вычитание', power: 20 },
}

export interface Task { skill: Skill; a: number; b: number }
export interface Attempt extends Task { errors: number; help: Help; solved: boolean; practice: boolean }

export function taskFor(skill: Skill, difficulty: Difficulty, history: Attempt[], previous?: Task): Task {
  const recent = history.filter(record => record.skill === skill).slice(-5)
  const independent = recent.filter(record => record.solved && record.errors === 0 && record.help === 0).length
  const limit = difficulty === 'gentle' ? 5 : difficulty === 'brave' || independent >= 4 ? 10 : 7
  const roll = (max: number) => Math.floor(Math.random() * (max + 1))
  const a = roll(limit)
  const bLimit = skill === 'compare' ? limit : skill === 'add' ? limit - a : a
  const b = roll(bLimit)
  if (previous?.skill === skill && a === previous.a && b === previous.b) {
    if (b > 0) return { skill, a, b: b - 1 }
    if (bLimit === 0) return { skill, a: skill === 'subtract' ? 1 : a - 1, b }
    return { skill, a, b: 1 }
  }
  return { skill, a, b }
}

export function answerFor({ skill, a, b }: Task): string {
  if (skill === 'add') return String(a + b)
  if (skill === 'subtract') return String(a - b)
  if (a === b) return '='
  return a < b ? '<' : '>'
}

export function nextHelp(help: Help): Help {
  return help === 0 ? 1 : 2
}

export function spellDamage(skill: Skill, help: Help): number {
  return spells[skill].power * [1, .75, .5][help]
}
