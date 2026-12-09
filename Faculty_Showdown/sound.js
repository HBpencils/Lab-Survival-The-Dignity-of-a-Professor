/* =====================================================================
 * sound.js — Faculty Showdown 사운드 매니저
 * ---------------------------------------------------------------------
 *  ● 하는 일
 *    1) sounds/ 폴더에 음원 파일(.ogg/.mp3/.wav)이 있으면 그 파일을 우선 재생
 *    2) 파일이 없거나 불러오기에 실패하면 Web Audio API로 소리를 "직접 합성"해서 재생
 *    3) 상황별 BGM 루프 재생 + 같은 곡이면 끊지 않고 유지, 다른 곡이면 페이드 전환
 *    4) 브라우저 자동재생 정책 처리(첫 클릭/터치/키 입력 때 오디오 켜기)
 *    5) 음소거(화면 버튼 + M 키), BGM/효과음 볼륨 조절, 설정 저장(localStorage)
 *
 *  ● 게임 코드에서 쓰는 방법 (전역 객체 window.GameSound)
 *    GameSound.play('hit_heavy', {pan:-0.5, vol:0.8, delay:0.2})  // 효과음
 *    GameSound.bgm('battle')                                       // BGM 전환
 *    GameSound.duck(true)                                          // 일시정지 때 BGM 작게
 *    GameSound.setIntensity(1)                                     // 위기 상황 → 드럼 레이어 추가
 *    GameSound.toggleMute()
 *
 *  ● 직접 만든 음원 넣기
 *    sounds/ 폴더에 아래 "파일 이름표"와 같은 이름으로 넣으면 끝.
 *    예) sounds/bgm_battle.mp3, sounds/hit_heavy.wav
 *    확장자는 ogg → mp3 → wav 순서로 찾습니다.
 *
 *  ● 모든 기능은 try-catch로 감싸 두어서, 오디오가 안 되는 환경에서도
 *    게임은 멈추지 않고 소리만 안 납니다.
 * ===================================================================== */
