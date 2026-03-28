window.MathJax = window.MathJax || {};
window.MathJax.chtml = window.MathJax.chtml || {};
window.MathJax.chtml.fontURL = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/output/chtml/fonts/woff-v2';

function initDocument() {
  ensureMathJaxStructuralCSS();
  ensureMathJaxCharRules();
  queueMathTypeset();

  /*
   * Callout fold/unfold
   */
  document.querySelectorAll('.callout.is-collapsible > .callout-title')
    .forEach(titleEl => {
      // Add a listener on the title element
      titleEl.addEventListener('click', () => {
        const calloutEl = titleEl.parentElement;
        // Toggle the collapsed class
        calloutEl.classList.toggle('is-collapsed');
        titleEl.querySelector('.callout-fold').classList.toggle('is-collapsed');
        // Show/hide the content
        calloutEl.querySelector('.callout-content').style.display = calloutEl.classList.contains('is-collapsed') ? 'none' : '';
      });
    });

  /*
   * List fold/unfold
   */
  document.querySelectorAll('.list-collapse-indicator')
    .forEach(collapseEl => {
      collapseEl.addEventListener('click', () => {
        // Toggle the collapsed class
        collapseEl.classList.toggle('is-collapsed');
        collapseEl.parentElement.classList.toggle('is-collapsed');
      });
    });

  /*
   * Light/Dark theme toggle
   */
  const themeToggleEl = document.querySelector('#theme-mode-toggle');
  themeToggleEl.onclick = () => {
    document.body.classList.toggle('theme-dark');
    document.body.classList.toggle('theme-light');
  };

  /*
   * Copy code button
   */
  document.querySelectorAll('button.copy-code-button')
    .forEach(buttonEl => {
      buttonEl.addEventListener('click', () => {
        const codeEl = buttonEl.parentElement.querySelector('code');
        navigator.clipboard.writeText(codeEl.innerText.trim()).then();
      });
    });

  /*
   * Responsive mobile classes
   */
  function toggleMobileClasses() {
    const mobileClasses = ['is-mobile', 'is-phone'];
    if (window.innerWidth <= 768) {
      // Is mobile
      document.body.classList.add(...mobileClasses);
    } else {
      document.body.classList.remove(...mobileClasses);
    }
  }

  toggleMobileClasses();
  window.addEventListener('resize', toggleMobileClasses);

  /*
   * Lucide icons
   */
  addScript(window.location.origin + '/assets/lucide.0.287.0.js', () => {
    lucide.createIcons({
      attrs: {
        class: ['callout-icon']
      },
      nameAttr: 'data-share-note-lucide'
    });
  });

  /*
   * Ensure TeX gets rendered when note HTML is injected after page load
   * (e.g. encrypted notes) and when MathJax script loads asynchronously.
   */
  queueMathTypeset();
}

function addScript(url, onload) {
  const script = document.createElement('script');
  script.type = 'text/javascript';
  script.src = url;
  if (onload) script.onload = onload;
  document.head.appendChild(script);
}

function queueMathTypeset() {
  const tryTypeset = () => {
    try {
      if (window.MathJax && typeof window.MathJax.typesetPromise === 'function') {
        window.MathJax.typesetPromise();
        return true;
      }
    } catch (e) {
      // Ignore MathJax errors so note rendering can continue.
    }
    return false;
  };

  if (tryTypeset()) return;

  let attempts = 0;
  const timer = setInterval(() => {
    attempts++;
    if (tryTypeset() || attempts > 120) {
      clearInterval(timer);
    }
  }, 100);
}

function ensureMathJaxStructuralCSS() {
  const styleId = 'share-note-mjx-structural';
  if (document.getElementById(styleId)) return;
  const style = document.createElement('style');
  style.id = styleId;
  style.textContent = `
/* Fractions */
mjx-frac {
  display: inline-block !important;
  vertical-align: middle !important;
  padding: 0 0.12em !important;
}
mjx-frac > mjx-num {
  display: block !important;
  text-align: center !important;
  border-bottom: 0.08em solid currentColor !important;
  padding-bottom: 0.12em !important;
}
mjx-frac > mjx-dbox {
  display: block !important;
}
mjx-frac > mjx-dbox > mjx-dtable {
  display: block !important;
}
mjx-frac > mjx-dbox > mjx-dtable > mjx-line {
  display: none !important;
}
mjx-frac > mjx-dbox > mjx-dtable > mjx-row {
  display: block !important;
}
mjx-frac > mjx-dbox > mjx-dtable > mjx-row > mjx-den {
  display: block !important;
  text-align: center !important;
  padding-top: 0.12em !important;
}
mjx-nstrut, mjx-dstrut {
  display: none !important;
}

/* Over-accents: \hat \bar \vec \tilde */
mjx-mover {
  display: inline-flex !important;
  flex-direction: column !important;
  align-items: center !important;
  vertical-align: baseline !important;
}
mjx-mover > mjx-over {
  display: block !important;
  text-align: center !important;
}
mjx-mover > mjx-base {
  display: block !important;
  text-align: center !important;
}
`;
  document.head.appendChild(style);
}

function ensureMathJaxCharRules() {
  const nodes = document.querySelectorAll('mjx-c');
  if (!nodes.length) return;

  nodes.forEach((el) => {
    const m = (el.getAttribute('class') || '').match(/\bmjx-c([0-9A-Fa-f]+)\b/);
    if (!m) return;
    try {
      const ch = String.fromCodePoint(parseInt(m[1], 16));
      el.textContent = ch;
    } catch (e) {}
  });

  const styleId = 'share-note-mjx-text-fallback';
  let styleEl = document.getElementById(styleId);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = styleId;
    document.head.appendChild(styleEl);
  }

  styleEl.textContent = `
mjx-c {
  display: inline !important;
  width: auto !important;
  height: auto !important;
}
mjx-c::before {
  content: none !important;
}
`;
}

