import React, { useEffect, useState, useCallback } from 'react';
import { Lock, PauseCircle, Sun, Compass, Heart, Sparkles } from 'lucide-react';
import { api } from './api/client';
import LandingView from './components/LandingView';
import AssessmentView from './components/AssessmentView';
import DashboardView from './components/DashboardView';
import DailyExperienceView from './components/DailyExperienceView';
import FinalReportView from './components/FinalReportView';
import SafetyScreenView from './components/SafetyScreenView';
import SafetySupportView from './components/SafetySupportView';
import ConversationView from './components/ConversationView';
import RepairView from './components/RepairView';
import ReassessmentView from './components/ReassessmentView';
import QuickExit from './components/QuickExit';
import SuitabilityView from './components/SuitabilityView';
import { conversationForStage, JOINT_CONVERSATIONS } from './data/conversations';
import { SAFETY_LEVELS } from './data/safety';

const STORAGE_KEY = 'therapy_renewal_session';
const STATE_STORAGE_KEY = 'therapy_renewal_state';

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  /**
   * State is NOT cached. It used to be written to localStorage on every
   * refresh — the whole payload, which is this partner's safety level, their
   * suitability verdict, their private reflections and (then) their recovery
   * code. That blob outlived the server-side session expiry, survived the
   * browser closing, and was readable by anyone who opened the same browser:
   * the exact scenario the rest of the architecture is built to defend
   * against. It bought a faster first paint. It is not worth it.
   */
  const [state, setState] = useState(null);
  const [view, setView] = useState('dashboard');
  const [activeTab, setActiveTab] = useState('today');
  const [selectedDay, setSelectedDay] = useState(1);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  // Lets a user re-open their private support page deliberately.
  const [forceSupportView, setForceSupportView] = useState(false);

  const activeToken = session?.token;

  const persistSession = (next) => {
    setSession(next);
    if (next) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } else {
      localStorage.removeItem(STORAGE_KEY);
      // Nothing writes this any more; removed so a blob cached by an older
      // version of the app does not sit in the browser forever.
      localStorage.removeItem(STATE_STORAGE_KEY);
    }
  };

  const refreshState = useCallback(async (token) => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const nextState = await api.getState(token);
      setState(nextState);
    } catch (err) {
      setError(err.message);
      if (/Invalid|Missing|expired/i.test(err.message)) {
        persistSession(null);
        setState(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeToken) refreshState(activeToken);
  }, [activeToken, refreshState]);

  const act = async (fn, { backToDashboard = false } = {}) => {
    if (!activeToken) return;
    setLoading(true);
    setError('');
    try {
      await fn(activeToken);
      await refreshState(activeToken);
      if (backToDashboard) setView('dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const startSession = async (fn) => {
    setLoading(true);
    setError('');
    try {
      await fn();
      setView('dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCouple = () =>
    startSession(async () => {
      const res = await api.createCouple();
      persistSession({ isDemo: false, token: res.token, partnerId: res.partnerId });
    });

  const handleJoinCouple = useCallback(
    (inviteCode) =>
      startSession(async () => {
        const res = await api.joinCouple(inviteCode);
        persistSession({ token: res.token, partnerId: res.partnerId });
      }),
    []
  );

  const handleRestoreSession = useCallback(
    (recoveryKey) =>
      startSession(async () => {
        const res = await api.restoreSession(recoveryKey.trim());
        persistSession({ token: res.token, partnerId: res.partnerId });
      }),
    []
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const recover = params.get('recover');
    const join = params.get('join');
    if (recover) {
      window.history.replaceState({}, '', window.location.pathname);
      handleRestoreSession(recover);
    } else if (join) {
      window.history.replaceState({}, '', window.location.pathname);
      handleJoinCouple(join);
    }
  }, [handleRestoreSession, handleJoinCouple]);

  /** Quick exit — ends the session server-side too, not just in this browser. */
  const handleQuickExit = async () => {
    try {
      if (activeToken) await api.endSession(activeToken);
    } catch {
      /* leaving regardless */
    }
    persistSession(null);
    setState(null);
  };

  const handleDeleteMyData = async () => {
    if (!activeToken) return;
    setLoading(true);
    setError('');
    try {
      await api.deleteMyData(activeToken);
      persistSession(null);
      setState(null);
      setNotice('Your private data has been permanently erased. Your partner’s records were not changed.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  /**
   * A session we have not loaded state for yet. Shown because state is no
   * longer cached in the browser — without this the landing page would flash
   * on every reload for someone who is already signed in.
   */
  if (session && !state) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] text-[#2C2A29] flex items-center justify-center px-6">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 text-xs text-[#5F826C] font-medium">
            <Lock className="w-3.5 h-3.5" /> Private
          </div>
          <div className="font-serif text-lg">Opening your private space…</div>
          {error && (
            <div className="text-sm text-[#9E4A3E] max-w-sm">
              {error}
              <button
                onClick={() => refreshState(activeToken)}
                className="ml-2 underline cursor-pointer"
              >
                Try again
              </button>
            </div>
          )}
          <div className="pt-2">
            <QuickExit onExit={handleQuickExit} compact />
          </div>
        </div>
      </div>
    );
  }

  if (!session || !state) {
    return (
      <LandingView
        onCreateCouple={handleCreateCouple}
        onJoinCouple={handleJoinCouple}
        onRestoreSession={handleRestoreSession}
        loading={loading}
        error={error}
        notice={notice}
      />
    );
  }

  const { mySafety, safetyScreenDue, suitabilityDue, reassessmentDue, myDay, myPause, sharedReport } = state;
  const currentDay = Math.min(myDay ?? 1, 30);
  const currentStage = Math.min(6, Math.ceil(currentDay / 5));

  /* ---------------------------------------------------- gated flows */

  // 1. Baseline assessment (includes consent) before anything else.
  if (!state.myAssessment) {
    return (
      <AssessmentView
        alreadySubmitted={false}
        partnerAssessed={state.partnerAssessed}
        inviteCode={state.inviteCode}
        onSubmit={(payload) => act((t) => api.submitAssessment(t, payload))}
        onExit={handleQuickExit}
        loading={loading}
      />
    );
  }

  // 2. Private suitability screen — advisory check before starting.
  if (suitabilityDue) {
    return (
      <SuitabilityView
        onSubmit={(payload) => api.submitSuitability(activeToken, payload)}
        onContinue={() => refreshState(activeToken)}
        onExit={handleQuickExit}
        loading={loading}
      />
    );
  }

  // 3. Behavioural safety screen — at intake, then Day 10 and Day 20.
  if (safetyScreenDue) {
    return (
      <SafetyScreenView
        dayNumber={currentDay}
        onSubmit={(payload) => act((t) => api.submitSafetyScreen(t, payload))}
        onDefer={() => act((t) => api.deferSafetyScreen(t))}
        onExit={handleQuickExit}
        loading={loading}
      />
    );
  }

  // 3. Private support interrupt. Only this partner ever sees it; nothing on the
  //    other partner's side changes in any way.
  const needsSupportView =
    mySafety && mySafety.level !== SAFETY_LEVELS.NONE && !mySafety.acknowledged;
  if (needsSupportView || forceSupportView) {
    return (
      <SafetySupportView
        level={mySafety?.level ?? SAFETY_LEVELS.CAUTION}
        onContinue={async () => {
          if (forceSupportView) setForceSupportView(false);
          else await act((t) => api.acknowledgeSafety(t));
        }}
        onExit={handleQuickExit}
        loading={loading}
      />
    );
  }

  // 4. Re-assessment at Day 15 / Day 30.
  if (reassessmentDue?.length > 0) {
    return (
      <ReassessmentView
        dayNumber={reassessmentDue[0]}
        onSubmit={(day, payload) => act((t) => api.submitReassessment(t, day, payload))}
        loading={loading}
      />
    );
  }

  /* ---------------------------------------------------- main app shell */

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#2C2A29]">
      <header className="sticky top-0 z-20 bg-[#FAF7F2]/90 backdrop-blur-md border-b border-[#E8E0D4]">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <button
            onClick={() => {
              setView('dashboard');
              setActiveTab('today');
            }}
            className="text-left cursor-pointer"
          >
            <div className="font-serif font-semibold text-base leading-tight">
              Two Hearts 🤍
            </div>
            <div className="text-[11px] text-[#6E6863] flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[#5F826C] font-medium">
                <Lock className="w-3 h-3" /> Private · Partner {state.partnerId}
              </span>
              <span>·</span>
              <span>Code {state.inviteCode}</span>
            </div>
          </button>

          <QuickExit onExit={handleQuickExit} compact />
        </div>
      </header>

      {error && (
        <div className="max-w-xl mx-auto px-4 pt-4">
          <div className="p-3 rounded-xl bg-[#F7EAE7] text-[#9E4A3E] text-sm border border-[#E5C5BF]">
            {error}
          </div>
        </div>
      )}

      {myPause && (
        <div className="max-w-xl mx-auto px-4 pt-4">
          <div className="p-3.5 rounded-2xl bg-[#F2ECE1] border border-[#E2D9CB] text-xs sm:text-sm text-[#57524E] flex items-center gap-2.5">
            <PauseCircle className="w-4 h-4 text-[#6E6863] shrink-0" />
            Paused until {new Date(myPause.until).toLocaleDateString()} — nothing lost.
            <button
              onClick={() => setView('repair')}
              className="ml-auto underline cursor-pointer shrink-0"
            >
              Manage
            </button>
          </div>
        </div>
      )}

      {view === 'day' ? (
        <DailyExperienceView
          dayNumber={selectedDay}
          existingReview={state.myDailyReviews?.[selectedDay]}
          supportMode={mySafety?.level === SAFETY_LEVELS.SUPPORT}
          ldrMode={state.myProfile?.setting === 'long_distance'}
          onBack={() => setView('dashboard')}
          onSubmitReview={(day, payload) =>
            act((t) => api.submitDailyReview(t, day, payload), { backToDashboard: true })
          }
          loading={loading}
        />
      ) : view === 'conversation' ? (
        <ConversationView
          conversation={selectedConversation}
          existingLog={state.myConversationLogs?.[selectedConversation?.id]}
          onBack={() => setView('dashboard')}
          onPauseInstead={() => setView('repair')}
          onComplete={(id, payload) => act((t) => api.completeConversation(t, id, payload))}
          loading={loading}
        />
      ) : view === 'repair' ? (
        <RepairView
          dayNumber={currentDay}
          myPause={myPause}
          onBack={() => setView('dashboard')}
          onLogHardDay={(day, payload) => act((t) => api.logHardDay(t, day, payload))}
          onPause={(days) => act((t) => api.pause(t, days), { backToDashboard: true })}
          onResume={() => act((t) => api.resume(t))}
          loading={loading}
        />
      ) : view === 'report' || view === 'maintenance' ? (
        <FinalReportView
          mode={view}
          state={state}
          onBack={() => setView('dashboard')}
          onSubmitCheckin={(payload) => act((t) => api.submitWeeklyCheckin(t, payload))}
          onStartNewCycle={() => act((t) => api.startNewCycle(t), { backToDashboard: true })}
          loading={loading}
        />
      ) : (
        <>
          <DashboardView
            state={state}
            activeTab={activeTab}
            currentStage={currentStage}
            onOpenDay={(day) => {
              setSelectedDay(day);
              setView('day');
            }}
            onOpenConversation={(stage) => {
              const c = conversationForStage(stage) ?? JOINT_CONVERSATIONS[0];
              setSelectedConversation(c);
              setView('conversation');
            }}
            onOpenRepair={() => setView('repair')}
            onOpenSupport={() => setForceSupportView(true)}
            onOpenReport={() => setView('report')}
            onOpenMaintenance={() => setView('maintenance')}
            onDeleteMyData={handleDeleteMyData}
            onRevealRecoveryCode={() => api.revealRecoveryCode(activeToken)}
            onRotateRecoveryCode={() => api.rotateRecoveryCode(activeToken)}
          />

          {/* Bottom App Tab Bar */}
          <nav className="fixed bottom-0 inset-x-0 z-20 bg-white/95 backdrop-blur-md border-t border-[#E8E0D4]">
            <div className="max-w-xl mx-auto px-2 py-2 grid grid-cols-4 gap-1">
              {[
                { id: 'today', label: 'Today', icon: Sun },
                { id: 'journey', label: 'Journey', icon: Compass },
                { id: 'insights', label: 'Insights', icon: Heart },
                { id: 'care', label: 'Care', icon: Sparkles },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-2xl transition cursor-pointer ${
                      active
                        ? 'text-[#456351] bg-[#E8F0EB]/70 font-semibold'
                        : 'text-[#6E6863] hover:text-[#2C2A29]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[11px] mt-0.5">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        </>
      )}
    </div>
  );
}
