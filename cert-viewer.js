/**
 * cert-viewer.js
 * Interactive 3D certificate viewer with real Three.js physical waving paper shader.
 */

let overlay = null;
let iframeReady = false;
let pendingCert = null;

function createOverlay() {
  overlay = document.createElement('div');
  overlay.className = 'cert-viewer-overlay';
  overlay.innerHTML = `
    <div class="cert-viewer-content">
      <div class="cert-viewer-scene">
        <iframe id="certViewerIframe" class="cert-viewer-frame" src="" frameborder="0" allow="autoplay"></iframe>
      </div>
      <div class="cert-viewer-info">
        <h3 id="certViewerTitle"></h3>
        <span id="certViewerIssuer"></span>
      </div>
      <button class="cert-viewer-close" id="certViewerClose" title="Close (Esc)">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M5 5L15 15M15 5L5 15" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        </svg>
      </button>
      <p class="cert-viewer-hint"><i class="fas fa-arrows-alt"></i> Left-drag to rotate &middot; Scroll to zoom at cursor &middot; Right-drag to pan &middot; Double-click to reset</p>
    </div>
  `;
  document.body.appendChild(overlay);

  const iframe = document.getElementById('certViewerIframe');
  iframe.addEventListener('load', () => {
    if (!iframe.getAttribute('src')) return;
    iframeReady = true;
    iframe.style.opacity = '1';
    if (pendingCert) {
      const next = pendingCert;
      pendingCert = null;
      iframe.contentWindow?.postMessage({ type: 'cert-show', index: next.index, src: next.src, instant: true }, '*');
    }
  });

  document.getElementById('certViewerClose').addEventListener('click', closeViewer);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeViewer();
  });
}

export function openCertViewer(index, title, issuer, src = '') {
  if (!overlay) createOverlay();

  const iframe = document.getElementById('certViewerIframe');
  const params = new URLSearchParams({ index: String(index) });
  if (src) params.set('src', src);
  const targetUrl = `./3d-paper-certificate.html?${params.toString()}`;

  if (!iframe.getAttribute('src')) {
    iframeReady = false;
    iframe.style.opacity = '0';
    iframe.src = targetUrl;
  } else if (!iframeReady) {
    pendingCert = { index, src };
  } else {
    iframe.contentWindow?.postMessage({ type: 'cert-show', index, src, instant: true }, '*');
  }

  document.getElementById('certViewerTitle').textContent = title || '';
  document.getElementById('certViewerIssuer').textContent = issuer || '';

  requestAnimationFrame(() => {
    overlay.classList.add('is-open');
  });

  document.addEventListener('keydown', onKeyDown);
}

function closeViewer() {
  if (!overlay) return;
  overlay.classList.remove('is-open');
  document.removeEventListener('keydown', onKeyDown);
}

function onKeyDown(e) {
  if (e.key === 'Escape') closeViewer();
}

let resetFoldersFn = null;
let setFolderFn = null;
let currentCertFolderState = 'root';

export function resetCertFolders() {
  resetFoldersFn?.();
}

export function navigateCertFolder(folder) {
  setFolderFn?.(folder);
}

export function getCurrentCertFolder() {
  return currentCertFolderState;
}

