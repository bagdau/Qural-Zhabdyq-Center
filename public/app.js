'use strict';

const $ = id => document.getElementById(id);
const state = { assets: [], checks: [], current: null, editingId: null, user: null, origin: '', view: 'dashboard' };
const icons = {
  box: '<path d="m12 3 9 5v8l-9 5-9-5V8l9-5ZM3 8l9 5 9-5M12 13v8M7.5 5.5l9 5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  monitor: '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 17v4m-4 0h8"/>',
  scan: '<path d="M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M3 12h18"/>',
  journal: '<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 8h7m-7 4h7m-7 4h4M3 7h3m-3 5h3m-3 5h3"/>',
  settings: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="8" cy="7" r="2" fill="var(--surface)"/><circle cx="16" cy="12" r="2" fill="var(--surface)"/><circle cx="10" cy="17" r="2" fill="var(--surface)"/>',
  moon: '<path d="M20.8 14.1A9 9 0 0 1 9.9 3.2 9 9 0 1 0 20.8 14.1Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6-6-6 6 6 6"/>',
  building: '<path d="M3 21h18M6 21V5l12-2v18M10 8h1m3 0h1m-5 4h1m3 0h1m-5 4h1m3 0h1"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  warning: '<path d="M10.3 4.7a2 2 0 0 1 3.4 0l7.1 12.4A2 2 0 0 1 19 20H5a2 2 0 0 1-1.8-2.9l7.1-12.4ZM12 9v4m0 3h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  download: '<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  camera: '<path d="M4 6h4l2-3h4l2 3h4a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="3.5"/>',
  edit: '<path d="m14 5 5 5M4 20l5-1L21 7l-4-4L5 15l-1 5Z"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  print: '<path d="M7 8V3h10v5M7 17H3V8h18v9h-4M7 14h10v7H7zm10-3h1"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5V4H4v12h1"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h1m3 0h1m3 0h1m3 0h1M7 14h10"/>',
  mouse: '<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 6v4"/>'
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}
function paintIcons(root) {
  root.querySelectorAll('[data-icon]').forEach(element => {
    element.innerHTML = icon(element.dataset.icon);
  });
}

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const dateFormat = new Intl.DateTimeFormat('kk-KZ', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const formatDate = date => date && Number.isFinite(Date.parse(date)) ? dateFormat.format(new Date(date)) : '—';
const assetPath = id => '/computer/' + encodeURIComponent(id);
const apiPath = id => '/api/assets/' + encodeURIComponent(id);
const sampleAsset = asset => ['systemSerial', 'monitorSerial', 'keyboardSerial', 'mouseSerial']
  .some(key => /^DEMO-/i.test(asset[key] || ''));
const sampleLabel = '<span class="sample">Сынақ дерегі</span>';

function notice(element, message, error = false) {
  element.textContent = message;
  element.classList.toggle('error', error);
  element.hidden = !message;
}
function notify(message, error = false) {
  notice($('alert'), message, error);
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => { $('alert').hidden = true; }, 6500);
}
let sessionVersion = 0;
let refreshSession;
const sessionEvents = typeof BroadcastChannel === 'function' ? new BroadcastChannel('campusasset-session') : null;

