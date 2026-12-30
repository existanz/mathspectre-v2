import Phaser from 'phaser'
import { puzzles, puzzleSize } from '../game/puzzle'
import type { PuzzleDefinition, PuzzlePiece, PuzzleProgress } from '../game/puzzle'
import type { Point, WorldId } from '../game/world'
import { viewHeight, viewWidth } from './art'

const board = { x: 26, y: 98, ...puzzleSize }
const ice = 0x688b9b
const gold = 0xf3cb88

interface PuzzleStart {
  biome: WorldId
  progress: PuzzleProgress
  motion: boolean
}

interface PieceView {
  id: string
  shape: Phaser.Geom.Polygon
  tile: Phaser.GameObjects.Rectangle
  trayImage: Phaser.GameObjects.Image
  boardImage: Phaser.GameObjects.Image
}

export default class Puzzle extends Phaser.Scene {
  private biome: WorldId = 'winter'
  private parts: PieceView[] = []
  private picture?: Phaser.GameObjects.Image
  private guides!: Phaser.GameObjects.Graphics
  private effect?: Phaser.GameObjects.Graphics
  private celebration?: Phaser.Tweens.Tween
  private count?: Phaser.GameObjects.Text
  private status?: Phaser.GameObjects.Text

  constructor() { super('Puzzle') }

  init({ biome }: PuzzleStart) {
    this.biome = biome
  }

  preload() {
    const puzzle = puzzles[this.biome]
    if (puzzle && !this.textures.exists(this.artKey)) this.load.image(this.artKey, puzzle.artwork)
  }

  create({ progress, motion }: PuzzleStart) {
    const puzzle = puzzles[this.biome]
    if (!puzzle) return
    this.input.dragDistanceThreshold = 6
    this.add.rectangle(0, 0, viewWidth, viewHeight, 0x18272e).setOrigin(0)
    this.add.rectangle(board.x - 6, board.y - 6, board.width + 12, board.height + 12, 0x111c21)
      .setOrigin(0).setStrokeStyle(2, ice)
    this.add.rectangle(board.x, board.y, board.width, board.height, 0x253c47).setOrigin(0)
    this.text(board.x, 70, puzzle.title, 25).setOrigin(0, .5).setFontFamily('Georgia, serif')
    this.count = this.text(742, 70, '', 17).setOrigin(1, .5)
    this.status = this.text(board.x, 399, '', 15).setOrigin(0, .5)

    this.guides = this.add.graphics().lineStyle(2, ice, .9)
    for (const piece of puzzle.pieces) {
      this.guides.strokePoints(piece.outline.map(({ x, y }) => new Phaser.Math.Vector2(board.x + x, board.y + y)), true)
    }

    this.parts = puzzle.pieces.map((piece, index) => this.drawPiece(piece, index, puzzle.pieces.length))
    this.picture = this.add.image(board.x, board.y, this.artKey)
      .setOrigin(0).setDisplaySize(board.width, board.height).setVisible(false)
    this.add.zone(board.x, board.y, board.width, board.height).setOrigin(0).setInteractive()
      .on('pointerdown', (pointer: Phaser.Input.Pointer) => this.chooseSlot(pointer))
    this.backButton()
    this.updatePuzzle(progress, undefined, '', motion)
    this.events.once('shutdown', () => {
      this.parts = []
      this.picture = undefined
      this.count = undefined
      this.status = undefined
      this.effect = undefined
      this.celebration = undefined
    })
  }

