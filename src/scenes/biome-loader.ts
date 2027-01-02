import Phaser from 'phaser'
import { worlds } from '../game/world'
import type { WorldId } from '../game/world'
import { preloadArt } from './art'
import { hudIconsKey, preloadHudIcons } from './hud'
import { preloadSprites, trainingDummyKey } from './sprites'
import { preloadTavernAssets, tavernAssetsReady } from './tavern'

type AssetGroup = 'world' | 'tavern'
export const biomeLoaderKey = (biome: WorldId, group: AssetGroup = 'world') =>
  group === 'world' ? `load-${biome}` : `load-tavern-${biome}`

export function preloadBiomeAssets(scene: Phaser.Scene, biome: WorldId) {
  const { tavern, enemySheet } = worlds[biome]
  preloadArt(scene, biome)
  const exterior = `${biome}-tavern-exterior`
  if (!scene.textures.exists(exterior)) scene.load.image(exterior, tavern.exterior)
  preloadSprites(scene, enemySheet)
  preloadHudIcons(scene)
}

interface LoadJob {
  promise: Promise<boolean>
  finish: (ready: boolean) => void
  progress: number
  report?: (progress: number) => void
}

export default class BiomeLoader extends Phaser.Scene {
  private biome: WorldId
  private group: AssetGroup
  private job?: LoadJob

  constructor(biome: WorldId, group: AssetGroup = 'world') {
    super({ key: biomeLoaderKey(biome, group), loader: { timeout: 30000, maxRetries: 1 } })
    this.biome = biome
    this.group = group
  }

  request(report?: (progress: number) => void): Promise<boolean> {
    if (this.job) {
      if (report) {
        this.job.report = report
        report(this.job.progress)
      }
      return this.job.promise
    }
    if (this.assetsReady()) {
      report?.(1)
      return Promise.resolve(true)
    }

    let finish!: (ready: boolean) => void
    const promise = new Promise<boolean>(resolve => { finish = resolve })
    this.job = { promise, finish, progress: 0, report }
    report?.(0)
    this.game.scene.start(biomeLoaderKey(this.biome, this.group))
    return promise
  }

  preload() {
    this.load.on(Phaser.Loader.Events.PROGRESS, this.updateProgress, this)
    if (this.group === 'tavern') preloadTavernAssets(this, this.biome)
    else preloadBiomeAssets(this, this.biome)
  }

  create() {
    this.load.off(Phaser.Loader.Events.PROGRESS, this.updateProgress, this)
    const job = this.job
    this.job = undefined
    this.scene.stop()
    job?.finish(this.assetsReady())
  }

  private updateProgress(progress: number) {
    if (!this.job) return
    this.job.progress = progress
    this.job.report?.(progress)
  }

  assetsReady() {
    const { biome } = this
    if (this.group === 'tavern') return tavernAssetsReady(this, biome)
    const textures = [
      `${biome}-terrain`, `${biome}-tavern-exterior`, worlds[biome].enemySheet.key,
      'hero', 'spells', trainingDummyKey, hudIconsKey,
    ]
    return this.cache.tilemap.exists(`${biome}-map`) && textures.every(key => this.textures.exists(key))
  }
}
