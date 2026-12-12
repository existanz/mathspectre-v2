import { playSound } from './scenes/audio'
import type Phaser from 'phaser'
import { battleRules } from './game/battle'
import { spells, spellDamage, taskFor } from './game/math'
import type { Attempt, Difficulty, Skill } from './game/math'
import { compareKeys, helpControl, numberKeys, numberLine, Question } from './game/question'
import { lose, maxHealth, potionCost, roomCost, SaveStore, win } from './game/save'
import { enemies, spawn, tavern } from './game/world'
import type { Enemy } from './game/world'
import type Level1 from './scenes/level1'
import type Actions from './scenes/actions'
import type { CanvasAction } from './scenes/actions'
import type Hud from './scenes/hud'
import type Quiz from './scenes/quiz'
import type { Arena, Lesson } from './scenes/arena'

type Screen = 'world' | 'battle' | 'tavern' | 'practice' | 'spellbook'
type Phase = 'choose' | 'attack' | 'guard'
interface Battle {
  enemy: Enemy
  hp: number
  rules: ReturnType<typeof battleRules>
}

const get = (id: string) => document.getElementById(id)!
const button = (action: string, label: string, disabled = false, primary = false) =>
  `<button type="button" data-action="${action}" ${disabled ? 'disabled' : ''} ${primary ? 'class="primary"' : ''}>${label}</button>`
const moves: Record<string, [number, number]> = { up: [0, -1], left: [-1, 0], down: [0, 1], right: [1, 0] }
const keys: Record<string, string> = { ArrowUp: 'up', ArrowLeft: 'left', ArrowDown: 'down', ArrowRight: 'right', w: 'up', a: 'left', s: 'down', d: 'right', ц: 'up', ф: 'left', ы: 'down', в: 'right' }

export class GameUI {
  private game: Phaser.Game
  private store = new SaveStore()
  private screen: Screen = 'world'
  private practiceSkill: Skill = 'compare'
  private phase: Phase = 'choose'
  private animating = false
  private enemyPreparing = false
  private battle: Battle | undefined
  private question: Question | undefined
  private lastQuestion: Question | undefined
  private heldMovement = new Map<string, string>()
  private notice = ''
  private modal = document.createElement('dialog')
  private page: 'settings' | 'stats' = 'settings'

