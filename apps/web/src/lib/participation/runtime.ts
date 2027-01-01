import { sandboxActive } from '../public-sandbox';
import defaults from './features.json';
import profile from './sandbox.json';

export const sandboxPolicy = { ...defaults, environments: { ...defaults.environments, public: profile } };

export function hostedModules() {
  return sandboxActive() && process.env.NODE_ENV === 'production' &&
    process.env.NEXT_PUBLIC_JANARK_TRIAL_MODULES === '1' &&
    !!process.env.JANARK_TRIAL_REVIEWER_ID &&
    /^[a-f0-9]{64}$/.test(process.env.JANARK_PREVIEW_MESSAGE_KEY || '') &&
    /^[a-f0-9]{64}$/.test(process.env.JANARK_CURSOR_KEY || '');
}

export function modulesEnabled() {
  return hostedModules() || (process.env.NODE_ENV === 'development' && !!process.env.JANARK_PARTICIPATION_DIR);
}

export function moduleReviewers() {
  return hostedModules() ? [process.env.JANARK_TRIAL_REVIEWER_ID!] : process.env.JANARK_REVIEWER_IDS?.split(',') ?? [];
}
