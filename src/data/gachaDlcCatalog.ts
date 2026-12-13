import { RandomEventTemplate } from '../types/event';
import { DlcPackDefinition, TrainerCardDefinition } from '../types/gachaDlc';

export const GACHA_SINGLE_COST = 120;
export const GACHA_MULTI_COST = 1000;
export const MAX_EQUIPPED_TRAINERS = 3;

export const TRAINER_CATALOG: readonly TrainerCardDefinition[] = [
  // UR Trainers (2%)
  {
    id: 'trn_ur_akira',
    name: 'Akira "Flash" Sato',
    title: 'World Finals Aim Legend',
    rarity: 'UR',
    specialty: 'ALL',
    bonusType: 'MECHANICS',
    baseBonusValue: 6,
    accentColor: '#facc15',
    icon: '⚡',
    bio: 'Mantan juara dunia yang melatih refleks mikro & konsistensi mekanik tingkat tinggi.',
  },
  {
    id: 'trn_ur_valeria',
    name: 'Valeria "Oracle" Vance',
    title: 'Grandmaster Draft Architect',
    rarity: 'UR',
    specialty: 'ALL',
    bonusType: 'XP_BOOST',
    baseBonusValue: 12,
    accentColor: '#f472b6',
    icon: '🔮',
    bio: 'Analis strategis legendaris yang mempercepat penyerapan XP potensi seluruh atlet.',
  },
  // SSR Trainers (8%)
  {
    id: 'trn_ssr_kuro',
    name: 'Kurogane Sensei',
    title: 'Macro Discipline Master',
    rarity: 'SSR',
    specialty: 'moba',
    bonusType: 'MACRO',
    baseBonusValue: 5,
    accentColor: '#c084fc',
    icon: '🧠',
    bio: 'Spesialis rotasi objektif dan pengendalian tempo peta di laga tekanan tinggi.',
  },
  {
    id: 'trn_ssr_hana',
    name: 'Dr. Hana Kim',
    title: 'Esports Recovery Director',
    rarity: 'SSR',
    specialty: 'ALL',
    bonusType: 'RECOVERY',
    baseBonusValue: 5,
    accentColor: '#34d399',
    icon: '💚',
    bio: 'Dokter kebugaran e-sports yang menjaga stamina atlet tetap prima di jadwal padat.',
  },
  {
    id: 'trn_ssr_dante',
    name: 'Dante "Clutch" Rossi',
    title: 'Mental Fortitude Coach',
    rarity: 'SSR',
    specialty: 'fps',
    bonusType: 'MORALE',
    baseBonusValue: 4,
    accentColor: '#fb7185',
    icon: '🔥',
    bio: 'Ahli psikologi kompetitif yang memulihkan moral skuad setelah kekalahan tipis.',
  },
  // SR Trainers (30%)
  {
    id: 'trn_sr_bima',
    name: 'Coach Bima',
    title: 'Scrim Tempo Coordinator',
    rarity: 'SR',
    specialty: 'ALL',
    bonusType: 'XP_BOOST',
    baseBonusValue: 7,
    accentColor: '#38bdf8',
    icon: '📋',
    bio: 'Menyusun jadwal latihan terstruktur agar pemain muda cepat naik level.',
  },
  {
    id: 'trn_sr_mei',
    name: 'Mei Lin',
    title: 'Aim Lab Specialist',
    rarity: 'SR',
    specialty: 'fps',
    bonusType: 'MECHANICS',
    baseBonusValue: 4,
    accentColor: '#22d3ee',
    icon: '🎯',
    bio: 'Fokus pada drill presisi crosshair dan reaksi sepersekian detik.',
  },
  {
    id: 'trn_sr_tarek',
    name: 'Tarek Al-Mansoor',
    title: 'Zone Rotation Analyst',
    rarity: 'SR',
    specialty: 'battle_royale',
    bonusType: 'MACRO',
    baseBonusValue: 4,
    accentColor: '#60a5fa',
    icon: '🧭',
    bio: 'Membaca pergerakan zona akhir dan timing rotasi yang paling efisien.',
  },
  {
    id: 'trn_sr_nina',
    name: 'Nina "Zen" Park',
    title: 'Team Wellness Coach',
    rarity: 'SR',
    specialty: 'ALL',
    bonusType: 'RECOVERY',
    baseBonusValue: 3,
    accentColor: '#4ade80',
    icon: '🧘',
    bio: 'Mengurangi kelelahan sesi scrim panjang lewat pemulihan terukur.',
  },
  // R Trainers (60%)
  {
    id: 'trn_r_rio',
    name: 'Rio Pratama',
    title: 'Junior Mechanics Assistant',
    rarity: 'R',
    specialty: 'ALL',
    bonusType: 'MECHANICS',
    baseBonusValue: 2,
    accentColor: '#94a3b8',
    icon: '🎮',
    bio: 'Asisten latihan dasar untuk menjaga ketajaman tangan pemain.',
  },
  {
    id: 'trn_r_sara',
    name: 'Sara Novak',
    title: 'VOD Clipper',
    rarity: 'R',
    specialty: 'ALL',
    bonusType: 'XP_BOOST',
    baseBonusValue: 4,
    accentColor: '#94a3b8',
    icon: '📺',
    bio: 'Mengumpulkan rekaman highlight lawan untuk bahan review harian.',
  },
  {
    id: 'trn_r_leo',
    name: 'Leo Tan',
    title: 'Clubhouse Motivator',
    rarity: 'R',
    specialty: 'ALL',
    bonusType: 'MORALE',
    baseBonusValue: 2,
    accentColor: '#94a3b8',
    icon: '⭐',
    bio: 'Menjaga suasana Gaming House tetap cair dan positif setiap pekan.',
  },
];