(function () {
  'use strict';

  /* ---------- 0. 설정 (index.html에서 window.SOUND_CONFIG로 덮어쓸 수 있음) ---------- */
  const CONFIG = Object.assign({
    basePath: 'sounds/',                 // 음원 폴더 (assets/audio/ 로 바꿔도 됨)
    extensions: ['ogg', 'mp3', 'wav'],   // 찾을 확장자 순서
    useFiles: true,                      // false면 파일을 찾지 않고 합성음만 사용
    manifest: null,                      // 예: ['bgm_title','hit_heavy'] → 이 파일만 찾음(404 로그 줄이기)
    fadeTime: 0.8,                       // BGM 전환 페이드 시간(초)
    maxVoices: 28,                       // 동시에 울리는 효과음 최대 개수
    defaults: { muted: false, bgm: 0.55, sfx: 0.8 }
  }, window.SOUND_CONFIG || {});

  /* ---------- 1. 파일 이름표 ---------- */
  // BGM: sounds/bgm_<이름>.mp3   (예: bgm_title.mp3)
  const BGM_NAMES = ['title', 'battle', 'boss', 'victory', 'ending', 'defeat'];
  // 효과음: sounds/<이름>.mp3   (예: hit_heavy.mp3)
  const SFX_NAMES = [
    'ui_move', 'ui_select', 'ui_click', 'ui_confirm', 'ui_back', 'ui_pause', 'deny', 'fight_start',
    'step', 'jump', 'land', 'dash', 'backstep', 'teleport', 'powerup',
    'guard', 'block',
    'swing_light', 'swing_heavy', 'hit_light', 'hit_heavy', 'hit_shot',
    'skill_slash', 'skill_flask', 'skill_pillar', 'skill_led', 'skill_wave', 'skill_carbon',
    'skill_book', 'skill_arc', 'skill_smoke', 'skill_burst',
    'hurt', 'poison', 'ko', 'stage_clear', 'final_clear', 'defeat'
  ];

  /* ---------- 2. 음표 도우미 ---------- */
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);              // MIDI 번호 → 주파수(Hz)
  function noteToMidi(s) {                                          // 'E5', 'F#4', 'Bb3' → MIDI 번호
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(s);
    if (!m) return null;
    return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  // 멜로디 문자열: 한 칸 = 16분음표. 'E5' 음, '-' 앞 음 늘이기, '.' 쉼표, '|' 마디 구분(무시)
  function parseSeq(str) {
    const tokens = str.replace(/\|/g, ' ').trim().split(/\s+/);
    const at = tokens.map(() => []);
    let last = null;
    tokens.forEach((t, i) => {
      if (t === '-') { if (last) last.len++; return; }
      const midi = noteToMidi(t);
      if (midi == null) { last = null; return; }
      last = { midi, len: 1 };
      at[i].push(last);
    });
    return { at, len: tokens.length };
  }
  // 드럼 문자열: 'x' 세게, 'o' 약하게, '.' 쉼
  const parseDrum = s => [...s.replace(/[\s|]/g, '')].map(c => c === 'x' ? 1 : c === 'o' ? 0.5 : 0);
  // 코드 이름 'Am', 'F', 'Bb' → 3화음 MIDI 번호 (G3~F#4 근처로 배치)
  function chordTones(name) {
    const m = /^([A-G])(#|b)?(m?)$/.exec(name);
    const pc = (NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
    const root = 55 + (((pc - 55) % 12) + 12) % 12;
    return [root, root + (m[3] ? 3 : 4), root + 7];
  }

  /* ---------- 3. 합성 BGM 악보 (파일이 없을 때 사용) ---------- */
  // 각 곡은 4마디(64칸) 루프. lead=멜로디, bass=베이스, chords=마디별 화음, kick/snare/hat=드럼(1마디 반복)
  const TRACKS = {
    title: {   // 타이틀/메뉴: 잔잔한 Am 아르페지오
      bpm: 96, chords: ['Am', 'F', 'C', 'G'], pad: true, arp: true,
      lead: 'E5 - - - D5 - C5 - A4 - - - - - - - | F4 - A4 - C5 - - - B4 - A4 - G4 - - - | E4 - G4 - C5 - - - D5 - E5 - - - - - | D5 - - - B4 - - - G4 - - - - - - -',
      bass: 'A2 - - - - - - - A2 - - - - - - - | F2 - - - - - - - F2 - - - - - - - | C3 - - - - - - - C3 - - - - - - - | G2 - - - - - - - G2 - - - - - - -',
      kick: 'x.......x.......', snare: '................', hat: '....o.......o...',
      inst: { lead: 'triangle', leadVol: 0.07, bassVol: 0.08, padVol: 0.025, arpVol: 0.03 }
    },
    battle: {  // 1~2단계 전투: Em 드라이빙
      bpm: 138, chords: ['Em', 'C', 'D', 'B'], pad: true, arp: false,
      lead: 'E5 - - B4 - - E5 - G5 - F#5 - E5 - D5 - | E5 - - - - - B4 - C5 - D5 - E5 - - - | F#5 - - D5 - - F#5 - A5 - G5 - F#5 - E5 - | D#5 - - - - - B4 - F#5 - - - D#5 - - -',
      bass: 'E2 . E2 . E3 . E2 . E2 . E2 . E3 . D3 . | C2 . C2 . C3 . C2 . C2 . C2 . C3 . B2 . | D2 . D2 . D3 . D2 . D2 . D2 . D3 . E3 . | B1 . B1 . B2 . B1 . B1 . B1 . B2 . A2 .',
      kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.',
      intense: true,
      inst: { lead: 'square', leadVol: 0.045, bassVol: 0.09, padVol: 0.018, arpVol: 0.025 }
    },
    boss: {    // 3~4단계 전투: Dm 빠르고 무겁게
      bpm: 156, chords: ['Dm', 'Bb', 'C', 'A'], pad: true, arp: false,
      lead: 'D5 - A4 - D5 - F5 - E5 - D5 - C5 - A4 - | Bb4 - - - D5 - F5 - - - E5 - D5 - - - | C5 - E5 - G5 - - - A5 - G5 - E5 - C5 - | C#5 - - - E5 - - - A5 - - - G5 - E5 -',
      bass: 'D2 D2 D3 D2 D2 D2 D3 D2 D2 D2 D3 D2 D2 D2 D3 C3 | Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 Bb2 A2 | C2 C2 C3 C2 C2 C2 C3 C2 C2 C2 C3 C2 C2 C2 C3 C2 | A1 A1 A2 A1 A1 A1 A2 A1 A1 A1 A2 A1 A1 A1 A2 G2',
      kick: 'x..x..x.x..x..x.', snare: '....x.......x..o', hat: 'x.x.x.x.x.x.x.x.',
      intense: true,
      inst: { lead: 'sawtooth', leadVol: 0.035, leadLp: 2600, bassVol: 0.075, padVol: 0.016, arpVol: 0.022 }
    },
    victory: { // 스테이지 클리어: C장조 밝게
      bpm: 120, chords: ['C', 'F', 'G', 'C'], pad: true, arp: true,
      lead: 'C5 - E5 - G5 - C6 - - - G5 - E5 - G5 - | A5 - - - F5 - A5 - C6 - - - A5 - - - | B5 - - - G5 - D5 - G5 - A5 - B5 - - - | C6 - - - - - - - G5 - E5 - C5 - - -',
      bass: 'C3 - - - C3 - - - C3 - - - G2 - - - | F2 - - - F2 - - - F2 - - - C3 - - - | G2 - - - G2 - - - G2 - - - D3 - - - | C3 - - - C3 - - - C3 - - - G2 - - -',
      kick: 'x.......x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.',
      inst: { lead: 'square', leadVol: 0.04, bassVol: 0.08, padVol: 0.02, arpVol: 0.025 }
    },
    defeat: {  // 패배: 느리고 쓸쓸하게
      bpm: 70, chords: ['Am', 'Dm', 'E', 'Am'], pad: true, arp: false,
      lead: 'A4 - - - - - - - C5 - - - B4 - - - | A4 - - - - - - - F4 - - - - - - - | G#4 - - - - - - - B4 - - - D5 - - - | C5 - - - B4 - - - A4 - - - - - - -',
      bass: 'A2 - - - - - - - - - - - - - - - | D2 - - - - - - - - - - - - - - - | E2 - - - - - - - - - - - - - - - | A2 - - - - - - - - - - - - - - -',
      kick: '................', snare: '................', hat: '................',
      inst: { lead: 'triangle', leadVol: 0.07, bassVol: 0.07, padVol: 0.03, arpVol: 0 }
    }
  };
  TRACKS.ending = Object.assign({}, TRACKS.victory, { bpm: 108, arp: true }); // 최종 클리어: 승리곡을 여유 있게

  function prepareTrack(def) {
    if (def._ready) return def;
    def.stepDur = 60 / def.bpm / 4;
    def.leadP = parseSeq(def.lead);
    def.bassP = parseSeq(def.bass);
    def.total = Math.max(def.leadP.len, def.bassP.len, def.chords.length * 16);
    def.chordT = def.chords.map(chordTones);
    def.kickP = parseDrum(def.kick); def.snareP = parseDrum(def.snare); def.hatP = parseDrum(def.hat);
    def._ready = true;
    return def;
  }

  /* ---------- 4. 합성 효과음 레시피 ----------
   * T(...) = 음(오실레이터), N(...) = 잡음(노이즈)
   *   type: 'sine' | 'triangle' | 'square' | 'sawtooth'
   *   f → f2 : 주파수가 f에서 f2로 미끄러짐 (예: 피융~)
   *   dur: 길이(초), vol: 크기, d: 시작 지연(초)
   *   lp/hp/bp: 필터 주파수 (lp2/bp2 = 필터가 미끄러질 끝값), q: 필터 날카로움
   */
  const RECIPES = {
    // --- UI ---
    ui_move:    (T) => { T({ type: 'square', f: 1320, dur: .035, vol: .05, lp: 4000 }); },
    ui_select:  (T) => { T({ type: 'triangle', f: 880, f2: 1320, dur: .07, vol: .14 }); },
    ui_click:   (T) => { T({ type: 'triangle', f: 660, dur: .06, vol: .15 }); T({ type: 'triangle', f: 990, dur: .07, vol: .12, d: .035 }); },
    ui_confirm: (T) => { [523, 659, 784, 1047].forEach((f, i) => T({ type: 'triangle', f, dur: .12, vol: .13, d: i * .045 })); T({ type: 'square', f: 1047, dur: .25, vol: .035, lp: 3000, d: .18 }); },
    ui_back:    (T) => { T({ type: 'triangle', f: 660, dur: .07, vol: .13 }); T({ type: 'triangle', f: 440, dur: .1, vol: .13, d: .06 }); },
    ui_pause:   (T) => { T({ type: 'sine', f: 784, dur: .09, vol: .16 }); T({ type: 'sine', f: 523, dur: .16, vol: .16, d: .08 }); },
    deny:       (T) => { T({ type: 'square', f: 170, dur: .06, vol: .08, lp: 1200 }); T({ type: 'square', f: 150, dur: .09, vol: .08, lp: 1200, d: .08 }); },
    fight_start:(T, N) => {                       // 징 + 상승음: "파이트!"
      N({ dur: .5, vol: .22, lp: 3000, lp2: 300 });
      T({ type: 'sawtooth', f: 110, dur: 1.1, vol: .11, lp: 900 });
      T({ type: 'sawtooth', f: 220, dur: .9, vol: .06, detune: 8, lp: 1400 });
      T({ type: 'square', f: 440, f2: 880, dur: .25, vol: .05, lp: 3000, d: .02 });
    },
    // --- 이동 ---
    step:     (T, N) => { N({ dur: .045, vol: .05, lp: 500 }); },
    jump:     (T, N) => { T({ type: 'triangle', f: 260, f2: 620, dur: .14, vol: .13 }); N({ dur: .12, vol: .05, bp: 900, bp2: 2400, q: .8 }); },
    land:     (T, N) => { T({ type: 'sine', f: 140, f2: 55, dur: .12, vol: .22 }); N({ dur: .08, vol: .07, lp: 700 }); },
    dash:     (T, N) => { N({ dur: .28, vol: .22, bp: 500, bp2: 3800, q: 1.2, a: .03 }); T({ type: 'sawtooth', f: 200, f2: 520, dur: .2, vol: .05, lp: 1500 }); },
    backstep: (T, N) => { N({ dur: .25, vol: .2, bp: 3200, bp2: 500, q: 1.2, a: .02 }); T({ type: 'triangle', f: 600, f2: 250, dur: .18, vol: .08 }); },
    teleport: (T, N) => {
      T({ type: 'sine', f: 1600, f2: 180, dur: .18, vol: .13 });
      T({ type: 'sine', f: 200, f2: 1800, dur: .22, vol: .11, d: .17 });
      N({ dur: .35, vol: .06, hp: 5000, d: .12 });
      [1, 2, 3].forEach(i => T({ type: 'triangle', f: 2000 + i * 400, dur: .05, vol: .05, d: .2 + i * .04 }));
    },
    powerup:  (T, N) => {
      [262, 330, 392, 523, 659].forEach((f, i) => T({ type: 'sawtooth', f, dur: .14, vol: .06, lp: 2600, d: i * .06 }));
      T({ type: 'sine', f: 1047, f2: 2093, dur: .5, vol: .07, d: .3 });
      N({ dur: .5, vol: .04, hp: 6000, d: .25 });
    },
    // --- 방어 ---
    guard: (T, N) => { T({ type: 'square', f: 900, dur: .035, vol: .05, lp: 3000 }); N({ dur: .05, vol: .06, hp: 3000 }); },
    block: (T, N) => {                                   // 쨍! 금속성
      T({ type: 'triangle', f: 1250, dur: .28, vol: .15 });
      T({ type: 'triangle', f: 1830, dur: .22, vol: .09 });
      T({ type: 'square', f: 310, dur: .05, vol: .05, lp: 2000 });
      N({ dur: .06, vol: .16, hp: 2500 });
    },
    // --- 공격 ---
    swing_light: (T, N) => { N({ dur: .09, vol: .16, bp: 1400, bp2: 4200, q: 1.4, a: .01 }); },
    swing_heavy: (T, N) => { N({ dur: .2, vol: .22, bp: 450, bp2: 2200, q: 1.1, a: .03 }); T({ type: 'sine', f: 150, f2: 80, dur: .18, vol: .07 }); },
    hit_light:   (T, N) => { T({ type: 'sine', f: 230, f2: 90, dur: .09, vol: .28 }); N({ dur: .07, vol: .22, lp: 2600 }); },
    hit_heavy:   (T, N) => {
      T({ type: 'sine', f: 170, f2: 40, dur: .22, vol: .42 });
      T({ type: 'square', f: 95, f2: 60, dur: .1, vol: .07, lp: 900 });
      N({ dur: .18, vol: .3, lp: 3200, lp2: 400 });
    },
    hit_shot: (T, N) => { T({ type: 'triangle', f: 420, f2: 110, dur: .14, vol: .2 }); N({ dur: .12, vol: .2, bp: 1600, q: .7 }); },
    // --- 스킬 (투사체 종류별) ---
    skill_slash: (T, N) => {   // 정인희 A: 거대 가위 — 싹둑 두 번
      N({ dur: .06, vol: .18, hp: 3500 }); T({ type: 'triangle', f: 2600, f2: 1800, dur: .05, vol: .07 });
      N({ dur: .07, vol: .22, hp: 3000, d: .12 }); T({ type: 'triangle', f: 3000, f2: 2000, dur: .06, vol: .08, d: .12 });
    },
    skill_flask: (T, N) => {   // 장진호 A: 시약병 — 유리 찰랑 + 보글
      T({ type: 'sine', f: 1900, dur: .15, vol: .08 }); T({ type: 'sine', f: 2550, dur: .12, vol: .05, d: .01 });
      [0, 1, 2].forEach(i => T({ type: 'sine', f: 300 + i * 90, f2: 700 + i * 90, dur: .05, vol: .06, d: .1 + i * .06 }));
      N({ dur: .18, vol: .05, bp: 2000, q: 3, d: .08 });
    },
    skill_pillar: (T, N) => {  // 설인환 A: 3D 프린터 — 지잉지잉 후 쿵
      for (let i = 0; i < 6; i++) T({ type: 'square', f: 180 + i * 70, dur: .04, vol: .05, lp: 1600, d: i * .045 });
      T({ type: 'sine', f: 120, f2: 60, dur: .25, vol: .24, d: .25 }); N({ dur: .15, vol: .1, lp: 800, d: .25 });
    },
    skill_led: (T, N) => {     // 이희란 A: LED 에너지탄 — 충전 후 발사
      T({ type: 'sine', f: 300, f2: 1400, dur: .2, vol: .11 });
      T({ type: 'square', f: 1400, f2: 700, dur: .18, vol: .04, lp: 3000, d: .12 });
      N({ dur: .15, vol: .04, hp: 6000, d: .12 });
    },
    skill_wave: (T, N) => {    // 배근열 A: 전자기파 — 지지직
      T({ type: 'sawtooth', f: 1100, f2: 160, dur: .25, vol: .08, lp: 3000 });
      T({ type: 'square', f: 60, dur: .3, vol: .05, lp: 400 });
      for (let i = 0; i < 4; i++) N({ dur: .03, vol: .1, hp: 4000, d: i * .05 + Math.random() * .02 });
    },
    skill_carbon: (T, N) => {  // 은종현 A: 카본 충격파 — 쿠웅
      T({ type: 'sine', f: 110, f2: 35, dur: .45, vol: .42 });
      N({ dur: .4, vol: .22, lp: 1500, lp2: 120 });
      T({ type: 'sawtooth', f: 220, f2: 70, dur: .3, vol: .05, lp: 700 });
    },
    skill_book:  (T, N) => { [0, .07, .14].forEach((d, i) => N({ dur: .05, vol: .15 - i * .02, bp: 1300 + i * 150, q: 1.5, d })); }, // 1단계 적: 책 펄럭
    skill_arc:   (T, N) => { T({ type: 'triangle', f: 350, f2: 900, dur: .22, vol: .11 }); N({ dur: .15, vol: .04, bp: 1500, q: 2 }); }, // 2단계 적: 포물선 투척
    skill_smoke: (T, N) => { N({ dur: .6, vol: .16, lp: 1800, lp2: 600, a: .08 }); },                                                  // 3단계 적: 연기 쉬익
    skill_burst: (T, N) => {   // 4단계 적: 폭발
      T({ type: 'sawtooth', f: 100, f2: 400, dur: .28, vol: .04, lp: 1200 });
      T({ type: 'sine', f: 130, f2: 30, dur: .6, vol: .45, d: .3 });
      N({ dur: .7, vol: .3, lp: 2500, lp2: 150, d: .3 });
    },
    // --- 피격 / 결과 ---
    hurt:   (T) => { T({ type: 'sawtooth', f: 320, f2: 170, dur: .16, vol: .06, lp: 1400, d: .02 }); },
    poison: (T) => { T({ type: 'sine', f: 380, f2: 620, dur: .06, vol: .07 }); T({ type: 'sine', f: 300, f2: 540, dur: .06, vol: .06, d: .07 }); },
    ko: (T, N) => {
      T({ type: 'sine', f: 180, f2: 32, dur: .6, vol: .48 });
      N({ dur: .9, vol: .28, lp: 4000, lp2: 150 });
      T({ type: 'sawtooth', f: 440, f2: 55, dur: .9, vol: .05, lp: 1800, d: .05 });
    },
    stage_clear: (T) => {
      [523, 659, 784].forEach((f, i) => T({ type: 'square', f, dur: .12, vol: .06, lp: 3500, d: i * .1 }));
      T({ type: 'square', f: 1047, dur: .6, vol: .07, lp: 3500, d: .32 });
      [523, 659, 784].forEach(f => T({ type: 'triangle', f, dur: .7, vol: .07, d: .32 }));
    },
    final_clear: (T) => {
      [392, 523, 659, 784].forEach((f, i) => T({ type: 'square', f, dur: .12, vol: .06, lp: 3500, d: i * .09 }));
      [[659, .45], [784, .6], [1047, .75]].forEach(([f, d]) => T({ type: 'square', f, dur: .14, vol: .065, lp: 3500, d }));
      [523, 659, 784, 1047].forEach(f => T({ type: 'triangle', f, dur: 1.2, vol: .06, d: .9 }));
      T({ type: 'square', f: 1568, dur: 1.0, vol: .03, lp: 4000, d: .9 });
    },
    defeat: (T) => {
      [392, 370, 349].forEach((f, i) => T({ type: 'sawtooth', f, dur: .26, vol: .06, lp: 1200, d: i * .28 }));
      T({ type: 'sawtooth', f: 330, f2: 300, dur: 1.0, vol: .07, lp: 1000, d: .84 });
      T({ type: 'sine', f: 82, dur: 1.2, vol: .14, d: .84 });
    }
  };

  /* ---------- 5. 파일 존재 확인 (file:// 로 열었을 때용) ---------- */
  const MIME = { ogg: 'audio/ogg', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4' };
  function canPlayExt(ext) {
    try { return !!new Audio().canPlayType(MIME[ext] || ''); } catch (e) { return false; }
  }
  function probeElement(url) {
    return new Promise(resolve => {
      let done = false;
      const a = new Audio();
      const finish = v => { if (done) return; done = true; a.oncanplaythrough = a.onloadeddata = a.onerror = null; resolve(v); };
      a.preload = 'auto';
      a.oncanplaythrough = a.onloadeddata = () => finish(a);
      a.onerror = () => finish(null);
      setTimeout(() => finish(null), 5000);
      a.src = url;
      try { a.load(); } catch (e) { finish(null); }
    });
  }

  /* ---------- 6. 사운드 매니저 본체 ---------- */
  class SoundManager {
    constructor() {
      this.ctx = null;            // AudioContext (첫 사용자 입력 때 생성)
      this.unlocked = false;      // 사용자 입력으로 오디오가 허용됐는지
      this.files = {};            // 불러온 음원: { 이름: {buffer} 또는 {el} }
      this.raw = {};              // 디코딩 대기 중인 파일 데이터
      this.fetchOK = location.protocol === 'file:' ? false : undefined;  // file:// 로 열면 fetch가 막혀서 <audio> 방식으로 바로 확인
      this.want = null;           // 지금 틀어야 하는 BGM 이름
      this.current = null;        // 지금 재생 중인 BGM 플레이어
      this.bgmTimer = 0;
      this.intensity = 0;
      this.ducked = false;
      this.voices = 0;
      this.lastPlay = {};
      this.warned = false;
      this.s = this._loadSettings();
      this._bindUnlock();
      this._bindKeys();
      this._bindVisibility();
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => this._bindUI());
      else this._bindUI();
      this._loadFiles();
    }

    /* ===== 공개 API ===== */

    // 효과음 재생. opts = { vol: 0~1 배율, pan: -1(왼)~1(오), delay: 초 }
    play(name, opts = {}) {
      try {
        if (!this.unlocked || this.s.muted) return;
        const now = performance.now();
        if (now - (this.lastPlay[name] || 0) < (opts.gap ?? 30)) return;   // 같은 소리 연타 방지
        this.lastPlay[name] = now;
        if (this.voices >= CONFIG.maxVoices) return;                          // 너무 많이 겹치면 생략

        const file = this.files[name];
        if (file && file.buffer && this.ctx) return this._playBuffer(file.buffer, opts);
        if (file && file.el) return this._playElement(file.el, opts);

        const recipe = RECIPES[name] || (name.startsWith('skill_') ? RECIPES.skill_led : null);
        if (!recipe || !this.ctx) return;
        const t0 = this.ctx.currentTime + 0.005 + (opts.delay || 0);
        const v = opts.vol ?? 1, pan = opts.pan || 0, dest = this.sfxBus;
        const T = p => this._voice(Object.assign({}, p, { t: t0 + (p.d || 0), vol: (p.vol || .2) * v, pan, dest, count: true }));
        const N = p => this._noise(Object.assign({}, p, { t: t0 + (p.d || 0), vol: (p.vol || .2) * v, pan, dest, count: true }));
        recipe(T, N);
      } catch (e) { this._warn(e); }
    }

    // BGM 전환. 같은 곡이면 아무것도 안 함(끊기지 않음). opts = { delay: 초, fade: 초, force: true }
    bgm(name, opts = {}) {
      try {
        if (name === this.want && !opts.force) return;
        this.want = name;
        clearTimeout(this.bgmTimer);
        if (!this.unlocked) return;              // 아직 클릭 전 → 오디오가 켜지면 자동 재생
        const fade = opts.fade ?? CONFIG.fadeTime;
        if (opts.delay) {
          this._stopCurrent(0.5);
          this.bgmTimer = setTimeout(() => this._startBgm(name, fade), opts.delay * 1000);
        } else this._startBgm(name, fade);
      } catch (e) { this._warn(e); }
    }

    stopBgm(fade = CONFIG.fadeTime) { try { this.want = null; clearTimeout(this.bgmTimer); this._stopCurrent(fade); } catch (e) { this._warn(e); } }

    // 일시정지 화면 등에서 BGM을 작고 먹먹하게
    duck(on) {
      try {
        on = !!on;
        if (on === this.ducked) return;
        this.ducked = on;
        if (this.ctx && this.duckGain) {
          const t = this.ctx.currentTime;
          this.duckGain.gain.setTargetAtTime(on ? 0.35 : 1, t, 0.12);
          this.bgmFilter.frequency.setTargetAtTime(on ? 1100 : 20000, t, 0.12);
        }
        this._refreshElementVolume();
      } catch (e) { this._warn(e); }
    }

    // 0 = 보통, 1 = 위기(체력 30% 미만 등) → 합성 전투곡에 16비트 하이햇/아르페지오 레이어 추가
    setIntensity(level) { this.intensity = level ? 1 : 0; }

    toggleMute() { this.setMuted(!this.s.muted); }
    setMuted(m) { this.s.muted = !!m; this._applyVolumes(); }
    setBgmVolume(v) { this.s.bgm = Math.min(1, Math.max(0, +v || 0)); this._applyVolumes(); }
    setSfxVolume(v) { this.s.sfx = Math.min(1, Math.max(0, +v || 0)); this._applyVolumes(); }
    get settings() { return Object.assign({}, this.s); }

    /* ===== 자동재생 정책: 첫 입력 때 AudioContext 생성/재개 ===== */
    _bindUnlock() {
      const handler = () => this._unlock();
      // 계속 듣고 있다가, iOS처럼 오디오가 중간에 멈춘 경우에도 다시 켜 줌
      for (const ev of ['pointerdown', 'touchend', 'keydown', 'click'])
        window.addEventListener(ev, handler, { capture: true, passive: true });
    }
    _unlock() {
      try {
        if (!this.ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) { this.unlocked = true; this._afterUnlock(); return; }   // Web Audio 없음 → 파일(<audio>)만 사용
          this.ctx = new AC();
          this._buildGraph();
        }
        if (this.ctx.state !== 'running' && !document.hidden) this.ctx.resume().catch(() => {});
        if (!this.unlocked) {
          // iOS용: 무음 1샘플을 재생해 오디오 잠금 해제
          const b = this.ctx.createBuffer(1, 1, 22050), src = this.ctx.createBufferSource();
          src.buffer = b; src.connect(this.ctx.destination); src.start(0);
          this.unlocked = true;
          this._afterUnlock();
        }
      } catch (e) { this.unlocked = true; this._warn(e); }
    }
    _afterUnlock() {
      this._noiseBuf = this.ctx ? this._makeNoise() : null;
      for (const name of Object.keys(this.raw)) this._decode(name);
      if (this.want) this._startBgm(this.want, 0.6);
    }

    /* ===== 오디오 연결 구조 =====
     *  효과음 → sfxBus ─┐
     *  BGM → duckGain → bgmFilter → bgmBus ─┴→ master → compressor → 스피커
     */
    _buildGraph() {
      const c = this.ctx;
      this.master = c.createGain();
      this.comp = c.createDynamicsCompressor();
      this.comp.threshold.value = -14; this.comp.ratio.value = 4;
      this.sfxBus = c.createGain();
      this.bgmBus = c.createGain();
      this.duckGain = c.createGain();
      this.bgmFilter = c.createBiquadFilter();
      this.bgmFilter.type = 'lowpass'; this.bgmFilter.frequency.value = this.ducked ? 1100 : 20000;
      this.duckGain.gain.value = this.ducked ? 0.35 : 1;
      this.duckGain.connect(this.bgmFilter); this.bgmFilter.connect(this.bgmBus);
      this.bgmBus.connect(this.master); this.sfxBus.connect(this.master);
      this.master.connect(this.comp); this.comp.connect(c.destination);
      this.bgmIn = this.duckGain;
      this._applyVolumes(true);
    }
    _applyVolumes(instant) {
      try {
        if (this.ctx && this.master) {
          const t = this.ctx.currentTime, k = instant ? 0.001 : 0.04;
          this.master.gain.setTargetAtTime(this.s.muted ? 0 : 1, t, k);
          this.bgmBus.gain.setTargetAtTime(this.s.bgm, t, k);
          this.sfxBus.gain.setTargetAtTime(this.s.sfx, t, k);
        }
        this._refreshElementVolume();
        this._saveSettings();
        this._refreshUI();
      } catch (e) { this._warn(e); }
    }
    _elementBgmLevel() { return this.s.muted ? 0 : this.s.bgm * (this.ducked ? 0.35 : 1); }
    _refreshElementVolume() { if (this.current && this.current.kind === 'element') this.current.update(); }

    /* ===== 합성 도구: 음(오실레이터) ===== */
    _voice({ type = 'sine', f = 440, f2, t, dur = .1, vol = .2, a = .004, r = .06, sustain = false,
             detune = 0, lp, lp2, hp, bp, bp2, q = 1, pan = 0, dest, count = false }) {
      const c = this.ctx;
      const osc = c.createOscillator();
      osc.type = type; osc.frequency.setValueAtTime(f, t); osc.detune.value = detune;
      if (f2) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
      const end = this._envelope(osc, t, dur, vol, a, r, sustain, { lp, lp2, hp, bp, bp2, q, pan, dest, count });
      osc.start(t); osc.stop(end + .03);
    }
    /* ===== 합성 도구: 잡음(노이즈) — 바람, 타격, 폭발 등 ===== */
    _noise({ t, dur = .1, vol = .2, a = .003, r = .05, lp, lp2, hp, bp, bp2, q = 1, pan = 0, dest, count = false }) {
      const c = this.ctx;
      if (!this._noiseBuf) this._noiseBuf = this._makeNoise();
      const src = c.createBufferSource();
      src.buffer = this._noiseBuf;
      const end = this._envelope(src, t, dur, vol, a, r, false, { lp, lp2, hp, bp, bp2, q, pan, dest, count });
      src.start(t, Math.random() * 1.5); src.stop(end + .03);
    }
    _envelope(node, t, dur, vol, a, r, sustain, { lp, lp2, hp, bp, bp2, q, pan, dest, count }) {
      const c = this.ctx;
      let last = node;
      const addFilter = (kind, freq, freq2) => {
        const fl = c.createBiquadFilter(); fl.type = kind; fl.Q.value = q;
        fl.frequency.setValueAtTime(freq, t);
        if (freq2) fl.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), t + dur);
        last.connect(fl); last = fl;
      };
      if (lp) addFilter('lowpass', lp, lp2);
      if (hp) addFilter('highpass', hp);
      if (bp) addFilter('bandpass', bp, bp2);
      const g = c.createGain();
      vol = Math.max(0.0002, vol);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + a);
      let end;
      if (sustain) {                       // 멜로디처럼 길게 유지 후 놓기
        const hold = t + Math.max(a, dur);
        g.gain.setValueAtTime(vol, hold);
        g.gain.exponentialRampToValueAtTime(0.0001, hold + r);
        end = hold + r;
      } else {                             // 타악기처럼 바로 감쇠
        g.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
        end = t + a + dur;
      }
      last.connect(g); last = g;
      if (pan && c.createStereoPanner) {   // 캐릭터 위치에 따라 좌우로
        const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan));
        last.connect(p); last = p;
      }
      last.connect(dest);
      if (count) {
        this.voices++;
        node.onended = () => { this.voices = Math.max(0, this.voices - 1); try { g.disconnect(); } catch (e) {} };
      } else node.onended = () => { try { g.disconnect(); } catch (e) {} };
      return end;
    }
    _makeNoise() {
      const c = this.ctx, len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }
    // 드럼
    _kick(t, dest, v) { this._voice({ type: 'sine', f: 150, f2: 45, t, dur: .22, vol: .38 * v, dest }); }
    _snare(t, dest, v) { this._noise({ t, dur: .12, vol: .17 * v, bp: 1800, q: .8, dest }); this._voice({ type: 'triangle', f: 190, t, dur: .07, vol: .08 * v, dest }); }
    _hat(t, dest, v) { this._noise({ t, dur: .035, vol: .06 * v, hp: 7000, dest }); }

    /* ===== 합성 BGM: 16분음표 한 칸씩 미리 예약 ===== */
    _scheduleStep(track, s, t) {
      const d = track.def, sd = d.stepDur, out = track.out, I = d.inst;
      const inBar = s % 16, chord = d.chordT[Math.floor(s / 16) % d.chordT.length];
      for (const e of d.leadP.at[s % d.leadP.len] || []) {
        const p = { type: I.lead, f: mtof(e.midi), t, dur: e.len * sd * .92, vol: I.leadVol, sustain: true, a: .01, r: .08, lp: I.leadLp || 3200, dest: out };
        this._voice(p); this._voice(Object.assign({}, p, { detune: 9, vol: I.leadVol * .6 }));
      }
      for (const e of d.bassP.at[s % d.bassP.len] || [])
        this._voice({ type: 'sawtooth', f: mtof(e.midi), t, dur: e.len * sd * .9, vol: I.bassVol, sustain: true, a: .005, r: .05, lp: 650, q: 3, dest: out });
      if (d.pad && inBar === 0)
        chord.forEach(m => this._voice({ type: 'triangle', f: mtof(m), t, dur: 16 * sd, vol: I.padVol, sustain: true, a: .25, r: .5, dest: out }));
      if (d.arp && I.arpVol && inBar % 2 === 0)
        this._voice({ type: 'triangle', f: mtof(chord[(inBar / 2) % 3] + 12), t, dur: sd * 1.6, vol: I.arpVol, dest: out });
      if (d.kickP[inBar]) this._kick(t, out, d.kickP[inBar]);
      if (d.snareP[inBar]) this._snare(t, out, d.snareP[inBar]);
      if (d.hatP[inBar]) this._hat(t, out, d.hatP[inBar]);
      if (this.intensity && d.intense) {   // 위기 레이어: 곡은 그대로 이어지고 악기만 추가
        this._hat(t, out, inBar % 4 === 0 ? .9 : .5);
        this._voice({ type: 'square', f: mtof(chord[inBar % 3] + 24), t, dur: sd * .8, vol: .012, lp: 5000, dest: out });
      }
    }

    _startBgm(name, fade) {
      if (this.want !== name) return;
      this._stopCurrent(fade);
      const f = this.files['bgm_' + name];
      let player = null;
      if (f && f.buffer && this.ctx) player = new BufferLoop(this, f.buffer);
      else if (f && f.el) player = new ElementLoop(this, f.el);
      else if (TRACKS[name] && this.ctx) player = new SynthTrack(this, prepareTrack(TRACKS[name]));
      if (!player) return;
      player.name = name;
      try { player.start(fade); this.current = player; } catch (e) { this._warn(e); }
    }
    _stopCurrent(fade) {
      if (!this.current) return;
      const old = this.current; this.current = null;
      try { old.stop(fade); } catch (e) { this._warn(e); }
    }

    /* ===== 파일 불러오기 (있으면 파일 우선) ===== */
    _loadFiles() {
      if (!CONFIG.useFiles) return;
      const names = CONFIG.manifest || [...BGM_NAMES.map(n => 'bgm_' + n), ...SFX_NAMES];
      const exts = CONFIG.extensions.filter(canPlayExt);
      names.forEach(n => this._loadOne(n, exts).catch(e => this._warn(e)));
    }
    async _loadOne(stem, exts) {
      for (const ext of exts) {
        const url = CONFIG.basePath + stem + '.' + ext;
        if (this.fetchOK !== false) {
          try {
            const r = await fetch(url);
            this.fetchOK = true;
            if (!r.ok) continue;                              // 404 → 다음 확장자
            this.raw[stem] = await r.arrayBuffer();
            if (this.ctx) this._decode(stem);
            return;
          } catch (e) { this.fetchOK = false; }               // file:// 로 열면 fetch가 막힘 → <audio>로 확인
        }
        const el = await probeElement(url);
        if (el) { this.files[stem] = { el }; this._fileReady(stem); return; }
      }
    }
    _decode(stem) {
      const ab = this.raw[stem];
      if (!ab || !this.ctx) return;
      delete this.raw[stem];
      new Promise((res, rej) => { const p = this.ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); })
        .then(buffer => { this.files[stem] = { buffer }; this._fileReady(stem); })
        .catch(() => { /* 디코딩 실패 → 합성음 계속 사용 */ });
    }
    // 파일이 늦게 도착했는데 같은 BGM이 합성음으로 재생 중이면 파일로 교체
    _fileReady(stem) {
      if (stem === 'bgm_' + this.want && this.current && this.current.kind === 'synth')
        this._startBgm(this.want, 0.6);
    }
    _playBuffer(buffer, opts) {
      const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
      src.buffer = buffer; g.gain.value = opts.vol ?? 1;
      let last = g;
      src.connect(g);
      if (opts.pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, opts.pan)); g.connect(p); last = p; }
      last.connect(this.sfxBus);
      this.voices++;
      src.onended = () => { this.voices = Math.max(0, this.voices - 1); try { g.disconnect(); } catch (e) {} };
      src.start(c.currentTime + (opts.delay || 0));
    }
    _playElement(el, opts) {
      const a = el.cloneNode();
      a.volume = Math.min(1, this.s.sfx * (opts.vol ?? 1));
      const go = () => { const p = a.play(); if (p && p.catch) p.catch(() => {}); };
      opts.delay ? setTimeout(go, opts.delay * 1000) : go();
    }

    /* ===== 화면 UI (index.html의 #soundUI) ===== */
    _bindUI() {
      try {
        const $ = id => document.getElementById(id);
        this.ui = { mute: $('muteBtn'), cfg: $('soundCfgBtn'), panel: $('soundPanel'), bgm: $('bgmVol'), sfx: $('sfxVol') };
        const u = this.ui;
        if (u.mute) u.mute.addEventListener('click', () => { this.toggleMute(); u.mute.blur(); });
        if (u.cfg && u.panel) u.cfg.addEventListener('click', () => { u.panel.hidden = !u.panel.hidden; u.cfg.blur(); });
        if (u.bgm) { u.bgm.value = Math.round(this.s.bgm * 100); u.bgm.addEventListener('input', () => this.setBgmVolume(u.bgm.value / 100)); }
        if (u.sfx) {
          u.sfx.value = Math.round(this.s.sfx * 100);
          u.sfx.addEventListener('input', () => this.setSfxVolume(u.sfx.value / 100));
          u.sfx.addEventListener('change', () => this.play('ui_click'));   // 놓았을 때 미리듣기
        }
        this._refreshUI();
      } catch (e) { this._warn(e); }
    }
    _refreshUI() {
      const u = this.ui; if (!u || !u.mute) return;
      u.mute.textContent = this.s.muted ? '🔇' : '🔊';
      u.mute.classList.toggle('muted', this.s.muted);
      u.mute.setAttribute('aria-pressed', String(this.s.muted));
      u.mute.title = (this.s.muted ? '소리 켜기' : '음소거') + ' (M)';
    }
    _bindKeys() {
      window.addEventListener('keydown', e => {
        // e.code를 쓰면 한글 입력 상태(M → ㅡ)에서도 동작
        if ((e.code === 'KeyM' || e.key === 'm' || e.key === 'M') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'text') return;
          this.toggleMute();
        }
      });
    }
    _bindVisibility() {
      document.addEventListener('visibilitychange', () => {
        try {
          if (document.hidden) {
            if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
            if (this.current && this.current.kind === 'element') this.current.pause();
          } else if (this.unlocked) {
            if (this.ctx) this.ctx.resume().catch(() => {});
            if (this.current && this.current.kind === 'element') this.current.resume();
          }
        } catch (e) { this._warn(e); }
      });
    }

    /* ===== 설정 저장 ===== */
    _loadSettings() {
      try { return Object.assign({}, CONFIG.defaults, JSON.parse(localStorage.getItem('fs_sound') || '{}')); }
      catch (e) { return Object.assign({}, CONFIG.defaults); }
    }
    _saveSettings() { try { localStorage.setItem('fs_sound', JSON.stringify(this.s)); } catch (e) {} }
    _warn(e) { if (!this.warned) { this.warned = true; console.warn('[sound] 오디오 오류(게임은 계속 진행):', e); } }
  }

  /* ---------- 7. BGM 플레이어 3종 ---------- */
  // (1) 합성 BGM — 25ms마다 0.15초 앞까지 음표를 예약(박자가 밀리지 않음)
  class SynthTrack {
    constructor(m, def) { this.m = m; this.def = def; this.kind = 'synth'; }
    start(fade) {
      const c = this.m.ctx, t = c.currentTime;
      this.out = c.createGain();
      this.out.gain.setValueAtTime(0.0001, t);
      this.out.gain.linearRampToValueAtTime(1, t + Math.max(.05, fade));
      this.out.connect(this.m.bgmIn);
      this.step = 0; this.next = t + .06;
      this.timer = setInterval(() => this.tick(), 25);
      this.tick();
    }
    tick() {
      try {
        const c = this.m.ctx;
        if (c.state !== 'running') { this.next = Math.max(this.next, c.currentTime + .05); return; }
        if (this.next < c.currentTime - .2) this.next = c.currentTime + .05;   // 탭 전환 등으로 밀렸으면 따라잡기
        while (this.next < c.currentTime + .15) {
          this.m._scheduleStep(this, this.step, this.next);
          this.next += this.def.stepDur;
          this.step = (this.step + 1) % this.def.total;
        }
      } catch (e) { clearInterval(this.timer); this.m._warn(e); }
    }
    stop(fade) {
      clearInterval(this.timer);
      const c = this.m.ctx, t = c.currentTime, g = this.out.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(g.value, 0.0001), t);
      g.exponentialRampToValueAtTime(0.0001, t + Math.max(.05, fade));
      const out = this.out;
      setTimeout(() => { try { out.disconnect(); } catch (e) {} }, (fade + .5) * 1000);
    }
  }
  // (2) 파일 BGM (Web Audio 버퍼, 이음새 없는 루프)
  class BufferLoop {
    constructor(m, buffer) { this.m = m; this.buffer = buffer; this.kind = 'buffer'; }
    start(fade) {
      const c = this.m.ctx, t = c.currentTime;
      this.out = c.createGain();
      this.out.gain.setValueAtTime(0.0001, t);
      this.out.gain.linearRampToValueAtTime(1, t + Math.max(.05, fade));
      this.src = c.createBufferSource(); this.src.buffer = this.buffer; this.src.loop = true;
      this.src.connect(this.out); this.out.connect(this.m.bgmIn);
      this.src.start(t);
    }
    stop(fade) {
      const c = this.m.ctx, t = c.currentTime, g = this.out.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(g.value, 0.0001), t);
      g.exponentialRampToValueAtTime(0.0001, t + Math.max(.05, fade));
      try { this.src.stop(t + fade + .05); } catch (e) {}
    }
  }
  // (3) 파일 BGM (<audio> 태그 — file:// 로 열었을 때)
  class ElementLoop {
    constructor(m, el) { this.m = m; this.el = el.cloneNode(); this.kind = 'element'; this.level = 0; }
    start(fade) {
      this.el.loop = true; this.el.volume = 0; this.target = 1;
      const p = this.el.play(); if (p && p.catch) p.catch(() => {});
      this._fadeTo(1, fade);
    }
    stop(fade) { this._fadeTo(0, fade, () => { try { this.el.pause(); this.el.src = ''; } catch (e) {} }); }
    update() { this.el.volume = Math.min(1, this.level * this.m._elementBgmLevel()); }
    pause() { try { this.el.pause(); } catch (e) {} }
    resume() { const p = this.el.play(); if (p && p.catch) p.catch(() => {}); }
    _fadeTo(to, sec, done) {
      clearInterval(this.fade);
      const from = this.level, start = performance.now(), ms = Math.max(50, sec * 1000);
      this.fade = setInterval(() => {
        const k = Math.min(1, (performance.now() - start) / ms);
        this.level = from + (to - from) * k; this.update();
        if (k >= 1) { clearInterval(this.fade); if (done) done(); }
      }, 30);
    }
  }

  /* ---------- 8. 전역으로 내보내기 ---------- */
  try { window.GameSound = new SoundManager(); }
  catch (e) { console.warn('[sound] 사운드 초기화 실패 — 소리 없이 진행합니다.', e); }
})();
