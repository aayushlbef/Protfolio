/**
 * main.js
 * Windows 11 Desktop Portfolio Controller
 */

import { portfolioData } from './portfolio-data.js';
import { initCertViewer, resetCertFolders, navigateCertFolder, getCurrentCertFolder } from './cert-viewer.js';
import { initCursorSwarm } from './cursor-swarm.js';

let swarmController = null;

/* ==========================================================================
   SVG TEMPLATES
   ========================================================================== */

const FOLDER_SVG = `<svg viewBox="0 0 48 48" fill="none"><path d="M6 12c0-2.2 1.8-4 4-4h8l4 4h16c2.2 0 4 1.8 4 4v20c0 2.2-1.8 4-4 4H10c-2.2 0-4-1.8-4-4V12z" fill="url(#fg)"/><defs><linearGradient id="fg" x1="6" y1="8" x2="42" y2="40"><stop stop-color="#FFD54F"/><stop offset="1" stop-color="#FFB300"/></linearGradient></defs></svg>`;

const FILE_SVG = `<svg viewBox="0 0 48 48" fill="none"><path d="M12 4h16l12 12v24c0 2.2-1.8 4-4 4H12c-2.2 0-4-1.8-4-4V8c0-2.2 1.8-4 4-4z" fill="#E8EAED"/><path d="M28 4v8c0 2.2 1.8 4 4 4h8" fill="#BDBDBD"/><rect x="14" y="28" width="20" height="10" rx="2" fill="#D32F2F"/><text x="24" y="36" text-anchor="middle" fill="white" font-size="7" font-weight="bold" font-family="sans-serif">PDF</text></svg>`;

const PIN_FOLDER_SVG = `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M2 4.5C2 3.67 2.67 3 3.5 3H6.5L8 4.5H14.5C15.33 4.5 16 5.17 16 6V13.5C16 14.33 15.33 15 14.5 15H3.5C2.67 15 2 14.33 2 13.5V4.5Z" fill="#FFB300"/></svg>`;

/* ==========================================================================
   1. RENDER DESKTOP ICONS
   ========================================================================== */

export function renderDesktopIcons() {
  const desktopGrid = document.getElementById('desktopGrid');
  if (!desktopGrid) return;

  desktopGrid.innerHTML = portfolioData.desktopFolders.map(folder => {
    const svg = folder.iconType === 'file' ? FILE_SVG : FOLDER_SVG;
    return `
      <button class="desktop-icon" data-section="${folder.id}" title="${folder.label}">
        <div class="desktop-icon-img">${svg}</div>
        <span class="desktop-icon-label">${folder.label}</span>
      </button>
    `;
  }).join('');
}

/* ==========================================================================
   2. RENDER TASKBAR PINS
   ========================================================================== */

export function renderTaskbarPins() {
  const taskbarPins = document.getElementById('taskbarPins');
  if (!taskbarPins) return;

  const sections = portfolioData.desktopFolders.filter(folder => folder.id !== 'resume');
  taskbarPins.innerHTML = sections.map(folder => `
    <button class="tb-pin" data-section="${folder.id}" title="${folder.label}" aria-label="${folder.label}">
      ${PIN_FOLDER_SVG}
    </button>
  `).join('');
}

/* ==========================================================================
   3. TASKBAR CLOCK
   ========================================================================== */

const BS_MONTHS_BY_YEAR = {
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 30, 30],
  2085: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
};

function formatBSDate(date) {
  // Anchor: 2024-04-13 AD === 2081-01-01 BS
  const anchorUTC = Date.UTC(2024, 3, 13);
  const currentUTC = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  let remainingDays = Math.floor((currentUTC - anchorUTC) / 86400000);

  if (remainingDays < 0) return '2083 / 08 / 10';

  let bsYear = 2081;
  while (BS_MONTHS_BY_YEAR[bsYear]) {
    const months = BS_MONTHS_BY_YEAR[bsYear];
    const yearDays = months.reduce((sum, d) => sum + d, 0);
    if (remainingDays < yearDays) {
      let bsMonth = 1;
      for (const daysInMonth of months) {
        if (remainingDays < daysInMonth) {
          const bsDay = remainingDays + 1;
          return `${bsYear} / ${String(bsMonth).padStart(2, '0')} / ${String(bsDay).padStart(2, '0')}`;
        }
        remainingDays -= daysInMonth;
        bsMonth++;
      }
    }
    remainingDays -= yearDays;
    bsYear++;
  }

  return '2083 / 08 / 10';
}

