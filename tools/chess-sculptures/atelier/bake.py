"""Bake the three calibrated reference views into the final UV atlas on the CPU."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

SIZE = 1024
VIEWS = ('front', 'side', 'high')


def rasterize(atlas):
    """Store the owning triangle and barycentric coordinates of each covered texel."""
    uv = atlas.copy()
    uv[:, :, 1] = 1 - uv[:, :, 1]
    uv = uv * SIZE - .5
    start = np.maximum(0, np.floor(uv.min(axis=1)).astype(int))
    end = np.minimum(SIZE - 1, np.ceil(uv.max(axis=1)).astype(int))
    extents = np.maximum(1, end - start + 1)
    buckets = np.ceil(np.log2(extents)).astype(int)
    owners = np.full((SIZE, SIZE), -1, np.int32)
    weights = np.zeros((SIZE, SIZE, 3), np.float32)

    for xpower, ypower in np.unique(buckets, axis=0):
        indices = np.flatnonzero((buckets == [xpower, ypower]).all(axis=1))
        width, height = 2 ** xpower, 2 ** ypower
        chunk = max(1, min(256, 200_000 // (height * width)))
        for pos in range(0, len(indices), chunk):
            ids = indices[pos:pos + chunk]
            a, b, c = np.moveaxis(uv[ids], 1, 0)
            ab, ac = b - a, c - a
            det = (ab[:, 0] * ac[:, 1] - ab[:, 1] * ac[:, 0])[:, None, None]
            x = start[ids, 0, None, None] + np.arange(width)[None, None, :]
            y = start[ids, 1, None, None] + np.arange(height)[None, :, None]
            dx, dy = x - a[:, 0, None, None], y - a[:, 1, None, None]
            with np.errstate(divide='ignore', invalid='ignore'):
                wb = (dx * ac[:, 1, None, None] - dy * ac[:, 0, None, None]) / det
                wc = (ab[:, 0, None, None] * dy - ab[:, 1, None, None] * dx) / det
            wa = 1 - wb - wc
            tri, sy, sx = np.where((wa >= 0) & (wb >= 0) & (wc >= 0) & (x < SIZE) & (y < SIZE))
            yy, xx = start[ids[tri], 1] + sy, start[ids[tri], 0] + sx
            owners[yy, xx] = ids[tri]
            weights[yy, xx] = np.stack([q[tri, sy, sx] for q in (wa, wb, wc)], axis=1)
    # Extend pigment through the gutter so all mip levels have clean island edges.
    nearest = tuple(ndimage.distance_transform_edt(owners < 0, return_distances=False, return_indices=True))
    return owners[nearest], weights[nearest]


def linear(rgb):
    return np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4)


def paint(folder, kind):
    data = np.load(folder / (kind + '-atlas.npz'))
    owners, barycentric = rasterize(data['atlas'])
    fields = data['fields']
    for side in ('w', 'b'):
        photos = [linear(np.asarray(Image.open(folder / f'{kind}-{view}-{side}.png'), dtype=np.float32) / 255)
                  for view in VIEWS]
        finished = np.empty((SIZE, SIZE, 3), np.uint8)
        for start in range(0, SIZE, 96):
            row = slice(start, min(start + 96, SIZE))
            sample = np.einsum('...i,...ij->...j', barycentric[row], fields[owners[row]])
            light = np.zeros((*sample.shape[:2], 3), np.float32)
            for i, photo in enumerate(photos):
                height, width = photo.shape[:2]
                xy = np.array([(1 - sample[..., 2*i+1]) * (height-1), sample[..., 2*i] * (width-1)])
                for channel in range(3):
                    value = ndimage.map_coordinates(photo[..., channel], xy, order=1, mode='nearest')
                    light[..., channel] += value * sample[..., 6+i]
            srgb = np.where(light <= .0031308, 12.92 * light, 1.055 * light ** (1 / 2.4) - .055)
            finished[row] = np.rint(np.clip(srgb, 0, 1) * 255).astype(np.uint8)
        Image.fromarray(finished).save(folder / f'{kind}-{side}-enamel.jpg', quality=94, subsampling=0)


if __name__ == '__main__':
    paint(Path(sys.argv[1]), sys.argv[2])
