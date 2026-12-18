const API_BASE = import.meta.env?.VITE_API_BASE_URL || '';
const token = sessionStorage.getItem('virtucraft-token');
const rows = document.querySelector('#model-rows');
const state = document.querySelector('#library-state');
let models = [];

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.message || `Request failed (${response.status})`);
  }
  return response.status === 204 ? null : response.json();
}

function stateMessage(title, detail, isError = false) {
  rows.replaceChildren();
  state.hidden = false;
  state.classList.toggle('is-error', isError);
  state.querySelector('h2').textContent = title;
  state.querySelector('p').textContent = detail;
}

function matchesStatus(model, filter) {
  const status = (model.status || '').toUpperCase();
  if (filter === 'active') return ['PENDING', 'IN_PROGRESS', 'QUEUED'].includes(status);
  if (filter === 'ready') return status === 'SUCCEEDED';
  if (filter === 'failed') return ['FAILED', 'CANCELED'].includes(status);
  return true;
}

function render() {
  const query = document.querySelector('#search-models').value.trim().toLowerCase();
  const filter = document.querySelector('#status-filter').value;
  const visible = models.filter((model) =>
    model.prompt.toLowerCase().includes(query) && matchesStatus(model, filter));
  document.querySelector('#model-count').textContent = `${visible.length} ${visible.length === 1 ? 'MODEL' : 'MODELS'}`;
  rows.replaceChildren();
  if (models.length === 0) {
    stateMessage('Your library is empty', 'Generate a model to see it here.');
    return;
  }
  if (visible.length === 0) {
    stateMessage('No matching models', 'Try another search or status filter.');
    return;
  }
  state.hidden = true;
  visible.forEach((model) => {
    const status = (model.status || 'PENDING').toUpperCase();
    const row = document.createElement('article');
    row.className = 'model-row';
    const details = document.createElement('div');
    details.className = 'model-details';
    const thumb = document.createElement('div');
    thumb.className = 'model-thumb';
    if (model.thumbnailUrl) {
      const image = document.createElement('img');
      image.src = model.thumbnailUrl;
      image.alt = '';
      thumb.append(image);
    } else {
      const mark = document.createElement('span');
      mark.className = 'empty-mesh';
      mark.setAttribute('aria-hidden', 'true');
      thumb.append(mark);
    }
    const copy = document.createElement('div');
    copy.className = 'model-copy';
    const prompt = document.createElement('h2');
    prompt.textContent = model.prompt;
    const id = document.createElement('span');
    id.textContent = `MODEL ${String(model.id).padStart(4, '0')}`;
    copy.append(prompt, id);
    details.append(thumb, copy);

    const statusCell = document.createElement('div');
    statusCell.className = 'model-status-cell';
    const badge = document.createElement('span');
    badge.className = `status-badge status-${status.toLowerCase().replaceAll('_', '-')}`;
    badge.textContent = status.replaceAll('_', ' ');
    statusCell.append(badge);
    if (['PENDING', 'IN_PROGRESS', 'QUEUED'].includes(status)) {
      const progress = document.createElement('span');
      progress.className = 'model-progress';
      progress.textContent = `${Number(model.progress) || 0}%`;
      statusCell.append(progress);
    }
    const created = document.createElement('time');
    created.className = 'model-date';
    created.dateTime = model.createdAt || '';
    created.textContent = model.createdAt ? new Date(model.createdAt).toLocaleDateString() : '—';
    const actions = document.createElement('div');
    actions.className = 'model-actions';
    if (status === 'SUCCEEDED' && model.modelUrl) {
      const edit = document.createElement('a');
      edit.className = 'small-action';
      edit.href = '/editor-preview';
      edit.textContent = 'Open editor';
      edit.addEventListener('click', () => sessionStorage.setItem('virtucraft-model-url', model.modelUrl));
      const download = document.createElement('a');
      download.className = 'small-action download-action';
      download.href = model.modelUrl;
      download.target = '_blank';
      download.rel = 'noreferrer';
      download.textContent = 'GLB ↓';
      actions.append(edit, download);
    }
    const remove = document.createElement('button');
    remove.className = 'delete-action';
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.addEventListener('click', async () => {
      remove.disabled = true;
      try {
        await request(`/api/generations/${model.id}`, { method: 'DELETE' });
        models = models.filter((entry) => entry.id !== model.id);
        render();
      } catch (error) {
        remove.disabled = false;
        stateMessage('Could not delete model', error.message, true);
      }
    });
    actions.append(remove);
    row.append(details, statusCell, created, actions);
    rows.append(row);
  });
}

async function loadModels() {
  if (!token) {
    stateMessage('Sign in to view your models', 'Your model history is tied to your account.', true);
    return;
  }
  document.querySelector('#account-email').textContent = 'SIGNED IN';
  stateMessage('Loading your models', 'Fetching your generation history.');
  try {
    models = await request('/api/generations');
    render();
  } catch (error) {
    stateMessage('Could not load models', error.message, true);
  }
}

document.querySelector('#search-models').addEventListener('input', render);
document.querySelector('#status-filter').addEventListener('change', render);
document.querySelector('#sign-out').addEventListener('click', () => {
  sessionStorage.removeItem('virtucraft-token');
  sessionStorage.removeItem('virtucraft-job-id');
  window.location.assign('/');
});

void loadModels();
