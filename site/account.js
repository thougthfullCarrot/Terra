// account.js — sign-in, access, and the profile page. Loaded by app.js only
// when config.js names a Supabase project.
//
// Who sees what (TERRA is free for everyone):
//   signed out                      -> landing page with the email-code form
//   signed in, confirmed email      -> the app, starting at the welcome screen
//   signed in, not opened (none)    -> a short "not open yet" note
// The database enforces the same rule (access_level(), pending migration
// 0021_free_access); this file only decides which panel to show.
import { CONFIG } from './config.js';
import {
  ALERT_GOOD_MATCH,
  ALERT_KINDS,
  PROFILE_CITIES,
  PROFILE_SECTORS,
  alertPlan,
  alertRow,
  fileProblem,
  gradYears,
  initials,
  isEmail,
  profileRow,
  resumeContentType,
  storagePath
} from './access.js';
import { schoolFor } from './school.js';
import { updatedLabel } from './feed.js';
import { closePitch, openPitch } from './pitch.js';
import { setHomeAccount } from './home-view.js';
import { DEFAULT_FREQUENCY, digestRow } from './watch.js';
import { drawWatchList, onWatchChange, setWatchStore, watchOn } from './watch-view.js';
import { setReportStore } from './devreports-view.js';
import { metricName } from './markets-view.js';

const $ = (id) => document.getElementById(id);
/** Resume text kept for matching. A long resume is a few thousand characters; this leaves room without storing a novel. */
const RESUME_TEXT_LIMIT = 50000;
/** The access_level() answers that open the app; 'member' is any confirmed email (0021_free_access). */
const OPEN = new Set(['member', 'college', 'subscriber']);

let supabase;
let app;
let user = null;
let access = null;
let profile = null;
let avatarUrl = null;
/** The open jobs, kept for the profile's skill gaps. */
let feedJobs = [];

export async function startAccounts(hooks) {
  app = hooks;
  const { createClient } = await import('./vendor/supabase.js');
  supabase = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  bindSignIn();
  bindProfile();

  // Runs once at start (INITIAL_SESSION) and on every sign-in and sign-out.
  // Supabase warns against awaiting its own calls inside this callback, so
  // the work is deferred a tick.
  //
  // A page that opens with a stored session gets INITIAL_SESSION and then
  // SIGNED_IN for the same account, back to back. Both used to start
  // signedIn() before either had finished, and the two feed loads raced: one
  // cleared the list while the other drew it, leaving an empty job list or a
  // script error. The account is noted as soon as an event names it, so a
  // repeat (or a token refresh) is ignored.
  let shownUserId;
  supabase.auth.onAuthStateChange((_event, session) => {
    const next = session?.user ?? null;
    if ((next?.id ?? null) === shownUserId) return;
    shownUserId = next?.id ?? null;
    setTimeout(() => (next ? signedIn(next) : signedOut()), 0);
  });
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

let landing;
function hideLanding() {
  closeCopperAuth();
  landing?.remove();
  landing = null;
  document.body.classList.remove('copper-intro');
}

/** The hash a landing link (#access-<path>) opens after sign-in. */
export function landingTarget(path = '') {
  const [page, query = ''] = path.split('?');
  const city = new URLSearchParams(query).get('city');
  const withCity = (base) => (city ? `${base}&city=${encodeURIComponent(city)}` : base);
  if (page === 'map') return withCity('markets&tool=map&view=copper');
  if (page === 'markets') return withCity('markets');
  if (['news', 'events', 'home'].includes(page)) return page;
  return '';
}

// The email-code form, lent to a dialog over the landing page and given back on close.
let authBox = null;
let afterSignIn = '';
function openCopperAuth(mode, path) {
  afterSignIn = landingTarget(path);
  if (!authBox) {
    const parts = ['.auth-modes', '#signin', '#verify', '#signin-status'].map((q) => document.querySelector(q));
    const home = parts.map((el) => [el, el.parentNode, el.nextSibling]);
    const box = document.createElement('div');
    box.className = 'copper-auth';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Sign in to Terra');
    box.innerHTML = '<div class="copper-auth-card"><button type="button" class="copper-auth-close" aria-label="Close">×</button>'
      + '<p class="copper-auth-brand">TERRA</p><h2>Free with an account</h2>'
      + '<p class="copper-auth-lede">Enter your email and we\'ll send a 6-digit code. No password.</p></div>';
    box.firstChild.append(...parts);
    box.addEventListener('click', (e) => { if (e.target === box) closeCopperAuth(); });
    box.querySelector('.copper-auth-close').addEventListener('click', closeCopperAuth);
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeCopperAuth(); });
    box.home = home;
    document.body.append(box);
    authBox = box;
    document.body.classList.add('copper-auth-open');
  }
  setAuthMode(mode);
  ($('verify').hidden ? $('signin-email') : $('verify-code')).focus();
}

