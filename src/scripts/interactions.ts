import { animate, inView, stagger } from 'motion';
import { getAvailability, type BusinessHour } from '../utils/business-hours';
import { stripBase, withBase } from '../utils/paths';

let availabilityTimer: number | undefined;
let waterRippleCleanup: (() => void) | undefined;
let scrollListenersCleanup: (() => void) | undefined;
let heroParallaxCleanup: (() => void) | undefined;
let workStoryObserver: IntersectionObserver | undefined;
const inViewCleanups = new Set<VoidFunction>();
let observedReveals = new WeakSet<Element>();
let observedCounters = new WeakSet<Element>();

interface WaterRipple {
  x: number;
  y: number;
  radius: number;
  opacity: number;
}

function initWaterRipples(): void {
  const frame = document.querySelector<HTMLElement>('.hero-photo-frame');
  const canvas = frame?.querySelector<HTMLCanvasElement>('.water-ripple-canvas');
  if (!frame || !canvas || canvas.dataset.ready || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const context = canvas.getContext('2d', { alpha: true });
  if (!context) {
    console.error('Impossibile inizializzare le increspature sulla foto hero.');
    return;
  }

  canvas.dataset.ready = 'true';
  let width = 0;
  let height = 0;
  let animationFrame = 0;
  let lastPointer: { x: number; y: number } | undefined;
  let pointerDown = false;
  let ripples: WaterRipple[] = [];

  const resize = () => {
    const bounds = frame.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);
    width = bounds.width;
    height = bounds.height;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
  };

  const draw = () => {
    animationFrame = 0;
    context.clearRect(0, 0, width, height);
    ripples = ripples.filter((ripple) => {
      ripple.radius += 1.15;
      ripple.opacity *= .965;
      context.beginPath();
      context.arc(ripple.x, ripple.y, ripple.radius, 0, Math.PI * 2);
      context.strokeStyle = `rgba(147, 239, 230, ${ripple.opacity})`;
      context.lineWidth = 1.3;
      context.stroke();
      return ripple.opacity > .035;
    });
    if (ripples.length) animationFrame = window.requestAnimationFrame(draw);
  };

  const addRipple = (event: PointerEvent) => {
    const bounds = frame.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    if (x < 0 || y < 0 || x > bounds.width || y > bounds.height) return;
    ripples.push({ x, y, radius: 3, opacity: .58 });
    if (ripples.length > 8) ripples = ripples.slice(-8);
    if (!animationFrame) animationFrame = window.requestAnimationFrame(draw);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse' && !pointerDown) return;
    const next = { x: event.clientX, y: event.clientY };
    if (lastPointer && Math.hypot(next.x - lastPointer.x, next.y - lastPointer.y) < 34) return;
    lastPointer = next;
    addRipple(event);
  };
  const onPointerDown = (event: PointerEvent) => {
    pointerDown = true;
    addRipple(event);
  };
  const onPointerUp = () => { pointerDown = false; lastPointer = undefined; };
  const onPointerLeave = () => { lastPointer = undefined; };

  resize();
  frame.addEventListener('pointermove', onPointerMove, { passive: true });
  frame.addEventListener('pointerdown', onPointerDown, { passive: true });
  frame.addEventListener('pointerup', onPointerUp, { passive: true });
  frame.addEventListener('pointercancel', onPointerUp, { passive: true });
  frame.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('resize', resize, { passive: true });

  waterRippleCleanup = () => {
    if (animationFrame) window.cancelAnimationFrame(animationFrame);
    frame.removeEventListener('pointermove', onPointerMove);
    frame.removeEventListener('pointerdown', onPointerDown);
    frame.removeEventListener('pointerup', onPointerUp);
    frame.removeEventListener('pointercancel', onPointerUp);
    frame.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('resize', resize);
    canvas.dataset.ready = '';
  };
}

function isLinkActive(href: string, pathname: string): boolean {
  const cleanHref = stripBase(href);
  const cleanPathname = stripBase(pathname);
  if (cleanHref === '/') return cleanPathname === '/';
  if (cleanHref === '/zone-servite' && cleanPathname.startsWith('/idraulico-')) return true;
  return cleanPathname === cleanHref || cleanPathname.startsWith(`${cleanHref}/`);
}

function initNavigationState(): void {
  const pathname = window.location.pathname;
  document.querySelectorAll<HTMLAnchorElement>('.main-nav a, #mobile-menu a').forEach((link) => {
    const href = link.getAttribute('href') ?? '';
    if (isLinkActive(href, pathname)) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  });

  const header = document.querySelector<HTMLElement>('.site-header');
  const dock = document.querySelector<HTMLElement>('[data-contact-dock]');
  const isHome = stripBase(pathname) === '/';

  const syncScroll = () => {
    const y = window.scrollY;
    header?.classList.toggle('is-scrolled', y > 32);
    if (dock) {
      dock.classList.toggle('is-visible', !isHome || y > 380);
    }
  };

  scrollListenersCleanup?.();
  syncScroll();
  window.addEventListener('scroll', syncScroll, { passive: true });

  const menuButton = document.querySelector<HTMLButtonElement>('.menu-toggle');
  const mobileMenu = document.querySelector<HTMLElement>('#mobile-menu');
  const closeMenu = (restoreFocus = false) => {
    if (!mobileMenu || mobileMenu.hidden) return;
    mobileMenu.hidden = true;
    menuButton?.setAttribute('aria-expanded', 'false');
    menuButton?.setAttribute('aria-label', 'Apri il menu');
    if (restoreFocus) menuButton?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') closeMenu(true);
  };
  document.addEventListener('keydown', onKeyDown);

  scrollListenersCleanup = () => {
    window.removeEventListener('scroll', syncScroll);
    document.removeEventListener('keydown', onKeyDown);
  };

  if (!menuButton || menuButton.dataset.ready) return;
  menuButton.dataset.ready = 'true';

  menuButton.addEventListener('click', () => {
    const expanded = menuButton.getAttribute('aria-expanded') === 'true';
    menuButton.setAttribute('aria-expanded', String(!expanded));
    menuButton.setAttribute('aria-label', expanded ? 'Apri il menu' : 'Chiudi il menu');
    if (mobileMenu) mobileMenu.hidden = expanded;
  });
  mobileMenu?.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => closeMenu(false)));
}

