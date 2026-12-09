# V60 성인 피사체 구현 — 현재 사양

근거리 얼굴은 MakeHuman Community 공식 `base.obj`에서 가져온 CC0 해부학적 머리다. 원본의 코·입술·턱·눈꺼풀·귀를 보존하고 게임 크기에 맞춰 추출했다. 환자복 몸통과 손·신발, 머리카락, 눈, 귀표는 이 프로젝트에서 만든 실제 3D 표면이다. 얼굴을 그린 평면이나 캡슐 인형을 사용하지 않는다.

- 실제 머리: 4,244 정점 / 8,440 삼각형. 근거리 완성 피사체는 약 11,800 삼각형, 한 번의 draw.
- 누렇게 오염된 흰 환자복, 낮은 체중의 숙인 자세, 피곤한 얼굴과 어두운 눈밑, 성인별 머리와 체형.
- 인체가 +Z를 바라볼 때 해부학적 왼쪽은 local +X다. 이 귀에 노란 소 귀표와 각자의 047/048/049/050/051 번호를 실제 스킨 메시로 붙였다. 숫자도 지오메트리다.
- 근거리 두 사람은 최대 8Hz로 자세를 바꾼다. 먼 여섯 사람은 번호와 외형이 다른 정적 메시 한 배치이며 개별 애니메이션이 없다.
- 농장 주민 시스템은 최대 5 draw: 근거리 2, 먼 사람 병합 1, 뒤쪽 벽 명암 패치 1, 음식 그릇 인스턴스 1. 추가 광원과 그림자 패스는 없다.
- 그릇은 실제 3D이며 급여 때 손 사이로 올라오고 다음 신호에 움직임이 멈춘다.
- 049 수면 인물도 같은 흰 의복·얼굴·왼귀 귀표를 갖는다. 얇은 3D 이불 아래 몸을 배치하고 CCTV 절대 시간에 맞춰 호흡한다.

## API

```js
import {createSubject,createCaptiveResidents,createFarmResidents,createSleepingCaptive} from './captive.js';
const subject=createSubject(THREE,{id:'048',variant:3,position:[0,0,0],rotation:0,pose:'standing'});
scene.add(subject.group);
subject.setPose('feeding'); // standing / seated / feeding / sleeping
subject.setTime(2);         // 절대 시간, 시네마틱/CCTV
subject.update(dt);         // 최대 8Hz
subject.dispose();
```

`createFarmResidents`는 기존 `createCaptiveResidents`의 별칭이다. 기존 농장 `setActive`, `startFeeding`, `startConditioning`, `update`, `reset`, `restore({feedingComplete,blackout})`, `dispose`는 유지한다. 완료 체크포인트는 정지 신호 이후 자세를 곧바로 복원한다.

기본 성인 키는 약 1.70m, 눈 높이 약 1.583m이고 변형에 따라 달라진다. `diagnostics.headHeight`, `eyeHeight`, `leftEarTagCenter`는 그룹 크기를 반영한 기준치다. 숙인 자세 때문에 실제 월드 좌표는 조금 달라지므로 근접 카메라는 본 월드 좌표를 사용하면 정확하다.

## 원본 및 배포 권리

- 공식 원본: https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj
- 공식 원본 자산 다운로드: https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data/3dobjs/base.obj
- 자산 정책: https://static.makehumancommunity.org/about/license.html
- 자산 라이선스: `assets/MAKEHUMAN-CC0.txt` (CC0 1.0, 상업 이용 가능). MakeHuman 소프트웨어 코드를 복사하거나 포함하지 않는다.
- 원본 SHA256: `8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c`
- 재생성: `python tools/extract-v60-human-head.py /path/to/base.obj`.
- 런타임 파생 파일은 `assets/makehuman-head.js` 약235KB다. 원본 OBJ는 배포 폴더에 포함하지 않는다.

## 검수 범위

자동 검사는 실제 머리 메시·왼귀 식별번호·흰 의복·공유 factory·급여와 정지·그릇·업데이트 제한·체크포인트·수면 CCTV 호흡을 확인한다. 화면의 인물 품질과 GPU 프레임 비용은 통합 장면에서 별도로 검수한다. 이 문서는 실사 인물 품질이나 RTX 4060 성능을 인증하지 않는다.
