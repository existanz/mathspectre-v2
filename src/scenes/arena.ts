import Phaser from 'phaser'
import { paintGround } from './art'
import { enemy, hero, setIdle, spellEffect } from './sprites'
import type { Enemy, EnemySheet } from './sprites'

function paintClearing(scene: Phaser.Scene) {
  paintGround(scene)
  scene.add.rectangle(384, 208, 768, 416, 0x0d1524, .45)
  scene.add.ellipse(384, 264, 480, 128, 0x8f9b72, .29)
}

export class Arena extends Phaser.Scene {
  private hero!: Phaser.GameObjects.Sprite
  private enemy!: Phaser.GameObjects.Sprite

  constructor() { super('Arena') }

  create(data: { enemy: Enemy; enemySheet: EnemySheet<Enemy>; motion: boolean }) {
    paintClearing(this)
    this.hero = hero(this, 215, 245, data.motion).setScale(3)
    this.enemy = enemy(this, data.enemySheet, data.enemy, 553, 245, data.motion).setScale(3).setFlipX(true)
  }

  setMotion(motion: boolean) {
    setIdle(this.hero, motion)
    setIdle(this.enemy, motion)
  }

  cast(kind: 'compare' | 'add' | 'enemy', outcome: 'hit' | 'miss' | 'blocked', done: () => void) {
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
      duration: 300,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        projectile.destroy()
        if (outcome === 'miss') { done(); return }
        const burst = spellEffect(this, outcome === 'blocked' ? 'shield' : 'impact', target.x, target.y)
        this.tweens.add({
          targets: burst, alpha: 0, duration: 245,
          onComplete: () => { burst.destroy(); done() },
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

  demonstrate() {
    this.hero.play('hero-cast').once('animationcomplete', () => setIdle(this.hero, true))
    const glow = spellEffect(this, 'add', 409, 224)
    this.tweens.add({ targets: glow, y: 170, alpha: 0, duration: 600, onComplete: () => glow.destroy() })
  }
}
