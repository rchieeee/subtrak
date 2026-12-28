import React from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';

export type AppIconName =
  | 'add'
  | 'add-circle-outline'
  | 'airplane-outline'
  | 'alert-circle-outline'
  | 'apps-outline'
  | 'arrow-back'
  | 'arrow-forward'
  | 'book-outline'
  | 'calendar'
  | 'calendar-clear-outline'
  | 'calendar-outline'
  | 'checkmark'
  | 'checkmark-circle'
  | 'checkmark-circle-outline'
  | 'chevron-back'
  | 'chevron-down'
  | 'chevron-forward'
  | 'chevron-up'
  | 'close'
  | 'close-circle'
  | 'cloud-done-outline'
  | 'cloud-outline'
  | 'compass-outline'
  | 'create-outline'
  | 'download-outline'
  | 'exit-outline'
  | 'film-outline'
  | 'fitness-outline'
  | 'flash-outline'
  | 'flask-outline'
  | 'game-controller-outline'
  | 'globe-outline'
  | 'hourglass-outline'
  | 'infinite-outline'
  | 'key-outline'
  | 'layers'
  | 'layers-outline'
  | 'mail-outline'
  | 'moon-outline'
  | 'musical-notes-outline'
  | 'notifications-outline'
  | 'open-outline'
  | 'people-outline'
  | 'person-circle-outline'
  | 'pie-chart'
  | 'pie-chart-outline'
  | 'qr-code-outline'
  | 'radio-button-on-outline'
  | 'refresh'
  | 'search'
  | 'settings'
  | 'settings-outline'
  | 'shield-checkmark-outline'
  | 'shield-half-outline'
  | 'sparkles-outline'
  | 'speedometer-outline'
  | 'sunny-outline'
  | 'table-outline'
  | 'swap-vertical'
  | 'trash-outline'
  | 'trending-up-outline'
  | 'trophy-outline'
  | 'upload-outline'
  | 'volume-high-outline'
  | 'volume-mute-outline';

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  accessibilityElementsHidden?: boolean;
  importantForAccessibility?: 'auto' | 'yes' | 'no' | 'no-hide-descendants';
}

