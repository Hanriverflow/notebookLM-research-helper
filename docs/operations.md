# 개발과 배포

저장소 루트에서 Node.js 20 이상으로 실행한다. 별도 런타임 패키지 설치나 API 키 설정은 필요 없다.

```sh
npm test
npm run check
npm run preview
```

미리보기는 `http://127.0.0.1:4318/?qa=1`에서 합성 데이터를 쓴다. 이 주소에서의 성공으로 로그인된 NotebookLM 페이지의 동작을 보증하지 않는다. 실제 확장으로 확인할 때는 Chrome 또는 Edge의 개발자 모드에서 `manifest.json`이 있는 `extension` 폴더를 로드한다.

배포 전에 패키지와 확장의 버전, 도움말과 설치 안내의 파일명을 맞춘다. Python 3가 있는 환경에서 다음 순서로 실행한다.

```sh
python tools/build-package.py
python qa/improvements/verify-package.py
```

검사 결과에는 ZIP 내부와 소스의 바이트 일치 여부 및 권한 목록 대조가 포함된다. 새 버전 ZIP만 배포 커밋에 넣고 기존 릴리스 파일은 보존한다. 릴리스 태그가 검증한 커밋을 가리키는지 확인한 뒤 설치 ZIP을 첨부한다. 공개된 자산을 다시 내려받아 배포 전 SHA-256과 비교한다.
