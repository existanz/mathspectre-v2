import Phaser from 'phaser'
import { arithmeticSigns, compareKeys, comparisonHint, helpControl, multiplicationHint, numberKeys, numberLine } from '../game/question'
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

    const task = question.task
    const compare = task.skill === 'compare'
    const center = guard ? viewWidth / 2 : 207
    this.drawn.add(this.add.rectangle(14, hudHeight + 10, 740, 341, 0x132122, .96)
      .setOrigin(0).setStrokeStyle(2, 0x566d65))
    if (guard) this.text(center, 91, 'Отрази удар', 24).setOrigin(.5)
    else if (compare && !question.practice) this.text(center, 91, 'Одна попытка', 21).setOrigin(.5)
    this.equation = this.text(center, compare ? 142 : 112, '', 50, accent).setOrigin(.5)
    if (compare) {
      compareKeys.forEach(({ label, action, arrows }, i) => {
        const x = center + (i - 1) * 112
        this.key(x, 262, 102, 96, label, action, 49)
        this.text(x, 293, arrows, 18, accent).setOrigin(.5)
      })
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
      if (question.help) {
        if (compare && Math.max(task.a, task.b) > 10) this.drawLargeComparison(question, motion)
        else if (compare) this.drawComparison(question, motion)
        else if (task.skill === 'multiply') this.drawGroups(question, motion)
        else this.drawLine(question, motion)
      }
      const { action, label } = helpControl(question.help, task.skill)
      this.key(569, 342, 322, 61, label, action, 24)
    }
  }

  updateValue(question: Question) {
    const { a, b, skill } = question.task
    this.equation?.setText(skill === 'compare' ? `${a}  ?  ${b}` : `${a} ${arithmeticSigns[skill]} ${b} = ${question.value || '?'}`)
    if (this.submit) {
      this.submit.setFillStyle(question.value ? keyColor : 0x253232)
      if (question.value) this.submit.setInteractive({ useHandCursor: true })
      else this.submit.disableInteractive()
    }
  }

  private drawComparison(question: Question, motion: boolean) {
    const { a, b } = question.task
    const { instruction, result } = comparisonHint(question.task)
    const explain = question.help === 2
    this.text(416, 86, explain ? 'Соедини кружки попарно. Где их больше?' : instruction, 21)
      .setWordWrapWidth(306, true)

    const paired = Math.min(a, b)
    const pairDelay = 125
    const x = (i: number) => 458 + i * 27
    const rows = [158, 215]

    for (const [row, count] of [a, b].entries()) {
      const y = rows[row]
      this.drawn?.add(this.add.rectangle(581, y, 274, 32, 0x253936))
      this.text(425, y, String(count), 25, accent).setOrigin(.5)
      for (let i = 0; i < count; i++) {
        this.drawn?.add(this.add.circle(x(i), y, 10, 0x9dcce1).setStrokeStyle(2, 0x476f7d))
        if (!explain || i < paired) continue

        const extra = this.add.circle(x(i), y, 10, 0xf2ce89).setStrokeStyle(2, 0xffe6aa)
        this.drawn?.add(extra)
        if (motion) {
          extra.setAlpha(0)
          this.tweens.add({ targets: extra, alpha: 1, delay: paired * pairDelay + 150, duration: 250 })
        }
      }
    }

    if (!explain) return
    for (let i = 0; i < paired; i++) {
      const pair = this.add.rectangle(x(i), rows[0] + 10, 3, rows[1] - rows[0] - 20, 0x8ebcad)
        .setOrigin(.5, 0)
      this.drawn?.add(pair)
      if (motion) {
        pair.setScale(1, 0)
        this.tweens.add({ targets: pair, scaleY: 1, delay: i * pairDelay, duration: 230 })
      }
    }
    const explanation = this.text(416, 254, result, 22).setWordWrapWidth(306, true)
    if (motion) {
      explanation.setAlpha(0)
      this.tweens.add({ targets: explanation, alpha: 1, delay: paired * pairDelay + 250, duration: 200 })
    }
  }

  private drawLargeComparison(question: Question, motion: boolean) {
    const { a, b } = question.task
    const { result } = comparisonHint(question.task)
    const explain = question.help === 2
    const paired = Math.min(a, b)
    this.text(569, 94, explain ? 'Сопоставь кружки попарно' : 'Где больше кружков?', 21).setOrigin(.5)
    for (const [group, count] of [a, b].entries()) {
      const center = group === 0 ? 487 : 651
      this.text(center, 124, String(count), 24, accent).setOrigin(.5)
      this.drawn?.add(this.add.rectangle(center, 187, 134, 104, 0x253936))
      for (let i = 0; i < count; i++) {
        const x = center + (i % 5 - 2) * 24
        const y = 150 + Math.floor(i / 5) * 25
        this.drawn?.add(this.add.circle(x, y, 9, 0x9dcce1).setStrokeStyle(1, 0x476f7d))
        if (!explain) continue
        const matched = i < paired
        const dot = this.add.circle(x, y, 9, matched ? 0x76b6a4 : 0xf2ce89)
        this.drawn?.add(dot)
        if (motion) {
          dot.setAlpha(0)
          this.tweens.add({ targets: dot, alpha: 1, duration: 180, delay: (matched ? i : paired) * 85 })
        }
      }
    }
    if (!explain) return
    const explanation = this.text(416, 254, result, 22).setWordWrapWidth(306, true)
    if (motion) {
      explanation.setAlpha(0)
      this.tweens.add({ targets: explanation, alpha: 1, delay: paired * 85 + 200, duration: 200 })
    }
  }

  private drawGroups(question: Question, motion: boolean) {
    const { a, b } = question.task
    const { instruction, result } = multiplicationHint(question.task)
    const explain = question.help === 2
    const groupsPerRow = 5
    const twoRows = b > groupsPerRow
    const height = twoRows ? 42 : 86
    const interval = twoRows ? 260 : 380
    this.text(416, 86, instruction, twoRows ? 18 : 22).setWordWrapWidth(306, true)
    if (!b) this.text(569, 183, 'Нет групп', 23).setOrigin(.5)
    for (let group = 0; group < b; group++) {
      const row = Math.floor(group / groupsPerRow)
      const rowSize = Math.min(groupsPerRow, b - row * groupsPerRow)
      const x = 569 + (group % groupsPerRow - (rowSize - 1) / 2) * 58
      const y = twoRows ? 151 + row * 71 : 185
      this.drawn?.add(this.add.rectangle(x, y, 52, height, 0x253936).setStrokeStyle(2, 0x637d71))
      if (explain) {
        const highlight = this.add.rectangle(x, y, 52, height, 0x5c5131).setStrokeStyle(2, 0xf2ce89)
        const subtotal = this.text(x, y + height / 2 + 14, String(a * (group + 1)), 19, accent).setOrigin(.5)
        this.drawn?.add(highlight)
        if (motion) {
          highlight.setAlpha(0)
          subtotal.setAlpha(0)
          this.tweens.add({ targets: [highlight, subtotal], alpha: 1, duration: 200, delay: group * interval })
        }
      }
      if (!a) this.text(x, y, '0', 20).setOrigin(.5)
      const dotsPerRow = a > 5 ? 3 : 2
      const rows = Math.ceil(a / dotsPerRow)
      const compact = a > 5 || twoRows
      for (let i = 0; i < a; i++) {
        const row = Math.floor(i / dotsPerRow)
        const count = Math.min(dotsPerRow, a - row * dotsPerRow)
        const dotX = x + (i % dotsPerRow - (count - 1) / 2) * (compact ? 14 : 18)
        const dotY = y + (row - (rows - 1) / 2) * (compact ? 14 : 21)
        this.drawn?.add(this.add.circle(dotX, dotY, compact ? 5 : 7, 0x9fe0c6).setStrokeStyle(2, 0x528b78))
      }
    }
    if (!explain) return
    const explanation = this.text(569, twoRows ? 289 : 279, result, twoRows ? 18 : 23).setOrigin(.5).setWordWrapWidth(306, true)
    if (motion && b) {
      explanation.setAlpha(0)
      this.tweens.add({ targets: explanation, alpha: 1, delay: b * interval, duration: 200 })
    }
  }

  private drawLine(question: Question, motion: boolean) {
    const { start, end, direction, instruction, result } = numberLine(question.task)
    this.text(416, 86, instruction, 22).setWordWrapWidth(306, true)
    const wide = question.task.rank === 2
    const first = wide ? (direction < 0 ? start - 10 : Math.min(10, start - 1)) : 0
    const last = wide ? (direction < 0 ? Math.min(20, start + 1) : 20) : 10
    const x = (n: number) => 423 + (n - first) * 290 / (last - first)
    const y = 218
    this.drawn?.add(this.add.rectangle((x(first) + x(last)) / 2, y, 290, 3, 0x91a69e))
    for (let i = first; i <= last; i++) {
      const ten = wide && i === 10
      const dot = this.add.circle(x(i), y, i === start ? 7 : ten ? 5 : 4,
        i === start ? 0xb9e8ff : ten ? 0xf2ce89 : 0x91a69e)
      this.drawn?.add(dot)
      this.text(x(i), y + 23, String(i), wide ? 16 : 19, ten ? accent : textColor).setOrigin(.5)
    }

    if (question.help !== 2) return
    const steps = Math.abs(end - start)
    const duration = 380
    for (let i = 0; i < steps; i++) {
      const from = x(start + direction * i)
      const to = x(start + direction * (i + 1))
      const arc = this.add.graphics()
      this.drawn?.add(arc)
      const count = this.text((from + to) / 2, y - 43, String(i + 1), 16, accent).setOrigin(.5)
      const draw = (progress: number) => {
        arc.clear().lineStyle(3, 0xf2ce89)
        arc.beginPath().moveTo(from, y)
        for (let segment = 1; segment <= 16; segment++) {
          const t = progress * segment / 16
          arc.lineTo(Phaser.Math.Linear(from, to, t), y - Math.sin(Math.PI * t) * 29)
        }
        arc.strokePath()
        arc.fillStyle(0xf2ce89).fillCircle(
          Phaser.Math.Linear(from, to, progress), y - Math.sin(Math.PI * progress) * 29,
          progress === 1 && i === steps - 1 ? 8 : 5,
        )
      }

      if (motion) {
        count.setAlpha(0)
        this.tweens.addCounter({
          from: 0, to: 1, delay: i * duration, duration,
          onUpdate: tween => draw(tween.getValue() ?? 0),
          onComplete: () => { draw(1); count.setAlpha(1) },
        })
      } else draw(1)
    }

    const explanation = this.text(416, 257, result, 23).setWordWrapWidth(306, true)
    if (motion && steps) {
      explanation.setAlpha(0)
      this.tweens.add({ targets: explanation, alpha: 1, delay: steps * duration, duration: 200 })
    }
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
