import { answerFor, nextHelp } from './math'
import type { Attempt, Help, Skill, Task } from './math'

export class Question {
  help: Help = 0
  errors = 0
  value = ''

  task: Task
  practice: boolean

  constructor(task: Task, practice: boolean) {
    this.task = task
    this.practice = practice
  }

  reveal() { this.help = nextHelp(this.help) }

  submit(value: string, guard: boolean): Attempt | undefined {
    const solved = value === answerFor(this.task)
    if (!solved) {
      this.errors++
      this.value = ''
      if (!guard && (this.practice || this.task.skill !== 'compare') && this.help < 2) {
        this.reveal()
        return
      }
    }
    return { ...this.task, solved, errors: this.errors, help: this.help, practice: this.practice }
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

export const arithmeticSigns: Record<Exclude<Skill, 'compare'>, string> = { add: '+', subtract: '−', multiply: '×' }

export function multiplicationHint({ a, b }: Task) {
  const groups = b === 1 ? 'группа' : b >= 2 && b <= 4 ? 'группы' : 'групп'
  return {
    instruction: b === 0 ? 'Групп нет. Сколько всего предметов?' : `${b} ${groups}. По ${a} в каждой. Сколько всего?`,
    result: b < 2 ? `Всего ${a * b}.` : `${Array.from({ length: b }, () => a).join(' + ')} = ${a * b}.`,
  }
}

export const compareKeys = [
  { label: '<', action: 'answer:<', shortcuts: ['ArrowLeft'], arrows: '←' },
  { label: '=', action: 'answer:=', shortcuts: ['ArrowUp', 'ArrowDown'], arrows: '↑ / ↓' },
  { label: '>', action: 'answer:>', shortcuts: ['ArrowRight'], arrows: '→' },
]

export const numberKeys = [
  { label: '1', action: 'digit:1' }, { label: '2', action: 'digit:2' }, { label: '3', action: 'digit:3' }, { label: '⌫', action: 'erase', accessible: 'Стереть цифру' },
  { label: '4', action: 'digit:4' }, { label: '5', action: 'digit:5' }, { label: '6', action: 'digit:6' }, { label: '0', action: 'digit:0' },
  { label: '7', action: 'digit:7' }, { label: '8', action: 'digit:8' }, { label: '9', action: 'digit:9' }, { label: '✓', action: 'submit', accessible: 'Проверить' },
]

export function helpControl(help: Help, skill: Skill) {
  if (help === 2) return { action: 'replay', label: 'Повторить объяснение' }
  return { action: 'help', label: help === 1 ? (skill === 'compare' ? 'Показать пары' : skill === 'multiply' ? 'Сложить группы' : 'Показать шаги') : 'Подсказка' }
}
