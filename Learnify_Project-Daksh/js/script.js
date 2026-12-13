/* ==========================================================================
   Learnify — script.js
   One central, dependency-free (vanilla) JavaScript file for the whole site.

   IMPORTANT: this is a FRONTEND-ONLY project. Login, sign-up, CAPTCHA,
   forgot-password, contact form and progress tracking are DEMONSTRATIONS.
   There is no server or database, so nothing here is real authentication.

   Sections:
     1. Constants & small helpers
     2. Storage helpers (localStorage / sessionStorage)
     3. Messages (alerts, flash message, busy buttons)
     4. Form validation helpers
     5. Demo session (login state)
     6. Course data (fetch + async/await)
     7. Shared UI: navigation, password toggle, logout
     8. Page: Courses (search + category filter)
     9. Page: Course details (+ demo enrol)
    10. Page: Login (validation, CAPTCHA, forgot password)
    11. Page: Sign-up
    12. Page: Contact
    13. Page: Dashboard
    14. Page: Profile
    15. Start-up (runs the right code for each page)
   ========================================================================== */
'use strict';

/* --------------------------------------------------------------------------
   1. Constants & small helpers
   -------------------------------------------------------------------------- */
const STORAGE = {
  session: 'learnify_demo_session',        // sessionStorage – demo login state
  flash: 'learnify_flash_message',         // sessionStorage – one-time message
  profile: 'learnify_demo_profile',        // localStorage   – name/email/goal only
  enrollments: 'learnify_demo_enrollments',// localStorage   – demo progress
  activity: 'learnify_demo_activity',      // localStorage   – demo activity log
  rememberEmail: 'learnify_remember_email' // localStorage   – "Remember me" (email only)
};

// Test credentials for the DEMO login. Shown on the login page on purpose.
const DEMO_USER = { email: 'demo@learnify.com', password: 'Demo@1234' };

const LOGOUT_MESSAGE = 'You are successfully logged out.';

// Short names for document.querySelector / querySelectorAll
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

// A Promise that resolves after `ms` milliseconds (used to SIMULATE server delay).
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const formatPrice = (amount) => (amount === 0 ? 'Free' : `₹${amount.toLocaleString('en-IN')}`);

function todayISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatDate(iso) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

// Only allow redirecting to a page inside this site (prevents open redirects).
function safeNextPage(value) {
  return /^[a-z0-9-]+\.html(\?[a-z0-9=&%._-]*)?$/i.test(value || '') ? value : '';
}


/* --------------------------------------------------------------------------
   2. Storage helpers
   Browsers can block storage (private mode etc.), so every call is guarded.
   NOTE: passwords are NEVER stored anywhere by this project.
   -------------------------------------------------------------------------- */
