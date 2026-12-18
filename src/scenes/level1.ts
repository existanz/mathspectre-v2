import Phaser from 'phaser'
import tavernExteriorUrl from '../assets/tavern/exterior.png'
import { showHealthChange } from './floating-number'
import { canStep, enemies, mapColumns, mapRows, routeTo, spawn, tavern, walkable } from '../game/world'
import type { Enemy, Point } from '../game/world'
import { hudHeight } from './hud'
import { preloadSounds } from './audio'
import { paintWorld, preloadArt, tileSize } from './art'
import { prepareSprites, preloadSprites, setIdle, enemy, hero, enemies1 } from './sprites'

const cameraFollowLerp = .12
const cameraUpwardLookAhead = tileSize * 2
const heroStepDuration = 145
const patrolSpeed = 44
const pursuitSpeed = 84
const sightRadius = tileSize * 3.5
const attackRadius = tileSize * 2
const retreatGrace = 3000
const center = (coordinate: number) => coordinate * tileSize + tileSize / 2

const cellAt = (x: number, y: number): Point => ({ x: Math.floor(x / tileSize), y: Math.floor(y / tileSize) })

interface Patrol {
  enemy: Enemy
  sprite: Phaser.GameObjects.Sprite
  label: Phaser.GameObjects.Text
  labelOffset: number
  route: Point[]
  leg: number
  pursuing: boolean
  returnPath: Point[]
  wait: number
}

export default class Level1 extends Phaser.Scene {
  readonly enemySheet = enemies1
  private hero!: Phaser.GameObjects.Sprite
  private position: Point = { ...spawn }
  private path: Point[] = []
  private patrols: Patrol[] = []
  private graceRemaining = 0
  private defeated: string[] = []
  private tavernLabel!: Phaser.GameObjects.Text
  private blocked = false
  private motion = true
  private direction = { x: 0, y: 0 }
  private queued?: Point
  private stepping?: { target: Point; elapsed: number; duration: number }

  constructor() { super('Level1') }
  preload() {
    preloadArt(this)
    if (!this.textures.exists('tavern-exterior')) this.load.image('tavern-exterior', tavernExteriorUrl)
    preloadSprites(this, this.enemySheet)
    preloadSounds(this)
  }