export function AppIcon({
  name,
  size = 18,
  color = '#151515',
  strokeWidth = 1.6,
  accessibilityElementsHidden = true,
  importantForAccessibility = 'no',
}: AppIconProps) {
  const strokeProps = {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none' as const,
  };

  const renderGlyph = () => {
    switch (name) {
      case 'add':
        return <Path d="M12 4.5v15m7.5-7.5h-15" {...strokeProps} />;
      case 'add-circle-outline':
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...strokeProps} />
            <Path d="M12 9v6m3-3H9" {...strokeProps} />
          </>
        );
      case 'airplane-outline':
        // A plane seen from above, nose up.
        return (
          <Path
            d="M12 2.75c.83 0 1.5.67 1.5 1.5V9.5l7.25 4.5v2l-7.25-2.25v4.5l2 1.5v1.75L12 20.5l-3.5 1v-1.75l2-1.5v-4.5L3.25 16v-2l7.25-4.5V4.25c0-.83.67-1.5 1.5-1.5Z"
            {...strokeProps}
          />
        );
      case 'alert-circle-outline':
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...strokeProps} />
            <Path d="M12 8.25v4.5" {...strokeProps} />
            <Circle cx="12" cy="15.75" r="0.8" fill={color} />
          </>
        );
      case 'apps-outline':
        return (
          <>
            <Rect x="4.5" y="4.5" width="6" height="6" rx="1.5" {...strokeProps} />
            <Rect x="13.5" y="4.5" width="6" height="6" rx="1.5" {...strokeProps} />
            <Rect x="4.5" y="13.5" width="6" height="6" rx="1.5" {...strokeProps} />
            <Rect x="13.5" y="13.5" width="6" height="6" rx="1.5" {...strokeProps} />
          </>
        );
      case 'arrow-back':
        return (
          <Path d="M10.5 19.5 3 12m0 0 7.5-7.5M3 12h18" {...strokeProps} />
        );
      case 'arrow-forward':
        return (
          <Path d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" {...strokeProps} />
        );
      case 'book-outline':
        return (
          <>
            <Path
              d="M4 5.5A2.5 2.5 0 0 1 6.5 3H12v17H6.5A2.5 2.5 0 0 0 4 21.5V5.5z"
              {...strokeProps}
            />
            <Path
              d="M20 5.5A2.5 2.5 0 0 0 17.5 3H12v17h5.5a2.5 2.5 0 0 1 2.5 1.5V5.5z"
              {...strokeProps}
            />
          </>
        );
      case 'calendar':
        return (
          <>
            <Path
              d="M6.75 2.25v2.25m10.5-2.25v2.25"
              stroke={color}
              strokeWidth={1.8}
              strokeLinecap="round"
            />
            <Path
              d="M3.75 7.5A2.25 2.25 0 0 1 6 5.25h12A2.25 2.25 0 0 1 20.25 7.5v11.25A2.25 2.25 0 0 1 18 21H6a2.25 2.25 0 0 1-2.25-2.25V7.5Z"
              fill={color}
            />
            <Line
              x1="6.75"
              y1="9.75"
              x2="17.25"
              y2="9.75"
              stroke="#FFFFFF"
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          </>
        );
      case 'calendar-outline':
        return (
          <Path
            d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
            {...strokeProps}
          />
        );
      case 'calendar-clear-outline':
        return (
          <>
            <Path
              d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
              {...strokeProps}
            />
            <Line x1="9" y1="15" x2="15" y2="15" {...strokeProps} />
          </>
        );
      case 'checkmark':
        return <Path d="m4.5 12.75 6 6 9-13.5" {...strokeProps} />;
      case 'checkmark-circle':
        return (
          <>
            <Circle cx="12" cy="12" r="9.5" fill={color} />
            <Path
              d="m8.75 12.25 2.25 2.25 4.5-4.75"
              stroke="#FFFFFF"
              strokeWidth={1.85}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </>
        );
      case 'checkmark-circle-outline':
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...strokeProps} />
            <Path d="m9 12.5 2 2 4.25-4.5" {...strokeProps} />
          </>
        );
      case 'chevron-back':
        return <Path d="M15.75 19.5 8.25 12l7.5-7.5" {...strokeProps} />;
      case 'chevron-down':
        return <Path d="m19.5 8.25-7.5 7.5-7.5-7.5" {...strokeProps} />;
      case 'chevron-forward':
        return <Path d="m8.25 4.5 7.5 7.5-7.5 7.5" {...strokeProps} />;
      case 'chevron-up':
        return <Path d="m4.5 15.75 7.5-7.5 7.5 7.5" {...strokeProps} />;
      case 'close':
        return <Path d="M6 18 18 6M6 6l12 12" {...strokeProps} />;
      case 'close-circle':
        return (
          <>
            <Circle cx="12" cy="12" r="9.5" fill={color} />
            <Path
              d="M9.5 9.5l5 5m0-5l-5 5"
              stroke="#FFFFFF"
              strokeWidth={1.75}
              strokeLinecap="round"
              fill="none"
            />
          </>
        );
      case 'cloud-done-outline':
        return (
          <>
            <Path
              d="M7 18.5h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.1 9.2 3.8 3.8 0 0 0 7 18.5z"
              {...strokeProps}
            />
            <Polyline points="9.5 13.8 11.4 15.6 15 12" {...strokeProps} />
          </>
        );
      case 'cloud-outline':
        return (
          <Path
            d="M7 18.5h10a4 4 0 0 0 .8-7.9A5.5 5.5 0 0 0 7.1 9.2 3.8 3.8 0 0 0 7 18.5z"
            {...strokeProps}
          />
        );
      case 'compass-outline':
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...strokeProps} />
            <Path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" {...strokeProps} />
          </>
        );
      case 'create-outline':
        return (
          <Path
            d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10"
            {...strokeProps}
          />
        );
      case 'download-outline':
        return (
          <Path
            d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 12 12 16.5m0 0L7.5 12m4.5 4.5V3"
            {...strokeProps}
          />
        );
      case 'exit-outline':
        return (
          <Path
            d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9"
            {...strokeProps}
          />
        );
      case 'film-outline':
        return (
          <>
            <Rect x="3" y="4.5" width="18" height="15" rx="2" {...strokeProps} />
            <Line x1="7.5" y1="4.5" x2="7.5" y2="19.5" {...strokeProps} />
            <Line x1="16.5" y1="4.5" x2="16.5" y2="19.5" {...strokeProps} />
            <Line x1="3" y1="9.5" x2="7.5" y2="9.5" {...strokeProps} />
            <Line x1="3" y1="14.5" x2="7.5" y2="14.5" {...strokeProps} />
            <Line x1="16.5" y1="9.5" x2="21" y2="9.5" {...strokeProps} />
            <Line x1="16.5" y1="14.5" x2="21" y2="14.5" {...strokeProps} />
          </>
        );
      case 'fitness-outline':
        return (
          <Path
            d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z"
            {...strokeProps}
          />
        );
      case 'flash-outline':
        return (
          <Path
            d="m3.75 13.5 10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75Z"
            {...strokeProps}
          />
        );
      case 'flask-outline':
        return (
          <Path
            d="M9.75 3.104v5.714a2.25 2.25 0 0 1-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 0 1 4.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0 1 12 15a9.065 9.065 0 0 0-6.23-.693L5 14.5m14.8.8 1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0 1 12 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"
            {...strokeProps}
          />
        );
      case 'game-controller-outline':
        return (
          <>
            <Path
              d="M6.5 9h11a3.5 3.5 0 0 1 3.4 4.2l-.7 3.3a2.5 2.5 0 0 1-4.3 1.2L14 15.5h-4l-1.9 2.2a2.5 2.5 0 0 1-4.3-1.2l-.7-3.3A3.5 3.5 0 0 1 6.5 9z"
              {...strokeProps}
            />
            <Line x1="8" y1="12" x2="8" y2="14" {...strokeProps} />
            <Line x1="7" y1="13" x2="9" y2="13" {...strokeProps} />
            <Circle cx="16" cy="12.5" r="0.7" fill={color} />
          </>
        );
      case 'globe-outline':
        return (
          <Path
            d="M12 21a9.004 9.004 0 0 0 8.716-6.747M12 21a9.004 9.004 0 0 1-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 0 1 7.843 4.582M12 3a8.997 8.997 0 0 0-7.843 4.582m15.686 0A11.953 11.953 0 0 1 12 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0 1 21 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0 1 12 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 0 1 3 12c0-1.605.42-3.113 1.157-4.418"
            {...strokeProps}
          />
        );
      case 'hourglass-outline':
        return (
          <>
            <Line x1="6.5" y1="3.5" x2="17.5" y2="3.5" {...strokeProps} />
            <Line x1="6.5" y1="20.5" x2="17.5" y2="20.5" {...strokeProps} />
            <Path
              d="M8 3.5v3.2a4.2 4.2 0 0 0 1.7 3.4L12 12l2.3-1.9A4.2 4.2 0 0 0 16 6.7V3.5"
              {...strokeProps}
            />
            <Path
              d="M8 20.5v-3.2a4.2 4.2 0 0 1 1.7-3.4L12 12l2.3 1.9a4.2 4.2 0 0 1 1.7 3.4v3.2"
              {...strokeProps}
            />
          </>
        );
      case 'infinite-outline':
        return (
          <Path
            d="M18.2 8.5a3.5 3.5 0 0 1 0 7c-2.8 0-4.6-3.5-6.2-3.5s-3.4-3.5-6.2-3.5a3.5 3.5 0 0 0 0 7c2.8 0 4.6-3.5 6.2-3.5s3.4-3.5 6.2-3.5z"
            {...strokeProps}
          />
        );
      case 'key-outline':
        return (
          <Path
            d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z"
            {...strokeProps}
          />
        );
      case 'layers':
        return (
          <>
            <Path
              d="M12 2.25 21.75 7.5 12 12.75 2.25 7.5 12 2.25Z"
              fill={color}
              stroke={color}
              strokeWidth={1.4}
              strokeLinejoin="round"
            />
            <Path d="M2.25 12 12 17.25 21.75 12" {...strokeProps} />
            <Path d="M2.25 16.5 12 21.75 21.75 16.5" {...strokeProps} />
          </>
        );
      case 'layers-outline':
        return (
          <Path
            d="M6.429 9.75 2.25 12l4.179 2.25m0-4.5 5.571 3 5.571-3m-11.142 0L2.25 7.5 12 2.25l9.75 5.25-4.179 2.25m0 0L21.75 12l-4.179 2.25m0 0 4.179 2.25L12 21.75 2.25 16.5l4.179-2.25m11.142 0-5.571 3-5.571-3"
            {...strokeProps}
          />
        );
      case 'moon-outline':
        return (
          <Path
            d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z"
            {...strokeProps}
          />
        );
      case 'musical-notes-outline':
        return (
          <Path
            d="m9 9 10.5-3m0 6.553v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 1 1-.99-3.467l2.31-.66a2.25 2.25 0 0 0 1.632-2.163Zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 0 1-1.632 2.163l-1.32.377a1.803 1.803 0 0 1-.99-3.467l2.31-.66A2.25 2.25 0 0 0 9 15.553Z"
            {...strokeProps}
          />
        );
      case 'notifications-outline':
        return (
          <Path
            d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
            {...strokeProps}
          />
        );
      case 'open-outline':
        return (
          <Path
            d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
            {...strokeProps}
          />
        );
      case 'person-circle-outline':
        return (
          <>
            <Circle cx="12" cy="12" r="9" {...strokeProps} />
            <Circle cx="12" cy="10" r="3" {...strokeProps} />
            <Path d="M6.2 18.6a6.6 6.6 0 0 1 11.6 0" {...strokeProps} />
          </>
        );
      case 'mail-outline':
        return (
          <>
            <Rect x="3" y="5.25" width="18" height="13.5" rx="2.25" {...strokeProps} />
            <Polyline points="3.75 6.75 12 12.75 20.25 6.75" {...strokeProps} />
          </>
        );
      case 'people-outline':
        return (
          <Path
            d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z"
            {...strokeProps}
          />
        );
      case 'pie-chart':
        return (
          <>
            <Path d="M10.5 6a7.5 7.5 0 1 0 7.5 7.5h-7.5V6Z" fill={color} />
            <Path d="M13.5 10.5H21A7.5 7.5 0 0 0 13.5 3v7.5Z" fill={color} opacity={0.75} />
          </>
        );
      case 'pie-chart-outline':
        return (
          <>
            <Path d="M10.5 6a7.5 7.5 0 1 0 7.5 7.5h-7.5V6Z" {...strokeProps} />
            <Path d="M13.5 10.5H21A7.5 7.5 0 0 0 13.5 3v7.5Z" {...strokeProps} />
          </>
        );
      case 'qr-code-outline':
        return (
          <Path
            d="M3.75 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 3.75 9.375v-4.5ZM3.75 14.625c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5a1.125 1.125 0 0 1-1.125-1.125v-4.5ZM13.5 4.875c0-.621.504-1.125 1.125-1.125h4.5c.621 0 1.125.504 1.125 1.125v4.5c0 .621-.504 1.125-1.125 1.125h-4.5A1.125 1.125 0 0 1 13.5 9.375v-4.5ZM13.5 13.5h1.5v1.5h-1.5V13.5Zm1.5 1.5h1.5v1.5H15V15Zm1.5-1.5h1.5v1.5h-1.5V13.5Zm0 3h1.5v1.5h-1.5V16.5Zm-3 0h1.5v1.5h-1.5V16.5Zm1.5 1.5h1.5v1.5H15V18Zm3-1.5h1.5v1.5H18V16.5Zm0 3h1.5v1.5H18V19.5Zm-3 0h1.5v1.5H15V19.5Z"
            {...strokeProps}
          />
        );
      case 'radio-button-on-outline':
        return (
          <>
            <Circle cx="12" cy="12" r="8.5" {...strokeProps} />
            <Circle cx="12" cy="12" r="3.5" fill={color} />
          </>
        );
      case 'refresh':
        return (
          <Path
            d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0 3.181 3.183a8.25 8.25 0 0 0 13.803-3.7M4.031 9.865a8.25 8.25 0 0 1 13.803-3.7l3.181 3.182m0-4.991v4.99"
            {...strokeProps}
          />
        );
      case 'search':
        return (
          <>
            <Circle cx="10.5" cy="10.5" r="7" {...strokeProps} />
            <Path d="m15.75 15.75 5 5" {...strokeProps} />
          </>
        );
      case 'settings':
        return (
          <>
            <Path
              d="M3.75 6H7.5m3 0h9.75M3.75 12h9.75m3 0h3.75M3.75 18H7.5m3 0h9.75"
              {...strokeProps}
            />
            <Circle cx="9" cy="6" r="2.2" fill={color} />
            <Circle cx="15" cy="12" r="2.2" fill={color} />
            <Circle cx="9" cy="18" r="2.2" fill={color} />
          </>
        );
      case 'settings-outline':
        return (
          <Path
            d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0h9.75"
            {...strokeProps}
          />
        );
      case 'shield-checkmark-outline':
        return (
          <Path
            d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
            {...strokeProps}
          />
        );
      case 'shield-half-outline':
        return (
          <>
            <Path
              d="M12 2.714A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z"
              {...strokeProps}
            />
            <Line x1="12" y1="3" x2="12" y2="21" {...strokeProps} />
          </>
        );
      case 'sparkles-outline':
        return (
          <Path
            d="M9.813 15.904 9 18.75l-.813-2.846a4.5 4.5 0 0 0-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 0 0 3.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 0 0 3.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 0 0-3.09 3.09ZM18.259 8.715 18 9.75l-.259-1.035a3.375 3.375 0 0 0-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 0 0 2.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 0 0 2.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 0 0-2.456 2.456ZM16.894 20.567 16.5 21.75l-.394-1.183a2.25 2.25 0 0 0-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 0 0 1.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 0 0 1.423 1.423l1.183.394-1.183.394a2.25 2.25 0 0 0-1.423 1.423Z"
            {...strokeProps}
          />
        );
      case 'speedometer-outline':
        return (
          <>
            <Path d="M4.6 17.5a9.5 9.5 0 1 1 14.8 0" {...strokeProps} />
            <Line x1="12" y1="13" x2="16" y2="9" {...strokeProps} />
            <Circle cx="12" cy="13.5" r="1.4" fill={color} />
          </>
        );
      case 'sunny-outline':
        return (
          <Path
            d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z"
            {...strokeProps}
          />
        );
      case 'swap-vertical':
        return (
          <Path
            d="M3 7.5 7.5 3m0 0L12 7.5M7.5 3v13.5m13.5 0L16.5 21m0 0L12 16.5m4.5 4.5V7.5"
            {...strokeProps}
          />
        );
      case 'trash-outline':
        return (
          <Path
            d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
            {...strokeProps}
          />
        );
      case 'table-outline':
        return (
          <>
            <Rect x="3.75" y="4.5" width="16.5" height="15" rx="2" {...strokeProps} />
            <Line x1="3.75" y1="9.5" x2="20.25" y2="9.5" {...strokeProps} />
            <Line x1="3.75" y1="14.5" x2="20.25" y2="14.5" {...strokeProps} />
            <Line x1="9.5" y1="9.5" x2="9.5" y2="19.5" {...strokeProps} />
          </>
        );
      case 'trending-up-outline':
        return (
          <Path
            d="M2.25 18 9 11.25l4.306 4.306a11.95 11.95 0 0 1 5.814-5.518l2.74-1.22m0 0-5.94-2.281m5.94 2.28-2.28 5.941"
            {...strokeProps}
          />
        );
      case 'trophy-outline':
        return (
          <>
            <Path d="M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0V4z" {...strokeProps} />
            <Path
              d="M7.5 5.5H4.8a1.8 1.8 0 0 0-1.8 1.8v.7a3.5 3.5 0 0 0 3.5 3.5h1.2"
              {...strokeProps}
            />
            <Path
              d="M16.5 5.5h2.7a1.8 1.8 0 0 1 1.8 1.8v.7a3.5 3.5 0 0 1-3.5 3.5h-1.2"
              {...strokeProps}
            />
            <Line x1="12" y1="14" x2="12" y2="19.5" {...strokeProps} />
            <Line x1="8" y1="19.5" x2="16" y2="19.5" {...strokeProps} />
          </>
        );
      case 'upload-outline':
        return (
          <Path
            d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5"
            {...strokeProps}
          />
        );
      case 'volume-high-outline':
        return (
          <Path
            d="M19.114 5.636a9 9 0 0 1 0 12.728M16.463 8.288a5.25 5.25 0 0 1 0 7.424M6.75 8.25l4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z"
            {...strokeProps}
          />
        );
      case 'volume-mute-outline':
        return (
          <Path
            d="M17.25 9.75 19.5 12m0 0 2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6 4.72-4.72a.75.75 0 0 1 1.28.53v15.88a.75.75 0 0 1-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.009 9.009 0 0 1 2.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75Z"
            {...strokeProps}
          />
        );
    }
  };

  const a11yProps =
    Platform.OS === 'web'
      ? accessibilityElementsHidden
        ? ({ 'aria-hidden': true } as const)
        : {}
      : ({
          accessibilityElementsHidden,
          importantForAccessibility,
        } as const);

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      {...a11yProps}
    >
      {renderGlyph()}
    </Svg>
  );
}
