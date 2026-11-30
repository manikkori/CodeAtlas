import {
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
} from 'lucide-react';

const SPEEDS = [0.5, 1, 2];

/**
 * Playback controls for FlowPlayer: play/pause, next/prev, scrub timeline, speed, and loop.
 */
export default function FlowControlsBar({
  steps = [],
  stepIndex = 0,
  isPlaying = false,
  speed = 1,
  loop = false,
  onTogglePlay,
  onPrev,
  onNext,
  onScrub,
  onSpeedChange,
  onToggleLoop,
}) {
  const total = steps.length;
  const activeStep = steps[stepIndex];
  const isResponse = activeStep?.direction === 'response';

  return (
    <div className="qdt-dark-card mx-auto w-full max-w-2xl rounded-2xl border border-white/12 px-4 py-3 shadow-2xl shadow-black/70">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={total === 0 || (!loop && stepIndex <= 0)}
            aria-label="Previous step"
            title="Previous step (Left Arrow)"
            className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 transition hover:border-[#67E8F9]/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={total === 0}
            aria-label={isPlaying ? 'Pause flow' : 'Play flow'}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-[#101213] shadow-lg transition disabled:opacity-50 ${
              isResponse
                ? 'bg-[#34D399] shadow-[#34D399]/20 hover:bg-[#52E0AC]'
                : 'bg-[#67E8F9] shadow-[#67E8F9]/20 hover:bg-[#8CF0FC]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Play
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={total === 0 || (!loop && stepIndex >= total - 1)}
            aria-label="Next step"
            title="Next step (Right Arrow)"
            className="rounded-lg border border-white/10 bg-white/5 p-2 text-zinc-200 transition hover:border-[#67E8F9]/50 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
              isResponse
                ? 'border-[#34D399]/40 bg-[#34D399]/12 text-[#34D399]'
                : 'border-[#67E8F9]/45 bg-[#67E8F9]/15 text-[#67E8F9]'
            }`}
          >
            {isResponse ? 'Response' : 'Request'}
          </span>

          <span className="font-mono text-xs text-zinc-300">
            {total > 0 ? `${stepIndex + 1} / ${total}` : '0 / 0'}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Playback speed"
            className="flex items-center rounded-lg border border-white/10 bg-white/4 p-0.5"
          >
            {SPEEDS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => onSpeedChange(val)}
                className={`rounded-md px-2 py-1 font-mono text-[11px] font-medium transition ${
                  speed === val
                    ? 'bg-white text-[#101213]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {val}x
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleLoop}
            aria-label="Toggle loop"
            aria-pressed={loop}
            title="Loop playback"
            className={`rounded-lg border p-2 transition ${
              loop
                ? 'border-[#67E8F9]/50 bg-[#67E8F9]/15 text-[#67E8F9]'
                : 'border-white/10 bg-white/4 text-zinc-400 hover:text-white'
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {total > 0 && (
        <div className="mt-2.5 flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={Math.max(0, total - 1)}
            value={stepIndex}
            onChange={(e) => onScrub(Number(e.target.value))}
            aria-label="Scrub flow timeline"
            className="h-1.5 w-full cursor-pointer accent-[#67E8F9]"
          />
        </div>
      )}
    </div>
  );
}
