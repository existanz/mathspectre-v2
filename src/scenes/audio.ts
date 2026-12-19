import type Phaser from 'phaser'
import addition from '../assets/common/audio/addition.wav'
import battleStart from '../assets/common/audio/battle-start.wav'
import compare from '../assets/common/audio/compare.wav'
import enemy from '../assets/common/audio/enemy.wav'
import miss from '../assets/common/audio/miss.wav'
import shield from '../assets/common/audio/shield.wav'

const effects = { addition, battleStart, compare, enemy, miss, shield }
type Sound = keyof typeof effects
const key = (sound: Sound) => 'sfx-' + sound

export function preloadSounds(scene: Phaser.Scene) {
  for (const [sound, url] of Object.entries(effects)) {
    const audioKey = key(sound as Sound)
    if (!scene.cache.audio.exists(audioKey)) scene.load.audio(audioKey, url)
  }
}

export function playSound(game: Phaser.Game, sound: Sound, volume: number) {
  const audioKey = key(sound)
  if (volume > 0 && game.cache.audio.exists(audioKey)) game.sound?.play(audioKey, { volume })
}
