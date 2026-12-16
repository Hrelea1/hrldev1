/* Copy this file to config.js (git-ignored) and fill in your Supabase project details.
   IMPORTANT: Never put a Supabase service_role key in client-side code.
   Only the public anon/publishable key belongs here (protected by INSERT-only RLS). */
window.HRLDEV_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  fallbackEmail: 'contact@hrldev.ro',
  phoneNumber: '+40700000000',
  phoneDisplay: '+40 700 000 000',
  callSchedule: {
    startHour: 9,
    endHour: 19,
    days: [1, 2, 3, 4, 5],
    timezone: 'Europe/Bucharest',
  },
  // Replace with your production Cloudflare Turnstile Site Key (test key: 1x00000000000000000000AA)
  turnstileSiteKey: '1x00000000000000000000AA',
  bookingUrl: 'https://koalendar.com/e/hrelea',
};
