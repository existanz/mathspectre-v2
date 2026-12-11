import Phaser from 'phaser'
import { canStep, enemies, mapColumns, mapRows, routeTo, spawn, tavern } from '../game/world'
import type { Point } from '../game/world'
import { hudHeight } from './hud'
import { preloadSounds } from './audio'
import { lodge, paintWorld, preloadArt, tileSize } from './art'
import { prepareSprites, preloadSprites, setIdle, enemy, hero, enemies1 } from './sprites'

const cameraFollowLerp = .12
const center = (coordinate: number) => coordinate * tileSize + tileSize / 2

export default class Level1 extends Phaser.Scene {
  readonly enemySheet = enemies1
  private hero!: Phaser.GameObjects.Sprite
  private position: Point = { ...spawn }
  private path: Point[] = []
  private actors = new Map<string, Phaser.GameObjects.Sprite>()
  private labels = new Map<string, Phaser.GameObjects.Text>()
  private tavernLabel!: Phaser.GameObjects.Text
  private defeated: string[] = []
  private blocked = false
  private motion = true
  private direction = { x: 0, y: 0 }
  private queued?: Point
  private stepping?: { target: Point; elapsed: number; duration: number }

  constructor() { super('Level1') }
  preload() {
    preloadArt(this)
    preloadSprites(this, this.enemySheet)
    preloadSounds(this)
  }

  create() {
    this.actors.clear()
    this.labels.clear()
    this.path = []
    prepareSprites(this, this.enemySheet)
    paintWorld(this)
    const width = mapColumns * tileSize
    const height = mapRows * tileSize
    this.add.rectangle(width / 2, height / 2, width, height, 0x18202d, .16)
    lodge(this, center(tavern.x), center(tavern.y))
    this.tavernLabel = this.label('Таверна', tavern, '#ffe4a8', 42)
    for (const nmy of enemies) {
      this.actors.set(nmy.id, enemy(this, this.enemySheet, nmy.id, center(nmy.x), center(nmy.y), this.motion))
      this.labels.set(nmy.id, this.label(nmy.name, nmy, '#edf1d7', 29))
    }
    this.hero = hero(this, center(this.position.x), center(this.position.y), this.motion).setDepth(2)
    const camera = this.cameras.main
    const lerp = this.motion ? cameraFollowLerp : 1
    camera.setBounds(0, -hudHeight, width, height + hudHeight)
    camera.startFollow(this.hero, true, lerp, lerp)
    camera.setDeadzone(tileSize * 8, tileSize * 4)
    this.sync(this.defeated)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.blocked) return
      const { x, y } = camera.getWorldPoint(pointer.x, pointer.y)
      const activeEnemies = enemies.filter(enemy => !this.defeated.includes(enemy.id))
      const enemy = activeEnemies.find(actor => this.labels.get(actor.id)?.getBounds().contains(x, y))
      const destination = enemy ?? (this.tavernLabel.getBounds().contains(x, y) ? tavern :
        { x: Math.floor(x / tileSize), y: Math.floor(y / tileSize) })
      this.queued = undefined
      this.path = routeTo(this.stepping?.target ?? this.position, destination, [tavern, ...activeEnemies])
    })
  }

  private label(name: string, point: Point, color: string, offset: number) {
    return this.add.text(center(point.x), center(point.y) - offset, name, {
      fontFamily: 'system-ui', fontSize: '13px', color, backgroundColor: '#1b2527', padding: { x: 5, y: 2 },
    }).setOrigin(.5).setDepth(1)
  }

  sync(defeated: string[]) {
    this.defeated = defeated
    for (const [id, actor] of this.actors) {
      actor.setVisible(!defeated.includes(id))
      this.labels.get(id)?.setVisible(!defeated.includes(id))
    }
  }

  setMotion(motion: boolean) {
    this.motion = motion
    if (this.hero) {
      setIdle(this.hero, motion)
      const lerp = motion ? cameraFollowLerp : 1
      this.cameras.main.setLerp(lerp, lerp)
    }
    for (const actor of this.actors.values()) setIdle(actor, motion)
  }

  lock(blocked: boolean) {
    this.blocked = blocked
    this.path = []
    this.queued = undefined
    this.direction = { x: 0, y: 0 }
  }

  relocate(point: Point) {
    this.position = { ...point }
    this.path = []
    this.stepping = undefined
    this.queued = undefined
    if (this.hero) {
      this.hero.setPosition(center(point.x), center(point.y))
      this.cameras.main.centerOn(this.hero.x, this.hero.y)
    }
  }

  move(dx: number, dy: number) {
    if (this.blocked) return
    this.path = []
    this.queued = { x: dx, y: dy }
  }

  setDirection(x: number, y: number) {
    this.direction = this.blocked ? { x: 0, y: 0 } : { x, y }
    if (x || y) {
      this.path = []
      this.queued = this.stepping ? undefined : this.direction
    }
  }

  update(_time: number, delta: number) {
    if (this.blocked) return
    let remaining = Math.min(delta, 50)
    while (remaining > 0) {
      if (!this.stepping) {
        this.startNextStep()
        if (!this.stepping) {
          if (this.hero.anims.currentAnim?.key === 'hero-walk') setIdle(this.hero, this.motion)
          return
        }
      }

      const step = this.stepping
      const elapsed = Math.min(remaining, step.duration - step.elapsed)
      step.elapsed += elapsed
      remaining -= elapsed
      const progress = step.elapsed / step.duration
      this.hero.setPosition(
        Phaser.Math.Linear(center(this.position.x), center(step.target.x), progress),
        Phaser.Math.Linear(center(this.position.y), center(step.target.y), progress),
      )
      if (step.elapsed < step.duration) return
      this.position = step.target
      this.stepping = undefined
    }
  }

  private startNextStep() {
    const direction = this.queued ?? this.direction
    this.queued = undefined
    if (direction.x || direction.y) {
      const { x, y } = this.position
      const target = { x: x + direction.x, y: y + direction.y }
      if (this.beginStep(target)) return
      if (direction.x && direction.y) {
        this.beginStep({ x: target.x, y }) || this.beginStep({ x, y: target.y })
      }
      return
    }

    const next = this.path.shift()
    if (next && !this.beginStep(next)) this.path = []
  }

  private beginStep(target: Point) {
    if (!canStep(this.position, target)) return false
    const actor = enemies.find(enemy => enemy.x === target.x && enemy.y === target.y && !this.defeated.includes(enemy.id))
    if (actor || (target.x === tavern.x && target.y === tavern.y)) {
      this.path = []
      this.game.events.emit('encounter', actor)
      return true
    }

    const dx = target.x - this.position.x
    const dy = target.y - this.position.y
    if (dx) this.hero.setFlipX(dx < 0)
    this.stepping = { target, elapsed: 0, duration: 105 * Math.hypot(dx, dy) }
    if (this.motion) this.hero.play('hero-walk', true)
    return true
  }
}
