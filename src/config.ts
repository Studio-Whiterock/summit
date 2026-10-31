// Build-time settings from .env (see .env.example). Ids come from the Lemon Squeezy dashboard.
const env = import.meta.env;

export const config = {
  lsStoreId: Number(env.WXT_LS_STORE_ID ?? 0),
  lsPaidProductId: Number(env.WXT_LS_PAID_PRODUCT_ID ?? 0),
  lsTrialProductId: Number(env.WXT_LS_TRIAL_PRODUCT_ID ?? 0),
  buyUrl: String(env.WXT_BUY_URL ?? ''),
  trialUrl: String(env.WXT_TRIAL_URL ?? ''),
  googleClientId: String(env.WXT_GOOGLE_CLIENT_ID ?? ''),
};
