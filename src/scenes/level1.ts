import Phaser from 'phaser'
import { enemies, mapColumns, mapRows, routeTo, spawn, tavern, walkable } from '../game/world'
import type { Point } from '../game/world'
import { hudHeight } from './hud'
import { preloadSounds } from './audio'
import { lodge, paintWorld, preloadArt, tileSize, viewHeight, viewWidth } from './art'
import { character, prepareSprites, preloadSprites, setIdle } from './sprites'

const center = (coordinate: number) => coordinate * tileSize + tileSize / 2

export default class Level1 extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Sprite
  private position: Point = { ...spawn }
  private path: Point[] = []
  private actors = new Map<string, Phaser.GameObjects.Sprite>()
  private labels = new Map<string, Phaser.GameObjects.Text>()
  private tavernLabel!: Phaser.GameObjects.Text
  private defeated: string[] = []
  private blocked = false
  private motion = true
  private walkTimer?: Phaser.Time.TimerEvent

  constructor() { super('Level1') }
  preload() {
    preloadArt(this)
    preloadSprites(this)
    preloadSounds(this)
  }

  create() {
    this.actors.clear()
    this.labels.clear()
    this.path = []
    prepareSprites(this)
    paintWorld(this)
    const width = mapColumns * tileSize
    const height = mapRows * tileSize
    this.add.rectangle(width / 2, height / 2, width, height, 0x18202d, .16)
    lodge(this, center(tavern.x), center(tavern.y))
    this.tavernLabel = this.label('Таверна', tavern, '#ffe4a8', 42)
    for (const enemy of enemies) {
      this.actors.set(enemy.id, character(this, enemy.id, center(enemy.x), center(enemy.y), this.motion))
      this.labels.set(enemy.id, this.label(enemy.name, enemy, '#edf1d7', 29))
    }
    this.hero = character(this, 'hero', center(this.position.x), center(this.position.y), this.motion).setDepth(2)
    const camera = this.cameras.main
    const lerp = this.motion ? .2 : 1
    camera.setBounds(0, -hudHeight, width, height + hudHeight)
    camera.startFollow(this.hero, true, lerp, lerp)
    camera.setDeadzone(viewWidth - tileSize * 6, viewHeight - hudHeight - tileSize * 4)
    this.sync(this.defeated)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.blocked || pointer.y < hudHeight) return
      const { x, y } = camera.getWorldPoint(pointer.x, pointer.y)
      const activeEnemies = enemies.filter(enemy => !this.defeated.includes(enemy.id))
      const enemy = activeEnemies.find(actor => this.labels.get(actor.id)?.getBounds().contains(x, y))
      const destination = enemy ?? (this.tavernLabel.getBounds().contains(x, y) ? tavern :
        { x: Math.floor(x / tileSize), y: Math.floor(y / tileSize) })
      this.path = routeTo(this.position, destination, [tavern, ...activeEnemies])
    })
    this.time.addEvent({ delay: 105, loop: true, callback: () => this.followTarget() })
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
      const lerp = motion ? .2 : 1
      this.cameras.main.setLerp(lerp, lerp)
    }
    for (const actor of this.actors.values()) setIdle(actor, motion)
  }

  lock(blocked: boolean) {
    this.blocked = blocked
    this.path = []
  }

  relocate(point: Point) {
    this.position = { ...point }
    this.path = []
    if (this.hero) {
      this.hero.setPosition(center(point.x), center(point.y))
      this.cameras.main.centerOn(this.hero.x, this.hero.y)
    }
  }

  move(dx: number, dy: number) {
    if (this.blocked) return
    this.path = []
    this.step(dx, dy)
  }

  private followTarget() {
    if (this.blocked) return
    const next = this.path.shift()
    if (next) this.step(next.x - this.position.x, next.y - this.position.y)
  }

  private step(dx: number, dy: number) {
    const x = this.position.x + dx
    const y = this.position.y + dy
    if (!walkable({ x, y })) return
    const actor = enemies.find(enemy => enemy.x === x && enemy.y === y && !this.defeated.includes(enemy.id))
    if (actor || (x === tavern.x && y === tavern.y)) {
      this.path = []
      this.game.events.emit('encounter', actor)
      return
    }
    if (x === this.position.x && y === this.position.y) return
    if (dx) this.hero.setFlipX(dx < 0)
    this.position = { x, y }
    this.hero.setPosition(center(x), center(y))
    if (this.motion) {
      this.hero.play('hero-walk', true)
      this.walkTimer?.remove()
      this.walkTimer = this.time.delayedCall(155, () => setIdle(this.hero, this.motion))
    }
  }
}
