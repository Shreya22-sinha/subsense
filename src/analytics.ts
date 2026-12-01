/**
 * Product analytics (PostHog, EU). Off unless VITE_POSTHOG_KEY is set, and always off in local
 * development and tests.
 *
 * Privacy rules (keep in step with routes/Privacy.tsx):
 * - No session recordings.
 * - Clicks are recorded without the text on screen, so subscription names and prices never leave.
 * - Signed-in people are linked by their Supabase user ID only, never their name or email.
 * - Never pass anything a person typed (names, prices, notes) to track().
 *
 * The library loads after the page, so it doesn't slow the first screen; calls made before it
 * arrives are queued.
 */
import type { PostHog } from 'posthog-js';

const KEY = import.meta.env.VITE_POSTHOG_KEY;
const ENABLED = Boolean(KEY) && import.meta.env.PROD;

type Call = (ph: PostHog) => void;
let instance: PostHog | null = null;
let queue: Call[] | null = ENABLED ? [] : null;

function run(call: Call): void {
  if (instance) call(instance);
  else queue?.push(call);
}

export function startAnalytics(): void {
  if (!ENABLED || !KEY) return;
  import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(KEY, {
        // Sent through our own domain (see vercel.json) so ad blockers don't drop visits.
        api_host: '/ingest',
        ui_host: 'https://eu.posthog.com',
        defaults: '2025-05-24',
        capture_pageview: 'history_change',
        person_profiles: 'identified_only',
        disable_session_recording: true,
        disable_surveys: true,
        mask_all_text: true,
        mask_all_element_attributes: true,
      });
      instance = posthog;
      queue?.forEach((call) => call(posthog));
      queue = null;
    })
    .catch(() => {
      queue = null; // analytics is optional; the app carries on
    });
}

/** Record that something happened. Properties must never hold what a person typed. */
export function track(event: string, properties?: Record<string, string | number | boolean>): void {
  run((ph) => ph.capture(event, properties));
}

/** Link this browser's events to a signed-in account (by ID only). */
export function identifyUser(userId: string): void {
  run((ph) => {
    ph.identify(userId);
    ph.register({ is_demo: false });
  });
}

/** Mark the events that follow as demo use (or not). */
export function setDemo(isDemo: boolean): void {
  run((ph) => ph.register({ is_demo: isDemo }));
}

/** After log out or account deletion: the next person on this device starts unlinked. */
export function forgetUser(): void {
  run((ph) => ph.reset());
}