  updatePuzzle({ found, placed }: PuzzleProgress, selected?: string, message = '', motion = false) {
    if (!this.picture) return
    const complete = placed.length === this.parts.length
    const celebration = puzzles[this.biome]?.celebration
    const celebrate = complete && !this.picture.visible && motion && !!celebration
    this.picture.setVisible(complete)
    if (!motion && this.celebration) this.finishCelebration()
    this.guides.setVisible(!complete || celebrate || !!this.celebration)
    this.count?.setText(`Найдено ${found.length} из ${this.parts.length}`)
    this.status?.setText(message || (complete ? 'Картина собрана!' : !found.length
      ? 'Побеждай противников, чтобы найти детали.'
      : selected ? 'Выбери место для детали.' : 'Перетащи деталь или выбери её нажатием.'))

    for (const { id, tile, trayImage, boardImage } of this.parts) {
      const onBoard = placed.includes(id)
      const available = found.includes(id) && !onBoard
      const highlighted = selected === id
      tile.setStrokeStyle(highlighted ? 2 : 1, highlighted ? gold : ice, available ? 1 : .35)
      tile.setFillStyle(highlighted ? 0x3c5459 : 0x243941, available ? 1 : .45)
      if (available && !tile.input?.enabled) tile.setInteractive({ useHandCursor: true })
      if (!available && tile.input?.enabled) tile.disableInteractive()
      trayImage.setVisible(available)
      boardImage.setVisible(onBoard && !complete)
    }
    if (celebrate) this.playCelebration(celebration)
  }

  private playCelebration(style: NonNullable<PuzzleDefinition['celebration']>) {
    const effect = this.add.graphics().setDepth(3)
    this.effect = effect
    this.guides.setDepth(2)
    const draw = style === 'snowball' ? this.snowball(effect) : {
      campfire: this.drawSparks,
      ripples: this.drawRipples,
      surf: this.drawSurf,
      kite: this.drawKiteTail,
      crystals: this.drawCrystalGlints,
      lanterns: this.drawLanterns,
    }[style].bind(this, effect)
    this.celebration = this.tweens.addCounter({
      from: 0, to: 1, duration: 2000,
      onUpdate: tween => {
        const progress = tween.getValue() ?? 0
        this.guides.setAlpha(Math.max(0, 1 - progress / .23))
        effect.clear()
        draw(progress)
      },
      onComplete: () => {
        this.celebration = undefined
        this.finishCelebration()
      },
    })
  }

  private snowball(effect: Phaser.GameObjects.Graphics) {
    const start = new Phaser.Math.Vector2(board.x + 328, board.y + 75)
    const control = new Phaser.Math.Vector2(board.x + 245, board.y + 4)
    const landing = new Phaser.Math.Vector2(board.x + 136, board.y + 183)
    const arc = new Phaser.Curves.QuadraticBezier(start, control, landing)
    const launch = .12
    const impact = .63
    return (progress: number) => {
      if (progress < launch) return
      if (progress < impact) {
        const { x, y } = arc.getPoint((progress - launch) / (impact - launch))
        effect.fillStyle(0x9ac9df).fillCircle(x, y, 7)
        effect.fillStyle(0xf4fcff).fillCircle(x - 1, y - 1, 5.5)
        effect.fillStyle(0xffffff).fillCircle(x - 2.5, y - 3, 1.8)
        return
      }

      const dust = (progress - impact) / (1 - impact)
      const spread = 1 - (1 - dust) ** 2
      for (let i = 0; i < 13; i++) {
        const angle = i * (2 * Math.PI / 13)
        const distance = (16 + (i % 4) * 7) * spread
        const x = landing.x + Math.cos(angle) * distance
        const y = landing.y + Math.sin(angle) * distance * .72 + 9 * dust ** 2
        const size = (1.7 + (i % 3)) * (1 - .55 * dust)
        effect.fillStyle(i % 3 === 0 ? 0xb5e7f8 : 0xf6fdff, (1 - dust) * .9).fillCircle(x, y, size)
      }
    }
  }

  private drawSparks(effect: Phaser.GameObjects.Graphics, progress: number) {
    for (let i = 0; i < 15; i++) {
      const rise = (progress - .1 - i * .013) / .7
      if (rise < 0 || rise >= 1) continue
      const x = board.x + 208 + (i % 5 - 2) * (4 + 8 * rise) + Math.sin(i + rise * 5) * 4
      const y = board.y + 166 - (45 + (i % 6) * 8) * rise
      const opacity = Math.min(1, rise * 9) * (1 - rise)
      effect.fillStyle(i % 3 === 0 ? 0xffe6a1 : 0xf6a95c, opacity).fillCircle(x, y, (1.3 + i % 3 * .55) * (1 - .5 * rise))
    }
  }

