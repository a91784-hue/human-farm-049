# Recorded audio sources

These are recordings obtained from licensed public mirrors. They are not generated sounds.

| File | Recording / author | License | Source |
| --- | --- | --- | --- |
| pigeon-coo.ogg | Pigeons, winsx87; excerpt distributed as bird-pigeon-1 by Stendhal | CC0 1.0 | https://freesound.org/people/winsx87/sounds/152024/ |
| pigeon-flap.ogg | Pigeons, winsx87; excerpt distributed as bird-pigeon-flap-1 by Stendhal | CC0 1.0 | https://freesound.org/people/winsx87/sounds/152024/ |
| city-loop.ogg | NYC_street leve02l.wav, gezortenplotz; edited by Porrumentzio for Blanket | CC BY 3.0 | https://freesound.org/people/gezortenplotz/sounds/44796/ |
| room-tone.ogg | Apartment Room Tone.wav, cMilan; trimmed / level-normalized / Ogg encoded for motion-graphics | CC0 1.0 | https://freesound.org/people/cMilan/sounds/426767/ |

CC0: https://creativecommons.org/publicdomain/zero/1.0/

CC BY 3.0: https://creativecommons.org/licenses/by/3.0/

## Retrieval and changes

Retrieved 2026-12-07. Files are unchanged from the following pinned public distributions, apart from filenames. The game's audio engine applies playback gain, position, filtering, repetition and reverb.

- Pigeon recordings: https://github.com/arianne/stendhal/tree/95f3971e9974d74b3e2cb4ad877400309fb1284e/data/sounds ; license evidence: https://github.com/arianne/stendhal/blob/95f3971e9974d74b3e2cb4ad877400309fb1284e/doc/sources/audio-sfx.txt . Freesound original page did not load in the retrieval tool; Stendhal's asset-specific ledger identifies winsx87 and CC0 for both files.
- City recording: https://github.com/rafaelmardojai/blanket/blob/9d229d2be7cb6619135d55ff9e49926e40298686/data/resources/sounds/city.ogg ; https://github.com/rafaelmardojai/blanket/blob/9d229d2be7cb6619135d55ff9e49926e40298686/SOUNDS_LICENSING.md . Freesound source page independently verified CC BY 3.0, author gezortenplotz, New York street field recording. In-game use represents recorded facility playback, not an authentic Korean location recording.
- Room recording: https://github.com/Barty-Bart/motion-graphics/blob/3d83d987d658601d8a1269eb691622bdcd427335/skills/sound-effects/sfx/ambience/fs-426767-apartment-room-tone-wav.ogg ; licensing: https://github.com/Barty-Bart/motion-graphics/blob/3d83d987d658601d8a1269eb691622bdcd427335/skills/sound-effects/LICENSES.md . Freesound source page independently verified CC0, author cMilan, apartment field recording.

## Temporary spoken dialogue

The following WAV files were rendered locally on 2026-12-07 with the installed **Microsoft Heami (ko-KR)** Windows speech synthesizer. They are synthetic dialogue, not human voice performances. No Microsoft voice-engine files are redistributed. The game applies low-pass filtering, volume, spatial position and room reverb to the output.

| File | Spoken line | Rendering |
| --- | --- | --- |
| observer-049.wav | 실험체 사십구 번. 기상 확인. | Heami, rate −10%, pitch −1 semitone |
| observer-start.wav | 관찰을 시작합니다. | Heami, rate −10%, pitch −1 semitone |
| help-048.wav | 저기요. 밖에 누구 있어요? 문 좀 열어 주세요. | Heami, rate −4%, pitch +1 semitone |

All three files are mono 16-bit PCM at 16 kHz. `voice-validation.json` records duration and waveform levels. The on-screen specimen number remains **049**. The spoken Korean cardinal number is 49.

These fixed files make dialogue available without depending on which browser speech voices happen to be installed. They are temporary performance assets and can be replaced with directed human recordings by passing `observer1`, `observer2` and `help` URLs to `createChapterAudio({clips})`.