function initAvailability(): void {
  const refresh = () => {
    const firstBadge = document.querySelector<HTMLElement>('[data-availability]');
    let hours: BusinessHour[] = [];
    try {
      hours = JSON.parse(firstBadge?.dataset.hours || '[]') as BusinessHour[];
    } catch {
      hours = [];
    }
    const availability = getAvailability(hours);
    document.querySelectorAll<HTMLElement>('[data-availability]').forEach((badge) => {
      badge.dataset.state = availability.state;
      const text = badge.querySelector('span');
      if (text) text.textContent = availability.label;
    });
    const useClosed = availability.state !== 'open';
    document.querySelectorAll<HTMLElement>('[data-context-cta]').forEach((cta) => {
      const targetHref = useClosed ? cta.dataset.closedHref : cta.dataset.openHref;
      const targetLabel = useClosed ? cta.dataset.closedLabel : cta.dataset.openLabel;
      if (cta instanceof HTMLAnchorElement && targetHref && !targetHref.endsWith('/contatti')) {
        cta.href = targetHref;
      }
      const label = cta.querySelector<HTMLElement>('[data-cta-label]');
      if (label && targetLabel) label.textContent = targetLabel;
    });
  };

  refresh();
  if (availabilityTimer === undefined) availabilityTimer = window.setInterval(refresh, 60_000);
}

function initReveals(): void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const groupedItems = new Set<HTMLElement>();
  document.querySelectorAll<HTMLElement>('[data-stagger]').forEach((container) => {
    const items = [...container.querySelectorAll<HTMLElement>('[data-item]')];
    if (!items.length) return;
    items.forEach((item) => groupedItems.add(item));

    if (reducedMotion) {
      items.forEach((item) => {
        item.style.opacity = '';
        item.dataset.revealed = 'true';
      });
      return;
    }

    if (observedReveals.has(container)) return;
    observedReveals.add(container);

    const unrevealed = items.filter((item) => !item.dataset.revealed);
    if (!unrevealed.length) return;
    unrevealed.forEach((item) => { item.style.opacity = '0'; });

    inViewCleanups.add(inView(container, () => {
      const pending = unrevealed.filter((item) => !item.dataset.revealed);
      if (!pending.length) return;
      pending.forEach((item) => { item.dataset.revealed = 'true'; });
      animate(pending, { opacity: [0, 1], y: [20, 0] }, {
        delay: stagger(0.08),
        duration: 0.5,
        ease: 'easeOut',
      });
    }));
  });
  const targets = document.querySelectorAll<HTMLElement>(
    '[data-reveal], .service-card, .trust-card, .zone-card, .project-placeholder-grid article, .faq-item',
  );
  targets.forEach((element) => {
    if (groupedItems.has(element)) return;

    if (reducedMotion) {
      element.style.opacity = '';
      element.dataset.revealed = 'true';
      return;
    }

    if (element.dataset.revealed || observedReveals.has(element)) return;
    observedReveals.add(element);
    element.style.opacity = '0';
    inViewCleanups.add(inView(element, () => {
      if (element.dataset.revealed) return;
      element.dataset.revealed = 'true';
      animate(element, { opacity: [0, 1], y: [16, 0] }, {
        duration: 0.48,
        ease: 'easeOut',
      });
    }));
  });
}

function initCounters(): void {
  const targets = document.querySelectorAll<HTMLElement>('[data-counter]');
  targets.forEach((element) => {
    const target = Number(element.dataset.counter);
    const suffix = element.dataset.suffix ?? '';
    const render = (value: number) => {
      element.textContent = `${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 }).format(value)}${suffix}`;
    };

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      element.dataset.counted = 'true';
      render(target);
      return;
    }

    if (element.dataset.counted) {
      render(target);
      return;
    }

    if (observedCounters.has(element)) return;
    observedCounters.add(element);

    inViewCleanups.add(inView(element, () => {
      if (element.dataset.counted) return;
      element.dataset.counted = 'true';
      animate(0, target, {
        duration: 1.15,
        ease: 'easeOut',
        onUpdate: render,
      });
    }));
  });
}

function normalizeSearchText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function initHeroParallax(): void {
  heroParallaxCleanup?.();
  heroParallaxCleanup = undefined;
  const image = document.querySelector<HTMLElement>('.hero-photo-frame img');
  if (!image || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  let ticking = false;
  const update = () => {
    ticking = false;
    const offset = Math.min(window.scrollY, window.innerHeight) * 0.07;
    image.style.transform = `translateY(${offset.toFixed(1)}px) scale(1.12)`;
  };
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(update);
  };

  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  heroParallaxCleanup = () => {
    window.removeEventListener('scroll', onScroll);
    image.style.transform = '';
  };
}

function initBeforeAfter(): void {
  document.querySelectorAll<HTMLElement>('[data-before-after]').forEach((slider) => {
    if (slider.dataset.ready) return;
    slider.dataset.ready = 'true';
    const range = slider.querySelector<HTMLInputElement>('.ba-range');
    const frame = slider.querySelector<HTMLElement>('[data-ba-frame]');
    const before = slider.querySelector<HTMLElement>('.ba-before');
    const divider = slider.querySelector<HTMLElement>('.ba-divider');
    if (!range || !before || !divider) return;

    const update = (rawValue?: number) => {
      const value = rawValue !== undefined ? Math.min(100, Math.max(0, Math.round(rawValue))) : Number(range.value);
      range.value = String(value);
      before.style.width = `${value}%`;
      divider.style.left = `${value}%`;
    };
    range.addEventListener('input', () => update());

    if (frame) {
      let dragging = false;
      const updateFromPointer = (clientX: number) => {
        const bounds = frame.getBoundingClientRect();
        if (!bounds.width) return;
        update(((clientX - bounds.left) / bounds.width) * 100);
      };
      frame.addEventListener('pointerdown', (event) => {
        dragging = true;
        frame.setPointerCapture(event.pointerId);
        updateFromPointer(event.clientX);
      });
      frame.addEventListener('pointermove', (event) => {
        if (dragging) updateFromPointer(event.clientX);
      });
      const stopDrag = () => { dragging = false; };
      frame.addEventListener('pointerup', stopDrag);
      frame.addEventListener('pointercancel', stopDrag);
    }

    update();
  });
}

