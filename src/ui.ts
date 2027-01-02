import { GameMusic, playSound } from './scenes/audio'
import Phaser from 'phaser'
import { battleRules } from './game/battle'
import { answerFor, skillLabel, spells, spellDamage, spellName, taskFor } from './game/math'
import type { Attempt, Difficulty, Skill, Spell } from './game/math'
import { arithmeticSigns, compareKeys, comparisonHint, helpControl, multiplicationHint, numberKeys, numberLine, Question } from './game/question'
import { collectLoot, completed, enterBiome, hasPendingSpellPage, levelProgress, lootAt, lose, maxHealth, placePuzzlePiece, potionCost, roomCost, SaveStore, win } from './game/save'
import { puzzles } from './game/puzzle'
import { biomes, firstBiome, isPlayable, neighborBiome, worlds } from './game/world'
import type { Enemy, Point, WorldConfig, WorldId } from './game/world'
import type World from './scenes/world'
import { inventoryFrame } from './scenes/actions'
import type Actions from './scenes/actions'
import { prepareWorldArt, viewWidth, viewHeight } from './scenes/art'
import { biomeLoaderKey } from './scenes/biome-loader'
import type BiomeLoader from './scenes/biome-loader'
import type { CanvasAction, TavernInventory } from './scenes/actions'
import { tavernObjects } from './scenes/tavern'
import type Tavern from './scenes/tavern'
import type { TavernArea } from './scenes/tavern'
import type Hud from './scenes/hud'
import type Quiz from './scenes/quiz'
import type Puzzle from './scenes/puzzle'
import type { Arena, Lesson } from './scenes/arena'
import { projectileFor } from './scenes/sprites'
import type { Projectile } from './scenes/sprites'
import { TravelOverlay } from './travel-overlay'

type Screen = 'world' | 'battle' | 'tavern' | 'practice' | 'spellbook' | 'worldmap' | 'puzzle'
type Phase = 'choose' | 'attack' | 'guard'
interface Battle {
  enemy: Enemy
  hp: number
  rules: ReturnType<typeof battleRules>
}
type TravelDestination = ({ group: 'world'; position: Point } | { group: 'tavern'; area: TavernArea }) & { biome: WorldId }
type TravelRequest = TravelDestination & {
  phase: 'loading' | 'failed' | 'switching'
}

const get = (id: string) => document.getElementById(id)!
const button = (action: string, label: string, disabled = false, primary = false) =>
  `<button type="button" data-action="${action}" ${disabled ? 'disabled' : ''} ${primary ? 'class="primary"' : ''}>${label}</button>`