function closeCopperAuth() {
  if (!authBox) return;
  for (const [el, parent, next] of authBox.home) parent.insertBefore(el, next);
  authBox.remove();
  authBox = null;
  document.body.classList.remove('copper-auth-open');
  landing?.focus();
}

// Only the same aggregate data used by the public Texas map enters this frame.
async function showCopperLanding() {
  hideLanding();
  const frame = document.createElement('iframe');
  landing = frame;
  try {
    const response = await fetch('filed.json', {cache:'no-cache'});
    if (!response.ok) return;
    const totals = await response.json();
    if (landing !== frame || $('gate').hidden || !totals?.byCity?.length || !totals.categories?.length) return;
    frame.publicTotals = totals;
    frame.title = 'Explore TERRA';
    frame.className = 'copper-intro-frame';
    // Sign-in opens over the new landing page; the old gate stays out of sight.
    frame.openAccount = (mode, path) => openCopperAuth(mode, path);
    frame.onload = () => {
      if (landing !== frame) return;
      if (!frame.contentWindow?.landingReady) return hideLanding();
      document.body.classList.add('copper-intro');
      frame.style.visibility = 'visible';
      frame.focus();
    };
    frame.style.visibility = 'hidden';
    frame.src = './copper/landing.html';
    document.body.append(frame);
  } catch {
    // Keep the original sign-in page usable if the public feed is offline.
  }
}

function show(view) {
  hideLanding();
  for (const id of ['gate', 'paywall', 'profile', 'feed']) $(id).hidden = id !== view;
  $('welcome').hidden = view !== 'gate';
  $('account-button').hidden = !user || view === 'profile';
  $('signin-jump').hidden = view !== 'gate';
}

function signedOut() {
  user = null;
  access = null;
  profile = null;
  avatarUrl = null;
  feedJobs = [];
  app.hideFeed();
  app.setProfile(null);
  app.setAlerts?.(null);
  setHomeAccount(null);
  show('gate');
  showTeaser();
  showCopperLanding();
}

/**
 * The live counts site.yml publishes in stats.json (no postings, only how
 * many), so a visitor sees there are real jobs behind the sign-in.
 */
async function showTeaser() {
  let stats;
  try {
    const response = await fetch('stats.json', { cache: 'no-cache' });
    if (!response.ok) return;
    stats = await response.json();
  } catch {
    return;
  }
  if (user || !stats?.roles) return;
  const firms = stats.firms === 1 ? '1 firm' : `${stats.firms} firms`;
  const names = (stats.topFirms ?? []).slice(0, 3);
  const including = names.length ? `, including ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}` : '';
  const updated = stats.generatedAt ? ` · ${updatedLabel(stats.generatedAt)}` : '';
  $('teaser').textContent = `${stats.roles} open ${stats.roles === 1 ? 'role' : 'roles'} at ${firms} right now${including}${updated}`;
}

async function signedIn(next) {
  user = next;
  closePitch();
  access = await accessLevel();
  await loadProfile();

  if (OPEN.has(access)) {
    show('feed');
    // Straight from the email code: start on the welcome screen. A reload or a shared link keeps its own section.
    if (afterSignIn) location.hash = afterSignIn;
    else if (justSignedIn && !location.hash) location.hash = 'home';
    afterSignIn = '';
    justSignedIn = false;
    await loadFeed();
    setHomeAccount({ openProfile, openTour: () => openPitch() });
    promptForProfile();
    return;
  }

  app.hideFeed();
  showPaywall();
}

async function accessLevel() {
  const { data, error } = await supabase.rpc('access_level');
  if (error) {
    console.error(error);
    return 'none';
  }
  return data ?? 'none';
}

