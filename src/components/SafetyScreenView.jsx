import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { SAFETY_ITEMS, SAFETY_SCALE, SAFETY_SCREEN_INTRO } from '../data/safety';
import QuickExit from './QuickExit';
import QuestionStepper from './QuestionStepper';

/**
 * Behavioural safety screen — presented one question at a time, plain and
 * un-decorated, with every item defaulting to unanswered.
 */
export default function SafetyScreenView({ onSubmit, onExit, dayNumber = 1, loading }) {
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
          <p className="text-xs sm:text-sm text-[#57524E] leading-relaxed">{SAFETY_SCREEN_INTRO}</p>
        </div>

        <QuestionStepper
          items={SAFETY_ITEMS}
          answers={answers}
          onAnswer={(id, value) => setAnswers((prev) => ({ ...prev, [id]: value }))}
          scale={SAFETY_SCALE}
          onComplete={() => onSubmit({ answers, onDay: dayNumber })}
          submitLabel="Continue"
          loading={loading}
          plain
        />
      </div>
    </div>
  );
}
