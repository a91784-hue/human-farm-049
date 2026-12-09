# V60 음성·사운드

2026-12-09 · 기존 V50 파일은 변경하지 않았습니다.

이 버전은 외부 녹음 없이 재생할 수 있는 한국어 음성 45개를 포함합니다. Windows의 Microsoft Heami 한국어 합성으로 직접 생성한 고정 WAV입니다. 성우 녹음이나 자연스러운 연기 녹음으로 표시하지 않습니다. 파일은 16 kHz, 16-bit, mono PCM이며 전체 약 2.86 MB입니다.

프롤로그·독백·방송은 브라우저 TTS에 의존하지 않습니다. 장면별 파일을 미리 읽고, 현재 음성이 있으면 다른 독백을 겹치지 않습니다. ESC 일시정지, 인트로 건너뛰기, 챕터 재시작은 음성 및 늦게 도착한 다운로드의 재생을 취소합니다. 파일 오류 시 자막과 진행을 유지합니다.

## 적용된 소리

- 기존 라이선스 녹음: 성체 비둘기 울음, 날갯짓, 도시 및 실내 환경음. 출처는 `../../chapter01/assets/audio/CREDITS.md`입니다.
- 직접 합성한 짧은 효과: 물방울, 배관 떨림, 전기 잡음, 유리 긁힘, 철문·레버·차단문, 급여 장치, 불분명한 먼 기침과 호흡, 저음 충격.
- 평상시 공간 세부음은 7.5~18.5초 간격으로 하나씩 나옵니다. 원룸·복도·관제실·사육장에 따라 종류와 위치가 바뀝니다.
- 커튼 및 엔딩의 정적 구간에는 세부음 스케줄러가 작동하지 않습니다. 중요 장면은 별도 사운드 버스로 소리와 잔향을 함께 끊습니다.
- 프롤로그가 끝나거나 건너뛰면 인트로 독백·등록 음성이 남아서 원룸에 겹치지 않습니다.

## 파일과 대사

| ID | 파일 | 정확한 대사 | 길이(초) |
|---|---|---|---:|
| IntroQuestion | `voices/IntroQuestion.wav` | 비둘기 새끼를 본 적이 있나요? | 2.245 |
| IntroCuriosity | `voices/IntroCuriosity.wav` | 저는 그게 궁금했을 뿐입니다. | 2.289 |
| IntroFollow | `voices/IntroFollow.wav` | 그날부터 이상한 일이 생겼습니다. | 2.561 |
| YoonseoWake | `voices/YoonseoWake.wav` | 여기가 어디야? 누가 나를 여기 가둔 거야? | 3.569 |
| YoonseoDoor | `voices/YoonseoDoor.wav` | 잠겨 있잖아. | 1.153 |
| YoonseoPhone | `voices/YoonseoPhone.wav` | 신호가 없어. 나가야 해. | 2.629 |
| YoonseoEscape | `voices/YoonseoEscape.wav` | 나를 보고 있어. | 1.248 |
| YoonseoCorridor | `voices/YoonseoCorridor.wav` | 여긴 어디야? | 1.052 |
| YoonseoVoiceStopped | `voices/YoonseoVoiceStopped.wav` | 방금 사람 목소리였는데. | 2.092 |
| YoonseoWatched | `voices/YoonseoWatched.wav` | 여기서도 날 보고 있어. | 1.795 |
| YoonseoKeepMoving | `voices/YoonseoKeepMoving.wav` | 빨리 나가야 해. | 1.236 |
| YoonseoRecognize | `voices/YoonseoRecognize.wav` | 내가 있던 방이야. | 1.488 |
| YoonseoRecords | `voices/YoonseoRecords.wav` | 자는 동안에도 보고 있었어. | 2.180 |
| YoonseoOpened | `voices/YoonseoOpened.wav` | 열렸어. | 0.883 |
| YoonseoMyRoom | `voices/YoonseoMyRoom.wav` | 내가 있던 방이잖아. | 1.648 |
| YoonseoFarmHumans | `voices/YoonseoFarmHumans.wav` | 저 사람들, 뭐 하는 거야? | 2.289 |
| YoonseoFarmTruth | `voices/YoonseoFarmTruth.wav` | 사람을 가둬 놓고 키우는 거야? | 2.226 |
| YoonseoThreat | `voices/YoonseoThreat.wav` | 저 빛을 피해야 해. 뒤로 숨어. | 2.166 |
| YoonseoEscapeNow | `voices/YoonseoEscapeNow.wav` | 열렸어. 지금이야. | 2.327 |
| YoonseoOutside | `voices/YoonseoOutside.wav` | 나온 건가? | 0.982 |
| observer1 | `voices/observer1.wav` | 049번. 깨어났다. | 1.901 |
| feeding | `voices/feeding.wav` | 먹이를 지급합니다. | 1.667 |
| deviation | `voices/deviation.wav` | 049번이 사라졌습니다. 출입문을 닫습니다. | 4.703 |
| observerExterior | `voices/observerExterior.wav` | 049번. 밖으로 나왔다. 계속 지켜봐. | 4.316 |
| IntroRegister | `voices/IntroRegister.wav` | 049번. 확인. | 1.506 |
| help | `voices/help.wav` | 저기요. 밖에 누구 있어요? 문 좀 열어 주세요. | 4.891 |
| YoonseoClothes | `voices/YoonseoClothes.wav` | 이 옷은 뭐야? | 1.141 |
| YoonseoEarTag | `voices/YoonseoEarTag.wav` | 내 귀에… 뭐가 달려 있어. | 2.648 |
| YoonseoNumber | `voices/YoonseoNumber.wav` | 049번? | 1.074 |
| YoonseoMustEscape | `voices/YoonseoMustEscape.wav` | 여기서 나가야 해. | 1.348 |
| Subject048Outside | `voices/Subject048Outside.wav` | 밖에 누구 있어요? | 1.380 |
| Subject048Hush | `voices/Subject048Hush.wav` | 쉿… 쟤들이 보고 있어요. | 2.554 |
| Subject048Warning | `voices/Subject048Warning.wav` | 지금 나가면 안 돼요. | 1.631 |
| HumanPlea01 | `voices/HumanPlea01.wav` | 살려주세요… | 1.228 |
| HumanPlea02 | `voices/HumanPlea02.wav` | 제발 그만해! | 1.111 |
| HumanPlea03 | `voices/HumanPlea03.wav` | 나 집에 가고 싶어… | 1.669 |
| HumanPlea04 | `voices/HumanPlea04.wav` | 여기 사람 있어요! | 1.443 |
| HumanPlea05 | `voices/HumanPlea05.wav` | 다시는 안 그럴게요. | 1.650 |
| HumanPlea06 | `voices/HumanPlea06.wav` | 시키는 대로 할게요. | 1.646 |
| HumanPlea07 | `voices/HumanPlea07.wav` | 오늘은 제 차례 아니잖아요. | 2.028 |
| HumanPlea08 | `voices/HumanPlea08.wav` | 쉿… 쟤들이 듣고 있어. | 2.783 |
| HumanPlea09 | `voices/HumanPlea09.wav` | 시키는 대로 하면 안 아파. | 2.200 |
| HumanPlea10 | `voices/HumanPlea10.wav` | 도망가면 안 돼. | 1.479 |
| HumanPlea11 | `voices/HumanPlea11.wav` | 또 시작이야… | 1.248 |
| HumanPlea12 | `voices/HumanPlea12.wav` | 제발 문 좀 열어주세요. | 1.955 |

