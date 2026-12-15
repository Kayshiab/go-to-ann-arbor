#!/usr/bin/env python3
"""Bundle the Ann Arbor map photo layers. Requires Python 3 and ImageMagick."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import date
import json
import math
from pathlib import Path
import re
import subprocess
import tempfile
import time
from urllib.parse import urlencode
from urllib.request import urlopen

NAIP = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer/exportImage'
LANDSAT = ('https://gibs.earthdata.nasa.gov/wmts/epsg4326/best/'
           'Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual/default/2000-12-01/31.25m/11')
# Regional Landsat includes the countryside visible at the widest map zoom.
LANDSAT_SPAN = 360 / 2560
REGION = (-55_000, -45_000, 55_000, 45_000)
# Detailed coverage includes the entire mapped town and Ann Arbor Municipal Airport.
TILE_M = 1536
TILE_PX = 1024
COL0, ROW0, COLS, ROWS = -4, -4, 10, 9
DETAIL = (COL0 * TILE_M, ROW0 * TILE_M, (COL0 + COLS) * TILE_M, (ROW0 + ROWS) * TILE_M)


def frame_from_repo(root):
    source = (root / 'Web/js/city-geodata.js').read_text()
    frame = json.loads(re.search(r'"frame":(\{[^}]+\})', source)[1])
    if frame['bearingDeg'] != 0:
        raise ValueError('This texture grid requires the current north-up city frame.')
    return frame


def geo_bounds(bounds, frame):
    x0, z0, x1, z1 = bounds
    return (frame['lon0'] + x0 / frame['kx'], frame['lat0'] - z1 / frame['ky'],
            frame['lon0'] + x1 / frame['kx'], frame['lat0'] - z0 / frame['ky'])


def naip_url(bounds, frame, width, height):
    params = {
        'bbox': ','.join(f'{v:.10f}' for v in geo_bounds(bounds, frame)),
        'bboxSR': 4326, 'imageSR': 4326, 'size': f'{width},{height}', 'format': 'jpg',
        'compressionQuality': 82, 'adjustAspectRatio': 'false',
        'renderingRule': json.dumps({'rasterFunction': 'NaturalColor'}), 'f': 'image'
    }
    return f'{NAIP}?{urlencode(params)}'


def dimensions(path):
    result = subprocess.run(['magick', 'identify', '-format', '%m %w %h', str(path)],
                            text=True, capture_output=True, check=True)
    return result.stdout.strip()


def download(job):
    url, path, width, height = job[:4]
    refresh = len(job) > 4 and job[4]
    expected = f'JPEG {width} {height}'
    if not refresh and path.exists() and dimensions(path) == expected:
        return
    path.parent.mkdir(exist_ok=True, parents=True)
    pending = path.with_suffix('.part')
    for attempt in range(4):
        try:
            with urlopen(url, timeout=60) as response:
                pending.write_bytes(response.read())
            if dimensions(pending) != expected:
                raise ValueError(f'{path.name}: expected {expected}, got {dimensions(pending)}')
            pending.replace(path)
            return
        except (OSError, ValueError, subprocess.CalledProcessError) as error:
            pending.unlink(missing_ok=True)
            if attempt == 3:
                raise RuntimeError(f'Could not download {path.name}: {error}') from error
            time.sleep(2 ** attempt)


def build(root, workers, refresh):
    frame = frame_from_repo(root)
    out = root / 'Web/data/map-imagery'
    out.mkdir(exist_ok=True, parents=True)
    detail_jobs = []
    for row in range(ROW0, ROW0 + ROWS):
        for col in range(COL0, COL0 + COLS):
            bounds = (col * TILE_M, row * TILE_M, (col + 1) * TILE_M, (row + 1) * TILE_M)
            detail_jobs.append((naip_url(bounds, frame, TILE_PX, TILE_PX), out / f'naip/{col}_{row}.jpg', TILE_PX, TILE_PX, refresh))

    west, south, east, north = geo_bounds(REGION, frame)
    col0, col1 = (math.floor((lon + 180) / LANDSAT_SPAN) for lon in (west, east))
    row0, row1 = (math.floor((90 - lat) / LANDSAT_SPAN) for lat in (north, south))
    lon0, lon1 = (col0 * LANDSAT_SPAN - 180, (col1 + 1) * LANDSAT_SPAN - 180)
    lat0, lat1 = (90 - row0 * LANDSAT_SPAN, 90 - (row1 + 1) * LANDSAT_SPAN)
    satellite_bounds = [
        (lon0 - frame['lon0']) * frame['kx'], (frame['lat0'] - lat0) * frame['ky'],
        (lon1 - frame['lon0']) * frame['kx'], (frame['lat0'] - lat1) * frame['ky']
    ]
    with tempfile.TemporaryDirectory() as temp, ThreadPoolExecutor(max_workers=workers) as pool:
        temp = Path(temp)
        satellite_jobs = [
            (f'{LANDSAT}/{row}/{col}.jpeg', temp / f'{row}_{col}.jpg', 512, 512)
            for row in range(row0, row1 + 1) for col in range(col0, col1 + 1)
        ]
        overview = (naip_url(DETAIL, frame, 1920, 1728), out / 'aerial.jpg', 1920, 1728, refresh)
        satellite_jobs_pending = [pool.submit(download, job) for job in satellite_jobs] if refresh or not (out / 'landsat.jpg').exists() else []
        aerial_jobs_pending = [pool.submit(download, job) for job in [overview, *detail_jobs]]
        if satellite_jobs_pending:
            for future in satellite_jobs_pending:
                future.result()
            # Keep the Landsat bounds intact while limiting the decoded size on mobile.
            strips = []
            for row in range(row0, row1 + 1):
                strip = temp / f'row-{row}.miff'
                cells = [str(temp / f'{row}_{col}.jpg') for col in range(col0, col1 + 1)]
                subprocess.run(['magick', *cells, '+append', str(strip)], check=True)
                strips.append(str(strip))
            subplot = out / 'landsat.part'
            subprocess.run(['magick', *strips, '-append', '-resize', '2560x2560>', '-quality', '86',
                            'jpeg:' + str(subplot)], check=True)
            subplot.replace(out / 'landsat.jpg')
            print('Prepared regional Landsat mosaic', flush=True)

        for index, future in enumerate(aerial_jobs_pending, 1):
            future.result()
            if index % 20 == 0 or index == len(aerial_jobs_pending):
                print(f'Prepared {index}/{len(aerial_jobs_pending)} aerial images', flush=True)

    manifest = {
        'version': 1, 'downloaded': date.today().isoformat(),
        'satellite': {'file': 'landsat.jpg', 'bounds': satellite_bounds,
                      'credit': 'NASA GIBS · Landsat WELD (2000 annual mosaic)'},
        'aerial': {'file': 'aerial.jpg', 'bounds': DETAIL, 'credit': 'USDA NAIP · USGS The National Map'},
        'tiles': {'size': TILE_M, 'pixels': TILE_PX, 'col0': COL0, 'row0': ROW0, 'cols': COLS, 'rows': ROWS}
    }
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workers', type=int, default=6)
    parser.add_argument('--refresh', action='store_true', help='Refresh previously bundled images')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[2]
    build(root, args.workers, args.refresh)
