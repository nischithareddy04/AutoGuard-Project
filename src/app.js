import {
  createIcons,
  ShieldCheck,
  Menu,
  LayoutDashboard,
  Layers,
  Clock3,
  History,
  Bot,
  MessageSquareText,
  PieChart,
  Ban,
  Settings,
  BellRing,
  BarChart3,
  PiggyBank,
  Send,
} from 'lucide';
import { mountHero3D } from './three-hero.js';
import { destroyCharts, renderAnalyticsCharts } from './charts.js';
import { staticApiFallback } from './static-store.js';

const ICONS = {
  ShieldCheck,
  Menu,
  LayoutDashboard,
  Layers,
  Clock3,
  History,
  Bot,
  MessageSquareText,
  PieChart,
  Ban,
  Settings,
  BellRing,
  BarChart3,
  PiggyBank,
  Send,
};

function refreshIcons() {
  createIcons({ icons: ICONS });
}

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );

const fmtDate = (d) =>
  d
    ? new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const rs = (n) => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const CATEGORIES = [
  'Entertainment',
  'Music',
  'AI & Productivity',
  'Cloud Storage',
  'Design',
  'Shopping & Video',
  'Software',
  'Utilities',
  'Other',
];

const state = {
  view: 'landing', // 'landing' | 'workspace'
  page: 'Dashboard',
  subscriptions: [],
  payments: [],
  upcoming: { overdue: [], due_today: [], due_3_days: [], due_7_days: [], unread_reminders: [], all_upcoming: [] },
  agents: null,
  summary: null,
  settings: { monthly_limit: '5000' },
  searchQuery: '',
  categoryFilter: 'All',
  statusFilter: 'Active',
  selectedYear: new Date().getFullYear(),
  selectedMonthKey: todayISO().slice(0, 7),
  selectedMonthTab: 'pending',
  alertsDismissed: sessionStorage.getItem('autoguard_alerts_dismissed') === 'yes',
  chatHistory: [
    {
      role: 'assistant',
      content:
        'Hello Alex. Ask me about your active subscriptions, monthly or annual recurring estimates, upcoming payments, overdue items, or potential savings.',
      provider: 'AutoGuard Assistant',
    },
  ],
  chatSending: false,
  disposeHero3D: null,
};

async function api(url, options = {}) {
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json() : null;
    if (!res.ok) {
      if ((res.status === 404 || res.status === 405) && !contentType.includes('application/json')) {
        return await staticApiFallback(url, options);
      }
      throw new Error(data?.error || `Request failed (${res.status})`);
    }
    if (!contentType.includes('application/json')) {
      return await staticApiFallback(url, options);
    }
    return data;
  } catch (err) {
    if (err instanceof TypeError) {
      return await staticApiFallback(url, options);
    }
    throw err;
  }
}

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => {
    el.style.display = 'none';
  }, 2600);
}

function applyTheme() {
  const light = localStorage.getItem('autoguard_theme') === 'light';
  document.body.classList.toggle('light', light);
  const label = light ? 'Dark mode' : 'Light mode';
  const t1 = document.getElementById('themeToggle');
  const t2 = document.getElementById('landingThemeToggle');
  if (t1) t1.textContent = label;
  if (t2) t2.textContent = label;
}

window.toggleTheme = function toggleTheme() {
  const next = document.body.classList.contains('light') ? 'dark' : 'light';
  localStorage.setItem('autoguard_theme', next);
  applyTheme();
  if (state.view === 'workspace' && state.page === 'Analytics') {
    renderAnalyticsView();
  }
  toast(next === 'light' ? 'Light mode enabled' : 'Dark mode enabled');
};

window.toggleMobileNav = function toggleMobileNav() {
  const nav = document.getElementById('sidebarNav');
  if (nav) nav.classList.toggle('open');
};

function initHeroScene() {
  if (state.disposeHero3D) {
    state.disposeHero3D();
    state.disposeHero3D = null;
  }
  const mount = document.getElementById('hero3dMount');
  const fallback = document.getElementById('hero3dFallback');
  if (mount) {
    state.disposeHero3D = mountHero3D(mount, fallback);
  }
}

window.showLanding = function showLanding(e) {
  if (e) e.preventDefault();
  destroyCharts();
  state.view = 'landing';
  document.getElementById('landingView').hidden = false;
  document.getElementById('workspaceView').hidden = true;
  initHeroScene();
  loadLandingMetrics();
  refreshIcons();
};

window.enterDashboard = async function enterDashboard(pageName = 'Dashboard') {
  if (state.disposeHero3D) {
    state.disposeHero3D();
    state.disposeHero3D = null;
  }
  state.view = 'workspace';
  state.page = pageName;
  document.getElementById('landingView').hidden = true;
  document.getElementById('workspaceView').hidden = false;
  await refreshAllData();
  renderWorkspace();
};

async function loadLandingMetrics() {
  try {
    const s = await api('/api/analytics/summary');
    state.summary = s;
    const cEl = document.getElementById('heroActiveCount');
    const mEl = document.getElementById('heroMonthlyEst');
    if (cEl) cEl.textContent = String(s.total_active);
    if (mEl) mEl.textContent = rs(s.monthly_recurring_estimate);
  } catch {
    // keep default display values if offline
  }
}

async function refreshAllData() {
  const [subsRes, payRes, upRes, agentRes, sumRes, setRes] = await Promise.all([
    api('/api/subscriptions'),
    api('/api/payments'),
    api('/api/upcoming'),
    api('/api/agents'),
    api('/api/analytics/summary'),
    api('/api/settings'),
  ]);
  state.subscriptions = subsRes.subscriptions || [];
  state.payments = payRes.payments || [];
  state.upcoming = upRes;
  state.agents = agentRes.agents || null;
  state.summary = sumRes;
  state.settings = setRes.settings || { monthly_limit: '5000' };
}

function brandLogo(sub) {
  const key = String(sub.name || '').toLowerCase();
  const brands = [
    ['netflix', 'netflix', 'E50914'],
    ['spotify', 'spotify', '1DB954'],
    ['youtube', 'youtube', 'FF0033'],
    ['amazon prime', 'amazonprime', '00A8E1'],
    ['amazon', 'amazon', 'FF9900'],
    ['google one', 'googleone', '4285F4'],
    ['google', 'google', '4285F4'],
    ['canva', 'canva', '00C4CC'],
    ['chatgpt', 'openai', '10A37F'],
    ['openai', 'openai', '10A37F'],
    ['disney', 'disneyplus', '113CCF'],
    ['hotstar', 'hotstar', '1F80E0'],
    ['notion', 'notion', '000000'],
    ['figma', 'figma', 'F24E1E'],
  ];
  const hit = brands.find((b) => key.includes(b[0]));
  const fallback = esc(String(sub.logo || sub.name || '?').slice(0, 2).toUpperCase());
  if (!hit) return `<span class="logo">${fallback}</span>`;
  return `<span class="logo logo-brand"><img src="https://cdn.simpleicons.org/${hit[1]}/${hit[2]}" alt="${esc(sub.name)} logo" referrerPolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='inline'"><span class="logo-fallback" style="display:none">${fallback}</span></span>`;
}

function statusClass(paymentState) {
  if (paymentState === 'Overdue' || paymentState === 'Cancelled' || paymentState === 'Archived') return 'status-danger';
  if (paymentState === 'Due Today' || paymentState === 'Due Soon') return 'status-warn';
  return 'status-active';
}