  create() {
    this.patrols = []
    this.graceRemaining = 0
    this.path = []
    prepareSprites(this, this.enemySheet)
    paintWorld(this)
    const width = mapColumns * tileSize
    const height = mapRows * tileSize
    this.add.rectangle(width / 2, height / 2, width, height, 0x18202d, .16)
    const tavernExterior = this.add.image(center(tavern.x), center(tavern.y) + 15, 'tavern-exterior')
      .setOrigin(.5, 1)
    this.tavernLabel = this.label('Таверна', tavern, '#ffe4a8', tavernExterior.displayHeight - 5)
    this.patrols = enemies.map((nmy, i) => {
      const corners = [
        { x: nmy.x + 2, y: nmy.y }, { x: nmy.x + 2, y: nmy.y + 2 },
        { x: nmy.x, y: nmy.y + 2 }, nmy,
      ]
      const route: Point[] = [nmy]
      for (const corner of corners) {
        const segment = routeTo(route[route.length - 1], corner, [tavern])
        route.push(...segment)
      }
      const sprite = enemy(this, this.enemySheet, nmy.appearance, center(nmy.x), center(nmy.y), this.motion)
      if (nmy.boss) sprite.setDisplaySize(56, 56).setOrigin(.5, .65)
      const labelOffset = nmy.boss ? 46 : 29
      return {
        enemy: nmy,
        sprite,
        label: this.label(nmy.name, nmy, '#edf1d7', labelOffset),
        labelOffset,
        route,
        leg: 0,
        pursuing: false,
        returnPath: [],
        wait: i * 275,
      }
    })
    this.hero = hero(this, center(this.position.x), center(this.position.y), this.motion)
      .setDisplaySize(44, 44).setOrigin(.5, .63).setDepth(2)
    const camera = this.cameras.main
    const lerp = this.motion ? cameraFollowLerp : 1
    camera.setBounds(0, -hudHeight, width, height + hudHeight)
    camera.startFollow(this.hero, true, lerp, lerp)
    camera.setDeadzone(tileSize * 8, tileSize * 4)
    this.sync(this.defeated)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.blocked) return
      const { x, y } = camera.getWorldPoint(pointer.x, pointer.y)
      const active = this.patrols.filter(({ sprite }) => sprite.visible)
      const patrol = active.find(({ label }) => label.getBounds().contains(x, y))
      const enemy = patrol && cellAt(patrol.sprite.x, patrol.sprite.y)
      const clickedTavern = this.tavernLabel.getBounds().contains(x, y) || tavernExterior.getBounds().contains(x, y)
      const destination = enemy ?? (clickedTavern ? tavern :
        { x: Math.floor(x / tileSize), y: Math.floor(y / tileSize) })
      this.queued = undefined
      this.path = routeTo(this.stepping?.target ?? this.position, destination, [tavern, ...active.map(({ sprite }) => cellAt(sprite.x, sprite.y))])
    })
  }

  private label(name: string, point: Point, color: string, offset: number) {
    return this.add.text(center(point.x), center(point.y) - offset, name, {
      fontFamily: 'system-ui', fontSize: '13px', color, backgroundColor: '#1b2527', padding: { x: 5, y: 2 },
    }).setOrigin(.5).setDepth(1)
  }

  sync(defeated: string[]) {
    this.defeated = defeated
    for (const patrol of this.patrols) {
      const visible = !defeated.includes(patrol.enemy.id)
      if (visible && !patrol.sprite.visible) {
        patrol.leg = 0
        patrol.pursuing = false
        patrol.returnPath = []
        patrol.wait = 500
        this.placePatrol(patrol, center(patrol.enemy.x), center(patrol.enemy.y))
      }
      patrol.sprite.setVisible(visible)
      patrol.label.setVisible(visible)
    }
  }

  allowRetreat() {
    this.graceRemaining = retreatGrace
  }

  showHealing(amount: number) {
    showHealthChange(this, this.hero, amount, this.motion)
  }

  setMotion(motion: boolean) {
    this.motion = motion
    if (this.hero) {
      setIdle(this.hero, motion)
      const lerp = motion ? cameraFollowLerp : 1
      this.cameras.main.setLerp(lerp, lerp)
    }
    for (const patrol of this.patrols) setIdle(patrol.sprite, motion)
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
      this.cameras.main.setFollowOffset(0, 0).centerOn(this.hero.x, this.hero.y)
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

  private placePatrol(patrol: Patrol, x: number, y: number) {
    patrol.sprite.setPosition(x, y)
    patrol.label.setPosition(x, y - patrol.labelOffset)
  }

  private updatePatrols(delta: number) {
    this.graceRemaining = Math.max(0, this.graceRemaining - delta)
    let nearest: Enemy | undefined
    let range = attackRadius
    for (const patrol of this.patrols) {
      const { sprite, route } = patrol
      if (!sprite.visible) continue
      const distance = Math.hypot(sprite.x - this.hero.x, sprite.y - this.hero.y)
      const seesHero = this.graceRemaining === 0 && distance <= sightRadius &&
        this.canSeeHero(sprite.x, sprite.y, distance)
      if (seesHero) {
        patrol.pursuing = true
        patrol.returnPath = []
        if (distance > attackRadius) {
          this.movePatrolToward(patrol, this.hero.x, this.hero.y, pursuitSpeed * delta / 1000)
        } else if (distance <= range) {
          nearest = patrol.enemy
          range = distance
        }
        continue
      }

      if (patrol.pursuing) {
        const cell = cellAt(sprite.x, sprite.y)
        patrol.returnPath = [cell, ...routeTo(cell, route[patrol.leg], [tavern])]
        patrol.pursuing = false
      }
      const step = patrolSpeed * delta / 1000
      const returning = patrol.returnPath[0]
      if (returning) {
        if (this.movePatrolToward(patrol, center(returning.x), center(returning.y), step)) patrol.returnPath.shift()
      } else if (patrol.wait > 0) {
        patrol.wait -= delta
      } else if (route.length > 1) {
        const target = route[patrol.leg + 1]
        if (this.movePatrolToward(patrol, center(target.x), center(target.y), step)) {
          patrol.leg = (patrol.leg + 1) % (route.length - 1)
          if (!patrol.leg) patrol.wait = 500
        }
      }
    }
    if (nearest) this.game.events.emit('encounter', nearest, true)
    return !!nearest
  }

  private movePatrolToward(patrol: Patrol, x: number, y: number, step: number) {
    const { sprite } = patrol
    const dx = x - sprite.x
    const dy = y - sprite.y
    const distance = Math.hypot(dx, dy)
    if (dx) sprite.setFlipX(dx < 0)
    if (distance <= step) {
      this.placePatrol(patrol, x, y)
      return true
    }
    this.placePatrol(patrol, sprite.x + dx * step / distance, sprite.y + dy * step / distance)
    return false
  }

  private canSeeHero(x: number, y: number, distance: number) {
    const samples = Math.ceil(distance / (tileSize / 4))
    let previous = cellAt(x, y)
    if (!walkable(previous)) return false
    for (let i = 1; i <= samples; i++) {
      const next = cellAt(Phaser.Math.Linear(x, this.hero.x, i / samples), Phaser.Math.Linear(y, this.hero.y, i / samples))
      if (!canStep(previous, next)) return false
      previous = next
    }
    return true
  }

  update(_time: number, delta: number) {
    if (this.blocked) return
    let remaining = Math.min(delta, 50)
    if (this.updatePatrols(remaining)) return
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
    const patrol = this.patrols.find(({ sprite }) => {
      const cell = cellAt(sprite.x, sprite.y)
      return sprite.visible && cell.x === target.x && cell.y === target.y
    })
    if (patrol && this.graceRemaining > 0) return false
    if (patrol || (target.x === tavern.x && target.y === tavern.y)) {
      this.path = []
      this.game.events.emit('encounter', patrol?.enemy)
      return true
    }

    const dx = target.x - this.position.x
    const dy = target.y - this.position.y
    if (dx) this.hero.setFlipX(dx < 0)
    if (dy) this.cameras.main.setFollowOffset(0, dy < 0 ? cameraUpwardLookAhead : 0)
    this.stepping = { target, elapsed: 0, duration: heroStepDuration * Math.hypot(dx, dy) }
    if (this.motion) this.hero.play('hero-walk', true)
    return true
  }
}
