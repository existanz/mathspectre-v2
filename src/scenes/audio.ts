import Phaser from 'phaser'
import addition from '../assets/common/audio/addition.wav'
import battleStart from '../assets/common/audio/battle-start.wav'
import compare from '../assets/common/audio/compare.wav'
import enemy from '../assets/common/audio/enemy.wav'
import miss from '../assets/common/audio/miss.wav'
import shield from '../assets/common/audio/shield.wav'

const effects = { addition, battleStart, compare, enemy, miss, shield }
type Sound = keyof typeof effects
const effectKey = (sound: Sound) => 'sfx-' + sound

const musicTracks = ['inside', 'combat', 'guilds'] as const
type MusicTrack = typeof musicTracks[number]
const musicKey = (track: MusicTrack) => 'music-' + track
const musicFiles = import.meta.glob<string>('../assets/common/audio/music/{inside,combat,guilds}.{mp3,ogg,m4a,wav}', {
  eager: true, import: 'default', query: '?url',
})

export function preloadSoundEffects(scene: Phaser.Scene) {
  for (const [sound, url] of Object.entries(effects)) {
    const audioKey = effectKey(sound as Sound)
    if (!scene.cache.audio.exists(audioKey)) scene.load.audio(audioKey, url)
  }
}

export class MusicLoader extends Phaser.Scene {
  constructor() { super('MusicLoader') }

  preload() {
    for (const track of musicTracks) {
      const urls = Object.entries(musicFiles).flatMap(([file, url]) => file.includes(`/${track}.`) ? [url] : [])
      const audioKey = musicKey(track)
      if (urls.length && !this.cache.audio.exists(audioKey)) this.load.audio(audioKey, urls)
    }
  }

  create() {
    this.scene.stop()
  }
}

export function playSound(game: Phaser.Game, sound: Sound, volume: number) {
  const audioKey = effectKey(sound)
  if (volume > 0 && game.cache.audio.exists(audioKey)) game.sound?.play(audioKey, { volume })
}

export class GameMusic {
  private game: Phaser.Game
  private key = musicKey('inside')
  private volume = 0
  private active?: ReturnType<Phaser.Game['sound']['add']>

  constructor(game: Phaser.Game) {
    this.game = game
    game.sound.on('unlocked', this.sync, this)
    game.cache.audio.events.on('add', (_cache: Phaser.Cache.BaseCache, key: string) => {
      if (key === this.key) this.sync()
    })
  }

  update(track: MusicTrack, volume: number) {
    this.key = musicKey(track)
    this.volume = volume
    this.sync()
  }

  private sync() {
    if (this.active && this.active.key !== this.key) {
      this.active.destroy()
      this.active = undefined
    }
    if (this.active) {
      if (this.active.volume !== this.volume) this.active.setVolume(this.volume)
      return
    }
    const { sound, cache } = this.game
    if (this.volume === 0 || sound.locked || !cache.audio.exists(this.key)) return

    const next = sound.add(this.key, { loop: true, volume: this.volume })
    if (next.play()) this.active = next
    else next.destroy()
  }
}
