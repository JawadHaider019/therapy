import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import {
  SAFETY_ITEMS,
  SAFETY_SCALE,
  SAFETY_SCREEN_INTRO,
  SAFETY_SCREEN_OPT_OUT,
} from '../data/safety';
import QuickExit from './QuickExit';
import QuestionStepper from './QuestionStepper';

/**
 * Behavioural safety screen — presented one question at a time, plain and
 * un-decorated, with every item defaulting to unanswered.
 *
 * Any single item can be declined, and the whole screen can be put off. It
 * used to be a hard gate: nine mandatory questions about threats, fear and
 * coercion, with no way past them but leaving the site. The person most likely
 * to need a way out — someone whose partner is in the room, or who is on a
 * shared device — was the person it trapped.
 */
export default function SafetyScreenView({
  onSubmit,
  onDefer,
  onExit,
  dayNumber = 1,
  loading,
}) {
  const [answers, setAnswers] = useState({});

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#2C2A29]">
      <div className="max-w-xl mx-auto px-4 py-8 pb-20">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold uppercase tracking-wide">
              <ShieldCheck className="w-3.5 h-3.5" />
              Private · only you
            </div>
            <h1 className="mt-3 text-2xl font-serif font-semibold">
              A few questions just for you
            </h1>
          </div>
          <QuickExit onExit={onExit} compact />
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#EAE2D6] flex gap-3 mb-6">
          <Lock className="w-4 h-4 text-[#5F826C] shrink-0 mt-0.5" />
          <div className="space-y-2">
            <p className="text-xs sm:text-sm text-[#57524E] leading-relaxed">
              {SAFETY_SCREEN_INTRO}
            </p>
            <p className="text-xs text-[#6E6863] leading-relaxed">{SAFETY_SCREEN_OPT_OUT}</p>
          </div>
        </div>

        <QuestionStepper
          items={SAFETY_ITEMS}
          answers={answers}
          onAnswer={(id, value) => setAnswers((prev) => ({ ...prev, [id]: value }))}
          scale={SAFETY_SCALE}
          onComplete={() => onSubmit({ answers, onDay: dayNumber })}
          submitLabel="Continue"
          loading={loading}
          allowDecline
          declineLabel="I would rather not answer this one"
          plain
        />

        {onDefer && (
          <div className="mt-6 text-center">
            <button
              type="button"
              disabled={loading}
              onClick={onDefer}
              className="text-xs text-[#6E6863] underline underline-offset-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Not right now
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
