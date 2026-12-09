"""Trim fresh WinRT WAVs; preserve short breaths and normalize modestly.
Run once after render-voices.ps1. Uses only the Python standard library.
"""
from pathlib import Path
from array import array
import json
import sys
import wave

base = Path(__file__).resolve().parent
manifest = json.loads((base / 'voice-lines.json').read_text(encoding='utf-8'))
selected = set(','.join(sys.argv[1:]).split(',')) - {''}
processed = 0
for line in manifest['lines']:
    if selected and line['id'] not in selected:
        continue
    processed += 1
    target = base / line['file']
    with wave.open(str(target), 'rb') as source:
        rate = source.getframerate()
        assert source.getsampwidth() == 2 and source.getnchannels() == 1, target
        data = array('h', source.readframes(source.getnframes()))
    if sys.byteorder != 'little':
        data.byteswap()
    nonquiet = [i for i, sample in enumerate(data) if abs(sample) > 150]
    if nonquiet:
        data = data[max(0, nonquiet[0] - round(rate * .07)):min(len(data), nonquiet[-1] + round(rate * .18))]
    mean = sum(data) / max(1, len(data))
    peak = max(abs(sample - mean) for sample in data)
    gain = min(1.15, 23000 / max(1, peak))
    fade = max(1, round(rate * .012))
    result = array('h', (round((sample - mean) * gain * min(1, i / fade, (len(data) - 1 - i) / fade)) for i, sample in enumerate(data)))
    peak = max(abs(sample) for sample in result)
    if sys.byteorder != 'little':
        result.byteswap()
    with wave.open(str(target), 'wb') as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(result.tobytes())
    line.update(sampleRate=rate, channels=1, durationSeconds=round(len(data) / rate, 3), sizeBytes=target.stat().st_size, peakPCM16=peak)
manifest['processing'] = 'Trim low-level leading/trailing silence; 12 ms fades; DC removal; peak headroom. Runtime distance, lowpass and room reverb; no voice-engine binaries redistributed.'
(base / 'voice-lines.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('Processed', processed, 'voices;', sum(line['sizeBytes'] for line in manifest['lines']), 'bytes')
