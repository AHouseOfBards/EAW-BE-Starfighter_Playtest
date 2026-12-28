// Coruscant's map, written from nothing: 512 by 512 cells of 20, at the battle's own size. Its ground is hidden everywhere: a
// flat under the city's blocks and the bed of the canyon, for craft and shots to meet. Everything seen is one of our pieces.
import { DEEP, HALF, LANDMARKS, stretch } from './layout.mjs';
import { chunk, f32, mini, u32 } from './shape.mjs';
import { HIGH, MOON, SKY, SUN } from './sky.mjs';

const N = 512,
  CELL = 20,
  MIDDLE = ((N - 1) * CELL) / 2;
export const ROOF = 432, // the map's height of the low city's roofs; the canyon's floor is 0
  UNDER = 300; // and of the ground beneath its streets
// How far out the city goes, to each side.
const REACH = 9040;

const crcOf = s => {
  let c = 0xffffffff;
  for (const ch of s.toUpperCase()) {
    c ^= ch.charCodeAt(0) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
};
const wide = s => Buffer.from(s + '\0', 'utf16le'),
  text = s => Buffer.from(s + '\0', 'latin1'),
  one = v => f32(v);

function terrain() {
  const cells = Buffer.alloc(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 4;
      cells.writeInt16LE(Math.round(((Math.abs(y * CELL - MIDDLE) < HALF + 20 ? 0 : UNDER) * 512) / 25), o);
      cells[o + 3] = 254;
    }
  const layer = chunk(3, mini(6, one(16)), mini(7, one(200)), mini(8, one(0)), mini(9, one(0)), mini(10, f32(0.5, 0.5, 0.5)), mini(11, f32(0.2, 0.2, 0.2)), mini(12, text('SF_CO_WALL.DDS')), mini(19, text('SF_CO_WALL_B.DDS')), mini(20, u32(0)));
  return chunk(0x101, [chunk(0, mini(0, u32(N)), mini(1, u32(N)), mini(15, one(500)), mini(22, u32(0))), chunk(2, [layer]), chunk(5, cells)]);
}
// Its times of day, dusk first: the sun's or the moon's light and where it stands, the light from two other sides, the light
// all round and the haze.
const TIMES = [
  { name: 'Sunset', sky: SKY.dusk, at: SUN, sun: [1.8, 1.2, 0.68], fills: [[0.2, 0.25, 0.36], [0.14, 0.17, 0.25]], ambient: [0.31, 0.41, 0.62], fog: [0.62, 0.53, 0.49], shine: [0.9, 0.62, 0.36] },
  { name: 'Noon', sky: SKY.day, at: HIGH, sun: [1.55, 1.48, 1.32], fills: [[0.3, 0.36, 0.46], [0.22, 0.26, 0.33]], ambient: [0.62, 0.72, 0.86], fog: [0.6, 0.685, 0.77], shine: [0.7, 0.66, 0.58] },
  { name: 'Night', sky: SKY.night, at: MOON, sun: [0.2, 0.3, 0.54], fills: [[0.09, 0.07, 0.07], [0.04, 0.055, 0.1]], ambient: [0.12, 0.155, 0.26], fog: [0.14, 0.135, 0.19], shine: [0.2, 0.26, 0.38] }
];
export const environments = () => TIMES.map(environment);
function environment(C) {
  const [round, up] = C.at.map(v => (v * Math.PI) / 180);
  return chunk(
    6,
    mini(0, f32(...C.sun)),
    ...C.fills.map((c, k) => mini(1 + k, f32(...c))),
    mini(3, f32(...C.shine)),
    mini(4, f32(...C.ambient)),
    mini(5, one(1)),
    mini(6, one(1)),
    mini(7, one(1)),
    // (each light's way round, then its height)
    mini(8, one(round)),
    mini(9, one(round + 2.6)),
    mini(10, one(round - 2.2)),
    mini(11, one(up)),
    mini(12, one(-0.5)),
    mini(13, one(0.6)),
    mini(15, f32(...C.fog)),
    mini(16, Buffer.from([1])),
    mini(17, one(1500)),
    mini(18, one(9000)),
    mini(20, text(C.name)),
    mini(23, f32(0.4, 0.38, 0.45)),
    mini(25, text(C.sky)),
    mini(29, one(0)),
    mini(31, one(0))
  );
}
let id = 1;
const thing = ({ file, x, y, z, turn }) => chunk(0x44c, [chunk(0x459, [chunk(0x4b0, mini(0, u32(id++)), mini(1, u32(crcOf(file))), mini(2, u32(0xffffffff)), mini(4, f32(x + MIDDLE, y + MIDDLE, z + ROOF)), mini(5, f32(0, 0, ((turn & 3) * 90 + 270) % 360)))])]);

export function pieces() {
  return [...stretch(-REACH, REACH, REACH), ...LANDMARKS];
}
export function mapFile() {
  id = 1;
  const things = pieces();
  return Buffer.concat([
    chunk(0, mini(1, u32(1)), mini(2, u32(2)), mini(3, u32(0)), mini(6, u32(6)), mini(8, wide('SF_CO_CORUSCANT')), mini(9, wide('Coruscant')), mini(11, Buffer.from([0]))),
    chunk(1, [chunk(0x100, [...environments(), chunk(8, mini(37, u32(0)))]), ...things.map(thing), terrain(), chunk(0x103, mini(4, f32(0, 0, 0)), mini(5, f32(MIDDLE - 4600, MIDDLE - 4600, 0)), mini(6, f32(MIDDLE + 4600, MIDDLE + 4600, 0)))])
  ]);
}
void DEEP;
