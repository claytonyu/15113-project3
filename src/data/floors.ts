/**
 * Shared enemy legend and hand-made floors for the map demo.
 * Map characters are explained on `FloorDefinition`; enemies use the legend
 * below. Each normal floor needs roughly FLOOR_QUESTIONS_MIN to
 * FLOOR_QUESTIONS_MAX questions (main enemy hits plus the exit), and has
 * optional rooms or branches with optional and review enemies.
 */
import { ENEMY_DEFINITIONS } from '../config.ts';
import type { EnemyLegend, FloorDefinition } from '../model/floor.ts';

/** Lowercase small, uppercase stronger; 'o'/'O' optional, 'r' review. */
export const ENEMY_LEGEND: EnemyLegend = {
  s: { definition: ENEMY_DEFINITIONS.small, role: 'main' },
  m: { definition: ENEMY_DEFINITIONS.medium_a, role: 'main' },
  M: { definition: ENEMY_DEFINITIONS.medium_b, role: 'main' },
  L: { definition: ENEMY_DEFINITIONS.large, role: 'main' },
  B: { definition: ENEMY_DEFINITIONS.boss, role: 'main' },
  o: { definition: ENEMY_DEFINITIONS.small, role: 'optional' },
  O: { definition: ENEMY_DEFINITIONS.medium_a, role: 'optional' },
  r: { definition: ENEMY_DEFINITIONS.small, role: 'review' },
};

export const NORMAL_FLOORS: FloorDefinition[] = [
  {
    // Two rooms joined by a corridor, with a locked side room to the east.
    id: 'hand_1',
    map: [
      '##########',
      '#@.......#',
      '#........#######',
      '#....s.........#',
      '#........####..#',
      '####.#####  #..#',
      '   #.#      #+##',
      '   #.#     ##.##',
      '####.####  #...#',
      '#.......#  #o.r#',
      '#..s....#  #####',
      '#......>#',
      '#########',
    ],
  },
  {
    // A central hall with locked rooms on both sides and a long exit corridor.
    id: 'hand_2',
    map: [
      '      #########',
      '      #.......#',
      '      #...@...#',
      '      #.......#',
      '#######...#...######',
      '#o....+...#...+...O#',
      '#.....#.......#....#',
      '#######...m...######',
      '      ##.....##',
      '       #.....#',
      '       ###.###',
      '  ########.#####',
      '  #r.....s.....>#',
      '  ###############',
    ],
  },
  {
    // A loop with two routes to the exit, a locked room and two dead ends.
    id: 'hand_3',
    map: [
      '########',
      '#@.....#      #######',
      '#......########.....#',
      '#..s..........+..o..#',
      '#......######.#.....#',
      '###.####    #.#######',
      '  #.#       #.#',
      '  #.#########.#',
      '  #...M.......#',
      '  #.#####.###.#',
      '  #.#   #r# #.#',
      '###.### ### #.#####',
      '#.....#     #....>#',
      '#..o..#     #.....#',
      '#######     #######',
    ],
  },
];

export const BOSS_FLOORS: FloorDefinition[] = [
  {
    // A small start room with a locked side room, then a large boss room.
    id: 'hand_boss',
    map: [
      '      #######',
      '      #..@..#######',
      '      #.....##....#',
      '      #......+.o.r#',
      '      #.....#######',
      '      ###.###',
      '#########.##########',
      '#..................#',
      '#..................#',
      '#..................#',
      '#........B.........#',
      '#..................#',
      '#..................#',
      '#.................>#',
      '####################',
    ],
  },
];
