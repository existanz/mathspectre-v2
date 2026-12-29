import Phaser from 'phaser'
import { showHealthChange } from './floating-number'
import { paintGround } from './art'
import { enemy, hero, setIdle, spellEffect, trainingDummyKey } from './sprites'
import type { EnemySheet, Projectile } from './sprites'
import type { EnemyAppearance, WorldId } from '../game/world'

function paintClearing(scene: Phaser.Scene, biome: WorldId) {
  paintGround(scene, biome)
  scene.add.rectangle(384, 208, 768, 416, 0x0d1524, .45)
  const sandy = biome === 'beach' || biome === 'desert'
  scene.add.ellipse(384, 264, 480, 128, sandy ? 0xe1bd84 : biome === 'cave' ? 0x7972a1 : biome === 'volcano' ? 0xd56c39 : 0x8f9b72, .29)
}

const enemyBarWidth = 94
type CastOutcome = 'hit' | 'miss' | 'blocked'

function castProjectile(
  scene: Phaser.Scene, caster: Phaser.GameObjects.Sprite, target: Phaser.GameObjects.Sprite,
  kind: Projectile | 'enemy', outcome: CastOutcome, impact: () => number, linger: boolean, done: () => void,
) {
  const incoming = kind === 'enemy'
  const direction = incoming ? -1 : 1
  caster.play(caster.name + '-cast').once('animationcomplete', () => setIdle(caster, true))
  const projectile = spellEffect(scene, kind, caster.x + 32 * direction, caster.y - 14)
  projectile.setFlipX(!incoming)
  scene.tweens.add({
    targets: projectile,
    x: outcome === 'miss' ? (caster.x + target.x) / 2 : target.x - direction * 18,
    y: outcome === 'miss' ? target.y - 57 : target.y - 12,
    alpha: outcome === 'miss' ? 0 : 1,
    duration: 420,
    ease: 'Sine.easeInOut',
    onComplete: () => {
      projectile.destroy()
      if (outcome === 'miss') { done(); return }
      if (!incoming && outcome === 'hit') {
        scene.tweens.add({
          targets: target,
          x: target.x + 8,
          duration: 80,
          ease: 'Sine.easeOut',
          yoyo: true,
        })
      }
      const duration = impact()
      if (linger && duration) scene.time.delayedCall(duration, done)
      const burst = spellEffect(scene, outcome === 'blocked' ? 'shield' : 'impact', target.x, target.y)
      scene.tweens.add({
        targets: burst, alpha: 0, duration: 245,
        onComplete: () => {
          burst.destroy()
          if (!linger || !duration) done()
        },
      })
    },
  })
}

export class Arena extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Sprite
  private enemy!: Phaser.GameObjects.Sprite
  private enemyHealthFill!: Phaser.GameObjects.Rectangle
  private enemyMaxHealth = 1

  constructor() { super('Arena') }

  create(data: { enemy: EnemyAppearance; enemySheet: EnemySheet<EnemyAppearance>; enemyMaxHealth: number; motion: boolean; biome: WorldId }) {
    paintClearing(this, data.biome)
    this.hero = hero(this, 215, 245, data.motion).setDisplaySize(96, 96)
    this.enemy = enemy(this, data.enemySheet, data.enemy, 553, 245, data.motion, 96).setFlipX(true)
    this.enemyMaxHealth = data.enemyMaxHealth
    const left = this.enemy.x - enemyBarWidth / 2
    const y = this.enemy.y + this.enemy.displayHeight / 2 + 7
    this.add.rectangle(left - 2, y, enemyBarWidth + 4, 12, 0x151d20).setOrigin(0, .5)
      .setStrokeStyle(1, 0xd4a99b)
    this.enemyHealthFill = this.add.rectangle(left, y, enemyBarWidth, 8, 0xe07068).setOrigin(0, .5)
  }

  setMotion(motion: boolean) {
    setIdle(this.hero, motion)
    setIdle(this.enemy, motion)
  }

  showDamage(incoming: boolean, damage: number, motion: boolean, enemyHp?: number) {
    if (!incoming && enemyHp !== undefined) {
      const ratio = Phaser.Math.Clamp(enemyHp / this.enemyMaxHealth, 0, 1)
      this.enemyHealthFill.setDisplaySize(enemyBarWidth * ratio, 8)
    }
    return showHealthChange(this, incoming ? this.hero : this.enemy, -damage, motion)
  }

  cast(kind: Projectile | 'enemy', outcome: CastOutcome, damage: number, linger: boolean, done: () => void, enemyHp?: number) {
    const incoming = kind === 'enemy'
    const caster = incoming ? this.enemy : this.hero
    const target = incoming ? this.hero : this.enemy
    castProjectile(this, caster, target, kind, outcome,
      () => damage > 0 ? this.showDamage(incoming, damage, true, enemyHp) : 0, linger, done)
  }
}

export class Lesson extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Sprite
  private dummy!: Phaser.GameObjects.Sprite

  constructor() { super('Lesson') }

  create(data: { motion: boolean; biome: WorldId }) {
    paintClearing(this, data.biome)
    this.hero = hero(this, 215, 245, data.motion).setDisplaySize(96, 96)
    this.dummy = this.add.sprite(553, 245, trainingDummyKey).setDisplaySize(96, 96)
  }

  setMotion(motion: boolean) { setIdle(this.hero, motion) }

  demonstrate(projectile: Projectile, damage: number, motion: boolean, done: () => void) {
    if (!motion) {
      const duration = showHealthChange(this, this.dummy, -damage, false)
      this.time.delayedCall(duration, done)
      return
    }
    castProjectile(this, this.hero, this.dummy, projectile, 'hit',
      () => showHealthChange(this, this.dummy, -damage, true), true, done)
  }
}
