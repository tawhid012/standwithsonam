/* ==========================================================================
   SUPABASE-CLIENT.JS
   Thin wrapper around the Supabase JS SDK (loaded via ESM CDN import).
   Matches the two-table schema in supabase/schema.sql: a `supporters` row
   plus a linked `certificates` row, with certificate numbers assigned by
   the collision-proof `next_certificate_id()` Postgres function.

   ⚠️ ACTION REQUIRED
   Replace the two placeholder values below with your project's credentials
   from Supabase → Project Settings → API. The anon/public key is safe to
   ship client-side as long as Row Level Security (RLS) is enabled on the
   `supporters`/`certificates` tables (see supabase/schema.sql).
   ========================================================================== */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = 'https://fenteifgssihmmlsqnem.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZlbnRlaWZnc3NpaG1tbHNxbmVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5NzkwNTksImV4cCI6MjA5OTU1NTA1OX0.7a8ldi3tXHTB3gTntpBAUny_7wW_J9-WbyCxedpHlps';

const isConfigured =
  SUPABASE_URL !== 'YOUR_SUPABASE_URL' && SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY';

export const supabase = isConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

/**
 * Asks the database for the next certificate number via the
 * next_certificate_id() RPC (SWS-2026-000001 style, sequence-backed so it
 * can never collide between two different visitors).
 * @returns {Promise<{certificateId: string|null, error: any}>}
 */
export async function getNextCertificateId() {
  if (!isConfigured) {
    // Local fallback so the demo flow still works before credentials are
    // provided. Clearly marked as DEMO so it's never mistaken for a real ID.
    const year = new Date().getFullYear();
    return { certificateId: `SWS-${year}-DEMO${String(Date.now()).slice(-6)}`, error: null };
  }
  try {
    const { data, error } = await supabase.rpc('next_certificate_id');
    if (error) return { certificateId: null, error };
    return { certificateId: data, error: null };
  } catch (err) {
    console.error('[Supabase] getNextCertificateId threw:', err);
    return { certificateId: null, error: { message: err?.message || 'Network error reaching Supabase.' } };
  }
}

/**
 * Insert a new supporter row. `id` must be supplied by the caller
 * (crypto.randomUUID()) so it's known immediately, without needing to read
 * the row back — the anon role has no SELECT policy, so .select() after an
 * insert would just come back empty.
 * @param {Object} supporter
 * @param {string} supporter.id
 * @param {string} supporter.full_name
 * @param {string} supporter.email
 * @param {string} [supporter.phone]
 * @param {string} supporter.city
 * @param {string} supporter.district
 * @param {string} supporter.state
 * @param {string} supporter.country
 * @param {number} [supporter.age]
 * @param {string} [supporter.message]
 * @param {string} [supporter.user_agent]
 * @returns {Promise<{error: any}>}
 */
export async function insertSupporter(supporter) {
  if (!isConfigured) {
    console.warn(
      '[Supabase] Not configured yet — running in local fallback mode. ' +
      'Add SUPABASE_URL and SUPABASE_ANON_KEY in js/supabase-client.js to persist real submissions.'
    );
    return { error: null };
  }
  try {
    const { error } = await supabase.from('supporters').insert([supporter]);
    return { error };
  } catch (err) {
    console.error('[Supabase] insertSupporter threw:', err);
    return { error: { message: err?.message || 'Network error reaching Supabase.' } };
  }
}

/**
 * Insert the certificate row linking back to a supporter.
 * @param {{supporter_id: string, certificate_id: string}} certificate
 * @returns {Promise<{error: any}>}
 */
export async function insertCertificate(certificate) {
  if (!isConfigured) return { error: null };
  try {
    const { error } = await supabase.from('certificates').insert([certificate]);
    return { error };
  } catch (err) {
    console.error('[Supabase] insertCertificate threw:', err);
    return { error: { message: err?.message || 'Network error reaching Supabase.' } };
  }
}

/**
 * Fetch the current supporter count (used for the "X supporters and counting"
 * stat on the support page). Falls back to null when Supabase isn't configured
 * or when the anon role can't read the table (no SELECT policy by design).
 */
export async function getSupporterCount() {
  if (!isConfigured) return null;
  const { count, error } = await supabase
    .from('supporters')
    .select('*', { count: 'exact', head: true });
  if (error) {
    console.error('[Supabase] Could not fetch supporter count', error);
    return null;
  }
  return count;
}

export { isConfigured as isSupabaseConfigured };