/** The same feed read again in the background, for the "new roles" check: nothing on the page is cleared. */
async function refreshFeed() {
  if (!user) return;
  const { data, error } = await supabase.from('site_snapshots').select('data').eq('id', 'current').maybeSingle();
  if (error || !data?.data || !user) return;
  feedJobs = data.data.jobs ?? [];
  app.showFeed(data.data, { background: true });
}

async function loadFeed() {
  app.hideFeed('Loading postings…');
  const { data, error } = await supabase.from('site_snapshots').select('data').eq('id', 'current').maybeSingle();
  if (error || !data) {
    app.hideFeed(error ? `Couldn't load postings. ${error.message}` : 'The job list is being built. Check back in a few minutes.');
    return;
  }
  feedJobs = data.data?.jobs ?? [];
  app.showFeed(data.data);
  app.setRefetch(refreshFeed);
  app.setTracker(trackerStore());
  // Watchlists (migration 0017) stay hidden until site.yml switches them on,
  // and during the private beta the database says whether this member is a
  // tester. The database enforces the same rule on every read and write.
  await setWatchStore(CONFIG.watchlists && (await watchAllowed()) ? watchStore() : null);
  fillWatch();
  // Development reports (migration 0019) stay off until site.yml switches them on.
  await setReportStore(CONFIG.developmentReports ? reportStore() : null);
  // Market data sits in the same members-only table, one row of its own.
  app.setMarketLoader(async () => {
    const market = await supabase.from('site_snapshots').select('data').eq('id', 'market').maybeSingle();
    if (market.error) throw new Error(market.error.message);
    return market.data?.data ?? null;
  }, async (path) => {
    // Each market's full development list is its own row, "developments/<market>.json" as on the open site.
    const row = await supabase.from('site_snapshots').select('data').eq('id', path).maybeSingle();
    if (row.error) throw new Error(row.error.message);
    return row.data?.data ?? null;
  });
}

/** The member's application tracker, kept in tracked_jobs (migration 0008). Each call throws on error. */
function trackerStore() {
  const table = () => supabase.from('tracked_jobs');
  const check = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    list: async () => check(await table().select('*').eq('user_id', user.id)) ?? [],
    save: async (row) => check(await table().upsert({ user_id: user.id, ...row }).select('*').single()),
    saveMany: async (rows) =>
      check(await table().upsert(rows.map((row) => ({ user_id: user.id, ...row }))).select('*')) ?? [],
    remove: async (jobId) => check(await table().delete().eq('user_id', user.id).eq('job_id', jobId))
  };
}

/** Whether the database lets this member use watchlists: false on any error, such as 0017 not applied. */
async function watchAllowed() {
  const { data, error } = await supabase.rpc('watch_beta_access');
  return !error && data === true;
}

/** The member's watchlist, kept in watchlist_items (migration 0017). Each call throws on error. */
function watchStore() {
  const table = () => supabase.from('watchlist_items');
  const check = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    list: async () => check(await table().select('*').eq('user_id', user.id).order('created_at')) ?? [],
    add: async (item) => check(await table().insert({ user_id: user.id, ...item }).select('*').single()),
    remove: async (id) => check(await table().delete().eq('user_id', user.id).eq('id', id))
  };
}

/** The member's development reports and the verified ones, migration 0019. Each call throws on error. */
function reportStore() {
  const check = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    list: async () =>
      check(
        await supabase
          .from('development_reports')
          .select('id, city, name, address, lat, lng, status, review_note, possible_duplicate_of, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
      ) ?? [],
    published: async () => check(await supabase.from('published_development_reports').select('*').limit(2000)) ?? [],
    submit: async (row, photo) => {
      let photo_path = null;
      if (photo) {
        photo_path = `${user.id}/${crypto.randomUUID()}.${photo.type.split('/')[1]}`;
        check(await supabase.storage.from('development-report-photos').upload(photo_path, photo, { contentType: photo.type }));
      }
      return check(
        await supabase
          .from('development_reports')
          .insert({ ...row, photo_path })
          .select('id, city, name, address, lat, lng, status, review_note, possible_duplicate_of, created_at')
          .single()
      );
    }
  };
}

/** True once migration 0017 is in and watchlists are switched on. */
function watchReady() {
  return Boolean(CONFIG.watchlists) && watchOn() && Boolean(profile) && 'watch_emails' in profile;
}

