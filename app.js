const STORAGE_KEY = 'amalan-harian-v1';
const fatiha = [
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
  'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
  'الرَّحْمَٰنِ الرَّحِيمِ',
  'مَالِكِ يَوْمِ الدِّينِ',
  'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ',
  'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ',
  'صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ'
].join('\n');

const starterHabits = [
  { id: 'fatihah', name: 'Surah Al-Fatihah', kind: 'reading', target: 1, reading: fatiha },
  { id: 'istighfar', name: 'Istighfar', kind: 'counter', target: 33, reading: '' },
  { id: 'selawat', name: 'Selawat', kind: 'counter', target: 33, reading: '' }
];
const SESSION_GROUPS = [
  { id: 'any', label: 'Bila-bila masa' },
  { id: 'morning', label: 'Pagi' },
  { id: 'noon', label: 'Tengah hari' },
  { id: 'afternoon', label: 'Petang' },
  { id: 'night', label: 'Malam' }
];

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && Array.isArray(saved.habits) && saved.history && typeof saved.history === 'object') {
      return { habits: saved.habits, history: saved.history, reminder: saved.reminder || { enabled: false, time: '20:00' } };
    }
  } catch (error) { console.warn('Rekod app tidak dapat dibaca.', error); }
  return { habits: starterHabits.map(habit => ({ ...habit })), history: {}, reminder: { enabled: false, time: '20:00' } };
}

let state = loadState();
let editingId = null;
let currentImages = [];
let viewerImages = [];
let viewerIndex = 0;
let toastTimer;
let deferredInstallPrompt = null;
const MAX_READING_IMAGES = 8;
const $ = selector => document.querySelector(selector);
const todayKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const todayCounts = () => state.history[todayKey()] || {};
const groupIdFor = habit => habit.session === 'custom' && habit.time ? `custom:${habit.time}` : SESSION_GROUPS.some(group => group.id === habit.session) ? habit.session : 'any';
const groupLabelFor = groupId => groupId.startsWith('custom:') ? `Waktu ${groupId.slice(7)}` : SESSION_GROUPS.find(group => group.id === groupId)?.label || 'Bila-bila masa';
const safeColor = value => /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#6f9b7b';

