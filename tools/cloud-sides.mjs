// One view of the clouds as the shader finds them, without their light, and the longest straight upright side in it.
// (block: { data, side, across, wide } of heaps; map: 1024 dots each way; isHome: a heap hangs as high as its own cloud)
const clamp = value => Math.max(0, Math.min(1, value)),
  eased = (from, to, value) => {
    const part = clamp((value - from) / (to - from));
    return part * part * (3 - 2 * part);
  },
  share = value => value - Math.floor(value);

export function drawClouds(block, map, isHome, { eye, way, rows, columns }, wide = 600) {
  const last = Math.sqrt(map.length / 4) - 1,
    here = [0, 0, 0, 0],
    home = [0, 0, 0, 0],
    heaps = [0, 0],
    torn = [0, 0],
    mapAt = (out, x, y) => {
      const u = share(x / 21000) * (last + 1) - 0.5,
        v = share(y / 21000) * (last + 1) - 0.5,
        i = Math.floor(u),
        j = Math.floor(v);
      for (let k = 0; k < 4; k++) {
        const at = (a, b) => map[(((j + b) & last) * (last + 1) + ((i + a) & last)) * 4 + k],
          top = at(0, 0) + (at(1, 0) - at(0, 0)) * (u - i),
          low = at(0, 1) + (at(1, 1) - at(0, 1)) * (u - i);
        out[k] = (top + (low - top) * (v - j)) / 255;
      }
    },
    cell = block.wide / block.across,
    heapsAt = (out, x, y, z) => {
      const slice = share(z) * block.side,
        whole = Math.floor(slice),
        u = share(x) * block.side + 0.5 + (whole % block.across) * cell,
        v = share(y) * block.side + 0.5 + Math.floor(whole / block.across) * cell,
        i = Math.floor(u),
        j = Math.floor(v);
      for (let k = 0; k < 2; k++) {
        const at = (a, b) => {
            const dot = ((j + b) * block.wide + i + a) * 4 + k;
            return block.data[dot] + (block.data[dot + 2] - block.data[dot]) * (slice - whole);
          },
          top = at(0, 0) + (at(1, 0) - at(0, 0)) * (u - i),
          low = at(0, 1) + (at(1, 1) - at(0, 1)) * (u - i);
        out[k] = (top + (low - top) * (v - j)) / 255;
      }
    },
    coverOf = red => clamp((red - 0.03) * 1.12);
  const thickAt = (x, y, z) => {
    const u = x + 22 * Math.sin(z / 150 + y / 390),
      v = y + 22 * Math.sin(z / 190 + x / 430);
    mapAt(here, u, v);
    let much = coverOf(here[0]),
      above = z - 270 - here[1] * 3100,
      tall = 130 + here[2] * 2250;
    const reach = Math.max(0, Math.min(540, tall * 0.65 - 60)),
      rough = Math.max(0.4, Math.min(1.3, 720 / tall));
    if (much <= 0 && here[3] * 2000 > 0.7 * reach) return -1;
    if (isHome ? above < -560 || above > 1.7 * tall + 500 : above < -60 || above > 1.7 * tall) return -1;
    heapsAt(heaps, x / 900, y / 900, z / 900);
    if (reach > 40) {
      const side = heaps[0] - 0.6,
        across = side * Math.cos(z / 260) * 0.6 + (heaps[1] - 0.6) * 0.4;
      if (much <= 0 && here[3] * 1840 > (Math.hypot(side, across) + 0.14) * reach) return -1;
      heapsAt(torn, y / 212.4, z / 212.4, x / 212.4);
      mapAt(home, u + (side + 0.2 * (torn[0] - 0.5)) * reach, v + (across + 0.2 * (torn[1] - 0.5)) * reach);
      much = coverOf(home[0]);
      if (isHome) {
        above += (here[1] - home[1]) * 3100;
        tall = 130 + home[2] * 2250;
      }
    }
    const high = above / tall;
    if (much <= 0 || above < -60 || high > 1.7) return -1;
    let thick = 1.25 * much ** 0.65 - high - 0.1 - 0.3 * (1 - eased(0, 0.25, much)) - 0.16 * (1 - eased(0, 0.3, high));
    if (thick < -0.45) return thick;
    thick = Math.min(thick, above / 85) + (heaps[0] - 0.62) * 0.62 * rough;
    if (thick <= -0.2) return thick;
    if (reach <= 40) heapsAt(torn, y / 212.4, z / 212.4, x / 212.4);
    return thick + (torn[1] - 0.6) * 0.26 * rough;
  };
  const [turnX, turnY] = [Math.cos(way), Math.sin(way)],
    drawn = [];
  for (let row = rows[0]; row < rows[1]; row++) {
    const line = new Float32Array(columns[1] - columns[0]);
    for (let column = columns[0]; column < columns[1]; column++) {
      const right = (column / wide - 0.5) * 1.24,
        up = (0.5 - row / (wide / 2.4)) * (1.24 / 2.4) + 0.12;
      let left = 1;
      for (let far = 500; far < 6500 && left > 0.05; far += 40) {
        const thick = thickAt(eye[0] + (turnX - turnY * right) * far, eye[1] + (turnY + turnX * right) * far, eye[2] + up * far);
        if (thick > 0) left *= Math.exp(-0.52 * eased(0, 0.24, thick));
      }
      line[column - columns[0]] = 1 - left;
    }
    drawn.push(line);
  }
  return drawn;
}

// How many rows a sharp side of a cloud goes on in one straight line, no more than 30 degrees from upright.
export function longestSide(drawn) {
  let longest = 0;
  for (const turn of [1, -1]) {
    const edges = drawn.map(line => {
      const change = x => turn * (line[x + 1] - line[x - 1]),
        found = [];
      for (let x = 2; x < line.length - 2; x++) if (change(x) > 0.3 && change(x) >= change(x - 1) && change(x) > change(x + 1)) found.push(x);
      return found;
    });
    edges.forEach((starts, row) => {
      for (const start of starts) {
        const line = [start];
        for (let next = row + 1; next < edges.length; next++) {
          const from = line.at(-1),
            near = edges[next].filter(x => Math.abs(x - from) <= 2).sort((a, b) => Math.abs(a - from) - Math.abs(b - from))[0];
          if (near === undefined) break;
          const lean = (near - start) / line.length;
          if (line.some((x, at) => Math.abs(x - start - lean * at) > 1.5)) break;
          line.push(near);
        }
        if (Math.abs(line.at(-1) - start) <= 0.6 * line.length) longest = Math.max(longest, line.length);
      }
    });
  }
  return longest;
}
