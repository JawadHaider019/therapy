import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Lock, ShieldCheck, Heart, ArrowRight, Users, KeyRound } from 'lucide-react';
import { STAGES } from '../data/curriculum';
import { DATA_NOTICE } from '../data/disclaimer';
import DisclaimerBlock from './DisclaimerBlock';

export default function LandingView({
  onCreateCouple,
  onJoinCouple,
  onRestoreSession,
  loading,
  error,
  notice,
}) {
  const [inviteCode, setInviteCode] = useState('');
  const [showJoin, setShowJoin] = useState(false);
  const [recoveryKey, setRecoveryKey] = useState('');
  const [showRestore, setShowRestore] = useState(false);

  const handleJoinSubmit = (e) => {
    e.preventDefault();
    if (inviteCode.trim()) {
      onJoinCouple(inviteCode.trim());
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#2C2A29] flex flex-col justify-center py-10 px-4">
      <div className="w-full max-w-md mx-auto space-y-6">
        {/* App Welcome Card */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="bg-white rounded-[2rem] border border-[#EAE2D6] p-7 sm:p-8 shadow-xs text-center"
        >
          <div className="w-12 h-12 rounded-2xl bg-[#E8F0EB] text-[#456351] flex items-center justify-center mx-auto mb-5">
            <Heart className="w-6 h-6" />
          </div>

          <h1 className="text-3xl font-serif font-semibold tracking-tight text-[#2C2A29] leading-snug">
            Two Hearts. One Journey. 🤍
          </h1>
          <p className="mt-2 text-sm text-[#6E6863]">
            30-Day Relationship Renewal
          </p>

          <p className="mt-4 text-sm text-[#57524E] leading-relaxed">
            A calm, private space to rebuild understanding, respect, and emotional closeness—one
            day at a time.
          </p>

          {/* Compact Privacy Guarantees */}
          <div className="mt-6 grid grid-cols-3 gap-2 text-left">
            <div className="p-3 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]">
              <Lock className="w-3.5 h-3.5 text-[#5F826C] mb-1.5" />
              <div className="text-[11px] font-semibold text-[#2C2A29]">Private</div>
              <div className="text-[10px] text-[#6E6863] leading-tight mt-0.5">
                Answers never shared
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#E8F0EB]/60 border border-[#CFE0D5]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#456351] mb-1.5" />
              <div className="text-[11px] font-semibold text-[#2C2A29]">Neutral</div>
              <div className="text-[10px] text-[#3E5547] leading-tight mt-0.5">
                Blameless “we” insights
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#F7EAE7]/70 border border-[#EBD1CC]">
              <Heart className="w-3.5 h-3.5 text-[#9E4A3E] mb-1.5" />
              <div className="text-[11px] font-semibold text-[#2C2A29]">Guided</div>
              <div className="text-[10px] text-[#6B3A32] leading-tight mt-0.5">
                6 stages · 30 days
              </div>
            </div>
          </div>

          {notice && (
            <div className="mt-5 p-3 rounded-xl bg-[#E8F0EB] text-[#3E5547] text-xs border border-[#CFE0D5]">
              {notice}
            </div>
          )}

          {error && (
            <div className="mt-5 p-3 rounded-xl bg-[#F7EAE7] text-[#9E4A3E] text-xs border border-[#E5C5BF]">
              {error}
            </div>
          )}

          {/* Primary App Actions */}
          <div className="mt-7 space-y-2.5">
            <button
              onClick={onCreateCouple}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-2xl bg-[#5F826C] hover:bg-[#4E6D5A] text-white text-sm font-medium shadow-xs transition cursor-pointer disabled:opacity-60"
            >
              Begin Our 30 Days
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => setShowJoin((v) => !v)}
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-[#FAF7F2] hover:bg-[#F2ECE1] text-[#2C2A29] border border-[#E2D9CB] text-sm font-medium transition cursor-pointer"
            >
              <Users className="w-4 h-4 text-[#5F826C]" />
              Join Partner with Code
            </button>
          </div>

          {showJoin && (
            <motion.form
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              onSubmit={handleJoinSubmit}
              className="mt-4 flex gap-2"
            >
              <input
                type="text"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Enter invite code"
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#D9CFC0] text-sm uppercase tracking-wider focus:outline-none focus:ring-2 focus:ring-[#5F826C]"
              />
              <button
                type="submit"
                disabled={loading || !inviteCode.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#2C2A29] text-white text-sm font-medium hover:bg-black transition cursor-pointer disabled:opacity-50"
              >
                Join
              </button>
            </motion.form>
          )}

          {onRestoreSession && (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowRestore((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-[#6E6863] hover:text-[#2C2A29] underline cursor-pointer"
              >
                <KeyRound className="w-3 h-3" />
                Restore session with recovery key
              </button>
              {showRestore && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (recoveryKey.trim()) onRestoreSession(recoveryKey.trim());
                  }}
                  className="mt-2.5 flex gap-2"
                >
                  <input
                    type="text"
                    value={recoveryKey}
                    onChange={(e) => setRecoveryKey(e.target.value)}
                    placeholder="Paste recovery key"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#D9CFC0] text-xs focus:outline-none focus:ring-2 focus:ring-[#5F826C]"
                  />
                  <button
                    type="submit"
                    disabled={loading || !recoveryKey.trim()}
                    className="px-3.5 py-2 rounded-xl bg-[#2C2A29] text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                  >
                    Restore
                  </button>
                </form>
              )}
            </div>
          )}
        </motion.div>

        {/* Compact 6-Stage Program Headings */}
        <div className="bg-white rounded-3xl border border-[#EAE2D6] p-5 shadow-xs">
          <div className="text-xs font-semibold uppercase tracking-wider text-[#6E6863] mb-3 px-1">
            The 30-Day Path
          </div>
          <div className="space-y-2">
            {STAGES.map((stage) => (
              <div
                key={stage.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6]"
              >
                <div>
                  <div className="text-[11px] font-semibold text-[#5F826C]">{stage.days}</div>
                  <div className="text-sm font-serif font-semibold text-[#2C2A29]">
                    {stage.title}
                  </div>
                </div>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white border border-[#E5DDD0] text-[#6E6863] shrink-0">
                  {stage.badge}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Device & Scope Notice */}
        <div className="px-2 space-y-3">
          <div className="rounded-2xl bg-white/80 border border-[#E5DDD0] px-4 py-3 text-[11px] text-[#57524E] leading-relaxed">
            {DATA_NOTICE.deviceSafety}
          </div>
          <DisclaimerBlock compact />
        </div>
      </div>
    </div>
  );
}
