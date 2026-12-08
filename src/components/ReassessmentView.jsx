import React, { useState } from 'react';
import { Lock, Repeat, ArrowLeft } from 'lucide-react';
import { ALL_BASELINE_ITEMS, RATING_SCALE, DIMENSION_LABELS } from '../data/assessment';
import QuestionStepper from './QuestionStepper';

/**
 * Re-administers the baseline instrument at Day 15 and Day 30,
 * presented one question at a time.
 */
export default function ReassessmentView({ dayNumber, onSubmit, onBack, loading }) {
  const [answers, setAnswers] = useState({});

  const submit = () => {
    const payload = {};
    for (const q of ALL_BASELINE_ITEMS) {
      payload[q.id] = {
        dimension: q.dimension,
        score: answers[q.id],
        ...(q.reverse ? { reverse: true } : {}),
      };
    }
    onSubmit(dayNumber, { answers: payload });
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8 pb-20">
      {onBack && (
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm text-[#6E6863] hover:text-[#2C2A29] cursor-pointer mb-5"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
      )}

      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold uppercase tracking-wide">
        <Repeat className="w-3.5 h-3.5" />
        Day {dayNumber} re-assessment
      </div>
      <h1 className="mt-3 text-2xl font-serif font-semibold">
        The same questions, measured again
      </h1>
      <p className="mt-2 text-xs sm:text-sm text-[#57524E] leading-relaxed">
        Answer for how things feel now so your progress report reflects real change.
      </p>

      <div className="my-5 p-4 rounded-2xl bg-white border border-[#EAE2D6] flex gap-3">
        <Lock className="w-4 h-4 text-[#5F826C] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#57524E] leading-relaxed">
          Your individual answers stay private. Only the combined average is shown.
        </p>
      </div>

      <QuestionStepper
        items={ALL_BASELINE_ITEMS}
        answers={answers}
        onAnswer={(id, value) => setAnswers((prev) => ({ ...prev, [id]: value }))}
        scale={RATING_SCALE}
        getCategoryLabel={(q) => DIMENSION_LABELS[q.dimension]}
        onComplete={submit}
        submitLabel={`Save Day ${dayNumber} Check-in`}
        loading={loading}
      />
    </div>
  );
}
