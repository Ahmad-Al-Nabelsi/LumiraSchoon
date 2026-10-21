const STORAGE_KEY = 'adminToken';
const token = () => sessionStorage.getItem(STORAGE_KEY);

function setToken(value) {
  sessionStorage.setItem(STORAGE_KEY, value);
  localStorage.removeItem(STORAGE_KEY);
}

function clearToken() {
  sessionStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(STORAGE_KEY);
}

async function api(url, options = {}) {
  const headers = { ...options.headers };
  const authToken = token();
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && authToken) {
    clearToken();
    if (!window.location.pathname.includes('login')) {
      window.location.href = 'login.html';
    }
    throw new Error('Unauthorized');
  }
  return { res, data };
}

let toastTimer = null;

function showToast(message, type = 'success', anchor = null) {
  document.querySelectorAll('.admin-toast').forEach((el) => el.remove());
  if (toastTimer) clearTimeout(toastTimer);

  const el = document.createElement('div');
  el.className = `admin-toast alert alert-${type} mb-0 shadow`;
  el.textContent = message;
  document.body.appendChild(el);

  if (anchor) {
    positionToastNearAnchor(el, anchor);
    el.classList.add('admin-toast--anchored');
  } else {
    el.classList.add('admin-toast--fixed');
  }

  toastTimer = setTimeout(() => {
    el.classList.add('admin-toast--hide');
    setTimeout(() => el.remove(), 200);
  }, 2800);
}

function positionToastNearAnchor(el, anchor) {
  const rect = anchor.getBoundingClientRect();
  el.style.left = `${rect.left + rect.width / 2}px`;
  el.style.top = `${rect.top}px`;
}