function saveState() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function showToast(message) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
}
function dateAtOffset(offset) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return date;
}
function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function completedForDay(key) {
  const counts = state.history[key] || {};
  return state.habits.filter(habit => (counts[habit.id] || 0) >= habit.target).length;
}
function currentStreak() {
  let offset = completedForDay(todayKey()) > 0 ? 0 : -1;
  let streak = 0;
  while (completedForDay(dateKey(dateAtOffset(offset))) > 0) { streak += 1; offset -= 1; }
  return streak;
}
function renderHeader() {
  $('#todayLabel').textContent = new Intl.DateTimeFormat('ms-MY', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  $('#streakCount').textContent = currentStreak();
}
function renderSummary() {
  const completed = completedForDay(todayKey());
  const total = state.habits.length;
  const percent = total ? Math.round(completed / total * 100) : 0;
  $('#doneCount').textContent = completed;
  $('#habitCount').textContent = total;
  $('#progressFill').style.width = `${percent}%`;
  $('#progressTrack').setAttribute('aria-valuenow', String(percent));
  $('#dailyNote').textContent = total === 0 ? 'Tambah amalan pertama anda untuk bermula.' : completed === total ? 'Alhamdulillah, semua amalan hari ini selesai.' : completed > 0 ? 'Bagus, teruskan langkah kecil anda.' : 'Mulakan dengan satu amalan yang baik.';
}
function renderHabits() {
  const list = $('#habitList');
  const counts = todayCounts();
  if (!state.habits.length) {
    list.innerHTML = '<div class="empty-state">Senarai anda masih kosong. Tekan <strong>Tambah</strong> untuk cipta amalan pertama.</div>';
    return;
  }
  const grouped = new Map();
  for (const group of SESSION_GROUPS) grouped.set(group.id, []);
  for (const habit of state.habits) {
    const key = groupIdFor(habit);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(habit);
  }
  const orderedGroups = [
    ...SESSION_GROUPS.map(group => [group.id, grouped.get(group.id)]),
    ...Array.from(grouped.entries()).filter(([key]) => key.startsWith('custom:')).sort(([a], [b]) => a.localeCompare(b))
  ].filter(([, habits]) => habits?.length);

  list.innerHTML = orderedGroups.map(([key, habits]) => {
    const cards = habits.map((habit, index) => {
      const count = Number(counts[habit.id]) || 0;
      const done = count >= habit.target;
      const icon = habit.kind === 'reading' ? '۞' : '◌';
      const images = Array.isArray(habit.images) && habit.images.length ? habit.images : habit.image ? [habit.image] : [];
      const imageMarkup = images.map((image, imageIndex) => `<button class="reading-image-open" data-action="view-image" data-id="${escapeHtml(habit.id)}" data-image-index="${imageIndex}" type="button" aria-label="Buka gambar ${imageIndex + 1} dengan paparan besar"><img class="reading-image" src="${escapeHtml(image)}" alt="Gambar bacaan ${imageIndex + 1}: ${escapeHtml(habit.name)}"></button>`).join('');
      const textMarkup = habit.reading ? `<p class="reading-text">${escapeHtml(habit.reading)}</p>` : '';
      const imageHint = images.length ? '<p class="image-viewer-hint">Tekan gambar untuk buka paparan besar.</p>' : '';
      const reading = habit.kind === 'reading' && (habit.reading || images.length) ? `<button class="reading-toggle" data-action="reading" data-id="${escapeHtml(habit.id)}" type="button" aria-expanded="false">Buka bacaan <span aria-hidden="true">⌄</span></button><div class="reading-panel" data-reading="${escapeHtml(habit.id)}" hidden><div class="reading-image-list">${imageMarkup}</div>${imageHint}${textMarkup}</div>` : '';
      return `<article class="habit-card${done ? ' is-done' : ''}" data-habit="${escapeHtml(habit.id)}" style="--habit-color:${safeColor(habit.color)}">
        <div class="habit-main"><div class="habit-icon" aria-hidden="true">${icon}</div><div class="habit-info"><h3 class="habit-title">${escapeHtml(habit.name)}</h3><p class="habit-meta">${habit.kind === 'reading' ? 'Bacaan' : 'Sasaran'} · ${habit.target} ${habit.kind === 'reading' ? 'kali' : 'kiraan'}</p>${reading}</div><div class="count-box"><strong>${count}</strong><span>/ ${habit.target}</span></div></div>
        <div class="habit-actions"><button class="count-button" data-action="increment" data-id="${escapeHtml(habit.id)}" type="button">${done ? '✓ Selesai · tambah kiraan' : habit.kind === 'reading' ? '✓ Tandakan selesai' : '＋ Tambah kiraan'}</button><button class="small-action" data-action="decrement" data-id="${escapeHtml(habit.id)}" type="button" aria-label="Undur kiraan" ${count === 0 ? 'disabled' : ''}>−</button><button class="small-action" data-action="up" data-id="${escapeHtml(habit.id)}" type="button" aria-label="Naikkan susunan" ${index === 0 ? 'disabled' : ''}>↑</button><button class="small-action" data-action="down" data-id="${escapeHtml(habit.id)}" type="button" aria-label="Turunkan susunan" ${index === habits.length - 1 ? 'disabled' : ''}>↓</button><button class="small-action" data-action="edit" data-id="${escapeHtml(habit.id)}" type="button" aria-label="Edit amalan">✎</button><button class="small-action" data-action="delete" data-id="${escapeHtml(habit.id)}" type="button" aria-label="Padam amalan">×</button></div>
        </article>`;
    }).join('');
    return `<section class="habit-group"><div class="habit-group-heading"><h3>${escapeHtml(groupLabelFor(key))}</h3><span>${habits.length} amalan</span></div><div class="habit-group-list">${cards}</div></section>`;
  }).join('');
}
function renderWeek() {
  const card = $('#weekCard');
  const days = Array.from({ length: 7 }, (_, index) => dateAtOffset(index - 6));
  const maximum = Math.max(1, ...days.map(date => completedForDay(dateKey(date))));
  card.innerHTML = days.map(date => {
    const key = dateKey(date);
    const value = completedForDay(key);
    const height = value ? Math.max(9, Math.round(value / maximum * 100)) : 4;
    const isToday = key === todayKey();
    return `<div class="day-column${isToday ? ' today' : ''}" aria-label="${escapeHtml(new Intl.DateTimeFormat('ms-MY', { day: 'numeric', month: 'short' }).format(date))}: ${value} amalan selesai"><span>${new Intl.DateTimeFormat('ms-MY', { weekday: 'narrow' }).format(date)}</span><div class="day-bar-wrap"><div class="day-bar" style="height:${height}%"></div></div><span class="day-value">${value}</span></div>`;
  }).join('');
}
function render() {
  renderHeader(); renderSummary(); renderHabits(); renderWeek();
  $('#reminderToggle').checked = Boolean(state.reminder.enabled);
  $('#reminderTime').value = state.reminder.time || '20:00';
}
function ensureToday() {
  const key = todayKey();
  if (!state.history[key]) state.history[key] = {};
  return state.history[key];
}
function openHabitDialog(habit = null) {
  editingId = habit?.id || null;
  currentImages = Array.isArray(habit?.images) ? [...habit.images] : habit?.image ? [habit.image] : [];
  $('#dialogTitle').textContent = habit ? 'Edit amalan' : 'Amalan baharu';
  $('#habitName').value = habit?.name || '';
  $('#habitKind').value = habit?.kind || 'counter';
  $('#habitTarget').value = habit?.target || 33;
  $('#habitSession').value = groupIdFor(habit || { session: 'any' }).startsWith('custom:') ? 'custom' : habit?.session || 'any';
  $('#habitTime').value = habit?.time || '';
  $('#habitColor').value = safeColor(habit?.color);
  $('#habitReading').value = habit?.reading || '';
  updateCustomTimeField();
  updateReadingImagePreview();
  $('#habitDialog').showModal();
  $('#habitName').focus();
}

function updateCustomTimeField() {
  const isCustom = $('#habitSession').value === 'custom';
  $('#customTimeField').hidden = !isCustom;
  $('#habitTime').required = isCustom;
}

function openImageViewer(habit, imageIndex) {
  viewerImages = Array.isArray(habit.images) && habit.images.length ? [...habit.images] : habit.image ? [habit.image] : [];
  if (!viewerImages.length) return;
  viewerIndex = Math.max(0, Math.min(imageIndex, viewerImages.length - 1));
  updateImageViewer();
  $('#imageViewerDialog').showModal();
}

function updateImageViewer() {
  $('#viewerImage').src = viewerImages[viewerIndex];
  $('#viewerImage').alt = `Gambar bacaan ${viewerIndex + 1} daripada ${viewerImages.length}`;
  $('#imageViewerCount').textContent = `${viewerIndex + 1} / ${viewerImages.length}`;
  $('#previousImage').disabled = viewerImages.length < 2;
  $('#nextImage').disabled = viewerImages.length < 2;
}

function moveViewerImage(direction) {
  if (!viewerImages.length) return;
  viewerIndex = (viewerIndex + direction + viewerImages.length) % viewerImages.length;
  updateImageViewer();
  $('#imageViewerDialog').scrollTop = 0;
}

$('#previousImage').addEventListener('click', () => moveViewerImage(-1));
$('#nextImage').addEventListener('click', () => moveViewerImage(1));
$('#closeImageViewer').addEventListener('click', () => $('#imageViewerDialog').close());
$('#imageViewerDialog').addEventListener('click', event => {
  if (event.target === $('#imageViewerDialog')) $('#imageViewerDialog').close();
});
$('#imageViewerDialog').addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') moveViewerImage(-1);
  if (event.key === 'ArrowRight') moveViewerImage(1);
});