  constructor(game: Phaser.Game) {
    this.game = game
    game.scene.start('Hud')
    game.scene.start('Quiz')
    game.scene.start('Actions')
    game.events.on('canvas-action', (action: string) => this.run(action))
    game.events.on('quiz-action', (action: string) => this.run(action))
    game.events.on('spell-selected', (skill: Skill) => this.run(skill))
    this.world.setMotion(this.save.motion)
    this.world.sync(this.save.defeated)
    if (this.save.checkpoint) this.world.relocate(this.bedside)
    this.modal.setAttribute('aria-labelledby', 'dialog-title')
    get('app').append(this.modal)
    get('menu').innerHTML = button('stats', 'Статистика') + button('settings', 'Настройки')
    game.events.on('encounter', (enemy?: Enemy, ambush?: boolean) => this.encounter(enemy, ambush))
    this.modal.addEventListener('close', () => this.world.lock(this.screen !== 'world'))
    this.modal.addEventListener('change', event => this.changeSetting(event))
    get('app').addEventListener('click', event => {
      const target = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]')
      if (target) this.run(target.dataset.action!)
    })
    document.addEventListener('keydown', event => this.keydown(event))
    document.addEventListener('keyup', event => {
      if (this.heldMovement.delete(event.code || event.key)) this.updateDirection()
    })
    window.addEventListener('blur', () => this.clearMovement())
    this.render()
  }

  private get choosingSpell() { return this.screen === 'battle' && this.phase === 'choose' && !this.question && !this.animating }
  private get quiz() { return this.game.scene.getScene('Quiz') as Quiz }
  private get canHeal() {
    return (this.screen === 'world' || this.screen === 'tavern') && this.save.bag.potions > 0 && this.save.hp < maxHealth
  }

  private get knownSpells(): Skill[] {
    const unlocked: Record<Skill, boolean> = { compare: true, add: this.save.addition }
    return (Object.keys(spells) as Skill[]).filter(skill => unlocked[skill])
  }

  private get canToggleBook() {
    return this.screen === 'world' || this.screen === 'practice' || this.screen === 'spellbook'
  }

  private get save() { return this.store.state }
  private get world() { return this.game.scene.getScene('Level1') as Level1 }
  private get bedside() { return { x: tavern.x, y: tavern.y + 1 } }

  private encounter(enemy?: Enemy, ambush = false) {
    if (this.screen !== 'world' || this.modal.open) return
    this.clearMovement()
    this.notice = enemy && ambush ? `${enemy.name} заметил героя и напал.` : ''
    if (!enemy) {
      this.screen = 'tavern'
      this.world.lock(true)
    } else {
      this.screen = 'battle'
      const rules = battleRules(enemy, this.save.difficulty, this.save.attempts)
      this.battle = { enemy, rules, hp: rules.hp }
      this.phase = 'choose'
      this.openScene('Arena', enemy.id)
      playSound(this.game, 'battleStart', this.save.soundVolume)
      if (rules.enemyStarts) this.enemyTurn('Противник ходит первым.')
    }
    this.render(true)
  }

  private openScene(scene: 'Arena' | 'Lesson', enemy?: Enemy['id']) {
    this.world.lock(true)
    this.game.scene.sleep('Level1')
    this.game.scene.start(scene, {
      enemy, enemySheet: this.world.enemySheet,
      enemyMaxHealth: this.battle?.rules.hp, motion: this.save.motion,
    })
  }

  private returnWorld(notice = '', respawn = false) {
    if (this.screen === 'battle') this.world.allowRetreat()
    if (this.screen === 'battle' || this.screen === 'practice' || this.screen === 'spellbook') {
      this.game.scene.stop(this.screen === 'battle' ? 'Arena' : this.screen === 'practice' ? 'Lesson' : 'Spellbook')
      this.game.scene.wake('Level1')
    }
    this.screen = 'world'
    this.question = undefined
    this.battle = undefined
    if (respawn) this.world.relocate(this.save.checkpoint ? this.bedside : spawn)
    this.world.sync(this.save.defeated)
    this.world.lock(this.modal.open)
    this.notice = notice
  }

  private openSpellbook() {
    this.clearMovement()
    this.world.lock(true)
    if (this.screen === 'world') this.game.scene.sleep('Level1')
    if (this.screen === 'practice') this.game.scene.stop('Lesson')
    this.screen = 'spellbook'
    this.question = undefined
    this.notice = ''
    this.game.scene.start('Spellbook', { known: this.knownSpells })
  }

  private startPractice(skill: Skill) {
    this.game.scene.stop('Spellbook')
    this.screen = 'practice'
    this.practiceSkill = skill
    this.game.scene.start('Lesson', { motion: this.save.motion })
    this.notice = ''
    this.startQuestion(skill, 'attack')
  }

  private startQuestion(skill: Skill, phase: Phase) {
    this.phase = phase
    this.question = new Question(taskFor(skill, this.save.difficulty, this.save.attempts, this.lastQuestion?.task), this.screen === 'practice')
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

  private animateCast(kind: 'compare' | 'add' | 'enemy', outcome: 'hit' | 'miss' | 'blocked', done: () => void, damage = 0, exiting = false) {
    const sound = outcome === 'blocked' ? 'shield' : outcome === 'miss' ? 'miss' : kind === 'add' ? 'addition' : kind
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
      const place = this.save.checkpoint ? 'в таверне' : 'у входа в рощу'
      this.returnWorld(`Ты приходишь в себя ${place}. Здоровье восстановилось. ${battle.enemy.name} забрал монеты и зелья из сумки. Победи его, чтобы вернуть их.`, true)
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
      this.notice = 'Попробуй ещё раз. Числовая прямая поможет.'
      this.render(true)
      return
    }
    this.question = undefined
    if (this.screen === 'practice') {
      this.store.update(save => save.attempts.push(attempt))
      this.notice = attempt.solved ? 'Верно! Заклинание сработало.' : 'Разберём другой пример. Снова можно открыть подсказку.'
      this.phase = 'choose'
      if (attempt.solved) playSound(this.game, attempt.skill === 'add' ? 'addition' : 'compare', this.save.soundVolume)
      if (attempt.solved && this.save.motion) {
        const lesson = this.game.scene.getScene('Lesson') as Lesson
        lesson.demonstrate(attempt.skill)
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
      const damage = attempt.solved ? spellDamage(attempt.skill, attempt.help) : 0
      battle.hp -= damage
      this.store.update(save => {
        save.attempts.push(attempt)
        if (battle.hp <= 0) win(save, battle.enemy, save.hp)
      })
      this.animateCast(attempt.skill, attempt.solved ? 'hit' : 'miss', () => {
        if (battle.hp <= 0) {
          const reward = battle.enemy.boss ? 'Открыт «Луч суммы». Его можно опробовать в книге заклинаний. Здоровье восстановилось.' :
            `${battle.enemy.name} побеждён. Получено монет: ${battle.enemy.reward}.`
          this.returnWorld(reward)
        } else this.prepareEnemyTurn(damage ? '' : 'Заклинание рассеялось.')
      }, damage)
    }
    this.render(true)
  }

  private run(action: string) {
    if (this.animating) return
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
      if (action === 'restart' && this.page === 'settings' &&
          confirm('Начать игру заново? Прогресс, учебная статистика и настройки будут сброшены.')) {
        this.restartGame()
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
    if (action === 'compare' || action === 'add') {
      const available = this.choosingSpell && (action === 'compare' || this.save.addition)
      if (!available) return
      this.notice = ''
      this.startQuestion(action, 'attack')
    }
    if (action === 'spellbook' && this.canToggleBook) {
      if (this.screen === 'spellbook') this.returnWorld()
      else this.openSpellbook()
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
    if (action === 'heal' && this.canHeal) {
      this.store.update(save => {
        save.bag.potions--
        save.hp = Math.min(maxHealth, save.hp + 16)
      })
      this.notice = 'Зелье восстановило здоровье.'
    }
    if (action === 'buy' && this.save.bag.coins >= potionCost) {
      this.store.update(save => { save.bag.coins -= potionCost; save.bag.potions++ })
      this.notice = 'Зелье в сумке.'
    }
    if (action === 'bed' && (this.save.checkpoint || this.save.bag.coins >= roomCost)) {
      this.store.update(save => {
        if (!save.checkpoint) save.bag.coins -= roomCost
        save.checkpoint = [...save.defeated]
        save.hp = maxHealth
      })
      this.notice = 'Герой отдохнул. Место возрождения и побеждённые враги сохранены.'
    }
    if (action === 'rest') {
      this.store.update(save => { save.hp = maxHealth })
      this.notice = 'Хозяин таверны помог восстановить здоровье.'
    }
    if (action === 'deposit' || action === 'withdraw') {
      this.store.update(save => {
        const [from, to] = action === 'deposit' ? [save.bag, save.safe] : [save.safe, save.bag]
        to.coins += from.coins
        to.potions += from.potions
        from.coins = 0
        from.potions = 0
      })
      this.notice = action === 'deposit' ? 'Монеты и зелья в сейфе.' : 'Монеты и зелья в сумке.'
    }
    const keyboardHelp = (action === 'help' || action === 'replay') &&
      document.activeElement?.matches('.keyboard-quiz button')
    this.render(action !== 'replay' && !keyboardHelp)
    if (keyboardHelp) get('panel').querySelector<HTMLButtonElement>('[data-action="replay"], [data-action="help"]')?.focus()
  }

  private editNumber(action: string) {
    if (this.question?.task.skill !== 'add') return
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
    this.world.setDirection(
      Number(held.has('right')) - Number(held.has('left')),
      Number(held.has('down')) - Number(held.has('up')),
    )
  }

  private clearMovement() {
    this.heldMovement.clear()
    this.updateDirection()
  }

  private keydown(event: KeyboardEvent) {
    if (this.modal.open || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target as Element | null)?.matches('input, select, textarea')) return
    let action: string | undefined
    if (this.screen === 'world') {
      const direction = keys[event.key.toLowerCase()] ?? keys[event.key]
      if (!direction) return
      event.preventDefault()
      if (!event.repeat) {
        this.heldMovement.set(event.code || event.key, direction)
        this.updateDirection()
      }
      return
    }
    else if (this.choosingSpell && event.key === '1') action = 'compare'
    else if (this.choosingSpell && event.key === '2' && this.save.addition) action = 'add'
    else if (this.question?.task.skill === 'compare' && ['<', '=', '>'].includes(event.key)) action = 'answer:' + event.key
    else if (this.question?.task.skill === 'add') {
      if (/^[0-9]$/.test(event.key)) action = 'digit:' + event.key
      if (event.key === 'Backspace') action = 'erase'
      if (event.key === 'Enter' && this.question.value &&
          (!(event.target as Element | null)?.closest('button') ||
           (event.target as Element).closest('[data-action^="digit:"], [data-action="erase"]'))) action = 'submit'
    }
    if (action) { event.preventDefault(); this.run(action) }
  }

  private render(focus = false) {
    const { hp, bag, defeated } = this.save
    const { battle } = this
    const ordinary = enemies.filter(enemy => !enemy.boss && defeated.includes(enemy.id)).length
    const hud = this.game.scene.getScene('Hud') as Hud
    hud.updateHud({ hp, coins: bag.coins, potions: bag.potions, addition: this.save.addition, choosingSpell: this.choosingSpell, canHeal: this.canHeal, canToggleBook: this.canToggleBook })
    const enemySummary = battle ? ` Здоровье противника ${Math.max(0, battle.hp)} из ${battle.rules.hp}.` : ''
    const summary = `Здоровье ${hp} из ${maxHealth}. Монеты ${bag.coins}. Зелья ${bag.potions}. Страницы ${this.save.addition ? 2 : 1} из 2.` + enemySummary
    if (get('hud').textContent !== summary) get('hud').textContent = summary
    this.quiz.show(this.question, this.phase === 'guard', this.save.motion)
    const actions = this.canvasActions()
    const actionScene = this.game.scene.getScene('Actions') as Actions
    const safe = `В сейфе · монеты ${this.save.safe.coins}, зелья ${this.save.safe.potions}`
    actionScene.show({
      screen: this.screen, question: !!this.question,
      notice: this.animating && !this.enemyPreparing ? '' : this.notice,
      motion: this.save.motion, actions, safe,
    })
    get('location').textContent = battle ? 'Поляна поединков' : this.screen === 'practice' ? 'Учебная поляна' : this.screen === 'spellbook' ? 'Книга заклинаний' : 'Лесная роща'
    get('map-status').textContent = battle ? battle.enemy.name : this.screen === 'practice' ? spells[this.practiceSkill].name : this.screen === 'spellbook' ? '' : `Враги ${ordinary} / 3`
    get('storage').textContent = this.store.available ? 'Прогресс хранится в этом браузере.' : 'Браузер не смог сохранить прогресс. Он доступен до закрытия страницы.'
    const controls = get('controls')
    if (controls.dataset.screen !== this.screen) {
      controls.dataset.screen = this.screen
      controls.innerHTML = this.screen === 'world' ? `<span>Стрелки, WASD или касание карты</span>
        <div class="directions" aria-label="Движение">${[['left', 'Влево', '←'], ['up', 'Вверх', '↑'], ['down', 'Вниз', '↓'], ['right', 'Вправо', '→']].map(([key, title, symbol]) =>
          `<button type="button" data-action="${key}" aria-label="${title}">${symbol}</button>`).join('')}</div>` : ''
    }
    get('panel').innerHTML = this.panelContent(actions, safe)
    get('panel').setAttribute('aria-busy', String(this.animating))
    for (const control of get('menu').querySelectorAll('button')) control.disabled = this.animating
    if (focus) get('panel').querySelector<HTMLElement>('[tabindex="-1"]')?.focus({ preventScroll: true })
  }

  private canvasActions(): CanvasAction[] {
    if (this.animating) return []
    if (this.screen === 'tavern') {
      const { bag, safe, checkpoint, hp } = this.save
      return [
        { id: 'buy', label: `Купить зелье · ${potionCost} монеты`, disabled: bag.coins < potionCost },
        { id: 'bed', label: checkpoint ? 'Сохраниться в комнате' : `Снять комнату · ${roomCost} монеты`, disabled: !checkpoint && bag.coins < roomCost },
        { id: 'rest', label: 'Отдохнуть у очага', disabled: hp >= maxHealth },
        { id: 'deposit', label: 'Убрать в сейф', disabled: !bag.coins && !bag.potions },
        { id: 'withdraw', label: 'Забрать из сейфа', disabled: !safe.coins && !safe.potions },
        { id: 'leave', label: 'Вернуться в рощу' },
      ]
    }
    if (this.screen === 'battle') return [{ id: 'flee', label: 'Отступить' }]
    if (this.screen === 'practice') {
      const book = { id: 'spellbook', label: 'К заклинаниям' }
      return this.question ? [book] : [{ id: 'repeat-practice', label: 'Следующий пример' }, book]
    }
    return this.screen === 'spellbook' ? [{ id: 'leave', label: 'Вернуться в рощу' }] : []
  }

  private panelContent(actions: CanvasAction[], safe: string) {
    const title = this.screen === 'tavern' ? 'Таверна' : this.battle?.enemy.name ??
      (this.screen === 'practice' ? spells[this.practiceSkill].name : this.screen === 'spellbook' ? 'Книга заклинаний' : 'Лесная роща')
    const note = this.notice ? `<p role="status">${this.notice}</p>` : ''
    return `<h2 tabindex="-1">${title}</h2>${note}
      ${this.screen === 'tavern' ? `<p>${safe}</p>` : ''}
      ${this.choosingSpell ? `<div class="keyboard-spells" aria-label="Заклинания">
        ${button('compare', spells.compare.name + ' · сравнение')}
        ${this.save.addition ? button('add', spells.add.name + ' · сложение') : ''}
      </div>` : ''}
      ${this.question ? this.questionContent() : ''}
      ${this.screen === 'spellbook' ? this.knownSpells.map(skill =>
        button('practice:' + skill, spells[skill].name)).join('') : ''}
      ${this.screen === 'world' ? button('spellbook', 'Книга заклинаний') : ''}
      ${actions.map(action => button(action.id, action.label, action.disabled)).join('')}
      ${this.canHeal ? button('heal', 'Выпить зелье · +16 здоровья') : ''}`
  }

  private questionContent() {
    const { task, help, value } = this.question!
    const guard = this.phase === 'guard'
    const compare = task.skill === 'compare'
    const line = numberLine(task)
    const helper = helpControl(help)
    const escape = (text: string) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
    return `<div class="keyboard-quiz" aria-label="Задание">
      <p>${compare ? `${task.a} сравнить с ${task.b}` : `${task.a} + ${task.b} = <span id="answer-value" aria-live="polite">${value || '?'}</span>`}</p>
      ${(compare ? compareKeys : numberKeys).map(key =>
        button(escape(key.action), escape('accessible' in key && typeof key.accessible === 'string' ? key.accessible : key.label), key.action === 'submit' && !value)
      ).join('')}
      ${guard ? '' : `${help ? `<p>${escape(line.instruction)} ${help === 2 ? escape(line.result) : ''}</p>` : ''}
        ${button(helper.action, helper.label)}`}
      </div>`
  }

  private restartGame() {
    this.store.reset()
    this.lastQuestion = undefined
    this.phase = 'choose'
    this.modal.close()
    this.world.setMotion(this.save.motion)
    this.returnWorld('Началась новая игра.', true)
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
      <label class="check"><input id="motion" type="checkbox" ${this.save.motion ? 'checked' : ''}> Анимировать персонажей, заклинания и шаги на прямой</label>
      <label>Громкость звуков <input id="sound-volume" type="range" min="0" max="100" step="5" value="${Math.round(this.save.soundVolume * 100)}"></label>
      ${button('restart', 'Начать игру заново')}`}`
  }

  private statsContent() {
    return `<p>Самостоятельное решение — верный ответ с первой попытки без подсказки.</p>
      <div class="stats">${(Object.keys(spells) as Skill[]).map(skill => {
        const attempts = this.save.attempts.filter(attempt => attempt.skill === skill)
        const independent = attempts.filter(attempt => attempt.solved && !attempt.errors && !attempt.help).length
        const stars = attempts.reduce((total, attempt) => total + (attempt.solved ? 3 - attempt.help : 0), 0)
        return `<div><h3>${spells[skill].skill}</h3><p>Самостоятельно · ${independent} из ${attempts.length}</p><p>Звёзды · ${stars}</p></div>`
      }).join('')}</div><div class="tavern-safe">${button('export', 'Экспорт JSON')}${button('reset', 'Сбросить статистику', !this.save.attempts.length)}</div>`
  }

  private changeSetting(event: Event) {
    const input = event.target as HTMLInputElement
    this.store.update(save => {
      if (input.id === 'difficulty') save.difficulty = input.value as Difficulty
      if (input.id === 'motion') save.motion = input.checked
      if (input.id === 'sound-volume') save.soundVolume = input.valueAsNumber / 100
    })
    if (input.id === 'sound-volume') playSound(this.game, 'compare', this.save.soundVolume)
    if (input.id === 'motion') {
      this.world.setMotion(this.save.motion)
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