let watchBound = false;

/** The profile's watchlist section: the digest switch, how often, and what's followed. */
function fillWatch() {
  const box = $('watch-settings');
  if (!box) return;
  box.hidden = !watchReady();
  if (box.hidden) return;
  const form = $('profile-form');
  form.watchEmails.checked = Boolean(profile?.watch_emails);
  const frequency = profile?.digest_frequency ?? DEFAULT_FREQUENCY;
  for (const radio of form.querySelectorAll('input[name="digestFrequency"]')) radio.checked = radio.value === frequency;
  const draw = () => drawWatchList($('watch-list'), $('watch-count'), metricLabel);
  draw();
  if (!watchBound) {
    watchBound = true;
    onWatchChange(draw);
  }
}

function metricLabel(key) {
  return metricName(key);
}

/** Signed in, but the database hasn't opened the account. No payment is ever asked for. */
function showPaywall() {
  $('paywall-lede').textContent = `You're signed in as ${user.email}, but Terra couldn't open your account yet. Sign out and sign in again with a fresh email code. If it keeps happening, Terra may be mid-update; try again later.`;
  show('paywall');
}

// ---------------------------------------------------------------------------
// Sign-in
// ---------------------------------------------------------------------------

let pendingEmail = '';
/** 'create' makes an account for a new address; 'signin' only signs in an existing one. */
let authMode = 'create';
/** Set when a code was just accepted, so the welcome screen opens once. */
let justSignedIn = false;

function setAuthMode(mode) {
  authMode = mode;
  $('mode-create').setAttribute('aria-pressed', String(mode === 'create'));
  $('mode-signin').setAttribute('aria-pressed', String(mode === 'signin'));
  $('signin-submit').textContent = mode === 'create' ? 'Create free account' : 'Email me a sign-in code';
}

/** Opens the hero's email form in place of its two buttons (it waits behind them until someone asks for it). */
function openHeroForm() {
  $('gate')?.classList.add('form-open');
}

function toForm(mode, why = '') {
  hideLanding();
  setAuthMode(mode);
  openHeroForm();
  if (why) note('signin-status', why);
  $('gate').scrollIntoView({ behavior: 'smooth', block: 'center' });
  ($('verify').hidden ? $('signin-email') : $('verify-code')).focus({ preventScroll: true });
}

function bindSignIn() {
  $('mode-create').addEventListener('click', () => setAuthMode('create'));
  $('mode-signin').addEventListener('click', () => setAuthMode('signin'));
  $('signin-jump').addEventListener('click', () => toForm('signin'));
  $('welcome-start').addEventListener('click', () => toForm('create'));
  $('welcome-signin').addEventListener('click', () => toForm('signin'));
  // The hero's two buttons: the map is for members, so it starts an account too, and says so.
  $('hero-map')?.addEventListener('click', () => toForm('create', 'The map is free with an account. Enter your email to make one, or switch to Sign in.'));
  $('hero-create')?.addEventListener('click', () => toForm('create'));
  $('signin').addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = $('signin-email').value.trim();
    if (!isEmail(email)) return note('signin-status', 'Enter your email address.', true);

    $('signin-submit').disabled = true;
    // A typed code rather than a link: school mail filters often flag sign-in
    // links as suspicious, and a code also works when the email is opened on
    // another device. The code is also what confirms the address.
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: authMode === 'create' } });
    $('signin-submit').disabled = false;

    if (error) {
      const busy = error.status === 429 || /rate limit/i.test(error.message);
      const unknown = authMode === 'signin' && /signups? not allowed|user not found/i.test(error.message);
      return note('signin-status', busy
        ? 'Too many sign-in emails were sent in the last hour. Please try again in a little while.'
        : unknown
          ? 'No account uses that email yet. Choose "Create free account" to make one.'
          : `Couldn't send the code: ${error.message}`, true);
    }
    pendingEmail = email;
    $('verify').hidden = false;
    $('verify-code').focus();
    note('signin-status', `We emailed a code to ${email}. Enter it above. It expires in an hour.`);
  });

  $('verify').addEventListener('submit', async (event) => {
    event.preventDefault();
    const token = $('verify-code').value.replace(/\s/g, '');
    if (!pendingEmail || !/^\d{6,10}$/.test(token)) return note('signin-status', 'Enter the code from the email.', true);
    $('verify-submit').disabled = true;
    const { error } = await supabase.auth.verifyOtp({ email: pendingEmail, token, type: 'email' });
    $('verify-submit').disabled = false;
    if (error) return note('signin-status', "That code didn't work. Check it, or send a new one.", true);
    justSignedIn = true;
    $('verify').hidden = true;
    $('verify-code').value = '';
    $('signin-status').hidden = true;
  });

  for (const id of ['paywall-signout', 'signout']) {
    $(id).addEventListener('click', () => supabase.auth.signOut());
  }
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

