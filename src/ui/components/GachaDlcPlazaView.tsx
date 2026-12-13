import React, { useEffect, useState } from 'react';
import {
  createInitialGachaDlcState,
  getEquippedTrainerBonuses,
  SandboxEditPayload,
} from '../../core/gachaDlcEngine';
import {
  DLC_PACK_CATALOG,
  GACHA_MULTI_COST,
  GACHA_SINGLE_COST,
  MAX_EQUIPPED_TRAINERS,
  TRAINER_BY_ID,
} from '../../data/gachaDlcCatalog';
import {
  DlcPackId,
  GachaBannerId,
  GachaPullResultItem,
  GachaRarity,
  StadiumThemeId,
} from '../../types/gachaDlc';
import { WorldState } from '../../types/worldState';

interface GachaDlcPlazaViewProps {
  state: WorldState;
  busy: boolean;
  lastPullResults: GachaPullResultItem[] | null;
  onClearPullResults: () => void;
  onPullGacha: (banner: GachaBannerId, count: 1 | 10) => void;
  onToggleEquipTrainer: (trainerId: string) => void;
  onUnlockDlc: (packId: DlcPackId) => void;
  onSetStadiumTheme: (themeId: StadiumThemeId) => void;
  onSandboxEdit: (payload: SandboxEditPayload) => void;
  onPreviewCeremony: () => void;
}

type PlazaSubTab = 'GACHA' | 'DECK' | 'DLC' | 'SANDBOX';

const RARITY_STYLES: Record<GachaRarity, { badge: string; border: string; bg: string }> = {
  UR: {
    badge: 'bg-gradient-to-r from-yellow-300 via-amber-400 to-rose-400 text-slate-950 border-yellow-100',
    border: 'border-yellow-300 shadow-[0_0_24px_rgba(250,204,21,0.35)]',
    bg: 'from-amber-900/60 via-purple-950/85 to-slate-950',
  },
  SSR: {
    badge: 'bg-gradient-to-r from-fuchsia-400 to-rose-500 text-white border-pink-200',
    border: 'border-fuchsia-400 shadow-[0_0_18px_rgba(232,121,249,0.28)]',
    bg: 'from-fuchsia-950/65 via-indigo-950/85 to-slate-950',
  },
  SR: {
    badge: 'bg-gradient-to-r from-sky-400 to-blue-600 text-white border-sky-200',
    border: 'border-sky-400/80',
    bg: 'from-sky-950/65 to-slate-950',
  },
  R: {
    badge: 'bg-gradient-to-r from-emerald-400 to-green-600 text-slate-950 border-emerald-200',
    border: 'border-emerald-500/60',
    bg: 'from-emerald-950/50 to-slate-950',
  },
};

