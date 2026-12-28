import React from 'react';
import {
  Image,
  Platform,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from 'react-native';
import { resolveIconKey, type ServiceIconKey } from '../lib/serviceIconKey';
import { FONT_SANS, useTheme } from '../theme/theme';
import { AppIcon } from './ui/AppIcon';

export { resolveIconKey };

interface ServiceBadgeProps {
  iconText: string;
  color: string;
  size?: number;
  templateId?: string;
  name?: string;
}

const WEB_ICON_URIS: Record<ServiceIconKey, string> = {
  '1password': '/icons/1password.jpg',
  'adobe-cc': '/icons/adobe-cc.jpg',
  'amazon-prime': '/icons/amazon-prime.jpg',
  'apple-music': '/icons/apple-music.jpg',
  'apple-one': '/icons/apple-one.jpg',
  'apple-tv': '/icons/apple-tv.jpg',
  audible: '/icons/audible.jpg',
  calm: '/icons/calm.jpg',
  'canva-pro': '/icons/canva.jpg',
  'chatgpt-plus': '/icons/chatgpt.jpg',
  'claude-pro': '/icons/claude-pro.jpg',
  crunchyroll: '/icons/crunchyroll.jpg',
  'cursor-pro': '/icons/cursor-pro.png',
  'discord-nitro': '/icons/discord-nitro.jpg',
  'disney-plus': '/icons/disney-plus.jpg',
  dropbox: '/icons/dropbox.jpg',
  'duolingo-super': '/icons/duolingo-super.jpg',
  expressvpn: '/icons/expressvpn.jpg',
  figma: '/icons/figma.jpg',
  'gemini-advanced': '/icons/gemini-advanced.jpg',
  'github-copilot': '/icons/github-copilot.jpg',
  'google-one': '/icons/google-one.jpg',
  grammarly: '/icons/grammarly.jpg',
  headspace: '/icons/headspace.jpg',
  hulu: '/icons/hulu.jpg',
  'icloud-plus': '/icons/icloud-plus.jpg',
  'kindle-unlimited': '/icons/kindle-unlimited.jpg',
  linear: '/icons/linear.jpg',
  'linkedin-premium': '/icons/linkedin-premium.jpg',
  mailchimp: '/icons/mailchimp.jpg',
  max: '/icons/max.jpg',
  medium: '/icons/medium.jpg',
  'microsoft-365': '/icons/microsoft-365.jpg',
  midjourney: '/icons/midjourney.png',
  netflix: '/icons/netflix.jpg',
  'nintendo-switch': '/icons/nintendo-switch.jpg',
  nordvpn: '/icons/nordvpn.jpg',
  notion: '/icons/notion.jpg',
  nytimes: '/icons/nytimes.jpg',
  'obsidian-sync': '/icons/obsidian-sync.jpg',
  'paramount-plus': '/icons/paramount-plus.jpg',
  patreon: '/icons/patreon.jpg',
  peacock: '/icons/peacock.jpg',
  'perplexity-pro': '/icons/perplexity-pro.jpg',
  'playstation-plus': '/icons/playstation-plus.jpg',
  'proton-unlimited': '/icons/proton-unlimited.jpg',
  shopify: '/icons/shopify.jpg',
  'slack-pro': '/icons/slack-pro.jpg',
  'soundcloud-go': '/icons/soundcloud-go.jpg',
  spotify: '/icons/spotify.jpg',
  strava: '/icons/strava.jpg',
  substack: '/icons/substack.jpg',
  'supabase-pro': '/icons/supabase-pro.png',
  tidal: '/icons/tidal.jpg',
  todoist: '/icons/todoist.jpg',
  'twitch-turbo': '/icons/twitch-turbo.jpg',
  'vercel-pro': '/icons/vercel-pro.png',
  'xbox-game-pass': '/icons/xbox-game-pass.jpg',
  'x-premium': '/icons/x-premium.jpg',
  'youtube-premium': '/icons/youtube.jpg',
  'zoom-pro': '/icons/zoom-pro.jpg',
};

const NATIVE_ICON_SOURCES: Record<ServiceIconKey, ImageSourcePropType> = {
  '1password': require('../../public/icons/1password.jpg'),
  'adobe-cc': require('../../public/icons/adobe-cc.jpg'),
  'amazon-prime': require('../../public/icons/amazon-prime.jpg'),
  'apple-music': require('../../public/icons/apple-music.jpg'),
  'apple-one': require('../../public/icons/apple-one.jpg'),
  'apple-tv': require('../../public/icons/apple-tv.jpg'),
  audible: require('../../public/icons/audible.jpg'),
  calm: require('../../public/icons/calm.jpg'),
  'canva-pro': require('../../public/icons/canva.jpg'),
  'chatgpt-plus': require('../../public/icons/chatgpt.jpg'),
  'claude-pro': require('../../public/icons/claude-pro.jpg'),
  crunchyroll: require('../../public/icons/crunchyroll.jpg'),
  'cursor-pro': require('../../public/icons/cursor-pro.png'),
  'discord-nitro': require('../../public/icons/discord-nitro.jpg'),
  'disney-plus': require('../../public/icons/disney-plus.jpg'),
  dropbox: require('../../public/icons/dropbox.jpg'),
  'duolingo-super': require('../../public/icons/duolingo-super.jpg'),
  expressvpn: require('../../public/icons/expressvpn.jpg'),
  figma: require('../../public/icons/figma.jpg'),
  'gemini-advanced': require('../../public/icons/gemini-advanced.jpg'),
  'github-copilot': require('../../public/icons/github-copilot.jpg'),
  'google-one': require('../../public/icons/google-one.jpg'),
  grammarly: require('../../public/icons/grammarly.jpg'),
  headspace: require('../../public/icons/headspace.jpg'),
  hulu: require('../../public/icons/hulu.jpg'),
  'icloud-plus': require('../../public/icons/icloud-plus.jpg'),
  'kindle-unlimited': require('../../public/icons/kindle-unlimited.jpg'),
  linear: require('../../public/icons/linear.jpg'),
  'linkedin-premium': require('../../public/icons/linkedin-premium.jpg'),
  mailchimp: require('../../public/icons/mailchimp.jpg'),
  max: require('../../public/icons/max.jpg'),
  medium: require('../../public/icons/medium.jpg'),
  'microsoft-365': require('../../public/icons/microsoft-365.jpg'),
  midjourney: require('../../public/icons/midjourney.png'),
  netflix: require('../../public/icons/netflix.jpg'),
  'nintendo-switch': require('../../public/icons/nintendo-switch.jpg'),
  nordvpn: require('../../public/icons/nordvpn.jpg'),
  notion: require('../../public/icons/notion.jpg'),
  nytimes: require('../../public/icons/nytimes.jpg'),
  'obsidian-sync': require('../../public/icons/obsidian-sync.jpg'),
  'paramount-plus': require('../../public/icons/paramount-plus.jpg'),
  patreon: require('../../public/icons/patreon.jpg'),
  peacock: require('../../public/icons/peacock.jpg'),
  'perplexity-pro': require('../../public/icons/perplexity-pro.jpg'),
  'playstation-plus': require('../../public/icons/playstation-plus.jpg'),
  'proton-unlimited': require('../../public/icons/proton-unlimited.jpg'),
  shopify: require('../../public/icons/shopify.jpg'),
  'slack-pro': require('../../public/icons/slack-pro.jpg'),
  'soundcloud-go': require('../../public/icons/soundcloud-go.jpg'),
  spotify: require('../../public/icons/spotify.jpg'),
  strava: require('../../public/icons/strava.jpg'),
  substack: require('../../public/icons/substack.jpg'),
  'supabase-pro': require('../../public/icons/supabase-pro.png'),
  tidal: require('../../public/icons/tidal.jpg'),
  todoist: require('../../public/icons/todoist.jpg'),
  'twitch-turbo': require('../../public/icons/twitch-turbo.jpg'),
  'vercel-pro': require('../../public/icons/vercel-pro.png'),
  'xbox-game-pass': require('../../public/icons/xbox-game-pass.jpg'),
  'x-premium': require('../../public/icons/x-premium.jpg'),
  'youtube-premium': require('../../public/icons/youtube.jpg'),
  'zoom-pro': require('../../public/icons/zoom-pro.jpg'),
};

export function ServiceBadge({
  iconText,
  color,
  size = 36,
  templateId,
  name,
}: ServiceBadgeProps) {
  const { colors, isDark } = useTheme();
  const cleanText = (iconText || 'SB').slice(0, 2).toUpperCase();
  const fontSize = Math.max(9, Math.round(size * 0.34));
  const dotSize = Math.max(6, Math.round(size * 0.22));
  const iconKey = resolveIconKey(templateId, name);
  const isGenericGym =
    templateId === 'gym-membership' ||
    (name ?? '').trim().toLowerCase() === 'gym membership';

  const decorativeProps =
    Platform.OS === 'web'
      ? ({ 'aria-hidden': true } as const)
      : ({
          accessibilityElementsHidden: true,
          importantForAccessibility: 'no-hide-descendants' as const,
        } as const);

  if (iconKey) {
    const iconRadius = Math.max(4, Math.round(size * 0.23));
    const source: ImageSourcePropType =
      Platform.OS === 'web'
        ? { uri: WEB_ICON_URIS[iconKey] }
        : NATIVE_ICON_SOURCES[iconKey];

    return (
      <View
        style={[
          styles.iconFrame,
          {
            width: size,
            height: size,
            borderRadius: iconRadius,
          },
        ]}
        {...decorativeProps}
      >
        <Image
          source={source}
          style={{
            width: size,
            height: size,
            borderRadius: iconRadius,
          }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <View
          pointerEvents="none"
          style={[
            styles.iconRing,
            {
              borderRadius: iconRadius,
              borderWidth: size <= 22 ? 0.75 : 1,
              borderColor: isDark
                ? 'rgba(255, 255, 255, 0.14)'
                : 'rgba(20, 20, 19, 0.10)',
            },
          ]}
        />
      </View>
    );
  }

  const badgeRadius = Math.max(4, Math.round(size * 0.25));

  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          borderRadius: badgeRadius,
          backgroundColor: colors.surfaceSubtle,
          borderColor: colors.badgeRing,
        },
      ]}
      {...decorativeProps}
    >
      {isGenericGym ? (
        <AppIcon
          name="fitness-outline"
          size={Math.round(size * 0.54)}
          color={color || colors.warning}
        />
      ) : (
        <Text
          style={[
            styles.label,
            {
              fontSize,
              color: colors.text,
              fontFamily: FONT_SANS,
            },
          ]}
        >
          {cleanText}
        </Text>
      )}
      {size >= 24 ? (
        <View
          style={[
            styles.dot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: color || colors.accent,
              borderColor: colors.surface,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  iconFrame: {
    flexShrink: 0,
    position: 'relative',
    overflow: 'hidden',
  },
  iconRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    borderWidth: 1,
    position: 'relative',
  },
  label: {
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  dot: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    borderWidth: 1.5,
  },
});
