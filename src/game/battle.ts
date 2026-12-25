import type { Difficulty, RecordedAttempt } from './math'
import type { Enemy } from './world'

export function battleRules(enemy: Enemy, difficulty: Difficulty, attempts: RecordedAttempt[]) {
  const recent = attempts.filter(attempt => !attempt.practice).slice(-5)
  const confident = recent.filter(attempt => attempt.solved && attempt.help === 0).length >= 4
  const enemyStarts = difficulty === 'brave' || (difficulty === 'adaptive' && confident && !!enemy.boss)
  return {
    enemyStarts,
    hp: Math.round(enemy.hp * (difficulty === 'gentle' ? .8 : difficulty === 'brave' ? 1.15 : 1)),
    damage: Math.max(1, enemy.damage + (difficulty === 'gentle' ? -2 : difficulty === 'brave' ? 1 : 0)),
    guardChance: difficulty === 'gentle' ? .5 : difficulty === 'brave' ? .18 : confident ? .25 : .35,
  }
}
