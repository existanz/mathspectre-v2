import Phaser from 'phaser'
import type { Skill } from '../game/math'
import { paintGround } from './art'
import { enemy, hero, setIdle, spellEffect } from './sprites'
import type { Enemy, EnemySheet } from './sprites'

function paintClearing(scene: Phaser.Scene) {
  paintGround(scene)
  scene.add.rectangle(384, 208, 768, 416, 0x0d1524, .45)
  scene.add.ellipse(384, 264, 480, 128, 0x8f9b72, .29)
}

const enemyBarWidth = 94

export class Arena extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Sprite
  private enemy!: Phaser.GameObjects.Sprite
  private enemyHealthFill!: Phaser.GameObjects.Rectangle
  private enemyMaxHealth = 1

  constructor() { super('Arena') }

  create(data: { enemy: Enemy; enemySheet: EnemySheet<Enemy>; enemyMaxHealth: number; motion: boolean }) {
    paintClearing(this)
    this.hero = hero(this, 215, 245, data.motion).setScale(3)
    this.enemy = enemy(this, data.enemySheet, data.enemy, 553, 245, data.motion).setScale(3).setFlipX(true)
    this.enemyMaxHealth = data.enemyMaxHealth
    const left = this.enemy.x - enemyBarWidth / 2
    const y = this.enemy.y + 55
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
    const target = incoming ? this.hero : this.enemy
    const label = this.add.text(target.x, target.y - 62, `−${damage}`, {
      fontFamily: 'system-ui, sans-serif',
      fontSize: 36,
      fontStyle: 'bold',
      color: '#ff6666',
      stroke: '#281516',
      strokeThickness: 6,
    }).setOrigin(.5).setDepth(3)
    const duration = 900
    if (motion) {
      this.tweens.add({
        targets: label, y: label.y - 32, alpha: 0,
        duration, ease: 'Sine.easeIn', onComplete: () => label.destroy(),
      })
    } else {
      this.time.delayedCall(duration, () => label.destroy())
    }
    return duration
  }

  cast(kind: 'compare' | 'add' | 'enemy', outcome: 'hit' | 'miss' | 'blocked', damage: number, linger: boolean, done: () => void, enemyHp?: number) {
    const incoming = kind === 'enemy'
    const caster = incoming ? this.enemy : this.hero
    const target = incoming ? this.hero : this.enemy
    const direction = incoming ? -1 : 1
    caster.play(caster.name + '-cast').once('animationcomplete', () => setIdle(caster, true))
    const projectile = spellEffect(this, kind, caster.x + 32 * direction, caster.y - 14)
    projectile.setFlipX(!incoming)
    this.tweens.add({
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
          this.tweens.add({
            targets: target,
            x: target.x + 8,
            duration: 80,
            ease: 'Sine.easeOut',
            yoyo: true,
          })
        }
        const duration = damage > 0 ? this.showDamage(incoming, damage, true, enemyHp) : 0
        if (linger && duration) this.time.delayedCall(duration, done)
        const burst = spellEffect(this, outcome === 'blocked' ? 'shield' : 'impact', target.x, target.y)
        this.tweens.add({
          targets: burst, alpha: 0, duration: 245,
          onComplete: () => {
            burst.destroy()
            if (!linger || !duration) done()
          },
        })
      },
    })
  }
}

export class Lesson extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Sprite

  constructor() { super('Lesson') }

  create(data: { motion: boolean }) {
    paintClearing(this)
    this.hero = hero(this, 368, 245, data.motion).setScale(3)
  }

  setMotion(motion: boolean) { setIdle(this.hero, motion) }

  demonstrate(skill: Skill) {
    this.hero.play('hero-cast').once('animationcomplete', () => setIdle(this.hero, true))
    const glow = spellEffect(this, skill, 409, 224)
    this.tweens.add({ targets: glow, y: 170, alpha: 0, duration: 600, onComplete: () => glow.destroy() })
  }
}