function initWorkStory(): void {
  workStoryObserver?.disconnect();
  const story = document.querySelector<HTMLElement>('[data-work-story]');
  if (!story) return;

  const chapters = [...story.querySelectorAll<HTMLElement>('[data-story-chapter]')];
  const schemaEl = story.querySelector<HTMLElement>('[data-work-schema]');
  if (!chapters.length) return;

  const activate = (activeChapter: HTMLElement) => {
    chapters.forEach((chapter) => chapter.classList.toggle('is-active', chapter === activeChapter));
    const label = activeChapter.dataset.schemaLabel;
    if (schemaEl && label) {
      const [prefix, suffix] = label.split(' · ');
      schemaEl.innerHTML = `${prefix} <i aria-hidden="true"></i> ${suffix ?? ''}`;
    }
  };

  workStoryObserver = new IntersectionObserver((entries) => {
    const visible = entries
      .filter((entry) => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (visible?.target instanceof HTMLElement) {
      activate(visible.target);
    }
  }, { rootMargin: '-30% 0px -45% 0px', threshold: [0.25, 0.55, 0.85] });

  chapters.forEach((chapter) => workStoryObserver?.observe(chapter));
}

type ValidatableControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function getItalianValidationMessage(control: ValidatableControl): string {
  if (control.validity.customError) return control.validationMessage;
  if (control.validity.valueMissing) {
    if (control instanceof HTMLSelectElement) return 'Seleziona una voce dall’elenco.';
    if (control instanceof HTMLInputElement && control.type === 'checkbox') return 'Conferma di aver letto l’informativa privacy.';
    if (control instanceof HTMLInputElement && control.type === 'radio') return 'Seleziona una delle opzioni di urgenza.';
    return 'Questo campo è obbligatorio.';
  }
  if (control.validity.tooShort && !(control instanceof HTMLSelectElement)) {
    return `Inserisci almeno ${control.minLength} caratteri.`;
  }
  if (control.validity.typeMismatch && control instanceof HTMLInputElement && control.type === 'email') {
    return 'Inserisci un indirizzo email valido (es. nome@esempio.it).';
  }
  return 'Controlla il valore inserito.';
}

function initQuoteForm(): void {
  document.querySelectorAll<HTMLFormElement>('[data-quote-form]').forEach((form) => {
    if (form.dataset.ready) return;
    form.dataset.ready = 'true';
    form.noValidate = true;

    const DRAFT_KEY = 'bertolino-quote-draft-v1';
    const params = new URLSearchParams(window.location.search);
    const serviceParam = params.get('servizio');
    const zoneParam = params.get('zona');
    const urgencyParam = params.get('urgenza');
    const problemParam = params.get('problema');
    const serviceSelect = form.querySelector<HTMLSelectElement>('#quote-service');
    const cityInput = form.querySelector<HTMLInputElement>('#quote-city');
    const descriptionInput = form.querySelector<HTMLTextAreaElement>('#quote-description');

    try {
      const savedDraft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null') as Record<string, string> | null;
      if (savedDraft) {
        if (savedDraft.service && serviceSelect) serviceSelect.value = savedDraft.service;
        if (savedDraft.description && descriptionInput) descriptionInput.value = savedDraft.description.slice(0, 1500);
        if (savedDraft.urgency) {
          const savedRadio = form.querySelector<HTMLInputElement>(`input[name="urgency"][value="${savedDraft.urgency}"]`);
          if (savedRadio) savedRadio.checked = true;
        }
        const draftFields: Record<string, string> = {
          '#quote-name': 'name',
          '#quote-city': 'city',
          '#quote-phone': 'phone',
          '#quote-email': 'email',
        };
        Object.entries(draftFields).forEach(([selector, key]) => {
          const control = form.querySelector<HTMLInputElement>(selector);
          if (control && savedDraft[key]) control.value = savedDraft[key];
        });
      }
    } catch {
      void 0;
    }

    if (serviceParam && serviceSelect) {
      const match = [...serviceSelect.options].find((opt) => opt.value.toLowerCase() === serviceParam.toLowerCase());
      if (match) serviceSelect.value = match.value;
    }
    if (zoneParam && cityInput && !cityInput.value) {
      cityInput.value = zoneParam;
    }
    if (urgencyParam) {
      const urgencyRadio = form.querySelector<HTMLInputElement>(`input[name="urgency"][value="${urgencyParam}"]`);
      if (urgencyRadio) urgencyRadio.checked = true;
    }
    if (problemParam && descriptionInput) {
      const problemText = problemParam.slice(0, 1500);
      if (!descriptionInput.value) {
        descriptionInput.value = problemText;
      } else if (!descriptionInput.value.includes(problemText.trim())) {
        descriptionInput.value = `${problemText}${descriptionInput.value}`.slice(0, 1500);
      }
    }

    const steps = [...form.querySelectorAll<HTMLElement>('[data-step]')];
    const indicators = [...form.querySelectorAll<HTMLButtonElement>('[data-step-indicator]')];
    const progressLine = form.querySelector<HTMLElement>('[data-progress-line]');
    const status = form.querySelector<HTMLElement>('[data-form-status]');
    const fileInput = form.querySelector<HTMLInputElement>('#quote-photo');
    const dropzone = form.querySelector<HTMLElement>('[data-file-dropzone]');
    const filePrompt = form.querySelector<HTMLElement>('[data-file-prompt]');
    const filePreview = form.querySelector<HTMLElement>('[data-file-preview]');
    const fileThumb = form.querySelector<HTMLImageElement>('[data-file-thumb]');
    const filePreviewName = form.querySelector<HTMLElement>('[data-file-preview-name]');
    const filePreviewSize = form.querySelector<HTMLElement>('[data-file-preview-size]');
    const fileRemove = form.querySelector<HTMLButtonElement>('[data-file-remove]');
    const fileName = form.querySelector<HTMLElement>('[data-file-name]');
    const urgencyAlert = form.querySelector<HTMLElement>('[data-urgency-alert]');

    let activeStep = 0;
    let highestVisitedStep = 0;
    let previewUrl: string | undefined;

    const linkError = (el: HTMLElement, errorId: string | undefined, shown: boolean) => {
      if (!errorId) return;
      const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
      else el.removeAttribute('aria-describedby');
    };

    const setControlError = (control: ValidatableControl, message = '') => {
      const errorId = control.dataset.error;
      const errorEl = errorId ? document.getElementById(errorId) : null;
      const isInvalid = Boolean(message);
      control.classList.toggle('user-invalid-fallback', isInvalid);
      control.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
      linkError(control, errorId, isInvalid);
      if (errorEl) {
        errorEl.textContent = message;
        errorEl.hidden = !isInvalid;
      }
    };

    const validateControl = (control: ValidatableControl): boolean => {
      if (control.type === 'radio' && control.name) {
        const radios = [...form.querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${control.name}"]`)];
        const first = radios[0];
        const anyChecked = radios.some((radio) => radio.checked);
        if (!anyChecked && first) {
          setControlError(first, getItalianValidationMessage(first));
          return false;
        }
        if (first) setControlError(first, '');
        return true;
      }
      if (!control.validity.valid) {
        setControlError(control, getItalianValidationMessage(control));
        return false;
      }
      setControlError(control, '');
      return true;
    };

    const validateContainer = (container: HTMLElement | undefined): ValidatableControl | null => {
      if (!container) return null;
      const controls = [...container.querySelectorAll<ValidatableControl>('input, select, textarea')];
      let firstInvalid: ValidatableControl | null = null;
      const validatedRadioNames = new Set<string>();
      for (const control of controls) {
        if (control.type === 'radio') {
          if (validatedRadioNames.has(control.name)) continue;
          validatedRadioNames.add(control.name);
        }
        if (!validateControl(control) && !firstInvalid) {
          firstInvalid = control;
        }
      }
      return firstInvalid;
    };

    const showStep = (index: number) => {
      activeStep = index;
      highestVisitedStep = Math.max(highestVisitedStep, index);
      steps.forEach((step, stepIndex) => {
        const isActive = stepIndex === activeStep;
        step.hidden = !isActive;
        step.classList.toggle('is-active', isActive);
      });
      indicators.forEach((indicator, stepIndex) => {
        const isCurrent = stepIndex === activeStep;
        indicator.classList.toggle('is-current', isCurrent);
        indicator.classList.toggle('is-complete', stepIndex < activeStep);
        indicator.disabled = stepIndex > highestVisitedStep;
        if (isCurrent) indicator.setAttribute('aria-current', 'step');
        else indicator.removeAttribute('aria-current');
      });
      if (progressLine) progressLine.style.width = `${(activeStep / (steps.length - 1)) * 100}%`;
      steps[activeStep]?.querySelector<HTMLElement>('legend')?.focus();
    };

    const urgencyLabels: Record<string, string> = {
      urgente: 'È urgente — perdita o guasto in corso',
      'a breve': 'Nei prossimi giorni',
      preventivo: 'Sto pianificando',
    };

    const saveDraft = () => {
      const checkedUrgency = form.querySelector<HTMLInputElement>('input[name="urgency"]:checked');
      const fieldValue = (selector: string) => form.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)?.value ?? '';
      const draft = {
        service: fieldValue('#quote-service'),
        description: fieldValue('#quote-description'),
        urgency: checkedUrgency?.value ?? '',
        name: fieldValue('#quote-name'),
        city: fieldValue('#quote-city'),
        phone: fieldValue('#quote-phone'),
        email: fieldValue('#quote-email'),
      };
      try {
        if (Object.values(draft).some((value) => value.trim())) {
          localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        } else {
          localStorage.removeItem(DRAFT_KEY);
        }
      } catch {
        void 0;
      }
    };

    const updateSummary = () => {
      const summary = form.querySelector<HTMLElement>('[data-quote-summary]');
      if (!summary) return;
      const set = (selector: string, value: string) => {
        const el = summary.querySelector(selector);
        if (el) el.textContent = value;
      };
      const serviceText = serviceSelect?.selectedOptions[0]?.textContent?.trim() || '';
      set('[data-summary-service]', serviceSelect?.value && serviceText ? serviceText : '—');
      const description = descriptionInput?.value.trim() ?? '';
      set('[data-summary-description]', description ? (description.length > 140 ? `${description.slice(0, 140)}…` : description) : '—');
      const checkedUrgency = form.querySelector<HTMLInputElement>('input[name="urgency"]:checked');
      set('[data-summary-urgency]', checkedUrgency ? (urgencyLabels[checkedUrgency.value] ?? checkedUrgency.value) : '—');
      const photo = fileInput?.files?.[0];
      set('[data-summary-photo]', photo ? photo.name : 'Nessuna foto');
      set('[data-summary-city]', cityInput?.value.trim() || '—');
    };

    const checkedUrgencyOnLoad = form.querySelector<HTMLInputElement>('input[name="urgency"]:checked');
    if (urgencyAlert && checkedUrgencyOnLoad) urgencyAlert.hidden = checkedUrgencyOnLoad.value !== 'urgente';
    updateSummary();

    form.querySelectorAll<HTMLButtonElement>('[data-summary-edit]').forEach((button) => {
      button.addEventListener('click', () => {
        const targetStep = Number(button.dataset.summaryEdit);
        if (!Number.isNaN(targetStep)) showStep(targetStep);
      });
    });

    indicators.forEach((indicator) => {
      indicator.addEventListener('click', () => {
        const targetStep = Number(indicator.dataset.stepIndicator);
        if (Number.isNaN(targetStep) || targetStep === activeStep) return;
        if (targetStep > activeStep) {
          const invalid = validateContainer(steps[activeStep]);
          if (invalid) {
            invalid.focus();
            return;
          }
        }
        showStep(targetStep);
      });
    });

    form.querySelectorAll<HTMLButtonElement>('[data-next]').forEach((button) => {
      button.addEventListener('click', () => {
        const invalid = validateContainer(steps[activeStep]);
        if (invalid) {
          invalid.focus();
          return;
        }
        showStep(Math.min(activeStep + 1, steps.length - 1));
      });
    });

    form.querySelectorAll<HTMLButtonElement>('[data-prev]').forEach((button) => {
      button.addEventListener('click', () => showStep(Math.max(activeStep - 1, 0)));
    });

    form.addEventListener('blur', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
      if (target.type === 'file' || target.type === 'radio' || target.type === 'checkbox') return;
      if (target.value !== '' || target.classList.contains('user-invalid-fallback')) {
        validateControl(target);
      }
    }, true);

    form.addEventListener('input', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
      if (target.getAttribute('aria-invalid') === 'true' && target.validity.valid) {
        setControlError(target, '');
      }
      saveDraft();
      updateSummary();
    });

    form.addEventListener('change', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement)) return;
      if (target.name === 'urgency' && urgencyAlert) {
        urgencyAlert.hidden = target.value !== 'urgente';
      }
      if (target.type === 'radio' || target.type === 'checkbox' || target instanceof HTMLSelectElement) {
        validateControl(target);
      }
      saveDraft();
      updateSummary();
    });

    const clearPhotoPreview = () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = undefined;
      }
      if (fileInput) {
        fileInput.value = '';
        fileInput.setCustomValidity('');
        setControlError(fileInput, '');
      }
      if (fileThumb) fileThumb.src = '';
        if (filePreview) filePreview.hidden = true;
        if (filePrompt) filePrompt.hidden = false;
        updateSummary();
        saveDraft();
      if (fileName) fileName.textContent = "Facoltativa. Evita persone o documenti nell'immagine.";
    };

    const syncFileSelection = () => {
      if (!fileInput) return;
      const file = fileInput.files?.[0];
      if (!file) {
        clearPhotoPreview();
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        clearPhotoPreview();
        fileInput.setCustomValidity('La foto supera il limite di 5 MB.');
        setControlError(fileInput, 'La foto supera il limite di 5 MB.');
        return;
      }
      fileInput.setCustomValidity('');
      setControlError(fileInput, '');
      updateSummary();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(file);
      if (fileThumb) fileThumb.src = previewUrl;
      if (filePreviewName) filePreviewName.textContent = file.name;
      if (filePreviewSize) filePreviewSize.textContent = `${(file.size / 1024 / 1024).toFixed(2)} MB`;
      if (filePrompt) filePrompt.hidden = true;
      if (filePreview) filePreview.hidden = false;
    };

    fileInput?.addEventListener('change', syncFileSelection);
    fileRemove?.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      clearPhotoPreview();
    });

    if (dropzone && fileInput) {
      const toggleDrag = (active: boolean) => dropzone.classList.toggle('is-dragover', active);
      dropzone.addEventListener('dragenter', (event) => { event.preventDefault(); toggleDrag(true); });
      dropzone.addEventListener('dragover', (event) => { event.preventDefault(); toggleDrag(true); });
      dropzone.addEventListener('dragleave', () => toggleDrag(false));
      dropzone.addEventListener('drop', (event) => {
        event.preventDefault();
        toggleDrag(false);
        const files = event.dataTransfer?.files;
        if (files?.length) {
          fileInput.files = files;
          syncFileSelection();
        }
      });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (activeStep < steps.length - 1) {
        const invalid = validateContainer(steps[activeStep]);
        if (invalid) {
          invalid.focus();
          return;
        }
        showStep(activeStep + 1);
        return;
      }

      for (let index = 0; index < steps.length; index += 1) {
        const invalid = validateContainer(steps[index]);
        if (invalid) {
          if (index !== activeStep) showStep(index);
          invalid.focus();
          return;
        }
      }

      if (form.dataset.staticForm) {
        const submittedData = new FormData(form);
        const fieldText = (key: string) => String(submittedData.get(key) ?? '').trim();
        const selectedPhoto = fileInput?.files?.[0];
        const messageText = [
          `Richiesta per Idraulica Bertolino`,
          '',
          `Nome: ${fieldText('name')}`,
          `Telefono: ${fieldText('phone')}`,
          `Email: ${fieldText('email')}`,
          `Comune: ${fieldText('city')}`,
          `Servizio: ${fieldText('service')}`,
          `Urgenza: ${fieldText('urgency')}`,
          '',
          'Descrizione:',
          fieldText('description'),
          selectedPhoto ? `\nNota: ho selezionato una foto (${selectedPhoto.name}), posso allegarla qui nella conversazione.` : '',
        ].join('\n');
        const whatsappNumber = form.dataset.whatsapp;
        const contactEmail = form.dataset.email;
        if (whatsappNumber) {
          window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(messageText)}`, '_blank', 'noopener');
        } else if (contactEmail) {
          window.location.href = `mailto:${contactEmail}?subject=${encodeURIComponent(`Richiesta preventivo · ${fieldText('service')}`)}&body=${encodeURIComponent(messageText)}`;
        } else if (status) {
          status.textContent = 'L’invio online non è ancora attivo su questa versione del sito. I recapiti diretti saranno disponibili a breve: intanto i dati compilati restano salvati su questo dispositivo.';
          status.classList.add('is-error');
          return;
        }
        try {
          localStorage.removeItem(DRAFT_KEY);
        } catch {
          void 0;
        }
        form.hidden = true;
        const staticSuccess = document.querySelector<HTMLElement>('[data-quote-success]');
        if (staticSuccess) {
          staticSuccess.hidden = false;
          staticSuccess.focus();
        }
        return;
      }

      const submit = form.querySelector<HTMLButtonElement>('[data-submit]');
      if (submit) {
        submit.disabled = true;
        submit.textContent = 'Invio in corso…';
      }
      if (status) {
        status.textContent = '';
        status.classList.remove('is-error');
      }

      try {
        const response = await fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { Accept: 'application/json' },
        });
        const result = await response.json() as { message?: string; errors?: Array<{ field: string; message: string }> };
        if (!response.ok) {
          if (result.errors?.length) {
            const firstServerField = result.errors[0].field;
            const targetControl = form.querySelector<ValidatableControl>(`[name="${firstServerField}"]`);
            if (targetControl) {
              const stepIdx = steps.findIndex((step) => step.contains(targetControl));
              if (stepIdx >= 0 && stepIdx !== activeStep) showStep(stepIdx);
              setControlError(targetControl, getItalianValidationMessage(targetControl));
              targetControl.focus();
            }
          }
          throw new Error(result.message || 'Non siamo riusciti a inviare il modulo.');
        }

        try {
          localStorage.removeItem(DRAFT_KEY);
        } catch {
          void 0;
        }
        form.hidden = true;
        const success = form.parentElement?.querySelector<HTMLElement>('[data-quote-success]');
        if (success) {
          success.hidden = false;
          success.focus();
        }
      } catch (error) {
        if (status) {
          status.textContent = error instanceof Error ? error.message : 'Errore durante l’invio. Riprova.';
          status.classList.add('is-error');
        }
        if (submit) {
          submit.disabled = false;
          submit.innerHTML = 'Invia la richiesta <span aria-hidden="true">↗</span>';
        }
      }
    });
  });
}

interface CookiePreferences {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
}

const CONSENT_KEY = 'bertolino-cookie-preferences';

function readCookieConsent(): CookiePreferences | null {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value ? JSON.parse(value) as CookiePreferences : null;
  } catch (error) {
    console.warn('Impossibile leggere le preferenze cookie salvate.', error);
    return null;
  }
}

function openCookiePreferences(): void {
  const banner = document.querySelector<HTMLElement>('[data-cookie-banner]');
  const preferences = banner?.querySelector<HTMLElement>('[data-cookie-preferences]');
  if (!banner || !preferences) return;
  banner.hidden = false;
  preferences.hidden = false;
  const settings = banner.querySelector<HTMLButtonElement>('[data-cookie-settings]');
  const necessary = banner.querySelector<HTMLButtonElement>('[data-cookie-necessary]');
  const save = banner.querySelector<HTMLButtonElement>('[data-cookie-save]');
  if (settings) settings.hidden = true;
  settings?.setAttribute('aria-expanded', 'true');
  if (necessary) necessary.hidden = true;
  if (save) save.hidden = false;
  banner.querySelector<HTMLInputElement>('[data-cookie-analytics]')?.focus();
}

function initCookieBanner(): void {
  document.querySelectorAll<HTMLButtonElement>('[data-open-cookie]').forEach((button) => {
    if (button.dataset.ready) return;
    button.dataset.ready = 'true';
    button.addEventListener('click', openCookiePreferences);
  });

  const banner = document.querySelector<HTMLElement>('[data-cookie-banner]');
  if (!banner || banner.dataset.ready) return;
  banner.dataset.ready = 'true';
  const analytics = banner.querySelector<HTMLInputElement>('[data-cookie-analytics]');
  const marketing = banner.querySelector<HTMLInputElement>('[data-cookie-marketing]');
  const settings = banner.querySelector<HTMLButtonElement>('[data-cookie-settings]');
  const necessary = banner.querySelector<HTMLButtonElement>('[data-cookie-necessary]');
  const save = banner.querySelector<HTMLButtonElement>('[data-cookie-save]');

  const stored = readCookieConsent();
  if (stored) {
    if (analytics) analytics.checked = stored.analytics;
    if (marketing) marketing.checked = stored.marketing;
  } else {
    banner.hidden = false;
  }

  settings?.addEventListener('click', openCookiePreferences);

  const persist = (choice: CookiePreferences) => {
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify(choice));
      banner.hidden = true;
    } catch (error) {
      console.error('Impossibile salvare le preferenze cookie.', error);
      const text = banner.querySelector('p');
      if (text) text.textContent = 'Non è stato possibile salvare la scelta. Puoi chiudere questo avviso e continuare a navigare.';
    }
  };

  necessary?.addEventListener('click', () => persist({ necessary: true, analytics: false, marketing: false }));
  save?.addEventListener('click', () => persist({
    necessary: true,
    analytics: analytics?.checked ?? false,
    marketing: marketing?.checked ?? false,
  }));
}

function initZoneSearch(): void {
  document.querySelectorAll<HTMLInputElement>('[data-zone-search]').forEach((input) => {
    if (input.dataset.ready) return;
    input.dataset.ready = 'true';
    const cards = [...document.querySelectorAll<HTMLElement>('[data-zone-card]')];
    const status = document.querySelector<HTMLElement>('[data-zone-status]');
    const empty = document.querySelector<HTMLElement>('[data-zone-empty]');
    const emptyCta = document.querySelector<HTMLAnchorElement>('[data-zone-empty-cta]');
    const apply = () => {
      const query = normalizeSearchText(input.value.trim());
      let visible = 0;
      cards.forEach((card) => {
        const matches = !query || normalizeSearchText(card.dataset.searchText ?? '').includes(query);
        card.hidden = !matches;
        if (matches) {
          visible += 1;
          card.style.opacity = '';
          card.dataset.revealed = 'true';
        }
      });
      if (status) {
        status.textContent = query
          ? `${visible} ${visible === 1 ? 'località trovata' : 'località trovate'}`
          : `${cards.length} località`;
      }
      if (empty) empty.hidden = visible !== 0 || !query;
      if (emptyCta && query) emptyCta.href = withBase(`/contatti?zona=${encodeURIComponent(input.value.trim())}#modulo`);
    };
    input.addEventListener('input', apply);
  });
}

