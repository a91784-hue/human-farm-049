# V3.5 audio provenance

## Shared field recordings

V3.5 references the original, preserved files in `chapter01/assets/audio/` rather than duplicating them. Original recording attribution, license links and pinned distribution sources remain in [the shared audio ledger](../../../../chapter01/assets/audio/CREDITS.md).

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
