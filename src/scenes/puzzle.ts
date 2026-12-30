import Phaser from 'phaser'
import { puzzles, puzzleSize } from '../game/puzzle'
import type { PuzzlePiece, PuzzleProgress } from '../game/puzzle'
import type { Point, WorldId } from '../game/world'
import { viewHeight, viewWidth } from './art'

const board = { x: 26, y: 98, ...puzzleSize }
const ice = 0x688b9b
const gold = 0xf3cb88

interface PuzzleStart {
  biome: WorldId
  progress: PuzzleProgress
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

  create({ progress }: PuzzleStart) {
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
      .setOrigin(0).setDisplaySize(board.width, board.height)
    this.add.zone(board.x, board.y, board.width, board.height).setOrigin(0).setInteractive()
      .on('pointerdown', (pointer: Phaser.Input.Pointer) => this.chooseSlot(pointer))
    this.backButton()
    this.updatePuzzle(progress)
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
    const celebrate = complete && !this.picture.visible && motion && this.biome === 'winter'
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
    if (celebrate) this.playSnowball()
  }

  private playSnowball() {
    const start = new Phaser.Math.Vector2(board.x + 328, board.y + 75)
    const control = new Phaser.Math.Vector2(board.x + 245, board.y + 4)
    const landing = new Phaser.Math.Vector2(board.x + 136, board.y + 183)
    const arc = new Phaser.Curves.QuadraticBezier(start, control, landing)
    const effect = this.add.graphics().setDepth(3)
    this.effect = effect
    this.guides.setDepth(2)
    const launch = .12
    const impact = .63
    this.celebration = this.tweens.addCounter({
      from: 0, to: 1, duration: 2000,
      onUpdate: tween => {
        const progress = tween.getValue() ?? 0
        this.guides.setAlpha(Math.max(0, 1 - progress / .23))
        effect.clear()
        if (progress < launch) return
        if (progress < impact) {
          const travel = (progress - launch) / (impact - launch)
          const { x, y } = arc.getPoint(travel)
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
      },
      onComplete: () => {
        this.celebration = undefined
        this.finishCelebration()
      },
    })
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

    const row = Math.floor(index / 2)
    const rowSize = Math.min(2, total - row * 2)
    const x = 611 + (index % 2 - (rowSize - 1) / 2) * 127
    const y = 140 + row * 81
    const tile = this.add.rectangle(x, y, 117, 70, 0x243941).setInteractive({ useHandCursor: true })
    const trayImage = this.add.image(x, y, key).setScale(Math.min(103 / width, 59 / height))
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
