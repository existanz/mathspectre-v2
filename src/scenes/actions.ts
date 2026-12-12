import Phaser from 'phaser'
import { viewWidth } from './art'

export interface CanvasAction {
  id: string
  label: string
  disabled?: boolean
}

interface ActionState {
  screen: 'world' | 'tavern' | 'battle' | 'practice' | 'spellbook'
  question: boolean
  notice: string
  noticeRevision: number
  motion: boolean
  actions: CanvasAction[]
  menuTitle: string
}

export default class Actions extends Phaser.Scene {
  private drawn?: Phaser.GameObjects.Group
  private noticeKey = ''
  private noticeLabel?: Phaser.GameObjects.Text
  private noticeTimer?: Phaser.Time.TimerEvent

  constructor() { super('Actions') }

  create() {
    this.drawn = this.add.group()
  }

  show({ screen, question, notice, motion, actions, menuTitle, noticeRevision }: ActionState) {
    if (!this.drawn) return
    this.drawn.clear(true, true)
    this.showNotice(screen, question ? '' : notice, motion, noticeRevision)
    if (screen === 'spellbook') return
    if (screen === 'tavern') {
      if (!actions.length) return
      const top = actions.length > 2 ? 281 : 318
      this.drawn.add(this.add.rectangle(98, top, 572, 412 - top, 0x2a211d, .97).setOrigin(0)
        .setStrokeStyle(2, 0xa68158))
      this.text(384, top + 16, menuTitle, 18, '#ffdda2')
      actions.forEach((action, i) => this.button(action, i % 2 ? 526 : 242,
        top + 49 + Math.floor(i / 2) * 41, 267, 37, 17))
      return
    }

    if (question) {
      for (const action of actions) this.button(action, 659, 397, 210, 34, 19)
    } else {
      actions.forEach((action, i) => this.button(action, 622 - i * 251, 374, 235, 57, 22))
    }
  }

  private showNotice(screen: ActionState['screen'], notice: string, motion: boolean, revision: number) {
    const key = notice ? `${screen}:${revision}:${notice}` : ''
    if (key === this.noticeKey) return
    this.noticeKey = key
    this.noticeTimer?.remove()
    if (this.noticeLabel) {
      this.tweens.killTweensOf(this.noticeLabel)
      this.noticeLabel.destroy()
      this.noticeLabel = undefined
    }
    if (!notice) return

    const y = screen === 'tavern' ? 247 : 166
    const label = this.add.text(viewWidth / 2, y, notice, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: screen === 'tavern' ? 22 : 24,
      color: '#f4ecd8',
      align: 'center',
      stroke: '#172322',
      strokeThickness: 5,
      wordWrap: { width: 650, useAdvancedWrap: true },
    }).setOrigin(.5).setDepth(2)
    if (screen === 'world') label.setY(100 + label.height / 2)
    this.noticeLabel = label
    const hide = () => {
      label.destroy()
      this.noticeLabel = undefined
      this.noticeTimer = undefined
    }
    if (motion) {
      this.tweens.add({ targets: label, y: label.y - 36, alpha: 0, delay: 650, duration: 1650, onComplete: hide })
    } else {
      this.noticeTimer = this.time.delayedCall(2300, hide)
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
