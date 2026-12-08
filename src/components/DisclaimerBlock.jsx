import React, { useState } from 'react';
import { Info, ChevronDown } from 'lucide-react';
import { SHORT_DISCLAIMER, FULL_DISCLAIMER, DATA_NOTICE } from '../data/disclaimer';

/**
 * Scope framing. The app presents scores, a "programme" and a "Final Report",
 * all of which read as clinical assessment. This says what it actually is.
 */
export default function DisclaimerBlock({ defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-2xl bg-[#F2ECE1] border border-[#E2D9CB] overflow-hidden">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-start gap-3 p-4 text-left cursor-pointer"
      >
        <Info className="w-4 h-4 text-[#6E6863] shrink-0 mt-0.5" />
        <span className="flex-1 text-xs text-[#57524E] leading-relaxed">{SHORT_DISCLAIMER}</span>
        <ChevronDown
          className={`w-4 h-4 text-[#6E6863] shrink-0 transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="px-4 pb-5 space-y-4 border-t border-[#E2D9CB] pt-4">
          <h4 className="font-serif text-sm font-semibold text-[#2C2A29]">
            {FULL_DISCLAIMER.title}
          </h4>
          {FULL_DISCLAIMER.points.map((p) => (
            <div key={p.heading}>
              <div className="text-xs font-semibold text-[#2C2A29]">{p.heading}</div>
              <p className="mt-1 text-xs text-[#57524E] leading-relaxed">{p.body}</p>
            </div>
          ))}

          <div className="pt-3 border-t border-[#E2D9CB]">
            <div className="text-xs font-semibold text-[#2C2A29]">{DATA_NOTICE.title}</div>
            <ul className="mt-2 space-y-1.5">
              {DATA_NOTICE.points.map((p, i) => (
                <li key={i} className="text-xs text-[#57524E] leading-relaxed flex gap-2">
                  <span className="text-[#9A938C]">·</span>
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