  private drawRipples(effect: Phaser.GameObjects.Graphics, progress: number) {
    const x = board.x + 207
    const y = board.y + 232
    for (let i = 0; i < 4; i++) {
      const age = (progress - .1 - i * .12) / .55
      if (age <= 0 || age >= 1) continue
      const width = 12 + 96 * (1 - (1 - age) ** 2)
      const opacity = Math.min(1, age * 8) * (1 - age)
      effect.lineStyle(2 - age, i % 2 === 0 ? 0xcdfcf4 : 0x8fe7e5, opacity)
        .strokeEllipse(x, y, width, width * .32)
    }
  }

  private drawSurf(effect: Phaser.GameObjects.Graphics, progress: number) {
    for (let i = 0; i < 19; i++) {
      const age = (progress - .1 - i * .013) / .64
      if (age <= 0 || age >= 1) continue
      const x = board.x + 267 + (i % 5 - 2) * 7 + (46 + i % 4 * 13) * age
      const y = board.y + 173 + (i % 4 - 1) * 5 - Math.sin(Math.PI * age) * (12 + i % 6 * 5)
      const opacity = Math.min(1, age * 10) * (1 - age)
      effect.fillStyle(i % 3 === 0 ? 0xb5f2ee : 0xf2fcff, opacity)
        .fillCircle(x, y, (1.5 + i % 3 * .55) * (1 - age * .43))
    }
  }

  private drawKiteTail(effect: Phaser.GameObjects.Graphics, progress: number) {
    const x = board.x + 205, y = board.y + 74
    const opacity = Math.sin(Math.PI * progress)
    for (let ribbon = 0; ribbon < 2; ribbon++) {
      effect.lineStyle(2 - ribbon * .5, ribbon === 0 ? 0xffc165 : 0xff8a59, opacity)
      effect.beginPath().moveTo(x, y)
      for (let point = 1; point <= 13; point++) {
        const distance = point / 13
        const bend = Math.sin(distance * 5.2 - progress * 10 + ribbon * 1.3) * 12 * distance
        effect.lineTo(x + distance * (30 + ribbon * 8) + bend, y + distance * (34 - ribbon * 4))
      }
      effect.strokePath()
    }
  }

  private drawCrystalGlints(effect: Phaser.GameObjects.Graphics, progress: number) {
    const crystals = [{ x: 35, y: 70 }, { x: 393, y: 104 }, { x: 25, y: 236 }, { x: 200, y: 254 }]
    for (const [i, crystal] of crystals.entries()) {
      const age = (progress - .07 - i * .13) / .46
      if (age <= 0 || age >= 1) continue
      const glow = Math.sin(Math.PI * age)
      const radius = 3 + 9 * glow
      const x = board.x + crystal.x, y = board.y + crystal.y
      effect.lineStyle(1.7, i % 2 === 0 ? 0xd3ffff : 0xeddbff, glow * .85)
        .lineBetween(x - radius, y, x + radius, y)
        .lineBetween(x, y - radius, x, y + radius)
      effect.fillStyle(0xffffff, glow * .92).fillCircle(x, y, 1.5 + glow * 2)
    }
  }

  private drawLanterns(effect: Phaser.GameObjects.Graphics, progress: number) {
    const lanterns = [{ x: 70, y: 228 }, { x: 156, y: 233 }, { x: 255, y: 234 }, { x: 368, y: 228 }]
    for (const [i, lantern] of lanterns.entries()) {
      const rise = (progress - .08 - i * .095) / .63
      if (rise <= 0 || rise >= 1) continue
      const x = board.x + lantern.x + Math.sin(i + rise * 3) * 8
      const y = board.y + lantern.y - (87 + i * 8) * rise
      const opacity = Math.min(1, rise * 7, (1 - rise) * 3)
      const width = 8 - rise * 2
      effect.fillStyle(0xff9f40, opacity * .24).fillCircle(x, y, width)
      effect.fillStyle(0xe86b32, opacity).fillRoundedRect(x - width / 2, y - 5, width, 10, 2)
      effect.fillStyle(0xffcf72, opacity).fillRect(x - 1.5, y - 3, 3, 7)
      effect.fillStyle(0xfff0ac, opacity).fillRect(x - 1.5, y + 4, 3, 2)
    }
  }