function initFaqSearch(): void {
  document.querySelectorAll<HTMLInputElement>('[data-faq-search]').forEach((input) => {
    if (input.dataset.ready) return;
    input.dataset.ready = 'true';
    const list = document.querySelector<HTMLElement>('[data-faq-list]');
    const items = [...document.querySelectorAll<HTMLDetailsElement>('[data-faq-item]')];
    const status = document.querySelector<HTMLElement>('[data-faq-status]');
    const empty = document.querySelector<HTMLElement>('[data-faq-empty]');
    if (!list || !items.length) return;
    const apply = () => {
      const query = normalizeSearchText(input.value.trim());
      let visible = 0;
      items.forEach((item) => {
        const matches = !query || normalizeSearchText(item.dataset.searchText ?? '').includes(query);
        item.hidden = !matches;
        if (matches) {
          visible += 1;
          if (query) item.open = true;
        }
      });
      if (status) {
        status.textContent = query
          ? `${visible} ${visible === 1 ? 'domanda trovata' : 'domande trovate'}`
          : `${items.length} domande`;
      }
      if (empty) empty.hidden = visible !== 0 || !query;
    };
    input.addEventListener('input', apply);
  });
}

function initReviewCarousel(): void {
  document.querySelectorAll<HTMLElement>('[data-review-carousel]').forEach((carousel) => {
    const slides = [...carousel.querySelectorAll<HTMLElement>('[data-review-slide]')];
    if (carousel.dataset.ready || slides.length < 2) return;
    carousel.dataset.ready = 'true';
    const dots = [...carousel.querySelectorAll<HTMLButtonElement>('[data-review-dot]')];
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let index = 0;
    let timer: number | undefined;

    const show = (nextIndex: number) => {
      index = (nextIndex + slides.length) % slides.length;
      slides.forEach((slide, slideIndex) => {
        slide.hidden = slideIndex !== index;
        slide.classList.toggle('is-active', slideIndex === index);
      });
      dots.forEach((dot, dotIndex) => {
        if (dotIndex === index) dot.setAttribute('aria-current', 'true');
        else dot.removeAttribute('aria-current');
      });
    };
    const stop = () => {
      if (timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      }
    };
    const start = () => {
      if (reducedMotion || timer !== undefined) return;
      timer = window.setInterval(() => {
        if (!document.contains(carousel)) {
          stop();
          return;
        }
        show(index + 1);
      }, 6000);
    };
    const goTo = (nextIndex: number) => {
      stop();
      show(nextIndex);
      start();
    };

    carousel.querySelector<HTMLButtonElement>('[data-review-prev]')?.addEventListener('click', () => goTo(index - 1));
    carousel.querySelector<HTMLButtonElement>('[data-review-next]')?.addEventListener('click', () => goTo(index + 1));
    dots.forEach((dot) => dot.addEventListener('click', () => goTo(Number(dot.dataset.reviewDot))));
    carousel.addEventListener('pointerenter', stop);
    carousel.addEventListener('pointerleave', start);
    carousel.addEventListener('focusin', stop);
    carousel.addEventListener('focusout', start);

    show(0);
    start();
  });
}

