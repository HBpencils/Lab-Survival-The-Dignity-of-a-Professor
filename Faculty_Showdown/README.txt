Faculty Showdown 모바일판 · 조원 편집용

1. ZIP을 모두 압축 해제한 뒤 index.html을 브라우저로 여세요.
2. VS Code에서 압축을 푼 폴더 전체를 열고 수정하세요. 저장한 뒤 브라우저를 새로고침하면 반영됩니다.

game.js       이동, 입력, 공격 판정, 스킬 효과, AI, 화면 그리기
game-data.js  교수별 체력·공격 수치·스킬 대기 시간과 이미지 경로
style.css     조이스틱과 버튼 크기·배치, 메뉴 디자인
index.html    게임 화면과 메뉴의 HTML 구조
assets/       전장, 캐릭터, 동작별 이미지
sound.js      효과음·배경음악 (자세한 내용은 SOUND_GUIDE.txt)
sounds/       직접 만든 음원(.ogg/.mp3/.wav)을 넣는 폴더 — 비어 있으면 합성음 사용

예: 은종현의 강공격 그림은 assets/eun_HEAVY.webp입니다. 같은 이름과 형식으로 교체하면 연결됩니다. PNG로 바꿀 때는 game-data.js에서 이미지 경로의 확장자도 바꾸세요. 동작 그림은 투명 배경과 원본 비율을 유지하세요.
캐릭터 파일명은 jeong(정인희), jang(장진호), seol(설인환), lee(이희란), bae(배근열), eun(은종현)입니다. LIGHT와 HEAVY는 Z와 X, A와 S는 각 스킬입니다.

수정 완료 후 index.html, style.css, game.js, game-data.js, sound.js, assets·sounds 폴더를 함께 압축해 팀에 전달하세요. 공개 사이트 반영은 별도 배포가 필요합니다.
