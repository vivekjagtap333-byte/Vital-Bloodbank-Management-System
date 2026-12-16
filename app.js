import React, { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { API_ENDPOINTS, apiRequest, clearAccessToken, googleClientId, isSeedMode } from './src/services/api.js';
import { emptyData, loadSeedData, saveSeedData } from './src/services/dataSource.js';

const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'];
let data = emptyData();
let page = 'landing';
let searchText = '';
let filters = { blood: 'All', status: 'All' };
let editing = null;
let heroSlide = 0;
let workflowRotation = 0;
let googleIdentityInitialized = false;
let currentUser = null;
let backendLoading = !isSeedMode;
let backendError = '';
let backendLoaded = isSeedMode;

const pageRoot = createRoot(document.getElementById('page-content'));

function PageView({ html }) {
  useEffect(() => {
    renderGoogleButton();
  }, [html]);
  return React.createElement('div', { dangerouslySetInnerHTML: { __html: html } });
}

class PageErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed
      ? React.createElement(
          'div',
          { className: 'state-card', role: 'alert' },
          React.createElement('strong', null, 'This page could not be displayed.'),
          React.createElement('p', null, 'Return to the overview and try again.'),
        )
      : this.props.children;
  }
}

const todayIso = () => new Date().toISOString().slice(0, 10);
const isExpired = (expiry) => Boolean(expiry && expiry < todayIso());
const save = () => {
  if (isSeedMode) saveSeedData(data);
  const totalUnits = data.stock.reduce((sum, x) => sum + Number(x.units || 0), 0);
  const navStock = document.getElementById('nav-stock');
  if (navStock) navStock.textContent = totalUnits;
};
const esc = (x) =>
  String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const bankName = (id) => data.banks.find((x) => x.id == id)?.name || '';
const hospitalName = (id) => {
  const x = data.hospitals?.find((h) => h.id == id);
  return x ? `${x.name} - ${x.city}` : '';
};
const donorName = (id) => data.donors.find((x) => x.id == id)?.name || '';
const recipientName = (id) => data.recipients.find((x) => x.id == id)?.name || '';
const prettyDate = (s) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const statusPill = (s) => `<span class="status status-${String(s).toLowerCase().replace(/[^a-z0-9-]/g, '')}">${esc(s)}</span>`;
const initials = (n) =>
  String(n || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((v) => v[0])
    .join('')
    .toUpperCase();

function greetingText() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function updateProfileUI() {
  const name = currentUser?.name || 'Admin desk';
  const email = currentUser?.email || (isSeedMode ? 'Demo workspace' : 'Blood bank manager');
  const shortName = initials(name) || 'AD';
  const nameNode = document.getElementById('profile-name');
  const emailNode = document.getElementById('profile-email');
  const topName = document.getElementById('top-user-name');
  if (nameNode) nameNode.textContent = name;
  if (emailNode) emailNode.textContent = email;
  if (topName) topName.textContent = currentUser?.name || '';
  for (const id of ['profile-avatar', 'top-avatar']) {
    const avatar = document.getElementById(id);
    if (!avatar) continue;
    if (currentUser?.pictureUrl) {
      const image = document.createElement('img');
      image.src = currentUser.pictureUrl;
      image.alt = '';
      image.referrerPolicy = 'no-referrer';
      avatar.replaceChildren(image);
    } else {
      avatar.textContent = shortName;
    }
  }
}

const heading = (title, desc, actions = '') =>
  `<div class="page-heading"><div><div class="eyebrow">VITALFLOW / ${esc(title.toUpperCase())}</div><h1>${esc(title)}</h1><p>${esc(desc)}</p></div><div class="heading-actions">${actions}</div></div>`;

function toast(msg, error = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' error' : '');
  el.textContent = msg;
  document.getElementById('toast-root').append(el);
  setTimeout(() => el.remove(), 3000);
}

function statCard(label, value, sub, icon) {
  return `<div class="stat-card"><div class="stat-top">${label}<span class="stat-icon">${icon}</span></div><div class="stat-value">${value}</div><div class="stat-sub">${sub}</div></div>`;
}

function publicBrand() {
  return `<a class="public-brand" href="#landing" aria-label="VitalFlow Blood Bank home"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 48 48" focusable="false"><path class="logo-drop" d="M24 5C19.5 12.6 10 22.1 10 31a14 14 0 0 0 28 0C38 22.1 28.5 12.6 24 5Z"/><path class="logo-cross" d="M22 19h4v8h8v4h-8v8h-4v-8h-8v-4h8z"/></svg></span><span class="brand-copy"><span class="brand-name">Vital<span class="brand-accent">Flow</span></span><span class="brand-tagline">BLOOD BANK</span></span></a>`;
}

const heroSlides = [
  { src: 'https://images.pexels.com/photos/12193105/pexels-photo-12193105.jpeg?auto=compress&cs=tinysrgb&w=1400', alt: 'A donor giving a thumbs up after donating blood', title: 'A generous act can change a life.', caption: 'Every donor makes a difference.' },
  { src: 'https://images.pexels.com/photos/8460349/pexels-photo-8460349.jpeg?auto=compress&cs=tinysrgb&w=1400', alt: 'A healthcare worker caring for a patient in a clinic', title: 'People first, at every step.', caption: 'Give care teams a clearer view.' },
  { src: 'https://images.pexels.com/photos/37191912/pexels-photo-37191912.jpeg?auto=compress&cs=tinysrgb&w=1400', alt: 'Healthcare staff organizing a community blood donation event', title: 'Stronger care is shared.', caption: 'Keep your whole workflow connected.' },
];

function heroGallery() {
  return `<div class="hero-gallery" role="region" aria-label="Blood donation stories"><div class="hero-slider-window"><div class="hero-slider-track" style="transform:translateX(-${heroSlide * 100}%)">${heroSlides
    .map(
      (slide, i) =>
        `<figure class="hero-slide ${i === heroSlide ? 'is-active' : ''}" aria-label="Photo ${i + 1} of ${heroSlides.length}"><img src="${slide.src}" alt="${slide.alt}" ${i === heroSlide ? 'fetchpriority="high"' : 'loading="lazy"'}><span class="hero-photo-shade"></span><figcaption><strong>${slide.title}</strong><small>${slide.caption}</small></figcaption></figure>`,
    )
    .join('')}</div><button class="hero-slide-arrow hero-slide-prev" data-action="hero-prev" aria-label="Previous photo">&#8592;</button><button class="hero-slide-arrow hero-slide-next" data-action="hero-next" aria-label="Next photo">&#8594;</button></div><div class="hero-slider-meta"><span>PEOPLE. PURPOSE. LIFESAVING CARE.</span><div class="hero-slider-dots">${heroSlides
    .map(
      (_, i) =>
        `<button class="hero-slider-dot ${i === heroSlide ? 'active' : ''}" data-action="hero-slide" data-index="${i}" aria-label="Show photo ${i + 1}" aria-current="${i === heroSlide ? 'true' : 'false'}"></button>`,
    )
    .join('')}</div><span class="hero-slide-count">0${heroSlide + 1} <i>/</i> 0${heroSlides.length}</span></div></div>`;
}

function rotateWorkflow(direction) {
  const track = document.getElementById('workflow-track');
  if (!track) return;
  workflowRotation = (workflowRotation + direction * 90 + 360) % 360;
  track.style.setProperty('--workflow-rotation', `${workflowRotation}deg`);
}

