import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';

/**
 * Renders a list of questions strictly one at a time inside a calm card.
 * Clicking an option highlights it and smoothly advances to the next item.
 */
/**
 * Sentinel for "I would rather not answer this one".
 *
 * It counts as answered, so it does not block the screen, and scoreScreen()
 * ignores it because it is not a finite number — a declined item cannot raise
 * or lower a safety level. Declining is not the same as answering "never".
 */
export const DECLINED = 'declined';

export default function QuestionStepper({
  items,
  answers,
  onAnswer,
  scale,
  getCategoryLabel,
  onComplete,
  submitLabel = 'Finish & Continue',
  loading = false,
  plain = false,
  allowDecline = false,
  declineLabel = 'Prefer not to answer',
}) {
  const [index, setIndex] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const isAnswered = (val) => val !== undefined && val !== null;
  const isDeclined = (val) => val === DECLINED;
  const total = items.length;
  const current = items[index];
  const isLast = index === total - 1;
  const selectedValue = answers[current?.id];
  const allAnswered = items.every((item) => isAnswered(answers[item.id]));

  if (!current) return null;

  const handleSelect = (value) => {
    onAnswer(current.id, value);
    if (!isLast) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setIndex((i) => Math.min(total - 1, i + 1));
      }, 180);
    }
  };

  return (
    <div className="space-y-5">
      {/* Progress Header */}
      <div>
        <div className="flex items-center justify-between text-xs text-[#6E6863] mb-2">
          <span>
            Question <strong className="text-[#2C2A29]">{index + 1}</strong> of {total}
          </span>
          <span>{Math.round(((index + 1) / total) * 100)}%</span>
        </div>
        <div className="h-1.5 rounded-full bg-[#EFE8DC] overflow-hidden">
          <div
            className="h-full bg-[#5F826C] transition-all duration-300"
            style={{ width: `${((index + 1) / total) * 100}%` }}
          />
        </div>
      </div>

      {/* Single Question Card */}
      <div className="min-h-[270px]">
        <AnimatePresence mode="wait">
          <motion.div
            key={current.id}
            initial={plain ? { opacity: 0 } : { opacity: 0, x: 18 }}
            animate={plain ? { opacity: 1 } : { opacity: 1, x: 0 }}
            exit={plain ? { opacity: 0 } : { opacity: 0, x: -18 }}
            transition={{ duration: 0.2 }}
            className="bg-white rounded-[2rem] border border-[#EAE2D6] p-6 sm:p-8 shadow-xs"
          >
            {getCategoryLabel && (
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#5F826C] mb-3">
                {getCategoryLabel(current)}
              </div>
            )}

            <p className="text-base sm:text-lg font-medium text-[#2C2A29] leading-relaxed">
              {current.text}
            </p>

            <div className="mt-6 space-y-2.5">
              {(current.options || scale).map((opt) => {
                const selected = selectedValue === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleSelect(opt.value)}
                    className={`w-full px-4 py-3.5 rounded-2xl border text-left text-sm font-medium transition flex items-center justify-between cursor-pointer ${
                      selected
                        ? 'bg-[#5F826C] text-white border-[#5F826C] shadow-xs'
                        : 'bg-[#FAF7F2] text-[#2C2A29] border-[#E5DDD0] hover:border-[#C9BCA8]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {allowDecline && (
              <button
                type="button"
                onClick={() => handleSelect(DECLINED)}
                className={`mt-4 text-xs underline underline-offset-2 cursor-pointer ${
                  isDeclined(selectedValue) ? 'text-[#2C2A29] font-medium' : 'text-[#6E6863]'
                }`}
              >
                {isDeclined(selectedValue) ? `${declineLabel} — selected` : declineLabel}
              </button>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Stepper Controls */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-medium text-[#6E6863] hover:bg-white border border-transparent hover:border-[#EAE2D6] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </button>

        {!isLast ? (
          <button
            type="button"
            onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
            disabled={!isAnswered(selectedValue)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#2C2A29] hover:bg-black text-white text-xs font-medium transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
          >
            Next
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onComplete}
            disabled={!allAnswered || loading}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white text-sm font-medium transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-4 h-4" />
            {submitLabel}
          </button>
        )}
      </div>
    </div>
  );
}
