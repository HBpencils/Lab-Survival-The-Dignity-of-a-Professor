const GAME_DATA = {
  "art": {
    "court": "assets/court.webp",
    "jeong_card": "assets/jeong_card.webp",
    "jeong_idle": "assets/jeong_idle.webp",
    "jeong_forward": "assets/jeong_forward.webp",
    "jeong_back": "assets/jeong_back.webp",
    "jeong_guard": "assets/jeong_guard.webp",
    "jeong_jump": "assets/jeong_jump.webp",
    "jeong_LIGHT": "assets/jeong_LIGHT.webp",
    "jeong_HEAVY": "assets/jeong_HEAVY.webp",
    "jeong_A": "assets/jeong_A.webp",
    "jeong_S": "assets/jeong_S.webp",
    "jang_card": "assets/jang_card.webp",
    "jang_idle": "assets/jang_idle.webp",
    "jang_forward": "assets/jang_forward.webp",
    "jang_back": "assets/jang_back.webp",
    "jang_jump": "assets/jang_jump.webp",
    "jang_guard": "assets/jang_guard.webp",
    "jang_LIGHT": "assets/jang_LIGHT.webp",
    "jang_HEAVY": "assets/jang_HEAVY.webp",
    "jang_A": "assets/jang_A.webp",
    "jang_S": "assets/jang_S.webp",
    "seol_card": "assets/seol_card.webp",
    "seol_idle": "assets/seol_idle.webp",
    "lee_card": "assets/lee_card.webp",
    "lee_idle": "assets/lee_idle.webp",
    "bae_card": "assets/bae_card.webp",
    "bae_idle": "assets/bae_idle.webp",
    "bae_guard": "assets/bae_guard.webp",
    "bae_jump": "assets/bae_jump.webp",
    "bae_back": "assets/bae_back.webp",
    "bae_forward": "assets/bae_forward.webp",
    "bae_LIGHT": "assets/bae_LIGHT.webp",
    "bae_HEAVY": "assets/bae_HEAVY.webp",
    "bae_A": "assets/bae_A.webp",
    "bae_S": "assets/bae_S.webp",
    "eun_card": "assets/eun_card.webp",
    "eun_idle": "assets/eun_idle.webp",
    "e1_idle": "assets/e1_idle.webp",
    "e1_LIGHT": "assets/e1_LIGHT.webp",
    "e1_HEAVY": "assets/e1_HEAVY.webp",
    "e1_A": "assets/e1_A.webp",
    "e2_idle": "assets/e2_idle.webp",
    "e2_LIGHT": "assets/e2_LIGHT.webp",
    "e2_HEAVY": "assets/e2_HEAVY.webp",
    "e2_A": "assets/e2_A.webp",
    "e3_idle": "assets/e3_idle.webp",
    "e3_LIGHT": "assets/e3_LIGHT.webp",
    "e3_HEAVY": "assets/e3_HEAVY.webp",
    "e3_A": "assets/e3_A.webp",
    "e4_idle": "assets/e4_idle.webp",
    "e4_LIGHT": "assets/e4_LIGHT.webp",
    "e4_HEAVY": "assets/e4_HEAVY.webp",
    "e4_A": "assets/e4_A.webp",
    "eun_LIGHT": "assets/eun_LIGHT.webp",
    "eun_HEAVY": "assets/eun_HEAVY.webp",
    "eun_A": "assets/eun_A.webp",
    "eun_S": "assets/eun_S.webp",
    "seol_LIGHT": "assets/seol_LIGHT.webp",
    "seol_HEAVY": "assets/seol_HEAVY.webp",
    "seol_A": "assets/seol_A.webp",
    "seol_S": "assets/seol_S.webp",
    "lee_LIGHT": "assets/lee_LIGHT.webp",
    "lee_HEAVY": "assets/lee_HEAVY.webp",
    "lee_A": "assets/lee_A.webp",
    "lee_S": "assets/lee_S.webp",
    "eun_forward": "assets/eun_forward.webp",
    "eun_back": "assets/eun_back.webp",
    "eun_guard": "assets/eun_guard.webp",
    "eun_jump": "assets/eun_jump.webp",
    "seol_forward": "assets/seol_forward.webp",
    "seol_back": "assets/seol_back.webp",
    "seol_guard": "assets/seol_guard.webp",
    "seol_jump": "assets/seol_jump.webp",
    "lee_forward": "assets/lee_forward.webp",
    "lee_back": "assets/lee_back.webp",
    "lee_guard": "assets/lee_guard.webp",
    "lee_jump": "assets/lee_jump.webp",
    "e1_guard": "assets/e1_guard.webp",
    "e2_guard": "assets/e2_guard.webp",
    "e3_guard": "assets/e3_guard.webp",
    "e4_guard": "assets/e4_guard.webp",
    "e1_jump": "assets/e1_jump.webp",
    "e2_jump": "assets/e2_jump.webp",
    "e3_jump": "assets/e3_jump.webp",
    "e4_jump": "assets/e4_jump.webp",
    "lecture": "assets/lecture.webp",
    "laboratory": "assets/laboratory.webp",
    "nightlab": "assets/nightlab.webp"
  },
  "profs": [
    {
      "id": "jeong",
      "name": "정인희 교수",
      "major": "패션 디자인",
      "color": [
        215,
        185,
        140
      ],
      "accent": [
        220,
        230,
        245
      ],
      "hp": 155,
      "speed": 6.5,
      "atk": 12,
      "range": 95,
      "w": 64,
      "h": 128,
      "desc_a": "A: 거대 재단 가위 베기",
      "desc_s": "S: 런웨이 고속 대시"
    },
    {
      "id": "jang",
      "name": "장진호 교수",
      "major": "염색공학",
      "color": [
        235,
        235,
        240
      ],
      "accent": [
        80,
        235,
        110
      ],
      "hp": 180,
      "speed": 4.8,
      "atk": 12,
      "range": 75,
      "w": 78,
      "h": 124,
      "desc_a": "A: 산·염기 독성 시약(중독)",
      "desc_s": "S: 화학 연막 백스텝"
    },
    {
      "id": "seol",
      "name": "설인환 교수",
      "major": "3D 프린팅·AI",
      "color": [
        90,
        140,
        245
      ],
      "accent": [
        60,
        235,
        255
      ],
      "hp": 163,
      "speed": 5.8,
      "atk": 12,
      "range": 75,
      "w": 68,
      "h": 126,
      "desc_a": "A: 바닥 3D 프린팅",
      "desc_s": "S: AI 알고리즘 백스텝"
    },
    {
      "id": "lee",
      "name": "이희란 교수",
      "major": "패션 테크놀로지",
      "color": [
        220,
        240,
        255
      ],
      "accent": [
        50,
        230,
        255
      ],
      "hp": 155,
      "speed": 6.2,
      "atk": 11,
      "range": 80,
      "w": 64,
      "h": 128,
      "desc_a": "A: 스마트 LED 에너지탄",
      "desc_s": "S: 테크 갑옷 변신(5초)"
    },
    {
      "id": "bae",
      "name": "배근열 교수",
      "major": "유기전자",
      "color": [
        45,
        50,
        65
      ],
      "accent": [
        70,
        255,
        190
      ],
      "hp": 152,
      "speed": 7.5,
      "atk": 11,
      "range": 75,
      "w": 68,
      "h": 130,
      "desc_a": "A: 유기 회로 전자기파",
      "desc_s": "S: 텔레포트 & 투명화"
    },
    {
      "id": "eun",
      "name": "은종현 교수",
      "major": "탄소섬유",
      "color": [
        60,
        60,
        70
      ],
      "accent": [
        255,
        60,
        80
      ],
      "hp": 175,
      "speed": 6.0,
      "atk": 15,
      "range": 85,
      "w": 84,
      "h": 130,
      "desc_a": "A: 카본 충격파",
      "desc_s": "S: 탄소섬유 강화(5초)"
    }
  ],
  "enemies": [
    [
      185,
      15,
      4.8,
      91
    ],
    [
      215,
      17,
      5.1,
      94
    ],
    [
      245,
      19,
      5.4,
      101
    ],
    [
      280,
      21,
      5.8,
      110
    ]
  ],
  "stageNames": [
    "1단계: 평범한 대학생",
    "2단계: 연구실 대학생",
    "3단계: 초췌한 대학원생",
    "4단계: 폭주한 대학원생"
  ],
  "light": {
    "jeong": 17,
    "jang": 19,
    "seol": 17,
    "lee": 16,
    "bae": 15,
    "eun": 22
  },
  "heavy": {
    "jeong": 31,
    "jang": 34,
    "seol": 30,
    "lee": 28,
    "bae": 28,
    "eun": 38
  },
  "mult": {
    "jeong": 1.55,
    "jang": 1.75,
    "seol": 1.55,
    "lee": 1.45,
    "bae": 1.45,
    "eun": 1.85
  },
  "acd": {
    "jeong": 5,
    "jang": 7,
    "seol": 6,
    "lee": 5,
    "bae": 5,
    "eun": 6
  },
  "scd": {
    "jeong": 7,
    "jang": 7,
    "seol": 7,
    "lee": 13,
    "bae": 10,
    "eun": 13
  },
  "anchors": {
    "idle": 0.48,
    "forward": 0.49,
    "back": 0.4,
    "guard": 0.44,
    "jump": 0.51,
    "LIGHT": 0.36,
    "HEAVY": 0.3,
    "A": 0.35,
    "S": 0.57
  },
  "arenas": [
    {
      "art": "court",
      "name": "캠퍼스 광장"
    },
    {
      "art": "lecture",
      "name": "강의실"
    },
    {
      "art": "laboratory",
      "name": "주간 연구실"
    },
    {
      "art": "nightlab",
      "name": "야간 연구실"
    }
  ]
};