function landingPage() {
  const primaryCta = isSeedMode
    ? `<button class="btn btn-primary btn-large" data-page="overview">Explore the live demo <span aria-hidden="true">→</span></button><a class="btn btn-large" href="#signup">Get started</a>`
    : `<a class="btn btn-primary btn-large" href="#signup">Get started <span aria-hidden="true">→</span></a><a class="btn btn-large" href="#login">Log in</a>`;
  const closingCta = isSeedMode
    ? `<button class="btn btn-primary btn-large" data-page="overview">Open demo workspace <span aria-hidden="true">→</span></button>`
    : `<a class="btn btn-primary btn-large" href="#login">Open workspace <span aria-hidden="true">→</span></a>`;

  return `<main class="marketing-page"><header class="marketing-nav">${publicBrand()}<nav class="marketing-account-nav" aria-label="Account navigation"><div class="marketing-nav-actions"><a class="marketing-link" href="#login">Log in</a><a class="btn btn-primary" href="#signup">Create account <span aria-hidden="true">&#8594;</span></a></div></nav></header><section class="hero"><div class="hero-copy"><div class="hero-tagline"><span>Every donation carries hope.</span><span>Every connection brings care closer.</span></div><div class="hero-kicker"><span class="hero-kicker-dot"></span> BLOOD BANK OPERATIONS, MADE CLEAR</div><h1>Every donation.<br><span>Every life.</span><br>Connected.</h1><p class="hero-lede">A calmer way to manage donors, blood inventory, requests and appointments — all in one place.</p><div class="hero-actions">${primaryCta}</div><div class="hero-note"><span class="hero-note-check">✓</span> Built for the people who keep care moving</div></div><div class="hero-art">${heroGallery()}</div></section><section class="trust-strip"><div><strong>One clear view</strong><span>for daily operations</span></div><i></i><div><strong>Faster coordination</strong><span>from donor to recipient</span></div><i></i><div><strong>More confident decisions</strong><span>with current stock at a glance</span></div></section><section class="blood-groups-section" aria-labelledby="blood-groups-title"><div class="blood-groups-heading"><div class="eyebrow">EIGHT BLOOD GROUPS</div><h2 id="blood-groups-title">Every group matters.</h2><p>Keep all eight blood groups easy to recognize and manage.</p></div><div class="blood-groups-grid" role="list" aria-label="Blood groups">${bloodGroups
    .map((g) => `<article class="blood-group-card" role="listitem"><span class="blood-type-drop" aria-hidden="true"></span><strong>${g}</strong></article>`)
    .join('')}</div></section><section class="features"><div class="section-intro"><div class="eyebrow">A BETTER WAY TO KEEP TRACK</div><h2>Care moves faster when<br>the details are together.</h2><p>Bring the essential workflows into one simple workspace.</p></div><div class="feature-carousel"><button class="feature-arrow" data-action="features-prev" aria-label="Previous features">&#8592;</button><div class="feature-grid" id="feature-track" role="region" aria-label="VitalFlow features" tabindex="0"><article class="feature-card"><img class="feature-photo" src="https://images.pexels.com/photos/4531307/pexels-photo-4531307.jpeg?auto=compress&cs=tinysrgb&w=800" alt="Blood donation bags representing available inventory" loading="lazy"><span class="feature-icon">▣</span><h3>Know what's available</h3><p>See blood groups, components and stock levels at a glance. Spot low or expired inventory before it becomes a bottleneck.</p><button class="text-link" data-page="stock">View inventory →</button></article><article class="feature-card"><img class="feature-photo" src="https://images.pexels.com/photos/12193090/pexels-photo-12193090.jpeg?auto=compress&cs=tinysrgb&w=800" alt="A donor giving blood in a medical setting" loading="lazy"><span class="feature-icon feature-icon-rose">♙</span><h3>Keep people connected</h3><p>Manage donor and recipient records alongside the hospitals and blood banks they rely on.</p><button class="text-link" data-page="donors">Explore donor records →</button></article><article class="feature-card"><img class="feature-photo" src="https://images.pexels.com/photos/6285363/pexels-photo-6285363.jpeg?auto=compress&cs=tinysrgb&w=800" alt="A healthcare worker examining a blood sample" loading="lazy"><span class="feature-icon feature-icon-green">↗</span><h3>Move every request forward</h3><p>Review priority requests, follow donation status and keep appointments organized.</p><button class="text-link" data-page="requests">See the workflow →</button></article></div><button class="feature-arrow" data-action="features-next" aria-label="Next features">&#8594;</button></div></section><section class="workflow-section"><div class="workflow-heading"><div><div class="eyebrow">A CONNECTED WORKFLOW</div><h2>From donor visit<br>to ready inventory.</h2></div><p>Keep each important step visible to your team, so the next action is easier to take.</p></div><div class="workflow-carousel"><div class="workflow-steps" id="workflow-track" style="--workflow-rotation:${workflowRotation}deg" role="region" aria-label="Connected blood bank workflow" tabindex="0"><article class="workflow-step"><span class="workflow-number">01</span><div class="workflow-step-icon"><svg class="workflow-svg" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M3 20a6 6 0 0 1 12 0M19 8v6M16 11h6"/></svg></div><h3>Welcome donors</h3><p>Keep donor details and upcoming appointments organized.</p><img class="workflow-photo" src="https://images.pexels.com/photos/18523230/pexels-photo-18523230.jpeg?auto=compress&cs=tinysrgb&w=480" alt="A person donating blood at a clinic" loading="lazy"></article><article class="workflow-step"><span class="workflow-number">02</span><div class="workflow-step-icon"><svg class="workflow-svg" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22a7 7 0 0 0 7-7c0-4-7-13-7-13S5 11 5 15a7 7 0 0 0 7 7Z"/><path d="M9 15a3 3 0 0 0 3 3"/></svg></div><h3>Record donations</h3><p>Track collection details and follow each donation through processing.</p><img class="workflow-photo" src="https://images.pexels.com/photos/37553387/pexels-photo-37553387.jpeg?auto=compress&cs=tinysrgb&w=480" alt="Blood donation taking place in a clinic" loading="lazy"></article><article class="workflow-step"><span class="workflow-number">03</span><div class="workflow-step-icon"><svg class="workflow-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg></div><h3>See available stock</h3><p>Review blood groups, components, quantities and expiry dates together.</p><img class="workflow-photo" src="https://images.pexels.com/photos/4531318/pexels-photo-4531318.jpeg?auto=compress&cs=tinysrgb&w=480" alt="A close-up view of a blood bag" loading="lazy"></article><article class="workflow-step"><span class="workflow-number">04</span><div class="workflow-step-icon"><svg class="workflow-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="18" rx="2"/><path d="M9 2h6v4H9zM8 14l2.5 2.5L16 11"/></svg></div><h3>Move requests forward</h3><p>Keep hospital requests visible and follow their fulfillment status.</p><img class="workflow-photo" src="https://images.pexels.com/photos/38068749/pexels-photo-38068749.jpeg?auto=compress&cs=tinysrgb&w=480" alt="Gloved hands placing blood samples into a laboratory holder" loading="lazy"></article></div></div></section><section class="faq-section"><div class="faq-heading"><div class="eyebrow">GOOD TO KNOW</div><h2>Before you get started.</h2><p>How VitalFlow works in demo and connected modes.</p></div><div class="faq-list"><details><summary>Can I explore the workspace without creating an account?</summary><p>${isSeedMode ? 'Yes. Choose “Explore the live demo” to open the workspace with sample records stored in your browser.' : 'This deployment is connected to a live backend. Sign up or log in to access your organization’s workspace.'}</p></details><details><summary>How does VitalFlow connect to MySQL?</summary><p>The React frontend communicates over HTTPS JSON APIs with the Node.js/Express backend, which manages MySQL transactions, inventory updates, and organization-scoped records.</p></details><details><summary>Can I sign in with Google or email and password?</summary><p>Yes. When connected to the backend API, both email/password authentication and Google Identity Services sign-in are supported with secure HttpOnly refresh sessions.</p></details></div></section><section class="closing-cta"><div><div class="eyebrow">VITALFLOW WORKSPACE</div><h2>Make room for what matters.</h2><p>Manage donors, blood stock, requests, and appointments in one clear view.</p></div>${closingCta}</section><footer class="marketing-footer">${publicBrand()}<span>Thoughtful tools for life-saving work.</span><small class="photo-credit">Photos: <a href="https://www.pexels.com/photo/a-man-in-white-polo-shirt-donating-blood-while-looking-at-the-camera-12193105/" target="_blank" rel="noreferrer">Frank Merino</a>, <a href="https://www.pexels.com/photo/nurse-wiping-the-arm-of-a-patient-8460349/" target="_blank" rel="noreferrer">Los Muertos Crew</a>, <a href="https://www.pexels.com/photo/blood-donation-event-in-piura-peru-under-a-canopy-37191912/" target="_blank" rel="noreferrer">Manuel Camacho-Navarro</a>, <a href="https://www.pexels.com/photo/bags-of-blood-4531307/" target="_blank" rel="noreferrer">Charlie-Helen Robinson</a>, <a href="https://www.pexels.com/photo/woman-wearing-a-white-uniform-holding-a-blood-sample-6285363/" target="_blank" rel="noreferrer">Gustavo Fring</a> / Pexels</small><nav><a href="#login">Log in</a><a href="#signup">Create account</a></nav></footer></main>`;
}

