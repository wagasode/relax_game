import { AquariumView } from "../game/AquariumView";
import type { BreakDuration } from "../sim";
import { useAquariumSession } from "./useAquariumSession";

const DURATIONS: BreakDuration[] = [300, 900, 1800];

function formatRemaining(totalSec: number): string {
  const safeTotal = Math.max(0, Math.ceil(totalSec));
  const minutes = Math.floor(safeTotal / 60)
    .toString()
    .padStart(2, "0");
  const seconds = (safeTotal % 60).toString().padStart(2, "0");

  return `${minutes}:${seconds}`;
}

function labelForPhase(phase: string): string {
  switch (phase) {
    case "opening":
      return "ゆっくりはじまる";
    case "settled":
      return "落ちついている";
    case "midway":
      return "のんびり泳ぐ";
    case "closing":
      return "そろそろ戻る";
    case "ended":
      return "休憩おわり";
    default:
      return "静かな水槽";
  }
}

function formatViewedTime(totalViewedSec: number): string {
  const minutes = Math.round(totalViewedSec / 60);
  if (minutes < 60) {
    return `${minutes}分ながめた`;
  }

  return `${(minutes / 60).toFixed(1)}時間ながめた`;
}

export function App() {
  const {
    world,
    selectedDuration,
    soundEnabled,
    totalViewedSec,
    startSession,
    restartSession,
    returnToMenu,
    toggleSound,
  } = useAquariumSession();
  const isPreview = world.sessionStatus === "preview";
  const isEnded = world.sessionStatus === "ended";

  return (
    <div className="app-shell">
      <header className="app-header">
        <div>
          <p className="eyebrow">Pomodoro break aquarium</p>
          <h1>ながめる休憩</h1>
        </div>
        <p className="header-note">操作しない。眺めるだけ。</p>
      </header>

      <main className="stage-card">
        <div className="glass-frame">
          <AquariumView world={world} />

          <div className="hud">
            <span className="chip">
              {isPreview ? `${selectedDuration / 60}分の休憩をえらぶ` : labelForPhase(world.ambiencePhase)}
            </span>
            <span className="chip chip-strong">
              {isPreview ? "preview" : `残り ${formatRemaining(world.remainingSec)}`}
            </span>
          </div>

          {isEnded ? (
            <div className="session-card">
              <p className="session-label">休憩おわり</p>
              <h2>また ぼんやりする？</h2>
              <div className="session-actions">
                <button className="soft-button" onClick={restartSession} type="button">
                  もう1回休憩する
                </button>
                <button className="ghost-button" onClick={returnToMenu} type="button">
                  戻る
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </main>

      <footer className="control-strip">
        <div className="duration-row" role="group" aria-label="休憩時間">
          {DURATIONS.map((duration) => (
            <button
              key={duration}
              className={duration === selectedDuration ? "duration-button is-active" : "duration-button"}
              onClick={() => startSession(duration)}
              type="button"
            >
              {duration / 60}分
            </button>
          ))}
        </div>

        <div className="utility-row">
          <button className="utility-button" onClick={toggleSound} type="button">
            音 {soundEnabled ? "on" : "off"}
          </button>
          <button className="utility-button" onClick={restartSession} type="button">
            やり直す
          </button>
          <span className="utility-note">{formatViewedTime(totalViewedSec)}</span>
        </div>
      </footer>
    </div>
  );
}
