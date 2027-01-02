import type Phaser from 'phaser'
import type { LootDrop } from '../game/save'
import { hudIconFrames, hudIconsKey } from './hud'

function itemCounts(drops: readonly LootDrop[]) {
  return [
    { frame: hudIconFrames.coin, amount: drops.reduce((total, drop) => total + drop.coins, 0) },
    { frame: hudIconFrames.potion, amount: drops.reduce((total, drop) => total + drop.potions, 0) },
    { frame: hudIconFrames.puzzle, amount: drops.filter(drop => drop.puzzlePiece).length },
    { frame: hudIconFrames.page, amount: drops.filter(drop => drop.spellPage).length },
  ].filter(item => item.amount > 0)
}

export function drawLootPile(scene: Phaser.Scene, x: number, y: number, drops: readonly LootDrop[], animate: boolean) {
  const items = itemCounts(drops)
  const icons = items.map(({ frame }, i) => {
    const row = Math.floor(i / 2)
    const columns = Math.min(2, items.length - row * 2)
    const iconX = (i % 2 - (columns - 1) / 2) * 17
    const iconY = items.length <= 2 ? -1 : row * 17 - 9
    const size = items.length === 1 ? 28 : 23
    return scene.add.image(iconX, iconY, hudIconsKey, frame).setDisplaySize(size, size)
  })
  const pile = scene.add.container(x, y, icons).setDepth(1)
  if (animate) {
    icons.forEach((icon, i) => {
      const endY = icon.y
      icon.setY(endY - 18).setAlpha(.45)
      scene.tweens.add({ targets: icon, y: endY, alpha: 1, delay: i * 55, duration: 360, ease: 'Bounce.easeOut' })
    })
  }
  return pile
}

export function showLootPickup(scene: Phaser.Scene, hero: Phaser.GameObjects.Sprite, drops: readonly LootDrop[], motion: boolean) {
  const items = itemCounts(drops)
  const children: Phaser.GameObjects.GameObject[] = []
  let x = 0
  for (const { frame, amount } of items) {
    const label = scene.add.text(x + 24, 0, `+${amount}`, {
      fontFamily: 'system-ui, sans-serif', fontSize: 20, fontStyle: 'bold', color: '#ffe9a6',
      stroke: '#211911', strokeThickness: 4,
    }).setOrigin(0, .5)
    children.push(scene.add.image(x + 12, 0, hudIconsKey, frame).setDisplaySize(27, 27), label)
    x += 24 + label.width + 8
  }
  const y = hero.y - hero.displayHeight / 2 - 12
  const pickup = scene.add.container(hero.x - (x - 8) / 2, y, children).setDepth(3)
  const hide = () => pickup.destroy()
  if (motion) scene.tweens.add({ targets: pickup, y: y - 28, alpha: 0, delay: 500, duration: 750, onComplete: hide })
  else scene.time.delayedCall(1250, hide)
}
