export const S = { session: null, user: null, profile: null, portal: null, settings: {}, mode: "public" };
export const isAdmin = () => S.profile?.role === "Administrator";
export const school = () => S.settings.school_name || "School Library";
export const setting = (k, d = "") => (S.settings[k] ?? d);
export const numSetting = (k, d = 0) => { const n = Number(S.settings[k]); return Number.isFinite(n) ? n : d; };