function updateReadingImagePreview() {
  $('#readingImagePreviews').innerHTML = currentImages.map((image, index) => `<div class="reading-image-preview"><img src="${escapeHtml(image)}" alt="Pratonton gambar ${index + 1}"><button class="remove-image-button" data-remove-image="${index}" type="button" aria-label="Buang gambar ${index + 1}">×</button></div>`).join('');
  $('#imagePasteHint').textContent = currentImages.length ? `${currentImages.length} daripada ${MAX_READING_IMAGES} gambar dipilih. Pilih lagi atau buang gambar yang tidak diperlukan.` : 'Pilih satu atau beberapa gambar dari galeri. Anda juga boleh tampal gambar dari clipboard.';
}

async function compressReadingImage(blob) {
  if (!blob) return null;
  if (!window.createImageBitmap) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.76);
}

async function addReadingImages(files) {
  const available = MAX_READING_IMAGES - currentImages.length;
  if (available <= 0) {
    showToast(`Maksimum ${MAX_READING_IMAGES} gambar bagi satu amalan.`);
    return;
  }
  const selected = Array.from(files).slice(0, available);
  let added = 0;
  for (const file of selected) {
    try {
      const image = await compressReadingImage(file);
      if (image) { currentImages.push(image); added += 1; }
    } catch { /* Continue with the remaining selected images. */ }
  }
  updateReadingImagePreview();
  if (added) showToast(`${added} gambar ditambah.`);
  else showToast('Gambar tidak dapat dibaca. Cuba pilih gambar lain.');
  if (files.length > available) showToast(`Maksimum ${MAX_READING_IMAGES} gambar. ${added} gambar ditambah.`);
}

