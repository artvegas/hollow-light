// Hollow Light — 5 Handcrafted Silhouette Noir Forest Chapters
// Coordinates are in world pixels. Ground Y = 576 on a 1280x720 stage.
(function (global) {
  'use strict';

  const GROUND_Y = 576;

  // Helper builders to make handcrafted level layouts clean and readable
  function pit(x, w) {
    return { x, w };
  }

  function log(x, w = 52, h = 44) {
    return { kind: 'log', x, w, h, breakable: false };
  }

  function fence(x, w = 44, h = 76) {
    return { kind: 'fence', x, w, h, breakable: false };
  }

  function briar(x, w = 56, h = 68) {
    return { kind: 'briar', x, w, h, breakable: true };
  }

  function platform(x, y, w, crumbling = false) {
    return { x, y, w, h: 18, crumbling };
  }

  function fly(x, y, type = 'amber') {
    return { x, y, type };
  }

  function swarm(x, y, count = 3, spreadX = 48, spreadY = 26) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0 : (i / (count - 1)) - 0.5;
      out.push({
        x: x + t * spreadX * 2,
        y: y - Math.cos(t * Math.PI) * spreadY,
        type: 'amber'
      });
    }
    return out;
  }

  function lantern(x) {
    return { x };
  }

  const LEVELS = [
    // =========================================================================
    // CHAPTER I: WHISPERING PINES (Intro — Twilight Mist)
    // =========================================================================
    {
      id: 0,
      roman: 'I',
      name: 'WHISPERING PINES',
      subtitle: 'Hold Jump for higher arcs · Sweep Net (F / Click) to capture fireflies',
      clearFlavor: 'The lantern post glows through the pine needles. Deeper woods lie ahead.',
      length: 13200,
      baseSpeed: 355,
      parTime: 36,
      startLight: 82,
      lightDrain: 3.7,
      rain: 0.18,
      fogDensity: 0.45,
      lightning: false,
      palette: {
        skyTop: '#0c0d0e',
        skyMid: '#212426',
        skyLow: '#3c4042',
        moon: '#d6dcde',
        farTree: '#2c3032',
        midTree: '#17191a',
        nearTree: '#070809',
        mossTint: '#1b241c',
        bushTint: '#0f1210',
        rimTint: 'rgba(168, 176, 180, 0.22)'
      },
      shrines: [lantern(520), lantern(4650), lantern(9100)],
      pits: [
        pit(1580, 155),
        pit(2940, 185),
        pit(4180, 175),
        pit(5640, 210),
        pit(7120, 190),
        pit(8480, 225),
        pit(10120, 200),
        pit(11520, 235)
      ],
      obstacles: [
        log(1020),
        log(2220),
        fence(3540),
        log(5060),
        briar(6280),
        fence(6760),
        log(7660),
        briar(9540),
        log(10780),
        fence(12140)
      ],
      platforms: [
        // First split-elevation choice: high dark fast bough vs low firefly road
        platform(4820, 435, 390, false),
        platform(5290, 415, 310, false),
        // Elevated bridge above ravine
        platform(8180, 445, 260, false),
        platform(8540, 435, 220, true),
        // Late shortcut platform
        platform(10560, 430, 420, false)
      ],
      fireflies: [
        // Warmup arc
        fly(780, 470, 'amber'),
        fly(1050, 435, 'amber'),
        fly(1330, 480, 'amber'),
        // Risky hover over first pit
        fly(1655, 430, 'amber'),
        // Second stretch
        fly(2250, 445, 'amber'),
        fly(2580, 490, 'amber'),
        ...swarm(3030, 425, 3, 52, 22),
        // Tall jump check
        fly(3565, 395, 'amber'),
        fly(3920, 475, 'amber'),
        fly(4265, 430, 'amber'),
        // Low path below elevated bough (rich light reward)
        fly(4950, 505, 'amber'),
        fly(5150, 495, 'amber'),
        fly(5410, 485, 'amber'),
        // High path has just one distant azure prize
        fly(5480, 330, 'azure'),
        // Mid-late ravine swarm
        ...swarm(5745, 420, 3, 54, 24),
        fly(6310, 420, 'amber'),
        fly(6785, 395, 'amber'),
        fly(7215, 425, 'amber'),
        fly(7720, 465, 'amber'),
        fly(8050, 410, 'azure'),
        // Risky chasm swarm below crumbling bridge
        ...swarm(8590, 495, 3, 45, 16),
        fly(9300, 475, 'amber'),
        fly(9600, 430, 'amber'),
        fly(10220, 425, 'amber'),
        // Low road under late shortcut
        fly(10720, 505, 'amber'),
        fly(10910, 490, 'amber'),
        ...swarm(11635, 415, 3, 55, 26),
        fly(12170, 395, 'amber'),
        fly(12620, 475, 'amber')
      ]
    },

    // =========================================================================
    // CHAPTER II: HOLLOW RAVINE (Drizzling Fog — Pits & Azure Skittish Flies)
    // =========================================================================
    {
      id: 1,
      roman: 'II',
      name: 'HOLLOW RAVINE',
      subtitle: 'Azure fireflies dart away when approached · Watch rain splashes stop at cliff edges',
      clearFlavor: 'You vaulted the black ravines where the forest trail gave way to mist.',
      length: 15800,
      baseSpeed: 375,
      parTime: 40,
      startLight: 76,
      lightDrain: 4.3,
      rain: 0.42,
      fogDensity: 0.6,
      lightning: false,
      palette: {
        skyTop: '#0a0b0c',
        skyMid: '#1c1f21',
        skyLow: '#33373a',
        moon: '#ccd2d6',
        farTree: '#262a2d',
        midTree: '#141618',
        nearTree: '#060708',
        mossTint: '#19221a',
        bushTint: '#0d100e',
        rimTint: 'rgba(160, 168, 174, 0.21)'
      },
      shrines: [lantern(460), lantern(5850), lantern(11200)],
      pits: [
        pit(1320, 195),
        pit(2350, 220),
        pit(3680, 240),
        pit(4850, 210),
        pit(6420, 260),
        pit(7620, 200),
        pit(8220, 210),
        pit(9680, 255),
        pit(11960, 240),
        pit(13120, 275),
        pit(14380, 225)
      ],
      obstacles: [
        log(920),
        fence(1920),
        briar(3060),
        log(4320),
        fence(5420),
        log(7140),
        briar(8940),
        fence(10380),
        log(10820),
        briar(12580),
        fence(13860)
      ],
      platforms: [
        platform(2880, 440, 320, false),
        platform(3320, 415, 290, true),
        // High dark ridge across double-pit section
        platform(7340, 435, 360, false),
        platform(7840, 420, 380, true),
        platform(8340, 435, 340, false),
        // Ravine stepping bridge
        platform(12880, 445, 260, true),
        platform(13240, 425, 240, true)
      ],
      fireflies: [
        fly(760, 470, 'amber'),
        fly(1420, 425, 'amber'),
        fly(1940, 390, 'amber'),
        ...swarm(2460, 415, 3, 52, 22),
        fly(2960, 495, 'amber'),
        fly(3180, 485, 'amber'),
        fly(3460, 330, 'azure'),
        ...swarm(3800, 420, 3, 58, 25),
        fly(4350, 455, 'amber'),
        fly(4955, 420, 'amber'),
        fly(5440, 390, 'azure'),
        fly(6150, 465, 'amber'),
        ...swarm(6550, 410, 4, 65, 28),
        fly(7170, 455, 'amber'),
        // Low path under double-pit viaduct has glowing fireflies
        fly(7720, 465, 'amber'),
        fly(8010, 495, 'amber'),
        fly(8325, 455, 'amber'),
        fly(8960, 410, 'amber'),
        fly(9420, 460, 'azure'),
        ...swarm(9805, 415, 3, 58, 24),
        fly(10400, 390, 'amber'),
        fly(10850, 460, 'amber'),
        fly(11620, 470, 'amber'),
        fly(12080, 420, 'amber'),
        fly(12610, 415, 'azure'),
        ...swarm(13260, 490, 3, 52, 18),
        fly(13885, 395, 'amber'),
        ...swarm(14490, 415, 3, 52, 22),
        fly(15150, 470, 'amber')
      ]
    },

    // =========================================================================
    // CHAPTER III: BRIAR HOLLOW (Heavy Rain — Crimson Ember-Moths & Briars)
    // =========================================================================
    {
      id: 2,
      roman: 'III',
      name: 'BRIAR HOLLOW',
      subtitle: 'Avoid flickering Crimson Moths · Flash-Dash (Shift) smashes briars & clears wide gaps',
      clearFlavor: 'Thorns snapped beneath your lantern burst as the red moths scattered.',
      length: 17600,
      baseSpeed: 390,
      parTime: 43,
      startLight: 74,
      lightDrain: 4.8,
      rain: 0.72,
      fogDensity: 0.65,
      lightning: false,
      palette: {
        skyTop: '#08090a',
        skyMid: '#181b1c',
        skyLow: '#2b2f31',
        moon: '#c0c6c9',
        farTree: '#212426',
        midTree: '#111314',
        nearTree: '#050607',
        mossTint: '#192218',
        bushTint: '#0b0e0c',
        rimTint: 'rgba(154, 162, 166, 0.20)'
      },
      shrines: [lantern(440), lantern(6400), lantern(12600)],
      pits: [
        pit(1520, 210),
        pit(2880, 235),
        pit(4540, 245),
        pit(5760, 210),
        pit(7480, 285),
        pit(9120, 230),
        pit(10580, 260),
        pit(11940, 225),
        pit(13640, 280),
        pit(15020, 245),
        pit(16240, 230)
      ],
      obstacles: [
        briar(980),
        log(2160),
        briar(2540),
        fence(3580),
        briar(4040),
        log(5260),
        briar(6860),
        fence(8360),
        briar(8740),
        log(9880),
        briar(11340),
        fence(13120),
        briar(14460),
        fence(15680)
      ],
      platforms: [
        platform(3420, 435, 360, false),
        platform(3920, 415, 340, false),
        platform(6760, 440, 420, true),
        platform(8220, 435, 340, false),
        platform(8660, 420, 320, true),
        platform(11180, 435, 480, false),
        platform(14260, 430, 460, true)
      ],
      fireflies: [
        fly(760, 470, 'amber'),
        fly(1020, 410, 'amber'),
        fly(1625, 425, 'amber'),
        // First Crimson Moth decoy paired with a safe amber fly above
        fly(2180, 470, 'crimson'),
        fly(2190, 375, 'amber'),
        fly(2580, 425, 'amber'),
        ...swarm(2995, 415, 3, 55, 24),
        // Low path vs High dark path
        fly(3580, 505, 'amber'),
        fly(3820, 495, 'crimson'),
        fly(4080, 495, 'amber'),
        fly(4060, 330, 'azure'),
        ...swarm(4660, 415, 3, 55, 22),
        fly(5280, 455, 'amber'),
        fly(5560, 475, 'crimson'),
        fly(5865, 420, 'amber'),
        fly(6880, 505, 'amber'),
        fly(7080, 490, 'amber'),
        // Massive 285px pit — risky high swarm or Flash-Dash over!
        ...swarm(7620, 400, 4, 70, 26),
        fly(8380, 505, 'amber'),
        fly(8580, 465, 'crimson'),
        fly(8840, 495, 'amber'),
        fly(9235, 420, 'azure'),
        fly(9900, 455, 'amber'),
        fly(10300, 465, 'crimson'),
        ...swarm(10710, 410, 3, 58, 25),
        fly(11360, 500, 'amber'),
        fly(11580, 495, 'amber'),
        fly(12050, 420, 'amber'),
        fly(12880, 465, 'crimson'),
        fly(13150, 385, 'azure'),
        ...swarm(13780, 410, 4, 68, 28),
        fly(14490, 500, 'amber'),
        fly(14760, 475, 'crimson'),
        ...swarm(15140, 415, 3, 55, 24),
        fly(15700, 390, 'amber'),
        fly(16355, 420, 'amber'),
        fly(16920, 470, 'amber')
      ]
    },

    // =========================================================================
    // CHAPTER IV: BLACKWOOD VIADUCT (Thunderstorm — Lightning & High Speed)
    // =========================================================================
    {
      id: 3,
      roman: 'IV',
      name: 'BLACKWOOD VIADUCT',
      subtitle: 'Lightning flashes expose the road ahead · Use Lantern Flares (E) when the storm closes in',
      clearFlavor: 'Thunder rolled across the iron arches as you outran the blackout.',
      length: 19600,
      baseSpeed: 410,
      parTime: 45,
      startLight: 70,
      lightDrain: 5.3,
      rain: 0.92,
      fogDensity: 0.58,
      lightning: true,
      palette: {
        skyTop: '#060708',
        skyMid: '#141719',
        skyLow: '#262a2d',
        moon: '#cad0d4',
        farTree: '#1d2023',
        midTree: '#0e1012',
        nearTree: '#040506',
        mossTint: '#161e18',
        bushTint: '#090b0b',
        rimTint: 'rgba(162, 170, 176, 0.22)'
      },
      shrines: [lantern(420), lantern(7200), lantern(14200)],
      pits: [
        pit(1360, 230),
        pit(2560, 260),
        pit(3940, 230),
        pit(4620, 240),
        pit(6120, 290),
        pit(7980, 240),
        pit(9260, 285),
        pit(10620, 225),
        pit(11340, 255),
        pit(12920, 300),
        pit(14980, 255),
        pit(16380, 285),
        pit(17840, 250)
      ],
      obstacles: [
        fence(920),
        briar(1980),
        log(3260),
        briar(5340),
        fence(5720),
        log(6820),
        briar(8620),
        fence(10020),
        briar(12140),
        fence(12480),
        log(13720),
        briar(15680),
        fence(17160),
        briar(18520)
      ],
      platforms: [
        // Long high viaduct runs — fast & dark!
        platform(3720, 435, 360, false),
        platform(4220, 415, 380, true),
        platform(4740, 430, 360, false),

        platform(8460, 440, 360, true),
        platform(8960, 415, 320, false),

        platform(10420, 435, 360, false),
        platform(10920, 415, 360, true),
        platform(11440, 430, 380, false),

        platform(15520, 435, 420, false),
        platform(16080, 415, 380, true)
      ],
      fireflies: [
        fly(720, 470, 'amber'),
        fly(940, 390, 'amber'),
        fly(1475, 420, 'amber'),
        fly(2020, 420, 'crimson'),
        fly(2030, 345, 'amber'),
        ...swarm(2690, 410, 3, 60, 24),
        fly(3300, 455, 'amber'),
        // Below first viaduct
        fly(4055, 485, 'amber'),
        fly(4380, 495, 'amber'),
        fly(4740, 475, 'amber'),
        fly(4420, 325, 'azure'),
        fly(5370, 420, 'amber'),
        fly(5745, 390, 'crimson'),
        ...swarm(6265, 405, 4, 72, 26),
        fly(6860, 455, 'amber'),
        fly(7680, 465, 'amber'),
        fly(8100, 420, 'amber'),
        fly(8640, 505, 'amber'),
        fly(8960, 495, 'crimson'),
        ...swarm(9400, 405, 3, 64, 24),
        fly(10045, 390, 'azure'),
        // Below second viaduct
        fly(10730, 485, 'amber'),
        fly(11080, 495, 'amber'),
        fly(11470, 475, 'amber'),
        fly(12180, 425, 'amber'),
        fly(12510, 385, 'crimson'),
        ...swarm(13070, 400, 4, 74, 28),
        fly(13750, 455, 'amber'),
        fly(14650, 470, 'amber'),
        ...swarm(15105, 415, 3, 58, 22),
        fly(15700, 505, 'amber'),
        fly(15960, 485, 'crimson'),
        fly(16240, 330, 'azure'),
        ...swarm(16520, 410, 3, 64, 24),
        fly(17185, 390, 'amber'),
        ...swarm(17965, 415, 3, 56, 22),
        fly(18550, 415, 'amber'),
        fly(19040, 470, 'amber')
      ]
    },

    // =========================================================================
    // CHAPTER V: THE LAST LANTERN (Pitch Midnight — The Final Gauntlet)
    // =========================================================================
    {
      id: 4,
      roman: 'V',
      name: 'THE LAST LANTERN',
      subtitle: 'Pitch midnight · Spend your light boldly to reach the Watchtower Beacon',
      clearFlavor: 'The grand watchtower ignites across the Blackwood. You carried the flame home.',
      length: 22200,
      baseSpeed: 425,
      parTime: 49,
      startLight: 68,
      lightDrain: 5.8,
      rain: 0.78,
      fogDensity: 0.72,
      lightning: true,
      palette: {
        skyTop: '#040506',
        skyMid: '#0f1113',
        skyLow: '#1d2022',
        moon: '#b4babd',
        farTree: '#17191b',
        midTree: '#0b0c0d',
        nearTree: '#030405',
        mossTint: '#141c15',
        bushTint: '#070908',
        rimTint: 'rgba(148, 156, 162, 0.19)'
      },
      shrines: [lantern(400), lantern(8200), lantern(15800)],
      pits: [
        pit(1280, 240),
        pit(2460, 275),
        pit(3840, 240),
        pit(4540, 255),
        pit(5960, 300),
        pit(7380, 250),
        pit(9060, 285),
        pit(10420, 245),
        pit(11180, 260),
        pit(12740, 310),
        pit(14260, 260),
        pit(16580, 290),
        pit(17940, 255),
        pit(18720, 265),
        pit(20280, 300)
      ],
      obstacles: [
        briar(860),
        fence(1920),
        briar(3160),
        log(5240),
        briar(5560),
        fence(6760),
        briar(8580),
        fence(9840),
        briar(11980),
        fence(12320),
        log(13580),
        briar(15040),
        fence(15420),
        briar(17340),
        fence(19560),
        briar(21060)
      ],
      platforms: [
        platform(3620, 435, 360, true),
        platform(4140, 410, 360, false),
        platform(4680, 425, 340, true),

        platform(8820, 435, 340, true),
        platform(10240, 435, 360, false),
        platform(10760, 415, 360, true),
        platform(11300, 430, 380, false),

        platform(16360, 435, 360, true),
        platform(17740, 435, 360, false),
        platform(18260, 410, 360, true),
        platform(18820, 425, 360, false)
      ],
      fireflies: [
        fly(680, 470, 'amber'),
        fly(890, 410, 'amber'),
        fly(1400, 420, 'amber'),
        fly(1945, 385, 'crimson'),
        fly(2160, 455, 'amber'),
        ...swarm(2595, 410, 3, 62, 24),
        fly(3190, 415, 'azure'),
        fly(3960, 485, 'amber'),
        fly(4340, 495, 'crimson'),
        fly(4670, 475, 'amber'),
        fly(5270, 455, 'amber'),
        fly(5590, 415, 'amber'),
        ...swarm(6110, 400, 4, 74, 28),
        fly(6785, 385, 'amber'),
        fly(7505, 420, 'azure'),
        fly(8610, 420, 'amber'),
        ...swarm(9200, 410, 3, 66, 26),
        fly(9865, 390, 'crimson'),
        fly(10540, 485, 'amber'),
        fly(10940, 495, 'amber'),
        fly(11310, 475, 'amber'),
        fly(10960, 325, 'azure'),
        fly(12010, 420, 'amber'),
        fly(12345, 385, 'crimson'),
        ...swarm(12895, 400, 4, 76, 28),
        fly(13610, 455, 'amber'),
        ...swarm(14390, 415, 3, 60, 24),
        fly(15070, 415, 'amber'),
        fly(15445, 385, 'crimson'),
        fly(16120, 465, 'amber'),
        ...swarm(16725, 405, 4, 70, 26),
        fly(17370, 415, 'azure'),
        fly(18065, 485, 'amber'),
        fly(18460, 495, 'crimson'),
        fly(18850, 475, 'amber'),
        fly(19585, 385, 'amber'),
        ...swarm(20430, 400, 4, 74, 28),
        fly(21090, 415, 'amber'),
        fly(21540, 465, 'amber')
      ]
    }
  ];

  global.HOLLOW_LEVELS = {
    GROUND_Y,
    LEVELS
  };
})(window);
