// Guards for the sign-in email pasted into Supabase: `npm run test:scripts`.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { describe, it } from 'node:test';

const root = new URL('../../', import.meta.url);
const email = fs.readFileSync(new URL('supabase/email/sign-in-code.html', root), 'utf8');
const theme = fs.readFileSync(new URL('src/theme/theme.tsx', root), 'utf8');

describe('sign-in email', () => {
  it('shows the code and uses no other template value', () => {
    const actions = email.match(/\{\{[^}]*\}\}/g) ?? [];
    assert.ok(actions.length >= 1, 'the email must show {{ .Token }}');
    assert.deepEqual([...new Set(actions)], ['{{ .Token }}']);
  });

  it('signs in by code, never by link', () => {
    // Mail scanners open sign-in links and use them up; the app takes the code.
    assert.doesNotMatch(email, /ConfirmationURL|TokenHash|<a\s/i);
  });

  it('loads nothing but the icon, and runs no code', () => {
    const urls = [...email.matchAll(/\b(?:src|href)\s*=\s*"([^"]*)"/gi)].map((m) => m[1]);
    assert.deepEqual(urls, ['https://raw.githubusercontent.com/rchieeee/subtrak/main/assets/icon.png']);
    assert.doesNotMatch(email, /<script|<form|<link|@import|url\(|<svg/i);
  });

  it('uses only the app’s theme colours and the system font', () => {
    const palette = new Set((theme.match(/#[0-9A-F]{6}\b/gi) ?? []).map((c) => c.toUpperCase()));
    const used = new Set((email.match(/#[0-9A-F]{6}\b/gi) ?? []).map((c) => c.toUpperCase()));
    assert.ok(used.size > 0);
    for (const colour of used) assert.ok(palette.has(colour), `${colour} isn’t a theme colour`);
    assert.doesNotMatch(email, /font-family:[^;"]*(monospace|courier|menlo|consolas)/i);
  });

  it('has a dark appearance', () => {
    assert.match(email, /<meta name="color-scheme" content="light dark">/);
    assert.match(email, /@media \(prefers-color-scheme: dark\)/);
  });
});
