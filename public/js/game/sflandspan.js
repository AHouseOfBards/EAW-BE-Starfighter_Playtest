// How near a craft's way comes to what stands on a land map (sflandthings.js). The exact test (land.hit) follows a thin line,
// and a treetop or an aerial is thinner still: a craft's wing meets one that no line beside its way ever did. So each model
// is also kept as a board of small squares seen from above, each with the heights at which there is any of it: an arch
// leaves its opening free, a tree its shade, a tunnel what lies between its floor and its roof.
const SIDE = 30, // squares along the longer side of a model
  LEVELS = 32, // and steps of height from its lowest point to its highest: a bit of a number each
  COARSE = 24; // units: a square larger than this says too little (a whole street in one model)

// The bits of the steps from a to b.
const steps = (a, b) => (-1 << a) & (-1 >>> (LEVELS - 1 - b));

const boards = new WeakMap();
function boardOf(shape) {
  let b = boards.get(shape);
  if (b) return b;
  const { T, box } = shape,
    size = Math.max(box[3] - box[0], box[4] - box[1], 1e-3) / SIDE,
    nx = Math.max(1, Math.ceil((box[3] - box[0]) / size)),
    ny = Math.max(1, Math.ceil((box[4] - box[1]) / size)),
    step = Math.max(box[5] - box[2], 1e-3) / LEVELS,
    has = new Int32Array(nx * ny),
    at = (v, from, n) => Math.max(0, Math.min(n - 1, Math.floor((v - from) / size))),
    level = z => Math.max(0, Math.min(LEVELS - 1, Math.floor((z - box[2]) / step)));
  // (each triangle halved along its longest side till it is no larger than a square)
  const put = (ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const ab = (ax - bx) ** 2 + (ay - by) ** 2,
      bc = (bx - cx) ** 2 + (by - cy) ** 2,
      ca = (cx - ax) ** 2 + (cy - ay) ** 2,
      most = Math.max(ab, bc, ca);
    if (most > size * size) {
      if (most > ab && most === bc) return put(bx, by, bz, cx, cy, cz, ax, ay, az);
      if (most > ab) return put(cx, cy, cz, ax, ay, az, bx, by, bz);
      const mx = (ax + bx) / 2,
        my = (ay + by) / 2,
        mz = (az + bz) / 2;
      put(ax, ay, az, mx, my, mz, cx, cy, cz);
      put(mx, my, mz, bx, by, bz, cx, cy, cz);
      return;
    }
    const here = steps(level(Math.min(az, bz, cz)), level(Math.max(az, bz, cz))),
      x1 = at(Math.max(ax, bx, cx), box[0], nx),
      y1 = at(Math.max(ay, by, cy), box[1], ny);
    for (let y = at(Math.min(ay, by, cy), box[1], ny); y <= y1; y++)
      for (let x = at(Math.min(ax, bx, cx), box[0], nx); x <= x1; x++) has[y * nx + x] |= here;
  };
  for (let i = 0; i + 8 < T.length; i += 9) put(T[i], T[i + 1], T[i + 2], T[i + 3], T[i + 4], T[i + 5], T[i + 6], T[i + 7], T[i + 8]);
  boards.set(shape, (b = { size, nx, ny, x: box[0], y: box[1], z: box[2], step, has }));
  return b;
}

// Whether thing `t` is kept as a board fine enough to go by.
export function isFine(t) {
  const m = t.m;
  return (t.fine ??= boardOf(t.shape).size * Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6])) <= COARSE);
}

// Whether thing `t` comes within `room` of the way from a to b (`tall` of it up and down): one whose board is fine.
export function comesNear(t, ax, ay, az, bx, by, bz, room, tall) {
  const e = t.inv,
    m = t.m,
    // (the lengths of a unit of the model's along its three sides: a wall is drawn out along one)
    kx = (t.kx ||= Math.hypot(m[0], m[1], m[2])),
    ky = (t.ky ||= Math.hypot(m[4], m[5], m[6])),
    kz = (t.kz ||= Math.hypot(m[8], m[9], m[10])),
    B = boardOf(t.shape);
  const x0 = e[0] * ax + e[4] * ay + e[8] * az + e[12],
    y0 = e[1] * ax + e[5] * ay + e[9] * az + e[13],
    z0 = e[2] * ax + e[6] * ay + e[10] * az + e[14],
    dx = e[0] * bx + e[4] * by + e[8] * bz + e[12] - x0,
    dy = e[1] * bx + e[5] * by + e[9] * bz + e[13] - y0,
    dz = e[2] * bx + e[6] * by + e[10] * bz + e[14] - z0,
    rx = room / kx,
    ry = room / ky,
    rz = tall / kz,
    n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / Math.max(10, room * 0.6)));
  for (let i = 1; i <= n; i++) {
    const x = (x0 + (dx * i) / n - B.x) / B.size,
      y = (y0 + (dy * i) / n - B.y) / B.size,
      z = z0 + (dz * i) / n - B.z,
      a = Math.floor((z - rz) / B.step),
      b = Math.floor((z + rz) / B.step),
      u0 = Math.max(0, Math.floor(x - rx / B.size)),
      u1 = Math.min(B.nx - 1, Math.floor(x + rx / B.size)),
      v0 = Math.max(0, Math.floor(y - ry / B.size)),
      v1 = Math.min(B.ny - 1, Math.floor(y + ry / B.size));
    if (b < 0 || a >= LEVELS) continue;
    const here = steps(Math.max(0, a), Math.min(LEVELS - 1, b));
    for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) if (B.has[v * B.nx + u] & here) return true;
  }
  return false;
}