function formatDate(iso) {
  return new Date(iso).toLocaleDateString('nl-NL', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

function placementLabel(p) {
  return { hero: 'Hero', about: 'Over Ons', gallery: 'Galerij' }[p] || p;
}

// ─── Dashboard init ────────────────────────────────────────────────

if (document.querySelector('.admin-layout')) {
  if (!token()) {
    window.location.href = 'login.html';
  } else {
    initDashboard();
  }
}

async function initDashboard() {
  const { data } = await api('/api/admin/me');
  if (data.success) {
    document.getElementById('adminUserBadge').textContent = data.username;
  }

  document.querySelectorAll('.admin-nav-link[data-tab]').forEach((link) => {
    link.addEventListener('click', async (e) => {
      e.preventDefault();
      const tab = link.dataset.tab;
      document.querySelectorAll('.admin-nav-link[data-tab]').forEach((l) => l.classList.remove('active'));
      link.classList.add('active');
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      document.getElementById(`tab-${tab}`).classList.add('active');

      if (tab === 'notifications') {
        await markAllSubmissionsRead();
      }
      if (tab === 'visits') {
        await loadVisits();
      }
    });
  });

  document.getElementById('logoutBtn').addEventListener('click', async (e) => {
    e.preventDefault();
    await api('/api/admin/logout', { method: 'POST', body: JSON.stringify({}) });
    clearToken();
    window.location.href = 'login.html';
  });

  loadAnnouncements();
  loadMedia();
  loadLogo();
  loadSubmissions();
  loadSocialSettings();
  loadVisits();

  document.getElementById('announcementForm').addEventListener('submit', saveAnnouncement);
  document.getElementById('mediaForm').addEventListener('submit', saveMedia);
  document.getElementById('logoForm').addEventListener('submit', saveLogo);
  document.getElementById('deleteLogoBtn').addEventListener('click', deleteLogo);
  document.getElementById('satisfactionEmailForm').addEventListener('submit', sendSatisfactionEmail);
  document.getElementById('socialForm').addEventListener('submit', saveSocialSettings);
  document.getElementById('visitsForm').addEventListener('submit', saveVisitsSettings);
  document.getElementById('resetVisitsBtn').addEventListener('click', resetVisits);
}

// ─── Announcements ─────────────────────────────────────────────────

async function loadAnnouncements() {
  const { data } = await api('/api/admin/announcements');
  const tbody = document.getElementById('announcementsTable');
  if (!data.length) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-muted text-center">Geen berichten</td></tr>';
    return;
  }
  tbody.innerHTML = data.map((a) => `
    <tr>
      <td><strong>${esc(a.title)}</strong></td>
      <td>${esc(a.text)}</td>
      <td><span class="badge ${a.type === 'offer' ? 'badge-offer' : 'badge-news'}">${a.type === 'offer' ? 'Aanbieding' : 'Nieuws'}</span></td>
      <td>${a.active ? '<span class="text-success">Actief</span>' : '<span class="text-muted">Inactief</span>'}</td>
      <td class="admin-table-actions">
        <div class="admin-table-actions-inner">
          <button class="btn btn-sm btn-outline-primary" onclick="editAnnouncement(${a.id})" title="Bewerken"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-outline-danger" onclick="deleteAnnouncement(${a.id})" title="Verwijderen"><i class="bi bi-trash"></i></button>
        </div>
      </td>
    </tr>
  `).join('');
}

function openAnnouncementForm() {
  document.getElementById('announcementModalTitle').textContent = 'Bericht toevoegen';
  document.getElementById('announcementId').value = '';
  document.getElementById('announcementTitle').value = '';
  document.getElementById('announcementText').value = '';
  document.getElementById('announcementType').value = 'news';
  document.getElementById('announcementLink').value = '';
  document.getElementById('announcementActive').checked = true;
}

async function editAnnouncement(id) {
  const { data } = await api('/api/admin/announcements');
  const item = data.find((a) => a.id === id);
  if (!item) return;

  document.getElementById('announcementModalTitle').textContent = 'Bericht bewerken';
  document.getElementById('announcementId').value = item.id;
  document.getElementById('announcementTitle').value = item.title;
  document.getElementById('announcementText').value = item.text;
  document.getElementById('announcementType').value = item.type;
  document.getElementById('announcementLink').value = item.link || '';
  document.getElementById('announcementActive').checked = item.active;

  new bootstrap.Modal(document.getElementById('announcementModal')).show();
}

async function saveAnnouncement(e) {
  e.preventDefault();
  const id = document.getElementById('announcementId').value;
  const body = {
    title: document.getElementById('announcementTitle').value,
    text: document.getElementById('announcementText').value,
    type: document.getElementById('announcementType').value,
    link: document.getElementById('announcementLink').value,
    active: document.getElementById('announcementActive').checked
  };

  const url = id ? `/api/admin/announcements/${id}` : '/api/admin/announcements';
  const { data } = await api(url, { method: id ? 'PUT' : 'POST', body: JSON.stringify(body) });

  if (data.success) {
    bootstrap.Modal.getInstance(document.getElementById('announcementModal')).hide();
    showToast('Bericht opgeslagen.');
    loadAnnouncements();
  } else {
    showToast(data.error || 'Fout bij opslaan.', 'danger');
  }
}

async function deleteAnnouncement(id) {
  if (!confirm('Weet u zeker dat u dit bericht wilt verwijderen?')) return;
  const { data } = await api(`/api/admin/announcements/${id}`, { method: 'DELETE' });
  if (data.success) {
    showToast('Bericht verwijderd.');
    loadAnnouncements();
  }
}

// ─── Media ─────────────────────────────────────────────────────────

async function loadMedia() {
  const { data } = await api('/api/admin/media');
  const tbody = document.getElementById('mediaTable');
  if (!data.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-muted text-center">Geen media</td></tr>';
    return;
  }
  tbody.innerHTML = data.map((m) => `
    <tr>
      <td>${m.type === 'video'
        ? `<video class="media-preview" src="${esc(m.url)}" muted></video>`
        : `<img class="media-preview" src="${esc(m.url)}" alt="">`}</td>
      <td>${esc(m.title)}</td>
      <td>${m.type === 'video' ? 'Video' : 'Afbeelding'}</td>
      <td>${placementLabel(m.placement)}</td>
      <td>${m.active ? '<span class="text-success">Actief</span>' : '<span class="text-muted">Inactief</span>'}</td>
      <td>
        <button class="btn btn-sm btn-outline-primary me-1" onclick="editMedia(${m.id})"><i class="bi bi-pencil"></i></button>
        <button class="btn btn-sm btn-outline-danger" onclick="deleteMedia(${m.id})"><i class="bi bi-trash"></i></button>
      </td>
    </tr>
  `).join('');
}

function openMediaForm() {
  document.getElementById('mediaModalTitle').textContent = 'Media toevoegen';
  document.getElementById('mediaId').value = '';
  document.getElementById('mediaTitle').value = '';
  document.getElementById('mediaAlt').value = '';
  document.getElementById('mediaType').value = 'image';
  document.getElementById('mediaPlacement').value = 'gallery';
  document.getElementById('mediaOrder').value = '1';
  document.getElementById('mediaFile').value = '';
  document.getElementById('mediaUrl').value = '';
  document.getElementById('mediaActive').checked = true;
}

async function editMedia(id) {
  const { data } = await api('/api/admin/media');
  const item = data.find((m) => m.id === id);
  if (!item) return;

  document.getElementById('mediaModalTitle').textContent = 'Media bewerken';
  document.getElementById('mediaId').value = item.id;
  document.getElementById('mediaTitle').value = item.title;
  document.getElementById('mediaAlt').value = item.alt || '';
  document.getElementById('mediaType').value = item.type;
  document.getElementById('mediaPlacement').value = item.placement;
  document.getElementById('mediaOrder').value = item.order || 1;
  document.getElementById('mediaUrl').value = item.url.startsWith('/uploads/') ? '' : item.url;
  document.getElementById('mediaActive').checked = item.active;

  new bootstrap.Modal(document.getElementById('mediaModal')).show();
}

async function saveMedia(e) {
  e.preventDefault();
  const id = document.getElementById('mediaId').value;
  const formData = new FormData();
  formData.append('title', document.getElementById('mediaTitle').value);
  formData.append('alt', document.getElementById('mediaAlt').value);
  formData.append('type', document.getElementById('mediaType').value);
  formData.append('placement', document.getElementById('mediaPlacement').value);
  formData.append('order', document.getElementById('mediaOrder').value);
  formData.append('active', document.getElementById('mediaActive').checked);
  const file = document.getElementById('mediaFile').files[0];
  if (file) formData.append('file', file);
  const url = document.getElementById('mediaUrl').value;
  if (url) formData.append('url', url);

  const endpoint = id ? `/api/admin/media/${id}` : '/api/admin/media';
  const { data } = await api(endpoint, { method: id ? 'PUT' : 'POST', body: formData });

  if (data.success) {
    bootstrap.Modal.getInstance(document.getElementById('mediaModal')).hide();
    showToast('Media opgeslagen.');
    loadMedia();
  } else {
    showToast(data.error || 'Fout bij opslaan.', 'danger');
  }
}

async function deleteMedia(id) {
  if (!confirm('Weet u zeker dat u dit item wilt verwijderen?')) return;
  const { data } = await api(`/api/admin/media/${id}`, { method: 'DELETE' });
  if (data.success) {
    showToast('Media verwijderd.');
    loadMedia();
  }
}

// ─── Logo ──────────────────────────────────────────────────────────

async function loadLogo() {
  const { data } = await api('/api/settings');
  const preview = document.getElementById('logoPreview');
  if (data.logo) {
    preview.innerHTML = `<img src="${esc(data.logo)}" alt="Logo">`;
  } else {
    preview.innerHTML = '<span class="text-muted small">Geen logo</span>';
  }
}

async function saveLogo(e) {
  e.preventDefault();
  const file = document.getElementById('logoFile').files[0];
  if (!file) {
    showToast('Selecteer een bestand.', 'warning');
    return;
  }
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api('/api/admin/logo', { method: 'PUT', body: formData });
  if (data.success) {
    showToast('Logo opgeslagen.');
    loadLogo();
    document.getElementById('logoFile').value = '';
  } else {
    showToast(data.error || 'Fout bij uploaden.', 'danger');
  }
}

async function deleteLogo() {
  if (!confirm('Logo verwijderen?')) return;
  const { data } = await api('/api/admin/logo', { method: 'DELETE' });
  if (data.success) {
    showToast('Logo verwijderd.');
    loadLogo();
  }
}

function typeLabel(type) {
  return {
    quote: 'Offerte',
    complaint: 'Klacht',
    review: 'Beoordeling',
    appointment: 'Afspraak',
    general: 'Algemeen'
  }[type] || type;
}

function typeBadge(type) {
  const colors = {
    quote: 'bg-primary',
    complaint: 'bg-danger',
    review: 'bg-warning text-dark',
    appointment: 'bg-info text-dark',
    general: 'bg-secondary'
  };
  return `<span class="badge ${colors[type] || 'bg-secondary'}">${typeLabel(type)}</span>`;
}

// ─── Submissions / notifications ───────────────────────────────────

async function loadSubmissions() {
  const { data } = await api('/api/admin/submissions');
  const tbody = document.getElementById('submissionsTable');
  const badge = document.getElementById('unreadBadge');

  if (badge) {
    if (data.unread > 0) {
      badge.textContent = data.unread;
      badge.classList.remove('d-none');
    } else {
      badge.classList.add('d-none');
    }
  }

  if (!data.items?.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="text-muted text-center">Geen meldingen</td></tr>';
    return;
  }

  tbody.innerHTML = data.items.map((s) => {
    const extra = [];
    if (s.rating) extra.push(`${s.rating}★`);
    if (s.preferredDate) extra.push(`Afspraak: ${formatDate(s.preferredDate)}`);
    if (s.service) extra.push(esc(s.service));
    const detail = extra.length ? `<br><small class="text-muted">${extra.join(' · ')}</small>` : '';

    let actions = `<button type="button" class="btn btn-sm btn-outline-secondary me-1" data-action="read" data-id="${s.id}" data-read="${s.read ? 'true' : 'false'}" title="Markeer gelezen">${s.read ? '<i class="bi bi-envelope"></i>' : '<i class="bi bi-envelope-open"></i>'}</button>`;
    if (s.type === 'review') {
      const isPublished = s.published === true;
      actions += `<button type="button" class="btn btn-sm ${isPublished ? 'btn-success' : 'btn-outline-secondary'} me-1" data-action="publish" data-id="${s.id}" data-published="${isPublished ? 'true' : 'false'}" title="${isPublished ? 'Verbergen van website' : 'Tonen op website'}">${isPublished ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>'}</button>`;
    }
    actions += `<button type="button" class="btn btn-sm btn-outline-danger" data-action="delete" data-id="${s.id}" title="Verwijderen"><i class="bi bi-trash"></i></button>`;

    const reviewStatus = s.type === 'review'
      ? (s.published === true ? '<br><span class="text-success">Zichtbaar</span>' : '<br><span class="text-muted">Verborgen</span>')
      : '';

    return `
      <tr class="${s.read ? '' : 'table-warning'}">
        <td class="small">${formatDate(s.createdAt)}</td>
        <td>${typeBadge(s.type)}</td>
        <td>${esc(s.name)}</td>
        <td class="small"><a href="mailto:${esc(s.email)}">${esc(s.email)}</a>${s.phone ? `<br>${esc(s.phone)}` : ''}</td>
        <td class="small">${esc(s.message)}${detail}</td>
        <td class="small">${s.read ? 'Gelezen' : '<strong>Nieuw</strong>'}${reviewStatus}</td>
        <td>${actions}</td>
      </tr>`;
  }).join('');

  bindSubmissionButtons();
}

function bindSubmissionButtons() {
  document.querySelectorAll('#submissionsTable [data-action]').forEach((btn) => {
    btn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleSubmissionAction({ currentTarget: btn, preventDefault: () => {} });
    };
  });
}

