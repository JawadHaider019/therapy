import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Users, Clock, AlertTriangle, CheckCircle2, Hand } from 'lucide-react';
import { UNIVERSAL_RULES, PAUSE_SCRIPT } from '../data/conversations';

/**
 * A scripted joint conversation — the only part of the programme both partners
 * do together, out loud, at the same time.
 *
 * The rules are shown before the steps and cannot be collapsed away. An
 * unstructured "let's finally talk about this" is how couples re-injure each
 * other; the turn-taking is what makes this safe to attempt unsupervised.
 */
export default function ConversationView({
  conversation,
  existingLog,
  onBack,
  onPauseInstead,
  onComplete,
  loading,
}) {
  const [calmConfirmed, setCalmConfirmed] = useState(Boolean(existingLog));
  const [done, setDone] = useState(() => new Set());
  const [howItWent, setHowItWent] = useState(existingLog?.howItWent || '');
  const [privateNote, setPrivateNote] = useState('');
  const [saved, setSaved] = useState(false);

  if (!conversation) return null;

  const toggle = (i) =>
    setDone((prev) => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });

  const allSteps = done.size === conversation.steps.length;

  const submit = async (e) => {
    e.preventDefault();
    await onComplete(conversation.id, { howItWent, privateNote });
    setPrivateNote('');
    setSaved(true);
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-6 pb-20 space-y-6">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-[#6E6863] hover:text-[#2C2A29] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Dashboard
      </button>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white rounded-3xl border border-[#EAE2D6] p-6 sm:p-8 shadow-xs"
      >
        {!calmConfirmed && (
          <div className="mb-6 p-4 rounded-2xl bg-[#E8F0EB]/70 border border-[#CFE0D5]">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#456351] mb-1">
              Quick Check Before You Start
            </div>
            <p className="text-xs sm:text-sm text-[#2C2A29] leading-relaxed">
              Are both of you calm enough right now to listen without defending? If either of you
              is flooded or mid-argument, pause first and use the de-escalation guide instead.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCalmConfirmed(true)}
                className="px-4 py-2 rounded-xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white text-xs font-medium transition cursor-pointer"
              >
                Yes, we are calm — show the script
              </button>
              {onPauseInstead && (
                <button
                  type="button"
                  onClick={onPauseInstead}
                  className="px-4 py-2 rounded-xl bg-white border border-[#CFE0D5] text-[#456351] hover:bg-[#F2ECE1] text-xs font-medium transition cursor-pointer"
                >
                  Not calm right now — open Pause Guide
                </button>
              )}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2.5 mb-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold">
            <Users className="w-3.5 h-3.5" />
            Together · out loud
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F2ECE1] text-[#6E6863] text-xs font-medium">
            <Clock className="w-3.5 h-3.5" />
            About {conversation.minutes} minutes
          </span>
        </div>

        <h1 className="text-2xl sm:text-3xl font-serif font-semibold">{conversation.title}</h1>
        <p className="mt-3 text-sm sm:text-base text-[#57524E] leading-relaxed">
          {conversation.purpose}
        </p>

        <div className="mt-5 p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#6E6863] mb-1.5">
            Before you start
          </div>
          <p className="text-sm text-[#57524E] leading-relaxed">{conversation.beforeYouStart}</p>
        </div>
      </motion.div>

      {/* Rules — always visible, never collapsible */}
      <div className="bg-[#E8F0EB]/60 rounded-3xl border border-[#CFE0D5] p-7">
        <h2 className="font-serif text-lg font-semibold text-[#2C2A29] mb-3">
          Read these out loud first
        </h2>
        <ul className="space-y-2.5">
          {UNIVERSAL_RULES.map((r, i) => (
            <li key={i} className="flex gap-3 text-sm text-[#3E5547] leading-relaxed">
              <span className="font-semibold text-[#5F826C] shrink-0">{i + 1}.</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="mt-4 p-3.5 rounded-2xl bg-white border border-[#CFE0D5] flex gap-3">
          <Hand className="w-4 h-4 text-[#5F826C] shrink-0 mt-0.5" />
          <p className="text-xs text-[#3E5547] leading-relaxed">
            <span className="font-semibold">To call a pause: </span>
            {PAUSE_SCRIPT}
          </p>
        </div>
      </div>

      {/* Steps */}
      <div className="space-y-3">
        {conversation.steps.map((step, i) => (
          <button
            key={i}
            onClick={() => toggle(i)}
            className={`w-full text-left p-5 rounded-2xl border transition cursor-pointer ${
              done.has(i)
                ? 'bg-[#E8F0EB]/50 border-[#CFE0D5]'
                : 'bg-white border-[#EAE2D6] hover:border-[#C9BCA8]'
            }`}
          >
            <div className="flex items-start gap-3.5">
              <div
                className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-xs font-bold ${
                  done.has(i) ? 'bg-[#5F826C] text-white' : 'bg-[#F2ECE1] text-[#6E6863]'
                }`}
              >
                {done.has(i) ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#9E4A3E]">
                    {step.who === 'both'
                      ? 'Both of you'
                      : step.who === 'speaker'
                        ? 'Speaker'
                        : 'Listener'}
                  </span>
                  <span className="text-xs text-[#6E6863]">· {step.minutes} min</span>
                </div>
                <p className="text-sm text-[#2C2A29] leading-relaxed">{step.instruction}</p>
              </div>
            </div>
          </button>
        ))}
      </div>

      {/* What not to do */}
      <div className="rounded-3xl bg-[#FBF4F2] border border-[#EBD1CC] p-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9E4A3E] mb-3">
          <AlertTriangle className="w-4 h-4" />
          What will derail this
        </div>
        <ul className="space-y-2">
          {conversation.dontDoThis.map((d, i) => (
            <li key={i} className="text-sm text-[#6B3A32] leading-relaxed flex gap-2.5">
              <span className="text-[#C4766A]">·</span>
              {d}
            </li>
          ))}
        </ul>
      </div>

      {/* Private log */}
      <form
        onSubmit={submit}
        className="bg-white rounded-3xl border border-[#EAE2D6] p-7 space-y-4"
      >
        <h2 className="font-serif text-lg font-semibold">Afterwards — private to you</h2>
        {saved && (
          <div className="p-3.5 rounded-xl bg-[#E8F0EB] text-[#456351] text-sm border border-[#CFE0D5]">
            Saved. Your partner does not see this.
          </div>
        )}
        <div>
          <label className="text-sm text-[#57524E]">How did it go?</label>
          <div className="mt-2 flex flex-wrap gap-2">
            {['Better than expected', 'Hard but worth it', 'We had to stop early', 'It went badly'].map(
              (opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setHowItWent(opt)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                    howItWent === opt
                      ? 'bg-[#5F826C] text-white border-[#5F826C]'
                      : 'bg-[#FAF7F2] text-[#57524E] border-[#E2D9CB] hover:border-[#C9BCA8]'
                  }`}
                >
                  {opt}
                </button>
              )
            )}
          </div>
        </div>
        <textarea
          value={privateNote}
          onChange={(e) => setPrivateNote(e.target.value)}
          rows={3}
          placeholder="Anything you want to remember from it (private)"
          className="w-full px-4 py-3 rounded-2xl bg-[#FAF7F2] border border-[#E2D9CB] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#5F826C]"
        />
        <button
          type="submit"
          disabled={loading || !howItWent}
          className="px-6 py-3 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
        >
          Save my private note
        </button>
        {!allSteps && (
          <p className="text-xs text-[#6E6863]">
            You can save this whether or not you got through every step.
          </p>
        )}
      </form>
    </div>
  );
}