async function pasteReadingImage() {
  try {
    if (!navigator.clipboard?.read) {
      showToast('Pelayar ini belum menyokong tampal gambar. Tampal imej pada ruang teks jika boleh.');
      return;
    }
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imageType = item.types.find(type => type.startsWith('image/'));
      if (imageType) {
        await addReadingImages([await item.getType(imageType)]);
        return;
      }
    }
    showToast('Clipboard belum ada gambar. Salin gambar dahulu, kemudian cuba lagi.');
  } catch {
    showToast('Akses clipboard tidak dibenarkan. Cuba tampal gambar pada ruang teks di atas.');
  }
}

$('#pasteImageButton').addEventListener('click', pasteReadingImage);
$('#chooseReadingImages').addEventListener('click', () => $('#readingImageFiles').click());
$('#readingImageFiles').addEventListener('change', async event => {
  await addReadingImages(event.target.files);
  event.target.value = '';
});
$('#readingImagePreviews').addEventListener('click', event => {
  const button = event.target.closest('[data-remove-image]');
  if (!button) return;
  currentImages.splice(Number(button.dataset.removeImage), 1);
  updateReadingImagePreview();
});
$('#habitReading').addEventListener('paste', event => {
  const imageItem = Array.from(event.clipboardData?.items || []).find(item => item.type.startsWith('image/'));
  if (!imageItem) return;
  event.preventDefault();
  addReadingImages([imageItem.getAsFile()]);
});