function bindProfile() {
  const form = $('profile-form');
  for (const year of gradYears()) form.gradYear.append(new Option(String(year), String(year)));
  for (const city of PROFILE_CITIES) form.homeCity.append(new Option(city, city));
  $('sector-options').replaceChildren(...PROFILE_SECTORS.map((sector) => checkChip('sectors', sector)));
  $('alert-city-options').replaceChildren(...PROFILE_CITIES.map((city) => checkChip('alertCities', city)));
  $('alert-kind-options').replaceChildren(...ALERT_KINDS.map((kind) => checkChip('alertKinds', kind)));

  $('account-button').addEventListener('click', openProfile);
  $('pp-go').addEventListener('click', () => {
    $('profile-prompt').close();
    openProfile();
  });
  $('pp-later').addEventListener('click', () => $('profile-prompt').close());
  // Any way out (either button, or Escape) counts as answered.
  $('profile-prompt').addEventListener('close', dismissPrompt);
  $('profile-close').addEventListener('click', closeProfile);
  form.addEventListener('submit', saveProfile);
  $('avatar-file').addEventListener('change', (event) => uploadAvatar(event.target));
  $('resume-file').addEventListener('change', (event) => uploadResume(event.target));
  $('resume-remove').addEventListener('click', removeResume);
}

/** False when the profile row predates migration 0007's alert columns. */
function alertsReady() {
  return !profile || 'email_alerts' in profile;
}

function checkChip(name, value) {
  const label = document.createElement('label');
  label.className = 'check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.name = name;
  box.value = value;
  label.append(box, document.createTextNode(value));
  return label;
}

function checked(form, name) {
  return [...form.querySelectorAll(`input[name="${name}"]:checked`)].map((box) => box.value);
}

// A new account (no name, school or resume yet) is asked once to fill in its
// profile. Answering it either way is remembered on this device; saving a
// name, school or resume ends it everywhere.
const PROMPT_KEY = 'terra.profilePromptDismissed';

function profileIsEmpty() {
  return !profile?.name && !profile?.school && !profile?.resume_path;
}

function promptDismissed() {
  try {
    return (localStorage.getItem(PROMPT_KEY) ?? '').split(',').includes(user.id);
  } catch {
    return false;
  }
}

function dismissPrompt() {
  try {
    const ids = (localStorage.getItem(PROMPT_KEY) ?? '').split(',').filter(Boolean);
    localStorage.setItem(PROMPT_KEY, [...new Set([...ids, user.id])].join(','));
  } catch {
    // Private windows can refuse storage; the prompt just comes back next visit.
  }
}

function promptForProfile() {
  const dialog = $('profile-prompt');
  if (!user || !profileIsEmpty() || promptDismissed() || dialog.open) return;
  // A posting opened from a ?job= link keeps the screen.
  if ($('job-panel').open) return;
  dialog.showModal();
}

function openProfile() {
  fillProfile();
  note('profile-status', '');
  note('upload-status', '');
  show('profile');
  window.scrollTo({ top: 0 });
}

function closeProfile() {
  if (OPEN.has(access)) show('feed');
  else showPaywall();
}

async function loadProfile() {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) console.error(error);
  profile = data ?? null;
  avatarUrl = null;
  if (profile?.avatar_path) {
    const signed = await supabase.storage.from('avatars').createSignedUrl(profile.avatar_path, 60 * 60);
    avatarUrl = signed.data?.signedUrl ?? null;
  }
  drawAvatars();
  app.setProfile(toMatchProfile(profile));
  shareAlerts();
}

/**
 * The Jobs page's "Email me roles like these": what the member's daily alerts
 * cover now, and turning them on (or widening them) for the shown filters.
 * Null while there is no profile or migration 0007's alert columns are missing.
 */
