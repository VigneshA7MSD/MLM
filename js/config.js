/* =========================================================================
   Supabase connection settings
   -------------------------------------------------------------------------
   1. Create a project at https://supabase.com
   2. Run  supabase/schema.sql  in the SQL Editor
   3. Paste your Project URL and the *anon / publishable* key below
      (Project Settings → API).  NEVER put the service_role key here.
   Leave both empty to run in DEMO MODE (sample data stored in this browser only).
   ========================================================================= */
export const SUPABASE_URL = "https://zfcjarzzzcgygioqtpny.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_fkB-VwIvsJfkKtHNaICh5w_cD6K_-78";

// Bootstrap entries are always available; additional libraries are loaded from the database registry.
export const LIBRARIES = [
  { name: "Main Library", schema: "public" },
];

// Optional: pin the supabase-js build loaded from the CDN.
export const SUPABASE_JS_CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
