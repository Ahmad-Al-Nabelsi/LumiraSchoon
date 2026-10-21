document.addEventListener('DOMContentLoaded', () => {
  loadSiteLogo();
  loadHeroCarousel();
  loadDynamicMedia();
  loadAnnouncementsPage();
  loadPublishedReviews();
  initQuickReviewForm();
  loadSocialLinks();
  initFloatingWidget();
  trackWebsiteVisit();
});

async function loadSiteLogo() {
  try {
    const res = await fetch('/api/settings');
    const settings = await res.json();
    document.querySelectorAll('.navbar-brand').forEach((brand) => {
      renderNavbarBrand(brand, settings);
    });
    applySiteBranding(settings);
  } catch {
    /* keep default brand text */
  }
}

function renderNavbarBrand(brand, settings) {
  const company = settings.companyName || 'LUMIRAschoon';
  const nameHtml = `
    <span class="navbar-brand-text">
      <span class="brand-primary">LUMIRA</span><span class="brand-secondary">schoon</span>
    </span>
  `;

  const logoHtml = settings.logo
    ? `<img src="${esc(settings.logo)}" alt="${esc(company)}" class="site-logo site-logo-wordmark">`
    : '';

  brand.innerHTML = `${logoHtml}${nameHtml}`;
}

function applySiteBranding(settings) {
  const company = settings.companyName || 'LUMIRAschoon';
  const tagline = settings.tagline || 'Professionele schoonmaak met oog voor detail';

  document.querySelectorAll('.site-footer-company').forEach((el) => {
    el.innerHTML = '<span class="brand-primary">LUMIRA</span><span class="brand-secondary">schoon</span>';
  });

  document.querySelectorAll('.site-footer-desc').forEach((el) => {
    el.textContent = tagline;
  });

  document.querySelectorAll('.site-copyright').forEach((el) => {
    el.textContent = `© ${new Date().getFullYear()} ${company}. Alle rechten voorbehouden.`;
  });

  renderVisitorCount(settings);

  document.querySelectorAll('.site-footer-contact').forEach((el) => {
    el.innerHTML = buildContactListHtml(settings);
  });
}

function renderVisitorCount(settings) {
  document.querySelectorAll('.site-visitor-count').forEach((el) => {
    if (settings.showVisitorCount) {
      const count = Number(settings.visitorCount) || 0;
      el.textContent = `${count.toLocaleString('nl-NL')} bezoekers`;
      el.classList.remove('d-none');
    } else {
      el.textContent = '';
      el.classList.add('d-none');
    }
  });
}

async function trackWebsiteVisit() {
  const SESSION_KEY = 'lumiraVisitSession';
  const isNewSession = !sessionStorage.getItem(SESSION_KEY);
  if (isNewSession) sessionStorage.setItem(SESSION_KEY, '1');

  try {
    const res = await fetch('/api/visits', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session: isNewSession })
    });
    const data = await res.json();
    if (data.visitorCount !== undefined) {
      renderVisitorCount({ showVisitorCount: true, visitorCount: data.visitorCount });
    }
  } catch {
    /* ignore tracking errors */
  }

  const addrEl = document.getElementById('contactAddress');
  if (addrEl && settings.address) {
    const parts = settings.address.split(',').map((p) => p.trim());
    addrEl.innerHTML = parts.join('<br>');
  }
}

const SOCIAL_PLACEHOLDER_PAGE = 'komt-laater.html';

function renderSocialLinks(wrap, settings) {
  wrap.innerHTML = '';
  wrap.innerHTML += `<a href="${SOCIAL_PLACEHOLDER_PAGE}" title="Facebook"><i class="bi bi-facebook"></i></a>`;
  wrap.innerHTML += `<a href="${SOCIAL_PLACEHOLDER_PAGE}" title="Instagram"><i class="bi bi-instagram"></i></a>`;
  if (settings.linkedin) {
    wrap.innerHTML += `<a href="${esc(settings.linkedin)}" target="_blank" rel="noopener" title="LinkedIn"><i class="bi bi-linkedin"></i></a>`;
  }
  if (settings.twitter) {
    wrap.innerHTML += `<a href="${esc(settings.twitter)}" target="_blank" rel="noopener" title="X"><i class="bi bi-twitter-x"></i></a>`;
  }
}

