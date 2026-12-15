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
  background-color: #F7F6F3;
  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-feature-settings: "cv02", "cv03", "cv04", "cv11";
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
@media (prefers-color-scheme: dark) {
  html, body, #root {
    background-color: #0E0E0D;
  }
}
[role="heading"], h1, h2, h3 {
  text-wrap: balance;
}
p {
  text-wrap: pretty;
}
::selection {
  background-color: rgba(5, 150, 105, 0.2);
  color: inherit;
}
*:focus-visible {
  outline: 2px solid #059669;
  outline-offset: 2px;
  border-radius: 8px;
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
        <title>Subtrak · Subscription Ledger &amp; Savings Tracker</title>
        <meta
          name="description"
          content="See every subscription you pay for, catch free trials before they bill, and count every dollar you save."
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content="#F7F6F3"
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content="#0E0E0D"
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
        <meta
          property="og:title"
          content="Subtrak · Subscription Ledger &amp; Savings Tracker"
        />
        <meta
          property="og:description"
          content="See every subscription you pay for, catch free trials before they bill, and count every dollar you save."
        />
        <meta property="og:type" content="website" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content="Subtrak · Subscription Ledger &amp; Savings Tracker"
        />
        <meta
          name="twitter:description"
          content="Install Subtrak free directly to your home screen. No App Store and no sign-up required."
        />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="icon" type="image/png" href="/favicon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap"
        />
        <ScrollViewStyleReset />
        <style
          id="subtrak-ui-baseline"
          dangerouslySetInnerHTML={{ __html: BASELINE_CSS }}
        />
        {headNodes}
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