async function markAllSubmissionsRead() {
  try {
    await api('/api/admin/submissions/mark-all-read', { method: 'POST', body: JSON.stringify({}) });
    const badge = document.getElementById('unreadBadge');
    if (badge) badge.classList.add('d-none');
    await loadSubmissions();
  } catch {
    loadSubmissions();
  }
}

async function handleSubmissionAction(e) {
  const btn = e.currentTarget || e.target?.closest?.('[data-action]');
  if (!btn?.dataset?.action) return;
  e.preventDefault?.();

  const id = Number(btn.dataset.id);
  const action = btn.dataset.action;
  if (!id) return;

  try {
    if (action === 'read') {
      const read = btn.dataset.read !== 'true';
      const { res, data } = await api(`/api/admin/submissions/${id}/update`, {
        method: 'POST',
        body: JSON.stringify({ read })
      });
      if (!res.ok || !data.success) showToast(data.error || 'Actie mislukt.', 'danger');
      else await loadSubmissions();
    } else if (action === 'publish') {
      if (btn.disabled) return;
      btn.disabled = true;
      const willPublish = btn.dataset.published !== 'true';
      const { res, data } = await api(`/api/admin/submissions/${id}/update`, {
        method: 'POST',
        body: JSON.stringify({ published: willPublish })
      });
      if (res.ok && data.success) {
        showToast(
          willPublish ? 'Zichtbaar op website' : 'Verborgen van website',
          'success',
          btn
        );
        await loadSubmissions();
      } else {
        showToast(data.error || 'Publiceren mislukt.', 'danger', btn);
        btn.disabled = false;
      }
    } else if (action === 'delete') {
      if (!confirm('Melding verwijderen?')) return;
      const { res, data } = await api(`/api/admin/submissions/${id}`, { method: 'DELETE' });
      if (res.ok && data.success) {
        showToast('Melding verwijderd.');
        await loadSubmissions();
      } else {
        showToast(data.error || 'Verwijderen mislukt.', 'danger');
      }
    }
  } catch (err) {
    if (err.message !== 'Unauthorized') {
      showToast('Actie mislukt. Probeer opnieuw.', 'danger');
    }
  }
}