function buildContactListHtml(settings) {
  const items = [];
  if (settings.address) {
    items.push(`<li class="mb-2"><i class="bi bi-geo-alt me-2"></i>${esc(settings.address)}</li>`);
  }
  if (settings.phone) {
    items.push(`<li class="mb-2"><i class="bi bi-telephone me-2"></i><a href="tel:${settings.phone.replace(/\s/g, '')}" class="text-reset">${esc(settings.phone)}</a></li>`);
  }
  if (settings.whatsapp) {
    const wa = settings.whatsapp.replace(/\D/g, '');
    items.push(`<li class="mb-2"><i class="bi bi-whatsapp me-2"></i><a href="https://wa.me/${wa}" class="text-reset" target="_blank" rel="noopener">WhatsApp</a></li>`);
  }
  if (settings.email) {
    items.push(`<li class="mb-2"><i class="bi bi-envelope me-2"></i><a href="mailto:${esc(settings.email)}" class="text-reset">${esc(settings.email)}</a></li>`);
  }
  return items.join('');
}

async function loadHeroCarousel() {
  const wrap = document.getElementById('heroAnnouncementsWrap');
  const carousel = document.getElementById('heroAnnouncements');
  const track = document.getElementById('heroCarouselTrack');
  const dotsEl = document.getElementById('heroCarouselDots');
  if (!wrap || !carousel || !track) return;

  try {
    const res = await fetch('/api/announcements');
    const items = await res.json();

    if (!items.length) {
      wrap.remove();
      return;
    }

    track.innerHTML = items.map((item, i) => {
      const isOffer = item.type === 'offer';
      const date = item.createdAt
        ? new Date(item.createdAt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short', year: 'numeric' })
        : '';
      const cta = item.link
        ? `<a href="${esc(item.link)}" class="hero-slide-link">Meer info <i class="bi bi-arrow-right"></i></a>`
        : '';

      return `
        <article class="hero-carousel-slide ${isOffer ? 'is-offer' : 'is-news'}${i === 0 ? ' active' : ''}" data-index="${i}">
          <div class="hero-slide-header">
            <span class="hero-slide-badge ${isOffer ? 'offer' : 'news'}">${isOffer ? 'Aanbieding' : 'Nieuws'}</span>
            ${date ? `<time class="hero-slide-date">${date}</time>` : ''}
          </div>
          <h3 class="hero-slide-title">${esc(item.title)}</h3>
          <p class="hero-slide-text">${esc(item.text)}</p>
          ${cta}
        </article>`;
    }).join('');

    dotsEl.innerHTML = items.map((_, i) =>
      `<button type="button" class="hero-carousel-dot${i === 0 ? ' active' : ''}" data-index="${i}" aria-label="Slide ${i + 1}"></button>`
    ).join('');

    initHeroCarousel(carousel, items.length);
  } catch {
    wrap.remove();
  }
}

function initHeroCarousel(carousel, total) {
  if (total <= 1) {
    carousel.querySelector('.hero-carousel-prev')?.classList.add('d-none');
    carousel.querySelector('.hero-carousel-next')?.classList.add('d-none');
    carousel.querySelector('.hero-carousel-dots')?.classList.add('d-none');
    return;
  }

  const INTERVAL_MS = 6000;
  let current = 0;
  let timer = null;

  const slides = carousel.querySelectorAll('.hero-carousel-slide');
  const dots = carousel.querySelectorAll('.hero-carousel-dot');
  const prevBtn = carousel.querySelector('.hero-carousel-prev');
  const nextBtn = carousel.querySelector('.hero-carousel-next');

  function goTo(index) {
    current = (index + total) % total;
    slides.forEach((s, i) => s.classList.toggle('active', i === current));
    dots.forEach((d, i) => d.classList.toggle('active', i === current));
  }

  function next() { goTo(current + 1); }
  function prev() { goTo(current - 1); }

  function startAuto() {
    stopAuto();
    timer = setInterval(next, INTERVAL_MS);
  }

  function stopAuto() {
    if (timer) clearInterval(timer);
  }

  prevBtn?.addEventListener('click', () => { prev(); startAuto(); });
  nextBtn?.addEventListener('click', () => { next(); startAuto(); });
  dots.forEach((dot) => {
    dot.addEventListener('click', () => {
      goTo(parseInt(dot.dataset.index, 10));
      startAuto();
    });
  });

  carousel.addEventListener('mouseenter', stopAuto);
  carousel.addEventListener('mouseleave', startAuto);

  startAuto();
}

async function loadDynamicMedia() {
  try {
    const res = await fetch('/api/media');
    const items = await res.json();

    const hero = items.find((m) => m.placement === 'hero' && m.type === 'image');
    if (hero) {
      document.querySelectorAll('.hero').forEach((el) => {
        el.style.backgroundImage = `linear-gradient(135deg, rgba(13, 110, 253, 0.92) 0%, rgba(32, 201, 151, 0.85) 100%), url('${hero.url}')`;
      });
    }

    const aboutImg = items.find((m) => m.placement === 'about' && m.type === 'image');
    if (aboutImg) {
      document.querySelectorAll('[data-media="about"]').forEach((img) => {
        img.src = aboutImg.url;
        img.alt = aboutImg.alt || aboutImg.title;
      });
    }

    const galleryItems = items.filter((m) => m.placement === 'gallery');
    const galleryEl = document.getElementById('mediaGallery');
    if (galleryEl && galleryItems.length) {
      galleryEl.innerHTML = galleryItems.map((m) => {
        if (m.type === 'video') {
          return `
            <div class="col-md-6 col-lg-4 fade-in">
              <div class="gallery-item">
                <video src="${esc(m.url)}" controls preload="metadata" title="${esc(m.title)}"></video>
                <p class="gallery-caption">${esc(m.title)}</p>
              </div>
            </div>`;
        }
        return `
          <div class="col-md-6 col-lg-4 fade-in">
            <div class="gallery-item">
              <img src="${esc(m.url)}" alt="${esc(m.alt || m.title)}" loading="lazy">
              <p class="gallery-caption">${esc(m.title)}</p>
            </div>
          </div>`;
      }).join('');
      galleryEl.closest('section')?.classList.remove('d-none');
      initScrollAnimationsFor(galleryEl.querySelectorAll('.fade-in'));
    }
  } catch {
    /* static fallbacks remain */
  }
}

function initScrollAnimationsFor(elements) {
  if (!elements.length) return;
  const observer = new IntersectionObserver(
    (entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add('visible'); }),
    { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
  );
  elements.forEach((el) => observer.observe(el));
}

function esc(str) {
  if (!str) return '';
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function formatWhatsappDisplay(whatsapp) {
  const digits = whatsapp.replace(/\D/g, '');
  if (digits.startsWith('31') && digits.length >= 11) {
    return `+31 ${digits.slice(2, 3)} ${digits.slice(3)}`;
  }
  return whatsapp.startsWith('+') ? whatsapp : `+${digits}`;
}

async function loadAnnouncementsPage() {
  const listEl = document.getElementById('announcementsList');
  if (!listEl) return;

  try {
    const res = await fetch('/api/announcements');
    const items = await res.json();

    if (!items.length) {
      listEl.innerHTML = `
        <div class="col-12 text-center text-muted py-5 fade-in">
          <i class="bi bi-inbox fs-1 d-block mb-3"></i>
          <p class="mb-0">Er zijn momenteel geen nieuwsberichten of aanbiedingen.</p>
        </div>`;
      return;
    }

    listEl.innerHTML = items.map((item) => {
      const isOffer = item.type === 'offer';
      const date = item.createdAt
        ? new Date(item.createdAt).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })
        : '';
      const cta = item.link
        ? `<a href="${esc(item.link)}" class="btn btn-sm ${isOffer ? 'btn-accent' : 'btn-outline-primary'} rounded-pill mt-3">Meer info</a>`
        : '';

      return `
        <div class="col-md-6 fade-in">
          <article class="announcement-card ${isOffer ? 'announcement-offer' : 'announcement-news'}">
            <div class="announcement-card-header">
              <span class="announcement-badge ${isOffer ? 'offer' : 'news'}">${isOffer ? 'Aanbieding' : 'Nieuws'}</span>
              ${date ? `<time class="announcement-date">${date}</time>` : ''}
            </div>
            <h3 class="announcement-title">${esc(item.title)}</h3>
            <p class="announcement-text">${esc(item.text)}</p>
            ${cta}
          </article>
        </div>`;
    }).join('');

    initScrollAnimationsFor(listEl.querySelectorAll('.fade-in'));
  } catch {
    listEl.innerHTML = `
      <div class="col-12 text-center text-danger py-5">
        <p class="mb-0">Kan berichten niet laden. Probeer het later opnieuw.</p>
      </div>`;
  }
}

