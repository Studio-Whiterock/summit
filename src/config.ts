// Build-time settings from .env (see .env.example).
const env = import.meta.env;

export const config = {
  googleClientId: String(env.WXT_GOOGLE_CLIENT_ID ?? ''),
};
