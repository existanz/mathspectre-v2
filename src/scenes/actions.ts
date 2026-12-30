import Phaser from 'phaser'
import inventoryUrl from '../assets/common/tavern/inventory.png'
import roomKeyUrl from '../assets/common/tavern/room-key.png'
import coinsUrl from '../assets/common/tavern/inventory-coins.png'
import potionUrl from '../assets/common/tavern/inventory-potion.png'
import { viewHeight, viewWidth } from './art'

const inventoryItemTextures = { coin: 'tavern-inventory-coins', potion: 'tavern-inventory-potion', key: 'tavern-room-key' }

export const inventoryFrame = { x: 384, y: 345, width: 528, height: 134 }

export interface CanvasAction {
  id: string
  label: string
  disabled?: boolean
}

interface InventorySlot {
  item: 'coin' | 'potion' | 'key'
  amount: number | '∞'
  price?: number
  action?: CanvasAction
}

interface InventorySide {
  title: string
  slots: InventorySlot[]
}

export interface TavernInventory {
  player: InventorySide
  other: InventorySide
}

interface ActionState {
  screen: 'world' | 'tavern' | 'battle' | 'practice' | 'spellbook' | 'worldmap' | 'puzzle'
  question: boolean
  notice: string
  noticeRevision: number
  motion: boolean
  actions: CanvasAction[]
  inventory?: TavernInventory
}

export default class Actions extends Phaser.Scene {
  private drawn?: Phaser.GameObjects.Group
  private noticeKey = ''
  private noticeLabel?: Phaser.GameObjects.Text
  private noticeTimer?: Phaser.Time.TimerEvent

  constructor() { super('Actions') }

  preload() {
    this.load.image('tavern-inventory', inventoryUrl)
    this.load.image(inventoryItemTextures.key, roomKeyUrl)
    this.load.image(inventoryItemTextures.coin, coinsUrl)
    this.load.image(inventoryItemTextures.potion, potionUrl)
  }

  create() {
    this.drawn = this.add.group()
  }

  show({ screen, question, notice, motion, actions, inventory, noticeRevision }: ActionState) {
    if (!this.drawn) return
    this.drawn.clear(true, true)
    this.showNotice(screen, question ? '' : notice, motion, noticeRevision)
    if (screen === 'spellbook' || screen === 'worldmap' || screen === 'puzzle') return
    if (screen === 'tavern') {
      if (inventory) this.showInventory(inventory)
      return
    }

    if (question) {
      for (const action of actions) this.button(action, 659, 397, 210, 34, 19)
    } else {
      actions.forEach((action, i) => this.button(action, 622 - i * 251, 374, 235, 57, 22))
    }
  }

  private showInventory({ player, other }: TavernInventory) {
    this.drawn?.add(this.add.rectangle(viewWidth / 2, viewHeight / 2, viewWidth, viewHeight, 0x110e10, .18))

    const { x, y, width, height } = inventoryFrame
    this.drawn?.add(this.add.image(x, y, 'tavern-inventory').setDisplaySize(width, height).setInteractive())

    this.inventorySide(player, 253)
    this.inventorySide(other, 515)
  }

  private inventorySide(side: InventorySide, x: number) {
    this.text(x, 302, side.title, 20, '#ffdda2').setFontFamily('Georgia, serif')
    const y = 362
    side.slots.forEach((slot, i) => {
      const center = x + (i - (side.slots.length - 1) / 2) * 70
      const tile = this.add.rectangle(center, y, 62, 65, 0x352923).setStrokeStyle(1, 0x896348)
      this.drawn?.add(tile)
      this.drawn?.add(this.add.rectangle(center, y - 28, 52, 1, 0xb28b60, .55))
      this.drawn?.add(this.add.rectangle(center, y + 28, 52, 1, 0x1b1412))
      if (!slot.amount) return

      const enabled = slot.action && !slot.action.disabled
      const iconY = y - (slot.price === undefined ? 4 : 12)
      this.drawn?.add(this.add.image(center, iconY, inventoryItemTextures[slot.item]))
      if (slot.item !== 'key') {
        this.text(center + 20, iconY + 13, String(slot.amount), 15).setStroke('#211715', 3)
      }
      if (slot.price !== undefined) {
        this.drawn?.add(this.add.rectangle(center, y + 21, 39, 17, 0x211715).setStrokeStyle(1, 0x876349))
        this.drawn?.add(this.add.image(center - 9, y + 22, inventoryItemTextures.coin).setDisplaySize(16, 16))
        this.text(center + 6, y + 22, String(slot.price), 16, enabled ? '#ffdda2' : '#c8a9a0')
      }
      if (enabled && slot.action) {
        const id = slot.action.id
        tile.setInteractive({ useHandCursor: true })
          .on('pointerover', () => tile.setFillStyle(0x684d34).setStrokeStyle(2, 0xf3cb88))
          .on('pointerout', () => tile.setFillStyle(0x352923).setStrokeStyle(1, 0x896348))
          .on('pointerdown', () => this.game.events.emit('canvas-action', id))
      }
    })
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
