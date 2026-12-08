"""Independent OGLE photometry -> normalized periodic wavetable JSON pipeline."""
import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from scipy.signal import savgol_filter

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://www.astrouw.edu.pl/ogle/ogle4/OCVS/lmc/cep'


def prepare(path, source, size=2048):
    data = np.loadtxt(path, ndmin=2)
    if data.shape[1] != 3:
        raise ValueError(f'{path}: expected time, magnitude, uncertainty')
    time, magnitude, error = data.T
    finite = np.isfinite(data).all(axis=1) & (error > 0)
    if finite.sum() < 150:
        raise ValueError(f'{path}: fewer than 150 valid observations')
    mag = magnitude[finite]
    err = error[finite]
    median = np.median(mag)
    mag_limit = max(6 * 1.4826 * np.median(np.abs(mag-median)), .05)
    error_limit = np.median(err) + max(4*1.4826*np.median(np.abs(err-np.median(err))), .01)
    keep = finite & (np.abs(magnitude-median) <= mag_limit) & (error <= error_limit)
    raw_plot = np.isfinite(time) & np.isfinite(magnitude)
    stages = {'raw': {'x': time[raw_plot].tolist(), 'y': magnitude[raw_plot].tolist()}}
    time, mag, err = time[keep], magnitude[keep], error[keep]
    stages['cleaned'] = {'x': time.tolist(), 'y': mag.tolist()}
    period = source['period_days']
    if period <= 0:
        raise ValueError('Period must be positive')
    phase = ((time-source['epoch_hjd_minus_2450000']) % period)/period
    stages['folded'] = {'x': phase.tolist(), 'y': mag.tolist()}
    flux = 10**(-.4*(mag-np.median(mag)))
    flux_error = .4*np.log(10)*flux*err
    stages['flux'] = {'x': phase.tolist(), 'y': flux.tolist()}
    bins = np.minimum((phase*128).astype(int),127)
    occupied = np.unique(bins)
    coverage = len(occupied)/128
    if len(time)<150 or coverage<.85:
        raise ValueError(f'{path}: insufficient clean measurements or phase coverage')
    centers = (occupied+.5)/128
    values = np.array([np.average(flux[bins==i],weights=1/flux_error[bins==i]**2) for i in occupied])
    stages['binned'] = {'x': centers.tolist(), 'y': values.tolist()}
    x = np.arange(size)/size
    table = np.interp(x,np.concatenate([centers-1,centers,centers+1]),np.tile(values,3))
    stages['interpolated'] = {'x': x.tolist(), 'y': table.tolist()}
    table = savgol_filter(np.pad(table,50,mode='wrap'),101,3)[50:-50]
    stages['smoothed'] = {'x': x.tolist(), 'y': table.tolist()}
    table -= table.mean()
    stages['centered'] = {'x': x.tolist(), 'y': table.tolist()}
    peak = np.max(np.abs(table))
    if not np.isfinite(table).all() or peak<1e-12:
        raise ValueError(f'{path}: invalid or constant waveform')
    table /= peak
    return {**source,'schema_version':2,'stages':stages,'sample_count':size,'phase':x.tolist(),'samples':table.tolist(),
            'quality':{'raw_observations':len(data),'clean_observations':len(time),
                       'phase_coverage_128':coverage,'mean_error_mag':float(err.mean())},
            'provenance':{'photometry_url':f"{BASE}/phot/I/{source['id']}.dat",
                          'catalog_url':f'{BASE}/cepF.dat','raw_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
                          'processing':'MAD cleaning; phase folding; relative flux; inverse flux-variance bins; periodic interpolation; Savitzky-Golay 101/3; zero mean; peak normalization',
                          'selection':'Five contrasting fundamental-mode LMC Cepheids selected in the preceding prototype.'}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download',action='store_true',help='Download missing raw files from OGLE')
    parser.add_argument('--data-dir',type=Path,default=ROOT/'data',help='Storage for raw/ and processed/; manifest remains data/sources.json')
    args = parser.parse_args()
    sources = json.loads((ROOT/'data/sources.json').read_text(encoding='utf-8'))
    output = args.data_dir.resolve()/'processed'
    output.mkdir(parents=True,exist_ok=True)
    for source in sources:
        path = args.data_dir.resolve()/'raw'/f"{source['id']}.dat"
        if not path.exists():
            if not args.download:
                raise SystemExit(f'Missing {path}; use --download')
            path.parent.mkdir(parents=True,exist_ok=True)
            request = Request(f"{BASE}/phot/I/{source['id']}.dat",headers={'User-Agent':'Astroinformatics-Wavetable/1.0'})
            with urlopen(request,timeout=30) as response:
                path.write_bytes(response.read())
        result = prepare(path,source)
        (output/f"{source['id']}.json").write_text(json.dumps(result,ensure_ascii=False,allow_nan=False),encoding='utf-8')
        print(f"{source['id']}: {result['quality']['clean_observations']} measurements, {result['sample_count']} samples")


if __name__=='__main__':
    main()