function shareAlerts() {
  if (!app.setAlerts) return;
  if (!user || !profile || !('email_alerts' in profile)) return app.setAlerts(null);
  app.setAlerts({
    email: user.email,
    openProfile,
    plan: (filters) => alertPlan(profile, filters),
    turnOn: async (filters) => {
      const plan = alertPlan(profile, filters);
      const ok = await writeProfile(alertRow(plan.next));
      if (ok) fillProfile();
      return ok;
    }
  });
}

function toMatchProfile(row) {
  if (!row) return null;
  return {
    school: row.school,
    gradYear: row.grad_year,
    homeCity: row.home_city,
    sectors: row.sectors ?? [],
    relocationOpen: Boolean(row.relocation_open),
    resumeText: row.resume_text
  };
}

const CAP_SVG =
  '<svg class="school-icon" viewBox="0 0 24 24" width="20" height="20" role="img" aria-label="Graduation cap"><path fill="currentColor" d="M12 3 1 9l11 6 9-4.9V17h2V9L12 3zm-6.8 9.2V16c0 1.7 3 3 6.8 3s6.8-1.3 6.8-3v-3.8L12 16l-6.8-3.8z"/></svg>';

/** The school icon and name for a .edu email; hidden for any other email. */
function drawSchool(email) {
  const line = $('profile-school');
  const school = schoolFor(email);
  line.replaceChildren();
  line.hidden = !school;
  if (!school) return;
  const img = document.createElement('img');
  img.className = 'school-icon';
  img.width = 20;
  img.height = 20;
  img.alt = school.alt;
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => {
    const wrap = document.createElement('span');
    wrap.innerHTML = CAP_SVG;
    wrap.firstChild.setAttribute('aria-label', school.alt);
    img.replaceWith(wrap.firstChild);
  }, { once: true });
  img.src = school.iconUrl;
  const name = document.createElement('span');
  name.textContent = school.name;
  line.append(img, name);
}

function fillProfile() {
  const form = $('profile-form');
  form.elements.name.value = profile?.name ?? '';
  form.school.value = profile?.school ?? '';
  // A year older than the list still shows, so saving doesn't drop it.
  const year = profile?.grad_year ? String(profile.grad_year) : '';
  if (year && ![...form.gradYear.options].some((option) => option.value === year)) form.gradYear.append(new Option(year, year));
  form.gradYear.value = year;
  form.major.value = profile?.major ?? '';
  form.homeCity.value = profile?.home_city ?? '';
  form.relocationOpen.checked = Boolean(profile?.relocation_open);
  for (const box of form.querySelectorAll('input[name="sectors"]')) box.checked = (profile?.sectors ?? []).includes(box.value);
  $('alert-settings').hidden = !alertsReady();
  fillWatch();
  form.emailAlerts.checked = Boolean(profile?.email_alerts);
  for (const box of form.querySelectorAll('input[name="alertCities"]')) box.checked = (profile?.alert_cities ?? []).includes(box.value);
  for (const box of form.querySelectorAll('input[name="alertKinds"]')) box.checked = (profile?.alert_kinds ?? []).includes(box.value);
  form.goodMatchesOnly.checked = (profile?.alert_min_match ?? 0) >= ALERT_GOOD_MATCH;

  // The saved name heads the page once there is one.
  $('profile-title').textContent = profile?.name?.trim() || 'Your profile';
  $('profile-email').textContent = user.email;
  drawSchool(user.email);
  $('profile-access').textContent =
    OPEN.has(access) ? 'Free account' : 'Not open yet';
  const billing = $('billing');
  billing.hidden = !(access === 'subscriber' && CONFIG.billingPortalLink);
  if (!billing.hidden) billing.href = CONFIG.billingPortalLink;

  drawResume();
  drawProgress();
}