function loginPage() {
  const demoBlock = isSeedMode
    ? `<button class="btn demo-button" data-page="overview"><span class="demo-button-icon">◈</span> Explore the demo workspace</button>`
    : '';
  return `<main class="auth-layout"><aside class="auth-aside"><a class="auth-back" href="#landing">← Back to home</a><div class="auth-aside-content"><div class="auth-mark">✚</div><div class="eyebrow">VITALFLOW WORKSPACE</div><h1>Care work is better when everything connects.</h1><p>Keep your people, blood stock and requests in view.</p></div><span class="auth-aside-foot">A clearer view for life-saving work.</span></aside><section class="auth-main"><div class="auth-top">${publicBrand()}<span>New to VitalFlow? <a href="#signup">Create an account</a></span></div><div class="auth-card"><div class="eyebrow">WELCOME BACK</div><h2>Log in to your workspace</h2><p class="auth-subtitle">Enter your account details to continue.</p><form class="auth-form" data-auth-form="login"><label for="login-email">Email address</label><input id="login-email" name="email" type="email" placeholder="you@organization.org" autocomplete="email" required><label for="login-password">Password</label><input id="login-password" name="password" type="password" placeholder="Enter your password" autocomplete="current-password" required><button class="btn btn-primary auth-submit" type="submit">Log in <span aria-hidden="true">→</span></button><p class="auth-feedback" role="status" aria-live="polite"></p></form><div class="auth-divider"><span>OR</span></div>${demoBlock}<p class="auth-legal">${isSeedMode ? 'Demo mode does not use real accounts.' : 'Your session is protected with a secure server cookie.'}</p><p class="auth-switch">Don't have an account? <a href="#signup">Sign up</a></p></div></section></main>`;
}

function signupPage() {
  return `<main class="auth-layout"><aside class="auth-aside auth-aside-signup"><a class="auth-back" href="#landing">← Back to home</a><div class="auth-aside-content"><div class="auth-mark">✚</div><div class="eyebrow">BETTER COORDINATION STARTS HERE</div><h1>Bring your blood bank into one shared view.</h1><p>Simple tools for teams who help every donation go further.</p></div><span class="auth-aside-foot">A clearer view for life-saving work.</span></aside><section class="auth-main"><div class="auth-top">${publicBrand()}<span>Already have an account? <a href="#login">Log in</a></span></div><div class="auth-card"><div class="eyebrow">GET STARTED</div><h2>Create your account</h2><p class="auth-subtitle">Set up your workspace access.</p><form class="auth-form" data-auth-form="signup"><label for="signup-name">Your name</label><input id="signup-name" name="name" type="text" placeholder="Full name" autocomplete="name" required><label for="signup-organization">Organization name</label><input id="signup-organization" name="organizationName" type="text" placeholder="Blood bank or organization" autocomplete="organization" required><label for="signup-email">Work email</label><input id="signup-email" name="email" type="email" placeholder="you@organization.org" autocomplete="email" required><label for="signup-password">Create a password</label><input id="signup-password" name="password" type="password" placeholder="At least 12 characters" minlength="12" maxlength="72" autocomplete="new-password" required><button class="btn btn-primary auth-submit" type="submit">Create account <span aria-hidden="true">→</span></button><p class="auth-feedback" role="status" aria-live="polite"></p></form><p class="auth-legal">${isSeedMode ? 'Demo mode does not create real accounts.' : 'Your workspace is private to your organization. Use a unique password.'}</p><p class="auth-switch">Already registered? <a href="#login">Log in</a></p></div></section></main>`;
}

