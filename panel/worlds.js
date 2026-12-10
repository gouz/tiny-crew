// Paths are relative to assets/, without ".gltf".
// Every character model of the packs; agents get one at random.
export const CHARACTERS = [
  'arcade/character-employee', 'arcade/character-gamer', 'arena/character-soldier',
  'characters/character-alien', 'characters/character-female-a', 'characters/character-female-b',
  'characters/character-female-c', 'characters/character-female-d', 'characters/character-female-e',
  'characters/character-female-f', 'characters/character-knight', 'characters/character-male-a',
  'characters/character-male-b', 'characters/character-male-c', 'characters/character-male-d',
  'characters/character-male-e', 'characters/character-male-f', 'characters/character-male-g',
  'characters/character-raider', 'characters/character-robot', 'characters/character-soldier',
  'characters/character-worker', 'characters/character-zombie', 'dungeon/character-human',
  'dungeon/character-orc', 'forest/character-archer', 'shop/character-employee', 'skate/character-skate-boy',
  'skate/character-skate-girl',
]

// One entry per Kenney Mini pack. Paths are relative to assets/, without ".gltf".
// desk: where a working agent stands (behind it, facing the camera; in front of it, facing it, with front: true); rest: where a finished one hangs out;
// decor: filled into DECOR_SLOTS in order (put tall props first, they go to the back).
export const WORLDS = {
  shop: {
    label: 'Shop',
    floor: ['shop/floor-wood'],
    desk: 'shop/cash-register',
    rest: 'shop/gacha-machine',
    decor: ['shop/freezers-standing', 'shop/shelf-boxes', 'shop/shelf-bags', 'shop/shelf-end', 'shop/clothing-rack',
      'shop/display-fruit', 'shop/display-bread', 'shop/mannequin', 'shop/display-flowers', 'shop/shopping-cart', 'shop/shopping-basket'],
  },
  arcade: {
    label: 'Arcade',
    floor: ['arcade/floor'],
    desk: 'arcade/arcade-machine',
    front: true, // a player stands at the screen side
    rest: 'arcade/vending-machine',
    decor: ['arcade/claw-machine', 'arcade/dance-machine', 'arcade/basketball-game', 'arcade/gambling-machine', 'arcade/ticket-machine',
      'arcade/pinball', 'arcade/air-hockey', 'arcade/prize-wheel', 'arcade/prizes', 'arcade/cash-register'],
  },
  skate: {
    label: 'Skate',
    floor: ['skate/floor-concrete'],
    desk: 'skate/obstacle-box',
    rest: 'skate/benches',
    decor: ['skate/half-pipe', 'skate/structure-wood', 'skate/ramp', 'skate/steps-rail', 'skate/half-pipe-low',
      'skate/rail-high', 'skate/pallet', 'skate/rail-low', 'skate/fence', 'skate/scooter', 'skate/skateboard'],
  },
  dungeon: {
    label: 'Dungeon',
    floor: ['dungeon/floor', 'dungeon/floor', 'dungeon/floor-detail'],
    desk: 'dungeon/table',
    rest: 'dungeon/chest',
    decor: ['dungeon/column', 'dungeon/wall', 'dungeon/banner', 'dungeon/wood-support', 'dungeon/gate',
      'dungeon/barrel', 'dungeon/pot', 'dungeon/rocks', 'dungeon/stones', 'dungeon/trap', 'dungeon/coin'],
  },
  forest: {
    label: 'Forest',
    floor: ['forest/patch-grass'],
    ground: 0x78c27a, // fills the gaps between the grass patches
    desk: 'forest/target',
    rest: 'forest/tent',
    decor: ['forest/tree-high', 'forest/tree', 'forest/tree-high', 'forest/rocks-high', 'forest/tree',
      'forest/flag', 'forest/plant', 'forest/rocks-low', 'forest/stones', 'forest/fence', 'forest/plant'],
  },
  arena: {
    label: 'Arena',
    floor: ['arena/floor', 'arena/floor', 'arena/floor-detail'],
    desk: 'arena/weapon-rack',
    rest: 'arena/trophy',
    decor: ['arena/statue', 'arena/column', 'arena/tree', 'arena/column-damaged', 'arena/stairs',
      'arena/banner', 'arena/bricks', 'arena/block', 'arena/column-damaged', 'arena/banner', 'arena/bricks'],
  },
}

// [x, z, rotY] around a 7×5 ground centred on the origin; the back row first.
export const DECOR_SLOTS = [
  [-3, -2.4, 0], [-1.6, -2.6, 0.3], [0.2, -2.4, 0], [1.6, -2.6, -0.2], [-3.4, -0.6, 1.2],
  [-3.3, 1.0, 1.6], [3.4, 0.4, -1.4], [-2.9, 2.3, 0.6], [3.1, 2.2, -0.8], [0.9, 2.6, 0.2], [-1.2, 2.7, 2.5],
]
// stray tiles past the edge, like Kenney's previews
export const STRAY_TILES = [[-4, -1], [-4, 2], [4, -2], [4, 1], [-2, 3], [2, 3], [3, -3], [-3, -3]]