function initGallery(): void {
  document.querySelectorAll<HTMLElement>('[data-stock-gallery]').forEach((gallery) => {
    if (gallery.dataset.ready) return;
    gallery.dataset.ready = 'true';
    const root = gallery.parentElement ?? document;
    const items = [...gallery.querySelectorAll<HTMLElement>('[data-gallery-item]')];
    const status = root.querySelector<HTMLElement>('[data-gallery-status]');

    root.querySelectorAll<HTMLButtonElement>('[data-gallery-filter]').forEach((button) => {
      button.addEventListener('click', () => {
        root.querySelectorAll<HTMLButtonElement>('[data-gallery-filter]').forEach((other) => {
          other.setAttribute('aria-pressed', String(other === button));
        });
        const filter = button.dataset.galleryFilter ?? 'all';
        let visible = 0;
        items.forEach((item) => {
          const matches = filter === 'all' || item.dataset.category === filter;
          item.hidden = !matches;
          if (matches) {
            visible += 1;
            item.style.opacity = '';
            item.dataset.revealed = 'true';
          }
        });
        if (status) status.textContent = `${visible} foto`;
      });
    });

    const dialog = root.querySelector<HTMLDialogElement>('[data-lightbox]');
    if (!dialog || dialog.dataset.ready) return;
    dialog.dataset.ready = 'true';
    const image = dialog.querySelector<HTMLImageElement>('[data-lightbox-image]');
    const caption = dialog.querySelector<HTMLElement>('[data-lightbox-caption]');
    const counter = dialog.querySelector<HTMLElement>('[data-lightbox-counter]');
    const prevButton = dialog.querySelector<HTMLButtonElement>('[data-lightbox-prev]');
    const nextButton = dialog.querySelector<HTMLButtonElement>('[data-lightbox-next]');
    let visibleItems: HTMLElement[] = [];
    let index = 0;
    let opener: HTMLElement | undefined;

    const render = () => {
      const item = visibleItems[index];
      const sourceImage = item?.querySelector<HTMLImageElement>('img');
      if (image && sourceImage) {
        image.src = sourceImage.src;
        image.alt = sourceImage.alt;
      }
      if (caption) caption.textContent = item?.querySelector('figcaption strong')?.textContent ?? '';
      if (counter) counter.textContent = `${index + 1} / ${visibleItems.length}`;
      const single = visibleItems.length < 2;
      if (prevButton) prevButton.disabled = single;
      if (nextButton) nextButton.disabled = single;
    };
    const open = (item: HTMLElement, trigger: HTMLElement) => {
      visibleItems = items.filter((candidate) => !candidate.hidden);
      index = Math.max(0, visibleItems.indexOf(item));
      opener = trigger;
      render();
      if (!dialog.open) dialog.showModal();
    };

    items.forEach((item) => {
      item.querySelector<HTMLButtonElement>('[data-lightbox-open]')?.addEventListener('click', (event) => {
        open(item, event.currentTarget as HTMLElement);
      });
    });
    prevButton?.addEventListener('click', () => {
      index = (index - 1 + visibleItems.length) % visibleItems.length;
      render();
    });
    nextButton?.addEventListener('click', () => {
      index = (index + 1) % visibleItems.length;
      render();
    });
    dialog.querySelector<HTMLButtonElement>('[data-lightbox-close]')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => opener?.focus());
  });
}

