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

export function numberLine({ a, b, skill }: Task, help: Help, motion: boolean): string {
  const end = skill === 'add' ? a + b : b
  const instruction = skill === 'add'
    ? `Начни на ${a}. Сделай ${b} шагов вправо. Считай переходы между отметками.`
    : `Начни на ${a}. Найди ${b}. Какое число находится правее?`
  const marks = Array.from({ length: 11 }, (_, i) => {
    const onPath = help === 2 && i >= Math.min(a, end) && i <= Math.max(a, end)
    const endpoint = help === 2 && i === end
    const classes = [i === a ? 'start' : '', onPath ? 'path' : '', endpoint ? 'end' : ''].join(' ')
    const delay = motion && onPath ? Math.abs(i - a) * 145 : 0
    return `<span class="${classes}" style="--delay:${delay}ms"><i></i>${i}</span>`
  }).join('')
  const result = skill === 'add'
    ? `${b === 0 ? 'Шагов нет. ' : ''}Остановка на отметке ${end}.`
    : a === b ? 'Числа стоят на одной отметке. Выбери =.'
      : `${Math.max(a, b)} правее ${Math.min(a, b)}. Выбери ${answerFor({ a, b, skill }) === '<' ? '&lt;' : '&gt;'}.`
  return `<div class="hint"><p>${instruction}</p><div class="line" aria-hidden="true">${marks}</div>
    ${help === 2 ? `<p>${result}</p>` : ''}</div>`
}