function overview() {
  const usableStock = data.stock.filter((x) => !isExpired(x.expiry));
  const total = usableStock.reduce((s, x) => s + Number(x.units || 0), 0);
  const expiredCount = data.stock.filter((x) => isExpired(x.expiry) && Number(x.units || 0) > 0).length;
  const pending = data.requests.filter((x) => x.status === 'Pending').length;
  const upcoming = data.appointments.filter((x) => x.status === 'Scheduled').length;
  const byGroup = bloodGroups.map((g) => ({
    g,
    n: usableStock.filter((x) => x.bloodGroup === g).reduce((s, x) => s + Number(x.units || 0), 0),
  }));
  const max = Math.max(1, ...byGroup.map((x) => x.n));
  const low = usableStock.filter((x) => Number(x.units) < 12).length;

  const recentItems = [
    ...data.requests.map((r) => ({
      kind: 'request',
      date: r.date || '',
      id: Number(r.id || 0),
      title: `${esc(recipientName(r.recipientId) || 'Recipient')} requested <strong>${esc(r.bloodGroup)}</strong>`,
      sub: `${prettyDate(r.date)} · ${esc(hospitalName(r.hospitalId) || 'Hospital')}`,
      status: r.status,
    })),
    ...data.donations.map((d) => ({
      kind: 'donation',
      date: d.date || '',
      id: Number(d.id || 0),
      title: `${esc(donorName(d.donorId) || 'Donor')} donated <strong>${esc(d.bloodGroup)}</strong> (${esc(d.quantity)} ml)`,
      sub: `${prettyDate(d.date)} · ${esc(bankName(d.bankId) || 'Blood bank')}`,
      status: d.status,
    })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .slice(0, 6);

  const userName = currentUser?.name ? esc(currentUser.name.split(' ')[0]) : 'Admin';
  return `${heading(`${greetingText()}, ${userName}`, 'Here is what is happening across your blood bank today.', `<button class="btn" data-action="export">Export report</button><button class="btn btn-primary" data-action="new-request">+ New request</button>`)}${low ? `<div class="alert-banner"><span class="alert-symbol">!</span><span><strong>${low} stock item${low > 1 ? 's' : ''} running low.</strong> Check low inventory and arrange a replenishment.</span><button data-page="stock">Review inventory →</button></div>` : ''}${expiredCount ? `<div class="alert-banner" role="alert"><span class="alert-symbol">⚠</span><span><strong>${expiredCount} expired stock batch${expiredCount > 1 ? 'es' : ''} found.</strong> Expired units are excluded from usable inventory.</span><button data-page="stock">Inspect expired →</button></div>` : ''}<div class="stats-grid">${statCard('Usable blood units', total.toLocaleString(), 'Non-expired across all groups', '▣')}${statCard('Pending requests', pending, pending ? 'Needs attention' : 'All requests cleared', '↗')}${statCard('Registered donors', data.donors.length, `${data.recipients.length} recipients · ${upcoming} upcoming visits`, '♙')}${statCard('Registered recipients', data.recipients.length, `${data.donations.length} total donations recorded`, '⊕')}</div><div class="dashboard-grid"><section class="panel"><div class="panel-head"><div><div class="panel-title">Blood stock overview</div><div class="panel-subtitle">Usable units by blood group</div></div><button class="text-link" data-page="stock">View inventory →</button></div><div class="stock-list">${byGroup.map((x) => `<div class="stock-row"><div class="blood-type">${esc(x.g)}</div><div class="stock-meta"><strong>${esc(x.g)} blood group</strong><small>${x.n === 0 ? 'Out of stock' : x.n < 12 ? 'Low stock' : 'Healthy supply'}</small></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(3, (x.n / max) * 100)}%"></div></div><div class="stock-units">${x.n}<small>units</small></div></div>`).join('')}</div></section><section class="panel"><div class="panel-head"><div><div class="panel-title">Recent activity</div><div class="panel-subtitle">Latest requests and donations</div></div><button class="text-link" data-page="requests">View all →</button></div><div class="activity-list">${recentItems.length ? recentItems.map((item) => `<div class="activity-item"><div class="activity-dot">${item.kind === 'donation' ? '♡' : '↗'}</div><div class="activity-copy">${item.title}<small>${item.sub}</small></div>${statusPill(item.status)}</div>`).join('') : '<div class="empty-state">No recent activity yet.</div>'}</div></section></div><div style="height:16px"></div><section class="panel"><div class="panel-head"><div><div class="panel-title">Urgent blood requests</div><div class="panel-subtitle">High priority requests awaiting fulfillment</div></div><button class="text-link" data-page="requests">Manage requests →</button></div><div id="urgent-requests"></div></section>`;
}

const configs = {
  donors: {
    title: 'Donors',
    desc: 'Manage registered donors and their contact information.',
    plural: 'donors',
    singular: 'donor',
    fields: [
      ['name', 'Full name', 'text', true],
      ['age', 'Age', 'number', true],
      ['bloodGroup', 'Blood group', 'blood', true],
      ['phone', 'Phone number', 'tel', true],
      ['city', 'City', 'text', true],
      ['email', 'Email address', 'email', false],
    ],
    columns: [
      ['Donor', 'person'],
      ['Blood group', 'bloodGroup'],
      ['Age', 'age'],
      ['Phone', 'phone'],
      ['City', 'city'],
      ['Email', 'email'],
    ],
  },
  recipients: {
    title: 'Recipients',
    desc: 'View recipients and their hospital registrations.',
    plural: 'recipients',
    singular: 'recipient',
    fields: [
      ['name', 'Full name', 'text', true],
      ['age', 'Age', 'number', true],
      ['bloodGroup', 'Blood group', 'blood', true],
      ['phone', 'Phone number', 'tel', true],
      ['city', 'City', 'text', true],
      ['gender', 'Gender', 'select:Male,Female,Other', true],
      ['hospitalId', 'Hospital', 'hospital', true],
    ],
    columns: [
      ['Recipient', 'person'],
      ['Blood group', 'bloodGroup'],
      ['Age', 'age'],
      ['Hospital', 'hospital'],
      ['Phone', 'phone'],
      ['City', 'city'],
    ],
  },
  stock: {
    title: 'Blood inventory',
    desc: 'Track available blood components, quantities and expiry dates.',
    plural: 'stock',
    singular: 'stock item',
    fields: [
      ['bloodGroup', 'Blood group', 'blood', true],
      ['component', 'Component', 'select:Whole Blood,Plasma,Platelets', true],
      ['units', 'Available units', 'number', true],
      ['bankId', 'Blood bank', 'bank', true],
      ['collected', 'Collection date', 'date', false],
      ['expiry', 'Expiry date', 'date', false],
    ],
    columns: [
      ['Blood group', 'bloodGroup'],
      ['Component', 'component'],
      ['Available units', 'units'],
      ['Blood bank', 'hospital'],
      ['Collected', 'collected'],
      ['Expires', 'stockExpiry'],
    ],
  },
  requests: {
    title: 'Blood requests',
    desc: 'Review incoming blood requests and track fulfillment.',
    plural: 'requests',
    singular: 'request',
    fields: [
      ['recipientId', 'Recipient', 'recipient', true],
      ['hospitalId', 'Hospital', 'hospital', true],
      ['bloodGroup', 'Blood group', 'blood', true],
      ['date', 'Request date', 'date', true],
      ['priority', 'Priority', 'select:High,Low', true],
      ['status', 'Request status', 'select:Pending,Done', true],
    ],
    columns: [
      ['Request', 'id'],
      ['Recipient', 'recipient'],
      ['Blood group', 'bloodGroup'],
      ['Hospital', 'hospital'],
      ['Request date', 'date'],
      ['Priority', 'priority'],
      ['Status', 'status'],
    ],
  },
  donations: {
    title: 'Donations',
    desc: 'Record and follow donated blood from collection to processing.',
    plural: 'donations',
    singular: 'donation',
    fields: [
      ['donorId', 'Donor', 'donor', true],
      ['bankId', 'Blood bank', 'bank', true],
      ['date', 'Donation date', 'date', true],
      ['bloodGroup', 'Blood group', 'blood', true],
      ['quantity', 'Quantity (ml)', 'number', true],
      ['hemoglobin', 'Hemoglobin (g/dL)', 'number', true],
      ['status', 'Donation status', 'select:Pending,Done', true],
    ],
    columns: [
      ['Donation', 'id'],
      ['Donor', 'donor'],
      ['Blood group', 'bloodGroup'],
      ['Quantity', 'quantity'],
      ['Date', 'date'],
      ['Blood bank', 'hospital'],
      ['Status', 'status'],
    ],
  },
  appointments: {
    title: 'Appointments',
    desc: 'Coordinate donor visits and collection schedules.',
    plural: 'appointments',
    singular: 'appointment',
    fields: [
      ['donorId', 'Donor', 'donor', true],
      ['bankId', 'Blood bank', 'bank', true],
      ['date', 'Appointment date', 'date', true],
      ['time', 'Appointment time', 'time', true],
      ['purpose', 'Purpose', 'select:Blood Donation,Platelet Donation,Plasma Donation,Health Checkup', true],
      ['status', 'Status', 'select:Scheduled,Completed,Cancelled', true],
    ],
    columns: [
      ['Appointment', 'id'],
      ['Donor', 'donor'],
      ['Date & time', 'datetime'],
      ['Purpose', 'purpose'],
      ['Blood bank', 'hospital'],
      ['Status', 'status'],
    ],
  },
  banks: {
    title: 'Blood banks',
    desc: 'Manage blood bank locations in your organization.',
    plural: 'banks',
    singular: 'blood bank',
    fields: [
      ['name', 'Blood bank name', 'text', true],
      ['city', 'City', 'text', true],
    ],
    columns: [
      ['ID', 'id'],
      ['Blood bank', 'name'],
      ['City', 'city'],
    ],
  },
  hospitals: {
    title: 'Hospitals',
    desc: 'Manage partner hospitals for recipient and request tracking.',
    plural: 'hospitals',
    singular: 'hospital',
    fields: [
      ['name', 'Hospital name / address', 'text', true],
      ['city', 'City', 'text', true],
    ],
    columns: [
      ['ID', 'id'],
      ['Hospital', 'name'],
      ['City', 'city'],
    ],
  },
};

const pageKeys = ['landing', 'login', 'signup', 'overview', 'help', ...Object.keys(configs)];

function routeFromHash() {
  const route = location.hash.slice(1) || 'landing';
  return pageKeys.includes(route) ? route : 'not-found';
}

page = routeFromHash();

function rowValue(item, key) {
  switch (key) {
    case 'person':
      return `<div class="person-cell"><span class="mini-avatar">${esc(initials(item.name))}</span>${esc(item.name)}</div>`;
    case 'hospital':
      return esc(item.bankId ? bankName(item.bankId) : hospitalName(item.hospitalId));
    case 'donor':
      return esc(donorName(item.donorId));
    case 'recipient':
      return esc(recipientName(item.recipientId));
    case 'bloodGroup':
      return `<span class="blood-type" style="display:inline-grid;width:37px;height:27px">${esc(item.bloodGroup)}</span>`;
    case 'status':
      return statusPill(item.status);
    case 'priority':
      return `<span class="request-priority ${item.priority === 'High' ? 'priority-high' : 'priority-low'}">${esc(item.priority)}</span>`;
    case 'date':
      return prettyDate(item.date || item.collected);
    case 'datetime':
      return `${prettyDate(item.date)}<span class="secondary">${esc(item.time)}</span>`;
    case 'id':
      return `<strong>#${esc(String(item.id).padStart(4, '0'))}</strong>`;
    case 'quantity':
      return `${esc(item.quantity)} ml`;
    case 'units':
      return `<strong>${esc(item.units)} units</strong>`;
    case 'collected':
    case 'expiry':
      return prettyDate(item[key]);
    case 'stockExpiry':
      if (!item.expiry) return '—';
      return `${prettyDate(item.expiry)}${isExpired(item.expiry) ? ' <span class="status status-cancelled">Expired</span>' : ''}`;
    default:
      return esc(item[key]);
  }
}

function filteredRecords(key) {
  const arr = data[key] || [];
  const q = searchText.trim().toLowerCase();
  return arr.filter((x) => {
    let text = JSON.stringify(x).toLowerCase();
    if (key === 'donors' || key === 'recipients') text += ' ' + (x.name || '') + ' ' + (x.city || '');
    if (key === 'requests') text += ' ' + recipientName(x.recipientId) + ' ' + hospitalName(x.hospitalId);
    if (key === 'donations' || key === 'appointments') text += ' ' + donorName(x.donorId) + ' ' + bankName(x.bankId);
    if (key === 'stock') text += ' ' + bankName(x.bankId);

    const matchesSearch = !q || text.includes(q);
    const matchesBlood = filters.blood === 'All' || x.bloodGroup === filters.blood;
    let matchesStatus = true;
    if (filters.status !== 'All') {
      if (key === 'stock') {
        if (filters.status === 'Expired') matchesStatus = isExpired(x.expiry);
        else if (filters.status === 'Low Stock') matchesStatus = !isExpired(x.expiry) && Number(x.units) < 12;
        else if (filters.status === 'Available') matchesStatus = !isExpired(x.expiry) && Number(x.units) > 0;
      } else {
        matchesStatus = x.status === filters.status;
      }
    }
    return matchesSearch && matchesBlood && matchesStatus;
  });
}

function tablePage(key) {
  const c = configs[key];
  const records = filteredRecords(key);
  const actions = `<button class="btn btn-primary" data-action="add">+ Add ${c.singular}</button>`;
  const usableStock = data.stock.filter((x) => !isExpired(x.expiry));
  const extra =
    key === 'stock'
      ? `<div class="inventory-summary"><div class="mini-stat"><span>Usable units</span><strong>${usableStock.reduce((s, x) => s + Number(x.units || 0), 0)}</strong></div><div class="mini-stat"><span>Blood groups stocked</span><strong>${new Set(usableStock.filter((x) => Number(x.units) > 0).map((x) => x.bloodGroup)).size} / 8</strong></div><div class="mini-stat"><span>Low / Expired batches</span><strong>${usableStock.filter((x) => Number(x.units) < 12).length} / ${data.stock.filter((x) => isExpired(x.expiry)).length}</strong></div></div>`
      : '';

  const showBloodFilter = ['donors', 'recipients', 'stock', 'requests', 'donations'].includes(key);
  const statusOptions =
    key === 'appointments'
      ? ['Scheduled', 'Completed', 'Cancelled']
      : key === 'stock'
        ? ['Available', 'Low Stock', 'Expired']
        : ['Pending', 'Done'];
  const showStatusFilter = ['stock', 'requests', 'donations', 'appointments'].includes(key);

  const filtersHtml = `<label class="searchbox"><input id="table-search" placeholder="Search ${c.plural}..." value="${esc(searchText)}"></label>${showBloodFilter ? `<select class="filter-select" id="blood-filter" aria-label="Filter by blood group"><option>All</option>${bloodGroups.map((g) => `<option ${filters.blood === g ? 'selected' : ''}>${g}</option>`).join('')}</select>` : ''}${showStatusFilter ? `<select class="filter-select" id="status-filter" aria-label="Filter by status"><option>All</option>${statusOptions.map((s) => `<option ${filters.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}<span class="toolbar-spacer"></span><button class="btn btn-sm" data-action="export">Export</button>`;

  const head = c.columns.map((x) => `<th>${x[0]}</th>`).join('');
  const body = records.length
    ? records
        .map((x) => {
          const extraActions =
            key === 'appointments' && x.status === 'Scheduled'
              ? `<button class="btn btn-sm" data-action="appt-complete" data-id="${esc(x.id)}" title="Mark completed">Complete</button><button class="btn btn-sm" data-action="appt-cancel" data-id="${esc(x.id)}" title="Cancel appointment">Cancel</button>`
              : '';
          return `<tr>${c.columns.map((col) => `<td>${rowValue(x, col[1])}</td>`).join('')}<td><div class="table-actions">${extraActions}<button class="icon-action" data-action="edit" data-id="${esc(x.id)}" title="Edit" aria-label="Edit record"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/></svg></button><button class="icon-action" data-action="delete" data-id="${esc(x.id)}" title="Delete" aria-label="Delete record"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/></svg></button></div></td></tr>`;
        })
        .join('')
    : `<tr><td colspan="${c.columns.length + 1}"><div class="empty-state">No ${c.plural} found. Try changing your search or add a record.</div></td></tr>`;

  return `${heading(c.title, c.desc, actions)}${extra}<div class="toolbar">${filtersHtml}</div><div class="table-wrap"><table class="data-table"><thead><tr>${head}<th>Actions</th></tr></thead><tbody>${body}</tbody></table><div class="pagination"><span>Showing ${records.length ? `1–${records.length}` : '0'} of ${records.length} records</span><span>Page 1 of 1</span></div></div><div class="table-foot">${isSeedMode ? 'Changes are saved automatically in this browser.' : "Changes are saved to your organization's workspace."}</div>`;
}

function helpPage() {
  return `${heading('Quick guide', 'How to manage daily blood bank operations in VitalFlow.', `<button class="btn btn-primary" data-page="overview">Back to overview</button>`)}<div class="dashboard-grid"><section class="panel" style="padding:20px"><div class="panel-title">1. Blood inventory & donations</div><p style="color:var(--muted);line-height:1.6">Record donations under <strong>Donations</strong>. Marking a donation as <strong>Done</strong> automatically adds 1 Whole Blood unit to your blood bank inventory. Expired stock batches are flagged and excluded from usable totals.</p><div class="panel-title" style="margin-top:16px">2. Blood requests</div><p style="color:var(--muted);line-height:1.6">Create requests for registered recipients under <strong>Blood requests</strong>. Marking a request as <strong>Done</strong> deducts 1 usable unit of the matching blood group (earliest-expiring first) and prevents over-allocation when stock is empty.</p></section><section class="panel" style="padding:20px"><div class="panel-title">3. Donors, recipients & appointments</div><p style="color:var(--muted);line-height:1.6">Keep donor and recipient profiles up to date, and schedule or reschedule visits under <strong>Appointments</strong>. You can also manage partner <strong>Hospitals</strong> and <strong>Blood banks</strong> from the sidebar.</p><div class="panel-title" style="margin-top:16px">4. Workspace & security</div><p style="color:var(--muted);line-height:1.6">${isSeedMode ? 'Currently running in <strong>Demo mode</strong> (browser localStorage).' : `Signed in as <strong>${esc(currentUser?.email || 'Authenticated user')}</strong> (${esc(currentUser?.organizationName || 'Organization')}).`}</p></section></div>`;
}

function notFoundPage() {
  return `<section class="not-found"><div class="eyebrow">VITALFLOW / 404</div><div class="not-found-code">404</div><h1>We couldn't find that page</h1><p>The address may be incorrect, or the page may have moved.</p><div class="heading-actions"><button class="btn btn-primary" data-action="go-home">Go to overview</button><button class="btn" data-action="go-back">Go back</button></div></section>`;
}

function render() {
  const publicPage = ['landing', 'login', 'signup'].includes(page);
  document.body.classList.toggle('public-mode', publicPage);
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.page === page));
  document.getElementById('crumb').textContent =
    page === 'overview' ? 'Overview' : page === 'help' ? 'Quick guide' : configs[page]?.title || (page === 'not-found' ? 'Not found' : page);

  let html = publicPage
    ? page === 'landing'
      ? landingPage()
      : page === 'login'
        ? loginPage()
        : signupPage()
    : page === 'not-found'
      ? notFoundPage()
      : backendLoading
        ? '<div class="state-card"><strong>Loading blood bank records...</strong><p>Connecting to the configured backend.</p></div>'
        : (backendError ? `<div class="alert-banner" role="alert"><strong>Backend unavailable.</strong> ${esc(backendError)}</div>` : '') +
          (page === 'overview' ? overview() : page === 'help' ? helpPage() : tablePage(page));

  if (page === 'overview' && !backendLoading) {
    const urgent = data.requests.filter((x) => x.priority === 'High' && x.status === 'Pending');
    const rows = urgent.length
      ? `<table class="data-table"><thead><tr><th>Recipient</th><th>Blood group</th><th>Hospital</th><th>Requested</th><th>Priority</th><th>Status</th><th></th></tr></thead><tbody>${urgent
          .map(
            (r) =>
              `<tr><td>${rowValue({ name: recipientName(r.recipientId) }, 'person')}</td><td>${rowValue(r, 'bloodGroup')}</td><td>${esc(hospitalName(r.hospitalId))}</td><td>${prettyDate(r.date)}</td><td>${rowValue(r, 'priority')}</td><td>${statusPill(r.status)}</td><td><button class="btn btn-sm" data-action="fulfill" data-id="${esc(r.id)}">Mark done</button></td></tr>`,
          )
          .join('')}</tbody></table>`
      : `<div class="empty-state">No high priority requests are waiting right now.</div>`;
    html = html.replace('<div id="urgent-requests"></div>', rows);
  }

  if (page === 'login') {
    const googleBlock = '<div class="google-auth-area"><div id="google-login-button"></div><p id="google-feedback" class="auth-feedback" role="status" aria-live="polite"></p></div>';
    html = html.replace('<div class="auth-divider"><span>OR</span></div>', '<div class="auth-divider"><span>OR</span></div>' + googleBlock);
  }

  if (page === 'signup') {
    const googleBlock = '<div class="auth-divider"><span>OR</span></div><div class="google-auth-area"><div id="google-login-button"></div><p id="google-feedback" class="auth-feedback" role="status" aria-live="polite"></p></div>';
    html = html.replace('<p class="auth-legal">', googleBlock + '<p class="auth-legal">');
  }

  pageRoot.render(React.createElement(PageErrorBoundary, null, React.createElement(PageView, { html })));
  setTimeout(renderGoogleButton, 0);
  save();
}

function openWorkspaceData() {
  if (!isSeedMode && !backendLoaded && !['landing', 'login', 'signup', 'not-found'].includes(page)) {
    loadBackendData();
  }
}

function navigateTo(next, updateHistory = true) {
  page = pageKeys.includes(next) ? next : 'not-found';
  searchText = '';
  filters = { blood: 'All', status: 'All' };
  if (updateHistory) history.pushState(null, '', `#${page}`);
  render();
  openWorkspaceData();
}

function fieldControl(f, value) {
  const [key, label, type, required] = f;
  const req = required ? 'required' : '';
  if (type === 'blood') {
    return `<select id="${key}" name="${key}" ${req}>${bloodGroups.map((x) => `<option ${x === value ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
  }
  if (type === 'bank' || type === 'hospital') {
    const list = type === 'bank' ? data.banks : data.hospitals;
    const opts = list.length
      ? list.map((x) => `<option value="${esc(x.id)}" ${x.id == value ? 'selected' : ''}>${esc(type === 'bank' ? x.name : `${x.name} - ${x.city}`)}</option>`).join('')
      : `<option value="">No ${type === 'bank' ? 'blood banks' : 'hospitals'} available</option>`;
    return `<select id="${key}" name="${key}" ${req}>${opts}</select>`;
  }
  if (type === 'donor') {
    const opts = data.donors.length
      ? data.donors.map((x) => `<option value="${esc(x.id)}" ${x.id == value ? 'selected' : ''}>${esc(x.name)}</option>`).join('')
      : '<option value="">No donors available — add a donor first</option>';
    return `<select id="${key}" name="${key}" ${req}>${opts}</select>`;
  }
  if (type === 'recipient') {
    const opts = data.recipients.length
      ? data.recipients.map((x) => `<option value="${esc(x.id)}" ${x.id == value ? 'selected' : ''}>${esc(x.name)}</option>`).join('')
      : '<option value="">No recipients available — add a recipient first</option>';
    return `<select id="${key}" name="${key}" ${req}>${opts}</select>`;
  }
  if (type.startsWith('select:')) {
    return `<select id="${key}" name="${key}" ${req}>${type
      .slice(7)
      .split(',')
      .map((x) => `<option ${x === value ? 'selected' : ''}>${x}</option>`)
      .join('')}</select>`;
  }
  return `<input id="${key}" name="${key}" type="${type}" value="${esc(value ?? '')}" ${req} ${type === 'number' ? 'min="0"' : ''}>`;
}

function applySeedInventorySync(record, obj) {
  if (page === 'requests' && obj.status === 'Done' && (!record || record.status !== 'Done')) {
    const stockItem = data.stock.find((s) => s.bloodGroup === obj.bloodGroup && Number(s.units) > 0 && !isExpired(s.expiry));
    if (!stockItem) return `No usable ${obj.bloodGroup} blood stock is available to fulfill this request.`;
    stockItem.units = Number(stockItem.units) - 1;
  }
  if (page === 'donations' && obj.status === 'Done' && (!record || record.status !== 'Done')) {
    const existing = data.stock.find((s) => s.bloodGroup === obj.bloodGroup && s.bankId == obj.bankId && s.component === 'Whole Blood');
    if (existing) existing.units = Number(existing.units) + 1;
    else {
      data.stock.unshift({
        id: Math.max(0, ...data.stock.map((x) => Number(x.id) || 0)) + 1,
        bankId: obj.bankId,
        bloodGroup: obj.bloodGroup,
        component: 'Whole Blood',
        units: 1,
        collected: obj.date,
        expiry: '',
      });
    }
  }
  return null;
}

function openModal(record = null) {
  editing = record;
  const c = configs[page];
  const title = record ? `Edit ${c.singular}` : `Add ${c.singular}`;
  document.getElementById('modal-root').innerHTML = `<div class="modal-backdrop" data-close="true"><section class="modal" role="dialog" aria-modal="true"><div class="modal-header"><div><h2>${title}</h2><p>Enter the details below. Required fields are marked with *.</p></div><button class="close-modal" data-close="true" aria-label="Close modal">×</button></div><form class="modal-form" id="record-form"><div class="form-grid">${c.fields
    .map((f) => `<div class="form-field"><label for="${f[0]}">${f[1]}${f[3] ? ' *' : ''}</label>${fieldControl(f, record?.[f[0]])}</div>`)
    .join('')}</div><div class="modal-actions"><button type="button" class="btn" data-close="true">Cancel</button><button class="btn btn-primary" type="submit">${record ? 'Save changes' : `Add ${c.singular}`}</button></div></form></section></div>`;

  document.querySelector('.modal-backdrop').addEventListener('click', (e) => {
    if (e.target.dataset.close === 'true') closeModal();
  });
  document.querySelector('.modal input, .modal select')?.focus();

  document.getElementById('record-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn.disabled) return;

    const obj = Object.fromEntries(new FormData(form).entries());
    c.fields.forEach((f) => {
      if (['number', 'bankId', 'donorId', 'recipientId', 'hospitalId', 'units', 'age', 'quantity', 'hemoglobin'].includes(f[0]) && obj[f[0]] !== '') {
        obj[f[0]] = Number(obj[f[0]]);
      }
    });

    if (page === 'donors' && (Number(obj.age) < 18 || Number(obj.age) > 120)) return toast('Donors must be between 18 and 120 years old.', true);
    if (page === 'recipients' && (Number(obj.age) < 0 || Number(obj.age) > 120)) return toast('Recipient age must be between 0 and 120.', true);
    if (page === 'stock') {
      if (Number(obj.units) < 0) return toast('Units cannot be negative.', true);
      if (obj.collected && obj.expiry && obj.expiry < obj.collected) return toast('Expiry date must be on or after the collection date.', true);
    }
    if (page === 'donations') {
      if (Number(obj.quantity) < 1 || Number(obj.quantity) >= 350) return toast('Donation quantity must be between 1 and 349 ml.', true);
      if (Number(obj.hemoglobin) < 1 || Number(obj.hemoglobin) > 30) return toast('Hemoglobin must be between 1 and 30 g/dL.', true);
    }

    if (isSeedMode) {
      const syncErr = applySeedInventorySync(record, obj);
      if (syncErr) return toast(syncErr, true);
      if (record) {
        Object.assign(record, obj);
        toast(`${c.singular} updated`);
      } else {
        obj.id = Math.max(0, ...data[c.plural].map((x) => Number(x.id) || 0)) + 1;
        data[c.plural].unshift(obj);
        toast(`${c.singular} added`);
      }
      closeModal();
      render();
      return;
    }

    const originalText = submitBtn.textContent;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';
    try {
      const endpoint = API_ENDPOINTS[page];
      await apiRequest(`${endpoint}${record ? `/${encodeURIComponent(record.id)}` : ''}`, {
        method: record ? 'PUT' : 'POST',
        body: obj,
      });
      closeModal();
      await loadBackendData();
      toast(`${c.singular} saved`);
    } catch (error) {
      toast(error.message, true);
      submitBtn.disabled = false;
      submitBtn.textContent = originalText;
    }
  });
}

function closeModal() {
  document.getElementById('modal-root').innerHTML = '';
  editing = null;
}

function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function exportCsv() {
  const target = page === 'overview' ? 'stock' : page;
  const c = configs[target];
  const rows = data[target];
  if (!c) return;
  let cols = c.fields.map((f) => f[0]);
  if (target === 'stock') cols = ['id', ...cols];
  const csv = [cols.join(','), ...rows.map((r) => cols.map((k) => csvCell(r[k])).join(','))].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vitalflow-${target}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  toast(`${target === 'stock' && page === 'overview' ? 'Inventory' : c.title} CSV downloaded`);
}

document.addEventListener('click', async (e) => {
  const nav = e.target.closest('[data-page]');
  if (nav) {
    navigateTo(nav.dataset.page);
    return;
  }
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const action = b.dataset.action;

  if (action === 'features-prev' || action === 'features-next') {
    const track = document.getElementById('feature-track');
    const card = track?.querySelector('.feature-card');
    const direction = action === 'features-next' ? 1 : -1;
    track?.scrollBy({ left: direction * ((card?.getBoundingClientRect().width || 280) + 16), top: 0, behavior: 'smooth' });
    return;
  }
  if (action === 'hero-prev' || action === 'hero-next') {
    heroSlide = (heroSlide + (action === 'hero-next' ? 1 : heroSlides.length - 1)) % heroSlides.length;
    render();
    return;
  }
  if (action === 'hero-slide') {
    heroSlide = Math.max(0, Math.min(heroSlides.length - 1, Number(b.dataset.index) || 0));
    render();
    return;
  }
  if (action === 'go-home') navigateTo('overview');
  if (action === 'go-back') {
    if (history.length > 1) history.back();
    else navigateTo('overview');
  }
  if (action === 'add') openModal();
  if (action === 'edit') openModal(data[page].find((x) => x.id == b.dataset.id));
  if (action === 'delete') {
    const rec = data[page].find((x) => x.id == b.dataset.id);
    if (!rec) return;
    if (!confirm(`Delete this ${configs[page].singular}?`)) return;
    if (isSeedMode) {
      data[page] = data[page].filter((x) => x.id != b.dataset.id);
      save();
      render();
      toast(`${configs[page].singular} deleted`);
    } else {
      b.disabled = true;
      try {
        await apiRequest(`${API_ENDPOINTS[page]}/${encodeURIComponent(rec.id)}`, { method: 'DELETE' });
        await loadBackendData();
        toast(`${configs[page].singular} deleted`);
      } catch (error) {
        toast(error.message, true);
        b.disabled = false;
      }
    }
  }
  if (action === 'export') exportCsv();
  if (action === 'new-request') {
    navigateTo('requests');
    openModal();
  }
  if (action === 'fulfill') {
    const r = data.requests.find((x) => x.id == b.dataset.id);
    if (!r) return;
    if (isSeedMode) {
      const stockItem = data.stock.find((s) => s.bloodGroup === r.bloodGroup && Number(s.units) > 0 && !isExpired(s.expiry));
      if (!stockItem) return toast(`No usable ${r.bloodGroup} blood stock is available.`, true);
      stockItem.units = Number(stockItem.units) - 1;
      r.status = 'Done';
      save();
      render();
      toast('Request marked as done');
    } else {
      b.disabled = true;
      try {
        await apiRequest(`${API_ENDPOINTS.requests}/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { status: 'Done' } });
        await loadBackendData();
        toast('Request fulfilled and inventory updated');
      } catch (error) {
        toast(error.message, true);
        b.disabled = false;
      }
    }
  }
  if (action === 'appt-complete' || action === 'appt-cancel') {
    const nextStatus = action === 'appt-complete' ? 'Completed' : 'Cancelled';
    if (action === 'appt-cancel' && !confirm('Cancel this appointment?')) return;
    const appt = data.appointments.find((x) => x.id == b.dataset.id);
    if (!appt) return;
    if (isSeedMode) {
      appt.status = nextStatus;
      save();
      render();
      toast(`Appointment ${nextStatus.toLowerCase()}`);
    } else {
      b.disabled = true;
      try {
        await apiRequest(`${API_ENDPOINTS.appointments}/${encodeURIComponent(appt.id)}`, { method: 'PATCH', body: { status: nextStatus } });
        await loadBackendData();
        toast(`Appointment ${nextStatus.toLowerCase()}`);
      } catch (error) {
        toast(error.message, true);
        b.disabled = false;
      }
    }
  }
});

document.addEventListener('submit', async (e) => {
  const form = e.target.closest('[data-auth-form]');
  if (!form) return;
  e.preventDefault();
  const message = form.querySelector('.auth-feedback');
  const button = form.querySelector('button[type="submit"]');
  const action = form.dataset.authForm;
  if (button.disabled) return;

  message.classList.add('visible');
  if (isSeedMode) {
    message.textContent =
      action === 'signup'
        ? 'Account creation is disabled in demo mode. Connect the API and set VITE_ENABLE_SEED_DATA=false to enable real accounts.'
        : 'Login is disabled in demo mode. Connect the API and set VITE_ENABLE_SEED_DATA=false to sign in to a real account.';
    return;
  }

  const body = Object.fromEntries(new FormData(form).entries());
  button.disabled = true;
  message.textContent = action === 'signup' ? 'Creating your private workspace...' : 'Signing in...';
  try {
    const session = await apiRequest(action === 'signup' ? '/auth/signup' : '/auth/login', { method: 'POST', body });
    currentUser = session?.user || null;
    updateProfileUI();
    backendLoaded = false;
    backendError = '';
    data = emptyData();
    navigateTo('overview');
  } catch (error) {
    message.textContent = error.message;
    button.disabled = false;
  }
});

document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-action="logout"]')) return;
  try {
    await apiRequest('/auth/logout', { method: 'POST', body: {} });
    clearAccessToken();
    currentUser = null;
    updateProfileUI();
    backendLoaded = false;
    data = emptyData();
    navigateTo('login');
  } catch (error) {
    toast(error.message, true);
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'table-search') {
    searchText = e.target.value;
    render();
    const el = document.getElementById('table-search');
    el?.focus();
    el?.setSelectionRange(searchText.length, searchText.length);
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'blood-filter') {
    filters.blood = e.target.value;
    render();
  }
  if (e.target.id === 'status-filter') {
    filters.status = e.target.value;
    render();
  }
});

document.getElementById('logout-btn').hidden = isSeedMode;
document.getElementById('notify-btn').addEventListener('click', () => {
  const pendingCount = data.requests.filter((x) => x.status === 'Pending').length;
  toast(`${pendingCount} pending blood request${pendingCount === 1 ? '' : 's'}`);
});
document.querySelector('.profile .dots')?.addEventListener('click', () => navigateTo('help'));
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeModal();
});

function syncRoute() {
  page = routeFromHash();
  render();
  openWorkspaceData();
}

window.addEventListener('popstate', syncRoute);
window.addEventListener('hashchange', syncRoute);

let workflowDrag = null;
document.addEventListener('pointerdown', (e) => {
  const track = e.target.closest('#workflow-track');
  if (!track || e.button !== 0) return;
  workflowDrag = { pointerId: e.pointerId, startX: e.clientX, startRotation: workflowRotation, track };
  track.classList.add('is-dragging');
  track.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', (e) => {
  if (!workflowDrag || workflowDrag.pointerId !== e.pointerId) return;
  workflowRotation = workflowDrag.startRotation + (e.clientX - workflowDrag.startX) * 0.45;
  workflowDrag.track.style.setProperty('--workflow-rotation', workflowRotation + 'deg');
});
function finishWorkflowDrag(e) {
  if (!workflowDrag || workflowDrag.pointerId !== e.pointerId) return;
  const track = workflowDrag.track;
  track.classList.remove('is-dragging');
  workflowRotation = ((Math.round(workflowRotation / 90) * 90) % 360 + 360) % 360;
  track.style.setProperty('--workflow-rotation', workflowRotation + 'deg');
  workflowDrag = null;
}
document.addEventListener('pointerup', finishWorkflowDrag);
document.addEventListener('pointercancel', finishWorkflowDrag);

setInterval(() => {
  const track = document.getElementById('workflow-track');
  if (!track || document.hidden || track.matches(':hover') || track.contains(document.activeElement) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const card = track.querySelector('.workflow-step');
  if (!card) return;
  rotateWorkflow(-1);
}, 4800);

async function initApp() {
  if (isSeedMode) {
    data = await loadSeedData();
  }
  updateProfileUI();
  render();
  openWorkspaceData();
}

initApp();

async function loadBackendData() {
  backendLoading = true;
  backendError = '';
  render();
  try {
    const profile = await apiRequest('/auth/me');
    currentUser = profile?.user || null;
    updateProfileUI();
    const entries = await Promise.all(Object.entries(API_ENDPOINTS).map(async ([key, path]) => [key, await apiRequest(path)]));
    for (const [key, value] of entries) {
      data[key] = Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : [];
    }
  } catch (error) {
    backendError = error.message;
    data = emptyData();
    if (/sign in|session has expired/i.test(error.message) && !['landing', 'login', 'signup', 'not-found'].includes(page)) {
      location.hash = '#login';
    }
  } finally {
    backendLoading = false;
    backendLoaded = true;
    render();
  }
}

async function handleGoogleCredential(response) {
  const feedback = document.getElementById('google-feedback');
  if (!response?.credential) {
    if (feedback) feedback.textContent = 'Google did not return a credential. Try again or use email and password.';
    return;
  }
  if (feedback) {
    feedback.dataset.googlePending = 'false';
    feedback.textContent = 'Verifying your Google account...';
  }
  try {
    const session = await apiRequest('/auth/google', { method: 'POST', body: { credential: response.credential } });
    currentUser = session?.user || null;
    updateProfileUI();
    backendLoaded = false;
    backendError = '';
    data = emptyData();
    navigateTo('overview');
  } catch (error) {
    if (feedback) feedback.textContent = error.message;
  }
}

function renderGoogleButton() {
  const mount = document.getElementById('google-login-button');
  if (!mount) return;
  if (isSeedMode) {
    mount.innerHTML = '<p class="google-config-note">Google sign-in is disabled in demo mode. Connect the API to enable accounts.</p>';
    return;
  }
  if (!googleClientId) {
    mount.innerHTML = '<p class="google-config-note">Add VITE_GOOGLE_CLIENT_ID and GOOGLE_CLIENT_ID to enable Google sign-in.</p>';
    return;
  }
  if (window.googleIdentityUnavailable) {
    mount.innerHTML = '<p class="google-config-note">Google sign-in could not load. Check your connection and try again.</p>';
    return;
  }
  if (!window.google?.accounts?.id) return;
  mount.replaceChildren();
  if (!googleIdentityInitialized) {
    window.google.accounts.id.initialize({ client_id: googleClientId, callback: handleGoogleCredential });
    googleIdentityInitialized = true;
  }
  window.google.accounts.id.renderButton(mount, {
    theme: 'outline',
    size: 'large',
    shape: 'rectangular',
    text: page === 'signup' ? 'signup_with' : 'signin_with',
    width: 360,
    click_listener: () => {
      const feedback = document.getElementById('google-feedback');
      if (feedback) {
        feedback.dataset.googlePending = 'true';
        feedback.textContent = 'Continue in the Google sign-in window.';
      }
    },
  });
}

window.googleIdentityLoaded = renderGoogleButton;
window.googleIdentityFailed = () => {
  window.googleIdentityUnavailable = true;
  const mount = document.getElementById('google-login-button');
  if (mount) mount.innerHTML = '<p class="google-config-note">Google sign-in could not load. Check your connection and try again.</p>';
};
window.addEventListener('focus', () =>
  setTimeout(() => {
    const feedback = document.getElementById('google-feedback');
    if (feedback?.dataset.googlePending === 'true') {
      feedback.dataset.googlePending = 'false';
      feedback.textContent = 'Google sign-in was closed. You can try again or use email and password.';
    }
  }, 350),
);