async function loadPublishedReviews() {
  const container = document.getElementById('publishedReviews');
  if (!container) return;

  const countEl = document.getElementById('reviewsCount');

  try {
    const res = await fetch('/api/reviews');
    const reviews = await res.json();

    if (countEl) {
      countEl.textContent = reviews.length ? `${reviews.length}` : '0';
    }

    if (!reviews.length) {
      container.innerHTML = `
        <div class="reviews-empty">
          <i class="bi bi-inbox"></i>
          <p>Nog geen beoordelingen. Wees de eerste!</p>
        </div>`;
      return;
    }

    container.innerHTML = reviews.map((r) => {
      const rating = Math.min(5, Math.max(1, parseInt(r.rating, 10) || 5));
      const stars = Array.from({ length: 5 }, (_, i) =>
        `<i class="bi ${i < rating ? 'bi-star-fill' : 'bi-star'}"></i>`
      ).join('');
      const initials = r.name.split(' ').filter(Boolean).map((n) => n[0]).join('').slice(0, 2).toUpperCase() || '?';
      return `
        <article class="review-list-item">
          <div class="review-list-meta">
            <div class="testimonial-avatar review-list-avatar">${esc(initials)}</div>
            <div class="review-list-author">
              <strong>${esc(r.name)}</strong>
              <span class="review-list-stars">${stars}</span>
            </div>
          </div>
          <p class="review-list-text">${esc(r.message)}</p>
        </article>`;
    }).join('');
  } catch {
    container.innerHTML = '<div class="reviews-empty text-danger"><p>Beoordelingen laden mislukt.</p></div>';
    if (countEl) countEl.textContent = '';
  }
}

