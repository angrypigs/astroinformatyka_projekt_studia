import json
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi import Response
from .audio import render_tone

DATA = Path(__file__).resolve().parents[1]/'data/processed'
app = FastAPI(title='Astroinformatics wavetable API',version='0.1.0')


def files():
    return {p.stem:p for p in sorted(DATA.glob('OGLE-LMC-CEP-*.json'))}


@app.get('/api/health')
def health():
    return {'status':'ok','wavetables':len(files())}


@app.get('/api/wavetables')
def list_wavetables():
    result = []
    for path in files().values():
        data = json.loads(path.read_text(encoding='utf-8'))
        result.append({key:data[key] for key in ['id','period_days','sample_count','quality']})
    return result


@app.get('/api/wavetables/{star_id}')
def wavetable(star_id: str):
    path = files().get(star_id)
    if path is None:
        raise HTTPException(status_code=404,detail='Unknown wavetable')
    return FileResponse(path,media_type='application/json',headers={'Cache-Control':'no-store'})


@app.get('/api/wavetables/{star_id}/audio')
def wavetable_audio(star_id: str):
    path = files().get(star_id)
    if path is None:
        raise HTTPException(status_code=404,detail='Unknown wavetable')
    data = json.loads(path.read_text(encoding='utf-8'))
    try:
        audio = render_tone(data['samples'])
    except (ValueError,KeyError) as exc:
        raise HTTPException(status_code=422,detail='Invalid wavetable audio data') from exc
    return Response(content=audio,media_type='audio/wav',headers={
        'Content-Disposition':f'inline; filename="{star_id}_C4.wav"',
    })
