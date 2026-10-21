document.addEventListener('DOMContentLoaded', () => {
  initNavbar();
  initScrollAnimations();
  initSubmissionForm();
  initSmoothScroll();
});

function initNavbar() {
  const navbar = document.querySelector('.navbar');
  if (!navbar) return;

  window.addEventListener('scroll', () => {
    if (window.scrollY > 50) {
      navbar.classList.add('shadow-sm');
    } else {
      navbar.classList.remove('shadow-sm');
    }
  });

  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-link').forEach((link) => {
    const href = link.getAttribute('href');
    if (href === currentPage || (currentPage === '' && href === 'index.html')) {
      link.classList.add('active');
    }
  });
}

function initScrollAnimations() {
  const elements = document.querySelectorAll('.fade-in');
  if (!elements.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
        }
      });
    },
    { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
  );

  elements.forEach((el) => observer.observe(el));
}

function initSmoothScroll() {
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const targetId = anchor.getAttribute('href');
      if (targetId === '#') return;

      const target = document.querySelector(targetId);
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
  });
}

function showAlert(message, type = 'success') {
  const existing = document.querySelector('.alert-floating');
  if (existing) existing.remove();

  const alert = document.createElement('div');
  alert.className = `alert alert-${type} alert-floating alert-dismissible fade show`;
  alert.innerHTML = `
    ${message}
    <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
  `;
  document.body.appendChild(alert);

  setTimeout(() => {
    alert.classList.remove('show');
    setTimeout(() => alert.remove(), 300);
  }, 5000);
}

const REQUEST_PLACEHOLDERS = {
  quote: 'Beschrijf uw schoonmaakbehoefte voor een offerte...',
  appointment: 'Vertel ons wanneer en waar u een afspraak wilt...',
  complaint: 'Beschrijf uw klacht zodat wij u kunnen helpen...',
  review: 'Deel uw ervaring met onze service...',
  general: 'Stel uw vraag of bericht...'
};

function setRequestType(type) {
  const form = document.getElementById('submissionForm');
  if (!form) return;

  document.getElementById('requestType').value = type;
  document.querySelectorAll('.request-type-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.type === type);
  });

  const serviceField = document.getElementById('serviceField');
  const dateField = document.getElementById('dateField');
  const ratingField = document.getElementById('ratingField');
  const messageEl = document.getElementById('message');

  serviceField.classList.toggle('d-none', type === 'complaint');
  dateField.classList.toggle('d-none', type !== 'appointment');
  if (ratingField) ratingField.classList.toggle('d-none', type !== 'review');
  messageEl.placeholder = REQUEST_PLACEHOLDERS[type] || REQUEST_PLACEHOLDERS.general;
}

function initSubmissionForm() {
  const form = document.getElementById('submissionForm');
  if (!form) return;

  document.querySelectorAll('.request-type-btn').forEach((btn) => {
    btn.addEventListener('click', () => setRequestType(btn.dataset.type));
  });

  document.querySelectorAll('.star-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ratingInput = document.getElementById('rating');
      if (!ratingInput) return;
      const value = parseInt(btn.dataset.value, 10);
      ratingInput.value = value;
      document.querySelectorAll('.star-btn').forEach((star, i) => {
        star.classList.toggle('active', i < value);
      });
    });
  });

  const urlType = new URLSearchParams(window.location.search).get('type');
  if (urlType === 'review') {
    window.location.replace('about.html#reviewsSection');
    return;
  }
  if (urlType && REQUEST_PLACEHOLDERS[urlType]) {
    setRequestType(urlType);
  } else {
    setRequestType('quote');
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const submitBtn = form.querySelector('button[type="submit"]');
    const originalText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Verzenden...';

    const type = document.getElementById('requestType').value;
    const payload = {
      type,
      name: form.name.value,
      email: form.email.value,
      phone: form.phone.value,
      service: form.service?.value || '',
      message: form.message.value,
      rating: document.getElementById('rating')?.value || null,
      preferredDate: form.preferredDate?.value || null
    };

    try {
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (data.success) {
        showAlert(data.message, 'success');
        form.reset();
        document.querySelectorAll('.star-btn').forEach((s) => s.classList.remove('active'));
        const ratingEl = document.getElementById('rating');
        if (ratingEl) ratingEl.value = '';
        setRequestType(type);
      } else {
        showAlert(data.error || 'Er is iets misgegaan.', 'danger');
      }
    } catch {
      showAlert('Kan geen verbinding maken met de server. Probeer het later opnieuw.', 'danger');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
    }
  });
}
