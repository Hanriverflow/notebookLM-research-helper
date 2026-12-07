# 리서치 포켓

데스크톱 브라우저 옆 패널에서 유튜브 영상을 고르고 NotebookLM 자료를 Markdown 또는 다른 AI에 붙여 넣을 텍스트로 꺼낸다. 개인 브라우저에서 동작하며 별도 서버나 AI 계정 연동은 필요 없다.

```text
├── CLAUDE.md / AGENTS.md → 프로젝트 작업의 출발점
├── extension/AGENTS.md → 브라우저 실행 코드와 패널 상태
├── tools/AGENTS.md → 로컬 미리보기·검사·배포 도구
└── docs/
    ├── architecture.md → 페이지·패널·저장소 사이의 흐름
    ├── business-rules.md → 선택, 본문 상태와 두 복사 목적
    ├── security.md → 계정 경계와 자료의 수명
    ├── standards.md → 변경 시 지킬 구조와 검사
    ├── engineering-notes.md → 재현하기 어려운 오류
    ├── operations.md → 개발·검증·설치 순서
    ├── contracts.md → 사용자에게 전달되는 출력
    └── tracking/
        ├── status.md → 구현 및 검증 범위
        ├── findings.md → 남은 외부 검증
        └── decisions/
            ├── index.md → 결정 목록
            └── 0001-copy-boundaries.md → 복사 목적과 저장 범위를 나눈 이유
```

- 검토한 글로 페이지를 만들 때 분석 자료를 몰래 붙이지 않는다. 복사는 전송이나 게시가 아니다.
- 연결된 노트북·계정을 확인하지 못하면 클립보드를 쓰지 않는다. 확인 실패와 확인된 변경을 구별한다.
- 분석 초안은 패널 밖으로 저장하지 않는다. 사용자가 직접 저장하는 양식과 혼동하지 않는다.

작업 전 `docs/standards.md`, `docs/engineering-notes.md`와 해당 폴더의 `AGENTS.md`를 읽는다. 추출·탭 선택을 바꿀 때는 `docs/security.md`, 내보내기나 인용 형식을 바꿀 때는 `docs/contracts.md`를 먼저 대조한다. 다른 계정의 자료가 섞이거나 공유용에 비공개 본문이 따라가는 경우는 즉시 사용자에게 알린다. 즉시 해결할 수 없는 다른 문제는 `docs/tracking/findings.md`에 조건과 영향 범위를 남긴다.