## 교체와 재생성

대사별 파일을 `voices.json`의 같은 ID에 연결하면 교체됩니다. 경로는 `voices.json` 기준입니다. 개발자 상태에는 기본 합성과 외부 교체 음성을 구분해서 표시합니다. WAV 또는 브라우저가 지원하는 OGG/MP3를 사용할 수 있으며, 실제 성우 녹음으로 교체할 때는 대사 길이를 위 표에 가깝게 유지하는 편이 장면 타이밍에 유리합니다.

Windows 한국어 음성이 설치된 환경에서 `powershell.exe -File render-voices.ps1` 실행 후 `python finish-voices.py`를 한 번 실행하면 생성·트리밍·메타데이터 갱신이 가능합니다. 원본 엔진 바이너리는 배포하지 않습니다. 일부만 다시 만들 때는 `render-voices.ps1 -Ids ID1,ID2`와 `python finish-voices.py ID1,ID2`를 같은 ID 목록으로 실행합니다. 이전 WAV 26개는 이번 추가 생성 과정에서 바꾸지 않았습니다.

효과음 교체는 `effects.json`의 `clips`에 효과 ID와 파일 경로를 넣습니다. 현재 필수 효과 파일을 기다리는 상태가 아니며, 빈 `clips`는 내장 효과 사용을 뜻합니다.

## 검증 범위

`node --test tests/v60-audio.test.js tests/v60-director.test.js`로 실제 WAV 형식·길이·크기, 지연 로딩, 인트로 건너뛰기, 재시작 후 늦은 음성 재생 방지, 정적과 일시정지, 엔딩 대사 완료, 행동 이후 독백 간격을 검증합니다.

자동 검사는 오디오 생명주기와 파일을 검증합니다. 실제 스피커에서의 감정 전달, 조용한 효과의 청취성, 브라우저별 최종 음량과 RTX 4060 프레임 성능까지 측정했다는 뜻은 아닙니다. 기침·호흡 효과는 녹음된 인간 소리가 아닌 합성 효과입니다.

## 추가 인간 음성의 출처와 제약

신원 확인 독백 4개, 048호 대사 3개, 시설 안쪽의 짧은 인간 음성 12개를 같은 Microsoft Heami 한국어 엔진으로 직접 생성했습니다. 시설 음성은 `HumanPlea01`부터 `HumanPlea12`까지이며 각 파일의 음높이·속도 설정을 `voice-lines.json`의 `ssmlPitch` / `ssmlRate`에 기록했습니다. 같은 합성 화자의 억양을 제한적으로 바꾼 소리입니다. 여러 배우의 녹음, 실제 비명이나 고통을 연기한 녹음이라고 표시하지 않습니다.

`playHuman(id, position, options)`은 준비된 실제 WAV만 별도 공간 음성 버스에 재생합니다. 최대 2개가 동시에 재생되며 방송·윤서 독백·정적에는 양보합니다. `stopHuman()`은 소스와 별도 잔향을 모두 지웁니다. 미리 읽기가 늦게 끝나도 직접 재생을 다시 요청하기 전에는 소리가 나지 않습니다. `prepareHumanVoices(ids)`로 해당 공간에서 필요한 파일만 준비합니다. 위치, 저역 통과 필터, 거리 감쇠와 잔향은 엔진에서 처리하며, 같은 대사를 지속적으로 반복하는 음악 트랙을 추가하지 않습니다.
