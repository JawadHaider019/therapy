import { getNarrative, isNarratorEnabled } from '../server/narrator.js';

/**
 * Vercel Serverless Function: POST /api/narrator
 * Receives only the anonymous, non-attributing sharedReport + checkinCount
 * and returns the senior-therapist Gemini narrative (or null if disabled/safetyMode).
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!isNarratorEnabled()) {
    return res.status(200).json({ narrative: null, enabled: false });
  }

  try {
    const { coupleId, sharedReport, checkinCount = 0 } = req.body || {};
    if (!sharedReport || !sharedReport.ready) {
      return res.status(200).json({ narrative: null, enabled: true });
    }

    const narrative = await getNarrative({
      cacheId: coupleId || 'serverless',
      sharedReport,
      checkinCount,
    });

    return res.status(200).json({ narrative, enabled: true });
  } catch (err) {
    console.warn('[api/narrator] error:', err?.message);
    return res.status(200).json({ narrative: null, enabled: true });
  }
}