const moves: Record<string, [number, number]> = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] }
const keys: Record<string, string> = { ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right', w: 'up', a: 'left', s: 'down', d: 'right', ц: 'up', ф: 'left', ы: 'down', в: 'right' }

export class GameUI {
  private game: Phaser.Game
  private store: SaveStore
  private music: GameMusic
  private screen: Screen = 'world'
  private tavernArea: TavernArea = 'bar'
  private restedAtHearth = false
  private tavernMenu: 'bartender' | 'safe' | undefined
  private practiceSkill: Skill = 'compare'
  private phase: Phase = 'choose'
  private animating = false
  private enemyPreparing = false
  private battle: Battle | undefined
  private question: Question | undefined
  private lastQuestion: Question | undefined
  private selectedPuzzlePiece?: string
  private puzzleReturnScreen: 'world' | 'tavern' = 'world'
  private heldMovement = new Map<string, string>()
  private notice = ''
  private noticeRevision = 0
  private travelOverlay = new TravelOverlay()
  private travelRequest?: TravelRequest
  private prefetching?: Promise<boolean>
  private modal = document.createElement('dialog')
  private page: 'settings' | 'stats' = 'settings'

  constructor(game: Phaser.Game, store: SaveStore) {
    this.game = game
    this.store = store
    this.music = new GameMusic(game)
    game.scene.start('Quiz')
    game.scene.start('Actions')
    game.events.on('canvas-action', (action: string) => this.run(action))
    game.events.on('quiz-action', (action: string) => this.run(action))
    game.events.on('spell-selected', (skill: Skill) => this.run(skill))
    this.modal.setAttribute('aria-labelledby', 'dialog-title')
    get('app').append(this.modal)
    get('menu').innerHTML = button('stats', 'Статистика') + button('settings', 'Настройки')
    game.events.on('world-landmark', (action: string) => this.useLandmark(action))
    game.events.on('encounter', (enemy?: Enemy, ambush?: boolean) => this.encounter(enemy, ambush))
    game.events.on('loot-pickup', (point: Point) => this.pickUpLoot(point))
    this.world.events.once(Phaser.Scenes.Events.CREATE, () => game.scene.start('Hud'))
    this.world.events.on(Phaser.Scenes.Events.CREATE, () => {
      this.world.time.delayedCall(600, () => {
        const biome = this.save.biome
        void this.biomeLoader(biome, 'tavern').request()
        void this.prefetchNeighbor(biome)
      })
    })
    this.modal.addEventListener('close', () => this.world.lock(this.screen !== 'world' || !!this.travelRequest))
    this.modal.addEventListener('change', event => this.changeSetting(event))
    this.modal.addEventListener('input', event => {
      const input = event.target as HTMLInputElement
      if (input.id === 'music-volume') this.syncMusic(input.valueAsNumber / 100)
    })
    get('app').addEventListener('click', event => {
      const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]')
      if (target) this.run(target.dataset.action!)
    })
    document.addEventListener('pointerdown', event => this.dismissInventoryOutside(event), { capture: true, passive: true })
    document.addEventListener('keydown', event => this.keydown(event))
    document.addEventListener('keyup', event => {
      if (this.heldMovement.delete(event.code || event.key)) this.updateDirection()
    })
    window.addEventListener('blur', () => this.clearMovement())
    this.render()
  }

  private dismissInventoryOutside(event: PointerEvent) {
    if (this.screen !== 'tavern' || this.modal.open || !this.tavernMenu) return
    if (event.target instanceof Element && event.target.closest('#panel')) return

    if (event.target === this.game.canvas) {
      const canvas = this.game.canvas.getBoundingClientRect()
      const x = (event.clientX - canvas.left) * viewWidth / canvas.width
      const y = (event.clientY - canvas.top) * viewHeight / canvas.height
      if (Math.abs(x - inventoryFrame.x) <= inventoryFrame.width / 2 &&
          Math.abs(y - inventoryFrame.y) <= inventoryFrame.height / 2) return
    }
    this.run('close-inventory')
  }

  private get choosingSpell() { return this.screen === 'battle' && this.phase === 'choose' && !this.question && !this.animating }
  private get quiz() { return this.game.scene.getScene('Quiz') as Quiz }
  private get canDrinkHere() {
    return this.screen === 'world' || this.screen === 'tavern'
  }

  private get knownSpells(): Skill[] {
    return (Object.keys(spells) as Skill[]).filter(skill => this.save.spellRanks[skill])
  }

  private spellFor(skill: Skill): Spell {
    return { skill, rank: this.save.spellRanks[skill] ?? 1 }
  }

  private get canToggleBook() {
    return this.screen === 'world' || this.screen === 'practice' || this.screen === 'spellbook'
  }

  private get tavernScene() { return this.game.scene.getScene('Tavern') as Tavern }
  private get save() { return this.store.state }
  private get world() { return this.game.scene.getScene('World') as World }
  private get config(): WorldConfig { return worlds[this.save.biome] }
  private get puzzle() { return puzzles[this.save.biome] }
  private get canTogglePuzzle() {
    return !!this.puzzle && !this.animating && (this.screen === 'world' || this.screen === 'tavern' || this.screen === 'puzzle')
  }
  private get inTavern() {
    return this.screen === 'tavern' || (this.screen === 'puzzle' && this.puzzleReturnScreen === 'tavern')
  }
  private get progress() { return levelProgress(this.save) }
  private get tavern() { return this.config.map.location('tavern') }
  private get bedside() { return { x: this.tavern.x, y: this.tavern.y + 1 } }

  private useLandmark(action: string) {
    if (this.travelRequest || this.screen !== 'world' || this.modal.open || !this.world.ready) return
    this.clearMovement()
    if (action === 'worldmap') {
      this.world.lock(true)
      this.game.scene.sleep('World')
      this.screen = 'worldmap'
      this.notice = ''
      this.game.scene.start('WorldMap', { current: this.save.biome, visited: this.save.visited })
    } else if (action === 'locked-gate') {
      const gate = this.config.gate
      this.notice = gate && hasPendingSpellPage(this.progress.drops, gate.opensAfter)
        ? 'Подбери страницу с заклинанием, чтобы открыть ворота.' : gate?.message ?? ''
      this.noticeRevision++
    } else if (action.startsWith('passage:')) {
      const target = action.slice(8)
      const next = neighborBiome(this.save.biome, 1)
      if (target === next?.id && !completed(this.save)) {
        const guardian = this.config.enemies.find(enemy => enemy.boss === 'final')
        this.notice = guardian && hasPendingSpellPage(this.progress.drops, guardian.id)
          ? 'Подбери страницу, которую уронил хранитель, чтобы открыть проход.' : 'Сначала победи хранителя этого биома.'
      } else if (!isPlayable(target)) {
        this.notice = 'Путь в этот биом пока закрыт. Локация ещё готовится.'
      } else if (target === next?.id || target === neighborBiome(this.save.biome, -1)?.id) {
        const map = worlds[target].map
        const arrival = target === next?.id ? map.location('spawn') : map.location('exit-next')
        this.travel({ group: 'world', biome: target, position: arrival })
      }
      this.noticeRevision++
    }
    this.render(true)
  }

  private travelFromMap(target: string) {
    if (this.screen !== 'worldmap') return
    if (!isPlayable(target)) this.notice = 'Этот биом пока недоступен. Локация ещё готовится.'
    else if (!this.save.visited.includes(target)) this.notice = 'Сначала открой этот биом и доберись до него пешком.'
    else if (target === this.save.biome) this.returnWorld()
    else {
      const tavern = worlds[target].map.location('tavern')
      this.travel({ group: 'world', biome: target, position: { x: tavern.x, y: tavern.y + 1 } })
    }
    this.noticeRevision++
  }

  private biomeLoader(biome: WorldId, group: TravelRequest['group'] = 'world') {
    return this.game.scene.getScene(biomeLoaderKey(biome, group)) as BiomeLoader
  }

  private async prefetchNeighbor(origin: WorldId) {
    if (this.prefetching) await this.prefetching
    if (this.prefetching || this.travelRequest || this.screen !== 'world' || this.save.biome !== origin) return

    const neighbor = neighborBiome(origin, 1) ?? neighborBiome(origin, -1)
    if (!neighbor || !isPlayable(neighbor.id)) return
    const target = neighbor.id
    this.prefetching = this.biomeLoader(target).request()
    try {
      const ready = await this.prefetching
      if (ready && (this.save.biome === origin || this.save.biome === target)) {
        void this.biomeLoader(target, 'tavern').request()
      }
    }
    finally { this.prefetching = undefined }
  }

  private travel(destination: TravelDestination) {
    if (this.travelRequest) return
    this.clearMovement()
    this.world.lock(true)
    this.travelRequest = { ...destination, phase: 'loading' }
    void this.loadTravel(this.travelRequest)
  }

  private async loadTravel(request: TravelRequest) {
    const { biome, group } = request
    const config = worlds[biome]
    const name = group === 'tavern' ? config.tavern.name : config.name
    request.phase = 'loading'
    this.travelOverlay.show(name)
    try {
      const ready = await this.biomeLoader(biome, group).request(progress => {
        if (this.travelRequest === request) this.travelOverlay.updateProgress(progress)
      })
      if (this.travelRequest !== request) return
      if (!ready) throw new Error(`Incomplete ${group} assets for ${biome}`)
      if (group === 'world') prepareWorldArt(this.world, biome)
    } catch (error) {
      if (this.travelRequest !== request) return
      console.warn('Location loading failed', error)
      request.phase = 'failed'
      this.travelOverlay.showError(name)
      return
    }

    request.phase = 'switching'
    this.travelOverlay.holdFrame(this.game.canvas)
    if (request.group === 'tavern') {
      this.tavernScene.events.once(Phaser.Scenes.Events.CREATE, () => {
        this.tavernScene.events.once(Phaser.Scenes.Events.RENDER, () => this.finishTravel())
      })
      this.openTavern(request.area)
      return
    }
    const world = this.world
    world.events.once(Phaser.Scenes.Events.CREATE, () => {
      world.lock(true)
      world.events.once(Phaser.Scenes.Events.RENDER, () => {
        this.store.update(save => enterBiome(save, biome))
        this.finishTravel()
      })
    })
    this.startWorld(request.position, `Ты прибыл в локацию «${name}».`, biome)
  }

  private finishTravel() {
    this.travelRequest = undefined
    this.travelOverlay.hide()
    this.world.lock(this.screen !== 'world')
    this.render(true)
  }

  private startWorld(position: Point, notice: string, biome = this.save.biome) {
    const scene = this.overlayScene
    if (scene) this.game.scene.stop(scene)
    if (this.screen === 'puzzle' && this.puzzleReturnScreen === 'tavern') this.game.scene.stop('Tavern')
    this.screen = 'world'
    this.tavernMenu = undefined
    this.question = undefined
    this.battle = undefined
    this.notice = notice
    this.world.restart({
      biome, position, progress: levelProgress(this.save, biome), motion: this.save.motion,
      assetsLoaded: this.travelRequest?.phase === 'switching',
    })
  }

  private get overlayScene() {
    return { world: '', battle: 'Arena', practice: 'Lesson', spellbook: 'Spellbook', tavern: 'Tavern', worldmap: 'WorldMap', puzzle: 'Puzzle' }[this.screen]
  }

  private encounter(enemy?: Enemy, ambush = false) {
    if (this.travelRequest || this.screen !== 'world' || this.modal.open) return
    this.clearMovement()
    this.notice = enemy && ambush ? `${enemy.name} заметил героя и напал.` : ''
    if (!enemy) {
      this.enterTavern('bar')
    } else {
      this.screen = 'battle'
      const rules = battleRules(enemy, this.save.difficulty, this.save.attempts)
      this.battle = { enemy, rules, hp: rules.hp }
      this.phase = 'choose'
      this.openScene('Arena', enemy.appearance)
      playSound(this.game, 'battleStart', this.save.soundVolume)
      if (rules.enemyStarts) this.enemyTurn('Противник ходит первым.')
    }
    this.render(true)
  }

  private enterTavern(area: TavernArea) {
    const biome = this.save.biome
    if (!this.biomeLoader(biome, 'tavern').assetsReady()) {
      this.travel({ group: 'tavern', biome, area })
      return
    }
    this.openTavern(area)
  }

  private openTavern(area: TavernArea) {
    this.clearMovement()
    if (this.screen === 'tavern') this.game.scene.stop('Tavern')
    else {
      this.restedAtHearth = false
      this.world.lock(true)
      this.game.scene.sleep('World')
    }
    this.screen = 'tavern'
    this.tavernArea = area
    this.tavernMenu = undefined
    this.game.scene.start('Tavern', { area, motion: this.save.motion, biome: this.save.biome })
  }

  private openScene(scene: 'Arena' | 'Lesson', enemy?: Enemy['appearance']) {
    this.world.lock(true)
    this.game.scene.sleep('World')
    this.game.scene.start(scene, {
      enemy, enemySheet: this.world.enemySheet, biome: this.save.biome,
      enemyMaxHealth: this.battle?.rules.hp, motion: this.save.motion,
    })
  }

  private returnWorld(notice = '', respawn = false) {
    if (this.screen === 'battle') this.world.allowRetreat()
    if (this.screen === 'tavern') this.clearMovement()
    const scene = this.overlayScene
    if (scene) {
      this.game.scene.stop(scene)
      this.game.scene.wake('World')
    }
    this.screen = 'world'
    this.tavernMenu = undefined
    this.question = undefined
    this.battle = undefined
    if (respawn) this.world.relocate(this.progress.checkpoint ? this.bedside : this.config.map.location('spawn'))
    this.world.sync(this.progress)
    this.world.lock(this.modal.open)
    this.notice = notice
  }

  private openSpellbook() {
    this.clearMovement()
    this.world.lock(true)
    if (this.screen === 'world') this.game.scene.sleep('World')
    if (this.screen === 'practice') this.game.scene.stop('Lesson')
    this.screen = 'spellbook'
    this.question = undefined
    this.notice = ''
    this.game.scene.start('Spellbook', { known: this.knownSpells.map(skill => this.spellFor(skill)) })
  }

  private openPuzzle() {
    this.puzzleReturnScreen = this.screen === 'tavern' ? 'tavern' : 'world'
    this.clearMovement()
    if (this.puzzleReturnScreen === 'tavern') this.game.scene.sleep('Tavern')
    else {
      this.world.lock(true)
      this.game.scene.sleep('World')
    }
    this.selectedPuzzlePiece = undefined
    this.notice = ''
    this.screen = 'puzzle'
    this.game.scene.start('Puzzle', { biome: this.save.biome, progress: this.progress.puzzle, motion: this.save.motion })
  }

  private closePuzzle() {
    if (this.puzzleReturnScreen === 'world') {
      this.returnWorld()
      return
    }
    this.game.scene.stop('Puzzle')
    this.screen = 'tavern'
    this.notice = ''
    this.game.scene.wake('Tavern')
  }

  private selectPuzzlePiece(id: string) {
    const { found, placed } = this.progress.puzzle
    if (!found.includes(id) || placed.includes(id)) return
    this.selectedPuzzlePiece = id
    this.notice = ''
  }

  private choosePuzzleSlot(id: string) {
    const piece = this.selectedPuzzlePiece
    if (!piece || !this.puzzle?.pieces.some(slot => slot.enemyId === id)) return
    if (piece !== id) {
      this.notice = 'Попробуй другое место.'
      return
    }
    this.store.update(save => placePuzzlePiece(save, piece))
    this.selectedPuzzlePiece = undefined
    this.notice = ''
  }

  private startPractice(skill: Skill) {
    this.game.scene.stop('Spellbook')
    this.screen = 'practice'
    this.practiceSkill = skill
    this.game.scene.start('Lesson', { motion: this.save.motion, biome: this.save.biome })
    this.notice = ''
    this.startQuestion(skill, 'attack')
  }

  private startQuestion(skill: Skill, phase: Phase) {
    this.phase = phase
    const spell: Spell = phase === 'guard' ? { skill, rank: 1 } : this.spellFor(skill)
    this.question = new Question(taskFor(spell, this.save.difficulty, this.save.attempts, this.lastQuestion?.task), this.screen === 'practice')
    this.lastQuestion = this.question
  }

  private prepareEnemyTurn(message: string) {
    this.notice = message
    this.enemyPreparing = true
    this.animating = true
    window.setTimeout(() => {
      this.enemyPreparing = false
      this.animating = false
      this.enemyTurn(message)
      this.render(true)
    }, 500)
  }

  private enemyTurn(message: string) {
    const battle = this.battle!
    if (Math.random() < battle.rules.guardChance) {
      this.notice = (message ? message + ' ' : '') + 'Реши пример самостоятельно, чтобы отразить удар.'
      this.startQuestion('compare', 'guard')
      return
    }
    this.animateCast('enemy', 'hit', () => this.takeHit(), battle.rules.damage)
  }

  private animateCast(kind: Projectile | 'enemy', outcome: 'hit' | 'miss' | 'blocked', done: () => void, damage = 0, exiting = false) {
    const sound = outcome === 'blocked' ? 'shield' : outcome === 'miss' ? 'miss' : kind === 'enemy' ? 'enemy'
      : kind === 'compare' || kind === 'compare-upgrade' ? 'compare' : 'addition'
    playSound(this.game, sound, this.save.soundVolume)
    if (!this.game.scene.isActive('Arena')) {
      done()
      return
    }

    const arena = this.game.scene.getScene('Arena') as Arena
    const incoming = kind === 'enemy'
    const enemyHp = this.battle?.hp
    const linger = damage > 0 && (exiting || (incoming ? this.save.hp <= damage : this.battle!.hp <= 0))
    const finish = () => {
      this.animating = false
      done()
      this.render(true)
    }
    if (!this.save.motion) {
      const duration = damage > 0 ? arena.showDamage(incoming, damage, false, enemyHp) : 0
      if (linger) {
        this.animating = true
        arena.time.delayedCall(duration, finish)
      } else done()
      return
    }

    this.animating = true
    this.render()
    arena.cast(kind, outcome, damage, linger, finish, enemyHp)
  }

  private takeHit(attempt?: Attempt, fleeing = false) {
    const battle = this.battle!
    const hp = this.save.hp - battle.rules.damage
    this.store.update(save => {
      if (attempt) save.attempts.push(attempt)
      if (hp <= 0) lose(save, battle.enemy)
      else save.hp = hp
    })
    if (hp <= 0) {
      const place = this.progress.checkpoint ? 'в таверне' : 'у входа в локацию'
      this.returnWorld(`Ты приходишь в себя ${place}. Здоровье восстановилось. ${battle.enemy.name} забрал монеты и зелья из сумки. Победи его, чтобы вернуть их.`, true)
      if (this.progress.checkpoint) this.enterTavern('room')
      return
    }
    if (fleeing) this.returnWorld('Герой отступил.')
    else {
      this.phase = 'choose'
      this.notice = ''
    }
  }

  private submit(value: string) {
    const question = this.question
    if (!question || !value) return
    const guard = this.phase === 'guard'
    const attempt = question.submit(value, guard)
    if (!attempt) {
      this.notice = question.task.skill === 'compare'
        ? 'Попробуй ещё раз. Сосчитай кружки.'
        : question.task.skill === 'multiply' ? 'Попробуй ещё раз. Сосчитай предметы в группах.'
          : 'Попробуй ещё раз. Числовая прямая поможет.'
      this.render(true)
      return
    }
    this.question = undefined
    const damage = attempt.solved ? spellDamage(attempt, this.save.biome === firstBiome) : 0
    if (this.screen === 'practice') {
      this.store.update(save => save.attempts.push(attempt))
      this.notice = attempt.solved ? 'Верно! Заклинание сработало.' : 'Разберём другой пример. Снова можно открыть подсказку.'
      this.phase = 'choose'
      if (attempt.solved) {
        playSound(this.game, attempt.skill === 'compare' ? 'compare' : 'addition', this.save.soundVolume)
        const lesson = this.game.scene.getScene('Lesson') as Lesson
        this.animating = true
        lesson.demonstrate(projectileFor(attempt), damage, this.save.motion, () => {
          this.animating = false
          this.render(true)
        })
      }
    } else if (guard) {
      if (attempt.solved) {
        this.store.update(save => save.attempts.push(attempt))
        this.animateCast('enemy', 'blocked', () => {
          this.notice = 'Верно. Герой отразил удар.'
          this.phase = 'choose'
        })
      } else this.animateCast('enemy', 'hit', () => this.takeHit(attempt), this.battle!.rules.damage)
    } else {
      const battle = this.battle!
      battle.hp -= damage
      const dropPoint = battle.hp <= 0 ? this.world.lootPosition(battle.enemy) : undefined
      this.store.update(save => {
        save.attempts.push(attempt)
        if (dropPoint) win(save, battle.enemy, dropPoint)
      })
      this.animateCast(projectileFor(attempt), attempt.solved ? 'hit' : 'miss', () => {
        if (battle.hp <= 0) {
          this.returnWorld(this.victoryNotice(battle.enemy))
        } else {
          const correct = attempt.skill === 'compare' ? `${attempt.a} ${answerFor(attempt)} ${attempt.b}. ` : ''
          this.prepareEnemyTurn(damage ? '' : `${correct}Заклинание рассеялось.`)
        }
      }, damage)
    }
    this.render(true)
  }

  private victoryNotice(enemy: Enemy) {
    const messages = [`${enemy.name} побеждён.`]
    if (enemy.boss === 'final' && !neighborBiome(this.save.biome, 1)) messages.push('Все семь биомов пройдены!')
    if (enemy.boss) messages.push('Здоровье восстановилось.')
    if (this.progress.drops.some(drop => drop.enemyId === enemy.id)) messages.push('Подойди к добыче, чтобы подобрать её.')
    this.noticeRevision++
    return messages.join(' ')
  }

  private pickUpLoot(point: Point) {
    if (this.screen !== 'world' || this.modal.open || this.travelRequest) return
    const drops = lootAt(this.progress.drops, point)
    if (!drops.length) return

    const foundBefore = this.progress.puzzle.found.length
    this.store.update(save => collectLoot(save, point))
    this.world.sync(this.progress)
    this.world.showPickup(drops)

    const messages: string[] = []
    for (const drop of drops) {
      if (!drop.spellPage) continue
      const enemy = this.config.enemies.find(enemy => enemy.id === drop.enemyId)
      const spell = enemy?.spellReward
      if (!spell) continue
      const change = spell.rank === 2 ? 'Улучшено' : 'Открыто'
      messages.push(`${change} заклинание «${spellName(spell)}». ${skillLabel(spell)}.`)
      if (enemy.id === this.config.gate?.opensAfter) messages.push('Ворота кальдеры открылись.')
      else if (enemy.boss === 'final' && neighborBiome(this.save.biome, 1)) messages.push('Проход в следующий биом открыт.')
    }
    const found = this.progress.puzzle.found.length
    const total = this.puzzle?.pieces.length
    if (total && found > foundBefore) {
      messages.push(found === total ? 'Все детали найдены! Открой пазл, чтобы собрать картину.' :
        found - foundBefore === 1 ? `Найдена деталь пазла (${found}/${total}).` : `Найдены детали пазла (${found}/${total}).`)
    }
    this.notice = messages.join('\n')
    this.noticeRevision++
    this.render()
  }

  private run(action: string) {
    const travel = this.travelRequest
    if (travel) {
      if (action === 'travel-retry' && travel.phase === 'failed') void this.loadTravel(travel)
      if (action === 'travel-stay' && travel.phase !== 'switching') this.finishTravel()
      return
    }
    if (this.animating || (this.screen === 'world' && !this.world.ready)) return
    if (action === 'settings' || action === 'stats') {
      this.page = action
      this.clearMovement()
      this.world.lock(true)
      this.renderModal()
      if (!this.modal.open) this.modal.showModal()
      return
    }
    if (this.modal.open) {
      if (action === 'close') this.modal.close()
      if (action === 'export') this.exportStats()
      if ((action === 'restart' || action === 'reset-all') && this.page === 'settings') {
        const resetAll = action === 'reset-all'
        const message = resetAll
          ? 'Начать игру заново? Прогресс, учебная статистика и настройки будут сброшены.'
          : 'Начать игру заново? Игровой прогресс будет сброшен, учебная статистика и настройки сохранятся.'
        if (confirm(message)) this.restartGame(resetAll)
      }
      if (action === 'reset' && confirm('Сбросить учебную статистику?')) {
        this.store.update(save => { save.attempts = [] })
        this.renderModal()
        this.render()
      }
      return
    }
    if (action in moves) {
      if (this.screen === 'world') this.world.move(...moves[action])
      return
    }
    if (action.startsWith('answer:')) {
      this.submit(action.slice(7))
      return
    }
    if (action.startsWith('digit:') || action === 'erase' || action === 'submit') {
      this.editNumber(action)
      return
    }
    if (action === 'help' && this.question) this.question.reveal()
    const selected = this.knownSpells.find(skill => skill === action)
    if (selected) {
      if (!this.choosingSpell) return
      this.notice = ''
      this.startQuestion(selected, 'attack')
    }
    if (action.startsWith('travel:')) this.travelFromMap(action.slice(7))
    if (action === 'puzzle' || (action === 'leave' && this.screen === 'puzzle')) {
      if (this.screen === 'puzzle') this.closePuzzle()
      else if (this.canTogglePuzzle) this.openPuzzle()
      this.render(true)
      return
    }
    if (this.screen === 'puzzle') {
      if (action.startsWith('puzzle-select:')) this.selectPuzzlePiece(action.slice('puzzle-select:'.length))
      if (action.startsWith('puzzle-slot:')) this.choosePuzzleSlot(action.slice('puzzle-slot:'.length))
    }
    if (action === 'spellbook') {
      if (this.screen === 'tavern') {
        this.noticeRevision++
        this.notice = 'Нельзя использовать заклинания в таверне'
      } else if (this.screen === 'spellbook') this.returnWorld()
      else if (this.canToggleBook) this.openSpellbook()
    }
    if (action.startsWith('practice:') && this.screen === 'spellbook') {
      const skill = this.knownSpells.find(known => action === 'practice:' + known)
      if (skill) this.startPractice(skill)
    }
    if (action === 'repeat-practice' && this.screen === 'practice' && !this.question) {
      this.notice = ''
      this.startQuestion(this.practiceSkill, 'attack')
    }
    if (action === 'leave') this.returnWorld()
    if (action === 'flee' && this.battle) {
      this.question = undefined
      this.animateCast('enemy', 'hit', () => this.takeHit(undefined, true), this.battle.rules.damage, true)
    }
    if (action === 'heal') this.drinkPotion()
    if (action.startsWith('visit:') && this.screen === 'tavern') this.tavernScene.visit(action.slice(6))
    if (action.startsWith('tavern:') && this.screen === 'tavern') this.useTavernObject(action.slice(7))
    if (this.screen === 'tavern') {
      if (action === 'close-inventory') this.tavernMenu = undefined
      else this.useTavernMenu(action)
    }
    const keyboardHelp = (action === 'help' || action === 'replay') &&
      document.activeElement?.matches('.keyboard-quiz button')
    this.render(action !== 'replay' && !keyboardHelp)
    if (keyboardHelp) get('panel').querySelector<HTMLButtonElement>('[data-action="replay"], [data-action="help"]')?.focus()
  }

  private drinkPotion() {
    this.noticeRevision++
    if (!this.canDrinkHere) {
      this.notice = this.screen === 'battle' ? 'В бою нельзя пить зелья.' : 'Здесь нельзя пить зелья.'
      return
    }
    if (this.save.hp >= maxHealth) {
      this.notice = '«Мне сейчас не хочется пить».'
      return
    }
    if (!this.save.bag.potions) {
      this.notice = '«У меня нет зелий».'
      return
    }

    const gain = Math.min(16, maxHealth - this.save.hp)
    this.store.update(save => {
      save.bag.potions--
      save.hp += gain
    })
    this.notice = ''
    const scene = this.screen === 'tavern' ? this.tavernScene : this.world
    scene.showHealing(gain)
  }

  private useTavernObject(object: string) {
    if (!tavernObjects(this.tavernArea).some(entry => entry.id === object)) return
    this.clearMovement()
    this.tavernMenu = undefined
    this.notice = ''
    switch (object) {
      case 'bartender':
      case 'safe':
        this.tavernMenu = object
        break
      case 'upstairs':
        if (this.progress.roomRented) this.enterTavern('room')
        else this.notice = 'Сними комнату у бармена.'
        break
      case 'downstairs':
        this.enterTavern('bar')
        break
      case 'door':
        this.returnWorld()
        this.world.relocate(this.tavern)
        break
      case 'hearth':
        this.restAtHearth()
        break
      case 'bed':
        this.store.update(save => {
          const level = levelProgress(save)
          level.checkpoint = [...level.defeated]
          save.hp = maxHealth
        })
        this.notice = 'Ты отдохнул. Здоровье восстановлено, игра сохранена.'
        break
    }
  }

  private restAtHearth() {
    this.noticeRevision++
    if (this.restedAtHearth) {
      this.notice = '«Что-то там жарко. Пора заняться делами».'
      return
    }
    const missingHealth = maxHealth - this.save.hp
    if (missingHealth <= 0) {
      this.notice = '«У меня есть дела поважнее».'
      return
    }
    const gain = Math.min(missingHealth, 2 + Math.floor(Math.random() * 3))
    this.store.update(save => { save.hp += gain })
    this.restedAtHearth = true
    this.tavernScene.showHealing(gain)
    this.notice = 'Ты отдохнул у очага. Тебе стало лучше.'
  }

  private useTavernMenu(action: string) {
    const { bag } = this.save
    if (this.tavernMenu === 'bartender') {
      if (action === 'buy' && bag.coins >= potionCost) {
        this.store.update(save => { save.bag.coins -= potionCost; save.bag.potions++ })
        this.noticeRevision++
        this.notice = 'Зелье в сумке.'
      }
      if (action === 'rent' && !this.progress.roomRented && bag.coins >= roomCost) {
        this.store.update(save => { save.bag.coins -= roomCost; levelProgress(save).roomRented = true })
        this.notice = 'Ключ от комнаты у тебя. Поднимись по лестнице.'
      }
    }
    if (this.tavernMenu !== 'safe') return
    const [operation, item] = action.split(':')
    if ((operation !== 'deposit' && operation !== 'withdraw') || (item !== 'coins' && item !== 'potions')) return
    const deposit = operation === 'deposit'
    const source = deposit ? this.save.bag : this.save.safe
    if (!source[item]) return
    this.store.update(save => {
      const [from, to] = deposit ? [save.bag, save.safe] : [save.safe, save.bag]
      to[item] += from[item]
      from[item] = 0
    })
    this.noticeRevision++
    this.notice = deposit ? 'Вещи в сейфе.' : 'Вещи в сумке.'
  }

  private editNumber(action: string) {
    if (!this.question || this.question.task.skill === 'compare') return
    if (action === 'submit') { this.submit(this.question.value); return }
    this.question.value = action === 'erase' ? this.question.value.slice(0, -1) :
      (this.question.value + action.slice(6)).slice(0, 2)
    this.quiz.updateValue(this.question)
    get('answer-value').textContent = this.question.value || '?'
    const submit = get('panel').querySelector<HTMLButtonElement>('[data-action="submit"]')
    if (submit) submit.disabled = !this.question.value
  }

  private updateDirection() {
    const held = new Set(this.heldMovement.values())
    const scene = this.screen === 'tavern' ? this.tavernScene : this.world
    scene.setDirection(
      Number(held.has('right')) - Number(held.has('left')),
      Number(held.has('down')) - Number(held.has('up')),
    )
  }

  private clearMovement() {
    this.heldMovement.clear()
    this.updateDirection()
  }

  private keydown(event: KeyboardEvent) {
    if (this.travelRequest) {
      if (event.key === 'Escape') {
        event.preventDefault()
        this.run('travel-stay')
      }
      return
    }
    if (this.modal.open || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target as Element | null)?.matches('input, select, textarea')) return
    if (event.key === 'Escape' && this.screen === 'tavern' && this.tavernMenu && !event.defaultPrevented) {
      this.run('close-inventory')
      return
    }
    if (event.key === 'Escape' && this.screen === 'puzzle' && !event.defaultPrevented) {
      event.preventDefault()
      this.run('leave')
      return
    }
    let action: string | undefined
    if (this.screen === 'world' || this.screen === 'tavern') {
      const direction = keys[event.key.toLowerCase()] ?? keys[event.key]
      if (!direction) return
      event.preventDefault()
      if (!event.repeat) {
        if (this.screen === 'tavern' && this.tavernMenu) this.run('close-inventory')
        this.heldMovement.set(event.code || event.key, direction)
        this.updateDirection()
      }
      return
    }
    if (this.choosingSpell && /^[1-9]$/.test(event.key)) action = this.knownSpells[Number(event.key) - 1]
    else if (this.question?.task.skill === 'compare') {
      const answer = compareKeys.find(key => key.label === event.key || key.shortcuts.includes(event.key))
      if (!answer) return
      event.preventDefault()
      if (!event.repeat) this.run(answer.action)
      return
    } else if (this.question) {
      if (/^[0-9]$/.test(event.key)) action = 'digit:' + event.key
      if (event.key === 'Backspace') action = 'erase'
      if (event.key === 'Enter' && this.question.value &&
          (!(event.target as Element | null)?.closest('button') ||
           (event.target as Element).closest('[data-action^="digit:"], [data-action="erase"]'))) action = 'submit'
    }
    if (action) { event.preventDefault(); this.run(action) }
  }

  private syncMusic(volume = this.save.musicVolume) {
    const track = this.screen === 'battle' ? 'combat' : this.inTavern ? 'guilds' : 'inside'
    this.music.update(track, volume)
  }

  private render(focus = false) {
    this.syncMusic()
    const { hp, bag } = this.save
    const { defeated } = this.progress
    const { battle } = this
    if (this.screen === 'puzzle') {
      const puzzle = this.game.scene.getScene('Puzzle') as Puzzle
      puzzle.updatePuzzle(this.progress.puzzle, this.selectedPuzzlePiece, this.notice, this.save.motion)
    }
    const ordinary = this.config.enemies.filter(enemy => !enemy.boss)
    const defeatedOrdinary = ordinary.filter(enemy => defeated.includes(enemy.id)).length
    const known = this.knownSpells.map(skill => this.spellFor(skill))
    const hud = this.game.scene.getScene('Hud') as Hud
    const puzzle = {
      found: this.puzzle ? this.progress.puzzle.found.length : 0,
      total: this.puzzle?.pieces.length ?? 0,
      canToggle: this.canTogglePuzzle,
    }
    hud.updateHud({ hp, coins: bag.coins, potions: bag.potions, known, choosingSpell: this.choosingSpell, puzzle })
    const enemySummary = battle ? ` Здоровье противника ${Math.max(0, battle.hp)} из ${battle.rules.hp}.` : ''
    const summary = `Здоровье ${hp} из ${maxHealth}. Монеты ${bag.coins}. Зелья ${bag.potions}. Страницы ${known.length}. Детали пазла ${puzzle.found} из ${puzzle.total}.` + enemySummary
    if (get('hud').textContent !== summary) get('hud').textContent = summary
    this.quiz.show(this.question, this.phase === 'guard', this.save.motion)
    const actions = this.canvasActions()
    const actionScene = this.game.scene.getScene('Actions') as Actions
    const inventory = this.tavernInventory()
    actionScene.show({
      screen: this.screen, question: !!this.question,
      notice: this.screen === 'puzzle' || (this.animating && !this.enemyPreparing) ? '' : this.notice,
      motion: this.save.motion, actions, inventory, noticeRevision: this.noticeRevision,
    })
    get('location').textContent = this.screen === 'tavern' ? (this.tavernArea === 'room' ? 'Комната в таверне' : this.config.tavern.name) : battle ? 'Поляна поединков' : this.screen === 'practice' ? 'Учебная поляна' : this.screen === 'spellbook' ? 'Книга заклинаний' : this.screen === 'worldmap' ? 'Карта мира' : this.screen === 'puzzle' ? this.puzzle?.title ?? 'Пазл' : this.config.name
    get('map-status').textContent = battle ? battle.enemy.name : this.screen === 'practice' ? spellName(this.spellFor(this.practiceSkill)) : this.screen === 'world' ? `Враги ${defeatedOrdinary} / ${ordinary.length}` : ''
    get('storage').textContent = this.store.available ? 'Прогресс хранится в этом браузере.' : 'Браузер не смог сохранить прогресс. Он доступен до закрытия страницы.'
    const controls = get('controls')
    if (controls.dataset.screen !== this.screen) {
      controls.dataset.screen = this.screen
      controls.innerHTML = this.screen === 'world' ? `<span>Стрелки, WASD или касание карты</span>
        <div class="directions" aria-label="Движение">${[['left', 'Влево', '←'], ['up', 'Вверх', '↑'], ['down', 'Вниз', '↓'], ['right', 'Вправо', '→']].map(([key, title, symbol]) =>
          `<button type="button" data-action="${key}" aria-label="${title}">${symbol}</button>`).join('')}</div>` :
        this.screen === 'tavern' ? '<span>Стрелки, WASD или касание пола</span>' : ''
    }
    get('panel').innerHTML = this.panelContent(actions, inventory)
    const busy = this.animating || !!this.travelRequest
    get('panel').setAttribute('aria-busy', String(busy))
    for (const control of get('menu').querySelectorAll('button')) control.disabled = busy
    if (focus && !this.travelRequest) get('panel').querySelector<HTMLElement>('[tabindex="-1"]')?.focus({ preventScroll: true })
  }

  private canvasActions(): CanvasAction[] {
    if (this.animating) return []
    if (this.screen === 'battle') return [{ id: 'flee', label: 'Отступить' }]
    if (this.screen === 'practice') {
      const book = { id: 'spellbook', label: 'К заклинаниям' }
      return this.question ? [book] : [{ id: 'repeat-practice', label: 'Следующий пример' }, book]
    }
    return this.screen === 'spellbook' || this.screen === 'worldmap' || this.screen === 'puzzle' ? [{ id: 'leave', label: 'Вернуться в игру' }] : []
  }

  private tavernInventory(): TavernInventory | undefined {
    if (this.screen !== 'tavern' || !this.tavernMenu) return
    const { bag, safe } = this.save
    const { roomRented } = this.progress
    if (this.tavernMenu === 'safe') {
      return {
        player: {
          title: 'Герой',
          slots: [
            { item: 'coin', amount: bag.coins, action: { id: 'deposit:coins', label: `Положить монеты · ${bag.coins}` } },
            { item: 'potion', amount: bag.potions, action: { id: 'deposit:potions', label: `Положить зелья · ${bag.potions}` } },
          ],
        },
        other: {
          title: 'Сейф',
          slots: [
            { item: 'coin', amount: safe.coins, action: { id: 'withdraw:coins', label: `Забрать монеты · ${safe.coins}` } },
            { item: 'potion', amount: safe.potions, action: { id: 'withdraw:potions', label: `Забрать зелья · ${safe.potions}` } },
          ],
        },
      }
    }
    return {
      player: {
        title: 'Герой',
        slots: [
          { item: 'coin', amount: bag.coins },
          { item: 'potion', amount: bag.potions },
          { item: 'key', amount: roomRented ? 1 : 0 },
        ],
      },
      other: {
        title: 'Бармен',
        slots: [
          { item: 'potion', amount: '∞', price: potionCost,
            action: { id: 'buy', label: `Купить зелье · ${potionCost} монеты`, disabled: bag.coins < potionCost } },
          { item: 'key', amount: roomRented ? 0 : 1, price: roomCost,
            action: { id: 'rent', label: `Купить ключ · ${roomCost} монеты`, disabled: bag.coins < roomCost } },
        ],
      },
    }
  }

  private panelContent(actions: CanvasAction[], inventory?: TavernInventory) {
    const title = this.screen === 'tavern' ? (this.tavernArea === 'room' ? 'Комната в таверне' : this.config.tavern.name) : this.battle?.enemy.name ??
      (this.screen === 'practice' ? spellName(this.spellFor(this.practiceSkill)) : this.screen === 'spellbook' ? 'Книга заклинаний' : this.screen === 'worldmap' ? 'Карта мира' : this.screen === 'puzzle' ? this.puzzle?.title ?? 'Пазл' : this.config.name)
    const note = this.notice ? `<p role="status">${this.notice}</p>` : ''
    return `<h2 tabindex="-1">${title}</h2>${note}
      ${this.screen === 'tavern' ? tavernObjects(this.tavernArea).map(object =>
        button('visit:' + object.id, object.label)).join('') : ''}
      ${inventory ? [inventory.player, inventory.other].map(side => `<div aria-label="${side.title}">
          ${side.slots.filter(slot => slot.amount && slot.action).map(({ action }) =>
            button(action!.id, action!.label, action!.disabled)).join('')}
        </div>`).join('') + button('close-inventory', 'Закрыть инвентарь') : ''}
      ${this.choosingSpell ? `<div class="keyboard-spells" aria-label="Заклинания">
        ${this.knownSpells.map(skill => this.spellButton(skill, skill)).join('')}
      </div>` : ''}
      ${this.question ? this.questionContent() : ''}
      ${this.screen === 'spellbook' ? this.knownSpells.map(skill => this.spellButton('practice:' + skill, skill)).join('') : ''}
      ${this.screen === 'worldmap' ? biomes.map(biome => button('travel:' + biome.id, biome.name)).join('') : ''}
      ${this.screen === 'puzzle' ? this.puzzleControls() : ''}
      ${this.screen === 'world' || this.screen === 'tavern' ? button('spellbook', 'Книга заклинаний') : ''}
      ${this.canTogglePuzzle && this.screen !== 'puzzle' ? button('puzzle', 'Открыть пазл') : ''}
      ${actions.map(action => button(action.id, action.label, action.disabled)).join('')}
      ${this.canDrinkHere ? button('heal', 'Выпить зелье') : ''}`
  }

  private puzzleControls() {
    if (!this.puzzle) return ''
    const { found, placed } = this.progress.puzzle
    if (placed.length === this.puzzle.pieces.length) return '<p>Картина собрана!</p>'
    const remaining = this.puzzle.pieces.filter(piece => !placed.includes(piece.enemyId))
    return `<p>Найдено ${found.length} из ${this.puzzle.pieces.length}.</p>
      ${remaining.filter(piece => found.includes(piece.enemyId)).map(piece =>
        button('puzzle-select:' + piece.enemyId, `Выбрать деталь · ${piece.slot}`, this.selectedPuzzlePiece === piece.enemyId)).join('')}
      ${this.selectedPuzzlePiece ? remaining.map(piece => button('puzzle-slot:' + piece.enemyId, `Поставить · ${piece.slot}`)).join('') : ''}`
  }

  private spellButton(action: string, skill: Skill) {
    const spell = this.spellFor(skill)
    return button(action, `${spellName(spell)} · ${skillLabel(spell)}`)
  }

  private questionContent() {
    const { task, practice, help, value } = this.question!
    const guard = this.phase === 'guard'
    const compare = task.skill === 'compare'
    const hint = compare ? comparisonHint(task) : task.skill === 'multiply' ? multiplicationHint(task) : numberLine(task)
    const helper = helpControl(help, task.skill)
    const escape = (text: string) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
    return `<div class="keyboard-quiz" aria-label="Задание">
      ${compare && !guard && !practice ? '<p>Одна попытка.</p>' : ''}
      <p>${task.skill === 'compare' ? `${task.a} сравнить с ${task.b}` : `${task.a} ${arithmeticSigns[task.skill]} ${task.b} = <span id="answer-value" aria-live="polite">${value || '?'}</span>`}</p>
      ${(compare ? compareKeys : numberKeys).map(key =>
        button(escape(key.action), escape('accessible' in key && typeof key.accessible === 'string' ? key.accessible : key.label), key.action === 'submit' && !value)
      ).join('')}
      ${guard ? '' : `${help ? `<p>${escape(hint.instruction)} ${help === 2 ? escape(hint.result) : ''}</p>` : ''}
        ${button(helper.action, helper.label)}`}
      </div>`
  }

  private restartGame(resetAll: boolean) {
    this.store.reset(resetAll)
    this.lastQuestion = undefined
    this.phase = 'choose'
    this.modal.close()
    this.clearMovement()
    this.startWorld(this.config.map.location('spawn'), 'Началась новая игра.')
    this.render(true)
  }

  private renderModal() {
    const stats = this.page === 'stats'
    this.modal.innerHTML = `<div class="dialog-heading"><h2 id="dialog-title">${stats ? 'Учебная статистика' : 'Настройки'}</h2>${button('close', 'Закрыть')}</div>
    ${stats ? this.statsContent() : `<p>Игра на паузе.</p><label>Сложность
      <select id="difficulty">
        ${([['gentle', 'Спокойная'], ['adaptive', 'Адаптивная'], ['brave', 'Сложная']] as const).map(([id, name]) =>
          `<option value="${id}" ${id === this.save.difficulty ? 'selected' : ''}>${name}</option>`).join('')}
      </select></label><p>Новые настройки применятся к следующим заданиям и боям.</p>
      <label class="check"><input id="motion" type="checkbox" ${this.save.motion ? 'checked' : ''}> Анимировать персонажей, заклинания, подсказки и эффекты</label>
      <label>Громкость звуковых эффектов <input id="sound-volume" type="range" min="0" max="100" step="5" value="${Math.round(this.save.soundVolume * 100)}"></label>
      <label>Громкость музыки <input id="music-volume" type="range" min="0" max="100" step="5" value="${Math.round(this.save.musicVolume * 100)}"></label>
      <div class="tavern-safe">${button('restart', 'Начать игру заново')}${button('reset-all', 'Сбросить всё')}</div>`}`
  }

  private statsContent() {
    const skills: (Skill | 'expression')[] = Object.keys(spells) as Skill[]
    if (this.save.attempts.some(attempt => attempt.skill === 'expression')) skills.push('expression')
    return `<p>Самостоятельное решение — верный ответ с первой попытки без подсказки.</p>
      <div class="stats">${skills.map(skill => {
        const attempts = this.save.attempts.filter(attempt => attempt.skill === skill)
        const independent = attempts.filter(attempt => attempt.solved && !attempt.errors && !attempt.help).length
        const stars = attempts.reduce((total, attempt) => total + (attempt.solved ? 3 - attempt.help : 0), 0)
        const title = skill === 'expression' ? 'Прошлая практика выражений' : spells[skill].skill
        return `<div><h3>${title}</h3><p>Самостоятельно · ${independent} из ${attempts.length}</p><p>Звёзды · ${stars}</p></div>`
      }).join('')}</div><div class="tavern-safe">${button('export', 'Экспорт JSON')}${button('reset', 'Сбросить статистику', !this.save.attempts.length)}</div>`
  }

  private changeSetting(event: Event) {
    const input = event.target as HTMLInputElement
    this.store.update(save => {
      if (input.id === 'difficulty') save.difficulty = input.value as Difficulty
      if (input.id === 'motion') save.motion = input.checked
      if (input.id === 'sound-volume') save.soundVolume = input.valueAsNumber / 100
      if (input.id === 'music-volume') save.musicVolume = input.valueAsNumber / 100
    })
    if (input.id === 'sound-volume') playSound(this.game, 'compare', this.save.soundVolume)
    if (input.id === 'motion') {
      this.world.setMotion(this.save.motion)
      if (this.inTavern) this.tavernScene.setMotion(this.save.motion)
      if (this.screen === 'battle') {
        const arena = this.game.scene.getScene('Arena') as Arena
        arena.setMotion(this.save.motion)
      }
      if (this.screen === 'practice') {
        const lesson = this.game.scene.getScene('Lesson') as Lesson
        lesson.setMotion(this.save.motion)
      }
    }
    this.render()
  }

  private exportStats() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, attempts: this.save.attempts }, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'mathspectre-statistics.json'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