function initQuickReviewForm() {
  const form = document.getElementById('quickReviewForm');
  if (!form) return;

  const ratingInput = document.getElementById('quickReviewRating');
  const feedback = document.getElementById('quickReviewFeedback');
  const submitBtn = document.getElementById('quickReviewSubmit');

  document.querySelectorAll('#quickStarRating .star-btn').forEach((star) => {
    star.addEventListener('click', () => {
      const value = parseInt(star.dataset.value, 10);
      ratingInput.value = value;
      document.querySelectorAll('#quickStarRating .star-btn').forEach((s, i) => {
        s.classList.toggle('active', i < value);
      });
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('quickReviewName').value.trim();
    const email = document.getElementById('quickReviewEmail').value.trim();
    const message = document.getElementById('quickReviewMessage').value.trim();
    const rating = parseInt(ratingInput.value, 10);

    feedback.classList.add('d-none');

    if (!rating || rating < 1 || rating > 5) {
      showQuickReviewFeedback('Selecteer een beoordeling van 1 tot 5 sterren.', 'danger');
      return;
    }

    const originalHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-1"></span>Verzenden...';

    try {
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'review',
          name,
          email,
          phone: '',
          service: '',
          message,
          rating,
          preferredDate: null
        })
      });

      const data = await response.json();

      if (data.success) {
        showQuickReviewFeedback('Bedankt! Uw beoordeling wordt beoordeeld en daarna gepubliceerd.', 'success');
        form.reset();
        ratingInput.value = '';
        document.querySelectorAll('#quickStarRating .star-btn').forEach((s) => s.classList.remove('active'));
      } else {
        showQuickReviewFeedback(data.error || 'Er is iets misgegaan.', 'danger');
      }
    } catch {
      showQuickReviewFeedback('Kan geen verbinding maken met de server.', 'danger');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }
  });
}

