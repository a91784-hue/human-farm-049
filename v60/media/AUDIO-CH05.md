# CHAPTER 05 오디오 검수 상태

기존 실제 거리·비둘기·날갯짓 녹음을 재사용합니다. 계단 경보는 뒤쪽에서 감쇠하는 유한한 소리이며, 지상에서는 실내 팬·기계음과 실내 녹음이 꺼집니다. 도시 소리는 7.4초 이하 구절 사이에 공백을 두고 재생합니다. 비둘기의 응시와 외부 관찰 전환 때 거리·날갯짓·잔향을 끊습니다. 동일 배경음악을 지속 재생하지 않습니다.

- `YoonseoOutside`: `…나온 건가?` — 배우 녹음 없음. 자막만 제공.
- `observerExterior`: `049번. 외부 환경 적응 실험 개시.` — 4.207초 임시 Heami 합성 WAV. 배우 녹음으로 교체 필요.
- 새 임시 상호작용음: `stair-step`, `stair-alarm`, `exterior-door`.
- 기존 실제 녹음에서 구성한 구간: `street-distant`, `street-near-pigeon`, `street-flock`.
- `external-silence`와 `ending-blackout`은 음원 재생 키가 아니라 정적 전환 명령입니다.

최종 교체는 `voices.json`의 음성 ID 또는 `effects.json`의 `clips`에 파일 경로를 지정합니다. 두 파일의 상대 경로 기준은 `v60/media/`이며 절대 HTTPS URL도 지원합니다. 예: `voices/observerExterior.wav`, `effects/exterior-door.ogg`. 자세한 최종 에셋 규격은 `ASSET-FINAL.md`를 참고합니다. 타인이 만든 음원은 사용·배포 권한을 확보한 파일만 연결합니다.

성능: 시작 시 공통 환경 녹음 4개만 디코딩합니다. 안내 방송은 관련 공간 진입 시 준비하며, 외부 배우 녹음은 해당 공간/첫 사용 시 불러옵니다. 늦은 로딩이 이전 대사를 다시 재생하거나 다른 장면 위에 겹치지 않도록 제한합니다. 실제 음원 청음과 최종 영상의 합성 음량은 별도 검수해야 합니다.
