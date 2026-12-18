import { Check, Gift, Lock, RotateCcw, Star, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { useState } from 'react';
import {
  canClaimDaily,
  DAILY_REWARDS,
  getNextDailyDay,
  QualityMode,
  SaveData,
} from '../game/storage';
import { BLOCK_SKINS, SkinId } from '../game/themes';

interface ModalShellProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function ModalShell({ title, subtitle, onClose, children }: ModalShellProps) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#030511]/78 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[84vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0a0f26]/95 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-wide text-white truncate">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/10 hover:text-white active:scale-95"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export function SkinsModal({
  save,
  onSelect,
  onClose,
}: {
  save: SaveData;
  onSelect: (id: SkinId) => void;
  onClose: () => void;
}) {
  return (
    <ModalShell
      title="Block Skins"
      subtitle={`${save.unlockedSkins.length} of ${BLOCK_SKINS.length} unlocked`}
      onClose={onClose}
    >
      <div className="grid grid-cols-2 gap-3">
        {BLOCK_SKINS.map((skin) => {
          const unlocked = save.unlockedSkins.includes(skin.id);
          const selected = save.selectedSkin === skin.id;

          let progressText = skin.unlockLabel;
          if (!unlocked) {
            if (skin.unlockType === 'best_score') {
              progressText = `Best ${save.bestScore}/${skin.unlockValue}`;
            } else if (skin.unlockType === 'total_perfects') {
              progressText = `${save.totalPerfects}/${skin.unlockValue} Perfects`;
            } else if (skin.unlockType === 'daily_claims') {
              progressText = `${save.dailyClaims}/${skin.unlockValue} Claims`;
            } else if (skin.unlockType === 'total_stacks') {
              progressText = `${save.totalStacks}/${skin.unlockValue} Stacks`;
            }
          }

          return (
            <button
              key={skin.id}
              type="button"
              disabled={!unlocked}
              onClick={() => onSelect(skin.id)}
              className={`group flex flex-col items-start rounded-xl border p-3 text-left transition active:scale-[0.98] ${
                selected
                  ? 'border-cyan-300/80 bg-cyan-500/12'
                  : unlocked
                    ? 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
                    : 'border-white/8 bg-white/[0.02] opacity-65 cursor-not-allowed'
              }`}
            >
              {/* Isometric slab swatch preview */}
              <div className="relative mb-3 flex h-14 w-full items-center justify-center rounded-lg bg-[#050817]">
                <svg viewBox="0 0 80 56" className="h-12 w-16" aria-hidden="true">
                  <polygon
                    points="40,8 70,22 40,36 10,22"
                    fill={skin.swatchTop}
                    stroke={skin.swatchEdge}
                    strokeWidth="2"
                  />
                  <polygon
                    points="10,22 40,36 40,48 10,34"
                    fill={skin.swatchSide}
                    stroke={skin.swatchEdge}
                    strokeWidth="1.4"
                    opacity="0.92"
                  />
                  <polygon
                    points="70,22 40,36 40,48 70,34"
                    fill={skin.swatchSide}
                    stroke={skin.swatchEdge}
                    strokeWidth="1.4"
                    opacity="0.72"
                  />
                </svg>
                {selected && (
                  <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-cyan-300 text-[#050817]">
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                )}
                {!unlocked && (
                  <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#131836] text-slate-300">
                    <Lock className="h-3 w-3" />
                  </span>
                )}
              </div>

              <span className="text-sm font-semibold text-white">{skin.name}</span>
              <span className="mt-0.5 text-[11px] leading-snug text-slate-400">
                {unlocked ? (selected ? 'Equipped' : 'Tap to equip') : progressText}
              </span>
            </button>
          );
        })}
      </div>
    </ModalShell>
  );
}

export function RewardsModal({
  save,
  onClaim,
  onClose,
}: {
  save: SaveData;
  onClaim: () => void;
  onClose: () => void;
}) {
  const claimable = canClaimDaily(save);
  const nextDay = getNextDailyDay(save);

  return (
    <ModalShell
      title="Daily Rewards"
      subtitle={`${save.stars} Stars collected · Day ${save.dailyStreak || 0} streak`}
      onClose={onClose}
    >
      <div className="grid grid-cols-4 gap-2">
        {DAILY_REWARDS.map((r) => {
          const isToday = r.day === nextDay && claimable;
          const claimed = claimable ? r.day < nextDay : r.day <= nextDay;

          return (
            <div
              key={r.day}
              className={`flex flex-col items-center justify-center rounded-xl border px-2 py-3 text-center ${
                r.day === 7 ? 'col-span-2' : ''
              } ${
                isToday
                  ? 'border-cyan-300/80 bg-cyan-500/15 text-white'
                  : claimed
                    ? 'border-indigo-400/35 bg-indigo-500/12 text-indigo-200'
                    : 'border-white/10 bg-white/[0.03] text-slate-400'
              }`}
            >
              <span className="text-[11px] font-medium">Day {r.day}</span>
              <div className="my-1.5 flex items-center justify-center">
                {claimed ? (
                  <Check className="h-4 w-4 text-cyan-300" />
                ) : (
                  <Star
                    className={`h-4 w-4 ${isToday ? 'text-cyan-300' : 'text-slate-500'}`}
                  />
                )}
              </div>
              <span className="font-mono-num text-xs font-semibold">{r.stars}</span>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        disabled={!claimable}
        onClick={onClaim}
        className={`mt-5 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition active:scale-[0.98] ${
          claimable
            ? 'bg-cyan-400 text-[#060919] hover:bg-cyan-300'
            : 'border border-white/10 bg-white/5 text-slate-400 cursor-not-allowed'
        }`}
      >
        <Gift className="h-4 w-4" />
        {claimable ? `Claim Day ${nextDay} Reward` : 'Come Back Tomorrow'}
      </button>

      <p className="mt-3 text-center text-xs text-slate-400">
        Claim 2 daily rewards to unlock the Obsidian Gold skin.
      </p>
    </ModalShell>
  );
}

export function LeaderboardModal({ save, onClose }: { save: SaveData; onClose: () => void }) {
  return (
    <ModalShell
      title="Local Top 10"
      subtitle={`${save.gamesPlayed} games played · ${save.totalPerfects} perfects`}
      onClose={onClose}
    >
      {save.leaderboard.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <Trophy className="h-8 w-8 text-slate-500" />
          <p className="mt-3 text-sm font-medium text-slate-200">No runs recorded yet</p>
          <p className="mt-1 text-xs text-slate-400">
            Scores are saved locally on this device after each game.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/8">
          {save.leaderboard.map((entry, idx) => (
            <div key={`${entry.score}-${entry.date}-${idx}`} className="flex items-center justify-between py-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`font-mono-num w-6 text-sm font-bold ${
                    idx === 0
                      ? 'text-cyan-300'
                      : idx === 1
                        ? 'text-violet-300'
                        : idx === 2
                          ? 'text-fuchsia-300'
                          : 'text-slate-500'
                  }`}
                >
                  {idx + 1}.
                </span>
                <div className="min-w-0">
                  <div className="font-mono-num text-base font-semibold text-white">
                    {entry.score}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {entry.height} layers · {entry.perfects} perfect · x{Math.max(1, entry.maxCombo)}
                  </div>
                </div>
              </div>
              <span className="text-xs text-slate-500 shrink-0">{entry.date}</span>
            </div>
          ))}
        </div>
      )}
    </ModalShell>
  );
}

export function SettingsModal({
  save,
  onToggleSfx,
  onToggleMusic,
  onToggleHaptics,
  onChangeQuality,
  onResetProgress,
  onClose,
}: {
  save: SaveData;
  onToggleSfx: () => void;
  onToggleMusic: () => void;
  onToggleHaptics: () => void;
  onChangeQuality: (mode: QualityMode) => void;
  onResetProgress: () => void;
  onClose: () => void;
}) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <ModalShell title="Settings" subtitle="Saved locally on this device" onClose={onClose}>
      <div className="space-y-3">
        <SettingToggle
          label="Sound Effects"
          description="Drop chimes and slice audio"
          enabled={save.settings.sfxEnabled}
          onToggle={onToggleSfx}
        />
        <SettingToggle
          label="Ambient Music"
          description="Soft atmospheric synth pads"
          enabled={save.settings.musicEnabled}
          onToggle={onToggleMusic}
        />
        <SettingToggle
          label="Vibration Feedback"
          description="Tactile pulse on supported phones"
          enabled={save.settings.hapticsEnabled}
          onToggle={onToggleHaptics}
        />

        <div className="pt-2">
          <div className="mb-2 text-xs font-medium text-slate-300">Graphics Quality</div>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#060919] p-1">
            {(['auto', 'high', 'performance'] as QualityMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeQuality(mode)}
                className={`min-h-[40px] rounded-lg px-2 text-xs font-medium capitalize transition whitespace-nowrap ${
                  save.settings.quality === mode
                    ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-300/40'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {mode === 'performance' ? 'Lite' : mode}
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-white/10 pt-4">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 text-sm font-medium text-rose-200 transition hover:bg-rose-500/20 active:scale-[0.98]"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Local Progress
            </button>
          ) : (
            <div className="space-y-2 rounded-xl border border-rose-400/35 bg-rose-950/35 p-3">
              <p className="text-xs text-rose-100">
                Clear your best score, leaderboard, daily streak, and unlocked skins?
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmReset(false);
                  }}
                  className="min-h-[40px] flex-1 rounded-lg bg-rose-500 text-xs font-semibold text-white hover:bg-rose-400"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[40px] flex-1 rounded-lg bg-white/10 text-xs font-medium text-slate-200 hover:bg-white/15"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </ModalShell>
  );
}

function SettingToggle({
  label,
  description,
  enabled,
  onToggle,
}: {
  label: string;
  description: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-left transition hover:bg-white/[0.06] active:scale-[0.99]"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-white">{label}</div>
        <div className="text-xs text-slate-400">{description}</div>
      </div>
      <span
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition ${
          enabled
            ? 'border-cyan-300/50 bg-cyan-400/20 text-cyan-200'
            : 'border-white/12 bg-white/5 text-slate-500'
        }`}
      >
        {enabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </span>
    </button>
  );
}
