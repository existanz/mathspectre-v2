import Phaser from 'phaser'
import { viewWidth } from './art'

export interface CanvasAction {
  id: string
  label: string
  disabled?: boolean
}

interface ActionState {
  screen: 'world' | 'tavern' | 'battle' | 'practice'
  question: boolean
  notice: string
  actions: CanvasAction[]
  safe: string
}

export default class Actions extends Phaser.Scene {
  private drawn?: Phaser.GameObjects.Group

  constructor() { super('Actions') }

  create() {
    this.drawn = this.add.group()
  }

  show({ screen, question, notice, actions, safe }: ActionState) {
    if (!this.drawn) return
    this.drawn.clear(true, true)
    if (screen === 'tavern') {
      this.drawn.add(this.add.rectangle(384, 232, 740, 344, 0x152424, .97).setStrokeStyle(2, 0x799086))
      this.text(384, 82, 'Таверна', 29, '#ffdda2')
      this.text(384, 115, safe, 22)
      actions.forEach((action, i) => this.button(action, i % 2 ? 562 : 206, 163 + Math.floor(i / 2) * 62, 340, 52))
      if (notice) this.text(384, 362, notice, 20).setWordWrapWidth(690, true)
      return
    }

    if (notice && !question) {
      const center = viewWidth / 2
      const label = this.text(center, 218, notice, 22).setWordWrapWidth(658, true)
      if (screen === 'world') label.setY(70 + label.height / 2)
      this.drawn.add(this.add.rectangle(center, label.y, label.width + 30, label.height + 16, 0x152424, .93))
      label.setDepth(1)
    }

    if (question) {
      for (const action of actions) this.button(action, 659, 397, 178, 34, 19)
    } else {
      actions.forEach((action, i) => this.button(action, 622 - i * 251, 374, 235, 57, 22))
    }
  }

  private button(action: CanvasAction, x: number, y: number, width: number, height: number, size = 23) {
    const background = this.add.rectangle(x, y, width, height, action.disabled ? 0x253332 : 0x314847)
      .setStrokeStyle(2, action.disabled ? 0x51615c : 0x8ba397)
    this.drawn?.add(background)
    this.text(x, y, action.label, size, action.disabled ? '#a4b5ad' : '#f7e9cc')
    if (action.disabled) return
    background.setInteractive({ useHandCursor: true })
      .on('pointerover', () => background.setFillStyle(0x466763))
      .on('pointerout', () => background.setFillStyle(0x314847))
      .on('pointerdown', () => this.game.events.emit('canvas-action', action.id))
  }

  private text(x: number, y: number, value: string, size: number, color = '#f4ecd8') {
    const text = this.add.text(x, y, value, { fontFamily: 'system-ui, sans-serif', fontSize: size, color, align: 'center' })
      .setOrigin(.5)
    this.drawn?.add(text)
    return text
  }
}
