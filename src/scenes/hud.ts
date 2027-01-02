import Phaser from 'phaser'
import iconsUrl from '../assets/common/hud-icons.png'
import type { Skill, Spell } from '../game/math'
import { maxHealth } from '../game/save'
import { spellIcon, spellIconFrame } from './sprites'
import { viewWidth } from './art'

interface HudState {
  hp: number
  coins: number
  potions: number
  known: Spell[]
  choosingSpell: boolean
  puzzle: { found: number; total: number; canToggle: boolean }
}

interface SpellChoice {
  container: Phaser.GameObjects.Container
  background: Phaser.GameObjects.Rectangle
  icon: Phaser.GameObjects.Image
  shortcut: Phaser.GameObjects.Text
  rank: Phaser.GameObjects.Text
}

export const hudHeight = 52
export const hudIconsKey = 'hud-icons'
export const hudIconFrames = { coin: 0, potion: 1, page: 2, expand: 3, collapse: 4, puzzle: 5 }

export function preloadHudIcons(scene: Phaser.Scene) {
  if (!scene.textures.exists(hudIconsKey)) {
    scene.load.spritesheet(hudIconsKey, iconsUrl, { frameWidth: 32, frameHeight: 32 })
  }
}

const healthWidth = 210
const spellSize = 100
const spellGap = 10
const spellLeft = 20
const hudRowY = 27
const fullscreenX = viewWidth - 30
const itemSpacing = 120
const counterOffset = 22
const itemCenters = {
  coin: fullscreenX - 4 * itemSpacing,
  potion: fullscreenX - 3 * itemSpacing,
  puzzle: fullscreenX - 2 * itemSpacing,
  page: fullscreenX - itemSpacing,
}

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
  private puzzleButton?: Phaser.GameObjects.Rectangle
  private puzzleCount?: Phaser.GameObjects.Text
  private choices = new Map<Skill, SpellChoice>()

  constructor() { super('Hud') }

  preload() {
    preloadHudIcons(this)
  }

  create() {
    this.add.rectangle(20, hudRowY, healthWidth, 32, 0x141d20, .3)
      .setOrigin(0, .5)
    this.healthFill = this.add.rectangle(20, hudRowY, healthWidth, 32).setOrigin(0, .5)
    this.createItemButton(itemCenters.potion, 'heal').setInteractive({ useHandCursor: true })
    this.createItemButton(itemCenters.page, 'spellbook').setInteractive({ useHandCursor: true })
    this.puzzleButton = this.createItemButton(itemCenters.puzzle, 'puzzle')
    this.add.image(itemCenters.coin, hudRowY, hudIconsKey, hudIconFrames.coin)
    this.add.image(itemCenters.potion, hudRowY, hudIconsKey, hudIconFrames.potion)
    this.add.image(itemCenters.puzzle, hudRowY, hudIconsKey, hudIconFrames.puzzle)
    this.add.image(itemCenters.page, hudRowY, hudIconsKey, hudIconFrames.page)
    const value = (x: number) => this.text(x, hudRowY, '', 22, '#fff3da')
      .setOrigin(0, .5).setStroke('#10191a', 5)
    this.values = [
      value(20 + healthWidth / 2).setOrigin(.5),
      value(itemCenters.coin + counterOffset),
      value(itemCenters.potion + counterOffset),
      value(itemCenters.page + counterOffset),
    ]
    this.puzzleCount = value(itemCenters.puzzle + counterOffset)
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
    const known = state?.choosingSpell ? state.known : []
    for (const spell of known) {
      if (!this.choices.has(spell.skill)) this.choices.set(spell.skill, this.spellButton(spell))
    }
    for (const [skill, { container, background, icon, shortcut, rank }] of this.choices) {
      const slot = known.findIndex(spell => spell.skill === skill)
      const spell = known[slot]
      container.setVisible(!!spell)
      background.setFillStyle(0x263936, 0)
      if (!spell) {
        background.disableInteractive()
        continue
      }
      container.setX(spellLeft + spellSize / 2 + slot * (spellSize + spellGap))
      background.setInteractive({ useHandCursor: true })
      icon.setFrame(spellIconFrame(spell))
      shortcut.setText(String(slot + 1))
      rank.setVisible(spell.rank === 2)
    }
    if (!state) return
    const labels = [String(state.hp), String(state.coins), String(state.potions), String(state.known.length)]
    this.values.forEach((value, i) => value.setText(labels[i]))
    const { found, total, canToggle } = state.puzzle
    this.puzzleCount?.setText(`${found}/${total}`)
    const puzzleButton = this.puzzleButton
    if (puzzleButton && canToggle && !puzzleButton.input?.enabled) puzzleButton.setInteractive({ useHandCursor: true })
    if (puzzleButton?.input?.enabled && !canToggle) puzzleButton.disableInteractive().setFillStyle(0x263936, 0)
    const ratio = Phaser.Math.Clamp(state.hp / maxHealth, 0, 1)
    this.healthFill.setDisplaySize(healthWidth * ratio, 32).setFillStyle(healthColor(ratio), .82)
  }

  private createItemButton(iconX: number, action: 'heal' | 'puzzle' | 'spellbook') {
    const button = this.add.rectangle(iconX + 33, hudRowY, 102, 44, 0x263936, 0)
    button.on('pointerover', () => button.setFillStyle(0x466763, .22))
    button.on('pointerout', () => button.setFillStyle(0x263936, 0))
    button.on('pointerdown', () => this.game.events.emit('canvas-action', action))
    return button
  }

  private createFullscreenButton() {
    const button = this.add.rectangle(fullscreenX, hudRowY, 44, 44, 0x263936, 0)
      .setInteractive({ useHandCursor: true })
    const icon = this.add.image(fullscreenX, hudRowY, hudIconsKey, hudIconFrames.expand)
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

  private spellButton(spell: Spell): SpellChoice {
    const y = hudHeight + 8 + spellSize / 2
    const background = this.add.rectangle(0, 0, spellSize, spellSize, 0x263936, 0)
      .setStrokeStyle(2, 0xc3ac77)
    const icon = spellIcon(this, spell, 0, -3).setScale(2.5)
    const shortcut = this.text(34, -34, '', 18, '#ffdfac').setOrigin(.5).setStroke('#10191a', 3)
    const rank = this.text(-41, 39, 'ур. 2', 14, '#bce9e3').setOrigin(0, .5).setStroke('#10191a', 3)
    background.on('pointerover', () => background.setFillStyle(0x3e5852, .22))
    background.on('pointerout', () => background.setFillStyle(0x263936, 0))
    background.on('pointerdown', () => this.game.events.emit('spell-selected', spell.skill))
    const container = this.add.container(0, y, [background, icon, shortcut, rank]).setVisible(false)
    return { container, background, icon, shortcut, rank }
  }

  private text(x: number, y: number, value: string, size: number, color: string) {
    return this.add.text(x, y, value, { fontFamily: 'system-ui, sans-serif', fontSize: size, color })
  }
}