async function markRead(id, read) {
  await api(`/api/admin/submissions/${id}`, { method: 'PUT', body: JSON.stringify({ read }) });
  loadSubmissions();
}

async function togglePublish(id, published) {
  await api(`/api/admin/submissions/${id}`, { method: 'PUT', body: JSON.stringify({ published }) });
  showToast(published ? 'Beoordeling gepubliceerd op website.' : 'Beoordeling verborgen.');
  loadSubmissions();
}

async function deleteSubmission(id) {
  if (!confirm('Melding verwijderen?')) return;
  await api(`/api/admin/submissions/${id}`, { method: 'DELETE' });
  showToast('Melding verwijderd.');
  loadSubmissions();
}

// ─── Satisfaction email ────────────────────────────────────────────

async function sendSatisfactionEmail(e) {
  e.preventDefault();
  const email = document.getElementById('customerEmail').value;
  const customerName = document.getElementById('customerName').value;
  const template = document.getElementById('emailTemplate').value;
  const preview = document.getElementById('emailPreview');

  const { data } = await api('/api/admin/send-satisfaction-email', {
    method: 'POST',
    body: JSON.stringify({ email, customerName, template })
  });

  if (data.success) {
    showToast(data.message);
    preview.classList.add('d-none');
    e.target.reset();
  } else {
    showToast(data.error || 'Verzenden mislukt.', 'danger');
    if (data.preview) {
      preview.classList.remove('d-none');
      preview.innerHTML = `<strong>Voorbeeld (SMTP niet actief):</strong><br><strong>${esc(data.preview.subject)}</strong><br>${esc(data.preview.text)}`;
    }
  }
}

