import defaults from './features.json' with { type: 'json' };

const shape = defaults.environments.development;
const exact = (value, template) => value && typeof value === 'object' &&
  Object.keys(value).length === Object.keys(template).length &&
  Object.keys(template).every(k => Object.hasOwn(value, k));
function current(profile, now) {
  if (!exact(profile, shape)) return false;
  for (const key of ['communities', 'events']) {
    if (!exact(profile[key], shape[key]) ||
        !Object.values(profile[key]).every(v => typeof v === 'boolean')) return false;
  }
  if (typeof profile.privacyExits !== "boolean") return false;
  const times = [profile.issuedAt, profile.expiresAt];
  if (!times.every(t => typeof t === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t))) return false;
  return Date.parse(times[0]) <= now && now < Date.parse(times[1]);
}

// Inputs come exclusively from trusted server deployment and session state.
// These are capability ceilings. Never substitute them for resource authorisation.
export function capabilities({ policy = defaults, deployment, tester = false, platform, now = Date.now() }) {
  const denied = { communities: {}, events: {}, bridge: false };
  if (!exact(policy, defaults) || policy.version !== 'participation.v1' ||
      !exact(policy.environments, defaults.environments) ||
      !['development','internal','public'].includes(deployment) ||
      (deployment === 'internal' && tester !== true)) return denied;
  const profile = policy.environments[deployment];
  if (!current(profile, now) || !platform) return denied;
  const writes = platform.publicWrites === true && platform.auth === true;
  if(platform.flags!==true || platform.moderation!==true) return {...denied,exits:writes && profile.privacyExits};
  const c = profile.communities;
  const e = profile.events;
  const moderation = writes && c.moderation;
  const management = moderation && c.management;
  const membership = moderation && c.browse && c.membership;
  const associations = moderation && c.browse && c.associations;
  const review = writes && e.review;
  const publication = review && e.publication && platform.publishing === true;
  const bridge = c.browse && e.browse && c.eventLinks && e.communityLinks;
  return {
    exits: writes && profile.privacyExits,
    communities: {
      browse: c.browse, discoverySearch: c.browse && c.discoverySearch,
      moderation, management, membership, approvals: membership && c.approvals,
      follow: c.browse && writes && c.follow && platform.follows === true,
      posting: associations && membership && c.posting && platform.publishing === true,
      requests: management && c.requests, ownership: management && c.ownership,
      resources: management && c.resources, announcements: management && c.announcements, associations, pins: associations && c.pins, eventLinks: bridge,
    },
    events: {
      browse: e.browse, search: e.browse && e.search, review, publication,
      submissions: review && e.submissions && platform.publishing === true,
      updates: publication && e.updates, records: e.browse && e.records,
      registration: e.browse && writes && e.registration,
      privatePreferences: writes && e.browse && e.privatePreferences,
      sensitiveRegistration: false, communityLinks: bridge,
      outcomes: publication && e.outcomes,
    },
    bridge,
  };
}