function showQuickReviewFeedback(message, type) {
  const feedback = document.getElementById('quickReviewFeedback');
  if (!feedback) return;
  feedback.className = `quick-review-feedback alert alert-${type} py-2 px-3 small mb-0 mt-2`;
  feedback.textContent = message;
  feedback.classList.remove('d-none');
}

async function loadSocialLinks() {
  try {
    const res = await fetch('/api/settings');
    const s = await res.json();

    const phoneEl = document.getElementById('contactPhone');
    if (phoneEl && s.phone) {
      phoneEl.textContent = s.phone;
    }

    const whatsappRow = document.getElementById('contactWhatsappRow');
    const whatsappEl = document.getElementById('contactWhatsapp');
    if (s.whatsapp && whatsappRow && whatsappEl) {
      whatsappEl.textContent = formatWhatsappDisplay(s.whatsapp);
      whatsappRow.classList.remove('d-none');
    } else if (whatsappRow) {
      whatsappRow.classList.add('d-none');
    }
    const emailEl = document.getElementById('contactEmail');
    if (emailEl && s.email) {
      emailEl.innerHTML = `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>`;
    }

    document.querySelectorAll('.social-links-dynamic').forEach((wrap) => {
      renderSocialLinks(wrap, s);
    });

    window.__siteSettings = s;
    applySiteBranding(s);
  } catch {
    /* defaults remain */
  }
}

function initFloatingWidget() {
  if (document.querySelector('.admin-layout') || document.getElementById('floatingContact')) return;

  const widget = document.createElement('div');
  widget.id = 'floatingContact';
  widget.className = 'floating-contact';
  widget.innerHTML = `
    <div class="floating-contact-menu" id="floatingMenu">
      <a href="contact.html?type=quote" class="floating-menu-item"><i class="bi bi-tag"></i> Offerte</a>
      <a href="contact.html?type=appointment" class="floating-menu-item"><i class="bi bi-calendar"></i> Afspraak</a>
      <a href="contact.html?type=complaint" class="floating-menu-item"><i class="bi bi-exclamation-circle"></i> Klacht</a>
      <a href="about.html#reviewsSection" class="floating-menu-item"><i class="bi bi-star"></i> Beoordeling</a>
      <a href="#" class="floating-menu-item d-none" id="floatWhatsapp"><i class="bi bi-whatsapp"></i> WhatsApp</a>
      <a href="komt-laater.html" class="floating-menu-item" id="floatFacebook"><i class="bi bi-facebook"></i> Facebook</a>
      <a href="komt-laater.html" class="floating-menu-item" id="floatInstagram"><i class="bi bi-instagram"></i> Instagram</a>
    </div>
    <button type="button" class="floating-contact-toggle" id="floatingToggle" aria-label="Contact opties">
      <i class="bi bi-chat-dots"></i>
    </button>`;
  document.body.appendChild(widget);

  const toggle = document.getElementById('floatingToggle');
  const menu = document.getElementById('floatingMenu');
  toggle.addEventListener('click', () => menu.classList.toggle('open'));

  document.addEventListener('click', (e) => {
    if (!widget.contains(e.target)) menu.classList.remove('open');
  });

  setTimeout(() => {
    const s = window.__siteSettings;
    if (!s) return;
    if (s.whatsapp) {
      const wa = document.getElementById('floatWhatsapp');
      wa.href = `https://wa.me/${s.whatsapp.replace(/\D/g, '')}`;
      wa.classList.remove('d-none');
    }
  }, 500);
}