export function startClock() {
  const tbClock = document.getElementById('tbClock');
  const nepaliDayEl = document.getElementById('tbNepaliDay');
  const nepaliDateEl = document.getElementById('tbNepaliDate');
  if (!tbClock && !nepaliDayEl && !nepaliDateEl) return;

  const timeEl = tbClock ? tbClock.querySelector('.clock-time') : null;
  const dateEl = tbClock ? tbClock.querySelector('.clock-date') : null;
  let lastMinuteKey = '';

  function update() {
    const now = new Date();
    const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
    if (minuteKey === lastMinuteKey) return;
    lastMinuteKey = minuteKey;

    // Format: h:mm AM/PM
    let hours = now.getHours();
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours ? hours : 12;
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const timeStr = `${hours}:${minutes} ${ampm}`;

    // Format: M/DD/YYYY
    const month = now.getMonth() + 1;
    const day = String(now.getDate()).padStart(2, '0');
    const year = now.getFullYear();
    const dateStr = `${month}/${day}/${year}`;

    if (timeEl) timeEl.textContent = timeStr;
    if (dateEl) dateEl.textContent = dateStr;
    if (nepaliDayEl) nepaliDayEl.textContent = now.toLocaleDateString('en-US', { weekday: 'short' });
    if (nepaliDateEl) nepaliDateEl.textContent = formatBSDate(now);
  }

  update();
  return setInterval(update, 1000);
}

/* ==========================================================================
   4. OPEN SECTION
   ========================================================================== */

export function openSection(sectionId) {
  if (!sectionId) return;

  const targetPin = document.querySelector(`.tb-pin[data-section="${sectionId}"]`);
  const wasMinimized = targetPin?.getAttribute('data-minimized') === 'true';

  document.body.classList.remove('view-desktop');
  document.body.classList.add('view-section');
  document.body.setAttribute('data-active-section', sectionId);

  // Update .tb-pin active states
  const pins = document.querySelectorAll('.tb-pin');
  pins.forEach(pin => {
    if (pin.getAttribute('data-section') === sectionId) {
      pin.setAttribute('data-active', 'true');
      pin.removeAttribute('data-minimized');
    } else {
      pin.removeAttribute('data-active');
    }
  });

  if (sectionId === 'certificates' && !wasMinimized) {
    resetCertFolders();
  }

  // Reset scroll position on active section body
  const sectionPanel = document.getElementById(`section-${sectionId}`);
  if (sectionPanel) {
    const sectionBody = sectionPanel.querySelector('.section-body');
    if (sectionBody) sectionBody.scrollTop = 0;
  }

  // Trigger collaborative cursor swarm build for newly opened section
  if (swarmController) {
    swarmController.triggerSectionBuild(sectionId);
  }
}

/* ==========================================================================
   5. CLOSE SECTION
   ========================================================================== */

export function minimizeSection() {
  const activeSection = document.body.getAttribute('data-active-section');
  document.body.classList.remove('view-section');
  document.body.classList.add('view-desktop');
  document.body.removeAttribute('data-active-section');

  const pins = document.querySelectorAll('.tb-pin');
  pins.forEach(pin => {
    pin.removeAttribute('data-active');
    if (activeSection && pin.getAttribute('data-section') === activeSection) {
      pin.setAttribute('data-minimized', 'true');
    }
  });
}

export function closeSection() {
  const activeSection = document.body.getAttribute('data-active-section');
  document.body.classList.remove('view-section');
  document.body.classList.add('view-desktop');
  document.body.removeAttribute('data-active-section');
  resetCertFolders();

  const pins = document.querySelectorAll('.tb-pin');
  pins.forEach(pin => {
    pin.removeAttribute('data-active');
    if (activeSection && pin.getAttribute('data-section') === activeSection) {
      pin.removeAttribute('data-minimized');
    }
  });
}

/* ==========================================================================
   6. BIND NAVIGATION
   ========================================================================== */

