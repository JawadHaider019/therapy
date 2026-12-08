import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Award, CalendarPlus, CheckCircle2, HeartHandshake, Lock, ShieldCheck } from 'lucide-react';
import { DIMENSION_LABELS } from '../data/assessment';

export default function FinalReportView({
  mode = 'report', // 'report' | 'maintenance'
  state,
  onBack,
  onSubmitCheckin,
  onStartNewCycle,
  loading,
}) {
  const { sharedReport, myWeeklyCheckins } = state;
  const narrative = sharedReport?.narrative ?? null;
  const measured = Boolean(sharedReport?.currentScoresMeasured);
  const [ratings, setRatings] = useState({
    respect_acceptance: null,
    emotional_security: null,
    trust_consistency: null,
    communication: null,
    connection_affection: null,
  });
  const [holistic, setHolistic] = useState({
    safe: null,
    respected: null,
    heard: null,
    willingToContinue: null,
  });
  const [privateNote, setPrivateNote] = useState('');
  const [savedBanner, setSavedBanner] = useState(false);

  const allRated = Object.values(ratings).every((v) => typeof v === 'number');
  const allHolisticAnswered = Object.values(holistic).every((v) => typeof v === 'boolean');
  const canSubmit = allRated && allHolisticAnswered;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    await onSubmitCheckin({
      label: mode === 'maintenance' ? 'Weekly Maintenance Check-in' : 'Weekly Pulse Check-in',
      dimensionRatings: ratings,
      holistic,
      privateNote,
    });
    setSavedBanner(true);
    setPrivateNote('');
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

      {mode === 'report' && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-3xl border border-[#EAE2D6] p-7 sm:p-10 shadow-xs space-y-8"
        >
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold mb-3">
              <Award className="w-3.5 h-3.5" />
              Progress, not perfection
            </div>
            <h1 className="text-2xl sm:text-3xl font-serif font-semibold">
              {narrative?.headline || 'Relationship Renewal Report'}
            </h1>
            <p className="mt-2 text-sm text-[#6E6863]">
              {measured
                ? 'Combined anonymous self-reported scores: the same questions, answered again.'
                : 'Your starting scores. Both partners need to complete a re-assessment before any comparison can be shown.'}{' '}
              These figures are descriptive self-reflections, not clinically norm-referenced benchmarks.
            </p>
          </div>

          {/* Beginning vs Current Comparison Bars */}
          {sharedReport?.beginningScores && (
            <div className="space-y-4">
              {Object.entries(DIMENSION_LABELS).map(([key, label]) => {
                const beg = sharedReport.beginningScores[key];
                const cur = measured ? (sharedReport.currentScores?.[key] ?? beg) : null;
                if (beg === null || beg === undefined) {
                  return (
                    <div
                      key={key}
                      className="p-4 rounded-2xl bg-[#FAF7F2] border border-dashed border-[#E2D9CB]"
                    >
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium">{label}</span>
                        <span className="text-xs text-[#9A938C]">Not answered</span>
                      </div>
                    </div>
                  );
                }
                return (
                  <div key={key} className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]">
                    <div className="flex items-center justify-between text-sm font-medium mb-2">
                      <span>{label}</span>
                      <span className="text-xs text-[#6E6863]">
                        {measured ? (
                          <>
                            Beginning: <strong>{beg.toFixed(1)}</strong> → Now:{' '}
                            <strong className="text-[#5F826C]">{cur.toFixed(1)}</strong>
                          </>
                        ) : (
                          <>
                            Beginning: <strong>{beg.toFixed(1)}</strong>
                            <span className="text-[#9A938C]"> · not yet re-measured</span>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="h-2 rounded-full bg-[#E6DDD0] overflow-hidden">
                        <div
                          className="h-full bg-[#B9B0A4] rounded-full"
                          style={{ width: `${(beg / 5) * 100}%` }}
                        />
                      </div>
                      {measured && (
                        <div className="h-2.5 rounded-full bg-[#E6DDD0] overflow-hidden">
                          <div
                            className="h-full bg-[#5F826C] rounded-full transition-all duration-500"
                            style={{ width: `${(cur / 5) * 100}%` }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {narrative?.narrative && (
            <div className="space-y-3">
              {narrative.narrative.split(/\n\s*\n/).map((para, i) => (
                <p key={i} className="text-sm sm:text-base text-[#57524E] leading-relaxed">
                  {para}
                </p>
              ))}
            </div>
          )}

          {narrative?.focusExplanations?.length > 0 && (
            <div className="space-y-3">
              <h3 className="font-serif text-lg font-semibold">Where to keep our attention</h3>
              {narrative.focusExplanations.map((f) => (
                <div
                  key={f.dimensionKey}
                  className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]"
                >
                  <div className="text-sm font-medium text-[#2C2A29]">{f.label}</div>
                  <p className="mt-1.5 text-sm text-[#57524E] leading-relaxed">{f.why}</p>
                  <p className="mt-2 text-sm text-[#4A4541] leading-relaxed">
                    <span className="font-semibold text-[#5F826C]">Practise: </span>
                    {f.thisWeek}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Holistic Renewal Check */}
          <div className="p-6 rounded-2xl bg-[#E8F0EB]/60 border border-[#CFE0D5]">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#456351] mb-2">
              <ShieldCheck className="w-4 h-4" />
              Beyond Numbers: Holistic Safety & Respect Check
            </div>
            <p className="text-sm text-[#3E5547]">
              A relationship is never declared renewed solely because scores increased. Both
              partners should feel safe, respected, heard, and willing to continue.
            </p>
            {sharedReport?.holisticStatus && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                {[
                  ['Feel safe', sharedReport.holisticStatus.allFeelSafe],
                  ['Feel respected', sharedReport.holisticStatus.allFeelRespected],
                  ['Feel heard', sharedReport.holisticStatus.allFeelHeard],
                  ['Willing to continue', sharedReport.holisticStatus.allWillingToContinue],
                ].map(([label, ok]) => (
                  <div
                    key={label}
                    className={`p-2.5 rounded-xl border text-center font-medium ${
                      ok
                        ? 'bg-white border-[#CFE0D5] text-[#456351]'
                        : 'bg-[#FBF4F2] border-[#EBD1CC] text-[#9E4A3E]'
                    }`}
                  >
                    {label}: {ok ? 'Yes' : 'Needs care'}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Final Recommendations */}
          <div>
            <h3 className="font-serif text-lg font-semibold mb-3">Final Recommendations</h3>
            <ul className="space-y-2">
              {(sharedReport?.finalRecommendations || []).map((rec, i) => (
                <li key={i} className="flex items-center gap-2.5 text-sm text-[#57524E]">
                  <CheckCircle2 className="w-4 h-4 text-[#5F826C] shrink-0" />
                  {rec}
                </li>
              ))}
            </ul>
            {narrative?.closingNote && (
              <p className="mt-4 text-sm text-[#57524E] italic leading-relaxed">
                {narrative.closingNote}
              </p>
            )}
          </div>
        </motion.div>
      )}

      {/* Weekly Maintenance / Pulse Check-In Form */}
      <motion.form
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-[#EAE2D6] p-7 sm:p-10 shadow-xs space-y-6"
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5F826C]">
            <HeartHandshake className="w-4 h-4" />
            Weekly Relationship Maintenance
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-[#6E6863]">
            <Lock className="w-3.5 h-3.5" /> Private ratings
          </span>
        </div>

        <h2 className="text-2xl font-serif font-semibold">
          Log Your Private Weekly Check-In
        </h2>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <p className="text-sm text-[#57524E]">
            Rate how you privately experienced each dimension this week. Once both partners log a
            check-in, your shared progress chart updates automatically.
          </p>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
              const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
              const ics = [
                'BEGIN:VCALENDAR',
                'VERSION:2.0',
                'PRODID:-//Two Hearts//Relationship Renewal//EN',
                'BEGIN:VEVENT',
                `DTSTAMP:${fmt(now)}`,
                `DTSTART:${fmt(nextWeek)}`,
                'DURATION:PT15M',
                'RRULE:FREQ=WEEKLY',
                'SUMMARY:Two Hearts Weekly Check-In',
                'DESCRIPTION:15-minute calm weekly relationship check-in.',
                'END:VEVENT',
                'END:VCALENDAR',
              ].join('\r\n');
              const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'weekly-relationship-checkin.ics';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#F2ECE1] border border-[#E2D9CB] text-xs font-medium text-[#2C2A29] transition cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-[#5F826C]" />
            Add Weekly Check-In to Calendar (.ics)
          </button>
        </div>

        {savedBanner && (
          <div className="p-3.5 rounded-xl bg-[#E8F0EB] text-[#456351] text-sm border border-[#CFE0D5]">
            Your private weekly check-in has been saved.
          </div>
        )}

        <div className="space-y-4">
          {Object.entries(DIMENSION_LABELS).map(([key, label]) => (
            <div
              key={key}
              className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <span className="text-sm font-medium">{label}</span>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => setRatings((prev) => ({ ...prev, [key]: n }))}
                    className={`w-10 h-10 rounded-xl border text-sm font-semibold transition cursor-pointer ${
                      ratings[key] === n
                        ? 'bg-[#5F826C] text-white border-[#5F826C]'
                        : 'bg-white text-[#57524E] border-[#DFD7CA]'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="p-5 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6] space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#6E6863] mb-1">
            Private Holistic Check (select Yes or No for each)
          </div>
          {[
            ['safe', 'I feel emotionally and physically safe in this relationship.'],
            ['respected', 'I feel respected as an individual.'],
            ['heard', 'I feel heard when I express my feelings.'],
            ['willingToContinue', 'I feel willing and hopeful about continuing together.'],
          ].map(([field, text]) => (
            <div
              key={field}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-white border border-[#EAE2D6]"
            >
              <span className="text-xs sm:text-sm text-[#2C2A29]">{text}</span>
              <div className="flex gap-2 shrink-0">
                {[
                  { val: true, label: 'Yes' },
                  { val: false, label: 'No' },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => setHolistic((prev) => ({ ...prev, [field]: opt.val }))}
                    className={`px-3.5 py-1.5 rounded-xl border text-xs font-medium transition cursor-pointer ${
                      holistic[field] === opt.val
                        ? opt.val
                          ? 'bg-[#5F826C] text-white border-[#5F826C]'
                          : 'bg-[#9E4A3E] text-white border-[#9E4A3E]'
                        : 'bg-[#FAF7F2] text-[#57524E] border-[#DFD7CA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">
            Private weekly note (never shared)
          </label>
          <textarea
            rows={3}
            value={privateNote}
            onChange={(e) => setPrivateNote(e.target.value)}
            placeholder="One thing you appreciated this week, or one habit you want to protect next week..."
            className="w-full p-4 rounded-xl bg-[#FAF7F2] border border-[#D9CFC0] text-sm focus:outline-none focus:ring-2 focus:ring-[#5F826C]"
          />
        </div>

        <button
          type="submit"
          disabled={!canSubmit || loading}
          className="w-full py-3.5 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white font-medium transition cursor-pointer disabled:opacity-50"
        >
          {canSubmit ? 'Save Private Weekly Check-In' : 'Complete all ratings and checks to save'}
        </button>

        {myWeeklyCheckins?.length > 0 && (
          <div className="pt-4 border-t border-[#F2ECE1] text-xs text-[#6E6863]">
            You have logged {myWeeklyCheckins.length} private weekly check-in(s).
          </div>
        )}

        {(state.myDay ?? 1) > 30 && onStartNewCycle && (
          <div className="pt-4 border-t border-[#F2ECE1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-[#57524E]">
              Want to do another focused 30-day round on your habits?
            </div>
            <button
              type="button"
              onClick={onStartNewCycle}
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#F2ECE1] border border-[#E2D9CB] text-xs font-medium text-[#2C2A29] transition cursor-pointer shrink-0"
            >
              Start Another 30-Day Cycle
            </button>
          </div>
        )}
      </motion.form>
    </div>
  );
}