$('#habitKind').addEventListener('change', () => {
  if ($('#habitKind').value === 'reading' && Number($('#habitTarget').value) === 33) $('#habitTarget').value = 1;
  if ($('#habitKind').value === 'counter' && Number($('#habitTarget').value) === 1) $('#habitTarget').value = 33;
});
$('#habitSession').addEventListener('change', updateCustomTimeField);
$('#habitForm').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('#habitName').value.trim();
  const kind = $('#habitKind').value;
  const target = Math.max(1, Math.min(9999, Number($('#habitTarget').value) || 1));
  const session = $('#habitSession').value;
  const time = session === 'custom' ? $('#habitTime').value : '';
  const color = safeColor($('#habitColor').value);
  const reading = $('#habitReading').value.trim();
  if (!name) return;
  if (editingId) {
    const habit = state.habits.find(item => item.id === editingId);
    delete habit.image;
    Object.assign(habit, { name, kind, target, reading, session, time, color, images: [...currentImages] });
  } else {
    const id = crypto.randomUUID ? crypto.randomUUID() : `habit-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    state.habits.push({ id, name, kind, target, reading, session, time, color, images: [...currentImages] });
  }
  saveState(); render(); $('#habitDialog').close();
  showToast(editingId ? 'Amalan dikemas kini.' : 'Amalan ditambah.');
});
$('#addHabitButton').addEventListener('click', () => openHabitDialog());
$('#cancelDialog').addEventListener('click', () => $('#habitDialog').close());
$('#closeDialog').addEventListener('click', () => $('#habitDialog').close());

$('#habitList').addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action, id } = button.dataset;
  const index = state.habits.findIndex(habit => habit.id === id);
  if (index < 0) return;
  const habit = state.habits[index];
  if (action === 'increment') {
    const counts = ensureToday(); counts[id] = (Number(counts[id]) || 0) + 1;
  } else if (action === 'decrement') {
    const counts = ensureToday(); counts[id] = Math.max(0, (Number(counts[id]) || 0) - 1);
  } else if (action === 'up' || action === 'down') {
    const groupedItems = state.habits.filter(item => groupIdFor(item) === groupIdFor(habit));
    const groupIndex = groupedItems.findIndex(item => item.id === id);
    const swapWith = action === 'up' ? groupIndex - 1 : groupIndex + 1;
    if (swapWith < 0 || swapWith >= groupedItems.length) return;
    const otherIndex = state.habits.findIndex(item => item.id === groupedItems[swapWith].id);
    [state.habits[index], state.habits[otherIndex]] = [state.habits[otherIndex], state.habits[index]];
  } else if (action === 'edit') { openHabitDialog(habit); return;
  } else if (action === 'view-image') {
    openImageViewer(habit, Number(button.dataset.imageIndex));
    return;
  } else if (action === 'delete') {
    if (!confirm(`Padam amalan “${habit.name}”? Rekod lama amalan ini akan kekal tersimpan.`)) return;
    state.habits.splice(index, 1);
  } else if (action === 'reading') {
    const panel = $('#habitList').querySelector(`[data-reading="${CSS.escape(id)}"]`);
    const isOpen = !panel.hidden; panel.hidden = isOpen;
    button.setAttribute('aria-expanded', String(!isOpen));
    button.innerHTML = isOpen ? 'Buka bacaan <span aria-hidden="true">⌄</span>' : 'Tutup bacaan <span aria-hidden="true">⌃</span>';
    return;
  }
  saveState(); render();
});

$('#reminderTime').addEventListener('change', () => {
  state.reminder.time = $('#reminderTime').value || '20:00'; saveState(); showToast('Waktu peringatan disimpan.');
});
$('#reminderToggle').addEventListener('change', async () => {
  if ($('#reminderToggle').checked) {
    if (!('Notification' in window)) { $('#reminderToggle').checked = false; showToast('Pelayar ini belum menyokong notifikasi.'); return; }
    const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
    if (permission !== 'granted') { $('#reminderToggle').checked = false; showToast('Benarkan notifikasi dalam tetapan pelayar untuk mengaktifkan peringatan.'); return; }
  }
  state.reminder.enabled = $('#reminderToggle').checked;
  state.reminder.time = $('#reminderTime').value || '20:00'; saveState();
  showToast(state.reminder.enabled ? `Peringatan diaktifkan pada ${state.reminder.time}.` : 'Peringatan dimatikan.');
});

let notifiedDate = localStorage.getItem(`${STORAGE_KEY}-reminder-sent`);
async function checkReminder() {
  if (!state.reminder.enabled || !('Notification' in window) || Notification.permission !== 'granted') return;
  const now = new Date();
  const key = todayKey();
  const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (time < state.reminder.time || notifiedDate === key) return;
  notifiedDate = key;
  localStorage.setItem(`${STORAGE_KEY}-reminder-sent`, key);
  const title = 'Masa untuk Amalan Harian';
  const options = { body: 'Luangkan seketika untuk amalan anda hari ini.', icon: './icon.svg', badge: './icon.svg', tag: 'amalan-harian-reminder' };
  try {
    const registration = await navigator.serviceWorker?.ready;
    if (registration?.showNotification) await registration.showNotification(title, options);
    else new Notification(title, options);
  } catch { showToast('Masa untuk amalan anda hari ini.'); }
}

$('#backupButton').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ ...state, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = `amalan-harian-${todayKey()}.json`; link.click();
  URL.revokeObjectURL(url); showToast('Salinan rekod dimuat turun.');
});
$('#installButton').addEventListener('click', async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt(); await deferredInstallPrompt.userChoice; deferredInstallPrompt = null; $('#installButton').hidden = true;
  } else showToast('Safari: tekan Kongsi → Add to Home Screen. Android: buka menu ⋮ → Install app.');
});
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); deferredInstallPrompt = event; });
window.addEventListener('appinstalled', () => { deferredInstallPrompt = null; $('#installButton').hidden = true; });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => console.warn('App luar talian tidak tersedia.', error)));
}
render();
setInterval(checkReminder, 30_000);