export function bindNavigation() {
  const desktopGrid = document.getElementById('desktopGrid');
  const desktop = document.getElementById('desktop');

  function activateDesktopItem(btn) {
    const sectionId = btn.getAttribute('data-section');
    if (sectionId === 'resume') {
      const link = document.createElement('a');
      link.href = './Aayush Resume.pdf';
      link.download = 'Aayush Resume.pdf';
      link.target = '_blank';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else if (sectionId) {
      openSection(sectionId);
    }
  }

  function selectDesktopItem(btn) {
    document.querySelectorAll('.desktop-icon.is-selected').forEach(el => {
      el.classList.remove('is-selected');
    });
    if (btn) btn.classList.add('is-selected');
  }

  if (desktopGrid) {
    let lastPointerType = 'mouse';
    desktopGrid.addEventListener('pointerdown', (e) => {
      lastPointerType = e.pointerType || 'mouse';
    });

    // Single-click selects on mouse; opens directly on touch devices
    desktopGrid.addEventListener('click', (e) => {
      const btn = e.target.closest('.desktop-icon');
      if (!btn) return;
      selectDesktopItem(btn);
      if (lastPointerType === 'touch') {
        activateDesktopItem(btn);
      }
    });

    // Double-click opens folder or downloads file
    desktopGrid.addEventListener('dblclick', (e) => {
      const btn = e.target.closest('.desktop-icon');
      if (!btn) return;
      selectDesktopItem(btn);
      activateDesktopItem(btn);
    });

    // Enter key opens selected/focused icon
    desktopGrid.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const btn = e.target.closest('.desktop-icon');
        if (btn) activateDesktopItem(btn);
      }
    });
  }

  // Clicking empty desktop background clears selection
  if (desktop) {
    desktop.addEventListener('click', (e) => {
      if (!e.target.closest('.desktop-icon')) {
        selectDesktopItem(null);
      }
    });
  }

  // Section back/close and minimize buttons
  document.querySelectorAll('.section-back, [data-action="close-section"]').forEach(btn => {
    btn.addEventListener('click', () => {
      closeSection();
    });
  });

  document.querySelectorAll('[data-action="minimize-section"]').forEach(btn => {
    btn.addEventListener('click', () => {
      minimizeSection();
    });
  });

  // Taskbar pins: click to open section
  const taskbarPins = document.getElementById('taskbarPins');
  if (taskbarPins) {
    taskbarPins.addEventListener('click', (e) => {
      const btn = e.target.closest('.tb-pin');
      if (!btn) return;

      const sectionId = btn.getAttribute('data-section');
      if (sectionId) {
        openSection(sectionId);
      }
    });
  }

  // Escape key: close active section
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeSection();
    }
  });
}

