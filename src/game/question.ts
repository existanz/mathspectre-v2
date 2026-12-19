import { answerFor, nextHelp } from './math'
import type { Attempt, Help, Task } from './math'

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
      if (!guard && this.help < 2) {
        this.reveal()
        return
      }
    }
    return { ...this.task, solved, errors: this.errors, help: this.help, practice: this.practice }
  }
}

export function numberLine({ a, b, skill }: Task) {
  const end = skill === 'add' ? a + b : skill === 'subtract' ? a - b : b
  const instruction = skill !== 'compare'
    ? `Начни на ${a}. Сделай ${b} шагов ${skill === 'add' ? 'вправо' : 'влево'}. Считай переходы между отметками.`
    : `Начни на ${a}. Найди ${b}. Какое число находится правее?`
  const result = skill !== 'compare'
    ? `${b === 0 ? 'Шагов нет. ' : ''}Остановка на отметке ${end}.`
    : a === b ? 'Числа стоят на одной отметке. Выбери =.'
      : `${Math.max(a, b)} правее ${Math.min(a, b)}. Выбери ${answerFor({ a, b, skill })}.`
  return { start: a, end, instruction, result }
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

export function helpControl(help: Help) {
  if (help === 2) return { action: 'replay', label: 'Повторить объяснение' }
  return { action: 'help', label: help === 1 ? 'Показать шаги' : 'Подсказка' }
}
