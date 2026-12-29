// Subtrak admin page. Talks only to the admin server on this computer.
import { formatPeso, getOfferPrice } from '/shared/pricing.js';
import { parseOrderCode } from '/shared/orderCode.js';

const PHONE_ADMIN_URL = 'https://getsubtrak.vercel.app/app/admin';
const VALID_TABS = ['payments', 'make', 'keys', 'prices', 'accounts', 'trak'];

/* ---------- Access token: from the address the terminal opened ---------- */

const fromHash = /#t=([0-9a-f]{48})/.exec(location.hash)?.[1];
if (fromHash) {
  sessionStorage.setItem('subtrak-admin-token', fromHash);
  history.replaceState(null, '', location.pathname);
}
const TOKEN = sessionStorage.getItem('subtrak-admin-token') || '';

async function api(path, body) {
  const res = await fetch(path, {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Admin-Token': TOKEN, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

/* ---------- Small helpers ---------- */

const $ = (id) => document.getElementById(id);

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

const PLAN = { plus: 'Plus', pro: 'Pro' };
let today = '';

function parseDay(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** "Thu, Jan 14", with the year only when it isn't this year. */
function friendlyDate(iso, weekday = true) {
  if (!iso) return '';
  const date = parseDay(iso);
  const thisYear = today ? Number(today.slice(0, 4)) : new Date().getFullYear();
  return date.toLocaleDateString('en-US', {
    ...(weekday ? { weekday: 'short' } : {}),
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== thisYear ? { year: 'numeric' } : {}),
  });
}

function friendlyTime(timestamp) {
  return new Date(timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function daysBetween(from, to) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

let toastTimer;
function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

async function copy(text, done) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast('Couldn’t copy. Select the text and copy it yourself.');
  }
}

function confirmAction(title, body, okLabel) {
  const dialog = $('confirm');
  $('confirm-title').textContent = title;
  $('confirm-body').textContent = body;
  $('confirm-ok').textContent = okLabel;
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'), { once: true });
  });
}

function promptRejectReason(payment) {
  const dialog = $('reject-dialog');
  const reasonBox = $('reject-reason');
  const presets = Array.from($('reject-presets').querySelectorAll('.reason-pill'));
  $('reject-title').textContent = `Reject ${formatPeso(payment.amount)}?`;
  $('reject-body').textContent = `${payment.email || 'Deleted account'} · Ref ${payment.reference}. Only reject after checking your GCash history.`;
  reasonBox.value = presets[0]?.dataset.reason || 'We couldn’t find this payment in GCash.';
  const syncPicked = () => {
    for (const btn of presets) {
      btn.classList.toggle('picked', btn.dataset.reason === reasonBox.value.trim());
    }
  };
  syncPicked();
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener(
      'close',
      () => {
        if (dialog.returnValue === 'ok') {
          resolve(reasonBox.value.trim() || 'We couldn’t find this payment in GCash.');
        } else {
          resolve(null);
        }
      },
      { once: true }
    );
  });
}

$('reject-presets').addEventListener('click', (event) => {
  const btn = event.target.closest('.reason-pill');
  if (!btn) return;
  $('reject-reason').value = btn.dataset.reason || '';
  for (const pill of $('reject-presets').querySelectorAll('.reason-pill')) {
    pill.classList.toggle('picked', pill === btn);
  }
});
$('reject-reason').addEventListener('input', () => {
  const current = $('reject-reason').value.trim();
  for (const pill of $('reject-presets').querySelectorAll('.reason-pill')) {
    pill.classList.toggle('picked', pill.dataset.reason === current);
  }
});

function emptyRow(text) {
  return h('p', { class: 'empty' }, text);
}

/* ---------- Tabs ---------- */

let activeTab = VALID_TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'payments';

function setActiveTab(name, { focusTab = false, updateHash = true } = {}) {
  if (!VALID_TABS.includes(name)) return;
  activeTab = name;
  for (const tab of $('main-tabs').querySelectorAll('[role="tab"]')) {
    const selected = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', selected ? 'true' : 'false');
    tab.tabIndex = selected ? 0 : -1;
    if (selected) {
      if (focusTab) tab.focus();
      tab.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }
  for (const id of VALID_TABS) {
    $(id).hidden = id !== name;
  }
  if (updateHash && location.hash !== `#${name}`) {
    history.replaceState(null, '', `#${name}`);
  }
}

$('main-tabs').addEventListener('click', (event) => {
  const tab = event.target.closest('[role="tab"]');
  if (tab) setActiveTab(tab.dataset.tab);
});

$('main-tabs').addEventListener('keydown', (event) => {
  const idx = VALID_TABS.indexOf(activeTab);
  if (idx === -1) return;
  let nextIdx = idx;
  if (event.key === 'ArrowRight') nextIdx = (idx + 1) % VALID_TABS.length;
  else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + VALID_TABS.length) % VALID_TABS.length;
  else if (event.key === 'Home') nextIdx = 0;
  else if (event.key === 'End') nextIdx = VALID_TABS.length - 1;
  else return;
  event.preventDefault();
  setActiveTab(VALID_TABS[nextIdx], { focusTab: true });
});