/** The profile steps that make matching and alerts work, from the saved row. Each open step jumps to its field. */
function drawProgress() {
  const form = $('profile-form');
  const steps = [
    ['Your name', Boolean(profile?.name), () => form.elements.name],
    ['College and class year', Boolean(profile?.school && profile?.grad_year), () => (profile?.school ? form.gradYear : form.school)],
    ['Home city', Boolean(profile?.home_city), () => form.homeCity],
    ['Resume uploaded', Boolean(profile?.resume_path), () => $('resume-file')],
    ['Sectors you want', Boolean(profile?.sectors?.length), () => form.querySelector('input[name="sectors"]')]
  ];
  if (alertsReady()) steps.push(['Daily alerts on', Boolean(profile?.email_alerts), () => form.emailAlerts]);
  const done = steps.filter(([, ok]) => ok).length;
  const pct = Math.round((done / steps.length) * 100);
  $('prof-meter-title').textContent = done === steps.length ? 'Profile complete' : `Profile ${pct}% complete`;
  $('prof-meter-count').textContent = `${done} of ${steps.length}`;
  $('prof-meter-fill').style.width = `${pct}%`;
  $('prof-steps').replaceChildren(
    ...steps.map(([label, ok, field]) => {
      const li = document.createElement('li');
      li.className = ok ? 'done' : 'todo';
      const mark = document.createElement('i');
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = ok ? '✓' : '';
      if (ok) {
        li.append(mark, label);
        return li;
      }
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'link';
      go.textContent = label;
      go.addEventListener('click', () => {
        const node = field();
        node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        node?.focus({ preventScroll: true });
      });
      li.append(mark, go);
      return li;
    })
  );
}

/**
 * The skills open postings ask for that the resume doesn't show, as a share
 * of the postings that name any skill. Hidden without a resume or postings.
 */
function drawGaps(matcher, have) {
  const box = $('skill-gaps');
  const asking = feedJobs.filter((job) => job.match?.required?.length);
  if (!matcher?.resumeSkillKeys || !asking.length) {
    box.hidden = true;
    return;
  }
  const counts = new Map();
  for (const job of asking) {
    for (const key of new Set(job.match.required)) if (!have.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
  box.hidden = false;
  $('gaps-count').textContent = `Across ${asking.length} open ${asking.length === 1 ? 'role' : 'roles'}`;
  if (!top.length) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = 'Your resume covers every skill these postings name.';
    $('gaps').replaceChildren(p);
    return;
  }
  $('gaps').replaceChildren(
    ...top.map(([key, n]) => {
      const pct = Math.round((n / asking.length) * 100);
      const row = document.createElement('div');
      row.className = 'gap-row';
      const name = document.createElement('b');
      name.textContent = matcher.skillLabel(key);
      const bar = document.createElement('span');
      bar.className = 'meter-bar';
      const fill = document.createElement('i');
      fill.style.width = `${Math.max(pct, 2)}%`;
      bar.append(fill);
      const value = document.createElement('span');
      value.className = 'meta';
      value.textContent = `${pct}% of roles`;
      row.append(name, bar, value);
      return row;
    })
  );
}

async function drawResume() {
  const has = Boolean(profile?.resume_path);
  $('resume-button-label').textContent = has ? 'Replace resume' : 'Upload resume';
  $('resume-remove').hidden = !has;
  $('resume-state').textContent = has
    ? 'Resume on file. Jobs that fit it are marked Best match.'
    : 'PDF, Word or text, up to 5 MB. We use it to highlight your best matches.';

  let skills = [];
  let matcher = null;
  if (profile?.resume_text) {
    try {
      matcher = await import('./match.js');
      skills = matcher.resumeSkills(profile.resume_text);
    } catch {
      skills = [];
    }
  }
  $('resume-skills-title').hidden = !skills.length;
  drawGaps(matcher, new Set(matcher?.resumeSkillKeys?.(profile.resume_text) ?? []));
  $('resume-skills').replaceChildren(
    ...skills.map((skill) => {
      const li = document.createElement('li');
      li.textContent = skill;
      return li;
    })
  );
}

function drawAvatars() {
  for (const node of [$('account-avatar'), $('profile-avatar')]) {
    node.replaceChildren();
    node.style.backgroundImage = avatarUrl ? `url("${avatarUrl}")` : '';
    if (!avatarUrl) node.textContent = initials(profile?.name, user?.email);
  }
}

async function saveProfile(event) {
  event.preventDefault();
  const form = event.target;
  const row = profileRow({
    name: form.elements.name.value,
    school: form.school.value,
    gradYear: form.gradYear.value,
    major: form.major.value,
    homeCity: form.homeCity.value,
    relocationOpen: form.relocationOpen.checked,
    sectors: checked(form, 'sectors')
  });
  const alerts = alertRow({
    emailAlerts: form.emailAlerts.checked,
    alertCities: checked(form, 'alertCities'),
    alertKinds: checked(form, 'alertKinds'),
    goodMatchesOnly: form.goodMatchesOnly.checked
  });
  const turnedOn = alerts.email_alerts && !profile?.email_alerts;

  const digest = watchReady()
    ? digestRow({ watchEmails: form.watchEmails.checked, digestFrequency: form.querySelector('input[name="digestFrequency"]:checked')?.value })
    : {};

  $('profile-save').disabled = true;
  const saved = await writeProfile({ ...row, ...alerts, ...digest });
  // The alert columns arrive with migration 0007; until it has run, save the rest.
  if (!saved && (await writeProfile(row))) {
    $('profile-save').disabled = false;
    $('alert-settings').hidden = true;
    return note('profile-status', "Saved. Job alerts aren't available yet.");
  }
  $('profile-save').disabled = false;
  if (saved) note('profile-status', turnedOn ? `Saved. Job alerts will go to ${user.email} each morning.` : 'Saved.');
}

/** Upsert part of the user's profile row and refresh everything that reads it. */
async function writeProfile(fields) {
  const { data, error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, ...fields })
    .select('*')
    .single();
  if (error) {
    note('profile-status', `Couldn't save: ${error.message}`, true);
    return false;
  }
  profile = data;
  drawAvatars();
  drawResume();
  drawProgress();
  app.setProfile(toMatchProfile(profile));
  shareAlerts();
  return true;
}

