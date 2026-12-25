/* ==========================================================================
   CONTRÔLEUR GLOBAL CENTRALISÉ DE TRANSITIONS DE PAGES
   Gère automatiquement :
   - Entrée fluide (Fade In + Slide Up) sur toutes les pages
   - Sortie fluide (Fade Out + Slide Up) sur tous les liens internes
   - Retour / Suivant navigateur (pageshow / bfcache) sans page figée
   - Sécurité anti-blocage + accessibilité prefers-reduced-motion
   - API réutilisable window.PageTransitions pour les vues internes
   ========================================================================== */
(function () {
  'use strict';

  const ENTER_DURATION_MS = 380;
  const EXIT_DURATION_MS = 300;
  const SAFETY_BUFFER_MS = 90;

  let isNavigating = false;
  let enterCleanupTimer = null;
  let exitNavTimer = null;

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function clearAllStates() {
    if (enterCleanupTimer) {
      clearTimeout(enterCleanupTimer);
      enterCleanupTimer = null;
    }
    if (exitNavTimer) {
      clearTimeout(exitNavTimer);
      exitNavTimer = null;
    }
    isNavigating = false;
    document.documentElement.classList.remove('pt-enter-init');
    if (document.body) {
      document.body.classList.remove('pt-exiting', 'pt-entering');
    }
  }

  function triggerEnter() {
    if (!document.body) return;
    if (prefersReducedMotion()) {
      clearAllStates();
      return;
    }

    if (exitNavTimer) {
      clearTimeout(exitNavTimer);
      exitNavTimer = null;
    }
    isNavigating = false;
    document.body.classList.remove('pt-exiting');

    // Déclenche l'entrée (Fade In + Slide Up)
    document.body.classList.remove('pt-entering');
    void document.body.offsetWidth;
    document.documentElement.classList.remove('pt-enter-init');
    document.body.classList.add('pt-entering');

    if (enterCleanupTimer) clearTimeout(enterCleanupTimer);
    enterCleanupTimer = setTimeout(() => {
      if (document.body) document.body.classList.remove('pt-entering');
      document.documentElement.classList.remove('pt-enter-init');
      enterCleanupTimer = null;
    }, ENTER_DURATION_MS + SAFETY_BUFFER_MS);
  }

  function isInternalTransitionableLink(anchor, event) {
    if (!anchor || event.defaultPrevented) return false;
    if (event.button !== 0) return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    if (anchor.hasAttribute('download') || anchor.hasAttribute('data-no-transition')) return false;

    const target = anchor.getAttribute('target');
    if (target && target.toLowerCase() !== '_self') return false;

    const rawHref = anchor.getAttribute('href');
    if (!rawHref || rawHref.startsWith('#')) return false;
    if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(rawHref)) return false;

    let url;
    try {
      url = new URL(anchor.href, window.location.href);
    } catch (_) {
      return false;
    }

    if (url.origin !== window.location.origin) return false;

    // Même page avec uniquement un changement de hash : laisser le scroll/router interne gérer
    if (
      url.pathname === window.location.pathname &&
      url.search === window.location.search &&
      url.hash !== ''
    ) {
      return false;
    }

    // Ne pas déclencher une sortie si on clique sur le lien exact de la page actuelle sans hash
    if (
      url.pathname === window.location.pathname &&
      url.search === window.location.search &&
      url.hash === window.location.hash
    ) {
      return false;
    }

    return url.href;
  }

  function navigate(targetUrl) {
    if (!targetUrl || isNavigating) return;

    if (prefersReducedMotion() || !document.body) {
      window.location.assign(targetUrl);
      return;
    }

    isNavigating = true;
    if (enterCleanupTimer) {
      clearTimeout(enterCleanupTimer);
      enterCleanupTimer = null;
    }

    document.documentElement.classList.remove('pt-enter-init');
    document.body.classList.remove('pt-entering');
    void document.body.offsetWidth;
    document.body.classList.add('pt-exiting');

    exitNavTimer = setTimeout(() => {
      exitNavTimer = null;
      window.location.assign(targetUrl);
    }, EXIT_DURATION_MS);
  }

  function swapView(exitElement, onSwitch, exitMs = 260) {
    if (prefersReducedMotion() || !exitElement) {
      if (typeof onSwitch === 'function') onSwitch();
      return;
    }
    if (exitElement.dataset.ptSwapping === '1') return;
    exitElement.dataset.ptSwapping = '1';
    exitElement.classList.remove('pt-section-entering');
    exitElement.classList.add('pt-section-exiting');

    setTimeout(() => {
      exitElement.classList.remove('pt-section-exiting');
      delete exitElement.dataset.ptSwapping;
      if (typeof onSwitch === 'function') onSwitch();
    }, exitMs);
  }

  // Interception globale de tous les liens internes (boutons, menus, cartes, footer, mobile)
  document.addEventListener('click', (event) => {
    const anchor = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    const targetUrl = isInternalTransitionableLink(anchor, event);
    if (!targetUrl) return;

    event.preventDefault();
    navigate(targetUrl);
  }, true);

  // Déclenchement propre de l'animation d'entrée
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', triggerEnter, { once: true });
  } else {
    triggerEnter();
  }

  // Gestion Retour / Suivant du navigateur (y compris bfcache)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      clearAllStates();
      triggerEnter();
    } else if (document.body && document.body.classList.contains('pt-exiting')) {
      clearAllStates();
      triggerEnter();
    }
  });

  // Filet de sécurité : garantit que la page reste toujours visible si la navigation est interrompue
  window.addEventListener('pagehide', () => {
    if (exitNavTimer) {
      clearTimeout(exitNavTimer);
      exitNavTimer = null;
    }
    isNavigating = false;
  });

  // API publique réutilisable dans toute l'application
  window.PageTransitions = {
    navigate,
    enter: triggerEnter,
    reset: clearAllStates,
    swapView,
    ENTER_DURATION_MS,
    EXIT_DURATION_MS
  };
})();
