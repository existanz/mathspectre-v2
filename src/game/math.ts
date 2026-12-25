export type BasicSkill = 'compare' | 'add' | 'subtract' | 'add20'
export type Skill = BasicSkill | 'expression'
export type Difficulty = 'gentle' | 'adaptive' | 'brave'
export type Help = 0 | 1 | 2

export const spells = {
  compare: { name: 'Знак равновесия', skill: 'Сравнение', power: 12 },
  add: { name: 'Луч суммы', skill: 'Сложение', power: 16 },
  subtract: { name: 'Клинок разности', skill: 'Вычитание', power: 20 },
  expression: { name: 'Весы истины', skill: 'Сравнение выражений', power: 24 },
  add20: { name: 'Прилив суммы', skill: 'Сложение до 20', power: 28 },
}

export interface BasicTask { skill: BasicSkill; a: number; b: number }
export interface ArithmeticTask extends BasicTask { skill: 'add' | 'subtract' }
export interface ExpressionTask {
  skill: 'expression'
  a: number
  b: number
  left?: ArithmeticTask
  right?: ArithmeticTask
}
export type Task = BasicTask | ExpressionTask
export type Attempt = Task & { errors: number; help: Help; solved: boolean; practice: boolean }

export function taskFor(skill: Skill, difficulty: Difficulty, history: Attempt[], previous?: Task): Task {
  if (skill === 'expression') return expressionFor(difficulty, history, previous)
  const recent = history.filter(record => record.skill === skill).slice(-5)
  const independent = recent.filter(record => record.solved && record.errors === 0 && record.help === 0).length
  const advanced = difficulty === 'brave' || (difficulty === 'adaptive' && independent >= 4)
  const wideAddition = skill === 'add20'
  const limit = wideAddition ? (difficulty === 'gentle' ? 15 : advanced ? 20 : 17)
    : difficulty === 'gentle' ? 5 : advanced ? 10 : 7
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
  const simple: BasicTask[] = []
  const standard: BasicTask[] = []
  // Start the new addition spell on the second ten, then include crossings.
  const first = wideAddition && !advanced ? 10 : 0
  for (let a = first; a <= limit; a++) {
    const bLimit = skill === 'subtract' ? a : limit - a
    const minB = wideAddition ? Math.max(0, 11 - a) : 0
    const maxB = wideAddition ? Math.min(a, bLimit) : bLimit
    for (let b = minB; b <= maxB; b++) {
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

function expressionFor(difficulty: Difficulty, history: Attempt[], previous?: Task): ExpressionTask {
  const recent = history.filter(record => record.skill === 'expression').slice(-5)
  const independent = recent.filter(record => record.solved && record.errors === 0 && record.help === 0)
  const arithmetic = independent.filter(record => record.skill === 'expression' && (record.left || record.right)).length
  const level = difficulty === 'gentle' ? 0 : difficulty === 'brave' || arithmetic >= 3 ? 2 : independent.length >= 3 ? 1 : 0
  // Keep earlier comparison tasks in rotation as expression difficulty rises.
  const mix = Math.random()
  const complexity = mix < .12 ? 0 : level === 2 && mix < .35 ? 1 : level
  const last = previous?.skill === 'expression' ? previous : recent.at(-1)
  const roll = (max: number) => Math.floor(Math.random() * (max + 1))
  const step = (old?: ArithmeticTask): ArithmeticTask => {
    const skill = Math.random() < .5 ? 'add' : 'subtract'
    // The arithmetic uses the already unlocked operations within ten.
    return taskFor(skill, 'brave', history, old) as ArithmeticTask
  }
  const leftSide = Math.random() < .5
  const left = complexity === 2 || (complexity === 1 && leftSide) ? step(last?.left) : undefined
  const right = complexity === 2 || (complexity === 1 && !leftSide) ? step(last?.right) : undefined
  const a = left ? Number(answerFor(left)) : roll(20)
  let b = right ? Number(answerFor(right)) : roll(20)
  if (!right && !left && last?.a === a && last.b === b) b = (b + 1) % 21
  return { skill: 'expression', a, b, left, right }
}

export function answerFor({ skill, a, b }: Task): string {
  if (skill === 'add' || skill === 'add20') return String(a + b)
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
