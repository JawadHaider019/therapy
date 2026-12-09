import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  LifeBuoy,
  Users as UsersIcon,
  ShieldAlert,
  Heart,
  Lock,
  CheckCircle2,
  ArrowRight,
  Calendar,
  Award,
  Sparkles,
  BookOpen,
  Trash2,
  KeyRound,
  Copy,
} from 'lucide-react';
import { CURRICULUM_DAYS, STAGES } from '../data/curriculum';
import { DIMENSION_LABELS } from '../data/assessment';
import { conversationForStage } from '../data/conversations';
import { SAFETY_LEVELS } from '../data/safety';
import { buildProfileReassurance } from '../data/profile';
import DisclaimerBlock from './DisclaimerBlock';

/** "in about 3 hours" / "tomorrow morning", kept vague rather than a countdown. */
function formatWhen(date) {
  const hours = Math.max(0, (date.getTime() - Date.now()) / 3600000);
  if (hours < 1) return 'in under an hour';
  if (hours < 2) return 'in about an hour';
  if (hours < 12) return `in about ${Math.round(hours)} hours`;
  return date.toLocaleString(undefined, { weekday: 'long', hour: 'numeric' });
}

export default function DashboardView({
  state,
  activeTab = 'today',
  currentStage = 1,
  onOpenDay,
  onOpenConversation,
  onOpenRepair,
  onOpenSupport,
  onOpenReport,
  onOpenMaintenance,
  onDeleteMyData,
  onRevealRecoveryCode,
  onRotateRecoveryCode,
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  // Held in component state only, for as long as the user is looking at it.
  const [recoveryKey, setRecoveryKey] = useState(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveryError, setRecoveryError] = useState('');

  const askForRecoveryCode = async (rotate) => {
    setRecoveryBusy(true);
    setRecoveryError('');
    try {
      const fn = rotate ? onRotateRecoveryCode : onRevealRecoveryCode;
      const res = await fn?.();
      setRecoveryKey(res?.recoveryCode ?? null);
    } catch (err) {
      setRecoveryError(err.message || 'Could not load your recovery code.');
    } finally {
      setRecoveryBusy(false);
    }
  };
  const [copiedInvite, setCopiedInvite] = useState(false);
  const { sharedReport, myDay, myDailyReviews, inSyncWithPartner, mySafety } = state;

  /**
   * The next day is not open yet. The server enforces this; the UI says so
   * ahead of time rather than letting someone write a reflection and then
   * refusing it on submit.
   */
  const nextDayAt = state.nextDayAvailableAt ? new Date(state.nextDayAvailableAt) : null;
  const nextDayLocked = Boolean(nextDayAt && nextDayAt.getTime() > Date.now());
  const narrative = sharedReport?.narrative ?? null;
  const activeDayNumber = Math.min(myDay ?? 1, 30);
  const activeDay = CURRICULUM_DAYS.find((d) => d.day === activeDayNumber);
  const myCompletedCurrent = Boolean(myDailyReviews?.[activeDayNumber]);

  /**
   * The most recent day BOTH partners have completed. One card, for the newest
   * shared day, rather than a stack of every day's card — the whole set is
   * available on the Journey tab.
   */
  const mutualAdviceDays = Object.keys(sharedReport?.dailyMutualAdvice || {})
    .map(Number)
    .filter((d) => Number.isInteger(d))
    .sort((a, b) => b - a);
  const latestMutualAdvice = mutualAdviceDays.length
    ? sharedReport.dailyMutualAdvice[mutualAdviceDays[0]]
    : null;
  /** I have finished a day my partner has not, so its card is still pending. */
  const awaitingMutualAdvice =
    latestMutualAdvice != null && mutualAdviceDays[0] < (myDay ?? 1) - 1;
  const programComplete = (myDay ?? 1) > 30;
  const measured = Boolean(sharedReport?.currentScoresMeasured);
  const stageConversation = conversationForStage(currentStage);
  const conversationDone = Boolean(
    stageConversation && state.myConversationLogs?.[stageConversation.id]
  );
  const completedDaysCount = Object.keys(myDailyReviews || {}).length;
  const priorityStages = new Set(sharedReport?.customPlan?.priorityStageIds || []);
  const latestReviewTime = Object.values(myDailyReviews || {})
    .map((r) => (r?.submittedAt ? Date.parse(r.submittedAt) : 0))
    .reduce((max, t) => Math.max(max, t), 0);
  const daysSinceLastReview =
    latestReviewTime > 0 ? Math.floor((Date.now() - latestReviewTime) / (1000 * 60 * 60 * 24)) : 0;
  const showWelcomeBack = !programComplete && completedDaysCount > 0 && daysSinceLastReview >= 3;

  const profileNote = buildProfileReassurance(state.myProfile);

  return (
    <div className="max-w-xl mx-auto px-4 pt-5 pb-28 space-y-4">
      {showWelcomeBack && (
        <div className="rounded-2xl bg-[#E8F0EB]/70 border border-[#CFE0D5] px-4 py-3 text-xs text-[#3E5547]">
          Welcome back — pick up right where you left off. Missing a few days never erases your
          progress.
        </div>
      )}
      {/* Daily Progress Tracker */}
      <div className="bg-white rounded-2xl border border-[#EAE2D6] px-4 py-3.5 shadow-xs">
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="font-medium text-[#2C2A29]">
            Daily Progress · <strong>{completedDaysCount}</strong> of 30 days
          </span>
          <span className="text-[#5F826C] font-semibold">
            {Math.round((completedDaysCount / 30) * 100)}%
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-[#EFE8DC] overflow-hidden">
          <div
            className="h-full bg-[#5F826C] rounded-full transition-all duration-500"
            style={{ width: `${Math.min(100, (completedDaysCount / 30) * 100)}%` }}
          />
        </div>
      </div>
      {/* Private support banner — visible only to the partner whose own screen triggered it */}
      {mySafety?.level && mySafety.level !== SAFETY_LEVELS.NONE && (
        <button
          onClick={onOpenSupport}
          className="w-full text-left rounded-2xl bg-white border border-[#EBD1CC] p-3.5 flex items-center gap-3 cursor-pointer hover:border-[#C9A8A1] transition"
        >
          <ShieldAlert className="w-4 h-4 text-[#9E4A3E] shrink-0" />
          <span className="text-xs sm:text-sm text-[#57524E]">
            Your private support page and local resources
          </span>
          <Lock className="w-3.5 h-3.5 text-[#9A938C] ml-auto shrink-0" />
        </button>
      )}

      {/* TAB 1: TODAY — Calm Daily Therapy Session */}
      {activeTab === 'today' && (
        <motion.div
          key="today"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {!sharedReport?.ready && (
            <div className="rounded-2xl bg-[#FAF7F2] border border-[#E2D9CB] p-4 space-y-2.5">
              <div className="text-xs text-[#57524E] leading-relaxed">
                Share invite code <strong className="font-mono text-[#2C2A29]">{state.inviteCode}</strong> (or
                send the invite link below) to your partner when they’re ready. You can start Day 1
                and use all tools right away.
              </div>
              <button
                type="button"
                onClick={() => {
                  const inviteLink = `${window.location.origin}/?join=${encodeURIComponent(state.inviteCode)}`;
                  navigator.clipboard?.writeText(inviteLink);
                  setCopiedInvite(true);
                  setTimeout(() => setCopiedInvite(false), 2500);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F2ECE1] border border-[#E2D9CB] text-xs font-medium text-[#2C2A29] transition cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-[#5F826C]" />
                {copiedInvite ? 'Partner Invite Link Copied' : 'Copy Partner Invite Link'}
              </button>
            </div>
          )}
          {profileNote && activeDayNumber <= 3 && (
            <div className="rounded-2xl bg-[#E8F0EB]/60 border border-[#CFE0D5] px-4 py-3 text-xs text-[#3E5547] leading-relaxed">
              {profileNote}
            </div>
          )}

          {latestMutualAdvice && (
            <div className="rounded-3xl bg-[#F7EAE7]/70 border border-[#EBD1CC] p-5 shadow-xs">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#9E4A3E] mb-1.5">
                <Heart className="w-3.5 h-3.5" />
                {latestMutualAdvice.headline} (Both Partners)
              </div>
              <p className="text-xs sm:text-sm text-[#2C2A29] leading-relaxed">
                {latestMutualAdvice.advice}
              </p>
              {awaitingMutualAdvice && (
                <p className="mt-2.5 text-[11px] text-[#6E6863] leading-relaxed">
                  The card for your most recent day appears once you have both completed it.
                </p>
              )}
            </div>
          )}

          {/* Personalized 30-Day Plan Reveal (before Day 1 is completed) */}
          {activeDayNumber === 1 && !myCompletedCurrent && sharedReport?.customPlan && (
            <div className="rounded-3xl bg-[#E8F0EB]/70 border border-[#CFE0D5] p-5 shadow-xs">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#456351] mb-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Your Personalized 30-Day Plan is Ready
              </div>
              <p className="text-xs sm:text-sm text-[#2C2A29] leading-relaxed">
                {sharedReport.customPlan.summary}
              </p>
            </div>
          )}
          {/* Main Daily Session Card */}
          <div className="bg-white rounded-[2rem] border border-[#EAE2D6] p-6 sm:p-7 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-4">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E8F0EB] text-[#456351] text-xs font-semibold">
                <Calendar className="w-3.5 h-3.5" />
                {programComplete
                  ? '30 Days Completed'
                  : `Day ${String(activeDayNumber).padStart(2, '0')} of 30`}
              </span>
              <span className="text-xs text-[#6E6863]">
                {programComplete ? 'Maintenance' : activeDay?.stageName}
              </span>
            </div>

            {programComplete ? (
              <>
                <h2 className="text-2xl font-serif font-semibold leading-snug">
                  Your 30-Day Renewal is Complete 🤍
                </h2>
                <p className="mt-2.5 text-sm text-[#57524E] leading-relaxed">
                  Review your Beginning vs. Day 30 report or continue with weekly maintenance
                  check-ins to protect your habits.
                </p>
                <div className="mt-6 flex flex-col gap-2.5">
                  <button
                    onClick={onOpenReport}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white text-sm font-medium transition cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    View Final Report
                  </button>
                  <button
                    onClick={onOpenMaintenance}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#FAF7F2] hover:bg-[#F2ECE1] border border-[#E2D9CB] text-[#2C2A29] text-sm font-medium transition cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-[#5F826C]" />
                    Weekly Maintenance Check-in
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-serif font-semibold leading-snug">
                  {activeDay?.title}
                </h2>
                <p className="mt-2.5 text-sm text-[#57524E] leading-relaxed">
                  {activeDay?.understanding}
                </p>

                <div className="mt-5 p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9E4A3E] mb-1">
                    Reflect quietly
                  </div>
                  <p className="text-xs sm:text-sm font-serif italic text-[#2C2A29]">
                    “{activeDay?.thinkAboutThis}”
                  </p>
                </div>

                {myCompletedCurrent && (
                  <div className="mt-4 flex items-center gap-2 text-xs text-[#5F826C] font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {inSyncWithPartner
                      ? 'Today is complete. You and your partner are in step.'
                      : 'Today is complete. Continue whenever you feel ready.'}
                  </div>
                )}

                <button
                  onClick={() => onOpenDay(activeDayNumber)}
                  disabled={nextDayLocked && !myCompletedCurrent}
                  className="mt-6 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white text-sm font-medium transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-[#5F826C]"
                >
                  <BookOpen className="w-4 h-4" />
                  {myCompletedCurrent
                    ? `Review Day ${activeDayNumber}`
                    : nextDayLocked
                      ? `Day ${activeDayNumber} opens ${formatWhen(nextDayAt)}`
                      : `Begin Day ${activeDayNumber} Session`}
                  {!nextDayLocked && <ArrowRight className="w-4 h-4" />}
                </button>

                {nextDayLocked && !myCompletedCurrent && (
                  <p className="mt-2.5 text-[11px] text-[#6E6863] leading-relaxed text-center">
                    One day at a time, on purpose — the gap between the days is where the
                    practice happens. Nothing is lost by waiting.
                  </p>
                )}
              </>
            )}
          </div>

          {/* Together Conversation Card */}
          {stageConversation && (
            <button
              onClick={() => onOpenConversation(currentStage)}
              className="w-full text-left bg-white rounded-3xl border border-[#EAE2D6] p-5 hover:border-[#C9BCA8] transition cursor-pointer flex items-center justify-between gap-4"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#456351] mb-1">
                  <UsersIcon className="w-3.5 h-3.5" />
                  Together · Stage {currentStage}
                </div>
                <div className="font-serif text-base font-semibold text-[#2C2A29]">
                  {stageConversation.title}
                </div>
                <div className="mt-0.5 text-xs text-[#6E6863]">
                  {stageConversation.minutes}-minute guided conversation ·{' '}
                  <span className="text-[#5F826C] font-medium">
                    {conversationDone ? 'Completed' : 'Open script'}
                  </span>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[#9A938C] shrink-0" />
            </button>
          )}

          {/* Gentle Hard-Day / De-escalation Card */}
          <button
            onClick={onOpenRepair}
            className="w-full text-left bg-[#FBF7F4] rounded-3xl border border-[#EAE2D6] p-5 hover:border-[#D9C7BE] transition cursor-pointer flex items-center justify-between gap-4"
          >
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9E4A3E] mb-1">
                <LifeBuoy className="w-3.5 h-3.5" />
                Need a breath?
              </div>
              <div className="font-serif text-base font-semibold text-[#2C2A29]">
                Today went badly
              </div>
              <div className="mt-0.5 text-xs text-[#6E6863]">
                De-escalate calmly, repair, or pause without losing your place.
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9A938C] shrink-0" />
          </button>
        </motion.div>
      )}

      {/* TAB 2: JOURNEY — Clean Vertical 6-Stage Timeline */}
      {activeTab === 'journey' && (
        <motion.div
          key="journey"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          <div className="px-1">
            <h2 className="font-serif text-2xl font-semibold">Your 30-Day Journey</h2>
            <p className="text-xs text-[#6E6863] mt-1">
              Move one calm step at a time across six stages.
            </p>
          </div>

          {STAGES.map((stage) => {
            const stageDays = CURRICULUM_DAYS.filter((d) => d.stage === stage.id);
            const currentDay = myDay ?? 1;
            const stageDoneCount = stageDays.filter((d) => Boolean(myDailyReviews?.[d.day])).length;
            const isPriority = priorityStages.has(stage.id);
            return (
              <div
                key={stage.id}
                className="bg-white rounded-3xl border border-[#EAE2D6] p-5 shadow-xs"
              >
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5F826C]">
                        {stage.days}
                      </span>
                      {isPriority && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F7EAE7] text-[#9E4A3E]">
                          Core Focus
                        </span>
                      )}
                    </div>
                    <h3 className="font-serif text-lg font-semibold text-[#2C2A29]">
                      {stage.title}
                    </h3>
                  </div>
                  <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#FAF7F2] border border-[#E5DDD0] text-[#6E6863]">
                    {stageDoneCount}/{stageDays.length} days
                  </span>
                </div>

                <div className="space-y-2">
                  {stageDays.map((d) => {
                    // Days already done stay open for re-reading; the current
                    // day waits if the interval has not elapsed.
                    const isUnlocked =
                      d.day < currentDay || (d.day === currentDay && !nextDayLocked);
                    const isCompleted = d.day < currentDay || Boolean(myDailyReviews?.[d.day]);
                    const isCurrent = d.day === currentDay;

                    // Present once both partners have completed that day.
                    const mutual = sharedReport?.dailyMutualAdvice?.[d.day];

                    return (
                      <div key={d.day} className="space-y-2">
                      <button
                        disabled={!isUnlocked}
                        onClick={() => isUnlocked && onOpenDay(d.day)}
                        className={`w-full px-4 py-3 rounded-2xl border flex items-center justify-between gap-3 text-left transition ${
                          isCurrent
                            ? 'bg-[#5F826C] text-white border-[#5F826C] cursor-pointer'
                            : isUnlocked
                              ? 'bg-[#FAF7F2] text-[#2C2A29] border-[#E5DDD0] hover:bg-[#F2ECE1] cursor-pointer'
                              : 'bg-[#F8F5F0] text-[#A29B93] border-[#EDE7DD] cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-semibold shrink-0">
                            Day {String(d.day).padStart(2, '0')}
                          </span>
                          <span className="text-sm truncate">{d.title}</span>
                        </div>
                        {isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : !isUnlocked ? (
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <ArrowRight className="w-4 h-4 shrink-0" />
                        )}
                      </button>

                      {mutual && (
                        <div className="ml-3 pl-3 border-l-2 border-[#EBD1CC] py-1">
                          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9E4A3E]">
                            <Heart className="w-3 h-3" />
                            Both partners
                          </div>
                          <p className="mt-1 text-xs text-[#57524E] leading-relaxed">
                            {mutual.advice}
                          </p>
                        </div>
                      )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </motion.div>
      )}

      {/* TAB 3: INSIGHTS — Shared "We" Reflection & 5 Dimensions */}
      {activeTab === 'insights' && (
        <motion.div
          key="insights"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-4"
        >
          {!sharedReport?.ready ? (
            <div className="bg-white rounded-[2rem] border border-[#EAE2D6] p-6 text-center shadow-xs space-y-3">
              <div className="w-10 h-10 rounded-2xl bg-[#E8F0EB] text-[#456351] flex items-center justify-center mx-auto">
                <UsersIcon className="w-5 h-5" />
              </div>
              <h2 className="font-serif text-xl font-semibold">
                Waiting for your partner’s check-in
              </h2>
              <p className="text-xs sm:text-sm text-[#57524E] leading-relaxed">
                Shared Insights appear once both partners complete the pre-Day 1 quiz privately.
                Invite code: <strong className="font-mono">{state.inviteCode}</strong>
              </p>
            </div>
          ) : (
            <div className="bg-[#F7EAE7]/65 rounded-[2rem] border border-[#EBD1CC] p-6 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#9E4A3E] mb-2">
              <Heart className="w-3.5 h-3.5" />
              Shared Relationship Result
            </div>
            <h2 className="font-serif text-xl font-semibold text-[#2C2A29]">
              {narrative?.headline || 'Where our relationship needs gentle attention'}
            </h2>

            {narrative?.narrative ? (
              <div className="mt-3 space-y-2.5 text-sm text-[#57524E] leading-relaxed">
                {narrative.narrative.split(/\n\s*\n/).map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            ) : (
              sharedReport?.sharedInsights?.[0] && (
                <p className="mt-3 text-sm text-[#57524E] italic leading-relaxed">
                  “{sharedReport.sharedInsights[0]}”
                </p>
              )
            )}

            <ul className="mt-4 space-y-2">
              {narrative?.focusExplanations?.length
                ? narrative.focusExplanations.map((f) => (
                    <li
                      key={f.dimensionKey}
                      className="bg-white/85 px-4 py-3 rounded-2xl border border-[#EBD1CC]"
                    >
                      <div className="flex items-center gap-2 text-sm font-medium text-[#2C2A29]">
                        <span className="w-2 h-2 rounded-full bg-[#C4766A] shrink-0" />
                        {f.label}
                      </div>
                      <p className="mt-1 text-xs text-[#57524E] leading-relaxed">{f.why}</p>
                      <p className="mt-1 text-xs text-[#4A4541] leading-relaxed">
                        <span className="font-semibold text-[#9E4A3E]">This week: </span>
                        {f.thisWeek}
                      </p>
                    </li>
                  ))
                : (sharedReport?.focusAreas || []).map((area, i) => (
                    <li
                      key={i}
                      className="flex items-center gap-2.5 text-sm text-[#2C2A29] bg-white/85 px-4 py-2.5 rounded-2xl border border-[#EBD1CC]"
                    >
                      <span className="w-2 h-2 rounded-full bg-[#C4766A] shrink-0" />
                      {area}
                    </li>
                  ))}
            </ul>

            {narrative?.closingNote ? (
              <p className="mt-4 p-3.5 rounded-2xl bg-white border border-[#EBD1CC] text-xs text-[#4A4541] leading-relaxed">
                {narrative.closingNote}
              </p>
            ) : (
              sharedReport?.recommendedAction && (
                <div className="mt-4 p-3.5 rounded-2xl bg-white border border-[#EBD1CC] text-xs text-[#4A4541]">
                  <span className="font-semibold text-[#9E4A3E]">Recommended action: </span>
                  {sharedReport.recommendedAction}
                </div>
              )
            )}
          </div>
          )}

          {/* 5 Dimensions */}
          {sharedReport?.beginningScores && (
            <div className="bg-white rounded-[2rem] border border-[#EAE2D6] p-6 shadow-xs space-y-4">
              <div>
                <h3 className="font-serif text-lg font-semibold">5 Dimensions</h3>
                <p className="text-xs text-[#6E6863] mt-0.5">
                  {measured
                    ? 'Combined anonymous scores (1.0 – 5.0), re-measured.'
                    : 'Your starting baseline (1.0 – 5.0). Re-measured at Day 15 & Day 30.'}
                </p>
              </div>

              <div className="space-y-3">
                {Object.entries(DIMENSION_LABELS).map(([key, label]) => {
                  const start = sharedReport.beginningScores[key];
                  const current = measured ? (sharedReport.currentScores?.[key] ?? start) : null;
                  if (start === null || start === undefined) {
                    return (
                      <div
                        key={key}
                        className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-dashed border-[#E2D9CB] flex items-center justify-between"
                      >
                        <span className="text-xs font-medium text-[#57524E]">{label}</span>
                        <span className="text-[11px] text-[#9A938C]">Not answered</span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={key}
                      className="p-3.5 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]"
                    >
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-[#2C2A29]">{label}</span>
                        <span className="text-[#6E6863]">
                          <strong className="text-[#2C2A29] font-semibold">
                            {(current ?? start).toFixed(1)}
                          </strong>{' '}
                          / 5.0
                          {measured ? ` (from ${start.toFixed(1)})` : ''}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#E6DDD0] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            measured ? 'bg-[#5F826C]' : 'bg-[#B9B0A4]'
                          }`}
                          style={{ width: `${((current ?? start) / 5) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 flex gap-2.5">
                <button
                  onClick={onOpenReport}
                  className="flex-1 py-2.5 rounded-xl bg-[#E8F0EB] hover:bg-[#DAE7DF] text-xs font-medium text-[#456351] transition cursor-pointer"
                >
                  Progress Report
                </button>
                <button
                  onClick={onOpenMaintenance}
                  className="flex-1 py-2.5 rounded-xl bg-[#FAF7F2] hover:bg-[#F2ECE1] border border-[#E2D9CB] text-xs font-medium text-[#2C2A29] transition cursor-pointer"
                >
                  Weekly Pulse Check
                </button>
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* TAB 4: CARE — Support, Maintenance & Boundaries */}
      {activeTab === 'care' && (
        <motion.div
          key="care"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-3.5"
        >
          <div className="px-1">
            <h2 className="font-serif text-2xl font-semibold">Care & Support</h2>
            <p className="text-xs text-[#6E6863] mt-1">
              Tools for difficult days, weekly check-ins, and personal safety.
            </p>
          </div>

          <button
            onClick={onOpenRepair}
            className="w-full text-left bg-white rounded-3xl border border-[#EAE2D6] p-5 hover:border-[#C9BCA8] transition cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <div className="font-serif text-base font-semibold">De-escalation & Pause</div>
              <div className="text-xs text-[#6E6863] mt-0.5">
                Log a hard day or pause privately without losing your streak.
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9A938C] shrink-0" />
          </button>

          <button
            onClick={onOpenMaintenance}
            className="w-full text-left bg-white rounded-3xl border border-[#EAE2D6] p-5 hover:border-[#C9BCA8] transition cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <div className="font-serif text-base font-semibold">Weekly Maintenance Check-in</div>
              <div className="text-xs text-[#6E6863] mt-0.5">
                Rate how the relationship felt this week privately.
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9A938C] shrink-0" />
          </button>

          <button
            onClick={onOpenReport}
            className="w-full text-left bg-white rounded-3xl border border-[#EAE2D6] p-5 hover:border-[#C9BCA8] transition cursor-pointer flex items-center justify-between gap-3"
          >
            <div>
              <div className="font-serif text-base font-semibold">Relationship Renewal Report</div>
              <div className="text-xs text-[#6E6863] mt-0.5">
                View Beginning vs. Current comparison and holistic safety check.
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#9A938C] shrink-0" />
          </button>

          {mySafety?.level && mySafety.level !== SAFETY_LEVELS.NONE && (
            <button
              onClick={onOpenSupport}
              className="w-full text-left bg-[#FBF4F2] rounded-3xl border border-[#EBD1CC] p-5 hover:border-[#C9A8A1] transition cursor-pointer flex items-center justify-between gap-3"
            >
              <div>
                <div className="font-serif text-base font-semibold text-[#9E4A3E]">
                  Private Support & Resources
                </div>
                <div className="text-xs text-[#6E6863] mt-0.5">
                  Confidential guidance and safety planning (private to you).
                </div>
              </div>
              <Lock className="w-4 h-4 text-[#9E4A3E] shrink-0" />
            </button>
          )}

          {onRevealRecoveryCode && (
            <div className="bg-white rounded-3xl border border-[#EAE2D6] p-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-serif text-base font-semibold text-[#2C2A29]">
                    Protect Your 30-Day Track
                  </div>
                  <div className="text-xs text-[#6E6863] mt-0.5">
                    A private code restores your progress on another device — no email needed.
                    It is shown only when you ask, because anyone who reads it can open your
                    private answers. Write it somewhere only you can reach.
                  </div>
                </div>
                <KeyRound className="w-4 h-4 text-[#5F826C] shrink-0" />
              </div>

              {recoveryError && (
                <div className="text-xs text-[#9E4A3E]">{recoveryError}</div>
              )}

              {!recoveryKey ? (
                <button
                  type="button"
                  disabled={recoveryBusy}
                  onClick={() => askForRecoveryCode(false)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#F2ECE1] border border-[#E2D9CB] text-xs font-medium text-[#2C2A29] transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#5F826C]" />
                  {recoveryBusy ? 'Loading…' : 'Show my recovery code'}
                </button>
              ) : (
                <>
                  <div className="px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#E2D9CB] font-mono text-xs text-[#2C2A29] select-all break-all">
                    {recoveryKey}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(recoveryKey);
                        setCopiedKey('code');
                        setTimeout(() => setCopiedKey(false), 2500);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FAF7F2] hover:bg-[#F2ECE1] border border-[#E2D9CB] text-xs font-medium text-[#2C2A29] transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-[#5F826C]" />
                      {copiedKey === 'code' ? 'Code Copied' : 'Copy Recovery Code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryKey(null);
                        setCopiedKey(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E8F0EB] hover:bg-[#DAE7DF] text-xs font-medium text-[#456351] transition cursor-pointer"
                    >
                      Hide
                    </button>
                    {onRotateRecoveryCode && (
                      <button
                        type="button"
                        disabled={recoveryBusy}
                        onClick={() => askForRecoveryCode(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-medium text-[#6E6863] hover:bg-[#FAF7F2] border border-transparent hover:border-[#EAE2D6] transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        Replace it
                      </button>
                    )}
                  </div>
                  <div className="text-[11px] text-[#6E6863] leading-relaxed">
                    If someone else may have seen this code, replace it — the old one stops
                    working straight away. There is no recovery link: putting the code in a URL
                    would leave it in this browser's history, which Quick exit cannot clear.
                  </div>
                </>
              )}
            </div>
          )}

          {onDeleteMyData && (
            <div className="bg-white rounded-3xl border border-[#EAE2D6] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-serif text-base font-semibold text-[#2C2A29]">
                    Delete My Private Data
                  </div>
                  <div className="text-xs text-[#6E6863] mt-0.5">
                    Permanently erase your answers, reviews, and session without affecting your
                    partner’s records.
                  </div>
                </div>
                <Trash2 className="w-4 h-4 text-[#9E4A3E] shrink-0" />
              </div>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="mt-3.5 px-4 py-2 rounded-xl border border-[#E5C5BF] text-xs font-medium text-[#9E4A3E] hover:bg-[#F7EAE7] transition cursor-pointer"
                >
                  Delete My Data
                </button>
              ) : (
                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onDeleteMyData}
                    className="px-4 py-2 rounded-xl bg-[#9E4A3E] hover:bg-[#823A30] text-white text-xs font-medium transition cursor-pointer"
                  >
                    Confirm Permanent Deletion
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-4 py-2 rounded-xl bg-[#FAF7F2] border border-[#E2D9CB] text-xs font-medium text-[#57524E] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="pt-2">
            <DisclaimerBlock compact />
          </div>
        </motion.div>
      )}
    </div>
  );
}