function initBathroomEstimator(): void {
  document.querySelectorAll<HTMLElement>('[data-bathroom-estimator]').forEach((root) => {
    if (root.dataset.ready) return;
    root.dataset.ready = 'true';
    const area = root.querySelector<HTMLInputElement>('[data-estimator-area]');
    const areaOutput = root.querySelector<HTMLElement>('[data-estimator-area-output]');
    const fixtures = root.querySelector<HTMLSelectElement>('[data-estimator-fixtures]');
    const finish = root.querySelector<HTMLSelectElement>('[data-estimator-finish]');
    const value = root.querySelector<HTMLElement>('[data-estimator-value]');
    const cta = root.querySelector<HTMLAnchorElement>('[data-estimator-cta]');
    if (!area || !fixtures || !finish || !value) return;

    const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
    const roundToHundred = (amount: number) => Math.round(amount / 100) * 100;

    const update = () => {
      const squareMetres = Number(area.value);
      const fixtureCount = Number(fixtures.value);
      const premium = finish.value === 'premium';
      let low = 3800 + squareMetres * 420 + Math.max(0, fixtureCount - 2) * 300;
      let high = 5200 + squareMetres * 680 + Math.max(0, fixtureCount - 2) * 650;
      if (premium) {
        low *= 1.18;
        high *= 1.28;
      }
      low = roundToHundred(low);
      high = roundToHundred(high);
      if (areaOutput) areaOutput.textContent = `${squareMetres} m²`;
      value.textContent = `${euro.format(low)} – ${euro.format(high)}`;
      if (cta) {
        const description = `Ristrutturazione bagno: circa ${squareMetres} m², ${fixtureCount} pezzi sanitari, finitura ${premium ? 'premium' : 'standard'}. Fascia indicativa vista sul sito: ${euro.format(low)}–${euro.format(high)}. Vorrei un sopralluogo per un preventivo preciso.`;
        cta.href = withBase(`/contatti?servizio=Bagno&urgenza=preventivo&problema=${encodeURIComponent(description)}#modulo`);
      }
    };

    [area, fixtures, finish].forEach((control) => {
      control.addEventListener('input', update);
      control.addEventListener('change', update);
    });
    update();
  });
}

