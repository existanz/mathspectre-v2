import { answerFor, nextHelp } from './math'
import type { ArithmeticTask, Attempt, BasicTask, Help, Skill, Task } from './math'

type Submission = { kind: 'retry' } | { kind: 'next' } | { kind: 'done'; attempt: Attempt }

export class Question {
  help: Help = 0
  errors = 0
  value = ''
  private usedHelp: Help = 0
  private leftSolved = false
  private rightSolved = false

  task: Task
  practice: boolean

  constructor(task: Task, practice: boolean) {
    this.task = task
    this.practice = practice
  }

  get currentTask(): BasicTask {
    if (this.task.skill !== 'expression') return this.task
    if (this.task.left && !this.leftSolved) return this.task.left
    if (this.task.right && !this.rightSolved) return this.task.right
    return { skill: 'compare', a: this.task.a, b: this.task.b }
  }

  get expressionProgress() {
    if (this.task.skill !== 'expression' || this.currentTask.skill === 'compare') return
    const { a, b, left, right } = this.task
    const term = (value: number, expression: ArithmeticTask | undefined, solved: boolean) =>
      expression && !solved ? `${expression.a} ${expression.skill === 'add' ? '+' : '−'} ${expression.b}` : String(value)
    return {
      left: term(a, left, this.leftSolved), right: term(b, right, this.rightSolved),
      active: left && !this.leftSolved ? 'left' : 'right',
    }
  }

  reveal() {
    this.help = nextHelp(this.help)
    if (this.help > this.usedHelp) this.usedHelp = this.help
  }

  submit(value: string, guard: boolean): Submission {
    const current = this.currentTask
    const solved = value === answerFor(current)
    if (!solved) {
      this.errors++
      this.value = ''
      if (!guard && (this.help < 2 || this.task.skill === 'expression')) {
        if (this.help < 2) this.reveal()
        return { kind: 'retry' }
      }
    }

    if (solved && this.task.skill === 'expression' && current.skill !== 'compare') {
      if (this.task.left && !this.leftSolved) this.leftSolved = true
      else this.rightSolved = true
      this.help = 0
      this.value = ''
      return { kind: 'next' }
    }
    return { kind: 'done', attempt: { ...this.task, solved, errors: this.errors, help: this.usedHelp, practice: this.practice } }
  }
}

export function numberLine({ a, b, skill }: Task) {
  const direction = skill === 'subtract' ? -1 : 1
  const end = a + direction * b
  const steps = b === 1 ? 'шаг' : b >= 2 && b <= 4 ? 'шага' : 'шагов'
  const instruction = `Начни с ${a}. Сделай ${b} ${steps} ${direction === 1 ? 'вправо' : 'влево'}.`
  const result = b === 0 ? `Шагов нет. Остались на числе ${a}.` : `Остановка на числе ${end}.`
  return { start: a, end, direction, instruction, result }
}

export function comparisonHint(task: Task) {
  const { a, b } = task
  return {
    instruction: 'Сосчитай кружки у каждого числа. Где их больше?',
    result: `${a === b ? 'Кружков поровну.' : `У числа ${Math.max(a, b)} больше кружков.`} ${a} ${answerFor(task)} ${b}.`,
  }
}

export const compareKeys = [
  { label: '<', action: 'answer:<' },
  { label: '=', action: 'answer:=' },
  { label: '>', action: 'answer:>' },
]

export const numberKeys = [
  { label: '1', action: 'digit:1' }, { label: '2', action: 'digit:2' }, { label: '3', action: 'digit:3' }, { label: '⌫', action: 'erase', accessible: 'Стереть цифру' },
  { label: '4', action: 'digit:4' }, { label: '5', action: 'digit:5' }, { label: '6', action: 'digit:6' }, { label: '0', action: 'digit:0' },
  { label: '7', action: 'digit:7' }, { label: '8', action: 'digit:8' }, { label: '9', action: 'digit:9' }, { label: '✓', action: 'submit', accessible: 'Проверить' },
]

export function helpControl(help: Help, skill: Skill) {
  if (help === 2) return { action: 'replay', label: 'Повторить объяснение' }
  return { action: 'help', label: help === 1 ? (skill === 'compare' ? 'Показать пары' : 'Показать шаги') : 'Подсказка' }
}