function initExplorerChrome() {
  const CERT_LABELS = {
    academics: 'Academics',
    ble: 'BLE',
    see: 'SEE',
    slc: 'SLC',
  };

  let certHistory = ['root'];
  let certHistoryIdx = 0;
  let suppressHistoryPush = false;

  const chevronSvg = `<svg class="explorer-chevron" width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M6 3.5L10.5 8L6 12.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const pcSvg = `<svg class="explorer-pc-icon" width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="10.5" rx="1.5" stroke="currentColor" stroke-width="1.3"/><path d="M7 16.5H13M10 14V16.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`;

  const panels = document.querySelectorAll('.section-panel');
  const certAddressUpdateFns = [];

  panels.forEach((panel) => {
    const chrome = panel.querySelector('.section-chrome');
    if (!chrome) return;

    const sectionId = panel.getAttribute('data-section') || '';
    const titleEl = chrome.querySelector('.section-title');
    const sectionTitle = titleEl ? titleEl.textContent.trim() : sectionId;

    chrome.innerHTML = `
      <div class="explorer-nav">
        <button type="button" class="explorer-nav-btn" data-explorer="back" title="Back" aria-label="Back">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M13 8H3.5M7.5 4L3.5 8L7.5 12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <button type="button" class="explorer-nav-btn" data-explorer="forward" title="Forward" aria-label="Forward" disabled>
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3 8H12.5M8.5 4L12.5 8L8.5 12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <button type="button" class="explorer-nav-btn" data-explorer="up" title="Up" aria-label="Up">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M8 13V3.5M4 7.5L8 3.5L12 7.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <button type="button" class="explorer-nav-btn" data-explorer="refresh" title="Refresh" aria-label="Refresh">
          <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M13.2 8A5.2 5.2 0 1 1 11.7 4.3M13.2 2.8V5.4H10.6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </div>

      <div class="explorer-address-bar" aria-label="Address bar">
        <button type="button" class="explorer-crumb explorer-crumb-pc" data-explorer-crumb="desktop" title="This PC">
          ${pcSvg}
          ${chevronSvg}
          <span>This PC</span>
        </button>
        <div class="explorer-crumbs-trail"></div>
      </div>

      <div class="explorer-win-controls">
        <button type="button" class="explorer-win-btn" data-action="minimize-section" title="Minimize" aria-label="Minimize">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M2 6H10" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
          </svg>
        </button>
        <button type="button" class="explorer-win-btn" data-explorer="maximize" title="Restore Down / Maximize" aria-label="Restore Down or Maximize">
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <rect x="2" y="2" width="8" height="8" rx="1" stroke="currentColor" stroke-width="1.2"/>
          </svg>
        </button>
        <button type="button" class="explorer-win-btn explorer-win-close" data-action="close-section" title="Close" aria-label="Close">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
          </svg>
        </button>
      </div>
    `;

    const backBtn = chrome.querySelector('[data-explorer="back"]');
    const forwardBtn = chrome.querySelector('[data-explorer="forward"]');
    const upBtn = chrome.querySelector('[data-explorer="up"]');
    const refreshBtn = chrome.querySelector('[data-explorer="refresh"]');
    const maxBtn = chrome.querySelector('[data-explorer="maximize"]');
    const pcBtn = chrome.querySelector('[data-explorer-crumb="desktop"]');
    const trailEl = chrome.querySelector('.explorer-crumbs-trail');

    function renderTrail(certFolder = 'root') {
      if (!trailEl) return;

      const parts = [chevronSvg];
      if (sectionId === 'certificates' && certFolder !== 'root') {
        parts.push(
          `<button type="button" class="explorer-crumb" data-cert-crumb="root">${sectionTitle}</button>`,
          chevronSvg
        );
        if (certFolder === 'academics') {
          parts.push(`<span class="explorer-crumb is-current">Academics</span>`);
        } else {
          parts.push(
            `<button type="button" class="explorer-crumb" data-cert-crumb="academics">Academics</button>`,
            chevronSvg,
            `<span class="explorer-crumb is-current">${CERT_LABELS[certFolder] || certFolder}</span>`
          );
        }
      } else {
        parts.push(`<span class="explorer-crumb is-current">${sectionTitle}</span>`);
      }

      trailEl.innerHTML = parts.join('');
      trailEl.querySelectorAll('[data-cert-crumb]').forEach((btn) => {
        btn.addEventListener('click', () => {
          navigateCertFolder(btn.getAttribute('data-cert-crumb'));
        });
      });

      if (sectionId === 'certificates') {
        backBtn.disabled = false;
        forwardBtn.disabled = certHistoryIdx >= certHistory.length - 1;
      } else {
        backBtn.disabled = false;
        forwardBtn.disabled = true;
      }
    }

    renderTrail('root');
    if (sectionId === 'certificates') {
      certAddressUpdateFns.push(renderTrail);
    }

    pcBtn.addEventListener('click', closeSection);

    backBtn.addEventListener('click', () => {
      if (sectionId === 'certificates' && certHistoryIdx > 0) {
        certHistoryIdx -= 1;
        suppressHistoryPush = true;
        navigateCertFolder(certHistory[certHistoryIdx]);
        suppressHistoryPush = false;
        renderTrail(getCurrentCertFolder());
      } else {
        closeSection();
      }
    });

    forwardBtn.addEventListener('click', () => {
      if (sectionId === 'certificates' && certHistoryIdx < certHistory.length - 1) {
        certHistoryIdx += 1;
        suppressHistoryPush = true;
        navigateCertFolder(certHistory[certHistoryIdx]);
        suppressHistoryPush = false;
        renderTrail(getCurrentCertFolder());
      }
    });

    upBtn.addEventListener('click', () => {
      if (sectionId === 'certificates') {
        const cur = getCurrentCertFolder();
        if (cur === 'ble' || cur === 'see' || cur === 'slc') {
          navigateCertFolder('academics');
        } else if (cur === 'academics') {
          navigateCertFolder('root');
        } else {
          closeSection();
        }
      } else {
        closeSection();
      }
    });

    refreshBtn.addEventListener('click', () => {
      refreshBtn.classList.remove('is-spinning');
      requestAnimationFrame(() => refreshBtn.classList.add('is-spinning'));
      const body = panel.querySelector('.section-body');
      if (body) body.scrollTop = 0;
      if (sectionId === 'certificates') {
        suppressHistoryPush = true;
        navigateCertFolder(getCurrentCertFolder());
        suppressHistoryPush = false;
      }
    });

    maxBtn.addEventListener('click', () => {
      panel.classList.toggle('is-windowed');
    });
  });

  document.addEventListener('cert-folder-change', (e) => {
    const folder = e.detail?.folder || 'root';
    if (!suppressHistoryPush) {
      if (folder === 'root' && certHistory[certHistoryIdx] === 'root') {
        certHistory = ['root'];
        certHistoryIdx = 0;
      } else if (certHistory[certHistoryIdx] !== folder) {
        certHistory = certHistory.slice(0, certHistoryIdx + 1);
        certHistory.push(folder);
        certHistoryIdx = certHistory.length - 1;
      }
    }
    certAddressUpdateFns.forEach((fn) => fn(folder));
  });
}

/* ==========================================================================
   7. CUSTOM CURSOR DOT
   ========================================================================== */