for (const kpi of document.querySelectorAll('.kpi-card[data-jump]')) {
  kpi.addEventListener('click', () => setActiveTab(kpi.dataset.jump));
}

window.addEventListener('hashchange', () => {
  const target = location.hash.slice(1);
  if (VALID_TABS.includes(target)) setActiveTab(target, { updateHash: false });
});

for (const id of ['copy-phone-url-1', 'copy-phone-url-2']) {
  $(id)?.addEventListener('click', () => copy(PHONE_ADMIN_URL, 'Phone admin link copied'));
}

/* ---------- Filter state ---------- */

let pastFilter = 'all';
let salesFilter = 'all';
let accountsFilter = 'all';

function wireChips(groupId, onSelect) {
  $(groupId).addEventListener('click', (event) => {
    const btn = event.target.closest('.chip');
    if (!btn) return;
    for (const chip of $(groupId).querySelectorAll('.chip')) {
      chip.classList.toggle('active', chip === btn);
    }
    onSelect(btn.dataset.filter);
  });
}

wireChips('past-filters', (value) => {
  pastFilter = value;
  if (overview) renderPayments();
});
wireChips('sales-filters', (value) => {
  salesFilter = value;
  if (overview) renderSales();
});
wireChips('accounts-filters', (value) => {
  accountsFilter = value;
  if (overview) renderAccounts();
});

$('past-search').addEventListener('input', () => overview && renderPayments());
$('sales-search').addEventListener('input', () => overview && renderSales());
$('accounts-search').addEventListener('input', () => overview && renderAccounts());

/* ---------- Rendering what the server knows ---------- */

let overview = null;
let configFilled = false;

const isSupabase = () => overview.backend.kind === 'supabase';
const canSeeAccounts = () => overview.backend.signedIn;

function renderHeaderAndKpis() {
  const pill = $('mode-pill');
  if (isSupabase()) {
    if (overview.backend.signedIn) {
      pill.textContent = 'Supabase · Signed in';
      pill.className = 'status-pill ok';
    } else {
      pill.textContent = 'Supabase · Sign in needed';
      pill.className = 'status-pill warn';
    }
  } else {
    pill.textContent = 'Practice server';
    pill.className = 'status-pill';
  }

  const pendingCount = canSeeAccounts()
    ? overview.backend.payments.filter((p) => p.status === 'pending').length
    : 0;
  const activeKeys = overview.sales.filter((s) => s.state === 'works').length;
  const paidBuyers = canSeeAccounts()
    ? overview.backend.accounts.filter((a) => Boolean(a.grant)).length
    : 0;
  const totalAccounts = canSeeAccounts() ? overview.backend.accounts.length : 0;

  const kpiPending = $('kpi-pending');
  kpiPending.textContent = canSeeAccounts() ? String(pendingCount) : '—';
  kpiPending.className = `kpi-value${pendingCount > 0 ? ' warn' : ''}`;

  $('kpi-keys').textContent = String(activeKeys);
  $('kpi-buyers').textContent = canSeeAccounts() ? String(paidBuyers) : '—';

  const kpiPrices = $('kpi-prices');
  if (!isSupabase()) {
    kpiPrices.textContent = 'Local';
    kpiPrices.className = 'kpi-value';
  } else if (!overview.backend.signedIn) {
    kpiPrices.textContent = 'Sign in';
    kpiPrices.className = 'kpi-value warn';
  } else if (overview.backend.pricesMatch === false) {
    kpiPrices.textContent = 'Out of sync';
    kpiPrices.className = 'kpi-value warn';
  } else {
    kpiPrices.textContent = 'Synced';
    kpiPrices.className = 'kpi-value accent';
  }

  const badgePayments = $('badge-payments');
  badgePayments.hidden = pendingCount === 0;
  badgePayments.textContent = String(pendingCount);

  const badgeKeys = $('badge-keys');
  badgeKeys.hidden = overview.sales.length === 0;
  badgeKeys.textContent = String(overview.sales.length);

  const badgeAccounts = $('badge-accounts');
  badgeAccounts.hidden = !canSeeAccounts() || totalAccounts === 0;
  badgeAccounts.textContent = String(totalAccounts);

  $('dot-prices').hidden = !(overview.backend.signedIn && overview.backend.pricesMatch === false);
}

