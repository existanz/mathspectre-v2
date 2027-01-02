import Phaser from 'phaser'
import { showHealthChange } from './floating-number'
import { hasPendingSpellPage } from '../game/save'
import type { LevelProgress, LootDrop } from '../game/save'
import { neighborBiome, worlds } from '../game/world'
import type { Enemy, Point, WorldConfig, WorldId } from '../game/world'
import { hudHeight } from './hud'
import { preloadSoundEffects } from './audio'
import { paintWorld, tileSize } from './art'
import { preloadBiomeAssets } from './biome-loader'
import { drawLootPile, showLootPickup } from './loot'
import { prepareSprites, setIdle, enemy, hero } from './sprites'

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
const tileKey = ({ x, y }: Point) => `${x},${y}`
const nearbyTiles = ({ x, y }: Point): Point[] => [
  { x: x + 1, y }, { x: x - 1, y }, { x, y: y + 1 }, { x, y: y - 1 },
  { x: x + 1, y: y + 1 }, { x: x - 1, y: y + 1 }, { x: x + 1, y: y - 1 }, { x: x - 1, y: y - 1 },
]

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

type WorldProgress = Pick<LevelProgress, 'defeated' | 'drops'>

export interface WorldStart {
  biome: WorldId
  position: Point
  progress: WorldProgress
  motion: boolean
  assetsLoaded?: boolean
}

interface Landmark {
  action: string
  point: Point
  label: Phaser.GameObjects.Text
}

export default class World extends Phaser.Scene {
  private initial: WorldStart
  private biome: WorldId
  private get config(): WorldConfig { return worlds[this.biome] }
  get enemySheet() { return this.config.enemySheet }
  private get map() { return this.config.map }
  private get tavern() { return this.map.location('tavern') }
  private get closedGate() {
    const gate = this.config.gate
    return gate && (!this.progress.defeated.includes(gate.opensAfter) ||
      hasPendingSpellPage(this.progress.drops, gate.opensAfter)) ? gate : undefined
  }
  private get blockedLandmarks() {
    const blocked = [this.tavern, ...this.landmarks.map(landmark => landmark.point)]
    if (this.closedGate) blocked.push(this.closedGate.point)
    return blocked
  }
  private landmarks: Landmark[] = []
  private gateView?: Phaser.GameObjects.Container
  private gateLabel?: Phaser.GameObjects.Text
  ready = false
  private hero!: Phaser.GameObjects.Sprite
  private position: Point = { x: 0, y: 0 }
  private path: Point[] = []
  private patrols: Patrol[] = []
  private graceRemaining = 0
  private progress: WorldProgress
  private lootPiles = new Map<string, { point: Point; count: number; view: Phaser.GameObjects.Container }>()
  private tavernLabel!: Phaser.GameObjects.Text
  private blocked = false
  private motion = true
  private assetsLoaded = false
  private direction = { x: 0, y: 0 }
  private queued?: Point
  private stepping?: { target: Point; elapsed: number; duration: number }

  constructor(initial: WorldStart) {
    super('World')
    this.initial = initial
    this.biome = initial.biome
    this.progress = initial.progress
  }

  init(data?: WorldStart) {
    const { biome, position, progress, motion, assetsLoaded = false } = data?.biome ? data : this.initial
    this.biome = biome
    this.position = { ...position }
    this.progress = progress
    this.lootPiles.clear()
    this.motion = motion
    this.assetsLoaded = assetsLoaded
    this.ready = false
    this.blocked = false
    this.stepping = undefined
    this.queued = undefined
    this.direction = { x: 0, y: 0 }
    this.landmarks = []
    this.gateView = undefined
    this.gateLabel = undefined
    this.patrols = []
  }

  preload() {
    if (this.assetsLoaded) return
    preloadBiomeAssets(this, this.biome)
    preloadSoundEffects(this)
  }

