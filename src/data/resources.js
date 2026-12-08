/**
 * Support resources.
 *
 * Verified official domestic abuse & relationship crisis helplines.
 * Re-verify periodically to ensure numbers and hours remain accurate.
 */

export const REGION_CONFIGURED = true;

export const SERVICES = [
  {
    region: 'US',
    name: 'National Domestic Violence Hotline (USA)',
    contact: 'Call 1-800-799-SAFE (7233) · Text START to 88788 · thehotline.org',
    hours: '24/7, free & confidential (TTY: 1-800-787-3224)',
    notes: 'Phone, SMS, and live web chat in English, Spanish, and 200+ languages.',
    verifiedOn: '2026-12-08',
  },
  {
    region: 'UK',
    name: 'Refuge — National Domestic Abuse Helpline (UK)',
    contact: 'Call 0808 2000 247 · nationaldahelpline.org.uk',
    hours: '24/7, freephone & confidential',
    notes: 'Phone and live online chat support across the UK.',
    verifiedOn: '2026-12-08',
  },
  {
    region: 'CA',
    name: 'ShelterSafe & Canadian Crisis Lines (Canada)',
    contact: 'sheltersafe.ca · Hope for Wellness: 1-855-242-3310 · Ontario: 1-866-863-0511',
    hours: '24/7 confidential shelter & crisis directory',
    notes: 'Find 24/7 local crisis lines by province/territory at sheltersafe.ca.',
    verifiedOn: '2026-12-08',
  },
  {
    region: 'AU',
    name: '1800RESPECT (Australia)',
    contact: 'Call 1800 737 732 · Text 0458 737 732 · 1800respect.org.au',
    hours: '24/7, free & confidential',
    notes: 'Phone, SMS, online chat, and video support.',
    verifiedOn: '2026-12-08',
  },
  {
    region: 'GLOBAL',
    name: 'Find A Helpline (International Directory)',
    contact: 'findahelpline.com',
    hours: 'Free, confidential directory across 130+ countries',
    notes: 'Use findahelpline.com to locate verified local crisis and relationship support lines in your country.',
    verifiedOn: '2026-12-08',
  },
];

/** True regardless of region. Safe to show with no configuration. */
export const UNIVERSAL_GUIDANCE = [
  'If you are in immediate danger, contact your local emergency number (e.g., 911, 999, 000, or 112).',
  'Tell one person you trust in the physical world — a friend, a relative, a doctor, a colleague. Isolation is what makes these situations hard to leave.',
  'A doctor or nurse can document injuries and refer you confidentially, and an appointment is an ordinary reason to leave the house.',
  'If you plan to look for help online, consider using a device your partner does not have access to.',
];

/** Device-safety guidance. Shown alongside resources. */
export const DEVICE_SAFETY = [
  'This app stores your session in this browser. Use "Quick exit" to clear it.',
  'Quick exit does not erase your browser history — clear that yourself if someone else uses this device.',
  'A browser’s private or incognito window leaves less behind.',
];

export function servicesForRegion(region) {
  if (!REGION_CONFIGURED) return [];
  if (!region) return SERVICES;
  return SERVICES.filter((s) => s.region === region);
}
