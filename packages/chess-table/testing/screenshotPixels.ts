import { inflateSync } from 'node:zlib'

/** Decode Chromium's non-interlaced RGB/RGBA screenshots in the test process.
 * Sending screenshots back to a busy software-WebGL page delayed comparisons
 * by several seconds. This reads the same captured bytes without that round trip.
 */
export function screenshotPixels(png: Buffer) {
  if (!png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    throw new Error('Expected a PNG screenshot')
  let width = 0,
    height = 0,
    channels = 0
  const chunks: Buffer[] = []
  for (let i = 8; i < png.length;) {
    const length = png.readUInt32BE(i),
      kind = png.toString('ascii', i + 4, i + 8),
      chunk = png.subarray(i + 8, i + 8 + length)
    if (kind === 'IHDR') {
      width = chunk.readUInt32BE(0)
      height = chunk.readUInt32BE(4)
      if (chunk[8] !== 8 || ![2, 6].includes(chunk[9]) || chunk[12] !== 0)
        throw new Error('Expected a non-interlaced, 8-bit RGB/RGBA screenshot')
      channels = chunk[9] === 6 ? 4 : 3
    }
    if (kind === 'IDAT') chunks.push(chunk)
    i += length + 12
  }
  if (!width || !height || !channels) throw new Error('Missing screenshot dimensions')
  const raw = inflateSync(Buffer.concat(chunks)),
    stride = width * channels,
    rows: Uint8Array[] = []
  if (raw.length !== height * (stride + 1)) throw new Error('Invalid screenshot scanline size')
  let at = 0
  for (let y = 0; y < height; y++) {
    const filter = raw[at++],
      row = new Uint8Array(stride),
      previous = rows[y - 1]
    if (filter > 4) throw new Error('Invalid PNG scanline filter')
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? row[x - channels] : 0,
        b = previous?.[x] ?? 0,
        c = x >= channels ? (previous?.[x - channels] ?? 0) : 0,
        p = a + b - c,
        pa = Math.abs(p - a),
        pb = Math.abs(p - b),
        pc = Math.abs(p - c)
      const prediction =
        filter === 0
          ? 0
          : filter === 1
            ? a
            : filter === 2
              ? b
              : filter === 3
                ? Math.floor((a + b) / 2)
                : pa <= pb && pa <= pc
                  ? a
                  : pb <= pc
                    ? b
                    : c
      row[x] = (raw[at++] + prediction) & 255
    }
    rows.push(row)
  }
  return { width, height, channels, rows }
}
