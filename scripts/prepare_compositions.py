"""Convert the committed Mutopia MIDI files to synthesizer-neutral scores.

Run: python scripts/prepare_compositions.py
Only Python's standard library is needed. No recording or instrument samples are used.
"""

import json
import struct
from collections import defaultdict, deque
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE_URL = "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=1780"


def read_midi(path):
    """Read notes and tempo changes from a metrical SMF format 0/1 file."""
    data = path.read_bytes()
    if data[:4] != b"MThd":
        raise ValueError("Not a Standard MIDI File")
    header_size = int.from_bytes(data[4:8], "big")
    format_id, tracks, division = struct.unpack(">HHH", data[8:14])
    if format_id not in (0, 1) or division & 0x8000:
        raise ValueError("Only synchronous, ticks-per-quarter MIDI is supported")
    cursor = 8 + header_size
    notes, tempos = [], [(0, 500000)]
    for _ in range(tracks):
        if data[cursor:cursor + 4] != b"MTrk":
            raise ValueError("Missing MIDI track")
        length = int.from_bytes(data[cursor + 4:cursor + 8], "big")
        track = data[cursor + 8:cursor + 8 + length]
        cursor += 8 + length
        offset, tick, running = 0, 0, None
        held = defaultdict(deque)

        def vlq():
            nonlocal offset
            value = 0
            for _ in range(4):
                byte = track[offset]
                offset += 1
                value = (value << 7) | (byte & 0x7f)
                if byte < 128:
                    return value
            raise ValueError("Invalid MIDI variable-length integer")

        while offset < len(track):
            tick += vlq()
            status = track[offset]
            if status >= 128:
                offset += 1
                if status < 0xf0:
                    running = status
            else:
                if running is None:
                    raise ValueError("Missing MIDI running status")
                status = running
            if status == 0xff:
                kind = track[offset]
                offset += 1
                size = vlq()
                payload = track[offset:offset + size]
                offset += size
                if kind == 0x51:
                    tempos.append((tick, int.from_bytes(payload, "big")))
                if kind == 0x2f:
                    break
            elif status in (0xf0, 0xf7):
                size = vlq()
                offset += size
                running = None
            elif status < 0xf0:
                kind, channel = status >> 4, status & 15
                size = 1 if kind in (0xc, 0xd) else 2
                payload = track[offset:offset + size]
                offset += size
                if kind == 0x9 and payload[1] > 0:
                    held[channel, payload[0]].append((tick, payload[1]))
                elif kind == 0x8 or (kind == 0x9 and payload[1] == 0):
                    key = (channel, payload[0])
                    if held[key]:
                        start, velocity = held[key].popleft()
                        if tick > start:
                            notes.append((start, tick, payload[0], velocity))
            else:
                raise ValueError(f"Unsupported MIDI event {status:#x}")
        if any(held.values()):
            raise ValueError("MIDI has notes without note-off events")
    return division, sorted(notes), sorted(dict(tempos).items())


def timed_notes(path, end_quarters=None, playback_rate=1):
    division, notes, tempos = read_midi(path)

    def seconds(tick):
        elapsed, previous, tempo = 0.0, 0, 500000
        for at, updated in tempos:
            if at > tick:
                break
            elapsed += (at - previous) * tempo / division / 1e6
            previous, tempo = at, updated
        return (elapsed + (tick - previous) * tempo / division / 1e6) / playback_rate

    end = (max(stop for _, stop, _, _ in notes)
           if end_quarters is None else round(end_quarters * division))
    excerpt = [
        {
            "time": round(seconds(start), 6),
            "duration": round(seconds(min(stop, end)) - seconds(start), 6),
            "midi": midi,
            "velocity": round(velocity / 127, 4),
        }
        for start, stop, midi, velocity in notes if start < end
    ]
    return round(seconds(end), 6), excerpt


def make_excerpt(path, end_quarters=45):
    # End at the release of the D-minor cadence, before the next phrase (45.75).
    duration, notes = timed_notes(path, end_quarters, playback_rate=0.5)
    return {
        "id": "bwv565-opening",
        "title": "Toccata d-moll BWV 565 — początek",
        "composer": "Johann Sebastian Bach",
        "excerpt": "Wstęp i pasaże, do kadencji przed kolejną frazą — połowa tempa (ok. 90 s).",
        "source": {"name": "Mutopia Project · Public Domain", "url": SOURCE_URL},
        "duration": duration,
        "notes": notes,
    }


def make_fur_elise(path):
    duration, notes = timed_notes(path)
    return {
        "id": "fur-elise",
        "title": "Dla Elizy (Für Elise), WoO 59",
        "composer": "Ludwig van Beethoven",
        "excerpt": "Wersja z MIDI bez powtórek — około 2 min 10 s.",
        "source": {
            "name": "Mutopia Project · Public Domain · Stelios Samelis",
            "url": "https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=931",
        },
        "duration": duration,
        "notes": notes,
    }


if __name__ == "__main__":
    for name, prepare in (("bwv565", make_excerpt), ("fur-elise", make_fur_elise)):
        output = ROOT / f"frontend/src/data/compositions/{name}.json"
        score = prepare(ROOT / f"data/scores/{name}.mid")
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(score, ensure_ascii=False, indent=4) + "\n", encoding="utf-8")
        print(f"{output}: {len(score['notes'])} notes, {score['duration']:.2f} s")
