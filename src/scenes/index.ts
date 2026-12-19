import World from './world'
import type { WorldStart } from './world'
import { Arena, Lesson } from './arena'
import Hud from './hud'
import Quiz from './quiz'
import Actions from './actions'
import Spellbook from './spellbook'
import Tavern from './tavern'
import WorldMap from './world-map'

export const scenes = (initial: WorldStart) => [new World(initial), Arena, Lesson, Spellbook, Tavern, WorldMap, Hud, Quiz, Actions]
