# V4.0 audio provenance

## Shared field recordings

V4.0 references the original, preserved files in `chapter01/assets/audio/` rather than duplicating them. Original recording attribution, license links and pinned distribution sources remain in [the shared audio ledger](../../../../chapter01/assets/audio/CREDITS.md). The previous published releases are preserved.

- `pigeon-coo.ogg` and `pigeon-flap.ogg`: winsx87, CC0, recorded adult pigeons.
- `city-loop.ogg`: gezortenplotz, CC BY 3.0, excerpt distributed by Blanket.
- `room-tone.ogg`: cMilan, CC0, apartment room recording.
- `help-048.wav`: the previous temporary Microsoft Heami system synthesis. This is **not a human performance**. It is filtered and played from behind door 048, and can be cancelled immediately.

## New temporary announcement

`observer-v35-049.wav` was rendered locally on 2026-12-07 using the installed Microsoft Heami (ko-KR) Windows speech synthesizer. It is **temporary synthetic dialogue, not a recorded human actor**. Only rendered output is included; no speech engine binaries are redistributed.

- Displayed line: **049번. 기상 확인.**
- Spoken line: **공사구 번. 기상 확인.** The specimen identifier is read digit by digit.
- One sentence only. The earlier “관찰을 시작합니다” clip is neither loaded nor played in V3.5.
- Voice settings: rate −9%, pitch −1 semitone.
- Mono 16-bit PCM, 16 kHz, 2.817188 seconds. No clipping; measured peak 0.650665 and RMS 0.078474.
- Exact rendering and waveform data: `voice-source.json` and `voice-validation.json`.

For a final human performance, replace `observer1` and `help` through `createChapterAudio({ clips })`. Missing final assets are: a restrained Korean observer saying “049번. 기상 확인.”, and a quiet, urgent adult asking “저기요. 밖에 누구 있어요? 문 좀 열어 주세요.” Neither file should include music, reverb or background effects; the engine adds the room acoustics.

## Sound design

Curtain friction, glass taps, claw contacts, electrical contactors, camera servo, switch/key clicks, door impacts and low machinery are temporary procedural Web Audio effects. They are not represented as field recordings. The close coo and distant wing movement use the licensed recordings above, with different spatial positions and filtering.

There is no music loop. The reveal cuts the exterior playback and room bed, spaces out individual cues, then gates effects and reverberation after a 170 ms low impact. The observer plays alone after that silence. All authored timing uses `AudioContext.currentTime`, and pauses suspend that clock.

Archive playback currently replays the same one-line temporary announcement with a small-speaker filter. It does not introduce additional, unrecorded dialogue.

## Chapter 04 temporary announcements

The following files were rendered locally on 2026-12-07 with the installed Microsoft Heami (ko-KR) Windows synthesizer. These are **temporary synthetic dialogue, not human voice recordings**. There is no browser speech synthesis dependency. Only the rendered output is included, with no speech-engine binaries.

| File | Displayed line | Spoken line | Duration |
| --- | --- | --- | --- |
| feeding-v40.wav | 정기 급여를 시작합니다. | 정기 급여를 시작합니다. | 2.911 s |
| deviation-v40.wav | 049번. 지정 구역 이탈. | 공사구 번. 지정 구역 이탈. | 3.317438 s |

Both files are mono, 16-bit PCM at 16 kHz, rendered at −6% speech rate and −1 semitone pitch. Their peak amplitudes are 0.569092 and 0.649872 respectively, without clipping. `voice-v40-source.json` preserves the spoken text and provenance; `voice-v40-validation.json` records durations, waveform levels and SHA-256 hashes.

Final actor recordings remain missing. Supply clean, dry Korean performances of the two lines above; no music or baked reverb is needed. `configureVoices({ feeding: URL, deviation: URL })` loads replacements and invalidates any cached default buffer. The existing `observer1` and `help` overrides are also supported, as is `loadManifest(url)` with a `clips` object. Replacement clips are described as supplied audio, without assuming they were recorded by a human.

## Chapter 04 sound design and limits

- Farm, service passage and stairs use separate cached reverberation profiles, with quieter room recordings and selectively adjustable industrial air/motor sound. There is no music loop.
- The feed signal, duct shutter, conditioning bell, warning phrase, security lock, lever, gate impact, flashlight switch and metal footsteps are **procedural temporary effects**, not source recordings.
- The distant cough is an indistinct **procedural placeholder**, not a recording of a human. This empty-space test build adds no human model or footage through the audio system.
- Approaching/rear wing sounds use the existing licensed adult-pigeon wing recording. Their HRTF position moves along the requested path on the AudioContext clock, which freezes on pause.
- Repeated machinery, signal, warning, moving-wing or cough cues replace the previous cue in their group. They do not accumulate indefinitely. Each warning phrase is finite.
- `silenceBlackout(position)` ends its short electrical cut-off cue after 160 ms and gates the room bed, effects and reverb. `silenceWithImpact` retains the Chapter 01 timing at 170 ms. Dialogue and help loops are cancelled at the cut.

## CHAPTER 05 temporary exterior announcement

`exterior-v60.wav` was rendered locally on 2026-12-08 using Windows.Media.SpeechSynthesis, Microsoft Heami (ko-KR), rate −6%, pitch −1 semitone. It is **system-synthesized temporary dialogue, not an actor recording**. Displayed line: “049번. 외부 환경 적응 실험 개시.” Spoken digits use the same “공사구 번” pronunciation as the existing temporary 049 recordings. No speech-engine binaries are redistributed. Source and WAV validation metadata are in `voice-v60-source.json`. Replace through `v60/media/voices.json` → `observerExterior` for the final release.