export const TRAINER_BY_ID: Record<string, TrainerCardDefinition> = Object.fromEntries(
  TRAINER_CATALOG.map((t) => [t.id, t])
);

export const DLC_PACK_CATALOG: readonly DlcPackDefinition[] = [
  {
    id: 'dlc_theme_neon',
    category: 'THEME',
    title: 'Neon Tokyo Stadium',
    subtitle: 'Cosmetic Stadium Theme',
    description:
      'Ubah kompleks Stadium Campus menjadi arena malam cyberpunk Neon Tokyo dengan sorotan magenta & cyan.',
    costGems: 400,
    icon: '🌃',
    themeId: 'NEON_TOKYO',
  },
  {
    id: 'dlc_theme_winter',
    category: 'THEME',
    title: 'Frost Peak Winter Dome',
    subtitle: 'Cosmetic Stadium Theme',
    description:
      'Transformasi peta Stadium Campus menjadi arena kejuaraan musim dingin bersalju dengan dome kristal es.',
    costGems: 400,
    icon: '❄️',
    themeId: 'WINTER_DOME',
  },
  {
    id: 'dlc_story_worlds',
    category: 'STORY',
    title: 'World Championship Story Pack',
    subtitle: '6 Rare Progression Events',
    description:
      'Menambahkan 6 event progresi langka bertema panggung dunia (Bootcamp Internasional, Spotlight Media Global, & Duel Rival) ke MIA Event Director.',
    costGems: 600,
    icon: '🌍',
  },
  {
    id: 'dlc_scenario_bankrupt',
    category: 'SCENARIO',
    title: 'Scenario: Debt Rescue',
    subtitle: 'Hardcore Challenge Mode',
    description:
      'Buka skenario khusus di menu New Career: selamatkan klub Tier 2 dari hutang -$38.000 dalam 1 musim!',
    costGems: 500,
    icon: '📉',
  },
  {
    id: 'dlc_scenario_rookie',
    category: 'SCENARIO',
    title: 'Scenario: Wonderkid Dynasty',
    subtitle: 'Youth Academy Challenge',
    description:
      'Buka skenario khusus di menu New Career: mulai di Tier 2 dengan skuad penuh wonderkid usia 17 tahun berpotensi tinggi.',
    costGems: 500,
    icon: '🌟',
  },
  {
    id: 'dlc_sandbox_editor',
    category: 'QOL',
    title: 'Commissioner Sandbox Editor',
    subtitle: 'In-Game QoL Editor',
    description:
      'Buka panel Editor di dalam game untuk mengubah nama klub, kode crest, nama pemain mana pun, dan memutar pratinjau Video Trofi kapan saja.',
    costGems: 750,
    icon: '🛠️',
  },
];