function subscriptionCard(s) {
  const daysText =
    s.status !== 'Active'
      ? '—'
      : s.days_left < 0
        ? `Overdue (${Math.abs(s.days_left)}d)`
        : s.days_left === 0
          ? 'Due today'
          : `${s.days_left} days`;

  return `
    <article class="card tilt-card">
      <div>
        <div class="cardhead">
          <div class="card-brand">
            ${brandLogo(s)}
            <div>
              <b>${esc(s.name)}</b>
              <p class="sub-meta-line">${esc(s.plan)} · ${esc(s.category)}</p>
            </div>
          </div>
          <span class="status-text ${statusClass(s.payment_state)}">${esc(s.payment_state)}</span>
        </div>
        <div class="price">${rs(s.amount)} <small>/ ${esc(s.cycle)}</small></div>
        <div class="meta">
          <div><small>NEXT PAYMENT</small><span class="tabular-nums">${fmtDate(s.next_payment_date)}</span></div>
          <div><small>TIMELINE</small><span class="tabular-nums">${esc(daysText)}</span></div>
          <div><small>START DATE</small><span class="tabular-nums">${fmtDate(s.start_date)}</span></div>
          <div><small>PAYMENT METHOD</small>${esc(s.method)}</div>
        </div>
      </div>
      <div class="actions">
        ${
          s.status === 'Active'
            ? `<button type="button" class="primary" onclick="markPaid(${s.id})">Mark Paid</button>`
            : `<button type="button" class="primary" onclick="renewSub(${s.id})">Renew</button>`
        }
        <button type="button" class="secondary" onclick="showDetails(${s.id})">Manage</button>
        ${
          s.status === 'Active'
            ? `<button type="button" class="danger" onclick="cancelSub(${s.id})">Cancel</button>`
            : `<button type="button" class="danger" onclick="deleteSub(${s.id})">Delete</button>`
        }
      </div>
    </article>
  `;
}

function renderAlerts() {
  const area = document.getElementById('alertArea');
  if (!area) return;
  if (state.alertsDismissed) {
    area.innerHTML = '';
    return;
  }

  const overdue = state.upcoming.overdue || [];
  const unread = (state.upcoming.unread_reminders || []).filter((s) => s.days_left >= 0);
  const allAlerts = [...overdue, ...unread];

  if (allAlerts.length === 0) {
    area.innerHTML = '';
    return;
  }

  const lines = allAlerts.map((s) => {
    const label =
      s.days_left < 0
        ? `Overdue by ${Math.abs(s.days_left)} day(s) (${fmtDate(s.next_payment_date)})`
        : s.days_left === 0
          ? `Due today (${fmtDate(s.next_payment_date)})`
          : `Due in ${s.days_left} day(s) (${fmtDate(s.next_payment_date)})`;
    return `
      <div class="alert-line">
        <div>
          <b>${esc(s.name)} · ${rs(s.amount)}</b>
          <span> — ${esc(label)}</span>
        </div>
        <div class="alert-line-actions">
          <button type="button" class="btn-xs" onclick="markPaid(${s.id})">Mark Paid</button>
          <button type="button" class="btn-xs" onclick="markReminderRead(${s.id})">Mark Read</button>
        </div>
      </div>
    `;
  });

  area.innerHTML = `
    <section class="alert-center">
      <div class="alert-heading">
        <span class="alert-icon">!</span>
        <div>
          <strong>Payment Reminder Alert (${allAlerts.length})</strong>
          <small>AutoGuard tracks these due dates locally; no real bank debit is triggered.</small>
        </div>
        <button type="button" class="alert-dismiss" onclick="dismissAlerts()" aria-label="Dismiss alerts">&times;</button>
      </div>
      ${lines.join('')}
    </section>
  `;
}

window.dismissAlerts = function dismissAlerts() {
  state.alertsDismissed = true;
  sessionStorage.setItem('autoguard_alerts_dismissed', 'yes');
  renderAlerts();
  toast('Alerts dismissed for this session');
};

window.markReminderRead = async function markReminderRead(id) {
  try {
    await api(`/api/reminders/${id}/read`, { method: 'POST' });
    await refreshAllData();
    renderWorkspace();
    toast('Reminder marked as read');
  } catch (err) {
    toast(err.message);
  }
};

function attachCardTilt() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.tilt-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = `perspective(900px) rotateX(${(-y * 4).toFixed(2)}deg) rotateY(${(x * 4).toFixed(2)}deg) translateY(-2px)`;
    });
    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
    });
  });
}

