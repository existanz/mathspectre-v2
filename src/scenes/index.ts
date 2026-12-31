import World from './world'
import type { WorldStart } from './world'
import { Arena, Lesson } from './arena'
import Hud from './hud'
import Quiz from './quiz'
import Actions from './actions'
import Spellbook from './spellbook'
import Tavern from './tavern'
import WorldMap from './world-map'
import Puzzle from './puzzle'
import { MusicLoader } from './audio'
import BiomeLoader from './biome-loader'
import { biomes, isPlayable } from '../game/world'

export const scenes = (initial: WorldStart) => [
  new World(initial), Arena, Lesson, Spellbook, Tavern, WorldMap, Puzzle, Hud, Quiz, Actions, MusicLoader,
  ...biomes.map(biome => biome.id).filter(isPlayable).flatMap(id => [new BiomeLoader(id), new BiomeLoader(id, 'tavern')]),
]
