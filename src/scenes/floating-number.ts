import type Phaser from 'phaser'

export function showHealthChange(
  scene: Phaser.Scene, target: Phaser.GameObjects.Sprite, delta: number, motion: boolean,
) {
  const healing = delta > 0
  const label = scene.add.text(target.x, target.y - target.displayHeight / 2 - 14,
    (healing ? '+' : '−') + Math.abs(delta), {
      fontFamily: 'system-ui, sans-serif',
      fontSize: 36,
      fontStyle: 'bold',
      color: healing ? '#79ed8a' : '#ff6666',
      stroke: healing ? '#182519' : '#281516',
      strokeThickness: 6,
    }).setOrigin(.5).setDepth(3)

  const duration = 900
  if (motion) {
    scene.tweens.add({
      targets: label, y: label.y - 32, alpha: 0,
      duration, ease: 'Sine.easeIn', onComplete: () => label.destroy(),
    })
  } else {
    scene.time.delayedCall(duration, () => label.destroy())
  }
  return duration
}
