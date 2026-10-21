(function () {
  const STORAGE_KEY = 'lumira-theme';
  const stored = localStorage.getItem(STORAGE_KEY) || 'system';
  applyThemeAttributes(stored);
})();

function isAdminPage() {
  if (location.pathname.includes('/admin')) return true;
  return !!(document.body && document.body.classList.contains('admin-body'));
}

function getBootstrapTheme(mode) {
  return mode === 'system' ? 'auto' : mode;
}

function applyThemeAttributes(mode) {
  const root = document.documentElement;
  root.setAttribute('data-theme', mode);
  if (isAdminPage()) {
    root.setAttribute('data-bs-theme', getBootstrapTheme(mode));
  } else {
    root.removeAttribute('data-bs-theme');
  }
}

function getStoredTheme() {
  return localStorage.getItem('lumira-theme') || 'system';
}

function setTheme(mode) {
  const allowed = ['light', 'dark', 'system'];
  const theme = allowed.includes(mode) ? mode : 'system';
  localStorage.setItem('lumira-theme', theme);
  applyThemeAttributes(theme);
  updateThemeToggleUI(theme);
}

function getResolvedTheme() {
  const mode = getStoredTheme();
  if (mode === 'dark') return 'dark';
  if (mode === 'light') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

let systemListenerBound = false;

function initSystemThemeListener() {
  if (systemListenerBound) return;
  systemListenerBound = true;
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (getStoredTheme() === 'system') {
      applyThemeAttributes('system');
    }
  });
}

function bindThemeOptions(container) {
  container.querySelectorAll('[data-theme-option]').forEach((btn) => {
    btn.addEventListener('click', () => setTheme(btn.dataset.themeOption));
  });
  updateThemeToggleUI(getStoredTheme());
  initSystemThemeListener();
}
function updateThemeToggleUI(mode) {
  document.querySelectorAll('[data-theme-option]').forEach((btn) => {
    const active = btn.dataset.themeOption === mode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const icon = document.getElementById('themeToggleIcon');
  if (!icon) return;

  const icons = {
    light: 'bi-sun-fill',
    dark: 'bi-moon-stars-fill',
    system: 'bi-circle-half'
  };
  icon.className = `bi ${icons[mode] || icons.system}`;
}

function initThemeToggle() {
  if (document.getElementById('themeToggleWrap') || document.getElementById('themeToggleAdmin')) return;

  if (document.querySelector('.admin-layout') || document.querySelector('.admin-login-page')) {
    initAdminThemeToggle();
    return;
  }

  const navList = document.querySelector('.navbar .navbar-nav');
  if (!navList) return;

  const item = document.createElement('li');
  item.className = 'nav-item dropdown theme-toggle-wrap ms-lg-2';
  item.id = 'themeToggleWrap';
  item.innerHTML = `
    <button class="btn btn-theme-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Thema wijzigen" id="themeToggleBtn">
      <i class="bi bi-circle-half" id="themeToggleIcon"></i>
    </button>
    <ul class="dropdown-menu dropdown-menu-end theme-dropdown-menu shadow-sm">
      <li><button type="button" class="dropdown-item theme-dropdown-item" data-theme-option="system"><i class="bi bi-circle-half me-2"></i>Systeem</button></li>
      <li><button type="button" class="dropdown-item theme-dropdown-item" data-theme-option="light"><i class="bi bi-sun-fill me-2"></i>Licht</button></li>
      <li><button type="button" class="dropdown-item theme-dropdown-item" data-theme-option="dark"><i class="bi bi-moon-stars-fill me-2"></i>Donker</button></li>
    </ul>`;

  const ctaItem = navList.querySelector('.nav-item .btn-accent')?.closest('.nav-item');
  if (ctaItem) {
    navList.insertBefore(item, ctaItem);
  } else {
    navList.appendChild(item);
  }

  bindThemeOptions(item);
}

function initAdminThemeToggle() {
  const header = document.querySelector('.admin-header');
  const loginCard = document.querySelector('.admin-login-card .text-center');
  const anchor = header || loginCard;
  if (!anchor) return;

  const wrap = document.createElement('div');
  wrap.className = 'dropdown theme-toggle-wrap';
  wrap.id = 'themeToggleAdmin';
  wrap.innerHTML = `
    <button class="btn btn-theme-toggle" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Thema wijzigen">
      <i class="bi bi-circle-half" id="themeToggleIcon"></i>
    </button>
    <ul class="dropdown-menu dropdown-menu-end theme-dropdown-menu shadow-sm">
      <li><button type="button" class="dropdown-item theme-dropdown-item" data-theme-option="system"><i class="bi bi-circle-half me-2"></i>Systeem</button></li>
      <li><button type="button" class="dropdown-item theme-dropdown-item" data-theme-option="light"><i class="bi bi-sun-fill me-2"></i>Licht</button></li>
      <li><button type="button" class="dropdown-item theme-dropdown-item" data-theme-option="dark"><i class="bi bi-moon-stars-fill me-2"></i>Donker</button></li>
    </ul>`;

  if (header) {
    header.appendChild(wrap);
  } else {
    wrap.classList.add('d-flex', 'justify-content-center', 'mt-3');
    loginCard.insertAdjacentElement('afterend', wrap);
  }

  bindThemeOptions(wrap);
}

document.addEventListener('DOMContentLoaded', initThemeToggle);