function renderAlerts() {
  const box = $('alerts');
  box.replaceChildren();
  if (!overview.secret) {
    box.append(
      h('div', { class: 'alert warn' },
        h('div', { class: 'alert-text' },
          h('p', { class: 'title' }, 'No signing secret on this computer'),
          h('p', { class: 'body' }, `Keys can’t be made until you run: npm run license -- init. Kept in ${overview.licenseDir}.`)))
    );
  } else if (!overview.publicKeyMatches) {
    box.append(
      h('div', { class: 'alert bad' },
        h('div', { class: 'alert-text' },
          h('p', { class: 'title' }, 'The app has a different public key'),
          h('p', { class: 'body' }, 'Keys made here won’t work in the app. Run npm run license -- init to write this computer’s public key into the app, then deploy.')))
    );
  }
  if (isSupabase() && !overview.backend.signedIn && !overview.backend.problem) {
    box.append(
      h('div', { class: 'alert warn' },
        h('div', { class: 'alert-text' },
          h('p', { class: 'title' }, 'Sign in as the owner to check Supabase payments'),
          h('p', { class: 'body' }, 'Use your owner email under Accounts so payments, buyer plans, and server prices stay in sync.')),
        h('button', { type: 'button', class: 'btn small primary', onclick: () => setActiveTab('accounts') }, 'Sign in'))
    );
  }
  if (overview.backend.signedIn && overview.backend.pricesMatch === false) {
    box.append(
      h('div', { class: 'alert warn' },
        h('div', { class: 'alert-text' },
          h('p', { class: 'title' }, 'Supabase has different prices'),
          h('p', { class: 'body' }, 'Signed-in buyers are asked for Supabase’s prices. Click Save under Prices & offer to sync them.')),
        h('button', { type: 'button', class: 'btn small primary', onclick: () => setActiveTab('prices') }, 'Review prices'))
    );
  }
  if (overview.backend.problem) {
    box.append(
      h('div', { class: 'alert bad' },
        h('div', { class: 'alert-text' },
          h('p', { class: 'title' }, 'Supabase needs attention'),
          h('p', { class: 'body' }, overview.backend.problem)))
    );
  }
}

