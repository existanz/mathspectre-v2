import Phaser from 'phaser'
import mapUrl from '../assets/common/world-map.png'
import { biomes, isPlayable } from '../game/world'
import type { WorldId } from '../game/world'
import { viewWidth, viewHeight } from './art'

export default class WorldMap extends Phaser.Scene {
  constructor() { super('WorldMap') }

  preload() {
    if (!this.textures.exists('world-map')) this.load.image('world-map', mapUrl)
  }

  create({ current, visited }: { current: WorldId; visited: WorldId[] }) {
    this.add.image(0, 0, 'world-map').setOrigin(0).setDisplaySize(viewWidth, viewHeight)
    this.add.text(viewWidth / 2, 65, 'Карта мира', {
      fontFamily: 'Georgia, serif', fontSize: 24, color: '#432c1b', stroke: '#f5d69c', strokeThickness: 3,
    }).setOrigin(.5)

    for (const biome of biomes) {
      const available = isPlayable(biome.id) && visited.includes(biome.id)
      const active = biome.id === current
      const x = biome.x * viewWidth, y = biome.y * viewHeight
      const marker = this.add.circle(x, y, 10, active ? 0xf2bc59 : available ? 0x6da364 : 0x65574c)
        .setStrokeStyle(3, 0x382919)
      const label = this.add.text(x, y + 20, biome.name, {
        fontFamily: 'Georgia, serif', fontSize: 17, color: '#fff3d4', stroke: '#3b2a1b', strokeThickness: 4,
      }).setOrigin(.5)
      const hit = this.add.rectangle(x, y + 10, Math.max(70, label.width + 10), 50, 0xffffff, 0)
        .setInteractive({ useHandCursor: true })
      hit.on('pointerover', () => { marker.setScale(1.25); label.setColor('#fff2a1') })
      hit.on('pointerout', () => { marker.setScale(1); label.setColor('#fff3d4') })
      hit.on('pointerdown', () => this.game.events.emit('canvas-action', `travel:${biome.id}`))
    }

    const back = this.add.rectangle(viewWidth / 2, 389, 186, 36, 0x4b3525, .9)
      .setStrokeStyle(1, 0xf0cd91).setInteractive({ useHandCursor: true })
    this.add.text(viewWidth / 2, 389, 'Вернуться', { fontFamily: 'Georgia, serif', fontSize: 19, color: '#f7e6bd' }).setOrigin(.5)
    back.on('pointerover', () => back.setFillStyle(0x735233))
    back.on('pointerout', () => back.setFillStyle(0x4b3525, .9))
    back.on('pointerdown', () => this.game.events.emit('canvas-action', 'leave'))
  }
}
