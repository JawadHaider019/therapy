import React from 'react';
import { motion } from 'framer-motion';
import { ShieldAlert, Lock, Phone, Smartphone, ArrowRight } from 'lucide-react';
import { SAFETY_COPY, SAFETY_LEVELS } from '../data/safety';
import {
  REGION_CONFIGURED,
  SERVICES,
  UNIVERSAL_GUIDANCE,
  DEVICE_SAFETY,
} from '../data/resources';
import QuickExit from './QuickExit';

/**
 * Private support view. Shown ONLY to the partner whose own screen raised a
 * flag; the other partner's app is byte-for-byte unchanged.
 *
 * Two things this screen deliberately does NOT do:
 *
 *  • It does not lock the user out. Removing someone's autonomy is a poor
 *    response to a situation defined by having their autonomy removed. They can
 *    continue if they choose.
 *  • It does not tell them what their relationship is. It describes what they
 *    reported and what tends to follow from it.
 */
export default function SafetySupportView({ level, onContinue, onExit, loading }) {
  const copy = level === SAFETY_LEVELS.SUPPORT ? SAFETY_COPY.support : SAFETY_COPY.caution;
  const isSupport = level === SAFETY_LEVELS.SUPPORT;

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#2C2A29]">
      <div className="max-w-xl mx-auto px-4 py-6 pb-20 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F7EAE7] text-[#9E4A3E] text-xs font-semibold uppercase tracking-wide">
            <Lock className="w-3.5 h-3.5" />
            Only visible to you
          </div>
          <QuickExit onExit={onExit} compact />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl bg-white border-2 border-[#DFA89E] p-7 sm:p-9"
        >
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-[#F7EAE7] text-[#9E4A3E] shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-serif font-semibold">{copy.title}</h1>
            </div>
          </div>

          <div className="mt-5 space-y-3.5">
            {copy.body.map((para, i) => (
              <p key={i} className="text-sm sm:text-base text-[#57524E] leading-relaxed">
                {para}
              </p>
            ))}
          </div>
        </motion.div>

        {/* Resources */}
        <div className="rounded-3xl bg-white border border-[#EAE2D6] p-7 space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#456351]">
            <Phone className="w-4 h-4" />
            Where to get help
          </div>

          {REGION_CONFIGURED && SERVICES.length > 0 ? (
            <ul className="space-y-3">
              {SERVICES.map((s) => (
                <li key={s.name} className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#EAE2D6]">
                  <div className="text-sm font-semibold">{s.name}</div>
                  <div className="text-sm text-[#2C2A29] mt-1">{s.contact}</div>
                  {s.hours && <div className="text-xs text-[#6E6863] mt-0.5">{s.hours}</div>}
                  {s.notes && <div className="text-xs text-[#57524E] mt-1.5">{s.notes}</div>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#6E6863] leading-relaxed p-3 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6]">
              Local support services have not been configured for this installation yet. The
              guidance below applies everywhere.
            </p>
          )}

          <ul className="space-y-2.5">
            {UNIVERSAL_GUIDANCE.map((g, i) => (
              <li key={i} className="flex gap-2.5 text-sm text-[#57524E] leading-relaxed">
                <span className="w-1.5 h-1.5 rounded-full bg-[#5F826C] shrink-0 mt-1.5" />
                {g}
              </li>
            ))}
          </ul>
        </div>

        {/* Device safety */}
        <div className="rounded-3xl bg-[#F2ECE1] border border-[#E2D9CB] p-6">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#6E6863] mb-3">
            <Smartphone className="w-4 h-4" />
            Using this app safely on a shared device
          </div>
          <ul className="space-y-2">
            {DEVICE_SAFETY.map((d, i) => (
              <li key={i} className="text-xs text-[#57524E] leading-relaxed flex gap-2">
                <span className="text-[#9A938C]">·</span>
                {d}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <QuickExit onExit={onExit} />
          <button
            onClick={onContinue}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white hover:bg-[#F2ECE1] border border-[#E2D9CB] text-[#2C2A29] text-sm font-medium cursor-pointer disabled:opacity-60"
          >
            {isSupport ? 'I have read this — continue to the programme' : 'Continue'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {isSupport && (
          <p className="text-xs text-[#6E6863] leading-relaxed text-center">
            You can reach this page again at any time from your dashboard.
          </p>
        )}
      </div>
    </div>
  );
}
