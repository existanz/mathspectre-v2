import Phaser from 'phaser'
import iconsUrl from '../assets/hud-icons.png'
import type { Skill } from '../game/math'
import { maxHealth } from '../game/save'
import { spellIcon } from './sprites'
import { viewWidth } from './art'

interface HudState {
  hp: number
  coins: number
  potions: number
  addition: boolean
  choosingSpell: boolean
}

export const hudHeight = 52
export const hudIconsKey = 'hud-icons'
export const hudIconFrames = { coin: 0, potion: 1, page: 2, expand: 3, collapse: 4 }
const healthWidth = 210
const spellSize = 100
const spellGap = 10
const spellLeft = 20

const { Interpolate, IntegerToColor } = Phaser.Display.Color
const lowHealth = IntegerToColor(0xdb413e)
const mediumHealth = IntegerToColor(0xe8b045)
const fullHealth = IntegerToColor(0x5ab76e)

function healthColor(ratio: number) {
  return ratio < .5
    ? Interpolate.ColorWithColor(lowHealth, mediumHealth, 1, ratio * 2).color
    : Interpolate.ColorWithColor(mediumHealth, fullHealth, 1, ratio * 2 - 1).color
}

export default class Hud extends Phaser.Scene {
  private state?: HudState
  private values: Phaser.GameObjects.Text[] = []
  private healthFill?: Phaser.GameObjects.Rectangle
  private bookButton?: Phaser.GameObjects.Rectangle
  private potionButton?: Phaser.GameObjects.Rectangle
  private choices = new Map<Skill, Phaser.GameObjects.Container>()

  constructor() { super('Hud') }

  preload() {
    if (!this.textures.exists(hudIconsKey)) {
      this.load.spritesheet(hudIconsKey, iconsUrl, { frameWidth: 32, frameHeight: 32 })
    }
  }

  create() {
    this.add.rectangle(20, 27, healthWidth, 32, 0x141d20, .3)
      .setOrigin(0, .5)
    this.healthFill = this.add.rectangle(20, 27, healthWidth, 32).setOrigin(0, .5)
    this.potionButton = this.add.rectangle(416, 5, 107, 44, 0x263936, 0).setOrigin(0)
      .setInteractive({ useHandCursor: true })
    this.potionButton.on('pointerover', () => this.potionButton?.setFillStyle(0x466763, .22))
    this.potionButton.on('pointerout', () => this.potionButton?.setFillStyle(0x263936, 0))
    this.potionButton.on('pointerdown', () => this.game.events.emit('canvas-action', 'heal'))
    this.bookButton = this.add.rectangle(566, 5, 116, 44, 0x263936, 0).setOrigin(0)
      .setInteractive({ useHandCursor: true })
    this.bookButton.on('pointerover', () => this.bookButton?.setFillStyle(0x466763, .22))
    this.bookButton.on('pointerout', () => this.bookButton?.setFillStyle(0x263936, 0))
    this.bookButton.on('pointerdown', () => this.game.events.emit('canvas-action', 'spellbook'))
    this.add.image(278, 27, hudIconsKey, hudIconFrames.coin)
    this.add.image(434, 27, hudIconsKey, hudIconFrames.potion)
    this.add.image(590, 27, hudIconsKey, hudIconFrames.page)
    const value = (x: number) => this.text(x, 27, '', 22, '#fff3da')
      .setOrigin(0, .5).setStroke('#10191a', 5)
    this.values = [value(20 + healthWidth / 2).setOrigin(.5), value(304), value(459), value(615)]
    this.createFullscreenButton()
    this.refresh()
  }

  updateHud(state: HudState) {
    this.state = state
    this.refresh()
  }

  private refresh() {
    if (!this.healthFill) return
    const state = this.state
    if (state?.choosingSpell && this.choices.size === 0) {
      this.choices.set('compare', this.spellButton('compare', 0, '1'))
      this.choices.set('add', this.spellButton('add', 1, '2'))
    }
    for (const [skill, choice] of this.choices) {
      const shown = !!state?.choosingSpell && (skill === 'compare' || state.addition)
      choice.setVisible(shown)
      const background = choice.first as Phaser.GameObjects.Rectangle
      background.setFillStyle(0x263936, 0)
      if (shown) background.setInteractive({ useHandCursor: true })
      else background.disableInteractive()
    }
    if (!state) return
    const labels = [String(state.hp), String(state.coins), String(state.potions), state.addition ? '2' : '1']
    this.values.forEach((value, i) => value.setText(labels[i]))
    const ratio = Phaser.Math.Clamp(state.hp / maxHealth, 0, 1)
    this.healthFill.setDisplaySize(healthWidth * ratio, 32).setFillStyle(healthColor(ratio), .82)
  }

  private createFullscreenButton() {
    const x = viewWidth - 30
    const y = 27
    const button = this.add.rectangle(x, y, 44, 44, 0x263936, 0)
      .setInteractive({ useHandCursor: true })
    const icon = this.add.image(x, y, hudIconsKey, hudIconFrames.expand)
    const draw = (active: boolean) => icon.setFrame(active ? hudIconFrames.collapse : hudIconFrames.expand)
    button.on('pointerover', () => button.setFillStyle(0x466763, .22))
    button.on('pointerout', () => button.setFillStyle(0x263936, 0))
    button.on('pointerup', () => this.game.events.emit('toggle-fullscreen'))
    const focus = (focused: boolean) => button.setFillStyle(0x466763, focused ? .65 : 0)
    this.game.events.on('fullscreen-state', draw)
    this.game.events.on('fullscreen-focus', focus)
    this.events.once('shutdown', () => {
      this.game.events.off('fullscreen-state', draw)
      this.game.events.off('fullscreen-focus', focus)
    })
  }

  private spellButton(skill: Skill, slot: number, shortcut: string) {
    const x = spellLeft + spellSize / 2 + slot * (spellSize + spellGap)
    const y = hudHeight + 8 + spellSize / 2
    const background = this.add.rectangle(0, 0, spellSize, spellSize, 0x263936, 0)
      .setStrokeStyle(2, 0xc3ac77)
    const icon = spellIcon(this, skill, 0, -5).setScale(2.5)
    const key = this.text(26, 19, shortcut, 21, '#ffdfac').setOrigin(.5)
    background.on('pointerover', () => background.setFillStyle(0x3e5852, .22))
    background.on('pointerout', () => background.setFillStyle(0x263936, 0))
    background.on('pointerdown', () => this.game.events.emit('spell-selected', skill))
    return this.add.container(x, y, [background, icon, key]).setVisible(false)
  }

  private text(x: number, y: number, value: string, size: number, color: string) {
    return this.add.text(x, y, value, { fontFamily: 'system-ui, sans-serif', fontSize: size, color })
  }
}