function initCertFolders() {
  const folderBar = document.getElementById('certFolderBar');
  const backBtn = document.getElementById('certFolderBack');
  const breadcrumbs = document.getElementById('certBreadcrumbs');
  const rootView = document.getElementById('certRootView');
  const academicsView = document.getElementById('certAcademicsView');
  const subfolderView = document.getElementById('certSubfolderView');
  const subfolderGallery = document.getElementById('certSubfolderGallery');
  const emptyFolder = document.getElementById('certEmptyFolder');
  const emptyText = document.getElementById('certEmptyFolderText');

  if (!folderBar || !rootView || !academicsView || !subfolderView) return;

  const SUBFOLDER_LABELS = {
    ble: 'BLE',
    see: 'SEE',
    slc: 'SLC',
  };

  let currentFolder = 'root';

  function renderBreadcrumbs() {
    if (!breadcrumbs) return;
    if (currentFolder === 'root') {
      breadcrumbs.innerHTML = '';
      return;
    }

    const crumbs = [
      `<button type="button" class="cert-crumb-btn" data-cert-nav="root">Certificates</button>`,
      `<span aria-hidden="true">/</span>`,
    ];

    if (currentFolder === 'academics') {
      crumbs.push(`<span class="cert-crumb-current">Academics</span>`);
    } else {
      crumbs.push(
        `<button type="button" class="cert-crumb-btn" data-cert-nav="academics">Academics</button>`,
        `<span aria-hidden="true">/</span>`,
        `<span class="cert-crumb-current">${SUBFOLDER_LABELS[currentFolder] || currentFolder}</span>`
      );
    }

    breadcrumbs.innerHTML = crumbs.join('');
    breadcrumbs.querySelectorAll('[data-cert-nav]').forEach((btn) => {
      btn.addEventListener('click', () => setFolder(btn.getAttribute('data-cert-nav')));
    });
  }

  function setFolder(folder) {
    currentFolder = folder;
    currentCertFolderState = folder;
    const label = SUBFOLDER_LABELS[folder];

    rootView.hidden = folder !== 'root';
    academicsView.hidden = folder !== 'academics';
    subfolderView.hidden = !label;
    folderBar.hidden = true;

    if (label) {
      const folderToken = `/academics/${label.toLowerCase()}/`;
      const cards = subfolderView.querySelectorAll('.cert-card');
      let matchCount = 0;

      cards.forEach((card) => {
        const imgSrc = decodeURIComponent(card.querySelector('img')?.getAttribute('src') || '').toLowerCase();
        const cardFolder = (card.getAttribute('data-cert-subfolder') || '').toLowerCase();
        const matches = cardFolder === folder || imgSrc.includes(folderToken);
        card.hidden = !matches;
        if (matches) matchCount++;
      });

      if (subfolderGallery) subfolderGallery.hidden = matchCount === 0;
      if (emptyFolder) emptyFolder.hidden = matchCount > 0;
      if (emptyText) emptyText.textContent = `No certificates added in ${label} yet.`;
    }

    renderBreadcrumbs();
    document.dispatchEvent(new CustomEvent('cert-folder-change', { detail: { folder } }));
  }

  const certSectionBody = document.querySelector('#section-certificates .section-body');
  const folderButtons = document.querySelectorAll('[data-cert-folder]');
  let lastPointerType = 'mouse';

  function selectFolderCard(btn) {
    folderButtons.forEach((el) => el.classList.remove('is-selected'));
    if (btn) btn.classList.add('is-selected');
  }

  folderButtons.forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      lastPointerType = e.pointerType || 'mouse';
    });

    // Single-click selects on mouse; opens directly on touch devices
    btn.addEventListener('click', () => {
      selectFolderCard(btn);
      if (lastPointerType === 'touch') {
        const target = btn.getAttribute('data-cert-folder');
        if (target) {
          selectFolderCard(null);
          setFolder(target);
        }
      }
    });

    // Double-click opens folder (Windows behavior)
    btn.addEventListener('dblclick', () => {
      const target = btn.getAttribute('data-cert-folder');
      if (target) {
        selectFolderCard(null);
        setFolder(target);
      }
    });

    // Enter key opens focused folder
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const target = btn.getAttribute('data-cert-folder');
        if (target) {
          selectFolderCard(null);
          setFolder(target);
        }
      }
    });
  });

  if (certSectionBody) {
    certSectionBody.addEventListener('click', (e) => {
      if (!e.target.closest('[data-cert-folder]')) {
        selectFolderCard(null);
      }
    });
  }

  if (backBtn) {
    backBtn.addEventListener('click', () => {
      if (SUBFOLDER_LABELS[currentFolder]) {
        setFolder('academics');
      } else {
        setFolder('root');
      }
    });
  }

  setFolderFn = (folder) => {
    selectFolderCard(null);
    setFolder(folder);
  };

  resetFoldersFn = () => {
    selectFolderCard(null);
    setFolder('root');
  };
}

/** Bind click listeners on all .cert-card elements */
export function initCertViewer() {
  initCertFolders();

  const cards = document.querySelectorAll('.cert-card');

  cards.forEach((card, idx) => {
    const certIndex = card.hasAttribute('data-cert-index')
      ? parseInt(card.getAttribute('data-cert-index'), 10)
      : idx;

    card.addEventListener('click', () => {
      const title = card.querySelector('.cert-info h4')?.textContent || '';
      const issuer = card.querySelector('.cert-issuer')?.textContent || '';
      const imgSrc = card.querySelector('.cert-preview img')?.getAttribute('src') || '';

      // Open fullscreen 3D modal with waving paper
      openCertViewer(certIndex, title, issuer, imgSrc);
    });
  });
}
