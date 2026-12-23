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
  if (skill === 'compare') {
    const a = roll(limit)
    const b = roll(limit)
    if (previous?.skill === skill && a === previous.a && b === previous.b) {
      return { skill, a, b: b > 0 ? b - 1 : 1 }
    }
    return { skill, a, b }
  }

  // Keep easy arithmetic facts occasional, including subtraction to zero.
  const isSimple = ({ a, b }: Task) => a < 2 || b < 2 || (skill === 'subtract' && a === b)
  const previousTask = previous?.skill === skill ? previous : recent.at(-1)
  const simple: Task[] = []
  const standard: Task[] = []
  for (let a = 0; a <= limit; a++) {
    const bLimit = skill === 'add' ? limit - a : a
    for (let b = 0; b <= bLimit; b++) {
      if (a === 0 && b === 0) continue
      if (a === previousTask?.a && b === previousTask.b) continue
      const task = { skill, a, b }
      const pool = isSimple(task) ? simple : standard
      pool.push(task)
    }
  }

  const previousWasSimple = previousTask && isSimple(previousTask)
  const pool = !previousWasSimple && Math.random() < .12 ? simple : standard
  return pool[roll(pool.length - 1)]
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