async function fetchApi(url, options = {}) {
  const headers = new Headers(options.headers);
  if (options.body) headers.set('Content-Type', 'application/json');
  if (options.method && options.method !== 'GET') headers.set('X-CampusAsset-Request', '1');
  return fetch(url, { ...options, headers, cache: 'no-store', credentials: 'same-origin' });
}
async function readApi(response, asBlob = false) {
  if (response.ok && asBlob) return response.blob();
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(new Error(data.error || 'Сұрауды орындау мүмкін болмады.'), { status: response.status });
  }
  return data;
}
async function request(url, options = {}, asBlob = false) {
  const version = sessionVersion;
  let response = await fetchApi(url, options);
  if (response.status === 401 && state.user && version === sessionVersion) {
    try {
      await renewSession();
    } catch (error) {
      if (version === sessionVersion && [401, 403].includes(error.status)) lockSession(error.message);
      throw error;
    }
    if (version === sessionVersion) response = await fetchApi(url, options);
  }
  const data = await readApi(response, asBlob);
  if (version !== sessionVersion) throw Error('Сессия өзгерді.');
  return data;
}
function renewSession() {
  if (!refreshSession) {
    const version = sessionVersion;
    refreshSession = fetchApi('/api/auth/refresh', { method: 'POST' }).then(response => readApi(response))
      .then(({ user }) => {
        if (state.user && version === sessionVersion) showAccount(user);
        return user;
      }).finally(() => { refreshSession = null; });
  }
  return refreshSession;
}
function showAccount(user) {
  state.user = user;
  $('accountName').textContent = user.email;
  $('accountRole').textContent = user.role === 'admin' ? 'Әкімші' : 'Мұғалім';
  $('checkForm').elements.namedItem('inspector').value = user.name;
  document.querySelectorAll('[data-admin]').forEach(element => { element.hidden = user.role !== 'admin'; });
}
function lockSession(message = '') {
  ++sessionVersion;
  ++routeVersion;
  state.user = null;
  state.current = null;
  state.assets = [];
  state.checks = [];
  state.origin = '';
  passportChecks = [];
  void stopCamera();
  $('workspace').hidden = $('sidebar').hidden = true;
  $('loginScreen').hidden = false;
  $('loginForm').querySelector('button').disabled = false;
  $('loginForm').reset();
  for (const id of ['editDialog', 'qrDialog']) if ($(id).open) $(id).close();
  for (const id of ['assetDetails', 'detailChecks', 'detailStatus', 'detailTitle', 'detailSub',
    'assetList', 'recentChecks', 'journalList', 'alert', 'accountName', 'accountRole']) $(id).replaceChildren();
  for (const id of ['assetForm', 'checkForm', 'manualForm']) $(id).reset();
  clearQrImage();
  for (const id of ['qrLabelId', 'qrLabelRoom', 'qrBaseHint', 'sampleSummary', 'dashboardSampleText', 'resultCount']) $(id).textContent = '';
  for (const id of ['totalCount', 'roomCount', 'checksCount', 'repairCount']) $(id).textContent = '—';
  $('dashboardSamples').hidden = true;
  $('roomFilter').replaceChildren(new Option('Барлық кабинеттер', ''));
  $('search').value = $('statusFilter').value = $('qrLink').value = '';
  document.title = 'Жүйеге кіру — Qural-Zhabdyq Center';
  notice($('loginError'), message, true);
}
async function loadWorkspace(user) {
  showAccount(user);
  $('loginScreen').hidden = true;
  $('workspace').hidden = $('sidebar').hidden = false;
  if (location.pathname.startsWith('/computer/')) showView('registry');
  void route();
  const version = sessionVersion;
  try {
    await refresh();
  } catch (error) {
    if (version !== sessionVersion) return;
    for (const id of ['recentChecks', 'journalList', 'assetList']) {
      $(id).innerHTML = empty('warning', 'Деректерді жүктеу мүмкін болмады.');
    }
    notify(error.message, true);
  }
  if (version !== sessionVersion) return;
  try {
    const config = await request('/api/qr-origins');
    state.origin = config.origins[0];
    $('qrBaseHint').textContent = state.origin;
  } catch {
    $('qrBaseHint').textContent = 'QR мекенжайын жүктеу мүмкін болмады.';
  }
}
async function restoreSession() {
  try {
    const response = await fetchApi('/api/auth/session');
    const user = response.status === 401 ? await renewSession() : (await readApi(response)).user;
    await loadWorkspace(user);
  } catch (error) {
    lockSession(error.status === 401 ? '' : error.message);
  }
}
function badge(status) {
  const kind = ['Жұмыс істейді', 'Сәйкес'].includes(status) ? 'ok'
    : ['Жөндеу қажет', 'Ақау анықталды', 'Құрылғы жетіспейді'].includes(status) ? 'warn' : 'off';
  return `<span class="pill ${kind}">${escapeHTML(status)}</span>`;
}
function empty(iconName, title) {
  return `<div class="empty"><span class="tile">${icon(iconName)}</span><p>${title}</p></div>`;
}
function table(columns, rows) {
  return `<div class="table-wrap"><table><thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map((cell, index) => `<td data-label="${columns[index]}">${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function renderRegistry() {
  const query = $('search').value.toLowerCase().trim();
  const room = $('roomFilter').value;
  const status = $('statusFilter').value;
  const assets = state.assets.filter(asset => (!room || asset.room === room)
    && (!status || asset.status === status)
    && (!query || Object.values(asset).some(value => String(value ?? '').toLowerCase().includes(query))));
  $('assetList').innerHTML = assets.length ? table(['Компьютер', 'Кабинет', 'Процессор', 'Жағдайы'], assets.map(asset => [
    `<div class="asset-name"><span class="tile">${icon('monitor')}</span><div><a data-asset href="${assetPath(asset.id)}">${escapeHTML(asset.name)}${icon('arrow')}</a>
      <div class="asset-meta"><span class="mono">${escapeHTML(asset.id)}</span>${sampleAsset(asset) ? sampleLabel : ''}</div></div></div>`,
    `<strong>${escapeHTML(asset.room)}</strong><small>${escapeHTML(asset.building)}</small>`, escapeHTML(asset.cpu || '—'), badge(asset.status)
  ])) : empty('search', 'Сәйкес компьютер табылмады.');
  $('resultCount').textContent = `${assets.length} / ${state.assets.length} компьютер`;
}
function renderChecks(items) {
  return items.length ? table(['Компьютер', 'Тексерген қызметкер', 'Күні', 'Нәтиже', 'Ескерту'], items.map(check => {
    const asset = state.assets.find(item => item.id === check.assetId);
    const id = escapeHTML(check.assetId);
    return [
      asset ? `<a class="mono" data-asset href="${assetPath(asset.id)}">${id}</a>${sampleAsset(asset) ? `<small>${sampleLabel}</small>` : ''}` : id,
      escapeHTML(check.inspector), escapeHTML(formatDate(check.checkedAt)), badge(check.result), escapeHTML(check.note || '—')
    ];
  })) : empty('journal', 'Тексеру жазбалары әлі жоқ.');
}
async function refresh() {
  const [inventory, journal] = await Promise.all([request('/api/assets'), request('/api/checks')]);
  state.assets = inventory.assets;
  state.checks = journal.checks;
  const roomFilter = $('roomFilter');
  const selected = roomFilter.value;
  const rooms = [...new Set(state.assets.map(asset => asset.room))].sort((a, b) => a.localeCompare(b, 'kk', { numeric: true }));
  roomFilter.replaceChildren(new Option('Барлық кабинеттер', ''), ...rooms.map(room => new Option(room, room)));
  roomFilter.value = rooms.includes(selected) ? selected : '';
  const checked = new Set(state.checks.map(check => check.assetId));
  $('totalCount').textContent = state.assets.length;
  $('roomCount').textContent = new Set(state.assets.map(asset => JSON.stringify([asset.building, asset.room]))).size;
  $('checksCount').textContent = state.assets.filter(asset => checked.has(asset.id)).length;
  $('repairCount').textContent = state.assets.filter(asset => asset.status === 'Жөндеу қажет').length;
  const samples = state.assets.filter(sampleAsset).length;
  $('dashboardSamples').hidden = samples === 0;
  $('dashboardSampleText').textContent = `Көрсеткіштерге ${samples} сынақ жазбасы кіреді.`;
  $('sampleSummary').textContent = samples
    ? `Тізімдегі ${samples} компьютер сынақ дерегі ретінде белгіленген және жалпы көрсеткіштерге кіреді.`
    : 'Тізімде сынақ дерегі ретінде белгіленген компьютерлер жоқ.';
  renderRegistry();
  $('recentChecks').innerHTML = renderChecks(state.checks.slice(0, 5));
  $('journalList').innerHTML = renderChecks(state.checks);
}

let routeVersion = 0;
let passportChecks = [];
let scanner;
let cameraTask;
let scanAccepted = false;
const tabs = ['dashboard', 'registry', 'scanner', 'journal', 'settings'];
function showView(view) {
  if (view !== 'scanner') void stopCamera();
  state.view = view;
  const active = view === 'details' ? 'registry' : view;
  document.querySelectorAll('.tab-view').forEach(section => { section.hidden = section.id !== view; });
  document.querySelectorAll('[data-tab]').forEach(link => {
    if (link.dataset.tab === active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('breadcrumb').textContent = view === 'details' ? 'Цифрлық паспорт'
    : document.querySelector(`[data-tab="${active}"] span:last-child`).textContent;
  document.title = `${$('breadcrumb').textContent} — Qural-Zhabdyq Center`;
}
function go(tab) {
  ++routeVersion;
  $('alert').hidden = true;
  const path = tab === 'dashboard' ? '/' : '/?tab=' + tab;
  if (location.pathname + location.search !== path) history.pushState({}, '', path);
  showView(tab);
  window.scrollTo(0, 0);
}
function dataList(rows) {
  return `<dl>${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value || '—')}</dd></div>`).join('')}</dl>`;
}
function renderPassport(asset, checks) {
  passportChecks = checks;
  $('detailTitle').textContent = asset.name;
  $('detailSub').textContent = [asset.id, asset.building, asset.room + '-кабинет'].filter(Boolean).join(' · ');
  $('detailStatus').innerHTML = badge(asset.status) + (sampleAsset(asset) ? sampleLabel : '');
  const equipment = [
    ['box', 'Жүйелік блок', 'Процессор', asset.cpu, asset.systemSerial],
    ['monitor', 'Монитор', 'Моделі', asset.monitor, asset.monitorSerial],
    ['keyboard', 'Пернетақта', 'Моделі', asset.keyboard, asset.keyboardSerial],
    ['mouse', 'Тінтуір', 'Моделі', asset.mouse, asset.mouseSerial]
  ];
  $('assetDetails').innerHTML = `<section class="panel inset"><h2>Тіркеу мәліметтері</h2>${dataList([
    ['Компьютер ID', asset.id], ['Кабинет нөмірі', asset.room], ['Корпус', asset.building],
    ['Түгендеу нөмірі', asset.inventoryNo], ['Тіркелген күні', formatDate(asset.createdAt)], ['Жаңартылған күні', formatDate(asset.updatedAt)]
  ])}${asset.notes ? `<p class="asset-note">${escapeHTML(asset.notes)}</p>` : ''}</section>
    <h2 class="section-title">Жабдықтар</h2><div class="equipment-grid">${equipment.map(([glyph, name, label, value, serial]) =>
      `<section class="panel inset"><div class="equipment-heading"><span class="tile">${icon(glyph)}</span><h3>${name}</h3></div>
      ${dataList([[label, value], ['Сериялық нөмірі', serial]])}</section>`).join('')}</div>`;
  $('detailChecks').innerHTML = checks.length ? checks.map(check => `<article class="history-item">${badge(check.result)}
    <strong>${escapeHTML(check.inspector)}</strong><small>${escapeHTML(formatDate(check.checkedAt))}</small>
    ${check.note ? `<p>${escapeHTML(check.note)}</p>` : ''}</article>`).join('') : empty('journal', 'Бұл компьютер әлі тексерілмеген.');
}
async function openAsset(id, push = true, successMessage = '') {
  const version = ++routeVersion;
  try {
    const { asset, checks } = await request(apiPath(id.toUpperCase()));
    if (version !== routeVersion) return;
    if (state.current?.id !== asset.id) {
      $('checkForm').reset();
      $('checkForm').elements.namedItem('inspector').value = state.user.name;
    }
    state.current = asset;
    renderPassport(asset, checks);
    if (push && location.pathname !== assetPath(asset.id)) history.pushState({}, '', assetPath(asset.id));
    const entering = state.view !== 'details' || push;
    showView('details');
    if (entering) window.scrollTo(0, 0);
    if (successMessage) notify(successMessage);
  } catch (error) {
    if (version === routeVersion) notify(error.message, true);
  }
}
function route() {
  if (!state.user) return;
  const id = location.pathname.match(/^\/computer\/([A-Za-z0-9-]+)$/)?.[1] || new URLSearchParams(location.search).get('id');
  if (id && /^[A-Za-z0-9][A-Za-z0-9-]{2,39}$/.test(id)) return openAsset(id, false);
  ++routeVersion;
  const tab = new URLSearchParams(location.search).get('tab');
  showView(tab === 'guide' ? 'settings' : tabs.includes(tab) ? tab : 'dashboard');
}
function editAsset(asset) {
  state.editingId = asset?.id || null;
  $('modalTitle').textContent = asset ? 'Компьютерді өңдеу' : 'Компьютер қосу';
  const form = $('assetForm');
  form.reset();
  notice($('editError'), '');
  for (const field of form.elements) {
    if (field.name && asset) field.value = asset[field.name] ?? '';
  }
  form.elements.namedItem('id').disabled = Boolean(asset);
  $('deleteBtn').hidden = !asset;
  $('editDialog').showModal();
}
async function mutateAsset(action, after) {
  const form = $('assetForm');
  if (form.dataset.busy) return;
  form.dataset.busy = 'true';
  const buttons = [...form.querySelectorAll('button')];
  buttons.forEach(button => { button.disabled = true; });
  notice($('editError'), '');
  try {
    const data = await action();
    $('editDialog').close();
    await after(data);
    await refresh();
  } catch (error) {
    if ($('editDialog').open) notice($('editError'), error.message, true);
    else notify(error.message, true);
  } finally {
    delete form.dataset.busy;
    buttons.forEach(button => { button.disabled = false; });
  }
}
function saveAsset(event) {
  event.preventDefault();
  const id = state.editingId;
  const values = Object.fromEntries(new FormData(event.currentTarget));
  if (id) values.id = id;
  return mutateAsset(() => request(id ? apiPath(id) : '/api/assets', {
    method: id ? 'PUT' : 'POST', body: JSON.stringify(values)
  }), data => openAsset(data.asset.id, true, 'Компьютер мәліметі сақталды.'));
}
function deleteAsset() {
  const id = state.editingId;
  if (!id || !confirm(`${id} компьютерін тізімнен өшіргіңіз келе ме?`)) return;
  return mutateAsset(() => request(apiPath(id), { method: 'DELETE' }), () => {
    go('registry');
    notify('Компьютер тізімнен өшірілді.');
  });
}
async function saveCheck(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector('button');
  if (button.disabled || !state.current) return;
  const id = state.current.id;
  const body = JSON.stringify(Object.fromEntries(new FormData(form)));
  button.disabled = true;
  try {
    const { check } = await request(apiPath(id) + '/check', { method: 'POST', body });
    if (state.view === 'details' && state.current?.id === id) {
      form.reset();
      form.elements.namedItem('inspector').value = state.user.name;
      renderPassport(state.current, [check, ...passportChecks.filter(item => item.id !== check.id)]);
    }
    notify('Тексеру нәтижесі журналға сақталды.');
    await refresh();
  } catch (error) {
    notify(error.message, true);
  } finally {
    button.disabled = false;
  }
}

const systemTheme = matchMedia('(prefers-color-scheme: dark)');
function setTheme(preference) {
  const dark = preference === 'dark' || (preference === 'system' && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#131522' : '#f6f7fb';
  $('themeSelect').value = preference;
  $('themeToggle').innerHTML = icon(dark ? 'sun' : 'moon');
  $('themeToggle').setAttribute('aria-label', dark ? 'Ашық режимді қосу' : 'Қараңғы режимді қосу');
}
let qrObjectUrl;
let qrVersion = 0;
function clearQrImage() {
  ++qrVersion;
  const image = $('qrImage');
  image.onload = image.onerror = null;
  image.removeAttribute('src');
  $('downloadQr').removeAttribute('href');
  if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
  qrObjectUrl = null;
}
async function showQr() {
  const { id, room } = state.current;
  clearQrImage();
  const version = qrVersion;
  $('printBtn').disabled = $('copyQr').disabled = true;
  $('downloadQr').hidden = true;
  notice($('qrFeedback'), '');
  $('qrLabelId').textContent = id;
  $('qrLabelRoom').textContent = room + '-кабинет';
  $('qrLink').value = '';
  $('qrDialog').showModal();
  try {
    const origin = state.origin || (await request('/api/qr-origins')).origins[0];
    const image = await request(apiPath(id) + '/qr.png', {}, true);
    if (version !== qrVersion || !$('qrDialog').open) return;
    qrObjectUrl = URL.createObjectURL(image);
    $('qrImage').onload = () => { $('printBtn').disabled = false; };
    $('qrImage').src = qrObjectUrl;
    $('downloadQr').href = qrObjectUrl;
    $('downloadQr').download = id + '.png';
    $('downloadQr').hidden = false;
    $('qrLink').value = origin + assetPath(id);
    $('copyQr').disabled = false;
  } catch (error) {
    if (version === qrVersion && $('qrDialog').open) notice($('qrFeedback'), error.message, true);
  }
}
async function copyQr() {
  const input = $('qrLink');
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(input.value);
      copied = true;
    }
  } catch {}
  if (!copied) {
    input.focus();
    input.select();
    try { copied = document.execCommand('copy'); } catch {}
  }
  notice($('qrFeedback'), copied ? 'Сілтеме көшірілді.' : 'Сілтеме белгіленді. Оны көшіру пәрменін қолданыңыз.');
}

function scanToId(raw) {
  const idPattern = /^[A-Za-z0-9][A-Za-z0-9-]{2,39}$/;
  const text = raw.trim();
  if (idPattern.test(text)) return text.toUpperCase();
  try {
    const url = new URL(text);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    const id = url.pathname.match(/^\/computer\/([^/]+)\/?$/)?.[1] || url.searchParams.get('id');
    if (id && idPattern.test(id)) return id.toUpperCase();
  } catch {}
  return null;
}
function resetCameraView() {
  const fragment = $('scanPlaceholder').content.cloneNode(true);
  paintIcons(fragment);
  $('reader').replaceChildren(fragment);
  $('startScan').disabled = !window.isSecureContext || !navigator.mediaDevices;
  $('stopScan').disabled = true;
}
async function stopCamera() {
  const current = scanner;
  if (!current) return;
  if (cameraTask) await cameraTask.catch(() => {});
  if (scanner !== current) return;
  scanner = null;
  try {
    if (current.isScanning) await current.stop();
    current.clear();
  } catch {}
  if (!scanner) resetCameraView();
}
async function startCamera() {
  if (scanner) return;
  if (!window.Html5Qrcode) return notify('Сканерді жүктеу мүмкін болмады. Компьютер ID-ін енгізіңіз.', true);
  let current;
  try {
    $('startScan').disabled = true;
    $('reader').replaceChildren();
    current = new Html5Qrcode('reader', { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE] });
    scanner = current;
    scanAccepted = false;
    cameraTask = current.start({ facingMode: 'environment' }, {
      fps: 10, qrbox: (width, height) => {
        const size = Math.floor(Math.min(width, height) * 0.72);
        return { width: size, height: size };
      }
    }, async text => {
      if (scanAccepted || scanner !== current || state.view !== 'scanner') return;
      scanAccepted = true;
      const version = routeVersion;
      const id = scanToId(text);
      await stopCamera();
      if (version !== routeVersion) return;
      if (id) await openAsset(id, true, 'QR-код оқылды.');
      else notify('Бұл QR-кодтан компьютердің ID-і немесе паспорт сілтемесі табылмады.', true);
    }, () => {});
    await cameraTask;
    if (scanner === current && state.view === 'scanner') $('stopScan').disabled = false;
  } catch {
    if (scanner === current || !current) {
      scanner = null;
      try { current?.clear(); } catch {}
      resetCameraView();
      if (state.view === 'scanner') notify('Камера ашылмады. Камераға берілген рұқсатты және HTTPS мекенжайын тексеріңіз.', true);
    }
  } finally {
    cameraTask = null;
  }
}

function configure() {
  paintIcons(document);
  resetCameraView();
  $('cameraNote').hidden = window.isSecureContext && Boolean(navigator.mediaDevices);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[data-tab], a[data-go], a[data-asset]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (link.hasAttribute('data-asset')) {
      $('alert').hidden = true;
      void openAsset(decodeURIComponent(link.pathname.split('/').pop()));
    } else go(link.dataset.tab || link.dataset.go);
  });
  $('addBtn').onclick = () => editAsset();
  $('editBtn').onclick = () => editAsset(state.current);
  $('search').oninput = renderRegistry;
  $('roomFilter').onchange = renderRegistry;
  $('statusFilter').onchange = renderRegistry;
  $('exportBtn').onclick = async () => {
    try {
      const blob = await request('/api/export.csv', {}, true);
      const href = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href, download: 'qural-zhabdyq-center.csv' });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 1500);
    } catch (error) { notify(error.message, true); }
  };
  $('assetForm').onsubmit = saveAsset;
  $('editDialog').addEventListener('cancel', event => {
    if ($('assetForm').dataset.busy) event.preventDefault();
  });
  $('deleteBtn').onclick = deleteAsset;
  $('closeEdit').onclick = $('cancelEdit').onclick = () => $('editDialog').close();
  $('checkForm').onsubmit = saveCheck;
  $('qrBtn').onclick = showQr;
  $('qrDialog').addEventListener('close', clearQrImage);
  $('closeQr').onclick = () => $('qrDialog').close();
  $('copyQr').onclick = copyQr;
  $('printBtn').onclick = () => window.print();
  $('startScan').onclick = startCamera;
  $('stopScan').onclick = stopCamera;
  $('manualForm').onsubmit = event => {
    event.preventDefault();
    const id = scanToId($('manualId').value);
    if (id) void openAsset(id);
    else notify('Компьютер ID-і немесе паспорт сілтемесі дұрыс емес.', true);
  };
  $('loginForm').onsubmit = async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector('button');
    if (button.disabled) return;
    const body = JSON.stringify(Object.fromEntries(new FormData(form)));
    form.elements.namedItem('password').value = '';
    button.disabled = true;
    notice($('loginError'), '');
    try {
      const response = await fetchApi('/api/auth/login', { method: 'POST', body });
      const { user } = await readApi(response);
      ++sessionVersion;
      form.reset();
      sessionEvents?.postMessage('login');
      await loadWorkspace(user);
    } catch (error) {
      notice($('loginError'), error.message, true);
    } finally {
      button.disabled = false;
    }
  };
  $('logoutBtn').onclick = async () => {
    $('logoutBtn').disabled = true;
    try {
      if (refreshSession) await refreshSession.catch(() => {});
      const response = await fetchApi('/api/auth/logout', { method: 'POST' });
      lockSession(response.ok ? '' : 'Шығу қызметі уақытша қолжетімсіз.');
      sessionEvents?.postMessage('logout');
    } catch {
      notify('Жүйеден шығу мүмкін болмады. Байланысты тексеріп, қайталап көріңіз.', true);
    } finally {
      $('logoutBtn').disabled = false;
    }
  };
  sessionEvents?.addEventListener('message', event => {
    if (event.data === 'logout' || (event.data === 'login' && state.user)) lockSession();
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) lockSession();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) void restoreSession();
  });
  $('themeSelect').onchange = event => {
    localStorage.setItem('campusasset-theme', event.target.value);
    setTheme(event.target.value);
  };
  $('themeToggle').onclick = () => {
    $('themeSelect').value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    $('themeSelect').dispatchEvent(new Event('change'));
  };
  systemTheme.addEventListener('change', () => setTheme($('themeSelect').value));
  window.addEventListener('popstate', route);
}

configure();
setTheme(localStorage.getItem('campusasset-theme') || 'system');
void restoreSession();
