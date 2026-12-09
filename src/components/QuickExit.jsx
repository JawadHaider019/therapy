import React from 'react';
import { LogOut } from 'lucide-react';

/**
 * Quick exit.
 *
 * Present on every screen, because the moment someone needs it is not a moment
 * they can spend looking for it. It invalidates the session server-side, clears
 * local storage, replaces the history entry so Back does not return here, and
 * leaves for a neutral destination.
 *
 * It cannot clear browser history — that is stated plainly in the device-safety
 * notes rather than implied away.
 */
export default function QuickExit({ onExit, compact = false }) {
  const handle = () => {
    // Started, deliberately not awaited. This used to await the server round
    // trip before navigating, so on a stalled connection the person stayed on
    // this page — in the one moment the button exists for — until the request
    // gave up. The session invalidation is sent with keepalive and completes
    // after the page is gone.
    try {
      onExit?.();
    } catch {
      /* leaving regardless */
    }
    try {
      window.localStorage.clear();
      window.sessionStorage.clear();
    } catch {
      /* storage may be unavailable; continue leaving regardless */
    }
    window.location.replace('https://www.google.com');
  };

  return (
    <button
      onClick={handle}
      title="Leave this site immediately and clear this session"
      className={
        compact
          ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2C2A29] hover:bg-black text-white text-xs font-medium cursor-pointer'
          : 'inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#2C2A29] hover:bg-black text-white text-sm font-medium cursor-pointer'
      }
    >
      <LogOut className="w-3.5 h-3.5" />
      Quick exit
    </button>
  );
}
