import {
  Gift,
  Home,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LeaderboardModal,
  RewardsModal,
  SettingsModal,
  SkinsModal,
} from './components/GameModals';
import { PWAInstallButton } from './components/PWAInstallButton';
import {
  CalloutEvent,
  HudSnapshot,
  PerfectStackEngine,
  RunSummary,
} from './game/game';
import {
  canClaimDaily,
  claimDailyReward,
  loadSaveData,
  QualityMode,
  recordRun,
  resetSaveData,
  SaveData,
  saveSaveData,
} from './game/storage';
import { BLOCK_SKINS, SkinId } from './game/themes';
import { useOnlineStatus } from './hooks/useOnlineStatus';

type ActiveModal = 'none' | 'skins' | 'rewards' | 'leaderboard' | 'settings';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<PerfectStackEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const saveRef = useRef<SaveData>(save);
  saveRef.current = save;

  const [hud, setHud] = useState<HudSnapshot>({
    state: 'menu',
    score: 0,
    height: 0,
    combo: 0,
    maxCombo: 0,
    perfects: 0,
    paletteName: 'Cyan Drift',
    realmName: 'Astral Dusk',
    canRevive: true,
    contextLost: false,
  });

  const [lastSummary, setLastSummary] = useState<RunSummary | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [newlyUnlocked, setNewlyUnlocked] = useState<SkinId[]>([]);
  const [callouts, setCallouts] = useState<CalloutEvent[]>([]);
  const [flashColor, setFlashColor] = useState<{ color: string; key: number } | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [showTapHint, setShowTapHint] = useState(true);
  const [rewardToast, setRewardToast] = useState<string | null>(null);
  const [adCountdown, setAdCountdown] = useState<number | null>(null);
  const [gameOverReady, setGameOverReady] = useState(false);

  const isOnline = useOnlineStatus();
  const flashKeyRef = useRef(1);
  const toastTimerRef = useRef<number | null>(null);
  const gameOverLockUntilRef = useRef<number>(0);
  const gameOverUnlockTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string) => {
    setRewardToast(text);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setRewardToast(null), 2600);
  }, []);

  // Initialize Three.js engine once in isolated container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialSave = saveRef.current;
    const engine = new PerfectStackEngine(
      mount,
      initialSave.selectedSkin,
      initialSave.settings.quality,
      initialSave.settings.hapticsEnabled,
      {
        onHudChange: (snapshot) => {
          setHud(snapshot);
          if (snapshot.height >= 1) {
            setShowTapHint(false);
          }
        },
        onCallout: (ev) => {
          setCallouts((prev) => [...prev.slice(-3), ev]);
          window.setTimeout(() => {
            setCallouts((prev) => prev.filter((item) => item.id !== ev.id));
          }, 920);
        },
        onScreenFlash: (colorHex) => {
          setFlashColor({ color: colorHex, key: flashKeyRef.current++ });
        },
        onGameOver: (summary) => {
          // Block accidental click-through from the tap that caused the loss
          gameOverLockUntilRef.current = Date.now() + 650;
          setGameOverReady(false);
          if (gameOverUnlockTimerRef.current) {
            window.clearTimeout(gameOverUnlockTimerRef.current);
          }
          gameOverUnlockTimerRef.current = window.setTimeout(() => {
            setGameOverReady(true);
          }, 620);

          setLastSummary(summary);
          const result = recordRun(saveRef.current, summary);
          setSave(result.updated);
          setIsNewBest(result.isNewBest && summary.score > 0);
          setNewlyUnlocked(result.newlyUnlocked);
        },
      },
    );

    engine.audio.setPreferences(
      initialSave.settings.sfxEnabled,
      initialSave.settings.musicEnabled,
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (gameOverUnlockTimerRef.current) window.clearTimeout(gameOverUnlockTimerRef.current);
    };
  }, []);

  // Optional keyboard convenience (Space / Enter / Escape) — never required for mobile play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeModal !== 'none') {
        if (e.key === 'Escape') setActiveModal('none');
        return;
      }
      if (e.code === 'Space' || e.code === 'Enter') {
        if (hud.state === 'playing') {
          e.preventDefault();
          engineRef.current?.dropBlock();
        }
      } else if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (hud.state === 'playing') {
          engineRef.current?.pauseGame();
        } else if (hud.state === 'paused') {
          engineRef.current?.resumeGame();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.state, activeModal]);

  // Simulated Rewarded Ad Placeholder timer
  useEffect(() => {
    if (adCountdown === null) return;
    if (adCountdown <= 0) {
      setAdCountdown(null);
      engineRef.current?.grantRevive();
      showToast('Platform restored. Keep climbing!');
      return;
    }
    const t = window.setTimeout(() => setAdCountdown((n) => (n !== null ? n - 1 : null)), 900);
    return () => window.clearTimeout(t);
  }, [adCountdown, showToast]);

  const updateSettings = useCallback(
    (patch: Partial<SaveData['settings']>) => {
      setSave((prev) => {
        const updated: SaveData = {
          ...prev,
          settings: { ...prev.settings, ...patch },
        };
        saveSaveData(updated);
        engineRef.current?.setSettings(updated.settings);
        return updated;
      });
    },
    [],
  );

  const toggleSoundQuick = useCallback(() => {
    engineRef.current?.audio.unlock();
    const next = !saveRef.current.settings.sfxEnabled;
    updateSettings({ sfxEnabled: next, musicEnabled: next });
  }, [updateSettings]);

  const handleStart = () => {
    if (hud.state === 'gameover' && Date.now() < gameOverLockUntilRef.current) return;
    setActiveModal('none');
    setAdCountdown(null);
    setGameOverReady(false);
    setLastSummary(null);
    setCallouts([]);
    setFlashColor(null);
    setIsNewBest(false);
    setNewlyUnlocked([]);
    setShowTapHint(true);
    engineRef.current?.startGame();
  };

  const handleGoToMenu = () => {
    if (hud.state === 'gameover' && Date.now() < gameOverLockUntilRef.current) return;
    setActiveModal('none');
    setAdCountdown(null);
    setGameOverReady(false);
    setLastSummary(null);
    setCallouts([]);
    setFlashColor(null);
    engineRef.current?.goToMenu();
  };

  const handleSelectSkin = (id: SkinId) => {
    engineRef.current?.audio.unlock();
    engineRef.current?.audio.playUiClick();
    setSave((prev) => {
      const updated = { ...prev, selectedSkin: id };
      saveSaveData(updated);
      return updated;
    });
    engineRef.current?.setSkin(id);
  };

  const handleClaimDaily = () => {
    engineRef.current?.audio.unlock();
    engineRef.current?.audio.playPerfect(3);
    const res = claimDailyReward(saveRef.current);
    if (!res) return;
    setSave(res.updated);
    if (res.newlyUnlocked.length > 0) {
      const name = BLOCK_SKINS.find((s) => s.id === res.newlyUnlocked[0])?.name ?? 'New skin';
      showToast(`+${res.rewardStars} Stars · Unlocked ${name}`);
    } else {
      showToast(`Claimed +${res.rewardStars} Stars`);
    }
  };

  const handleResetProgress = () => {
    const fresh = resetSaveData();
    setSave(fresh);
    engineRef.current?.setSkin(fresh.selectedSkin);
    engineRef.current?.setSettings(fresh.settings);
    showToast('Local progress reset');
  };

  const handlePlayfieldPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hud.state !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    e.stopPropagation();
    engineRef.current?.dropBlock();
  };

  const dailyAvailable = canClaimDaily(save);
  const soundOn = save.settings.sfxEnabled || save.settings.musicEnabled;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#060818] text-slate-100">
      {/* Isolated Full-Viewport WebGL Canvas Layer */}
      <div ref={canvasMountRef} className="absolute inset-0 z-0" />

      {/* Subtle top and bottom atmospheric scrim for legible HUD over bright neon flashes */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-28 bg-gradient-to-b from-[#050716]/65 to-transparent" />

      {/* Perfect-stack neon flash feedback */}
      {flashColor && (
        <div
          key={flashColor.key}
          className="animate-screen-flash pointer-events-none absolute inset-0 z-[2]"
          style={{
            background: `radial-gradient(circle at 50% 48%, ${flashColor.color}55 0%, transparent 66%)`,
          }}
        />
      )}

      {/* Fullscreen One-Finger Tap Surface During Active Play */}
      {hud.state === 'playing' && (
        <div
          className="absolute inset-0 z-10 cursor-pointer touch-manipulation"
          onPointerDown={handlePlayfieldPointerDown}
          aria-label="Tap to drop block"
        />
      )}

      {/* Floating World-Projected Precision Callouts */}
      <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        {callouts.map((c) => (
          <div
            key={c.id}
            className="animate-callout absolute text-center"
            style={{ left: `${c.screenX}%`, top: `${c.screenY}%` }}
          >
            <div
              className={`font-display text-xl font-bold tracking-wider whitespace-nowrap ${
                c.tier === 'perfect'
                  ? 'text-cyan-200 drop-shadow-[0_0_14px_rgba(34,211,238,0.85)]'
                  : c.tier === 'great'
                    ? 'text-violet-200'
                    : 'text-slate-200'
              }`}
            >
              {c.label}
            </div>
            {c.sublabel && (
              <div className="font-mono-num text-xs font-semibold text-white/90">
                {c.sublabel}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* GAMEPLAY HUD */}
      {(hud.state === 'playing' || hud.state === 'paused') && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between px-4 pt-safe">
          {/* Left: Quiet Best Score & Realm */}
          <div className="flex flex-col pt-1">
            <span className="text-[11px] font-medium text-slate-300/80">
              Best <span className="font-mono-num text-slate-100">{Math.max(save.bestScore, hud.score)}</span>
            </span>
            <span className="text-[11px] text-slate-400/85">
              {hud.realmName} · {hud.paletteName}
            </span>
          </div>

          {/* Center: Prominent Score & Active Combo */}
          <div className="absolute left-1/2 top-0 -translate-x-1/2 pt-safe text-center">
            <div
              key={hud.score}
              className="animate-score-pop font-mono-num text-5xl font-bold leading-none tracking-tight text-white drop-shadow-[0_4px_22px_rgba(34,211,238,0.48)]"
            >
              {hud.score}
            </div>
            {hud.combo >= 2 && (
              <div className="mt-1.5 font-display text-xs font-semibold tracking-widest text-cyan-300 drop-shadow-[0_0_12px_rgba(34,211,238,0.75)]">
                {hud.combo}x COMBO
              </div>
            )}
          </div>

          {/* Right: Sound & Pause controls */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSoundQuick}
              aria-label={soundOn ? 'Mute audio' : 'Enable audio'}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0a0f26]/78 text-slate-100 transition hover:bg-[#131b40] active:scale-95"
            >
              {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-slate-400" />}
            </button>
            <button
              type="button"
              onClick={() => engineRef.current?.pauseGame()}
              aria-label="Pause game"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0a0f26]/78 text-slate-100 transition hover:bg-[#131b40] active:scale-95"
            >
              <Pause className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Subtle First-Drop Tap Prompt */}
      {hud.state === 'playing' && showTapHint && (
        <div className="pointer-events-none absolute inset-x-0 bottom-10 z-20 flex justify-center pb-safe">
          <div className="text-sm font-medium tracking-wide text-slate-200/85">
            Tap anywhere to drop
          </div>
        </div>
      )}

      {/* MAIN MENU OVERLAY */}
      {hud.state === 'menu' && (
        <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between px-6 pt-safe pb-safe">
          {/* Top quiet utility bar */}
          <div className="flex items-center justify-between pt-2">
            <div className="text-xs font-medium text-slate-300/90">
              Best <span className="font-mono-num ml-1 text-sm font-semibold text-white">{save.bestScore}</span>
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSoundQuick}
                aria-label={soundOn ? 'Mute audio' : 'Unmute audio'}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0a0f26]/80 text-slate-100 transition hover:bg-[#141c42] active:scale-95"
              >
                {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-slate-400" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('settings')}
                aria-label="Open settings"
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#0a0f26]/80 text-slate-100 transition hover:bg-[#141c42] active:scale-95"
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Center-top title anchor leaving live 3D tower unobstructed below */}
          <div className="mt-4 flex flex-col items-center text-center sm:mt-8">
            <h1 className="font-display text-5xl font-bold leading-none tracking-tight text-white drop-shadow-[0_6px_28px_rgba(34,211,238,0.3)] sm:text-6xl text-balance">
              PERFECT STACK
            </h1>
            <p className="font-display mt-2 text-sm font-semibold tracking-[0.38em] text-cyan-300">
              SKY NEON
            </p>
          </div>

          {/* Spacer letting the gleaming 3D monolith tower take center stage */}
          <div className="flex-1" />

          {/* Bottom thumb-zone primary CTA & compact progression bar */}
          <div className="pointer-events-auto mx-auto flex w-full max-w-xs flex-col items-center gap-3 pb-3">
            <button
              type="button"
              onClick={handleStart}
              className="flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl bg-cyan-400 px-8 font-display text-xl font-bold tracking-wider text-[#050817] shadow-[0_10px_32px_rgba(34,211,238,0.38)] transition hover:bg-cyan-300 active:scale-[0.98]"
            >
              <Play className="h-5 w-5 fill-current" />
              PLAY
            </button>

            <div className="grid w-full grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setActiveModal('skins')}
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border border-white/12 bg-[#0a0f26]/82 px-2 py-2 text-[11px] font-medium text-slate-200 transition hover:bg-[#131b40] active:scale-[0.97]"
              >
                <Palette className="h-4 w-4 text-violet-300" />
                <span>Skins</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('rewards')}
                className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-2 text-[11px] font-medium transition active:scale-[0.97] ${
                  dailyAvailable
                    ? 'border-cyan-300/55 bg-cyan-500/14 text-cyan-100 hover:bg-cyan-500/22'
                    : 'border-white/12 bg-[#0a0f26]/82 text-slate-200 hover:bg-[#131b40]'
                }`}
              >
                <Gift className={`h-4 w-4 ${dailyAvailable ? 'text-cyan-300' : 'text-fuchsia-300'}`} />
                <span>{dailyAvailable ? 'Claim' : 'Rewards'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal('leaderboard')}
                className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border border-white/12 bg-[#0a0f26]/82 px-2 py-2 text-[11px] font-medium text-slate-200 transition hover:bg-[#131b40] active:scale-[0.97]"
              >
                <Trophy className="h-4 w-4 text-sky-300" />
                <span>Top 10</span>
              </button>
            </div>

            <PWAInstallButton />
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {hud.state === 'paused' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#030511]/72 p-5">
          <div className="w-full max-w-xs rounded-2xl border border-white/12 bg-[#0a0f26]/95 p-6 text-center shadow-2xl">
            <h2 className="font-display text-2xl font-bold tracking-wide text-white">Paused</h2>
            <p className="mt-1 text-xs text-slate-400">
              Score <span className="font-mono-num text-slate-200">{hud.score}</span> · Layer{' '}
              <span className="font-mono-num text-slate-200">{hud.height}</span>
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 font-display text-base font-bold tracking-wide text-[#050817] transition hover:bg-cyan-300 active:scale-[0.98]"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume
              </button>
              <button
                type="button"
                onClick={handleStart}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 text-sm font-medium text-slate-100 transition hover:bg-white/10 active:scale-[0.98]"
              >
                <RotateCcw className="h-4 w-4" />
                Restart
              </button>
              <button
                type="button"
                onClick={toggleSoundQuick}
                className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 text-sm font-medium text-slate-200 transition hover:bg-white/10 active:scale-[0.98]"
              >
                {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                {soundOn ? 'Sound On' : 'Sound Off'}
              </button>
              <button
                type="button"
                onClick={handleGoToMenu}
                className="min-h-[44px] w-full rounded-xl text-sm font-medium text-slate-400 transition hover:text-white"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {hud.state === 'gameover' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#030511]/66 p-5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="relative w-full max-w-xs rounded-2xl border border-white/14 bg-[#0a0f26]/95 p-6 text-center shadow-2xl">
            <button
              type="button"
              onClick={handleGoToMenu}
              aria-label="Back to main menu"
              className={`absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 transition hover:bg-white/10 hover:text-white active:scale-95 ${
                gameOverReady ? 'pointer-events-auto' : 'pointer-events-none'
              }`}
            >
              <Home className="h-5 w-5" />
            </button>

            <div className="text-xs font-medium tracking-wider text-slate-400">
              {isNewBest ? 'New Best Score' : 'Run Complete'}
            </div>
            <div className="font-mono-num mt-1 text-6xl font-bold leading-none text-white">
              {lastSummary?.score ?? hud.score}
            </div>

            <div className="mt-4 flex items-center justify-center gap-3 text-xs text-slate-300">
              <span>
                Best <strong className="font-mono-num text-cyan-300">{save.bestScore}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                Perfect <strong className="font-mono-num text-white">{lastSummary?.perfects ?? hud.perfects}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>
                Max <strong className="font-mono-num text-white">x{Math.max(1, lastSummary?.maxCombo ?? hud.maxCombo)}</strong>
              </span>
            </div>

            {newlyUnlocked.length > 0 && (
              <div className="mt-4 rounded-xl border border-violet-400/35 bg-violet-500/12 px-3 py-2 text-xs text-violet-100">
                Unlocked skin:{' '}
                <strong>
                  {BLOCK_SKINS.find((s) => s.id === newlyUnlocked[0])?.name ?? newlyUnlocked[0]}
                </strong>
              </div>
            )}

            <div
              className={`mt-6 flex flex-col gap-2.5 transition-opacity duration-200 ${
                gameOverReady ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-80'
              }`}
            >
              <button
                type="button"
                onClick={handleStart}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-cyan-400 font-display text-lg font-bold tracking-wider text-[#050817] transition hover:bg-cyan-300 active:scale-[0.98]"
              >
                <RotateCcw className="h-5 w-5" />
                Restart
              </button>

              {hud.canRevive && (
                <button
                  type="button"
                  disabled={adCountdown !== null}
                  onClick={() => {
                    if (Date.now() < gameOverLockUntilRef.current) return;
                    setAdCountdown(3);
                  }}
                  className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/16 text-sm font-medium text-violet-100 transition hover:bg-violet-500/24 active:scale-[0.98] disabled:opacity-75"
                >
                  <Sparkles className="h-4 w-4 text-violet-300" />
                  {adCountdown !== null
                    ? `Ad Preview · Continuing in ${adCountdown}`
                    : 'Continue (Ad Preview)'}
                </button>
              )}

              <button
                type="button"
                onClick={handleGoToMenu}
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-white/5 text-sm font-medium text-slate-200 transition hover:bg-white/10 active:scale-[0.98]"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Notice */}
      {hud.contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060818] p-6 text-center">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Graphics Paused</h2>
            <p className="mt-2 text-sm text-slate-400">
              Your device temporarily paused 3D rendering. Restoring viewport...
            </p>
          </div>
        </div>
      )}

      {/* Subtle Offline Mode Notice */}
      {!isOnline && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-amber-400/35 bg-[#1b1408]/92 px-3.5 py-2 text-xs font-medium text-amber-200">
          Offline Mode · Progress saves locally
        </div>
      )}

      {/* Toast Feedback */}
      {rewardToast && (
        <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-cyan-300/40 bg-[#0b122f]/95 px-4 py-2.5 text-xs font-medium text-cyan-100 shadow-lg whitespace-nowrap">
          {rewardToast}
        </div>
      )}

      {/* Modals */}
      {activeModal === 'skins' && (
        <SkinsModal
          save={save}
          onSelect={handleSelectSkin}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'rewards' && (
        <RewardsModal
          save={save}
          onClaim={handleClaimDaily}
          onClose={() => setActiveModal('none')}
        />
      )}
      {activeModal === 'leaderboard' && (
        <LeaderboardModal save={save} onClose={() => setActiveModal('none')} />
      )}
      {activeModal === 'settings' && (
        <SettingsModal
          save={save}
          onToggleSfx={() => updateSettings({ sfxEnabled: !save.settings.sfxEnabled })}
          onToggleMusic={() => updateSettings({ musicEnabled: !save.settings.musicEnabled })}
          onToggleHaptics={() => updateSettings({ hapticsEnabled: !save.settings.hapticsEnabled })}
          onChangeQuality={(quality: QualityMode) => updateSettings({ quality })}
          onResetProgress={handleResetProgress}
          onClose={() => setActiveModal('none')}
        />
      )}
    </div>
  );
}
