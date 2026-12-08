import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, LifeBuoy, Heart, PauseCircle, Lock, Timer, Wind } from 'lucide-react';
import {
  DE_ESCALATION,
  REPAIR,
  AFTER_A_HARD_DAY,
  HARD_DAY_REASONS,
  PAUSE_OPTIONS,
  PAUSE_COPY,
} from '../data/repair';

/**
 * The rupture path. Reachable from the dashboard on any day.
 *
 * Three jobs: de-escalate in the moment, repair afterwards, and let someone log
 * a bad day or pause without losing their place. The absence of this route is
 * why self-guided programmes lose people in week two — a bad day leaves only
 * the choice between faking a review and quitting.
 */
export default function RepairView({
  dayNumber,
  myPause,
  onBack,
  onLogHardDay,
  onPause,
  onResume,
  loading,
}) {
  const [tab, setTab] = useState('now');
  const [softerFeeling, setSofterFeeling] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [logged, setLogged] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(20 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [breathTick, setBreathTick] = useState(0);

  useEffect(() => {
    if (tab !== 'now') return;
    const b = setInterval(() => setBreathTick((t) => (t + 1) % 14), 1000);
    return () => clearInterval(b);
  }, [tab]);

  const breathPhase =
    breathTick < 4 ? 'Inhale slowly (4s)' : breathTick < 8 ? 'Hold gently (4s)' : 'Exhale slowly (6s)';

  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const id = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [timerRunning, secondsLeft]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const protocol = tab === 'now' ? DE_ESCALATION : REPAIR;

  return (
    <div className="max-w-xl mx-auto px-4 py-6 pb-20 space-y-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-[#6E6863] hover:text-[#2C2A29] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Dashboard
      </button>

      <div>
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F7EAE7] text-[#9E4A3E] text-xs font-semibold uppercase tracking-wide">
          <LifeBuoy className="w-3.5 h-3.5" />
          Available any day
        </div>
        <h1 className="mt-3 text-2xl sm:text-3xl font-serif font-semibold">
          When it has gone wrong
        </h1>
      </div>

      <div className="inline-flex p-1 rounded-2xl bg-[#EFE8DC] border border-[#E2D9CB]">
        {[
          ['now', 'Right now'],
          ['after', 'Afterwards'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
              tab === id ? 'bg-white text-[#2C2A29] shadow-xs' : 'text-[#6E6863] hover:text-[#2C2A29]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <motion.div
        key={tab}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl border border-[#EAE2D6] p-6 sm:p-8 shadow-xs space-y-5"
      >
        {tab === 'now' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-4 rounded-2xl bg-[#E8F0EB]/70 border border-[#CFE0D5]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#456351] mb-1">
                <Timer className="w-3.5 h-3.5" />
                20-Minute Pause Timer
              </div>
              <div className="text-2xl font-mono font-semibold text-[#2C2A29] my-1">
                {mins}:{secs}
              </div>
              <div className="flex gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="px-3 py-1.5 rounded-xl bg-[#5F826C] text-white text-xs font-medium cursor-pointer"
                >
                  {timerRunning ? 'Pause' : 'Start 20:00'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(20 * 60);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-[#CFE0D5] text-xs text-[#456351] cursor-pointer"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] flex items-center gap-3.5">
              <motion.div
                animate={{ scale: [1, 1.28, 1.28, 1] }}
                transition={{ duration: 14, repeat: Infinity, times: [0, 0.28, 0.57, 1], ease: 'easeInOut' }}
                className="w-10 h-10 rounded-full bg-[#E8F0EB] border-2 border-[#5F826C] flex items-center justify-center shrink-0"
              >
                <Wind className="w-4 h-4 text-[#456351]" />
              </motion.div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9E4A3E] mb-0.5">
                  60-Second Grounding · {breathPhase}
                </div>
                <p className="text-xs text-[#57524E] leading-relaxed">
                  Inhale 4s, hold 4s, exhale 6s. Name one emotion you feel right now without
                  judging it.
                </p>
              </div>
            </div>
          </div>
        )}
        <p className="text-sm sm:text-base text-[#57524E] leading-relaxed">{protocol.intro}</p>

        {tab === 'after' && (
          <div className="p-4 rounded-2xl bg-[#F7EAE7]/65 border border-[#EBD1CC] space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#9E4A3E]">
              Optional Reflection · Private
            </div>
            <p className="text-xs sm:text-sm text-[#2C2A29]">
              What softer feeling was underneath my anger or silence?
            </p>
            <div className="flex flex-wrap gap-2">
              {['Hurt', 'Lonely', 'Overwhelmed', 'Afraid of losing us'].map((feeling) => (
                <button
                  key={feeling}
                  type="button"
                  onClick={() => setSofterFeeling((prev) => (prev === feeling ? '' : feeling))}
                  className={`px-3.5 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    softerFeeling === feeling
                      ? 'bg-[#9E4A3E] text-white border-[#9E4A3E]'
                      : 'bg-white text-[#57524E] border-[#EBD1CC] hover:border-[#C9A8A1]'
                  }`}
                >
                  {feeling}
                </button>
              ))}
            </div>
            {softerFeeling && (
              <p className="text-xs text-[#6B3A32] leading-relaxed">
                Naming “{softerFeeling.toLowerCase()}” helps shift the conversation from blame to
                what you genuinely need right now.
              </p>
            )}
          </div>
        )}

        <div className="space-y-3">
          {protocol.steps.map((s) => (
            <div key={s.n} className="p-5 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]">
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-[#5F826C] text-white shrink-0 flex items-center justify-center text-sm font-bold">
                  {s.n}
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#2C2A29]">{s.heading}</div>
                  <p className="mt-1.5 text-sm text-[#57524E] leading-relaxed">{s.body}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </motion.div>

      {/* Log a hard day */}
      <div className="bg-[#F2ECE1] rounded-3xl border border-[#E2D9CB] p-7 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#6E6863]">
          <Heart className="w-4 h-4" />
          Log today as a hard day
        </div>
        <p className="text-sm text-[#57524E] leading-relaxed">{AFTER_A_HARD_DAY}</p>

        {logged ? (
          <div className="p-3.5 rounded-xl bg-[#E8F0EB] text-[#456351] text-sm border border-[#CFE0D5]">
            Logged. Day {dayNumber} is marked complete and your streak is intact.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {HARD_DAY_REASONS.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setReason(r.id)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    reason === r.id
                      ? 'bg-[#5F826C] text-white border-[#5F826C]'
                      : 'bg-white text-[#57524E] border-[#E2D9CB] hover:border-[#C9BCA8]'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              placeholder="Anything you want to note (private to you)"
              className="w-full px-4 py-3 rounded-2xl bg-white border border-[#E2D9CB] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#5F826C]"
            />
            <button
              onClick={async () => {
                await onLogHardDay(dayNumber, { reason, note });
                setLogged(true);
              }}
              disabled={!reason || loading}
              className="px-6 py-3 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              Log Day {dayNumber} as a hard day
            </button>
            <p className="text-xs text-[#6E6863] flex items-center gap-1.5">
              <Lock className="w-3 h-3" />
              Your partner is not told about this.
            </p>
          </>
        )}
      </div>

      {/* Pause */}
      <div className="bg-white rounded-3xl border border-[#EAE2D6] p-7 space-y-4">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#6E6863]">
          <PauseCircle className="w-4 h-4" />
          Pause the programme
        </div>
        <p className="text-sm text-[#57524E] leading-relaxed">{PAUSE_COPY}</p>

        {myPause ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[#F2ECE1] text-[#57524E] text-sm border border-[#E2D9CB]">
              Paused until {new Date(myPause.until).toLocaleDateString()}.
            </div>
            <button
              onClick={onResume}
              disabled={loading}
              className="px-6 py-3 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              Resume now
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {PAUSE_OPTIONS.map((p) => (
              <button
                key={p.days}
                onClick={() => onPause(p.days)}
                disabled={loading}
                className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E2D9CB] hover:border-[#C9BCA8] text-sm font-medium text-[#57524E] cursor-pointer disabled:opacity-50"
              >
                {p.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