export function initCursorDot() {
  const cursorDot = document.getElementById('cursorDot');
  if (!cursorDot) return;

  const hoverSelector = 'a, button, .desktop-icon, .cert-card, .tb-btn, .tb-pin, .tray-icon, input, textarea, select, [role="button"]';

  window.addEventListener('mousemove', (e) => {
    cursorDot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    if (cursorDot.style.opacity !== '1') {
      cursorDot.style.opacity = '1';
    }
  }, { passive: true });

  window.addEventListener('mouseover', (e) => {
    const isHovering = Boolean(e.target.closest(hoverSelector));
    cursorDot.classList.toggle('hovering', isHovering);
  });

  window.addEventListener('message', (e) => {
    if (e.data?.type === 'cert-cursor-hide') {
      cursorDot.style.opacity = '0';
    }
  });

  document.addEventListener('mouseleave', () => {
    cursorDot.style.opacity = '0';
  });

  document.addEventListener('mouseenter', () => {
    cursorDot.style.opacity = '1';
  });
}

/* ==========================================================================
   8. REVEAL ANIMATIONS
   ========================================================================== */

export function initRevealAnimations() {
  // Add reveal-up class to key card containers if not already present
  const contentCards = document.querySelectorAll(
    '.project-card, .cert-card, .skill-group, .timeline-item, .contact-card'
  );
  contentCards.forEach(el => el.classList.add('reveal-up'));

  const revealElements = document.querySelectorAll('.reveal-up');
  if (!revealElements.length) return;

  const observer = new IntersectionObserver((entries, obs) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        obs.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.1,
    rootMargin: '0px 0px -40px 0px'
  });

  revealElements.forEach(el => observer.observe(el));
}

/* ==========================================================================
   8b. WALLPAPER LIVE TYPING ANIMATION
   ========================================================================== */

export function initWallpaperTyping() {
  const introRoot = document.querySelector('.desktop-wallpaper-intro');
  if (!introRoot) return () => {};

  const leftEls = Array.from(introRoot.querySelectorAll('.wallpaper-intro-left [data-type-text]'));
  const rightEls = Array.from(introRoot.querySelectorAll('.wallpaper-intro-right [data-type-text]'));
  const groups = [leftEls, rightEls].filter(group => group.length > 0);
  if (!groups.length) return () => {};

  // Keep text hidden until the cursor swarm finishes building the site
  groups.flat().forEach(el => {
    el.textContent = '';
    el.classList.remove('is-typing');
  });

  const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
  let hasStarted = false;

  async function typeGroup(els) {
    for (const el of els) {
      const fullText = el.dataset.typeText || '';
      el.classList.add('is-typing');
      for (let i = 1; i <= fullText.length; i++) {
        el.textContent = fullText.slice(0, i);
        await sleep(75);
      }
      el.classList.remove('is-typing');
      await sleep(160);
    }
  }

  return async function startWallpaperTyping() {
    if (hasStarted) return;
    hasStarted = true;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      groups.flat().forEach(el => {
        el.textContent = el.dataset.typeText || '';
      });
      return;
    }

    await sleep(150);
    if (leftEls.length) {
      await typeGroup(leftEls);
    }
    if (rightEls.length) {
      await sleep(220);
      await typeGroup(rightEls);
    }
  };
}

/* ==========================================================================
   9. INITIALIZATION
   ========================================================================== */

function init() {
  renderDesktopIcons();
  renderTaskbarPins();
  startClock();
  initExplorerChrome();
  bindNavigation();
  initCursorDot();
  const startWallpaperTyping = initWallpaperTyping();
  initRevealAnimations();

  // Portfolio ready immediately
  document.body.classList.remove('intro-playing');
  document.body.classList.add('intro-done');

  // Create #desktop-bg-canvas synchronously so cursor-swarm hides & animates it on load
  const desktopEl = document.getElementById('desktop');
  if (desktopEl && !document.getElementById('desktop-bg-canvas') && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const bgCanvas = document.createElement('canvas');
    bgCanvas.id = 'desktop-bg-canvas';
    bgCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:0;pointer-events:none;';
    desktopEl.prepend(bgCanvas);
  }

  // Initialize Three.js animated desktop background (code-split chunk)
  import('./desktop-bg.js').then(({ initDesktopBackground }) => {
    initDesktopBackground();
  });

  // Initialize 3D certificate viewer
  initCertViewer();

  // Initialize Multiplayer Cursor Swarm
  swarmController = initCursorSwarm({
    onInitialBuildComplete: startWallpaperTyping,
  });
  if (!swarmController) {
    startWallpaperTyping();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
