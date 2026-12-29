import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import React, { type PropsWithChildren } from 'react';

const SW_REGISTER_SCRIPT = `
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
  });
}
`;

const SW_DEV_CLEANUP_SCRIPT = `
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(function (regs) {
    regs.forEach(function (r) { r.unregister(); });
  }).catch(function () {});
}
`;

const BASELINE_CSS = `
html, body, #root {
  min-height: 100dvh;
  background-color: #F2F2F7;
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  -webkit-text-size-adjust: 100%;
  -webkit-tap-highlight-color: transparent;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
@media (prefers-color-scheme: dark) {
  html, body, #root {
    background-color: #000000;
  }
}
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  [data-frosted][data-theme="light"] {
    background-color: #FFFFFF !important;
  }
  [data-frosted="bar"][data-theme="light"] {
    background-color: #F2F2F7 !important;
  }
  [data-frosted][data-theme="dark"] {
    background-color: #1C1C1E !important;
  }
  [data-frosted="bar"][data-theme="dark"] {
    background-color: #000000 !important;
  }
}
@media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
  [data-frosted] {
    backdrop-filter: none !important;
    -webkit-backdrop-filter: none !important;
  }
  [data-frosted][data-theme="light"] {
    background-color: #FFFFFF !important;
  }
  [data-frosted="bar"][data-theme="light"] {
    background-color: #F2F2F7 !important;
  }
  [data-frosted][data-theme="dark"] {
    background-color: #1C1C1E !important;
  }
  [data-frosted="bar"][data-theme="dark"] {
    background-color: #000000 !important;
  }
}
@media (prefers-contrast: more) {
  [data-frosted][data-theme="light"] {
    border-color: rgba(0, 0, 0, 0.35) !important;
  }
  [data-frosted][data-theme="dark"] {
    border-color: rgba(255, 255, 255, 0.40) !important;
  }
}
[role="heading"], h1, h2, h3 {
  text-wrap: balance;
}
p {
  text-wrap: pretty;
}
::selection {
  background-color: rgba(36, 138, 61, 0.22);
  color: inherit;
}
*:focus-visible {
  outline: 2px solid #248A3D;
  outline-offset: 2px;
  border-radius: 8px;
}
@media (prefers-color-scheme: dark) {
  *:focus-visible {
    outline-color: #30D158;
  }
}
html[data-theme="dark"] *:focus-visible {
  outline-color: #30D158;
}
html[data-theme="light"] *:focus-visible {
  outline-color: #248A3D;
}
[role="button"], button, a {
  transition: background-color 140ms cubic-bezier(0.22, 1, 0.36, 1), border-color 140ms cubic-bezier(0.22, 1, 0.36, 1), color 140ms ease-out, opacity 140ms ease-out, box-shadow 140ms ease-out;
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;

export default function Root({ children }: PropsWithChildren) {
  const { htmlAttributes, bodyAttributes, headNodes, bodyNodes } =
    useServerDocumentContext();

  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <title>Subtrak · Subscription tracker</title>
        <meta
          name="description"
          content="See every subscription you pay for, what charges next, and which free trials are about to end."
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content="#F2F2F7"
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content="#000000"
        />
        <meta name="application-name" content="Subtrak" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta
          name="apple-mobile-web-app-status-bar-style"
          content="black-translucent"
        />
        <meta name="apple-mobile-web-app-title" content="Subtrak" />
        <meta property="og:site_name" content="Subtrak" />
        <meta property="og:url" content="https://getsubtrak.vercel.app/" />
        <meta
          property="og:title"
          content="Subtrak · Subscription tracker"
        />
        <meta
          property="og:description"
          content="See every subscription you pay for, what charges next, and which free trials are about to end."
        />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="https://getsubtrak.vercel.app/icon-512.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content="Subtrak · Subscription tracker"
        />
        <meta
          name="twitter:description"
          content="Install Subtrak free directly to your home screen. No App Store and no sign-up required."
        />
        <meta name="twitter:image" content="https://getsubtrak.vercel.app/icon-512.png" />
        <link rel="canonical" href="https://getsubtrak.vercel.app/" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" href="/favicon.png" />
        <ScrollViewStyleReset />
        {headNodes}
        <style
          id="subtrak-ui-baseline"
          dangerouslySetInnerHTML={{ __html: BASELINE_CSS }}
        />
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
        <script
          dangerouslySetInnerHTML={{
            __html:
              process.env.NODE_ENV === 'production'
                ? SW_REGISTER_SCRIPT
                : SW_DEV_CLEANUP_SCRIPT,
          }}
        />
      </body>
    </html>
  );
}
