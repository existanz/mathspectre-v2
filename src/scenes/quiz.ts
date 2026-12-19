import Phaser from 'phaser'
import { compareKeys, helpControl, numberKeys, numberLine } from '../game/question'
import type { Question } from '../game/question'
import { hudHeight } from './hud'
import { viewWidth } from './art'

const textColor = '#f6edda'
const accent = '#f2ce89'
const keyColor = 0x314847
const highlight = 0x466763

export default class Quiz extends Phaser.Scene {
  private drawn?: Phaser.GameObjects.Group
  private equation?: Phaser.GameObjects.Text
  private submit?: Phaser.GameObjects.Rectangle

  constructor() { super('Quiz') }

  create() {
    this.drawn = this.add.group()
  }

  show(question: Question | undefined, guard: boolean, motion: boolean) {
    if (!this.drawn) return
    this.tweens.killAll()
    this.drawn.clear(true, true)
    this.equation = undefined
    this.submit = undefined
    if (!question) return

    const { task } = question
    const compare = task.skill === 'compare'
    const center = guard ? viewWidth / 2 : 207
    this.drawn.add(this.add.rectangle(14, hudHeight + 10, 740, 341, 0x132122, .96)
      .setOrigin(0).setStrokeStyle(2, 0x566d65))
    if (guard) this.text(center, 91, 'Отрази удар', 24).setOrigin(.5)
    this.equation = this.text(center, compare ? 142 : 112, '', 50, accent).setOrigin(.5)
    if (compare) {
      compareKeys.forEach(({ label, action }, i) => this.key(center + (i - 1) * 112, 262, 102, 96, label, action, 49))
    } else {
      numberKeys.forEach(({ label, action }, i) => {
        const x = 70 + (i % 4) * 91
        const y = 188 + Math.floor(i / 4) * 82
        const hit = this.key(x, y, 84, 74, label, action, 38)
        if (action === 'submit') this.submit = hit
      })
    }
    this.updateValue(question)
    if (!guard) {
      if (question.help) this.drawLine(question, motion)
      const { action, label } = helpControl(question.help)
      this.key(569, 342, 322, 61, label, action, 24)
    }
  }

  updateValue(question: Question) {
    const { a, b, skill } = question.task
    this.equation?.setText(skill === 'compare' ? `${a}  ?  ${b}` : `${a} ${skill === 'add' ? '+' : '−'} ${b} = ${question.value || '?'}`)
    if (this.submit) {
      this.submit.setFillStyle(question.value ? keyColor : 0x253232)
      if (question.value) this.submit.setInteractive({ useHandCursor: true })
      else this.submit.disableInteractive()
    }
  }

  private drawLine(question: Question, motion: boolean) {
    const { start, end, instruction, result } = numberLine(question.task)
    this.text(416, 86, instruction, 24).setWordWrapWidth(306, true)
    const x = (n: number) => 423 + n * 29
    const y = 218
    this.drawn?.add(this.add.rectangle(x(5), y, x(10) - x(0), 3, 0x91a69e))
    for (let i = 0; i <= 10; i++) {
      const along = i >= Math.min(start, end) && i <= Math.max(start, end)
      const dot = this.add.circle(x(i), y, i === start ? 7 : 4, i === start ? 0xb9e8ff : 0x91a69e)
      this.drawn?.add(dot)
      this.text(x(i), y + 23, String(i), 19).setOrigin(.5)
      if (question.help !== 2 || !along || i === start) continue
      const step = this.add.circle(x(i), y, i === end ? 8 : 6, 0xf2ce89)
      this.drawn?.add(step)
      if (motion) {
        step.setAlpha(0)
        this.tweens.add({ targets: step, alpha: 1, duration: 180, delay: Math.abs(i - start) * 145 })
      }
    }
    if (question.help === 2) this.text(416, 257, result, 23).setWordWrapWidth(306, true)
  }

  private key(x: number, y: number, width: number, height: number, label: string, action: string, size: number) {
    const hit = this.add.rectangle(x, y, width, height, keyColor)
      .setStrokeStyle(2, 0x77938a).setInteractive({ useHandCursor: true })
    hit.on('pointerover', () => hit.setFillStyle(highlight))
    hit.on('pointerout', () => hit.setFillStyle(keyColor))
    hit.on('pointerdown', () => this.game.events.emit('quiz-action', action))
    this.drawn?.add(hit)
    this.text(x, y, label, size).setOrigin(.5)
    return hit
  }

  private text(x: number, y: number, text: string, size: number, color = textColor) {
    const label = this.add.text(x, y, text, { fontFamily: 'system-ui, sans-serif', fontSize: size, color })
    this.drawn?.add(label)
    return label
  }
}