export const DLC_STORY_EVENTS_WORLDS: readonly RandomEventTemplate[] = [
  {
    id: 'evt_dlc_worlds_01',
    title: 'Undangan Bootcamp Internasional',
    category: 'OPPORTUNITY',
    modes: ['MANAGER_CAREER', 'PLAYER_CAREER'],
    baseWeight: 18,
    cooldownWeeks: 18,
    slots: { div: 'ACTIVE_DIVISION', amount: 'CALC_BUDGET_15PCT' },
    textTemplate: {
      MANAGER_CAREER:
        'Organisasi elit luar negeri mengundang divisi {{div}} untuk sesi bootcamp tertutup selama 3 hari dengan biaya logistik {{amount}}.',
      PLAYER_CAREER:
        'Kamu mendapat undangan bootcamp internasional eksklusif untuk divisi {{div}} dengan biaya akomodasi {{amount}}.',
    },
    choices: [
      {
        id: 'accept_bootcamp',
        label: 'Berangkat & Maksimalkan Scrim Global',
        effects: { budgetDelta: '-amount', scrimEfficiencyDelta: 12, reputationDelta: 5, staminaDelta: -8 },
        profileShift: { discipline: 0.05, riskAppetite: 0.03 },
      },
      {
        id: 'online_scrim',
        label: 'Ikut Sesi Scrim Online Tanpa Biaya Perjalanan',
        effects: { scrimEfficiencyDelta: 6, moraleDelta: 3 },
        profileShift: { discipline: 0.02 },
      },
    ],
  },
  {
    id: 'evt_dlc_worlds_02',
    title: 'Dokumenter Jalan Menuju Juara',
    category: 'OPPORTUNITY',
    modes: ['MANAGER_CAREER', 'PLAYER_CAREER'],
    baseWeight: 16,
    cooldownWeeks: 20,
    slots: { target: 'RANDOM_STAR_PLAYER', amount: 'CALC_SALARY_X2' },
    textTemplate: {
      MANAGER_CAREER:
        'Kru media internasional ingin meliput kisah {{target}} dan ruang ganti klubmu menjelang paruh akhir musim dengan lisensi hak siar {{amount}}.',
      PLAYER_CAREER:
        'Kru dokumenter e-sports memilihmu sebagai tokoh utama episode spesial dengan honor penampilan {{amount}}.',
    },
    choices: [
      {
        id: 'film_doc',
        label: 'Terima Liputan Eksklusif (Sorotan Global)',
        effects: { budgetDelta: 'amount', reputationDelta: 7, staminaDelta: -6 },
        profileShift: { commercialFocus: 0.06 },
      },
      {
        id: 'focus_training',
        label: 'Tolak Secara Halus & Fokus Latihan',
        effects: { moraleDelta: 4, scrimEfficiencyDelta: 8 },
        profileShift: { discipline: 0.05 },
      },
    ],
  },
  {
    id: 'evt_dlc_worlds_03',
    title: 'Tantangan Showmatch Amal Global',
    category: 'WILDCARD',
    modes: ['MANAGER_CAREER', 'PLAYER_CAREER'],
    baseWeight: 15,
    cooldownWeeks: 22,
    slots: { rival: 'RANDOM_RIVAL_ORG', div: 'ACTIVE_DIVISION' },
    textTemplate: {
      MANAGER_CAREER:
        '{{rival}} menantang skuad {{div}} kamu dalam showmatch amal global yang ditonton ratusan ribu penggemar.',
      PLAYER_CAREER:
        'Bintang dari {{rival}} menantangmu berduel di panggung showmatch amal divisi {{div}}!',
    },
    choices: [
      {
        id: 'accept_showmatch',
        label: 'Terima Tantangan di Panggung Utama!',
        effects: { reputationDelta: 6, moraleDelta: 6, staminaDelta: -7, rivalRelationDelta: -15 },
        profileShift: { riskAppetite: 0.05, commercialFocus: 0.04 },
      },
      {
        id: 'donate_quietly',
        label: 'Kirim Donasi Resmi Tanpa Menguras Stamina',
        effects: { budgetDelta: -1500, reputationDelta: 4, moraleDelta: 2 },
        profileShift: { discipline: 0.03 },
      },
    ],
  },
  {
    id: 'evt_dlc_worlds_04',
    title: 'Teknologi Analitik Panggung Dunia',
    category: 'ECONOMY',
    modes: ['MANAGER_CAREER'],
    baseWeight: 14,
    cooldownWeeks: 24,
    slots: { div: 'ACTIVE_DIVISION', amount: 'CALC_BUDGET_15PCT' },
    textTemplate: {
      MANAGER_CAREER:
        'Vendor analitik turnamen dunia menawarkan lisensi telemetri langsung untuk divisi {{div}} seharga {{amount}}.',
    },
    choices: [
      {
        id: 'buy_telemetry',
        label: 'Pasang Sistem Analitik Pro',
        effects: { budgetDelta: '-amount', scrimEfficiencyDelta: 12, reputationDelta: 3 },
        profileShift: { discipline: 0.05 },
      },
      {
        id: 'skip_telemetry',
        label: 'Andalkan Analisis Internal Coach MIA',
        effects: { moraleDelta: 2 },
      },
    ],
  },
  {
    id: 'evt_dlc_worlds_05',
    title: 'Konferensi Pers Panggung Dunia',
    category: 'OPPORTUNITY',
    modes: ['MANAGER_CAREER', 'PLAYER_CAREER'],
    baseWeight: 15,
    cooldownWeeks: 20,
    slots: { rival: 'RANDOM_HIGHER_TIER_ORG', target: 'RANDOM_STAR_PLAYER' },
    textTemplate: {
      MANAGER_CAREER:
        'Jurnalis global menanyakan peluang timmu menumbangkan {{rival}} dan menyorot performa {{target}} di panggung utama.',
      PLAYER_CAREER:
        'Jurnalis internasional mewawancaraimu secara langsung soal rivalitas melawan {{rival}}.',
    },
    choices: [
      {
        id: 'bold_trash_talk',
        label: 'Lontarkan Pernyataan Berani & Naikkan Hype!',
        effects: { reputationDelta: 6, moraleDelta: 5, rivalRelationDelta: -20 },
        profileShift: { riskAppetite: 0.06, commercialFocus: 0.04 },
      },
      {
        id: 'humble_respect',
        label: 'Jawab Profesional & Hormati Lawan',
        effects: { reputationDelta: 3, moraleDelta: 3 },
        profileShift: { discipline: 0.04 },
      },
    ],
  },
  {
    id: 'evt_dlc_worlds_06',
    title: 'Pameran Merchandise Edisi Kejuaraan',
    category: 'ECONOMY',
    modes: ['MANAGER_CAREER', 'PLAYER_CAREER'],
    baseWeight: 16,
    cooldownWeeks: 22,
    slots: { amount: 'CALC_BUDGET_15PCT', div: 'ACTIVE_DIVISION' },
    textTemplate: {
      MANAGER_CAREER:
        'Lonjakan penggemar divisi {{div}} membuka peluang rilis jersey edisi spesial turnamen dengan potensi pemasukan {{amount}}.',
      PLAYER_CAREER:
        'Penggemar divisi {{div}} meminta rilis merchandise tanda tangan edisi terbatas dengan potensi royalti {{amount}}.',
    },
    choices: [
      {
        id: 'launch_merch',
        label: 'Rilis Edisi Terbatas & Gelar Fanmeet Singkat',
        effects: { budgetDelta: 'amount', reputationDelta: 5, staminaDelta: -5 },
        profileShift: { commercialFocus: 0.06 },
      },
      {
        id: 'online_drop_only',
        label: 'Penjualan Online Saja Tanpa Fanmeet',
        effects: { budgetDelta: 'amount*0.5', reputationDelta: 2 },
        profileShift: { discipline: 0.03 },
      },
    ],
  },
];