function initEmergencyChecklist(): void {
  const STORAGE_KEY = 'bertolino-emergency-checklist';
  document.querySelectorAll<HTMLElement>('[data-emergency-checklist]').forEach((root) => {
    if (root.dataset.ready) return;
    root.dataset.ready = 'true';
    const checks = [...root.querySelectorAll<HTMLInputElement>('[data-emergency-check]')];
    const progress = root.querySelector<HTMLProgressElement>('[data-emergency-progress]');
    const status = root.querySelector<HTMLElement>('[data-emergency-status]');
    const done = root.querySelector<HTMLElement>('[data-emergency-done]');
    if (!checks.length) return;

    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as string[];
      checks.forEach((check) => {
        if (saved.includes(check.dataset.emergencyCheck ?? '')) check.checked = true;
      });
    } catch {
      void 0;
    }

    const update = () => {
      const completed = checks.filter((check) => check.checked).length;
      if (progress) {
        progress.value = completed;
        progress.textContent = `${completed} di ${checks.length}`;
      }
      if (status) status.textContent = `${completed} di ${checks.length} passi completati`;
      if (done) done.hidden = completed !== checks.length;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(checks.filter((check) => check.checked).map((check) => check.dataset.emergencyCheck)));
      } catch {
        void 0;
      }
    };

    checks.forEach((check) => check.addEventListener('change', update));
    update();
  });
}

function initializePage(): void {
  initNavigationState();
  initWaterRipples();
  initHeroParallax();
  initAvailability();
  initReveals();
  initCounters();
  initBeforeAfter();
  initWorkStory();
  initQuoteForm();
  initCookieBanner();
  initZoneSearch();
  initFaqSearch();
  initReviewCarousel();
  initGallery();
  initBathroomEstimator();
  initEmergencyChecklist();
}

initializePage();
document.addEventListener('astro:page-load', initializePage);
document.addEventListener('astro:before-swap', () => {
  waterRippleCleanup?.();
  waterRippleCleanup = undefined;
  heroParallaxCleanup?.();
  heroParallaxCleanup = undefined;
  scrollListenersCleanup?.();
  scrollListenersCleanup = undefined;
  workStoryObserver?.disconnect();
  workStoryObserver = undefined;
  inViewCleanups.forEach((stop) => stop());
  inViewCleanups.clear();
  observedReveals = new WeakSet();
  observedCounters = new WeakSet();
});
