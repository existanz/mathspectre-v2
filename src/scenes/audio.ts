import type Phaser from 'phaser'
import addition from '../assets/audio/addition.wav'
import battleStart from '../assets/audio/battle-start.wav'
import compare from '../assets/audio/compare.wav'
import enemy from '../assets/audio/enemy.wav'
import miss from '../assets/audio/miss.wav'
import shield from '../assets/audio/shield.wav'

const effects = { addition, battleStart, compare, enemy, miss, shield }
type Sound = keyof typeof effects
const key = (sound: Sound) => 'sfx-' + sound

export function preloadSounds(scene: Phaser.Scene) {
  for (const [sound, url] of Object.entries(effects)) scene.load.audio(key(sound as Sound), url)
}

export function playSound(game: Phaser.Game, sound: Sound, volume: number) {
  const audioKey = key(sound)
  if (volume > 0 && game.cache.audio.exists(audioKey)) game.sound?.play(audioKey, { volume })
}
