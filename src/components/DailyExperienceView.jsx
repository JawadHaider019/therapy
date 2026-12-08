import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  BookOpen,
  Compass,
  CheckSquare,
  MessageCircleQuestion,
  CheckCircle2,
  Volume2,
  Square,
} from 'lucide-react';
import { CURRICULUM_DAYS } from '../data/curriculum';

const STEPS = [
  { id: 1, label: 'Daily Lesson', icon: BookOpen },
  { id: 2, label: 'Today’s Advice', icon: Compass },
  { id: 3, label: 'Today’s Task', icon: CheckSquare },
  { id: 4, label: 'Daily Question', icon: MessageCircleQuestion },
  { id: 5, label: 'Private Review', icon: Lock },
];

export default function DailyExperienceView({
  dayNumber,
  existingReview,
  supportMode = false,
  ldrMode = false,
  onBack,
  onSubmitReview,
  loading,
}) {
  const dayData = CURRICULUM_DAYS.find((d) => d.day === dayNumber);
  const [step, setStep] = useState(1);
  const [dailyAnswer, setDailyAnswer] = useState(existingReview?.dailyAnswer || '');
  const [practised, setPractised] = useState(existingReview?.practised || null);
  const [usefulness, setUsefulness] = useState(existingReview?.usefulness ?? null);
  const [privateReflection, setPrivateReflection] = useState(
    existingReview?.privateReflection || ''
  );
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (!dayData) return null;

  const toggleSpeak = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const text = `Day ${dayData.day}, ${dayData.title}. ${dayData.understanding}. Think about this: ${dayData.thinkAboutThis}. Today's advice: ${dayData.advice}. Today's task: ${dayData.task}`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.94;
    utter.onend = () => setSpeaking(false);
    utter.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setSpeaking(true);
  };

  const canSubmit = Boolean(practised) && typeof usefulness === 'number';

  const handleSave = (e) => {
    e.preventDefault();
    onSubmitReview(dayNumber, {
      dailyAnswer,
      practised,
      usefulness,
      privateReflection,
    });
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-6 pb-20">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-[#6E6863] hover:text-[#2C2A29] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Roadmap
      </button>

      <div className="bg-white rounded-3xl border border-[#EAE2D6] p-7 sm:p-10 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5F826C]">
            Stage {dayData.stage} · {dayData.stageName}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-[#6E6863]">
            <Lock className="w-3.5 h-3.5 text-[#5F826C]" />
            Reflections saved privately
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl sm:text-3xl font-serif font-semibold">
            Day {String(dayData.day).padStart(2, '0')} — {dayData.title}
          </h1>
          {typeof window !== 'undefined' && 'speechSynthesis' in window && (
            <button
              type="button"
              onClick={toggleSpeak}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#F2ECE1] border border-[#E2D9CB] text-xs font-medium text-[#2C2A29] transition cursor-pointer"
            >
              {speaking ? (
                <>
                  <Square className="w-3.5 h-3.5 text-[#9E4A3E]" />
                  Stop Audio
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#5F826C]" />
                  Listen
                </>
              )}
            </button>
          )}
        </div>

        {/* 5-Step Progress Pills */}
        <div className="mt-6 grid grid-cols-5 gap-2">
          {STEPS.map((s) => {
            const Icon = s.icon;
            const active = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                  active
                    ? 'bg-[#5F826C] text-white border-[#5F826C]'
                    : done
                      ? 'bg-[#E8F0EB] text-[#456351] border-[#CFE0D5]'
                      : 'bg-[#FAF7F2] text-[#6E6863] border-[#EAE2D6]'
                }`}
              >
                <Icon className="w-4 h-4 mx-auto" />
                <div className="text-[11px] font-medium mt-1 hidden sm:block">{s.label}</div>
              </button>
            );
          })}
        </div>

        {/* Step Content */}
        <div className="mt-8 min-h-[260px]">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="space-y-6"
              >
                <div className="p-6 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#5F826C]">
                    Today’s Understanding
                  </span>
                  <p className="mt-2 text-base sm:text-lg text-[#2C2A29] leading-relaxed">
                    {dayData.understanding}
                  </p>
                </div>

                <div className="p-6 rounded-2xl bg-[#F7EAE7]/60 border border-[#EBD1CC]">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#9E4A3E]">
                    Think About This
                  </span>
                  <p className="mt-2 text-base font-serif italic text-[#2C2A29]">
                    “{dayData.thinkAboutThis}”
                  </p>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="p-7 rounded-2xl bg-[#E8F0EB]/65 border border-[#CFE0D5]"
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-[#456351]">
                  Today’s Advice
                </span>
                {supportMode ? (
                  <p className="mt-3 text-sm sm:text-base text-[#3E5547] leading-relaxed">
                    Today’s advice is held back on your private page. The daily advice assumes both
                    people are safe with each other, and following it when you are not can put you
                    at more risk rather than less. The reading above is still yours to think about.
                  </p>
                ) : (
                  <p className="mt-3 text-base sm:text-lg text-[#2C2A29] leading-relaxed">
                    {dayData.advice}
                  </p>
                )}
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="step3"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="p-7 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]"
              >
                <span className="text-xs font-semibold uppercase tracking-wider text-[#5F826C]">
                  Today’s Independent Task
                </span>
                {supportMode ? (
                  <>
                    <p className="mt-3 text-sm sm:text-base text-[#2C2A29] leading-relaxed">
                      No task today. The daily tasks ask you to offer warmth, assume good
                      intentions and let small things pass — reasonable advice between two people
                      who are safe with each other, and the wrong advice for anyone who is afraid
                      of their partner.
                    </p>
                    <p className="mt-4 text-xs text-[#6E6863]">
                      Nothing is being withheld as a judgement about you, and your partner has not
                      been told anything.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-3 text-base sm:text-lg text-[#2C2A29] leading-relaxed">
                      {dayData.task}
                    </p>
                    <p className="mt-4 text-xs text-[#6E6863]">
                      Focus on your own habits today—not on monitoring your partner’s response.
                    </p>
                    {ldrMode && (
                      <div className="mt-4 p-3.5 rounded-xl bg-[#E8F0EB]/70 border border-[#CFE0D5] text-xs text-[#3E5547] leading-relaxed">
                        <strong>Long-distance adaptation:</strong> Practice this via a calm voice
                        note, a dedicated video call with other apps closed, or an asynchronous
                        check-in that respects both time zones.
                      </div>
                    )}
                  </>
                )}
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="step4"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                className="p-7 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#5F826C]">
                    Smaller Daily Check-In
                  </span>
                  <span className="text-xs text-[#6E6863] inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Private
                  </span>
                </div>
                <p className="text-base font-medium text-[#2C2A29] mb-4">
                  {dayData.dailyQuestion}
                </p>
                <textarea
                  rows={4}
                  value={dailyAnswer}
                  onChange={(e) => setDailyAnswer(e.target.value)}
                  placeholder="Write your honest thoughts privately (never shared with your partner)..."
                  className="w-full p-4 rounded-xl bg-white border border-[#D9CFC0] text-sm focus:outline-none focus:ring-2 focus:ring-[#5F826C]"
                />
              </motion.div>
            )}

            {step === 5 && (
              <motion.form
                key="step5"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                onSubmit={handleSave}
                className="space-y-6"
              >
                <div className="p-4 rounded-2xl bg-[#E8F0EB] border border-[#CFE0D5] flex items-center gap-3 text-xs text-[#3E5547]">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Saved strictly to your private space. Your partner only sees that you
                    completed today so the next day can unlock together.
                  </span>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">
                    Did you practise today’s lesson?
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { value: 'yes', label: 'Yes' },
                      { value: 'partially', label: 'Partially' },
                      { value: 'not_yet', label: 'Not yet' },
                    ].map((opt) => (
                      <button
                        type="button"
                        key={opt.value}
                        onClick={() => setPractised(opt.value)}
                        className={`py-2.5 rounded-xl border text-sm font-medium transition cursor-pointer ${
                          practised === opt.value
                            ? 'bg-[#5F826C] text-white border-[#5F826C]'
                            : 'bg-[#FAF7F2] text-[#57524E] border-[#DFD7CA]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">
                    How useful was today’s lesson? {usefulness ? `(${usefulness}/5)` : ''}
                  </label>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        type="button"
                        key={n}
                        onClick={() => setUsefulness(n)}
                        className={`py-2.5 rounded-xl border text-sm font-semibold transition cursor-pointer ${
                          usefulness === n
                            ? 'bg-[#2C2A29] text-white border-[#2C2A29]'
                            : 'bg-[#FAF7F2] text-[#57524E] border-[#DFD7CA]'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2">
                    Your private reflection
                  </label>
                  <textarea
                    rows={3}
                    value={privateReflection}
                    onChange={(e) => setPrivateReflection(e.target.value)}
                    placeholder="What did you notice about yourself today? (Private only)"
                    className="w-full p-4 rounded-xl bg-[#FAF7F2] border border-[#D9CFC0] text-sm focus:outline-none focus:ring-2 focus:ring-[#5F826C]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit || loading}
                  className="w-full py-3.5 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white font-medium inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  {!canSubmit
                    ? 'Select practice status and rating to save'
                    : existingReview
                      ? 'Update My Private Review'
                      : 'Complete Day Privately'}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        {/* Navigation Footer */}
        <div className="mt-8 pt-5 border-t border-[#F2ECE1] flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="px-4 py-2 rounded-xl text-sm text-[#6E6863] hover:bg-[#FAF7F2] disabled:opacity-40 cursor-pointer"
          >
            Previous Step
          </button>

          {step < 5 && (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2C2A29] hover:bg-black text-white text-sm font-medium transition cursor-pointer"
            >
              Next Step
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
