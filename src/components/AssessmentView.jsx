import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, ShieldCheck, Users, CheckCircle2 } from 'lucide-react';
import { ALL_BASELINE_ITEMS, RATING_SCALE, DIMENSION_LABELS } from '../data/assessment';
import { PROFILE_QUESTIONS, buildProfileReassurance } from '../data/profile';
import { CONSENT_POINTS } from '../data/disclaimer';
import DisclaimerBlock from './DisclaimerBlock';
import QuickExit from './QuickExit';
import QuestionStepper from './QuestionStepper';

/**
 * Private baseline assessment.
 *
 * Changes from the original: 20 items rather than 15 (five reverse-scored, to
 * blunt acquiescence bias), an explicit consent step that states what this is
 * and is not, and no safety questions — the behavioural safety screen is its
 * own separate flow so that it is never mixed in with relationship scoring.
 */
export default function AssessmentView({
  alreadySubmitted,
  partnerAssessed,
  inviteCode,
  onSubmit,
  onExit,
  loading,
}) {
  const [consented, setConsented] = useState(() => new Set());
  const [profile, setProfile] = useState({});
  const [answers, setAnswers] = useState({});
  const [stage, setStage] = useState('consent');

  const allConsented = consented.size === CONSENT_POINTS.length;

  const toggleConsent = (i) =>
    setConsented((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });

  const submit = () => {
    const payload = {};
    for (const q of ALL_BASELINE_ITEMS) {
      payload[q.id] = {
        dimension: q.dimension,
        score: answers[q.id],
        ...(q.reverse ? { reverse: true } : {}),
      };
    }
    onSubmit({ answers: payload, profile, consentedAt: new Date().toISOString() });
  };

  /* Waiting for the other partner */
  if (alreadySubmitted) {
    return (
      <div className="max-w-xl mx-auto px-6 py-16 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#E8F0EB] text-[#5F826C] mb-5">
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-serif font-semibold">Your private assessment is saved</h1>
        <p className="mt-3 text-sm text-[#57524E] leading-relaxed">
          {partnerAssessed
            ? 'Both assessments are in. Your shared baseline is being prepared.'
            : 'Your shared baseline appears once your partner has completed theirs, privately and separately. You can safely close this tab—your answers stay private until you both finish.'}
        </p>
        {!partnerAssessed && (
          <div className="mt-6 p-5 rounded-2xl bg-white border border-[#EAE2D6]">
            <div className="flex items-center justify-center gap-2 text-xs text-[#6E6863] mb-2">
              <Users className="w-3.5 h-3.5" />
              Share this code with your partner
            </div>
            <div className="text-2xl font-mono font-semibold tracking-[0.2em]">{inviteCode}</div>
          </div>
        )}
      </div>
    );
  }

  /* Consent + scope framing */
  if (stage === 'consent') {
    return (
      <div className="max-w-2xl mx-auto px-6 py-10 pb-20">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold uppercase tracking-wide">
            <ShieldCheck className="w-3.5 h-3.5" />
            Before we begin
          </div>
          <QuickExit onExit={onExit} compact />
        </div>

        <h1 className="text-2xl sm:text-3xl font-serif font-semibold">
          Three things to agree to first
        </h1>
        <p className="mt-3 text-sm text-[#57524E] leading-relaxed">
          Please read these rather than clicking through them. They change how you should read
          everything that follows.
        </p>
        <div className="mt-2 text-xs text-[#5F826C] font-medium">
          Next: 4 quick questions about you, then Pre-Day 1 Quiz (~2 min)
        </div>

        <div className="mt-6 space-y-3">
          {CONSENT_POINTS.map((point, i) => (
            <button
              key={i}
              onClick={() => toggleConsent(i)}
              className={`w-full text-left p-5 rounded-2xl border transition cursor-pointer flex items-start gap-3.5 ${
                consented.has(i)
                  ? 'bg-[#E8F0EB]/50 border-[#CFE0D5]'
                  : 'bg-white border-[#EAE2D6] hover:border-[#C9BCA8]'
              }`}
            >
              <div
                className={`w-5 h-5 rounded-md shrink-0 mt-0.5 flex items-center justify-center border-2 ${
                  consented.has(i)
                    ? 'bg-[#5F826C] border-[#5F826C] text-white'
                    : 'border-[#D9CFC0]'
                }`}
              >
                {consented.has(i) && <CheckCircle2 className="w-3.5 h-3.5" />}
              </div>
              <span className="text-sm text-[#2C2A29] leading-relaxed">{point}</span>
            </button>
          ))}
        </div>

        <div className="mt-6">
          <DisclaimerBlock defaultOpen />
        </div>

        <button
          onClick={() => setStage('about_you')}
          disabled={!allConsented}
          className="mt-6 w-full px-6 py-3.5 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white font-medium cursor-pointer disabled:opacity-50"
        >
          {allConsented ? 'Continue' : 'Confirm all three to continue'}
        </button>
      </div>
    );
  }

  /* Step 2: Get to know you (shame-free framing before the quiz) */
  if (stage === 'about_you') {
    return (
      <div className="max-w-xl mx-auto px-4 py-8 pb-20">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold uppercase tracking-wide">
              <Lock className="w-3.5 h-3.5" />
              Private · Just to understand you
            </div>
            <h1 className="mt-3 text-2xl font-serif font-semibold">
              First, a little about you
            </h1>
          </div>
          <QuickExit onExit={onExit} compact />
        </div>

        <p className="text-xs sm:text-sm text-[#57524E] leading-relaxed mb-6">
          There are no right or wrong answers here. Understanding how you naturally handle stress
          helps us frame everything gently—never to blame or make anyone feel guilty.
        </p>

        <QuestionStepper
          key="about_you"
          items={PROFILE_QUESTIONS}
          answers={profile}
          onAnswer={(id, value) => setProfile((prev) => ({ ...prev, [id]: value }))}
          onComplete={() => setStage('questions')}
          submitLabel="Start Pre-Day 1 Quiz"
        />
      </div>
    );
  }

  const reassurance = buildProfileReassurance(profile);

  /* The pre-Day-1 quiz (one question at a time) */
  return (
    <div className="max-w-xl mx-auto px-4 py-8 pb-20">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold uppercase tracking-wide">
            <Lock className="w-3.5 h-3.5" />
            Private · never shown to your partner
          </div>
          <h1 className="mt-3 text-2xl font-serif font-semibold">
            Pre-Day 1 Assessment Quiz
          </h1>
        </div>
        <QuickExit onExit={onExit} compact />
      </div>

      {reassurance ? (
        <div className="mb-5 p-4 rounded-2xl bg-[#E8F0EB]/65 border border-[#CFE0D5] text-xs sm:text-sm text-[#3E5547] leading-relaxed">
          {reassurance}
        </div>
      ) : (
        <p className="text-xs sm:text-sm text-[#57524E] leading-relaxed mb-6">
          Your answers shape your personalized 30-day plan while remaining completely private.
        </p>
      )}

      <QuestionStepper
        key="questions"
        items={ALL_BASELINE_ITEMS}
        answers={answers}
        onAnswer={(id, value) => setAnswers((prev) => ({ ...prev, [id]: value }))}
        scale={RATING_SCALE}
        getCategoryLabel={(q) => DIMENSION_LABELS[q.dimension]}
        onComplete={submit}
        submitLabel="Create Our 30-Day Plan"
        loading={loading}
      />
    </div>
  );
}