function animateCounters() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('[data-count-target]').forEach((el) => {
    const target = Number(el.getAttribute('data-count-target'));
    const isCurrency = el.getAttribute('data-count-currency') === '1';
    if (!Number.isFinite(target)) return;
    const start = performance.now();
    const duration = 420;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = target * eased;
      el.textContent = isCurrency ? rs(val) : String(Math.round(val));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

function renderDashboardPage() {
  const s = state.summary || {
    total_active: 0,
    monthly_recurring_estimate: 0,
    annual_recurring_estimate: 0,
    due_soon_count: 0,
    overdue_count: 0,
    recorded_payments_count: 0,
    recorded_payments_total: 0,
  };
  const active = state.subscriptions.filter((x) => x.status === 'Active');
  const upcoming = (state.upcoming.all_upcoming || []).slice(0, 5);
  const recentPayments = state.payments.slice(0, 5);
  const agents = state.agents;

  return `
    <section class="dashboard-intro">
      <h2>Welcome back, Alex Morgan</h2>
      <p class="muted">Active subscriptions, upcoming auto-pay reminders, and AI insights from SQLite.</p>
    </section>

    <div class="stats">
      <div class="stat">
        <small>MONTHLY RECURRING ESTIMATE</small>
        <strong data-count-target="${s.monthly_recurring_estimate}" data-count-currency="1">${rs(s.monthly_recurring_estimate)}</strong>
        <small>Projected monthly equivalent</small>
      </div>
      <div class="stat">
        <small>YEARLY RECURRING ESTIMATE</small>
        <strong data-count-target="${s.annual_recurring_estimate}" data-count-currency="1">${rs(s.annual_recurring_estimate)}</strong>
        <small>Annualized active cycles</small>
      </div>
      <div class="stat">
        <small>ACTIVE SUBSCRIPTIONS</small>
        <strong data-count-target="${s.total_active}">${s.total_active}</strong>
        <small>${s.due_soon_count} due soon · ${s.overdue_count} overdue</small>
      </div>
      <div class="stat">
        <small>ACTUAL RECORDED PAYMENTS</small>
        <strong data-count-target="${s.recorded_payments_total}" data-count-currency="1">${rs(s.recorded_payments_total)}</strong>
        <small>${s.recorded_payments_count} logged transaction(s)</small>
      </div>
    </div>

    ${
      agents
        ? `
      <div class="panel">
        <div class="panel-head">
          <h3>AI Agents Snapshot</h3>
          <button type="button" class="btn-xs" onclick="navigate('AI Agents')">Open AI Agents</button>
        </div>
        <div class="agents-grid">
          <div class="benefit-item">
            <h4>Monitoring</h4>
            <p>${esc(agents.monitoring.summary)}</p>
          </div>
          <div class="benefit-item">
            <h4>Spending</h4>
            <p>${esc(agents.spending.summary)}</p>
          </div>
          <div class="benefit-item">
            <h4>Recommendation</h4>
            <p>${esc(agents.recommendation.summary)}</p>
          </div>
        </div>
      </div>
    `
        : ''
    }

    <div class="charts-grid" style="margin-bottom: 18px;">
      <div class="panel" style="margin-bottom: 0;">
        <div class="panel-head">
          <h3>Upcoming Payments</h3>
          <button type="button" class="btn-xs" onclick="navigate('Upcoming Payments')">View All</button>
        </div>
        ${
          upcoming.length
            ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>Service</th><th class="num">Amount</th><th>Due Date</th><th class="num">Days</th></tr></thead>
                <tbody>
                  ${upcoming
                    .map(
                      (x) =>
                        `<tr><td>${esc(x.name)}</td><td class="num">${rs(x.amount)}</td><td class="tabular-nums">${fmtDate(x.next_payment_date)}</td><td class="num">${x.days_left}</td></tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
            : '<p class="muted">No upcoming payments scheduled.</p>'
        }
      </div>

      <div class="panel" style="margin-bottom: 0;">
        <div class="panel-head">
          <h3>Recent Recorded Transactions</h3>
          <button type="button" class="btn-xs" onclick="navigate('Payment History')">Full History</button>
        </div>
        ${
          recentPayments.length
            ? `<div class="table-wrap"><table class="table">
                <thead><tr><th>Service</th><th class="num">Amount</th><th>Date</th><th>Status</th></tr></thead>
                <tbody>
                  ${recentPayments
                    .map(
                      (p) =>
                        `<tr><td>${esc(p.service_name)}</td><td class="num">${rs(p.amount)}</td><td class="tabular-nums">${fmtDate(p.payment_date)}</td><td>${esc(p.status)}</td></tr>`
                    )
                    .join('')}
                </tbody>
              </table></div>`
            : '<p class="muted">No recorded payments yet. Click "Mark Paid" on any subscription to record a transaction.</p>'
        }
      </div>
    </div>

    <div class="panel-head">
      <h3>Active Subscriptions</h3>
      <button type="button" class="btn-xs" onclick="navigate('Subscriptions')">Manage &amp; Filter</button>
    </div>
    <div class="grid">
      ${active.length ? active.map(subscriptionCard).join('') : '<div class="panel empty">No active subscriptions yet. Add your first subscription to get started.</div>'}
    </div>
  `;
}

function filteredSubscriptions() {
  return state.subscriptions.filter((s) => {
    if (state.statusFilter !== 'All') {
      if (state.statusFilter === 'Overdue') {
        if (s.payment_state !== 'Overdue') return false;
      } else if (state.statusFilter === 'Due Soon') {
        if (s.payment_state !== 'Due Soon' && s.payment_state !== 'Due Today') return false;
      } else if (s.status !== state.statusFilter) {
        return false;
      }
    }
    if (state.categoryFilter !== 'All' && s.category !== state.categoryFilter) return false;
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      const hay = `${s.name} ${s.plan} ${s.category} ${s.notes}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderSubscriptionsPage() {
  const cats = ['All', ...new Set([...CATEGORIES, ...state.subscriptions.map((s) => s.category)])];
  const list = filteredSubscriptions();
  return `
    <div class="toolbar">
      <input id="subSearch" type="search" placeholder="Search service, plan, or notes..." value="${esc(state.searchQuery)}" oninput="onFilterChange()" />
      <select id="catFilter" onchange="onFilterChange()">
        ${cats.map((c) => `<option value="${esc(c)}" ${state.categoryFilter === c ? 'selected' : ''}>${c === 'All' ? 'All Categories' : esc(c)}</option>`).join('')}
      </select>
      <select id="statusFilter" onchange="onFilterChange()">
        ${['Active', 'Due Soon', 'Overdue', 'Cancelled', 'Archived', 'All']
          .map((st) => `<option value="${st}" ${state.statusFilter === st ? 'selected' : ''}>${st === 'All' ? 'All Statuses' : st}</option>`)
          .join('')}
      </select>
      <button type="button" class="secondary" style="flex: 0 0 auto;" onclick="navigate('Upcoming Payments')">Monthly Pending / Completed</button>
    </div>
    <div id="cardsGrid" class="grid">
      ${list.length ? list.map(subscriptionCard).join('') : '<div class="panel empty full">No matching subscriptions found.</div>'}
    </div>
  `;
}

window.onFilterChange = function onFilterChange() {
  const qEl = document.getElementById('subSearch');
  const cEl = document.getElementById('catFilter');
  const sEl = document.getElementById('statusFilter');
  state.searchQuery = qEl ? qEl.value : '';
  state.categoryFilter = cEl ? cEl.value : 'All';
  state.statusFilter = sEl ? sEl.value : 'Active';
  const grid = document.getElementById('cardsGrid');
  if (grid) {
    const list = filteredSubscriptions();
    grid.innerHTML = list.length ? list.map(subscriptionCard).join('') : '<div class="panel empty full">No matching subscriptions found.</div>';
    attachCardTilt();
  }
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function isSubScheduledInMonth(sub, year, monthIndex) {
  if (sub.status !== 'Active') return false;
  const targetYM = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const startYM = String(sub.start_date || '').slice(0, 7);
  if (startYM && targetYM < startYM) return false;
  if (sub.cycle === 'Yearly') {
    const dueMonth = Number(String(sub.next_payment_date || '').slice(5, 7)) - 1;
    return dueMonth === monthIndex;
  }
  if (sub.cycle === 'Quarterly') {
    const dueYear = Number(String(sub.next_payment_date || '').slice(0, 4)) || year;
    const dueMonth = (Number(String(sub.next_payment_date || '').slice(5, 7)) || 1) - 1;
    const diff = (year - dueYear) * 12 + (monthIndex - dueMonth);
    return ((diff % 3) + 3) % 3 === 0;
  }
  return true;
}

function getMonthBreakdown(year, monthIndex) {
  const ym = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
  const monthPayments = state.payments.filter(
    (p) => p.status !== 'Cancelled' && String(p.payment_date || '').slice(0, 7) === ym
  );
  const scheduledSubs = state.subscriptions.filter((s) => isSubScheduledInMonth(s, year, monthIndex));

  const pending = [];
  const completed = [...monthPayments];

  for (const s of scheduledSubs) {
    const isPaidInMonth = monthPayments.some(
      (p) =>
        Number(p.subscription_id) === Number(s.id) ||
        String(p.service_name || '').toLowerCase() === String(s.name || '').toLowerCase()
    );
    if (!isPaidInMonth) {
      pending.push(s);
    }
  }

  return {
    ym,
    label: `${MONTH_NAMES[monthIndex]} ${year}`,
    shortLabel: MONTH_NAMES[monthIndex].slice(0, 3),
    pending,
    completed,
    pendingTotal: pending.reduce((sum, s) => sum + Number(s.amount || 0), 0),
    completedTotal: completed.reduce((sum, p) => sum + Number(p.amount || 0), 0),
  };
}

window.selectMonthStatus = function selectMonthStatus(ym, tab) {
  state.selectedMonthKey = ym;
  state.selectedMonthTab = tab;
  renderWorkspace();
  document.getElementById('monthlyDetailPanel')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

window.changeTrackerYear = function changeTrackerYear(yearStr) {
  const yr = Number(yearStr) || new Date().getFullYear();
  state.selectedYear = yr;
  const curMonthPart = String(state.selectedMonthKey || todayISO().slice(0, 7)).slice(5, 7) || '01';
  state.selectedMonthKey = `${yr}-${curMonthPart}`;
  renderWorkspace();
};

function renderUpcomingPage() {
  const { overdue = [], due_today = [], due_3_days = [], due_7_days = [], all_upcoming = [] } = state.upcoming;
  const year = state.selectedYear || new Date().getFullYear();
  const years = [year - 1, year, year + 1];
  const monthsData = MONTH_NAMES.map((_, idx) => getMonthBreakdown(year, idx));
  const selectedData =
    monthsData.find((m) => m.ym === state.selectedMonthKey) ||
    monthsData[new Date().getMonth()] ||
    monthsData[0];

  const defaultPayDateForMonth = (ym) => (ym === todayISO().slice(0, 7) ? todayISO() : `${ym}-05`);

  const bucketRow = (s) => `
    <tr>
      <td><b>${esc(s.name)}</b><br><small>${esc(s.plan)} · ${esc(s.category)}</small></td>
      <td class="num">${rs(s.amount)}</td>
      <td class="tabular-nums">${fmtDate(s.next_payment_date)}</td>
      <td><span class="status-text ${statusClass(s.payment_state)}">${esc(s.payment_state)}</span></td>
      <td>${esc(s.method)}</td>
      <td>
        <div class="file-actions">
          <button type="button" class="btn-xs" onclick="markPaid(${s.id})">Mark Paid</button>
          <button type="button" class="btn-xs" onclick="markReminderRead(${s.id})">Mark Read</button>
        </div>
      </td>
    </tr>
  `;

  return `
    <div class="stats">
      <div class="stat"><small>OVERDUE</small><strong>${overdue.length}</strong><small>Past scheduled date</small></div>
      <div class="stat"><small>DUE TODAY</small><strong>${due_today.length}</strong><small>Due ${fmtDate(todayISO())}</small></div>
      <div class="stat"><small>NEXT 3 DAYS</small><strong>${due_3_days.length}</strong><small>Immediate renewals</small></div>
      <div class="stat"><small>NEXT 4–7 DAYS</small><strong>${due_7_days.length}</strong><small>Upcoming this week</small></div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h3>Monthly Subscription Status (${year})</h3>
          <small>Choose Pending Subscriptions or Completed Subscriptions for any individual month.</small>
        </div>
        <select style="width: auto; min-width: 110px;" onchange="changeTrackerYear(this.value)" aria-label="Select year">
          ${years.map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}
        </select>
      </div>

      <div class="months-grid">
        ${monthsData
          .map((m) => {
            const isSelected = m.ym === selectedData.ym;
            const pendingActive = isSelected && state.selectedMonthTab === 'pending';
            const completedActive = isSelected && state.selectedMonthTab === 'completed';
            return `
              <div class="month-card ${isSelected ? 'selected' : ''}">
                <div class="month-card-head">
                  <strong>${esc(m.label)}</strong>
                  <small class="tabular-nums">${rs(m.pendingTotal + m.completedTotal)}</small>
                </div>
                <div class="month-btn-row">
                  <button
                    type="button"
                    class="month-status-btn ${pendingActive ? 'active-pending' : ''}"
                    onclick="selectMonthStatus('${m.ym}', 'pending')"
                  >
                    Pending Subscriptions (${m.pending.length})
                  </button>
                  <button
                    type="button"
                    class="month-status-btn ${completedActive ? 'active-completed' : ''}"
                    onclick="selectMonthStatus('${m.ym}', 'completed')"
                  >
                    Completed Subscriptions (${m.completed.length})
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>

      <div id="monthlyDetailPanel" class="panel" style="margin-bottom: 0;">
        <div class="panel-head">
          <div>
            <h3>${esc(selectedData.label)} — ${state.selectedMonthTab === 'pending' ? 'Pending Subscriptions' : 'Completed Subscriptions'}</h3>
            <small>
              ${
                state.selectedMonthTab === 'pending'
                  ? `${selectedData.pending.length} pending item(s) totaling ${rs(selectedData.pendingTotal)}`
                  : `${selectedData.completed.length} completed payment(s) totaling ${rs(selectedData.completedTotal)}`
              }
            </small>
          </div>
          <div class="file-actions">
            <button type="button" class="month-status-btn ${state.selectedMonthTab === 'pending' ? 'active-pending' : ''}" onclick="selectMonthStatus('${selectedData.ym}', 'pending')">
              Pending (${selectedData.pending.length})
            </button>
            <button type="button" class="month-status-btn ${state.selectedMonthTab === 'completed' ? 'active-completed' : ''}" onclick="selectMonthStatus('${selectedData.ym}', 'completed')">
              Completed (${selectedData.completed.length})
            </button>
          </div>
        </div>

        ${
          state.selectedMonthTab === 'pending'
            ? selectedData.pending.length
              ? `<div class="table-wrap"><table class="table">
                  <thead><tr><th>Service</th><th>Category</th><th>Cycle</th><th class="num">Amount</th><th>Method</th><th>Action</th></tr></thead>
                  <tbody>
                    ${selectedData.pending
                      .map(
                        (s) => `
                      <tr>
                        <td><b>${esc(s.name)}</b><br><small>${esc(s.plan)}</small></td>
                        <td>${esc(s.category)}</td>
                        <td>${esc(s.cycle)}</td>
                        <td class="num">${rs(s.amount)}</td>
                        <td>${esc(s.method)}</td>
                        <td>
                          <button type="button" class="btn-xs" onclick="markPaid(${s.id}, '${defaultPayDateForMonth(selectedData.ym)}')">Mark Paid</button>
                        </td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table></div>`
              : `<p class="empty">All scheduled subscriptions for ${esc(selectedData.label)} are completed!</p>`
            : selectedData.completed.length
              ? `<div class="table-wrap"><table class="table">
                  <thead><tr><th>Service</th><th class="num">Paid Amount</th><th>Payment Date</th><th>Method</th><th>Notes</th></tr></thead>
                  <tbody>
                    ${selectedData.completed
                      .map(
                        (p) => `
                      <tr>
                        <td><b>${esc(p.service_name)}</b></td>
                        <td class="num">${rs(p.amount)}</td>
                        <td class="tabular-nums">${fmtDate(p.payment_date)}</td>
                        <td>${esc(p.method)}</td>
                        <td class="muted">${esc(p.notes || 'Paid')}</td>
                      </tr>
                    `
                      )
                      .join('')}
                  </tbody>
                </table></div>`
              : `<p class="empty">No completed subscriptions recorded yet for ${esc(selectedData.label)}.</p>`
        }
      </div>
    </div>

    ${
      overdue.length
        ? `<div class="panel">
            <div class="panel-head"><h3>Overdue Payments</h3></div>
            <div class="table-wrap"><table class="table">
              <thead><tr><th>Service</th><th class="num">Amount</th><th>Due Date</th><th>Status</th><th>Method</th><th>Actions</th></tr></thead>
              <tbody>${overdue.map(bucketRow).join('')}</tbody>
            </table></div>
          </div>`
        : ''
    }

    <div class="panel">
      <div class="panel-head"><h3>All Scheduled Renewals</h3></div>
      ${
        all_upcoming.length
          ? `<div class="table-wrap"><table class="table">
              <thead><tr><th>Service</th><th class="num">Amount</th><th>Next Date</th><th>Status</th><th>Method</th><th>Actions</th></tr></thead>
              <tbody>${all_upcoming.map(bucketRow).join('')}</tbody>
            </table></div>`
          : '<p class="empty">No upcoming active subscriptions scheduled.</p>'
      }
    </div>
  `;
}

function renderPaymentHistoryPage() {
  return `
    <div class="panel">
      <div class="panel-head">
        <div>
          <h3>Recorded Payment History</h3>
          <small>Actual transactions recorded when marking subscriptions paid or logging manually.</small>
        </div>
        <button type="button" class="primary" onclick="openManualPaymentModal()">+ Log Payment</button>
      </div>
      ${
        state.payments.length
          ? `<div class="table-wrap"><table class="table">
              <thead><tr><th>Service</th><th class="num">Amount</th><th>Payment Date</th><th>Method</th><th>Status</th><th>Notes</th></tr></thead>
              <tbody>
                ${state.payments
                  .map(
                    (p) => `
                  <tr>
                    <td><b>${esc(p.service_name)}</b></td>
                    <td class="num">${rs(p.amount)}</td>
                    <td class="tabular-nums">${fmtDate(p.payment_date)}</td>
                    <td>${esc(p.method)}</td>
                    <td><span class="status-text ${p.status === 'Cancelled' ? 'status-danger' : 'status-active'}">${esc(p.status)}</span></td>
                    <td class="muted">${esc(p.notes || '—')}</td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table></div>`
          : '<div class="empty">No transactions recorded yet. Click "Mark Paid" on a subscription or log a payment manually.</div>'
      }
    </div>
  `;
}

function renderAgentsPage() {
  const agents = state.agents;
  if (!agents) return '<div class="panel empty">Loading agent insights...</div>';

  const list = [
    { key: 'monitoring', data: agents.monitoring, icon: 'bell-ring', badgeClass: agents.monitoring.status === 'Attention Needed' ? 'status-danger' : 'status-active' },
    { key: 'spending', data: agents.spending, icon: 'bar-chart-3', badgeClass: agents.spending.status === 'Over Target' ? 'status-warn' : 'status-active' },
    { key: 'recommendation', data: agents.recommendation, icon: 'piggy-bank', badgeClass: 'status-active' },
  ];

  return `
    <div class="agents-grid">
      ${list
        .map(
          ({ key, data, icon, badgeClass }) => `
        <article class="agent-card">
          <div>
            <div class="agent-card-head">
              <div class="agent-icon-box"><i data-lucide="${icon}"></i></div>
              <span class="status-text ${badgeClass}">${esc(data.status)}</span>
            </div>
            <h3>${esc(data.name)}</h3>
            <p class="muted" style="margin: 0 0 12px;">${esc(data.role)}</p>
            <p style="font-weight: 700; margin: 0 0 12px;">${esc(data.headline)}</p>
            <ul class="agent-insight-list">
              ${(data.insights || []).slice(0, 3).map((i) => `<li>${esc(i)}</li>`).join('')}
            </ul>
          </div>
          <div class="actions" style="margin-top: 12px;">
            <button type="button" class="secondary" onclick="viewAgentDetails('${esc(data.id || key)}')">View Details</button>
          </div>
        </article>
      `
        )
        .join('')}
    </div>
  `;
}

window.viewAgentDetails = function viewAgentDetails(agentId) {
  const agent = state.agents?.[agentId];
  if (!agent) {
    toast('Agent details are still loading. Please refresh.');
    return;
  }
  const d = agent.details || {};
  let structuredHtml = '';

  if (agentId === 'monitoring') {
    const overdue = d.overdue || [];
    const dueToday = d.due_today || [];
    const due3 = d.due_3_days || [];
    const due7 = d.due_7_days || [];
    structuredHtml = `
      <div class="formgrid" style="margin-bottom: 14px;">
        <div class="panel" style="margin-bottom: 0;"><small>Overdue</small><p class="tabular-nums">${overdue.length} subscription(s)</p></div>
        <div class="panel" style="margin-bottom: 0;"><small>Due Today</small><p class="tabular-nums">${dueToday.length} subscription(s)</p></div>
        <div class="panel" style="margin-bottom: 0;"><small>Next 3 Days</small><p class="tabular-nums">${due3.length} subscription(s)</p></div>
        <div class="panel" style="margin-bottom: 0;"><small>Next 4–7 Days</small><p class="tabular-nums">${due7.length} subscription(s)</p></div>
      </div>
    `;
  } else if (agentId === 'spending') {
    const cats = d.categories || [];
    structuredHtml = `
      <div class="formgrid" style="margin-bottom: 14px;">
        <div class="panel" style="margin-bottom: 0;"><small>Estimated Monthly</small><p class="tabular-nums">${rs(d.estimated_monthly_recurring)}</p></div>
        <div class="panel" style="margin-bottom: 0;"><small>Estimated Yearly</small><p class="tabular-nums">${rs(d.estimated_yearly_recurring)}</p></div>
        <div class="panel" style="margin-bottom: 0;"><small>Monthly Target</small><p class="tabular-nums">${rs(d.monthly_limit)}</p></div>
        <div class="panel" style="margin-bottom: 0;"><small>Highest Plan</small><p>${esc(d.highest_subscription?.name || '—')}</p></div>
      </div>
      ${
        cats.length
          ? `<div class="panel"><h3>Category Breakdown</h3><div class="table-wrap"><table class="table"><thead><tr><th>Category</th><th class="num">Monthly Est.</th></tr></thead><tbody>${cats.map((c) => `<tr><td>${esc(c.category)}</td><td class="num">${rs(c.monthly_amount)}</td></tr>`).join('')}</tbody></table></div></div>`
          : ''
      }
    `;
  } else if (agentId === 'recommendation') {
    const overlaps = d.overlapping_categories || [];
    structuredHtml = `
      <div class="formgrid" style="margin-bottom: 14px;">
        <div class="panel" style="margin-bottom: 0;"><small>Category Overlaps</small><p class="tabular-nums">${overlaps.length}</p></div>
        <div class="panel" style="margin-bottom: 0;"><small>Monthly-Billed Plans</small><p class="tabular-nums">${Number(d.monthly_billed_count || 0)}</p></div>
      </div>
    `;
  }

  document.getElementById('formArea').innerHTML = `
    <h2 id="modalHeading">${esc(agent.name)}</h2>
    <p class="muted">${esc(agent.role)} · Status: ${esc(agent.status)}</p>
    ${structuredHtml}
    <div class="panel">
      <h3>All Findings</h3>
      <ul class="agent-insight-list" style="margin-top: 10px;">
        ${(agent.insights || []).map((i) => `<li>${esc(i)}</li>`).join('')}
      </ul>
    </div>
    <div class="actions">
      <button type="button" class="secondary" onclick="closeForm()">Close</button>
      <button type="button" class="primary" onclick="closeForm(); navigate('AI Chatbot')">Ask AI Chatbot</button>
    </div>
  `;
  document.getElementById('modal').classList.add('show');
};

function renderChatbotPage() {
  const suggestions = [
    'How much do I spend monthly?',
    'What is my yearly subscription cost?',
    'Which subscription costs the most?',
    'What payments are due this week?',
    'Show my overdue subscriptions',
    'How can I reduce my subscription expenses?',
  ];

  return `
    <div class="panel chat-layout">
      <div class="panel-head" style="margin-bottom: 0;">
        <div>
          <h3>AutoGuard AI Financial Assistant</h3>
          <small>Answers strictly from your live SQLite subscriptions, payment history, and AI agent insights.</small>
        </div>
        <button type="button" class="btn-xs" onclick="clearChat()">Clear Chat</button>
      </div>

      <div class="chat-chips">
        ${suggestions
          .map((q) => `<button type="button" class="chat-chip" onclick="sendSuggestedQuestion('${esc(q)}')">${esc(q)}</button>`)
          .join('')}
      </div>

      <div id="chatWindow" class="chat-window">
        ${state.chatHistory
          .map(
            (m) => `
          <div class="chat-msg ${m.role}">
            <div>${esc(m.content)}</div>
            ${m.provider ? `<span class="chat-meta">${esc(m.provider)}</span>` : ''}
          </div>
        `
          )
          .join('')}
        ${
          state.chatSending
            ? `<div class="chat-msg assistant"><div class="typing-dots"><span></span><span></span><span></span></div></div>`
            : ''
        }
      </div>

      <form class="chat-input-row" onsubmit="submitChat(event)">
        <input id="chatInput" type="text" placeholder="Ask about your monthly spend, renewals, or savings..." autocomplete="off" ${state.chatSending ? 'disabled' : ''} />
        <button type="submit" class="primary" ${state.chatSending ? 'disabled' : ''}>Send</button>
      </form>
    </div>
  `;
}

window.sendSuggestedQuestion = function sendSuggestedQuestion(q) {
  const input = document.getElementById('chatInput');
  if (input) input.value = q;
  sendChatMessage(q);
};

window.submitChat = function submitChat(e) {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const msg = input?.value.trim();
  if (!msg) return;
  input.value = '';
  sendChatMessage(msg);
};

window.clearChat = function clearChat() {
  state.chatHistory = [
    {
      role: 'assistant',
      content: 'Conversation cleared. Ask any question about your AutoGuard subscriptions or payment history.',
      provider: 'AutoGuard Assistant',
    },
  ];
  renderWorkspace();
};

async function sendChatMessage(text) {
  if (state.chatSending) return;
  state.chatHistory.push({ role: 'user', content: text });
  state.chatSending = true;
  renderWorkspace();
  scrollChatToBottom();

  try {
    const res = await api('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: text,
        history: state.chatHistory.slice(-10).map((m) => ({ role: m.role, content: m.content })),
      }),
    });
    state.chatHistory.push({
      role: 'assistant',
      content: res.reply,
      provider: res.provider,
    });
  } catch (err) {
    state.chatHistory.push({
      role: 'assistant',
      content: `Unable to reach the assistant: ${err.message}`,
      provider: 'Error',
    });
  } finally {
    state.chatSending = false;
    renderWorkspace();
    scrollChatToBottom();
    document.getElementById('chatInput')?.focus();
  }
}

function scrollChatToBottom() {
  const win = document.getElementById('chatWindow');
  if (win) win.scrollTop = win.scrollHeight;
}

async function renderAnalyticsView() {
  const app = document.getElementById('app');
  const s = state.summary || {
    total_active: 0,
    monthly_recurring_estimate: 0,
    annual_recurring_estimate: 0,
    due_soon_count: 0,
    overdue_count: 0,
    recorded_payments_count: 0,
  };
  const year = state.selectedYear || new Date().getFullYear();

  try {
    const [mRes, yRes, subRes, catRes] = await Promise.all([
      api(`/api/analytics/monthly?year=${year}`),
      api('/api/analytics/yearly'),
      api('/api/analytics/subscriptions'),
      api('/api/analytics/categories'),
    ]);

    const monthly = mRes.monthly || [];
    const yearly = yRes.yearly || [];
    const subscriptions = subRes.subscriptions || [];
    const categories = catRes.categories || [];
    const totalMonthlyCat = categories.reduce((sum, c) => sum + Number(c.monthly_cost ?? c.monthly_amount ?? 0), 0);

    app.innerHTML = `
      <div class="stats">
        <div class="stat"><small>ACTIVE SUBSCRIPTIONS</small><strong>${s.total_active}</strong><small>Tracked services</small></div>
        <div class="stat"><small>MONTHLY ESTIMATE</small><strong>${rs(s.monthly_recurring_estimate)}</strong><small>Estimated recurring</small></div>
        <div class="stat"><small>ANNUAL ESTIMATE</small><strong>${rs(s.annual_recurring_estimate)}</strong><small>Projected 12-month</small></div>
        <div class="stat"><small>DUE SOON / OVERDUE</small><strong>${s.due_soon_count} / ${s.overdue_count}</strong><small>${s.recorded_payments_count} recorded payment(s)</small></div>
      </div>

      <div class="charts-grid">
        <div class="chart-card">
          <div class="panel-head" style="margin-bottom: 4px;">
            <div>
              <h3>Monthly-wise Spending (${year})</h3>
              <small>Scheduled recurring vs actual recorded payments per month</small>
            </div>
            <select style="width: auto; min-width: 96px;" onchange="stateYearAnalytics(this.value)" aria-label="Analytics year">
              ${[year - 1, year, year + 1].map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}
            </select>
          </div>
          ${
            monthly.length
              ? '<div class="chart-box"><canvas id="chartMonthly"></canvas></div>'
              : '<div class="chart-empty"><p>No monthly spending data available.</p></div>'
          }
        </div>

        <div class="chart-card">
          <h3>Yearly Spending Overview</h3>
          <small>Estimated annual recurring vs actual recorded payments by year</small>
          ${
            yearly.length
              ? '<div class="chart-box"><canvas id="chartYearly"></canvas></div>'
              : '<div class="chart-empty"><p>No yearly spending data available.</p></div>'
          }
        </div>

        <div class="chart-card">
          <h3>Subscription-wise Breakdown (Monthly)</h3>
          <small>Normalized monthly equivalent per active service</small>
          ${
            subscriptions.length
              ? '<div class="chart-box"><canvas id="chartSubscriptions"></canvas></div>'
              : '<div class="chart-empty"><p>Add active subscriptions to inspect per-service breakdown.</p></div>'
          }
        </div>

        <div class="chart-card">
          <h3>Category-wise Breakdown</h3>
          <small>Recurring monthly &amp; yearly spend grouped by category</small>
          ${
            categories.length
              ? `<div class="chart-box"><canvas id="chartCategories"></canvas></div>
                 <div class="analytics-mini-table table-wrap">
                   <table class="table">
                     <thead><tr><th>Category</th><th class="num">Plans</th><th class="num">Monthly</th><th class="num">Share</th></tr></thead>
                     <tbody>
                       ${categories
                         .map((c) => {
                           const mCost = Number(c.monthly_cost ?? c.monthly_amount ?? 0);
                           const pct = totalMonthlyCat > 0 ? Math.round((mCost / totalMonthlyCat) * 100) : 0;
                           return `<tr><td><b>${esc(c.category)}</b></td><td class="num">${c.count || 1}</td><td class="num">${rs(mCost)}</td><td class="num">${pct}%</td></tr>`;
                         })
                         .join('')}
                     </tbody>
                   </table>
                 </div>`
              : '<div class="chart-empty"><p>No category spending data available yet.</p></div>'
          }
        </div>

        <div class="chart-card chart-wide">
          <h3>Monthly vs Yearly Recurring Comparison</h3>
          <small>Side-by-side comparison of monthly recurring cost vs annualized 12-month cost per subscription</small>
          ${
            subscriptions.length
              ? `<div class="chart-box"><canvas id="chartComparison"></canvas></div>
                 <div class="analytics-mini-table table-wrap">
                   <table class="table">
                     <thead><tr><th>Subscription</th><th>Category</th><th>Cycle</th><th class="num">Monthly Cost</th><th class="num">Yearly Cost</th></tr></thead>
                     <tbody>
                       ${subscriptions
                         .map(
                           (sub) => `
                         <tr>
                           <td><b>${esc(sub.name)}</b></td>
                           <td>${esc(sub.category)}</td>
                           <td>${esc(sub.cycle)}</td>
                           <td class="num">${rs(sub.monthly_cost ?? sub.monthly_amount ?? 0)}</td>
                           <td class="num">${rs(sub.yearly_cost ?? sub.yearly_amount ?? 0)}</td>
                         </tr>
                       `
                         )
                         .join('')}
                     </tbody>
                   </table>
                 </div>`
              : '<div class="chart-empty"><p>Add active subscriptions to compare monthly and yearly projections.</p></div>'
          }
        </div>
      </div>
    `;

    renderAnalyticsCharts({ monthly, yearly, subscriptions, categories });
  } catch (err) {
    app.innerHTML = `<div class="panel empty">Failed to load analytics: ${esc(err.message)}</div>`;
  }
}

window.stateYearAnalytics = function stateYearAnalytics(yr) {
  state.selectedYear = Number(yr) || new Date().getFullYear();
  renderAnalyticsView();
};

function renderCancelledPage() {
  const list = state.subscriptions.filter((s) => s.status !== 'Active');
  return `
    <div class="grid">
      ${list.length ? list.map(subscriptionCard).join('') : '<div class="panel empty full">No cancelled or archived subscriptions yet.</div>'}
    </div>
  `;
}

function renderSettingsPage() {
  return `
    <div class="panel">
      <h3>Budget &amp; Account Settings</h3>
      <p class="muted">Alex Morgan · Personal Finance Workspace · Currency: Indian Rupee (₹)</p>
      <form onsubmit="saveSettings(event)" style="max-width: 420px; margin-top: 16px;">
        <div class="field">
          <label for="limitInput">Monthly recurring spending target (₹)</label>
          <input id="limitInput" type="number" min="1" step="1" value="${esc(state.settings.monthly_limit || '5000')}" required />
        </div>
        <div class="actions" style="margin-top: 14px;">
          <button type="submit" class="primary">Save Settings</button>
          <button type="button" class="secondary" onclick="showLanding()">Return to Landing Page</button>
        </div>
      </form>
      <p class="muted" style="margin-top: 14px;">Reminder lead days are tracked inside AutoGuard. Email and browser push notifications are not enabled unless configured separately.</p>
    </div>
  `;
}

window.saveSettings = async function saveSettings(e) {
  e.preventDefault();
  const val = Number(document.getElementById('limitInput')?.value);
  if (!Number.isFinite(val) || val <= 0) {
    toast('Enter a positive spending target');
    return;
  }
  try {
    await api('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ monthly_limit: val }),
    });
    await refreshAllData();
    toast('Settings saved to SQLite');
  } catch (err) {
    toast(err.message);
  }
};

function renderWorkspace() {
  if (state.page !== 'Analytics') destroyCharts();
  document.getElementById('title').textContent = state.page;
  document.querySelectorAll('#sidebarNav button').forEach((b) => {
    b.classList.toggle('active', b.dataset.page === state.page);
  });

  renderAlerts();
  const app = document.getElementById('app');

  if (state.page === 'Dashboard') {
    app.innerHTML = renderDashboardPage();
    attachCardTilt();
    animateCounters();
  } else if (state.page === 'Subscriptions') {
    app.innerHTML = renderSubscriptionsPage();
    attachCardTilt();
  } else if (state.page === 'Upcoming Payments') {
    app.innerHTML = renderUpcomingPage();
  } else if (state.page === 'Payment History') {
    app.innerHTML = renderPaymentHistoryPage();
  } else if (state.page === 'AI Agents') {
    app.innerHTML = renderAgentsPage();
  } else if (state.page === 'AI Chatbot') {
    app.innerHTML = renderChatbotPage();
    scrollChatToBottom();
  } else if (state.page === 'Analytics') {
    renderAnalyticsView();
  } else if (state.page === 'Cancelled') {
    app.innerHTML = renderCancelledPage();
    attachCardTilt();
  } else if (state.page === 'Settings') {
    app.innerHTML = renderSettingsPage();
  }

  refreshIcons();
}

window.navigate = async function navigate(pageName) {
  state.page = pageName;
  const nav = document.getElementById('sidebarNav');
  if (nav) nav.classList.remove('open');
  try {
    await refreshAllData();
  } catch (err) {
    toast(err.message);
  }
  renderWorkspace();
};

document.querySelectorAll('#sidebarNav button').forEach((btn) => {
  btn.addEventListener('click', () => window.navigate(btn.dataset.page));
});

// ---------------- Subscription CRUD Modals ----------------
window.openForm = function openForm(id = null) {
  const x = id ? state.subscriptions.find((s) => s.id === id) : {};
  const cycle = x?.cycle || 'Monthly';
  const cat = x?.category || 'Entertainment';

  document.getElementById('formArea').innerHTML = `
    <h2 id="modalHeading">${id ? 'Edit' : 'Add'} Subscription</h2>
    <p class="muted">Changes are persisted directly in SQLite.</p>
    <form onsubmit="saveSubscriptionForm(event, ${id || 'null'})">
      <div class="formgrid">
        <div class="field">
          <label>Service name *</label>
          <input name="name" required maxlength="80" value="${esc(x?.name || '')}" placeholder="e.g. Netflix" />
        </div>
        <div class="field">
          <label>Logo / initial</label>
          <input name="logo" maxlength="3" value="${esc(x?.logo || '')}" placeholder="N" />
        </div>
        <div class="field">
          <label>Plan *</label>
          <input name="plan" required maxlength="80" value="${esc(x?.plan || 'Standard')}" placeholder="Premium" />
        </div>
        <div class="field">
          <label>Amount (₹) *</label>
          <input name="amount" type="number" min="0.01" step="0.01" required value="${esc(x?.amount || '')}" />
        </div>
        <div class="field">
          <label>Billing cycle</label>
          <select name="cycle" onchange="document.getElementById('customDaysWrap').hidden = this.value !== 'Custom'">
            ${['Monthly', 'Quarterly', 'Yearly', 'Weekly', 'Custom']
              .map((c) => `<option ${cycle === c ? 'selected' : ''}>${c}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field" id="customDaysWrap" ${cycle === 'Custom' ? '' : 'hidden'}>
          <label>Custom interval (days)</label>
          <input name="custom_days" type="number" min="1" max="3650" value="${esc(x?.custom_days || 30)}" />
        </div>
        <div class="field">
          <label>Category</label>
          <select name="category">
            ${CATEGORIES.map((c) => `<option ${cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Payment method</label>
          <select name="method">
            ${['UPI', 'Card', 'NetBanking', 'Other']
              .map((m) => `<option ${x?.method === m ? 'selected' : ''}>${m}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label>Start date *</label>
          <input name="start_date" type="date" required value="${esc(x?.start_date || todayISO())}" />
        </div>
        <div class="field">
          <label>Next payment date *</label>
          <input name="next_payment_date" type="date" required value="${esc(x?.next_payment_date || todayISO())}" />
        </div>
        <div class="field">
          <label>Reminder lead days</label>
          <select name="reminder_days">
            ${[1, 3, 5, 7, 14]
              .map((d) => `<option value="${d}" ${Number(x?.reminder_days || 3) === d ? 'selected' : ''}>${d} day(s) before</option>`)
              .join('')}
          </select>
        </div>
        <div class="field full">
          <label>Notes</label>
          <input name="notes" maxlength="500" value="${esc(x?.notes || '')}" placeholder="Optional billing or usage notes" />
        </div>
      </div>
      <div class="actions" style="margin-top: 16px;">
        <button type="button" class="secondary" onclick="closeForm()">Cancel</button>
        <button type="submit" class="primary">Save Subscription</button>
      </div>
    </form>
  `;
  document.getElementById('modal').classList.add('show');
};

window.closeForm = function closeForm() {
  document.getElementById('modal').classList.remove('show');
};

window.saveSubscriptionForm = async function saveSubscriptionForm(e, id) {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.target));
  payload.amount = Number(payload.amount);
  payload.reminder_days = Number(payload.reminder_days);
  if (payload.cycle === 'Custom') payload.custom_days = Number(payload.custom_days || 30);

  try {
    if (id) {
      await api(`/api/subscriptions/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } else {
      await api('/api/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }
    closeForm();
    await refreshAllData();
    renderWorkspace();
    toast('Subscription saved');
  } catch (err) {
    toast(err.message);
  }
};

window.showDetails = function showDetails(id) {
  const s = state.subscriptions.find((x) => x.id === id);
  if (!s) return;
  document.getElementById('formArea').innerHTML = `
    <h2 id="modalHeading">${esc(s.name)} Details</h2>
    <p class="muted">${esc(s.plan)} · ${esc(s.category)} · ${esc(s.payment_state)}</p>
    <div class="formgrid">
      <div class="panel"><small>Amount</small><p class="tabular-nums">${rs(s.amount)} / ${esc(s.cycle)}</p></div>
      <div class="panel"><small>Monthly Equivalent</small><p class="tabular-nums">${rs(s.monthly_cost)}/mo</p></div>
      <div class="panel"><small>Next Payment Date</small><p class="tabular-nums">${fmtDate(s.next_payment_date)}</p></div>
      <div class="panel"><small>Start Date</small><p class="tabular-nums">${fmtDate(s.start_date)}</p></div>
      <div class="panel"><small>Method &amp; Reminder</small><p>${esc(s.method)} · ${s.reminder_days}d lead</p></div>
      <div class="panel"><small>Status</small><p>${esc(s.status)}${s.cancelled_on ? ` (${fmtDate(s.cancelled_on)})` : ''}</p></div>
      <div class="panel full"><small>Notes</small><p>${esc(s.notes || '—')}</p></div>
    </div>
    <div class="actions" style="margin-top: 14px;">
      <button type="button" class="secondary" onclick="closeForm()">Close</button>
      <button type="button" class="secondary" onclick="openForm(${s.id})">Edit</button>
      ${
        s.status === 'Active'
          ? `<button type="button" class="primary" onclick="closeForm(); markPaid(${s.id})">Mark Paid</button>
             <button type="button" class="secondary" onclick="archiveSub(${s.id})">Archive</button>
             <button type="button" class="danger" onclick="cancelSub(${s.id})">Cancel</button>`
          : `<button type="button" class="primary" onclick="closeForm(); renewSub(${s.id})">Renew</button>`
      }
      <button type="button" class="danger" onclick="deleteSub(${s.id})">Delete</button>
    </div>
  `;
  document.getElementById('modal').classList.add('show');
};

window.markPaid = async function markPaid(id, paymentDateOverride = null) {
  try {
    const res = await api(`/api/subscriptions/${id}/mark-paid`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payment_date: paymentDateOverride || todayISO() }),
    });
    await refreshAllData();
    renderWorkspace();
    toast(`Payment logged. Next due: ${fmtDate(res.next_payment_date)}`);
  } catch (err) {
    toast(err.message);
  }
};

window.cancelSub = async function cancelSub(id) {
  const s = state.subscriptions.find((x) => x.id === id);
  if (!s) return;
  if (!confirm(`Mark ${s.name} as Cancelled in AutoGuard? (This updates your local tracker only and does not cancel an external bank mandate.)`)) return;
  try {
    await api(`/api/subscriptions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Cancelled' }),
    });
    closeForm();
    await refreshAllData();
    renderWorkspace();
    toast('Subscription marked cancelled');
  } catch (err) {
    toast(err.message);
  }
};

window.archiveSub = async function archiveSub(id) {
  try {
    await api(`/api/subscriptions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Archived' }),
    });
    closeForm();
    await refreshAllData();
    renderWorkspace();
    toast('Subscription archived');
  } catch (err) {
    toast(err.message);
  }
};

window.renewSub = async function renewSub(id) {
  try {
    await api(`/api/subscriptions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'Active' }),
    });
    await refreshAllData();
    renderWorkspace();
    toast('Subscription renewed in AutoGuard');
  } catch (err) {
    toast(err.message);
  }
};

window.deleteSub = async function deleteSub(id) {
  const s = state.subscriptions.find((x) => x.id === id);
  if (!confirm(`Permanently delete ${s?.name || 'this subscription'}?`)) return;
  try {
    await api(`/api/subscriptions/${id}`, { method: 'DELETE' });
    closeForm();
    await refreshAllData();
    renderWorkspace();
    toast('Subscription deleted');
  } catch (err) {
    toast(err.message);
  }
};

window.openManualPaymentModal = function openManualPaymentModal() {
  document.getElementById('formArea').innerHTML = `
    <h2 id="modalHeading">Log Payment Record</h2>
    <p class="muted">Record an actual payment transaction in SQLite history.</p>
    <form onsubmit="saveManualPayment(event)">
      <div class="formgrid">
        <div class="field">
          <label>Service name *</label>
          <input name="service_name" required maxlength="80" placeholder="e.g. Netflix" />
        </div>
        <div class="field">
          <label>Amount (₹) *</label>
          <input name="amount" type="number" step="0.01" min="0" required />
        </div>
        <div class="field">
          <label>Payment date *</label>
          <input name="payment_date" type="date" required value="${todayISO()}" />
        </div>
        <div class="field">
          <label>Method</label>
          <select name="method"><option>UPI</option><option>Card</option><option>NetBanking</option><option>Other</option></select>
        </div>
        <div class="field full">
          <label>Notes</label>
          <input name="notes" maxlength="300" placeholder="Optional reference" />
        </div>
      </div>
      <div class="actions" style="margin-top: 16px;">
        <button type="button" class="secondary" onclick="closeForm()">Cancel</button>
        <button type="submit" class="primary">Save Payment</button>
      </div>
    </form>
  `;
  document.getElementById('modal').classList.add('show');
};

window.saveManualPayment = async function saveManualPayment(e) {
  e.preventDefault();
  const payload = Object.fromEntries(new FormData(e.target));
  payload.amount = Number(payload.amount);
  try {
    await api('/api/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    closeForm();
    await refreshAllData();
    renderWorkspace();
    toast('Payment logged in history');
  } catch (err) {
    toast(err.message);
  }
};

document.getElementById('modal')?.addEventListener('click', (e) => {
  if (e.target.id === 'modal') closeForm();
});

applyTheme();
initHeroScene();
loadLandingMetrics();
refreshIcons();
