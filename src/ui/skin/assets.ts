/** Art and audio paths for the game's skin. Swap a file here to reskin it. */
export const art = {
  ground: new URL('./media/tile_0048.png', import.meta.url).href,
  scuffedGround: new URL('./media/tile_0049.png', import.meta.url).href,
  shadow: new URL('./media/tile_0000.png', import.meta.url).href,
  northWest: new URL('./media/tile_0001.png', import.meta.url).href,
  north: new URL('./media/tile_0002.png', import.meta.url).href,
  northEast: new URL('./media/tile_0003.png', import.meta.url).href,
  west: new URL('./media/tile_0013.png', import.meta.url).href,
  east: new URL('./media/tile_0015.png', import.meta.url).href,
  southWest: new URL('./media/tile_0025.png', import.meta.url).href,
  south: new URL('./media/tile_0026.png', import.meta.url).href,
  southEast: new URL('./media/tile_0027.png', import.meta.url).href,
  wallFace: new URL('./media/tile_0040.png', import.meta.url).href,
  torch: new URL('./media/tile_0029.png', import.meta.url).href,
  gateClosed: new URL('./media/tile_0045.png', import.meta.url).href,
  gateOpen: new URL('./media/tile_0021.png', import.meta.url).href,
  exitBeacon: new URL('./media/exit-beacon.png', import.meta.url).href,
  chest: new URL('./media/tile_0089.png', import.meta.url).href,
  hero: new URL('./media/tile_0097.png', import.meta.url).href,
  crest: new URL('./media/tile_0102.png', import.meta.url).href,
  doubleDown: new URL('./media/powerup-double-down.png', import.meta.url).href,
  healingPotion: new URL('./media/tile_0115.png', import.meta.url).href,
};

/** Sprite keys are named in the enemy definitions, independent of their combat stats. */
export const enemyArt = {
  imp: new URL('./media/tile_0110.png', import.meta.url).href,
  slime: new URL('./media/tile_0108.png', import.meta.url).href,
  scout: new URL('./media/tile_0111.png', import.meta.url).href,
  spider: new URL('./media/tile_0122.png', import.meta.url).href,
  guardian: new URL('./media/tile_0124.png', import.meta.url).href,
  wisp: new URL('./media/tile_0121.png', import.meta.url).href,
};

export const music = {
  dungeon: new URL('./media/macleod-chase.mp3', import.meta.url).href,
};

export const sound = {
  hit: new URL('./media/knifeSlice2.mp3', import.meta.url).href,
  doubleHit: new URL('./media/metalPot2.mp3', import.meta.url).href,
  guard: new URL('./media/metalClick.mp3', import.meta.url).href,
  hurt: new URL('./media/dropLeather.mp3', import.meta.url).href,
  unlock: new URL('./media/metalLatch.mp3', import.meta.url).href,
  descend: new URL('./media/doorOpen_1.mp3', import.meta.url).href,
  recover: new URL('./media/bookPlace1.mp3', import.meta.url).href,
  stepA: new URL('./media/footstep05.mp3', import.meta.url).href,
  stepB: new URL('./media/footstep08.mp3', import.meta.url).href,
  faceEnemy: new URL('./media/drawKnife2.mp3', import.meta.url).href,
  faceDoor: new URL('./media/creak1.mp3', import.meta.url).href,
  faceChest: new URL('./media/beltHandle2.mp3', import.meta.url).href,
  miss: new URL('./media/cloth2.mp3', import.meta.url).href,
};

const images = { ...art, ...enemyArt };
export type ArtKey = keyof typeof images;
export type SoundKey = keyof typeof sound;

/** Assigns a sprite while keeping paths out of styles and renderers. */
export function paint(element: HTMLElement, asset: ArtKey): void {
  element.style.setProperty('--art', `url("${images[asset]}")`);
}