  private finishCelebration() {
    this.celebration?.stop()
    this.celebration = undefined
    this.effect?.destroy()
    this.effect = undefined
    this.guides.setVisible(false)
  }

  private get artKey() { return `puzzle-${this.biome}` }

  private drawPiece(piece: PuzzlePiece, index: number, total: number): PieceView {
    const { enemyId, outline } = piece
    const left = Math.floor(Math.min(...outline.map(point => point.x)))
    const top = Math.floor(Math.min(...outline.map(point => point.y)))
    const width = Math.ceil(Math.max(...outline.map(point => point.x))) - left
    const height = Math.ceil(Math.max(...outline.map(point => point.y))) - top
    const key = `${this.artKey}-${enemyId}`
    if (!this.textures.exists(key)) {
      const texture = this.textures.createCanvas(key, width, height)!
      const context = texture.getContext()
      context.imageSmoothingEnabled = false
      context.beginPath()
      context.moveTo(outline[0].x - left, outline[0].y - top)
      for (const point of outline.slice(1)) context.lineTo(point.x - left, point.y - top)
      context.closePath()
      context.clip()
      const image = this.textures.get(this.artKey).getSourceImage() as HTMLImageElement
      context.drawImage(image, -left, -top, board.width, board.height)
      texture.refresh()
    }

    const columns = total > 12 ? 5 : total > 6 ? 3 : 2
    const row = Math.floor(index / columns)
    const rowSize = Math.min(columns, total - row * columns)
    const columnWidth = 254 / columns
    const rowHeight = Math.min(81, 251 / Math.ceil(total / columns))
    const x = 611 + (index % columns - (rowSize - 1) / 2) * columnWidth
    const y = board.y + 7 + (row + .5) * rowHeight - 5.5
    const tile = this.add.rectangle(x, y, columnWidth - 10, rowHeight - 11, 0x243941).setInteractive({ useHandCursor: true })
    const previewWidth = columnWidth - (columns === 5 ? 16 : 24)
    const previewHeight = rowHeight - (columns === 5 ? 17 : 22)
    const trayImage = this.add.image(x, y, key).setScale(Math.min(previewWidth / width, previewHeight / height))
    const boardImage = this.add.image(board.x + left, board.y + top, key).setOrigin(0)
    const shape = new Phaser.Geom.Polygon(outline.map(({ x, y }) => ({ x: board.x + x, y: board.y + y })))

    let dragged: Phaser.GameObjects.Image | undefined
    this.input.setDraggable(tile)
    tile.on('pointerdown', () => this.game.events.emit('canvas-action', `puzzle-select:${enemyId}`))
    tile.on('dragstart', (pointer: Phaser.Input.Pointer) => {
      dragged = this.add.image(pointer.x, pointer.y, key).setDepth(4).setAlpha(.86)
    })
    tile.on('drag', (pointer: Phaser.Input.Pointer) => { dragged?.setPosition(pointer.x, pointer.y) })
    tile.on('dragend', (pointer: Phaser.Input.Pointer) => {
      if (!dragged) return
      dragged.destroy()
      dragged = undefined
      this.chooseSlot(pointer)
    })
    return { id: enemyId, shape, tile, trayImage, boardImage }
  }

  private chooseSlot({ x, y }: Point) {
    const slot = this.parts.find(part => part.shape.contains(x, y))
    if (slot) this.game.events.emit('canvas-action', `puzzle-slot:${slot.id}`)
  }

  private backButton() {
    const button = this.add.rectangle(611, 381, 190, 33, 0x233640).setStrokeStyle(1, ice)
      .setInteractive({ useHandCursor: true })
    this.text(611, 381, 'Вернуться в игру', 16).setOrigin(.5)
    button.on('pointerover', () => button.setFillStyle(0x3c5459))
    button.on('pointerout', () => button.setFillStyle(0x233640))
    button.on('pointerdown', () => this.game.events.emit('canvas-action', 'leave'))
  }

  private text(x: number, y: number, value: string, fontSize: number) {
    return this.add.text(x, y, value, { fontFamily: 'system-ui, sans-serif', fontSize, color: '#edf2ee' })
  }
}