function readJSON(store, key, fallback = null) {
  try {
    const raw = store.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch (error) {
    return fallback;
  }
}

function writeJSON(store, key, value) {
  try {
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
}

function removeKey(store, key) {
  try { store.removeItem(key); } catch (error) { /* ignore */ }
}


/* --------------------------------------------------------------------------
   3. Messages
   -------------------------------------------------------------------------- */
// Show a visible message (type: success | error | info) inside an element.
function showAlert(element, type, text) {
  if (!element) return;
  element.className = `alert alert-${type}`;
  element.textContent = text;
  element.hidden = false;
}

function hideAlert(element) {
  if (!element) return;
  element.hidden = true;
  element.textContent = '';
}

// One-time message that survives a page change (e.g. the logout message).
function setFlash(type, text) {
  writeJSON(sessionStorage, STORAGE.flash, { type, text });
}

function showFlash() {
  const flash = readJSON(sessionStorage, STORAGE.flash);
  if (!flash) return;
  removeKey(sessionStorage, STORAGE.flash);

  let box = $('#flash');
  if (!box) {
    // Pages without a dedicated spot get one right under the navigation bar.
    box = document.createElement('div');
    box.id = 'flash';
    const header = $('.navbar');
    if (header) header.insertAdjacentElement('afterend', box);
    else document.body.prepend(box);
  }
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  showAlert(box, flash.type, flash.text);
  box.classList.add('flash-message');
}

// Disable a button while an operation is running.
function setBusy(button, busy, busyText) {
  if (!button) return;
  if (busy) {
    button.dataset.label = button.textContent;
    button.textContent = busyText;
  } else if (button.dataset.label) {
    button.textContent = button.dataset.label;
  }
  button.disabled = busy;
}

// Loading / empty / error boxes shared by several pages.
function showState(container, kind, title, text = '', actionHTML = '') {
  const spinner = kind === 'loading' ? '<span class="spinner" aria-hidden="true"></span>' : '';
  container.innerHTML = `
    <div class="state-box state-${kind}" role="${kind === 'error' ? 'alert' : 'status'}">
      ${spinner}
      <h3></h3>
      <p></p>
      ${actionHTML}
    </div>`;
  $('h3', container).textContent = title;
  $('p', container).textContent = text;
  if (!text) $('p', container).remove();
}


/* --------------------------------------------------------------------------
   4. Form validation helpers
   Each validator takes the field value and returns an error message,
   or '' when the value is valid.
   -------------------------------------------------------------------------- */
const validators = {
  required: (label) => (value) => (value.trim() ? '' : `${label} is required.`),

  name: (label) => (value) => {
    const text = value.trim();
    if (!text) return `${label} is required.`;
    if (text.length < 2) return `${label} must be at least 2 characters.`;
    if (!/^[A-Za-z][A-Za-z .'-]*$/.test(text)) {
      return `${label} may only contain letters, spaces, apostrophes, dots and hyphens.`;
    }
    return '';
  },

  email: (value) => {
    const text = value.trim();
    if (!text) return 'Email address is required.';
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(text)
      ? ''
      : 'Enter a valid email address, for example you@example.com.';
  },

  newPassword: (value) => {
    if (!value) return 'Password is required.';
    if (value.length < 8) return 'Password must be at least 8 characters.';
    if (!/[a-z]/.test(value) || !/[A-Z]/.test(value)) {
      return 'Password must include both uppercase and lowercase letters.';
    }
    if (!/\d/.test(value)) return 'Password must include at least one number.';
    return '';
  },

  minLength: (label, min) => (value) => {
    const text = value.trim();
    if (!text) return `${label} is required.`;
    return text.length < min ? `${label} must be at least ${min} characters.` : '';
  }
};

// Show or clear the error text under a field. Returns true when valid.
function setFieldError(input, message) {
  const output = document.getElementById(`${input.id}-error`);
  input.classList.toggle('invalid', Boolean(message));
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
  if (output) output.textContent = message;
  return !message;
}

function checkField(input, validator) {
  return setFieldError(input, validator(input.value));
}

// Validate when the user leaves a field, and re-check while fixing an error.
function liveValidate(input, validator) {
  input.addEventListener('blur', () => checkField(input, validator));
  input.addEventListener('input', () => {
    if (input.classList.contains('invalid')) checkField(input, validator);
  });
}

// Run every check (no early exit) so ALL errors are shown together.
function allValid(results) {
  return results.every(Boolean);
}

function firstInvalid(form) {
  const bad = $('.invalid', form);
  if (bad) bad.focus();
}


/* --------------------------------------------------------------------------
   5. Demo session
   The "session" is just a small object in sessionStorage. Anyone can edit
   browser storage, so this is NOT secure — it only drives the demo UI.
   -------------------------------------------------------------------------- */
function getSession() {
  const session = readJSON(sessionStorage, STORAGE.session);
  return session && session.email ? session : null;
}

function startSession(email) {
  writeJSON(sessionStorage, STORAGE.session, { email, loggedInAt: new Date().toISOString() });
}

function logout() {
  removeKey(sessionStorage, STORAGE.session);       // clear demo auth state
  setFlash('success', LOGOUT_MESSAGE);              // message shown on the home page
  window.location.href = 'index.html';
}

const DEFAULT_PROFILE = {
  firstName: 'Alex',
  lastName: 'Student',
  email: 'student@example.com',
  goal: 'Become a Software Developer'
};

function getProfile() {
  return { ...DEFAULT_PROFILE, ...readJSON(localStorage, STORAGE.profile, {}) };
}

// Demo "server": checks credentials after a short delay and returns a Promise.
function demoAuthenticate(email, password) {
  return delay(600).then(() => {
    const emailOk = email.trim().toLowerCase() === DEMO_USER.email;
    if (emailOk && password === DEMO_USER.password) return { email: DEMO_USER.email };
    throw new Error('Login failed: incorrect email or password. Use the demo credentials shown above.');
  });
}

// Protects dashboard/profile: shows content only for a logged-in demo user.
function guardPage() {
  const content = $('#page-content');
  const gate = $('#auth-gate');
  const session = getSession();
  if (!session) {
    if (content) content.hidden = true;
    if (gate) gate.hidden = false;
    return false;
  }
  if (gate) gate.hidden = true;
  if (content) content.hidden = false;
  fillUserChip();
  return true;
}

function fillUserChip() {
  const chip = $('#user-chip');
  const session = getSession();
  if (!chip || !session) return;
  const profile = getProfile();
  chip.hidden = false;
  $('.user-name', chip).textContent = `${profile.firstName} ${profile.lastName}`;
  $('.user-email', chip).textContent = session.email;
}


/* --------------------------------------------------------------------------
   6. Course data — fetch() + async/await + try/catch
   -------------------------------------------------------------------------- */
let courseCache = null;

async function loadCourses() {
  if (courseCache) return courseCache;
  const response = await fetch('data/courses.json');
  if (!response.ok) throw new Error(`The course file could not be loaded (HTTP ${response.status}).`);
  const data = await response.json();
  courseCache = data.courses; // cache only successful loads, so "Try again" re-fetches
  return courseCache;
}

const LOAD_ERROR_HELP =
  'Course data is loaded with fetch(), which needs a local web server. ' +
  'Run "python -m http.server 8000" in the project folder and open http://localhost:8000.';

function courseCardHTML(course) {
  return `
    <a class="card" href="course-details.html?id=${course.id}">
      <div class="course-img ${course.badgeClass}" aria-hidden="true">${course.badgeText}</div>
      <div class="card-body">
        <h3>${course.title}</h3>
        <div class="course-meta">
          <span>${course.level} · ${course.hours}h</span>
          <span class="rating">★ ${course.rating.toFixed(1)}</span>
        </div>
        <p>${course.short}</p>
        <div class="price-row"><b>${formatPrice(course.price)}</b></div>
      </div>
    </a>`;
}


/* --------------------------------------------------------------------------
   7. Shared UI
   -------------------------------------------------------------------------- */
// Hamburger menu for small screens.
function initNavigation() {
  const toggle = $('.nav-toggle-label');
  const nav = $('#primary-nav');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };

  toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
  nav.addEventListener('click', (event) => { if (event.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') setOpen(false); });
}

// Swap Login / Get Started for Dashboard / Logout when a demo user is logged in.
function renderNavAuth() {
  const box = $('#nav-auth');
  const nav = $('#primary-nav');
  if (!box || !nav) return;

  const loggedIn = Boolean(getSession());
  box.innerHTML = loggedIn
    ? `<a class="btn btn-outline" href="dashboard.html">Dashboard</a>
       <button class="btn btn-primary" type="button" data-action="logout">Logout</button>`
    : `<a class="btn btn-outline" href="login.html">Login</a>
       <a class="btn btn-primary" href="signup.html">Get Started</a>`;

  // On phones the outline button is hidden, so the menu gets its own copy.
  $$('.nav-mobile-only', nav).forEach((item) => item.remove());
  nav.insertAdjacentHTML(
    'beforeend',
    loggedIn
      ? '<a class="nav-mobile-only" href="dashboard.html">Dashboard</a>'
      : '<a class="nav-mobile-only" href="login.html">Login</a>'
  );
}

// One click listener for every logout button on the page (event delegation).
function initLogoutButtons() {
  document.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="logout"]')) {
      event.preventDefault();
      logout();
    }
  });
}

// Show/hide password buttons: <button class="pw-toggle" data-target="inputId">
function initPasswordToggles() {
  $$('.pw-toggle').forEach((button) => {
    const input = document.getElementById(button.dataset.target);
    if (!input) return;
    button.addEventListener('click', () => {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      button.textContent = show ? 'Hide' : 'Show';
      button.setAttribute('aria-pressed', String(show));
      button.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} password`);
    });
  });
}


/* --------------------------------------------------------------------------
   8. Page: Courses — search + category filter
   -------------------------------------------------------------------------- */
async function initCoursesPage() {
  const grid = $('#course-grid');
  const input = $('#course-search');
  const searchForm = $('#search-form');
  const chips = $$('.chip[data-category]');
  const countText = $('#result-count');
  if (!grid) return;

  const filters = { category: 'All', query: '' };
  let courses = [];

  // Search and category are combined with filter(): both conditions must match.
  function getVisibleCourses() {
    const query = filters.query.trim().toLowerCase();
    return courses.filter((course) => {
      const categoryMatch = filters.category === 'All' || course.category === filters.category;
      const nameMatch = course.title.toLowerCase().includes(query);
      return categoryMatch && nameMatch;
    });
  }

  function render() {
    const visible = getVisibleCourses();
    countText.textContent = `Showing ${visible.length} of ${courses.length} courses`;

    if (visible.length === 0) {
      const query = filters.query.trim();
      const where = filters.category === 'All' ? '' : ` in ${filters.category}`;
      const message = query
        ? `No courses match "${query}"${where}.`
        : `No courses found${where}.`;
      showState(grid, 'empty', message, 'Try a different search word or category.',
        '<button type="button" class="btn btn-outline" id="clear-filters">Show all courses</button>');
      $('#clear-filters').addEventListener('click', resetFilters);
      return;
    }
    grid.innerHTML = visible.map(courseCardHTML).join('');
  }

  function resetFilters() {
    filters.category = 'All';
    filters.query = '';
    input.value = '';
    updateChips();
    render();
  }

  function updateChips() {
    chips.forEach((chip) => {
      const active = chip.dataset.category === filters.category;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  // Event listeners
  chips.forEach((chip) => chip.addEventListener('click', () => {
    filters.category = chip.dataset.category;
    updateChips();
    render();
  }));

  input.addEventListener('input', () => {
    filters.query = input.value;
    render();
  });

  searchForm.addEventListener('submit', (event) => {
    event.preventDefault(); // search already happens while typing
    filters.query = input.value;
    render();
  });

  // Load the data (loading -> success / error states)
  async function load() {
    showState(grid, 'loading', 'Loading courses…');
    countText.textContent = '';
    try {
      courses = await loadCourses();
      render();
    } catch (error) {
      console.error(error);
      showState(grid, 'error', 'We could not load the courses.', `${error.message} ${LOAD_ERROR_HELP}`,
        '<button type="button" class="btn btn-primary" id="retry-load">Try again</button>');
      $('#retry-load').addEventListener('click', load);
    }
  }

  updateChips();
  load();
}


/* --------------------------------------------------------------------------
   9. Page: Course details
   -------------------------------------------------------------------------- */
// Enrolment list (demo data, kept in this browser only).
const SEED_ENROLLMENTS = [
  { courseId: 'python', completed: 10 },
  { courseId: 'java', completed: 8 },
  { courseId: 'html-css', completed: 6 }
];

const SEED_ACTIVITY = [
  { text: 'Completed: Python Functions', date: '2026-08-23', status: 'Completed' },
  { text: 'Started: Java Collections', date: '2026-08-22', status: 'In Progress' },
  { text: 'Completed: HTML Basics', date: '2026-08-20', status: 'Completed' }
];

function getEnrollments() {
  const stored = readJSON(localStorage, STORAGE.enrollments);
  if (Array.isArray(stored)) return stored;
  writeJSON(localStorage, STORAGE.enrollments, SEED_ENROLLMENTS);
  return SEED_ENROLLMENTS.map((item) => ({ ...item }));
}

function getActivity() {
  const stored = readJSON(localStorage, STORAGE.activity);
  return Array.isArray(stored) ? stored : SEED_ACTIVITY.map((item) => ({ ...item }));
}

function addActivity(text, status) {
  const log = getActivity();
  log.unshift({ text, date: todayISO(), status });
  writeJSON(localStorage, STORAGE.activity, log.slice(0, 8));
}

async function initCourseDetails() {
  const root = $('#course-root');
  if (!root) return;

  const id = new URLSearchParams(window.location.search).get('id') || 'python';

  async function load() {
    showState(root, 'loading', 'Loading course…');
    try {
      const courses = await loadCourses();
      const course = courses.find((item) => item.id === id);
      if (!course) {
        showState(root, 'empty', 'Course not found.', 'This course does not exist.',
          '<a class="btn btn-primary" href="courses.html">Browse all courses</a>');
        document.title = 'Course not found | Learnify';
        return;
      }
      renderCourse(course);
    } catch (error) {
      console.error(error);
      showState(root, 'error', 'We could not load this course.', `${error.message} ${LOAD_ERROR_HELP}`,
        '<button type="button" class="btn btn-primary" id="retry-load">Try again</button>');
      $('#retry-load').addEventListener('click', load);
    }
  }

  function renderCourse(course) {
    document.title = `${course.title} | Learnify`;
    const modules = course.modules.map((module, index) => `
      <div class="lesson">
        <span>${String(index + 1).padStart(2, '0')} · ${module.title}</span>
        <span>${module.minutes} min</span>
      </div>`).join('');

    root.innerHTML = `
      <div class="detail-grid">
        <div class="detail-main">
          <span class="badge">${course.category} · ${course.level}</span>
          <h1>${course.title}</h1>
          <p>${course.description}</p>

          <div class="course-meta left">
            <span class="rating">★ ${course.rating.toFixed(1)}</span>
            <span>${course.students.toLocaleString('en-IN')} students</span>
            <span>${course.hours} hours</span>
          </div>

          <div class="instructor-banner">
            <div class="large-avatar" role="img" aria-label="Instructor avatar">${course.instructor.avatar}</div>
            <div>
              <b>${course.instructor.name}</b>
              <p>${course.instructor.role}</p>
            </div>
          </div>

          <div class="card detail-card">
            <h2>What you'll learn</h2>
            <div class="learn-list">
              ${course.outcomes.map((item) => `<div>✓ ${item}</div>`).join('')}
            </div>
          </div>

          <div class="card detail-card curriculum">
            <h2>Course Content</h2>
            ${modules}
          </div>
        </div>

        <aside class="card detail-card enroll-card">
          <div class="course-img ${course.badgeClass} small" aria-hidden="true">${course.badgeText}</div>
          <h2 class="mt-lg">${formatPrice(course.price)}</h2>
          <p>Lifetime access · Certificate included</p>
          <ul class="price-list">
            <li>${course.hours} hours of content</li>
            <li>${course.totalLessons} lessons</li>
            <li>Practice exercises</li>
            <li>Certificate of completion</li>
          </ul>
          <div id="enroll-alert" role="status" aria-live="polite" hidden></div>
          <div id="enroll-action"></div>
          <p class="demo-hint">Demo: enrolling is stored only in this browser. No payment is taken.</p>
        </aside>
      </div>`;

    renderEnrollButton(course);
  }

  function renderEnrollButton(course) {
    const action = $('#enroll-action');
    const enrolled = getEnrollments().some((item) => item.courseId === course.id);
    action.innerHTML = enrolled
      ? '<a class="btn btn-outline full" href="dashboard.html#my-courses">Enrolled — go to dashboard</a>'
      : '<button class="btn btn-primary full" type="button" id="enroll-btn">Enroll Now</button>';

    const button = $('#enroll-btn');
    if (!button) return;
    button.addEventListener('click', async () => {
      const alertBox = $('#enroll-alert');
      if (!getSession()) {
        setFlash('info', 'Please log in to enrol in a course (demo login).');
        window.location.href = `login.html?next=${encodeURIComponent(`course-details.html?id=${course.id}`)}`;
        return;
      }
      setBusy(button, true, 'Enrolling…');
      await delay(400); // simulated request – there is no real server
      const list = getEnrollments();
      list.push({ courseId: course.id, completed: 0 });
      writeJSON(localStorage, STORAGE.enrollments, list);
      addActivity(`Enrolled: ${course.title}`, 'In Progress');
      showAlert(alertBox, 'success', `You are enrolled in "${course.title}" (demo — saved in this browser only).`);
      renderEnrollButton(course);
    });
  }

  load();
}


/* --------------------------------------------------------------------------
   10. Page: Login
   -------------------------------------------------------------------------- */
// Simple maths CAPTCHA. DEMO ONLY: the answer lives in the page's JavaScript,
// so a bot (or a person using developer tools) can read it. A real CAPTCHA
// must be verified on a server.
function createCaptcha(questionEl, inputEl) {
  let answer = 0;

  function generate() {
    const a = Math.floor(Math.random() * 9) + 2;   // 2 – 10
    const b = Math.floor(Math.random() * 9) + 2;
    const operations = [
      { symbol: '+', result: a + b, left: a, right: b },
      { symbol: '×', result: a * b, left: a, right: b },
      { symbol: '−', result: Math.max(a, b) - Math.min(a, b), left: Math.max(a, b), right: Math.min(a, b) }
    ];
    const op = operations[Math.floor(Math.random() * operations.length)];
    answer = op.result;
    questionEl.textContent = `${op.left} ${op.symbol} ${op.right} = ?`;
    inputEl.value = '';
  }

  function verify() {
    const typed = inputEl.value.trim();
    return typed !== '' && Number(typed) === answer;
  }

  generate();
  return { generate, verify };
}

function initLoginPage() {
  const form = $('#login-form');
  if (!form) return;

  const email = $('#login-email');
  const password = $('#login-password');
  const remember = $('#remember-me');
  const captchaInput = $('#captcha-answer');
  const submitButton = $('#login-submit');
  const resultBox = $('#login-result');
  const captcha = createCaptcha($('#captcha-question'), captchaInput);

  // Already logged in? Go straight to the dashboard.
  if (getSession()) {
    window.location.replace('dashboard.html');
    return;
  }

  // Restore "Remember me" (email only – never the password).
  const savedEmail = readJSON(localStorage, STORAGE.rememberEmail);
  if (savedEmail) {
    email.value = savedEmail;
    remember.checked = true;
  }

  const requirePassword = validators.required('Password');
  const captchaValidator = () => (captchaInput.value.trim() ? '' : 'Please solve the CAPTCHA.');

  liveValidate(email, validators.email);
  liveValidate(password, requirePassword);

  $('#captcha-refresh').addEventListener('click', () => {
    captcha.generate();
    setFieldError(captchaInput, '');
    captchaInput.focus();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert(resultBox);

    const results = [
      checkField(email, validators.email),
      checkField(password, requirePassword),
      checkField(captchaInput, captchaValidator)
    ];
    if (!allValid(results)) { firstInvalid(form); return; }

    if (!captcha.verify()) {
      setFieldError(captchaInput, 'Incorrect CAPTCHA answer. Please try the new challenge.');
      captcha.generate();
      captchaInput.focus();
      return;
    }

    setBusy(submitButton, true, 'Checking…');
    try {
      const user = await demoAuthenticate(email.value, password.value);
      if (remember.checked) writeJSON(localStorage, STORAGE.rememberEmail, user.email);
      else removeKey(localStorage, STORAGE.rememberEmail);

      startSession(user.email);
      showAlert(resultBox, 'success', 'Demo login successful. Redirecting to your dashboard…');
      const next = safeNextPage(new URLSearchParams(window.location.search).get('next'));
      await delay(700);
      window.location.href = next || 'dashboard.html';
    } catch (error) {
      showAlert(resultBox, 'error', error.message);
      password.value = '';
      captcha.generate();
      setBusy(submitButton, false);
    }
  });

  initForgotPassword();
}

// Forgot-password panel on the login page (simulated – no email is sent).
function initForgotPassword() {
  const loginForm = $('#login-form');
  const panel = $('#forgot-panel');
  const form = $('#forgot-form');
  const email = $('#forgot-email');
  const resultBox = $('#forgot-result');
  const button = $('#forgot-submit');
  if (!panel || !form) return;

  const show = (forgot) => {
    loginForm.hidden = forgot;
    panel.hidden = !forgot;
    (forgot ? email : $('#login-email')).focus();
  };

  $('#forgot-link').addEventListener('click', () => show(true));
  $('#forgot-back').addEventListener('click', () => show(false));
  liveValidate(email, validators.email);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert(resultBox);
    if (!checkField(email, validators.email)) { email.focus(); return; }

    setBusy(button, true, 'Please wait…');
    await delay(700); // simulated request
    showAlert(resultBox, 'info',
      `Demo only: no email was sent. In a real system, a password-reset link would be emailed to ${email.value.trim()}.`);
    setBusy(button, false);
  });
}


/* --------------------------------------------------------------------------
   11. Page: Sign-up
   -------------------------------------------------------------------------- */
function passwordStrength(value) {
  if (!value) return { score: 0, label: '' };
  let score = 0;
  if (value.length >= 8) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value)) score++;
  return { score, label: ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'][score] };
}

function initSignupPage() {
  const form = $('#signup-form');
  if (!form) return;

  const first = $('#signup-first');
  const last = $('#signup-last');
  const email = $('#signup-email');
  const password = $('#signup-password');
  const confirm = $('#signup-confirm');
  const terms = $('#signup-terms');
  const button = $('#signup-submit');
  const resultBox = $('#signup-result');
  const meter = $('#strength-bar');
  const meterText = $('#strength-text');

  const firstRule = validators.name('First name');
  const lastRule = validators.name('Last name');
  const confirmRule = (value) => {
    if (!value) return 'Please confirm your password.';
    return value === password.value ? '' : 'Passwords do not match.';
  };
  const termsRule = () => (terms.checked ? '' : 'You must accept the terms to continue.');

  liveValidate(first, firstRule);
  liveValidate(last, lastRule);
  liveValidate(email, validators.email);
  liveValidate(password, validators.newPassword);
  liveValidate(confirm, confirmRule);
  terms.addEventListener('change', () => checkField(terms, termsRule));

  password.addEventListener('input', () => {
    const { score, label } = passwordStrength(password.value);
    meter.dataset.level = String(score);
    meterText.textContent = label ? `Password strength: ${label}` : '';
    if (confirm.value) checkField(confirm, confirmRule); // keep the match check up to date
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert(resultBox);

    const results = [
      checkField(first, firstRule),
      checkField(last, lastRule),
      checkField(email, validators.email),
      checkField(password, validators.newPassword),
      checkField(confirm, confirmRule),
      checkField(terms, termsRule)
    ];
    if (!allValid(results)) { firstInvalid(form); return; }

    setBusy(button, true, 'Creating account…');
    await delay(700); // simulated request – nothing is sent anywhere

    // Only non-sensitive details are kept (never the password).
    writeJSON(localStorage, STORAGE.profile, {
      ...DEFAULT_PROFILE,
      firstName: first.value.trim(),
      lastName: last.value.trim(),
      email: email.value.trim()
    });
    setFlash('success',
      'Demo registration complete. No real account was created. Sign in with the demo credentials below.');
    window.location.href = 'login.html';
  });
}


/* --------------------------------------------------------------------------
   12. Page: Contact
   -------------------------------------------------------------------------- */
function initContactPage() {
  const form = $('#contact-form');
  if (!form) return;

  const name = $('#contact-name');
  const email = $('#contact-email');
  const subject = $('#contact-subject');
  const message = $('#contact-message');
  const button = $('#contact-submit');
  const resultBox = $('#contact-result');

  const nameRule = validators.name('Name');
  const subjectRule = validators.minLength('Subject', 3);
  const messageRule = validators.minLength('Message', 10);

  liveValidate(name, nameRule);
  liveValidate(email, validators.email);
  liveValidate(subject, subjectRule);
  liveValidate(message, messageRule);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideAlert(resultBox);

    const results = [
      checkField(name, nameRule),
      checkField(email, validators.email),
      checkField(subject, subjectRule),
      checkField(message, messageRule)
    ];
    if (!allValid(results)) { firstInvalid(form); return; }

    setBusy(button, true, 'Checking…');
    await delay(600); // simulated request
    showAlert(resultBox, 'success',
      `Thank you, ${name.value.trim()}! Your message passed validation. ` +
      'This is a frontend demo, so it was NOT sent or stored anywhere.');
    form.reset();
    $$('.form-control', form).forEach((field) => setFieldError(field, ''));
    setBusy(button, false);
  });
}


/* --------------------------------------------------------------------------
   13. Page: Dashboard
   -------------------------------------------------------------------------- */
async function initDashboardPage() {
  if (!guardPage()) return;

  const list = $('#progress-list');
  const activityBody = $('#activity-body');
  const notice = $('#dash-alert');
  const profile = getProfile();
  $('#welcome').textContent = `Welcome back, ${profile.firstName}! 👋`;

  let courses;
  async function load() {
    showState(list, 'loading', 'Loading your courses…');
    try {
      courses = await loadCourses();
      render();
    } catch (error) {
      console.error(error);
      showState(list, 'error', 'We could not load your courses.', `${error.message} ${LOAD_ERROR_HELP}`,
        '<button type="button" class="btn btn-primary" id="retry-load">Try again</button>');
      $('#retry-load').addEventListener('click', load);
    }
  }

  const percent = (item, course) => Math.round((item.completed / course.totalLessons) * 100);

  function render() {
    // map() joins each enrolment with its course; filter() drops unknown ids.
    const rows = getEnrollments()
      .map((item) => ({ item, course: courses.find((c) => c.id === item.courseId) }))
      .filter((row) => row.course);

    // Summary cards
    const overall = rows.length
      ? Math.round(rows.reduce((sum, r) => sum + percent(r.item, r.course), 0) / rows.length)
      : 0;
    const hours = rows.reduce((sum, r) => sum + (r.item.completed / r.course.totalLessons) * r.course.hours, 0);
    $('#stat-enrolled').textContent = String(rows.length).padStart(2, '0');
    $('#stat-progress').textContent = `${overall}%`;
    $('#stat-hours').textContent = `${hours.toFixed(1)}h`;

    // Course progress list (or empty state)
    if (rows.length === 0) {
      showState(list, 'empty', 'You are not enrolled in any courses yet.',
        'Pick a course to start learning.',
        '<a class="btn btn-primary" href="courses.html">Browse courses</a>');
    } else {
      list.innerHTML = rows.map(({ item, course }) => {
        const pct = percent(item, course);
        const done = item.completed >= course.totalLessons;
        return `
          <div class="progress-row" data-course="${course.id}">
            <div class="progress-title"><span>${course.title}</span><span>${pct}%</span></div>
            <div class="progress" role="progressbar" aria-label="${course.title} progress"
                 aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
              <div class="progress-bar" style="width:${pct}%"></div>
            </div>
            <small>${item.completed} of ${course.totalLessons} lessons completed</small>
            <div class="row-actions">
              ${done
                ? '<span class="pill">Course completed 🎉</span>'
                : '<button class="btn btn-primary btn-sm" type="button" data-act="continue">Complete next lesson</button>'}
              <a class="btn btn-outline btn-sm" href="course-details.html?id=${course.id}">View course</a>
              <button class="btn btn-outline btn-sm" type="button" data-act="remove">Remove</button>
            </div>
          </div>`;
      }).join('');
    }

    // Recent activity table
    const log = getActivity();
    activityBody.innerHTML = log.length
      ? log.map((entry) => `
          <tr>
            <td>${entry.text}</td>
            <td>${formatDate(entry.date)}</td>
            <td><span class="pill ${entry.status === 'Completed' ? '' : 'pill-progress'}">${entry.status}</span></td>
          </tr>`).join('')
      : '<tr><td colspan="3">No activity yet.</td></tr>';
  }

  // Buttons inside the progress list (event delegation)
  list.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-act]');
    if (!button) return;
    const id = button.closest('.progress-row').dataset.course;
    const course = courses.find((c) => c.id === id);
    const enrollments = getEnrollments();
    const item = enrollments.find((e) => e.courseId === id);
    if (!item || !course) return;

    if (button.dataset.act === 'continue' && item.completed < course.totalLessons) {
      item.completed += 1;
      writeJSON(localStorage, STORAGE.enrollments, enrollments);
      const finished = item.completed === course.totalLessons;
      addActivity(
        finished ? `Finished course: ${course.title}` : `Completed: ${course.title} lesson ${item.completed}`,
        'Completed'
      );
      showAlert(notice, 'success', finished
        ? `Congratulations! You finished "${course.title}" (demo progress).`
        : `Lesson ${item.completed} of "${course.title}" marked complete (demo progress).`);
    }

    if (button.dataset.act === 'remove') {
      writeJSON(localStorage, STORAGE.enrollments, enrollments.filter((e) => e.courseId !== id));
      addActivity(`Removed: ${course.title}`, 'In Progress');
      showAlert(notice, 'info', `"${course.title}" was removed from your demo dashboard.`);
    }
    render();
  });

  $('#reset-demo').addEventListener('click', () => {
    removeKey(localStorage, STORAGE.enrollments);
    removeKey(localStorage, STORAGE.activity);
    showAlert(notice, 'info', 'Demo data has been reset to the starting values.');
    render();
  });

  load();
}


/* --------------------------------------------------------------------------
   14. Page: Profile
   -------------------------------------------------------------------------- */
function initProfilePage() {
  if (!guardPage()) return;

  const form = $('#profile-form');
  const first = $('#profile-first');
  const last = $('#profile-last');
  const email = $('#profile-email');
  const goal = $('#profile-goal');
  const resultBox = $('#profile-result');
  if (!form) return;

  const profile = getProfile();
  first.value = profile.firstName;
  last.value = profile.lastName;
  email.value = profile.email;
  goal.value = profile.goal;
  if (!goal.value) goal.selectedIndex = 0; // saved goal no longer in the list

  const firstRule = validators.name('First name');
  const lastRule = validators.name('Last name');
  liveValidate(first, firstRule);
  liveValidate(last, lastRule);
  liveValidate(email, validators.email);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    hideAlert(resultBox);

    const results = [
      checkField(first, firstRule),
      checkField(last, lastRule),
      checkField(email, validators.email)
    ];
    if (!allValid(results)) { firstInvalid(form); return; }

    const saved = writeJSON(localStorage, STORAGE.profile, {
      firstName: first.value.trim(),
      lastName: last.value.trim(),
      email: email.value.trim(),
      goal: goal.value
    });
    if (saved) {
      fillUserChip();
      showAlert(resultBox, 'success', 'Profile updated. (Demo: saved in this browser only, not on a server.)');
    } else {
      showAlert(resultBox, 'error', 'Your browser blocked local storage, so the profile could not be saved.');
    }
  });
}


/* --------------------------------------------------------------------------
   15. Start-up
   Shared features run on every page; page-specific code runs only on the
   page named in <body data-page="...">, so missing elements never cause errors.
   -------------------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  renderNavAuth();
  showFlash();
  initPasswordToggles();
  initLogoutButtons();

  const pageInit = {
    courses: initCoursesPage,
    'course-details': initCourseDetails,
    login: initLoginPage,
    signup: initSignupPage,
    contact: initContactPage,
    dashboard: initDashboardPage,
    profile: initProfilePage
  };
  const init = pageInit[document.body.dataset.page];
  if (init) init();
});