// ─── Social settings ───────────────────────────────────────────────

async function loadSocialSettings() {
  const { data } = await api('/api/settings');
  document.getElementById('setPhone').value = data.phone || '';
  document.getElementById('setEmail').value = data.email || '';
  document.getElementById('setWhatsapp').value = data.whatsapp || '';
  document.getElementById('setFacebook').value = data.facebook || '';
  document.getElementById('setInstagram').value = data.instagram || '';
  document.getElementById('setLinkedin').value = data.linkedin || '';
  document.getElementById('setTwitter').value = data.twitter || '';
}

async function saveSocialSettings(e) {
  e.preventDefault();
  const body = {
    phone: document.getElementById('setPhone').value,
    email: document.getElementById('setEmail').value,
    whatsapp: document.getElementById('setWhatsapp').value,
    facebook: document.getElementById('setFacebook').value,
    instagram: document.getElementById('setInstagram').value,
    linkedin: document.getElementById('setLinkedin').value,
    twitter: document.getElementById('setTwitter').value
  };
  const { data } = await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(body) });
  if (data.success) showToast('Social media instellingen opgeslagen.');
}

// ─── Visits ────────────────────────────────────────────────────────

function renderVisits(data) {
  document.getElementById('visitsTotal').textContent = String(data.total || 0);
  document.getElementById('visitsPageViews').textContent = String(data.pageViews || 0);
  document.getElementById('visitsLastAt').textContent = data.lastVisitAt
    ? formatDate(data.lastVisitAt)
    : '—';
  document.getElementById('showVisitorCount').checked = Boolean(data.showVisitorCount);
}

async function loadVisits() {
  const { data } = await api('/api/admin/visits');
  if (data.success) renderVisits(data);
}

async function saveVisitsSettings(e) {
  e.preventDefault();
  const { data } = await api('/api/admin/visits', {
    method: 'PUT',
    body: JSON.stringify({
      showVisitorCount: document.getElementById('showVisitorCount').checked
    })
  });
  if (data.success) {
    renderVisits(data);
    showToast('Bezoekersinstellingen opgeslagen.');
  }
}

async function resetVisits() {
  if (!confirm('Weet u zeker dat u de bezoekersstatistieken wilt resetten?')) return;
  const { data } = await api('/api/admin/visits', {
    method: 'PUT',
    body: JSON.stringify({ reset: true })
  });
  if (data.success) {
    renderVisits(data);
    showToast('Bezoekersstatistieken gereset.');
  }
}

function esc(str) {
  if (!str) return '';
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}
