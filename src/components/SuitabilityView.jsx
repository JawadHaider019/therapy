import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, Compass, ArrowRight } from 'lucide-react';
import {
  SUITABILITY_ITEMS,
  SUITABILITY_SCALE,
  SUITABILITY_INTRO,
  SUITABILITY_VERDICTS,
  scoreSuitability,
  flaggedItems,
} from '../data/suitability';
import QuickExit from './QuickExit';
import QuestionStepper from './QuestionStepper';

/**
 * Suitability screen and its verdict. Advisory — the user is told what the
 * answers suggest and then decides for themselves.
 */
export default function SuitabilityView({ onSubmit, onContinue, onExit, loading }) {
  const [answers, setAnswers] = useState({});
  const [verdict, setVerdict] = useState(null);

  const submit = async () => {
    const result = scoreSuitability(answers);
    await onSubmit({ answers, verdict: result });
    setVerdict(result);
  };

  if (verdict) {
    const copy = SUITABILITY_VERDICTS[verdict];
    const flagged = flaggedItems(answers);

    return (
      <div className="max-w-xl mx-auto px-4 py-8 pb-20 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F2ECE1] text-[#6E6863] text-xs font-semibold uppercase tracking-wide">
            <Lock className="w-3.5 h-3.5" />
            Only visible to you
          </div>
          <QuickExit onExit={onExit} compact />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`rounded-3xl bg-white border-2 p-7 sm:p-9 ${
            verdict === 'poor' ? 'border-[#DFA89E]' : 'border-[#EAE2D6]'
          }`}
        >
          <h1 className="text-2xl font-serif font-semibold">{copy.title}</h1>
          <div className="mt-4 space-y-3.5">
            {copy.body.map((para, i) => (
              <p key={i} className="text-sm sm:text-base text-[#57524E] leading-relaxed">
                {para}
              </p>
            ))}
          </div>
        </motion.div>

        {flagged.length > 0 && (
          <div className="space-y-3">
            {flagged.map((item) => (
              <div key={item.id} className="p-5 rounded-2xl bg-white border border-[#EAE2D6]">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium text-[#2C2A29] leading-relaxed">{item.text}</p>
                  <span
                    className={`shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                      answers[item.id] === 'yes'
                        ? 'bg-[#F7EAE7] text-[#9E4A3E]'
                        : 'bg-[#F2ECE1] text-[#6E6863]'
                    }`}
                  >
                    {answers[item.id] === 'yes' ? 'Yes' : 'Not sure'}
                  </span>
                </div>
                <p className="mt-2.5 text-xs text-[#57524E] leading-relaxed">{item.because}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={onContinue}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white font-medium cursor-pointer disabled:opacity-60"
          >
            {verdict === 'poor' ? 'I understand — continue anyway' : 'Continue to the programme'}
            <ArrowRight className="w-4 h-4" />
          </button>
          <QuickExit onExit={onExit} />
        </div>

        {verdict === 'poor' && (
          <div className="p-5 rounded-2xl bg-white border border-[#EAE2D6] space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#5F826C]">
              Finding the Right Support
            </div>
            <ul className="text-xs text-[#57524E] space-y-1.5 list-disc pl-4 leading-relaxed">
              <li>Look for a licensed couples or family therapist (LMFT, LPC, or psychologist).</li>
              <li>Ask if they use structured, evidence-based approaches (such as EFT or Gottman Method).</li>
              <li>If one partner is hesitant, starting with an individual session for yourself is still worthwhile.</li>
            </ul>
            <p className="pt-1 text-xs text-[#6E6863] leading-relaxed">
              Continuing here is your decision to make, and nothing is withheld if you do.
            </p>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-8 pb-20">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold uppercase tracking-wide">
            <Compass className="w-3.5 h-3.5" />
            Is this the right programme?
          </div>
          <h1 className="mt-3 text-2xl font-serif font-semibold">
            Before you invest a month
          </h1>
        </div>
        <QuickExit onExit={onExit} compact />
      </div>

      <div className="p-4 rounded-2xl bg-white border border-[#EAE2D6] flex gap-3 mb-6">
        <Lock className="w-4 h-4 text-[#5F826C] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#57524E] leading-relaxed">{SUITABILITY_INTRO}</p>
      </div>

      <QuestionStepper
        items={SUITABILITY_ITEMS}
        answers={answers}
        onAnswer={(id, value) => setAnswers((prev) => ({ ...prev, [id]: value }))}
        scale={SUITABILITY_SCALE}
        onComplete={submit}
        submitLabel="See what this suggests"
        loading={loading}
      />
    </div>
  );
}