async function uploadAvatar(input) {
  const file = input.files?.[0];
  input.value = '';
  const problem = fileProblem(file, 'avatar');
  if (problem) return note('upload-status', problem, true);

  note('upload-status', 'Uploading picture…');
  const path = storagePath(user.id, 'avatar');
  const { error } = await supabase.storage.from('avatars').upload(path, file, { upsert: true, contentType: file.type });
  if (error) return note('upload-status', `Couldn't upload: ${error.message}`, true);

  if (await writeProfile({ avatar_path: path })) {
    const signed = await supabase.storage.from('avatars').createSignedUrl(path, 60 * 60);
    avatarUrl = signed.data?.signedUrl ?? null;
    drawAvatars();
    note('upload-status', 'Picture updated.');
  }
}

async function uploadResume(input) {
  const file = input.files?.[0];
  input.value = '';
  const problem = fileProblem(file, 'resume');
  if (problem) return note('upload-status', problem, true);

  note('upload-status', 'Reading your resume…');
  let text;
  try {
    const { extractResumeText } = await import('./vendor/resume.js');
    text = (await extractResumeText(file)).replace(/\s+/g, ' ').trim().slice(0, RESUME_TEXT_LIMIT);
  } catch (error) {
    console.error(error);
    return note('upload-status', "Couldn't read that file. Try saving your resume as a PDF.", true);
  }
  if (!text) {
    return note('upload-status', "That file has no text we can read (a scanned image?). Try a PDF exported from Word or Google Docs.", true);
  }

  note('upload-status', 'Uploading resume…');
  const path = storagePath(user.id, 'resume', file.name);
  const { error } = await supabase.storage
    .from('resumes')
    .upload(path, file, { upsert: true, contentType: resumeContentType(file.name) });
  if (error) return note('upload-status', `Couldn't upload: ${error.message}`, true);

  // A resume of a different type lands at a different path; drop the old one.
  if (profile?.resume_path && profile.resume_path !== path) {
    await supabase.storage.from('resumes').remove([profile.resume_path]);
  }
  if (await writeProfile({ resume_path: path, resume_text: text })) {
    note('upload-status', 'Resume saved. Your best matches are now marked in the job list.');
  }
}

async function removeResume() {
  if (!profile?.resume_path) return;
  const { error } = await supabase.storage.from('resumes').remove([profile.resume_path]);
  if (error) return note('upload-status', `Couldn't remove: ${error.message}`, true);
  if (await writeProfile({ resume_path: null, resume_text: null })) note('upload-status', 'Resume removed.');
}

function note(id, message, isError = false) {
  const node = $(id);
  node.textContent = message;
  node.hidden = !message;
  node.classList.toggle('error', isError);
}