function pendingPaymentCard(p) {
  const what = `${PLAN[p.plan]} · ${formatPeso(p.amount)}${p.firstMonth ? ' (first month)' : ''}`;
  return h('div', { class: 'item pending-item' },
    h('div', { class: 'pending-top' },
      h('div', { class: 'main' },
        h('p', { class: 'title' }, what),
        h('p', { class: 'meta' }, p.email || 'Deleted account')),
      h('span', { class: 'side' }, friendlyTime(p.createdAt))),
    h('div', { class: 'ref-strip' },
      h('div', { class: 'ref-text' },
        h('span', { class: 'ref-label' }, 'GCash reference'),
        h('span', { class: 'ref-code' }, p.reference)),
      h('button', {
        type: 'button',
        class: 'btn small',
        'aria-label': `Copy reference ${p.reference}`,
        onclick: () => copy(p.reference, `Copied ${p.reference}`),
      }, 'Copy ref')),
    h('div', { class: 'pending-actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => decide(p, 'reject') }, 'Reject'),
      h('button', { type: 'button', class: 'btn primary', onclick: () => decide(p, 'approve') }, 'Approve')));
}

function pastPaymentRow(p) {
  const what = `${PLAN[p.plan]} · ${formatPeso(p.amount)}${p.firstMonth ? ' (first month)' : ''}`;
  const detail =
    p.status === 'rejected' && p.reason
      ? `${p.email || 'Deleted account'} · Ref ${p.reference} · ${p.reason}`
      : `Ref ${p.reference} · ${p.email || 'Deleted account'} · ${friendlyTime(p.createdAt)}`;
  const side =
    p.status === 'approved'
      ? h('span', { class: 'side works' }, `Approved · through ${friendlyDate(p.validUntil, false)}`)
      : h('span', { class: 'side off' }, 'Rejected');
  return h('div', { class: 'item' },
    h('div', { class: 'main' }, h('p', { class: 'title' }, what), h('p', { class: 'meta' }, detail)),
    side);
}

async function decide(payment, decision) {
  let reason;
  if (decision === 'reject') {
    reason = await promptRejectReason(payment);
    if (!reason) return;
  }
  try {
    await api(`/admin-api/payments/${payment.id}/${decision}`, reason ? { reason } : {});
    toast(decision === 'approve' ? `${PLAN[payment.plan]} is on for ${payment.email || 'buyer'}` : 'Payment rejected');
    await refresh({ force: true });
  } catch (error) {
    toast(error.message);
  }
}

function renderPayments() {
  $('payments-hint').textContent = `From buyers signed in to ${isSupabase() ? 'Subtrak' : 'the practice server'}. Check the reference number and amount in GCash before approving.`;
  if (!canSeeAccounts()) {
    $('pending-list').replaceChildren(emptyRow('Sign in as the owner under Accounts to see payments.'));
    $('past-list').replaceChildren(emptyRow('Sign in as the owner to see checked payments.'));
    return;
  }
  const all = overview.backend.payments;
  const pending = all.filter((p) => p.status === 'pending');
  const query = $('past-search').value.trim().toLowerCase();
  const past = all
    .filter((p) => p.status !== 'pending')
    .filter((p) => pastFilter === 'all' || p.status === pastFilter)
    .filter((p) => {
      if (!query) return true;
      return (
        (p.email || '').toLowerCase().includes(query) ||
        p.reference.toLowerCase().includes(query) ||
        p.plan.toLowerCase().includes(query)
      );
    })
    .slice(0, 50);

  $('pending-list').replaceChildren(...(pending.length ? pending.map(pendingPaymentCard) : [emptyRow('All caught up — no payments waiting.')]));
  $('past-list').replaceChildren(...(past.length ? past.map(pastPaymentRow) : [emptyRow(query || pastFilter !== 'all' ? 'No checked payment matches.' : 'None yet.')]));
}

const STATE_TEXT = { works: 'Works', ended: 'Ended', off: 'Turned off' };

function renderSales() {
  const query = $('sales-search').value.trim().toLowerCase();
  const sales = overview.sales.filter((s) => {
    if (salesFilter !== 'all' && s.state !== salesFilter) return false;
    if (!query) return true;
    return s.note.toLowerCase().includes(query) || s.serial.toLowerCase().includes(query);
  });
  const working = overview.sales.filter((s) => s.state === 'works').length;
  $('sales-hint').textContent = overview.sales.length
    ? `${overview.sales.length} made, ${working} active today. Listed in ${overview.salesFile}.`
    : `None yet. Every key you make is listed here and in ${overview.salesFile}.`;
  const rows = sales.slice(0, 200).map((s) =>
    h('div', { class: 'item' },
      h('div', { class: 'main' },
        h('p', { class: 'title' }, `${PLAN[s.plan] || s.plan} · ${s.serial}`),
        h('p', { class: 'meta' },
          [s.note || 'No note', `made ${friendlyDate(s.date, false)}`, s.validUntil ? `through ${friendlyDate(s.validUntil, false)}` : '']
            .filter(Boolean).join(' · '))),
      s.state === 'works'
        ? h('button', { type: 'button', class: 'btn small danger', 'aria-label': `Turn off key ${s.serial}`, onclick: () => turnOff(s) }, 'Turn off')
        : h('span', { class: `side ${s.state}` }, STATE_TEXT[s.state]))
  );
  $('sales-list').replaceChildren(...(rows.length ? rows : [emptyRow(query || salesFilter !== 'all' ? 'No key matches.' : 'No keys yet.')]));
}

async function turnOff(sale) {
  const ok = await confirmAction(
    `Turn off key ${sale.serial}?`,
    'It stops working in the app after you deploy. Use this for refunds or a key that was shared.',
    'Turn off'
  );
  if (!ok) return;
  try {
    await api('/admin-api/keys/revoke', { serial: sale.serial });
    toast(`${sale.serial} turns off when you deploy`);
    await refresh({ force: true });
  } catch (error) {
    toast(error.message);
  }
}

function renderAccounts() {
  const { codes, accounts, signedIn, ownerEmail, notice } = overview.backend;
  const supabase = isSupabase();
  $('accounts-hint').textContent = supabase
    ? 'Real accounts, kept in your Supabase project. People get their sign-in code by email.'
    : 'The practice server stands in for real accounts until Supabase is set up. Only the app running on this computer in development uses it.';
  $('codes-block').hidden = supabase;
  $('reset-row').hidden = supabase;
  $('owner-form').hidden = !supabase || signedIn;
  $('owner-card').hidden = !supabase || !signedIn;
  $('owner-line').textContent = ownerEmail || '';
  if (notice && !$('owner-error').textContent) $('owner-error').textContent = notice;
  if (!canSeeAccounts()) {
    $('accounts-list').replaceChildren(emptyRow('Sign in as the owner above to see buyer accounts.'));
    return;
  }
  $('codes-list').replaceChildren(
    ...(codes.length
      ? codes.map((c) =>
          h('div', { class: 'item' },
            h('div', { class: 'main' },
              h('p', { class: 'title' }, c.email),
              h('p', { class: 'meta' }, `Works until ${new Date(c.expiresAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`)),
            h('span', { class: 'code', 'aria-label': `Code ${c.code.split('').join(' ')}` }, c.code)))
      : [emptyRow('No one is signing in right now.')])
  );

  const query = $('accounts-search').value.trim().toLowerCase();
  const filtered = accounts.filter((a) => {
    if (accountsFilter === 'paid' && !a.grant) return false;
    if (accountsFilter === 'free' && a.grant) return false;
    if (!query) return true;
    return (a.email || '').toLowerCase().includes(query);
  });

  $('accounts-list').replaceChildren(
    ...(filtered.length
      ? filtered.map((a) =>
          h('div', { class: 'item' },
            h('div', { class: 'main' },
              h('p', { class: 'title' }, a.email || 'Deleted account'),
              h('p', { class: 'meta' }, a.listSavedAt ? `List saved ${friendlyTime(a.listSavedAt)}` : 'No list saved yet')),
            h('span', { class: a.grant ? 'side works' : 'side' },
              a.grant ? `${PLAN[a.grant.plan]} · through ${friendlyDate(a.grant.validUntil, false)}` : 'Free')))
      : [emptyRow(query || accountsFilter !== 'all' ? 'No account matches.' : 'No accounts yet.')])
  );
}

/* ---------- Trak's sounds ---------- */

const VOICES = [
  { id: 'soft', name: 'Soft', about: 'Warm and gentle, in the middle of his range.' },
  { id: 'squeaky', name: 'Squeaky', about: 'Higher and quicker, like a kitten.' },
  { id: 'low', name: 'Low', about: 'Deeper and slower, a calm grown-up cat.' },
];
const SOUNDS = [
  { id: 'chirp', name: 'Chirp', about: 'tap' },
  { id: 'wake', name: 'Wake', about: 'waking up' },
  { id: 'cheer', name: 'Cheer', about: 'cheer' },
];

let playing = null;
function play(file) {
  if (playing) {
    playing.pause();
    playing.currentTime = 0;
  }
  playing = new Audio(`/sounds/${file}`);
  playing.volume = 0.6;
  playing.play().catch(() => toast('Couldn’t play it. Check the sound on this computer.'));
}

async function useVoice(voice) {
  try {
    await api('/admin-api/trak-voice', { voice: voice.id });
    toast(`Trak now uses the ${voice.name.toLowerCase()} voice after you deploy`);
    await refresh({ force: true });
  } catch (error) {
    toast(error.message);
  }
}

function renderTrak() {
  $('trak-hint').textContent = `Listen to each voice, then pick one. Saved in ${overview.trakConfigFile}; the app uses it after you deploy.`;
  $('voice-list').replaceChildren(
    ...VOICES.map((voice) => {
      const inUse = overview.trakVoice === voice.id;
      return h('div', { class: 'item voice' },
        h('div', { class: 'main' },
          h('p', { class: 'title' }, voice.name),
          h('p', { class: 'meta' }, voice.about)),
        h('div', { class: 'actions' },
          ...SOUNDS.map((sound) =>
            h('button', {
              type: 'button',
              class: 'btn small',
              'aria-label': `Play the ${voice.name.toLowerCase()} ${sound.name.toLowerCase()}`,
              onclick: () => play(`trak-${voice.id}-${sound.id}.wav`),
            }, sound.name)),
          inUse
            ? h('span', { class: 'side works in-use' }, 'In use')
            : h('button', { type: 'button', class: 'btn small primary', onclick: () => useVoice(voice) }, 'Use this voice')));
    })
  );
}

$('play-purr').addEventListener('click', () => play('trak-purr.wav'));

function render() {
  today = overview.today;
  $('today-line').textContent = `On this computer only · ${friendlyDate(today)}`;
  $('config-hint').textContent = `Saved in ${overview.configFile}. Buyers see changes after you deploy the app.`;
  renderHeaderAndKpis();
  renderAlerts();
  renderPayments();
  renderSales();
  renderAccounts();
  renderTrak();
  if (!configFilled) {
    fillConfig(overview.config);
    configFilled = true;
  }
  renderPreview();
}

let lastJson = '';
async function refresh({ force = false, notify = false } = {}) {
  const btn = $('refresh-btn');
  if (notify) btn.disabled = true;
  try {
    const next = await api('/admin-api/overview');
    const json = JSON.stringify(next);
    if (!force && json === lastJson) {
      if (notify) toast('Up to date');
      return;
    }
    lastJson = json;
    overview = next;
    render();
    if (notify) toast('Updated');
  } catch (error) {
    $('alerts').replaceChildren(
      h('div', { class: 'alert bad' },
        h('div', { class: 'alert-text' },
          h('p', { class: 'title' }, 'Can’t reach the admin server'),
          h('p', { class: 'body' }, error.message)))
    );
  } finally {
    btn.disabled = false;
  }
}

$('refresh-btn').addEventListener('click', () => refresh({ force: true, notify: true }));

/* ---------- Making keys ---------- */

const keyForm = $('key-form');
const kind = () => keyForm.querySelector('input[name="kind"]:checked').value;
const chosenPlan = () => keyForm.querySelector('input[name="plan"]:checked').value;

for (let n = 1; n <= 12; n += 1) $('months').append(h('option', { value: String(n) }, n === 1 ? '1 month' : `${n} months`));

function setPlan(value) {
  const input = keyForm.querySelector(`input[name="plan"][value="${value}"]`);
  if (input) input.checked = true;
}

function showKind() {
  const k = kind();
  for (const el of keyForm.querySelectorAll('[data-kind]')) el.hidden = el.dataset.kind !== k;
  if (k === 'new' && chosenPlan() === '') setPlan('plus');
  if (k === 'renew') setPlan('');
  $('make-btn').textContent = k === 'new' ? 'Make key' : 'Make next key';
  $('key-error').textContent = '';
}
for (const input of keyForm.querySelectorAll('input[name="kind"]')) input.addEventListener('change', showKind);

function pricesToday(plan) {
  const config = overview?.config;
  if (!config) return [];
  const monthly = config.monthlyPrice[plan];
  const prices = [monthly];
  const offer = config.launchOffer;
  if (offer.startsOn && offer.endsOn && today >= offer.startsOn && today <= offer.endsOn) {
    prices.unshift(getOfferPrice(monthly, offer.percentOff));
  }
  return prices;
}

$('order-text').addEventListener('input', () => {
  const note = $('order-note');
  const text = $('order-text').value;
  const order = parseOrderCode(text);
  note.className = 'note';
  if (!text.trim()) return (note.textContent = '');
  const serial = /current key:?\s*(?:serial\s*)?([0-9A-F]{8})\b/i.exec(text)?.[1];
  if (serial) {
    keyForm.querySelector('input[name="kind"][value="renew"]').checked = true;
    showKind();
    $('old-key').value = serial.toUpperCase();
    $('old-key').dispatchEvent(new Event('input'));
  }
  if (!order) return (note.textContent = 'No order code found. Pick the plan yourself.');
  setPlan(order.plan);
  if (!$('note').value) $('note').value = order.code;
  const expected = pricesToday(order.plan);
  if (expected.includes(order.amount)) {
    note.className = 'note ok';
    note.textContent = `Order ${order.code}: ${PLAN[order.plan]}, ${formatPeso(order.amount)}. Check your GCash history for that amount.`;
  } else {
    note.className = 'note warn';
    note.textContent = `Order ${order.code} says ${formatPeso(order.amount)}, but ${PLAN[order.plan]} costs ${expected.map(formatPeso).join(' or ')} today. Check what they paid.`;
  }
});

let checkTimer;
$('old-key').addEventListener('input', () => {
  clearTimeout(checkTimer);
  const note = $('old-key-note');
  const key = $('old-key').value.trim();
  if (!key) return (note.textContent = '');
  checkTimer = setTimeout(async () => {
    try {
      const result = await api('/admin-api/keys/check', { key });
      if (!result.ok) {
        note.className = 'note warn';
        note.textContent =
          result.reason === 'revoked'
            ? 'That key was turned off.'
            : result.reason === 'unknown'
            ? 'No key with that serial is in your sales list.'
            : 'That isn’t a key made on this computer.';
      } else {
        note.className = 'note ok';
        note.textContent = `${PLAN[result.tier]} · ${result.serial} · ${result.state === 'ended' ? 'ended' : 'works through'} ${friendlyDate(result.validUntil)}. The next month starts ${result.state === 'ended' ? 'today' : `on ${friendlyDate(addDays(result.validUntil, 1))}`}; moving up to Pro starts today.`;
      }
    } catch (error) {
      note.className = 'note warn';
      note.textContent = error.message;
    }
  }, 300);
});

function replyFor(made, renewal) {
  const until = friendlyDate(made.validUntil);
  return renewal
    ? `Thanks for renewing! Your new Subtrak ${PLAN[made.plan]} key works through ${until}. In Subtrak, open Settings, tap Enter a new key and paste it:\n\n${made.key}`
    : `Thanks for buying Subtrak ${PLAN[made.plan]}! Your key works through ${until}. In Subtrak, open Settings, tap Enter license key and paste it:\n\n${made.key}`;
}

keyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const renewal = kind() === 'renew';
  const button = $('make-btn');
  $('key-error').textContent = '';
  button.disabled = true;
  try {
    const months = Number($('months').value);
    const made = renewal
      ? await api('/admin-api/keys/renew', { oldKey: $('old-key').value.trim(), plan: chosenPlan(), months, note: $('note').value })
      : await api('/admin-api/keys/make', { plan: chosenPlan(), months, from: $('from').value, note: $('note').value });
    $('key-summary').textContent = `${PLAN[made.plan]} · serial ${made.serial} · works through ${friendlyDate(made.validUntil)}`;
    $('key-text').textContent = made.key;
    $('reply-text').textContent = replyFor(made, renewal);
    $('key-result').hidden = false;
    $('key-result').scrollIntoView({ block: 'nearest' });
    $('order-text').value = '';
    $('order-note').textContent = '';
    $('old-key').value = '';
    $('old-key-note').textContent = '';
    $('note').value = '';
    $('from').value = today;
    await refresh({ force: true });
  } catch (error) {
    $('key-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('copy-key').addEventListener('click', () => copy($('key-text').textContent, 'Key copied'));
$('copy-reply').addEventListener('click', () => copy($('reply-text').textContent, 'Reply copied'));

/* ---------- Prices and offer ---------- */

const FIELDS = ['plusPrice', 'proPrice', 'percentOff', 'startsOn', 'endsOn', 'permitNumber', 'receiptUrl', 'receiptChannel', 'payeeName'];

function fillConfig(config) {
  $('plusPrice').value = config.monthlyPrice.plus;
  $('proPrice').value = config.monthlyPrice.pro;
  $('percentOff').value = config.launchOffer.percentOff;
  $('startsOn').value = config.launchOffer.startsOn;
  $('endsOn').value = config.launchOffer.endsOn;
  $('permitNumber').value = config.launchOffer.permitNumber;
  $('receiptUrl').value = config.receiptUrl;
  $('receiptChannel').value = config.receiptChannel;
  $('payeeName').value = config.payeeName;
  $('from').value ||= today;
}

const formValues = () => Object.fromEntries(FIELDS.map((f) => [f, $(f).value.trim()]));

$('startsOn').addEventListener('change', () => {
  const start = $('startsOn').value;
  if (start && (!$('endsOn').value || $('endsOn').value < start || $('endsOn').dataset.auto === '1')) {
    $('endsOn').value = addDays(start, 14);
    $('endsOn').dataset.auto = '1';
  }
  renderPreview();
});
$('endsOn').addEventListener('change', () => {
  $('endsOn').dataset.auto = '0';
  renderPreview();
});
for (const f of FIELDS) $(f).addEventListener('input', () => {
  $('saved-line').textContent = '';
  renderPreview();
});

function renderPreview() {
  const v = formValues();
  const percent = Number(v.percentOff);
  const offerValid =
    v.startsOn && v.endsOn && v.endsOn >= v.startsOn && Number.isInteger(percent) && percent >= 1 && percent <= 90;
  const day = offerValid && today < v.startsOn ? v.startsOn : today;
  const running = offerValid && day >= v.startsOn && day <= v.endsOn;
  const hasKey = Boolean(overview?.config.licensePublicKey);
  const hasReceipt = Boolean(v.receiptUrl);
  const accountsPublic = Boolean(overview?.accountsPublic);
  const canReport = hasReceipt || accountsPublic;

  const rows = ['plus', 'pro'].map((plan) => {
    const monthly = Number(v[`${plan}Price`]);
    const line =
      monthly > 0
        ? running
          ? `${formatPeso(getOfferPrice(monthly, percent))} for the first month, then ${formatPeso(monthly)} a month`
          : `${formatPeso(monthly)} a month`
        : 'Not on sale';
    return h('div', { class: 'item' }, h('div', { class: 'main' }, h('p', { class: 'title' }, PLAN[plan]), h('p', { class: 'meta' }, line)));
  });
  const parts = [];
  if (offerValid && today < v.startsOn) parts.push(h('p', { class: 'offer' }, `From ${friendlyDate(v.startsOn)}:`));
  if (running) {
    const left = daysBetween(day, v.endsOn);
    const ends = left === 0 ? 'Ends today.' : left === 1 ? 'Ends tomorrow.' : `Ends ${friendlyDate(v.endsOn)}.`;
    const permit = v.permitNumber ? ` Per DTI Fair Trade Permit No. ${v.permitNumber}.` : '';
    parts.push(h('p', { class: 'offer' }, `Launch offer: ${percent}% off your first month. ${ends}${permit}`));
  } else if (offerValid && today > v.endsOn) {
    parts.push(h('p', { class: 'offer' }, `The launch offer ended ${friendlyDate(v.endsOn)}.`));
  }
  $('preview').replaceChildren(...rows, ...parts);

  const onSale = (plan) => Number(v[`${plan}Price`]) > 0 && canReport && hasKey;
  const items = [
    [Number(v.plusPrice) > 0 || Number(v.proPrice) > 0, 'A price above ₱0'],
    [canReport, hasReceipt || !accountsPublic ? 'A receipt link, so buyers can send their receipt' : 'Buyers send their GCash reference number in the app'],
    [hasKey, 'The public key, so the app can check keys'],
    [!running || Boolean(v.permitNumber), running ? 'A DTI permit number for the offer' : 'No offer running, so no permit needed yet'],
  ];
  const summary = onSale('plus') || onSale('pro')
    ? `On sale after you deploy: ${['plus', 'pro'].filter(onSale).map((p) => PLAN[p]).join(' and ')}.`
    : 'Not on sale yet. The app says Plus and Pro aren’t available.';
  $('checklist').replaceChildren(
    ...items.map(([ok, text]) => h('li', { class: ok ? 'yes' : 'no' }, h('span', { class: 'mark', 'aria-hidden': 'true' }, ok ? '✓' : '–'), h('span', {}, h('span', { class: 'vh' }, ok ? 'Done: ' : 'Missing: '), text))),
    h('li', {}, h('span', { class: 'mark' }, ''), h('strong', {}, summary))
  );
}

$('config-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  for (const el of document.querySelectorAll('#config-form .error')) el.textContent = '';
  $('save-btn').disabled = true;
  try {
    const result = await api('/admin-api/config', formValues());
    if (result.errors) {
      for (const [field, message] of Object.entries(result.errors)) {
        const el = document.querySelector(`#config-form .error[data-for="${field}"]`);
        if (el) el.textContent = message;
      }
      $('saved-line').textContent = 'Not saved. Fix the fields marked in red.';
      return;
    }
    overview = result.overview;
    lastJson = JSON.stringify(overview);
    fillConfig(overview.config);
    render();
    const server = result.serverPrices;
    $('saved-line').textContent = !server
      ? 'Saved. Buyers see this after you deploy.'
      : server.synced
      ? 'Saved here and on Supabase. Deploy now, so the app shows the prices Supabase expects.'
      : `Saved here, but not on Supabase. ${server.reason}`;
  } catch (error) {
    $('saved-line').textContent = error.message;
  } finally {
    $('save-btn').disabled = false;
  }
});

/* ---------- Accounts: the owner's sign-in (Supabase) ---------- */

let ownerStep = 'email';
function showOwnerStep(step) {
  ownerStep = step;
  $('owner-code-row').hidden = step !== 'code';
  $('owner-back').hidden = step !== 'code';
  $('owner-email').readOnly = step === 'code';
  $('owner-btn').textContent = step === 'code' ? 'Sign in' : 'Email me a code';
}

$('owner-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('owner-error').textContent = '';
  const email = $('owner-email').value.trim();
  const button = $('owner-btn');
  button.disabled = true;
  try {
    if (ownerStep === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter your email address.');
      await api('/admin-api/owner/code', { email });
      showOwnerStep('code');
      $('owner-code').focus();
      toast('Code sent. Check your email.');
    } else {
      const code = $('owner-code').value.replace(/\D/g, '');
      if (code.length !== 6) throw new Error('Enter the 6-digit code from the email.');
      const result = await api('/admin-api/owner/verify', { email, code });
      $('owner-code').value = '';
      showOwnerStep('email');
      toast(result.pricesSynced ? 'Signed in. Supabase has your prices.' : 'Signed in as the owner');
      await refresh({ force: true });
    }
  } catch (error) {
    $('owner-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

$('owner-back').addEventListener('click', () => {
  $('owner-code').value = '';
  $('owner-error').textContent = '';
  showOwnerStep('email');
  $('owner-email').focus();
});

$('owner-signout').addEventListener('click', async () => {
  try {
    await api('/admin-api/owner/signout', {});
    toast('Signed out');
    await refresh({ force: true });
  } catch (error) {
    toast(error.message);
  }
});

/* ---------- Practice server ---------- */

$('reset-btn').addEventListener('click', async () => {
  const ok = await confirmAction(
    'Clear practice data?',
    'Deletes every practice account, payment and saved list. Real keys and your sales list stay.',
    'Clear'
  );
  if (!ok) return;
  try {
    await api('/admin-api/practice/reset', {});
    toast('Practice data cleared');
    await refresh({ force: true });
  } catch (error) {
    toast(error.message);
  }
});

/* ---------- Start ---------- */

setActiveTab(activeTab, { updateHash: false });
await refresh();
showKind();
(function poll() {
  const every = overview && isSupabase() ? 15000 : 3000;
  setTimeout(async () => {
    const dialogOpen = $('confirm').open || $('reject-dialog').open;
    if (document.visibilityState === 'visible' && !dialogOpen) await refresh();
    poll();
  }, every);
})();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh();
});
