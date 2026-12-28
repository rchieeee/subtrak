/**
 * Resolves a service templateId or custom subscription name to a bundled
 * icon key under public/icons/. Uses word-boundary matching so short names
 * like "max" or "calm" never match unrelated titles such as "iPhone Pro Max".
 */
export const ICON_KEYS = [
  '1password',
  'adobe-cc',
  'amazon-prime',
  'apple-music',
  'apple-one',
  'apple-tv',
  'audible',
  'calm',
  'canva-pro',
  'chatgpt-plus',
  'claude-pro',
  'crunchyroll',
  'cursor-pro',
  'discord-nitro',
  'disney-plus',
  'dropbox',
  'duolingo-super',
  'expressvpn',
  'figma',
  'gemini-advanced',
  'github-copilot',
  'google-one',
  'grammarly',
  'headspace',
  'hulu',
  'icloud-plus',
  'kindle-unlimited',
  'linear',
  'linkedin-premium',
  'mailchimp',
  'max',
  'medium',
  'microsoft-365',
  'midjourney',
  'netflix',
  'nintendo-switch',
  'nordvpn',
  'notion',
  'nytimes',
  'obsidian-sync',
  'paramount-plus',
  'patreon',
  'peacock',
  'perplexity-pro',
  'playstation-plus',
  'proton-unlimited',
  'shopify',
  'slack-pro',
  'soundcloud-go',
  'spotify',
  'strava',
  'substack',
  'supabase-pro',
  'tidal',
  'todoist',
  'twitch-turbo',
  'vercel-pro',
  'xbox-game-pass',
  'x-premium',
  'youtube-premium',
  'zoom-pro',
] as const;

export type ServiceIconKey = (typeof ICON_KEYS)[number];

const ICON_KEY_SET: ReadonlySet<string> = new Set(ICON_KEYS);

const EXACT_ONLY_NEEDLES = new Set(['max']);

const NAME_TO_KEY: [string, ServiceIconKey][] = [
  ['1password', '1password'],
  ['adobe creative', 'adobe-cc'],
  ['adobe cc', 'adobe-cc'],
  ['amazon prime', 'amazon-prime'],
  ['prime video', 'amazon-prime'],
  ['apple music', 'apple-music'],
  ['apple one', 'apple-one'],
  ['apple tv', 'apple-tv'],
  ['audible', 'audible'],
  ['calm', 'calm'],
  ['canva', 'canva-pro'],
  ['chatgpt', 'chatgpt-plus'],
  ['claude', 'claude-pro'],
  ['crunchyroll', 'crunchyroll'],
  ['cursor', 'cursor-pro'],
  ['discord', 'discord-nitro'],
  ['disney', 'disney-plus'],
  ['dropbox', 'dropbox'],
  ['duolingo', 'duolingo-super'],
  ['expressvpn', 'expressvpn'],
  ['figma', 'figma'],
  ['google ai', 'gemini-advanced'],
  ['gemini', 'gemini-advanced'],
  ['github', 'github-copilot'],
  ['google one', 'google-one'],
  ['grammarly', 'grammarly'],
  ['headspace', 'headspace'],
  ['hulu', 'hulu'],
  ['icloud', 'icloud-plus'],
  ['kindle', 'kindle-unlimited'],
  ['linear', 'linear'],
  ['linkedin', 'linkedin-premium'],
  ['mailchimp', 'mailchimp'],
  ['hbo max', 'max'],
  ['hbo', 'max'],
  ['max', 'max'],
  ['medium', 'medium'],
  ['microsoft 365', 'microsoft-365'],
  ['midjourney', 'midjourney'],
  ['netflix', 'netflix'],
  ['nintendo', 'nintendo-switch'],
  ['nordvpn', 'nordvpn'],
  ['notion', 'notion'],
  ['new york times', 'nytimes'],
  ['nytimes', 'nytimes'],
  ['obsidian', 'obsidian-sync'],
  ['paramount', 'paramount-plus'],
  ['patreon', 'patreon'],
  ['peacock', 'peacock'],
  ['perplexity', 'perplexity-pro'],
  ['playstation', 'playstation-plus'],
  ['proton', 'proton-unlimited'],
  ['shopify', 'shopify'],
  ['slack', 'slack-pro'],
  ['soundcloud', 'soundcloud-go'],
  ['spotify', 'spotify'],
  ['strava', 'strava'],
  ['substack', 'substack'],
  ['supabase', 'supabase-pro'],
  ['tidal', 'tidal'],
  ['todoist', 'todoist'],
  ['twitch', 'twitch-turbo'],
  ['vercel', 'vercel-pro'],
  ['xbox', 'xbox-game-pass'],
  ['x premium', 'x-premium'],
  ['twitter', 'x-premium'],
  ['youtube', 'youtube-premium'],
  ['zoom', 'zoom-pro'],
];

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const NEEDLE_REGEXES = new Map<string, RegExp>(
  NAME_TO_KEY.map(([needle]) => [
    needle,
    new RegExp(`(^|[^a-z0-9])${escapeRegExp(needle)}([^a-z0-9]|$)`),
  ])
);

export function resolveIconKey(templateId?: string, name?: string): ServiceIconKey | null {
  if (templateId && ICON_KEY_SET.has(templateId)) {
    return templateId as ServiceIconKey;
  }
  const normalized = (name ?? '').trim().toLowerCase();
  if (!normalized) return null;
  for (const [needle, key] of NAME_TO_KEY) {
    if (normalized === needle) return key;
    if (EXACT_ONLY_NEEDLES.has(needle)) continue;
    const regex = NEEDLE_REGEXES.get(needle);
    if (regex && regex.test(normalized)) {
      return key;
    }
  }
  return null;
}