export const GachaDlcPlazaView: React.FC<GachaDlcPlazaViewProps> = ({
  state,
  busy,
  lastPullResults,
  onClearPullResults,
  onPullGacha,
  onToggleEquipTrainer,
  onUnlockDlc,
  onSetStadiumTheme,
  onSandboxEdit,
  onPreviewCeremony,
}) => {
  const gd = state.gachaDlc ?? createInitialGachaDlcState();
  const [subTab, setSubTab] = useState<PlazaSubTab>('GACHA');
  const [banner, setBanner] = useState<GachaBannerId>('TRAINER');

  const org = state.controlledOrgId ? state.organizations[state.controlledOrgId] : null;
  const [editOrgName, setEditOrgName] = useState(org?.name ?? '');
  const [editOrgCode, setEditOrgCode] = useState(org?.shortCode ?? '');
  const ownPlayers = org
    ? Object.values(org.rosters)
        .flat()
        .map((id) => (id ? state.players[id] : undefined))
        .filter((p): p is NonNullable<typeof p> => p !== undefined && !p.isRetired)
    : [];
  const [editPlayerId, setEditPlayerId] = useState(ownPlayers[0]?.id ?? '');
  const [editPlayerName, setEditPlayerName] = useState(ownPlayers[0]?.name ?? '');

  useEffect(() => {
    setEditOrgName(org?.name ?? '');
    setEditOrgCode(org?.shortCode ?? '');
  }, [state.saveMeta.saveId, org?.id, org?.name, org?.shortCode]);

  useEffect(() => {
    if (ownPlayers.length === 0) {
      setEditPlayerId('');
      setEditPlayerName('');
      return;
    }
    const existing = ownPlayers.find((p) => p.id === editPlayerId);
    if (!existing) {
      setEditPlayerId(ownPlayers[0].id);
      setEditPlayerName(ownPlayers[0].name);
    }
  }, [state.saveMeta.saveId, ownPlayers.length]);

  const trainerBonuses = getEquippedTrainerBonuses(state);
  const ownedTrainerList = Object.values(gd.ownedTrainers).sort((a, b) => {
    const order: Record<GachaRarity, number> = { UR: 4, SSR: 3, SR: 2, R: 1 };
    const rA = TRAINER_BY_ID[a.trainerId]?.rarity ?? 'R';
    const rB = TRAINER_BY_ID[b.trainerId]?.rarity ?? 'R';
    return order[rB] - order[rA] || b.level - a.level;
  });

  const sandboxUnlocked = gd.unlockedDlcIds.includes('dlc_sandbox_editor');

  return (
    <div className="flex flex-col gap-5">
      {/* Top Apex Gems & Shards Wallet Banner */}
      <section className="bs-panel-gold bs-speedlines flex flex-wrap items-center justify-between gap-4 rounded-2xl px-5 py-4">
        <div>
          <span className="-skew-x-6 inline-block rounded bg-yellow-300 px-2.5 py-0.5 font-mono text-[10px] font-black text-slate-950 uppercase">
            🎰 SUPERSTARS GACHA & DLC PLAZA · 100% FAIR-PLAY
          </span>
          <h1 className="mt-1 text-xl font-black italic tracking-tight text-white">
            Trainer Deck, Academy Scout & Expansion Store
          </h1>
          <p className="text-xs text-sky-200">
            Apex Gems diperoleh gratis tiap pekan (+40), menang laga live (+120), akhir musim (+150), dan juara trofi (+500).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-2xl border-2 border-sky-400/70 bg-slate-950/90 px-4 py-2">
            <span className="text-lg">💎</span>
            <div>
              <div className="text-[9px] font-black text-sky-300 uppercase">Apex Gems</div>
              <div className="font-mono text-base font-black text-yellow-300">
                {gd.apexGems.toLocaleString('en-US')}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border-2 border-fuchsia-400/60 bg-slate-950/90 px-4 py-2">
            <span className="text-lg">✨</span>
            <div>
              <div className="text-[9px] font-black text-fuchsia-300 uppercase">Star Shards</div>
              <div className="font-mono text-base font-black text-white">
                {gd.starShards.toLocaleString('en-US')}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Sub-tab Switcher */}
      <div className="bs-panel flex flex-wrap gap-2 rounded-2xl p-2">
        {(
          [
            ['GACHA', '🎰 Gacha Banners'],
            ['DECK', `🃏 Training Deck (${gd.equippedTrainerIds.length}/${MAX_EQUIPPED_TRAINERS})`],
            ['DLC', `📦 DLC & Themes (${gd.unlockedDlcIds.length}/${DLC_PACK_CATALOG.length})`],
            ['SANDBOX', '🛠️ Sandbox Editor'],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`-skew-x-6 rounded-xl px-4 py-2 text-xs font-black uppercase transition ${
              subTab === key
                ? 'bs-btn-gold'
                : 'border border-blue-400/35 bg-blue-950/80 text-blue-200 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: COMBINED GACHA BANNERS ==================== */}
      {subTab === 'GACHA' && (
        <div className="flex flex-col gap-5">
          {/* Banner Selector */}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setBanner('TRAINER')}
              className={`rounded-2xl border-2 p-4 text-left transition ${
                banner === 'TRAINER'
                  ? 'border-yellow-300 bg-gradient-to-br from-amber-900/50 via-blue-950 to-slate-950 shadow-[0_5px_0_rgba(120,53,15,0.65)]'
                  : 'border-blue-500/35 bg-blue-950/75 opacity-80 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="-skew-x-6 rounded bg-yellow-300 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                  BANNER 1 · BASEBALL SUPERSTARS STYLE
                </span>
                <span className="text-xl">🃏</span>
              </div>
              <h2 className="mt-2 text-lg font-black text-white">Trainer & Coach Deck Gacha</h2>
              <p className="mt-1 text-xs text-blue-200">
                Koleksi kartu pelatih UR/SSR/SR/R untuk dipasang di Training Deck (maks 3). Duplikat otomatis Limit Break hingga Lv.5!
              </p>
            </button>

            <button
              type="button"
              onClick={() => setBanner('SCOUT')}
              className={`rounded-2xl border-2 p-4 text-left transition ${
                banner === 'SCOUT'
                  ? 'border-sky-300 bg-gradient-to-br from-sky-900/55 via-indigo-950 to-slate-950 shadow-[0_5px_0_rgba(12,74,110,0.65)]'
                  : 'border-blue-500/35 bg-blue-950/75 opacity-80 hover:opacity-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="-skew-x-6 rounded bg-sky-400 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                  BANNER 2 · FAIR ACADEMY PROSPECTS
                </span>
                <span className="text-xl">🌟</span>
              </div>
              <h2 className="mt-2 text-lg font-black text-white">Academy Wonderkid Scout</h2>
              <p className="mt-1 text-xs text-blue-200">
                Rekrut prospek muda 16–18 tahun (UR PA 90–96) ke daftar Free Agent! Tetap patuh aturan gaji & cap roster (100% Fair-Play).
              </p>
            </button>
          </div>

          {/* Active Banner Pull Console */}
          <section className="bs-panel-gold bs-speedlines rounded-3xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-400/30 pb-4">
              <div>
                <h3 className="text-xl font-black italic text-yellow-300 uppercase">
                  {banner === 'TRAINER'
                    ? '⚡ SUPERSTAR TRAINER SUMMON'
                    : '🌟 ACADEMY WONDERKID SCOUTING'}
                </h3>
                <p className="mt-1 text-xs text-blue-100">
                  Rate Transparan: <strong className="text-yellow-300">UR 2%</strong> ·{' '}
                  <strong className="text-fuchsia-300">SSR 8%</strong> ·{' '}
                  <strong className="text-sky-300">SR 30%</strong> ·{' '}
                  <strong className="text-emerald-300">R 60%</strong>
                </p>
              </div>

              {/* Pity Counters */}
              <div className="flex flex-wrap gap-2.5 text-xs">
                <div className="bs-subcard rounded-xl px-3 py-1.5 text-center">
                  <div className="text-[9px] font-black text-fuchsia-300 uppercase">SSR+ Pity</div>
                  <div className="font-mono font-black text-white">{gd.pityCounterSsr} / 10</div>
                </div>
                <div className="bs-subcard rounded-xl px-3 py-1.5 text-center">
                  <div className="text-[9px] font-black text-yellow-300 uppercase">UR Hard Pity</div>
                  <div className="font-mono font-black text-yellow-300">{gd.pityCounterUr} / 50</div>
                </div>
              </div>
            </div>

            {/* Pull Buttons */}
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy || gd.apexGems < GACHA_SINGLE_COST}
                onClick={() => onPullGacha(banner, 1)}
                className="bs-btn-cyan flex items-center justify-between rounded-2xl px-5 py-4 text-left disabled:opacity-45"
              >
                <div>
                  <div className="text-base font-black uppercase">1× Single Pull</div>
                  <div className="text-[11px] opacity-90">Coba peruntungan 1 kartu</div>
                </div>
                <span className="rounded-xl bg-slate-950/75 px-3 py-1.5 font-mono text-sm font-black text-yellow-300">
                  💎 {GACHA_SINGLE_COST}
                </span>
              </button>

              <button
                type="button"
                disabled={busy || gd.apexGems < GACHA_MULTI_COST}
                onClick={() => onPullGacha(banner, 10)}
                className="bs-btn-gold flex items-center justify-between rounded-2xl px-5 py-4 text-left disabled:opacity-45"
              >
                <div>
                  <div className="text-base font-black uppercase">10× Multi Pull (Hemat 200!)</div>
                  <div className="text-[11px] font-bold">Dijamin minimal 1× SSR atau UR!</div>
                </div>
                <span className="rounded-xl bg-slate-950/85 px-3 py-1.5 font-mono text-sm font-black text-yellow-300">
                  💎 {GACHA_MULTI_COST}
                </span>
              </button>
            </div>

            {gd.scoutedPlayerIds.length > 0 && banner === 'SCOUT' && (
              <div className="bs-subcard mt-5 rounded-xl p-3.5 text-xs">
                <div className="mb-2 text-[10px] font-black tracking-wider text-sky-300 uppercase">
                  🌟 Prospek Akademi Terbaru di Bursa Free Agent ({gd.scoutedPlayerIds.length})
                </div>
                <div className="flex flex-wrap gap-2">
                  {gd.scoutedPlayerIds.slice(0, 8).map((pId) => {
                    const p = state.players[pId];
                    if (!p) return null;
                    return (
                      <span
                        key={pId}
                        className="rounded-lg border border-sky-400/40 bg-blue-950/90 px-2.5 py-1 text-[11px] text-white"
                      >
                        <strong>{p.name}</strong> ({p.division.toUpperCase()} · PA{' '}
                        <span className="font-mono font-black text-yellow-300">{p.potential}</span>)
                        {p.orgId ? ' · Signed' : ' · Free Agent'}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: TRAINING DECK ==================== */}
      {subTab === 'DECK' && (
        <div className="flex flex-col gap-5">
          <section className="bs-panel rounded-2xl p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-yellow-300 uppercase">
                  🃏 Active Training Deck ({gd.equippedTrainerIds.length}/{MAX_EQUIPPED_TRAINERS})
                </h2>
                <p className="text-xs text-blue-200">
                  Bonus berlaku pada latihan manual Gaming House & energi mingguan Player Career (selalu dibatasi Potential & tidak curang di match).
                </p>
              </div>
              <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                <span className="rounded-lg bg-blue-950 px-2.5 py-1 text-sky-300">
                  Drill +{(trainerBonuses.trainingSuccessBonus * 100).toFixed(0)}%
                </span>
                <span className="rounded-lg bg-blue-950 px-2.5 py-1 text-yellow-300">
                  XP {trainerBonuses.xpMultiplier.toFixed(2)}x
                </span>
                <span className="rounded-lg bg-blue-950 px-2.5 py-1 text-emerald-300">
                  STA +{trainerBonuses.recoveryBonus}
                </span>
                <span className="rounded-lg bg-blue-950 px-2.5 py-1 text-pink-300">
                  MOR +{trainerBonuses.moraleBonus}
                </span>
              </div>
            </div>

            {ownedTrainerList.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-blue-400/40 p-8 text-center text-xs text-blue-200">
                Belum ada kartu Trainer. Lakukan summon di tab <strong>Gacha Banners</strong> memakai Apex Gems!
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {ownedTrainerList.map((owned) => {
                  const def = TRAINER_BY_ID[owned.trainerId];
                  if (!def) return null;
                  const equipped = gd.equippedTrainerIds.includes(def.id);
                  const st = RARITY_STYLES[def.rarity];
                  const effectiveVal = Math.round(def.baseBonusValue * (1 + (owned.level - 1) * 0.15));

                  return (
                    <div
                      key={def.id}
                      className={`flex flex-col justify-between rounded-2xl border-2 bg-gradient-to-b p-4 ${st.bg} ${st.border}`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className={`-skew-x-6 rounded border px-2 py-0.5 font-mono text-[10px] font-black ${st.badge}`}>
                            {def.rarity} · Lv.{owned.level}/5
                          </span>
                          <span className="text-xl">{def.icon}</span>
                        </div>
                        <h3 className="mt-2 text-sm font-black text-white">{def.name}</h3>
                        <div className="text-[11px] font-bold text-yellow-300">{def.title}</div>
                        <p className="mt-1.5 text-[11px] text-blue-100/85">{def.bio}</p>
                        <div className="mt-2 rounded-lg bg-slate-950/75 px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-300">
                          Efek: +{effectiveVal}% {def.bonusType.replace('_', ' ')} ({def.specialty.toUpperCase()})
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onToggleEquipTrainer(def.id)}
                        className={`mt-3 w-full rounded-xl py-2 text-xs font-black uppercase ${
                          equipped ? 'bs-btn-rose' : 'bs-btn-gold'
                        }`}
                      >
                        {equipped ? '✓ Terpasang (Lepas)' : 'Pasang di Deck'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 3: DLC & EXPANSION STORE ==================== */}
      {subTab === 'DLC' && (
        <div className="flex flex-col gap-5">
          {/* Active Stadium Theme Switcher */}
          <section className="bs-panel rounded-2xl p-5">
            <h2 className="text-sm font-black tracking-wider text-sky-300 uppercase">
              🏟️ Active Stadium Campus Theme
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {(
                [
                  ['DEFAULT', '🏟️ Classic Stadium', true],
                  ['NEON_TOKYO', '🌃 Neon Tokyo', gd.unlockedDlcIds.includes('dlc_theme_neon')],
                  ['WINTER_DOME', '❄️ Frost Peak Dome', gd.unlockedDlcIds.includes('dlc_theme_winter')],
                ] as const
              ).map(([themeId, label, unlocked]) => (
                <button
                  key={themeId}
                  type="button"
                  disabled={busy || !unlocked}
                  onClick={() => onSetStadiumTheme(themeId)}
                  className={`-skew-x-6 rounded-xl px-4 py-2 text-xs font-black uppercase transition ${
                    gd.activeStadiumTheme === themeId
                      ? 'bs-btn-gold'
                      : unlocked
                        ? 'border border-sky-400/50 bg-blue-950 text-white hover:border-yellow-300'
                        : 'border border-blue-500/20 bg-slate-950/60 text-slate-500'
                  }`}
                >
                  {label} {!unlocked && '🔒'}
                </button>
              ))}
            </div>
          </section>

          {/* DLC Catalog */}
          <section className="grid gap-4 md:grid-cols-2">
            {DLC_PACK_CATALOG.map((pack) => {
              const owned = gd.unlockedDlcIds.includes(pack.id);
              const canAfford = gd.apexGems >= pack.costGems;
              return (
                <div
                  key={pack.id}
                  className={`bs-panel flex flex-col justify-between rounded-2xl p-5 ${
                    owned ? 'border-emerald-400/70' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="-skew-x-6 rounded bg-sky-400/20 px-2 py-0.5 font-mono text-[10px] font-black text-sky-300 uppercase">
                        DLC · {pack.category}
                      </span>
                      <span className="text-2xl">{pack.icon}</span>
                    </div>
                    <h3 className="mt-2 text-base font-black text-white">{pack.title}</h3>
                    <div className="text-[11px] font-bold text-yellow-300">{pack.subtitle}</div>
                    <p className="mt-2 text-xs leading-relaxed text-blue-100/85">
                      {pack.description}
                    </p>
                  </div>

                  <div className="mt-4">
                    {owned ? (
                      <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/50 py-2 text-center text-xs font-black text-emerald-300 uppercase">
                        ✓ DLC Aktif & Terbuka
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={busy || !canAfford}
                        onClick={() => onUnlockDlc(pack.id)}
                        className="bs-btn-gold w-full rounded-xl py-2.5 text-xs font-black uppercase disabled:opacity-45"
                      >
                        {canAfford
                          ? `Buka DLC · 💎 ${pack.costGems} Gems`
                          : `Butuh 💎 ${pack.costGems} Gems`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      )}

      {/* ==================== TAB 4: COMMISSIONER SANDBOX EDITOR (DLC) ==================== */}
      {subTab === 'SANDBOX' && (
        <section className="bs-panel rounded-2xl p-6">
          {!sandboxUnlocked ? (
            <div className="py-6 text-center">
              <div className="text-3xl">🛠️</div>
              <h2 className="mt-2 text-lg font-black text-yellow-300">
                Commissioner Sandbox Editor Terkunci
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs text-blue-200">
                Buka paket DLC <strong>Commissioner Sandbox Editor</strong> (750 💎) di tab DLC Store untuk bebas mengubah nama klub, kode crest, nama atlet, dan memutar pratinjau Video Selebrasi Trofi!
              </p>
              <button
                type="button"
                onClick={() => setSubTab('DLC')}
                className="bs-btn-gold mt-4 rounded-xl px-5 py-2.5 text-xs font-black uppercase"
              >
                Buka di DLC Store →
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-400/30 pb-4">
                <div>
                  <h2 className="text-lg font-black text-yellow-300 uppercase">
                    🛠️ Commissioner Sandbox Editor
                  </h2>
                  <p className="text-xs text-blue-200">
                    Kustomisasi kosmetik identitas klub & roster kapan saja tanpa merusak fair-play simulasi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onPreviewCeremony}
                  className="bs-btn-cyan -skew-x-6 rounded-xl px-4 py-2 text-xs font-black uppercase"
                >
                  🎬 Tes Video Selebrasi Trofi
                </button>
              </div>

              {org && (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-blue-200">Nama Organisasi</label>
                    <input
                      value={editOrgName}
                      onChange={(e) => setEditOrgName(e.target.value)}
                      className="w-full rounded-xl border border-blue-400/40 bg-slate-950 p-2.5 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-blue-200">Kode Crest</label>
                    <input
                      value={editOrgCode}
                      maxLength={4}
                      onChange={(e) => setEditOrgCode(e.target.value.toUpperCase())}
                      className="w-full rounded-xl border border-blue-400/40 bg-slate-950 p-2.5 font-mono text-sm font-black text-yellow-300 uppercase"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onSandboxEdit({ orgName: editOrgName, orgCode: editOrgCode })}
                      className="bs-btn-gold rounded-xl px-5 py-2 text-xs font-black uppercase"
                    >
                      Simpan Nama Klub
                    </button>
                  </div>
                </div>
              )}

              {ownPlayers.length > 0 && (
                <div className="grid gap-3 border-t border-blue-400/30 pt-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-blue-200">Pilih Pemain</label>
                    <select
                      value={editPlayerId}
                      onChange={(e) => {
                        setEditPlayerId(e.target.value);
                        const found = ownPlayers.find((p) => p.id === e.target.value);
                        if (found) setEditPlayerName(found.name);
                      }}
                      className="w-full rounded-xl border border-blue-400/40 bg-slate-950 p-2.5 text-sm text-white"
                    >
                      {ownPlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.role})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-bold text-blue-200">Nama Baru Pemain</label>
                    <input
                      value={editPlayerName}
                      onChange={(e) => setEditPlayerName(e.target.value)}
                      className="w-full rounded-xl border border-blue-400/40 bg-slate-950 p-2.5 text-sm text-white"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      disabled={busy || !editPlayerId}
                      onClick={() =>
                        onSandboxEdit({ playerId: editPlayerId, playerName: editPlayerName })
                      }
                      className="bs-btn-emerald rounded-xl px-5 py-2 text-xs font-black uppercase"
                    >
                      Simpan Nama Pemain
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ==================== ANIMATED GACHA PULL REVEAL MODAL ==================== */}
      {lastPullResults && lastPullResults.length > 0 && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-5">
          <div className="bs-panel-gold bs-speedlines animate-pop-bounce flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl">
            <div className="flex items-center justify-between border-b-2 border-yellow-400/40 bg-blue-950/90 px-5 py-3.5">
              <div>
                <span className="-skew-x-6 inline-block rounded bg-yellow-300 px-2 py-0.5 font-mono text-[10px] font-black text-slate-950">
                  ✨ SUMMON COMPLETE!
                </span>
                <h2 className="mt-0.5 text-lg font-black italic text-white uppercase">
                  Hasil {lastPullResults.length}× {lastPullResults[0].banner === 'TRAINER' ? 'Trainer Gacha' : 'Academy Scout'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClearPullResults}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-800"
              >
                Tutup ✕
              </button>
            </div>

            <div className="grid flex-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2 lg:grid-cols-5">
              {lastPullResults.map((item, idx) => {
                const st = RARITY_STYLES[item.rarity];
                return (
                  <div
                    key={`${item.title}_${idx}`}
                    className={`animate-stat-pop relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 bg-gradient-to-b p-3.5 text-center ${st.bg} ${st.border}`}
                  >
                    {(item.rarity === 'UR' || item.rarity === 'SSR') && (
                      <div className="pointer-events-none absolute inset-0 overflow-hidden">
                        <div className="animate-holo-shine h-full w-1/3 bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                      </div>
                    )}
                    <div>
                      <span className={`-skew-x-6 inline-block rounded border px-2 py-0.5 font-mono text-[10px] font-black ${st.badge}`}>
                        {item.rarity} {item.isNew ? 'NEW!' : 'UPGRADE'}
                      </span>
                      <div className="mt-2.5 text-sm font-black text-white">{item.title}</div>
                      <p className="mt-1 text-[10px] leading-snug text-blue-100/90">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-blue-400/30 bg-blue-950/90 px-5 py-3.5 text-right">
              <button
                type="button"
                onClick={onClearPullResults}
                className="bs-btn-gold -skew-x-6 rounded-xl px-6 py-2 text-xs font-black uppercase"
              >
                Mantap! Lanjutkan →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