  create() {
    this.patrols = []
    this.graceRemaining = 0
    this.path = []
    prepareSprites(this, this.enemySheet)
    paintWorld(this, this.biome)
    const width = this.map.columns * tileSize
    const height = this.map.rows * tileSize
    const tavern = this.tavern
    this.add.rectangle(width / 2, height / 2, width, height, 0x18202d, this.biome === 'winter' ? .06 : .16)
    const tavernExterior = this.add.image(center(tavern.x), center(tavern.y) + 15, `${this.biome}-tavern-exterior`)
      .setOrigin(.5, 1).setDisplaySize(160, 120)
    this.tavernLabel = this.label(this.config.tavern.name, tavern, '#ffe4a8', tavernExterior.displayHeight - 5)
    this.addLandmark('worldmap', 'Карта мира', 'signpost', '#ffdda2')
    for (const direction of [-1, 1] as const) {
      const destination = neighborBiome(this.biome, direction)
      if (destination) this.addLandmark(`passage:${destination.id}`, destination.passage, direction === 1 ? 'exit-next' : 'exit-prev', '#c4e3ff')
    }
    this.createGate()
    this.patrols = this.config.enemies.map((nmy, i) => {
      const corners = [
        { x: nmy.x + 2, y: nmy.y }, { x: nmy.x + 2, y: nmy.y + 2 },
        { x: nmy.x, y: nmy.y + 2 }, nmy,
      ]
      const route: Point[] = [nmy]
      for (const corner of nmy.boss ? [] : corners) {
        const segment = this.map.routeTo(route[route.length - 1], corner, this.blockedLandmarks)
        route.push(...segment)
      }
      const baseSize = nmy.boss ? 56 : 32
      const sprite = enemy(this, this.enemySheet, nmy.appearance, center(nmy.x), center(nmy.y), this.motion, baseSize)
      if (nmy.boss) sprite.setOrigin(.5, .65)
      const labelOffset = (nmy.boss ? 46 : 29) + (sprite.displayHeight - baseSize) * sprite.originY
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
    this.sync(this.progress, false)
    const onPointer = (pointer: Phaser.Input.Pointer) => {
      if (this.blocked) return
      const { x, y } = camera.getWorldPoint(pointer.x, pointer.y)
      const pointedTile = cellAt(x, y)
      const loot = this.lootPiles.get(tileKey(pointedTile)) ??
        [...this.lootPiles.values()].find(({ view }) => view.getBounds().contains(x, y))
      const active = this.patrols.filter(({ sprite }) => sprite.visible)
      const patrol = active.find(({ label }) => label.getBounds().contains(x, y))
      const enemy = patrol && cellAt(patrol.sprite.x, patrol.sprite.y)
      const clickedTavern = this.tavernLabel.getBounds().contains(x, y) || tavernExterior.getBounds().contains(x, y)
      const landmark = this.landmarks.find(({ label }) => label.getBounds().contains(x, y))
      const gate = this.closedGate
      const clickedGate = gate && (this.gateLabel?.getBounds().contains(x, y) || this.gateView?.getBounds().contains(x, y))
      const destination = loot?.point ?? enemy ?? landmark?.point ?? (clickedGate ? gate.point : undefined) ??
        (clickedTavern ? tavern : pointedTile)
      this.queued = undefined
      this.path = this.map.routeTo(this.stepping?.target ?? this.position, destination, [...this.blockedLandmarks, ...active.map(({ sprite }) => cellAt(sprite.x, sprite.y))])
      if (loot && !this.stepping && tileKey(this.position) === tileKey(loot.point)) this.pickUpLoot()
    }
    this.input.on('pointerdown', onPointer)
    this.events.once('shutdown', () => {
      this.ready = false
      this.input.off('pointerdown', onPointer)
    })
    this.ready = true
  }

  private createGate() {
    const gate = this.config.gate
    if (!gate) return
    const x = center(gate.point.x), y = center(gate.point.y)
    const frame = this.add.rectangle(0, -6, 34, 30, 0x372a25).setStrokeStyle(3, 0x7d503b)
    const bars = [-11, -4, 4, 11].map(offset => this.add.rectangle(offset, -7, 3, 26, 0xc07d53))
    const latch = this.add.rectangle(0, -4, 8, 8, 0xe7a652).setStrokeStyle(1, 0x6d432e)
    this.gateView = this.add.container(x, y, [frame, ...bars, latch])
    this.gateLabel = this.label(gate.label, gate.point, '#ffd7a1', 42)
  }

  private addLandmark(action: string, name: string, marker: string, color: string) {
    const point = this.map.location(marker)
    const x = center(point.x), y = center(point.y)
    this.add.rectangle(x, y - 5, 5, 28, 0x59402a).setStrokeStyle(1, 0x2d261d)
    this.add.rectangle(x, y - 15, 28, 14, 0x95764c).setStrokeStyle(2, 0x4c3724)
    this.landmarks.push({ action, point, label: this.label(name, point, color, 32) })
  }

  private label(name: string, point: Point, color: string, offset: number) {
    return this.add.text(center(point.x), center(point.y) - offset, name, {
      fontFamily: 'system-ui', fontSize: '13px', color, backgroundColor: '#1b2527', padding: { x: 5, y: 2 },
    }).setOrigin(.5).setDepth(1)
  }

  sync(progress: WorldProgress, animateLoot = this.motion) {
    this.progress = progress
    this.gateView?.setVisible(!!this.closedGate)
    this.gateLabel?.setVisible(!!this.closedGate)
    for (const patrol of this.patrols) {
      const visible = !progress.defeated.includes(patrol.enemy.id)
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
    this.syncLootPiles(animateLoot)
  }

  private syncLootPiles(animate: boolean) {
    const groups = new Map<string, LootDrop[]>()
    for (const drop of this.progress.drops) {
      const key = tileKey(drop.point)
      const group = groups.get(key)
      if (group) group.push(drop)
      else groups.set(key, [drop])
    }
    for (const [key, { view, count }] of this.lootPiles) {
      if (groups.get(key)?.length === count) continue
      this.tweens.killTweensOf(view.list)
      view.destroy()
      this.lootPiles.delete(key)
    }
    for (const [key, drops] of groups) {
      if (this.lootPiles.has(key)) continue
      const { point } = drops[0]
      const view = drawLootPile(this, center(point.x), center(point.y), drops, animate)
      this.lootPiles.set(key, { point, view, count: drops.length })
    }
  }

  lootPosition(enemy: Enemy): Point {
    const sprite = this.patrols.find(patrol => patrol.enemy.id === enemy.id)?.sprite
    const fallenAt = sprite ? cellAt(sprite.x, sprite.y) : { x: enemy.x, y: enemy.y }
    const blocked = this.blockedLandmarks
    const unavailable = new Set([...blocked, this.position, this.stepping?.target ?? this.position].map(tileKey))
    const candidates = [fallenAt, ...nearbyTiles(fallenAt), ...nearbyTiles(this.position)]
    return candidates.find(point => !unavailable.has(tileKey(point)) && this.map.routeTo(this.position, point, blocked).length > 0) ?? this.position
  }

  private pickUpLoot() {
    if (this.lootPiles.has(tileKey(this.position))) this.game.events.emit('loot-pickup', { ...this.position })
  }

  showPickup(drops: readonly LootDrop[]) {
    showLootPickup(this, this.hero, drops, this.motion)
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

  restart(data: WorldStart) {
    this.lock(true)
    this.ready = false
    this.scene.restart(data)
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
        patrol.returnPath = [cell, ...this.map.routeTo(cell, route[patrol.leg], this.blockedLandmarks)]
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
    if (!this.map.walkable(previous)) return false
    for (let i = 1; i <= samples; i++) {
      const next = cellAt(Phaser.Math.Linear(x, this.hero.x, i / samples), Phaser.Math.Linear(y, this.hero.y, i / samples))
      if (!this.map.canStep(previous, next)) return false
      previous = next
    }
    return true
  }

  update(_time: number, delta: number) {
    if (this.blocked || !this.ready) return
    let remaining = Math.min(delta, 50)
    if (this.updatePatrols(remaining)) return
    while (remaining > 0) {
      if (!this.stepping) {
        this.startNextStep()
        if (this.blocked || !this.ready) return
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
      this.pickUpLoot()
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
    if (!this.map.canStep(this.position, target)) return false
    const gate = this.closedGate
    if (gate && gate.point.x === target.x && gate.point.y === target.y) {
      this.path = []
      this.game.events.emit('world-landmark', 'locked-gate')
      return true
    }
    const patrol = this.patrols.find(({ sprite }) => {
      const cell = cellAt(sprite.x, sprite.y)
      return sprite.visible && cell.x === target.x && cell.y === target.y
    })
    if (patrol && this.graceRemaining > 0) return false
    const tavern = this.tavern
    if (patrol || (target.x === tavern.x && target.y === tavern.y)) {
      this.path = []
      this.game.events.emit('encounter', patrol?.enemy)
      return true
    }

    const landmark = this.landmarks.find(({ point }) => point.x === target.x && point.y === target.y)
    if (landmark) {
      this.path = []
      this.game.events.emit('world-landmark', landmark.action)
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
