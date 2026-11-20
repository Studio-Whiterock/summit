// Build-time settings from .env (see .env.example). Ids come from the Polar dashboard.
const env = import.meta.env;

export const config = {
  polarOrgId: String(env.WXT_POLAR_ORG_ID ?? ''),
  polarPaidBenefitId: String(env.WXT_POLAR_PAID_BENEFIT_ID ?? ''),
  polarTrialBenefitId: String(env.WXT_POLAR_TRIAL_BENEFIT_ID ?? ''),
  buyUrl: String(env.WXT_BUY_URL ?? ''),
  trialUrl: String(env.WXT_TRIAL_URL ?? ''),
  googleClientId: String(env.WXT_GOOGLE_CLIENT_ID ?? ''),
};
