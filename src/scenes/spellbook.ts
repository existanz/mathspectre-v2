import Phaser from 'phaser'
import bookUrl from '../assets/common/spellbook.png'
import { skillLabel, spellName } from '../game/math'
import type { Spell } from '../game/math'
import { viewWidth, viewHeight } from './art'
import { spellIcon } from './sprites'

const rowsPerPage = 3
const spellsPerSpread = rowsPerPage * 2
const ink = '#392820'

export default class Spellbook extends Phaser.Scene {
  constructor() { super('Spellbook') }

  preload() {
    if (!this.textures.exists('spellbook-spread')) this.load.image('spellbook-spread', bookUrl)
  }

  create({ known }: { known: Spell[] }) {
    this.add.image(0, 0, 'spellbook-spread').setOrigin(0)
      .setDisplaySize(viewWidth, viewHeight)
    this.ink(211, 105, 'Книга заклинаний', 26).setOrigin(.5)
    this.add.rectangle(211, 128, 232, 2, 0x8e5732, .55)
    this.link(551, 342, 212, 'Вернуться в игру', () => this.game.events.emit('canvas-action', 'leave'))

    const entries = this.add.group()
    let spread = 0
    const render = () => {
      entries.clear(true, true)
      const visible = known.slice(spread * spellsPerSpread, (spread + 1) * spellsPerSpread)
      visible.forEach((spell, i) => {
        const { skill } = spell
        const x = i < rowsPerPage ? 211 : 555
        const y = 163 + (i % rowsPerPage) * 55
        const hit = this.hitArea(x, y, 270, 49, () => this.game.events.emit('canvas-action', 'practice:' + skill))
        entries.add(hit)
        entries.add(spellIcon(this, spell, x - 107, y).setScale(1.45))
        entries.add(this.ink(x - 79, y - 9, spellName(spell), 20).setOrigin(0, .5))
        entries.add(this.ink(x - 79, y + 12, skillLabel(spell), 15).setOrigin(0, .5))
      })
      if (visible.length <= rowsPerPage) {
        entries.add(this.ink(555, 208, 'Выбери заклинание,\nчтобы начать практику.', 20).setOrigin(.5))
      }

      if (spread > 0) this.link(119, 342, 54, '‹', () => { spread--; render() }, entries)
      if ((spread + 1) * spellsPerSpread < known.length) {
        this.link(299, 342, 54, '›', () => { spread++; render() }, entries)
      }
    }

    render()
  }

  private ink(x: number, y: number, text: string, size: number) {
    return this.add.text(x, y, text, { fontFamily: 'Georgia, serif', fontSize: size, color: ink, align: 'center' })
  }

  private hitArea(x: number, y: number, width: number, height: number, action: () => void) {
    const hit = this.add.rectangle(x, y, width, height, 0xa86831, .12)
      .setInteractive({ useHandCursor: true })
    hit.on('pointerover', () => hit.setFillStyle(0xa86831, .32))
    hit.on('pointerout', () => hit.setFillStyle(0xa86831, .12))
    hit.on('pointerdown', action)
    return hit
  }

  private link(x: number, y: number, width: number, label: string, action: () => void, group?: Phaser.GameObjects.Group) {
    const hit = this.hitArea(x, y, width, 42, action)
    const text = this.ink(x, y, label, 20).setOrigin(.5)
    group?.add(hit).add(text)
  }
}
