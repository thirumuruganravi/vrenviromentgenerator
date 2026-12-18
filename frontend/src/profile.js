const API_BASE = import.meta.env?.VITE_API_BASE_URL || '';
const token = sessionStorage.getItem('virtucraft-token');
const form = document.querySelector('#profile-form');
const displayName = document.querySelector('#display-name');
const editButton = document.querySelector('#edit-profile');
const saveButton = document.querySelector('#save-profile');

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || `Request failed (${response.status})`);
  return payload;
}

function showMessage(id, message) {
  const element = document.querySelector(id);
  element.textContent = message;
  element.hidden = !message;
}

function setEditing(editing) {
  displayName.disabled = !editing;
  editButton.hidden = editing;
  saveButton.hidden = !editing;
  showMessage('#profile-message', '');
  showMessage('#profile-error', '');
  if (editing) displayName.focus();
}

async function loadProfile() {
  if (!token) {
    showMessage('#profile-error', 'Sign in to view your account profile.');
    return;
  }
  try {
    const user = await request('/api/auth/me');
    displayName.value = user.displayName;
    document.querySelector('#email-address').value = user.email;
    document.querySelector('#account-id').textContent = String(user.id).padStart(6, '0');
    document.querySelector('#account-role').textContent = user.role || 'USER';
    document.querySelector('#profile-avatar').textContent = user.displayName
      .split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('');
  } catch (error) {
    showMessage('#profile-error', error.message);
  }
}

editButton.addEventListener('click', () => setEditing(true));
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  saveButton.disabled = true;
  showMessage('#profile-message', '');
  showMessage('#profile-error', '');
  try {
    const user = await request('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ displayName: displayName.value.trim() }),
    });
    displayName.value = user.displayName;
    document.querySelector('#profile-avatar').textContent = user.displayName
      .split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() || '').join('');
    setEditing(false);
    showMessage('#profile-message', 'Profile updated.');
  } catch (error) {
    showMessage('#profile-error', error.message);
  } finally {
    saveButton.disabled = false;
  }
});

document.querySelector('#sign-out').addEventListener('click', () => {
  sessionStorage.removeItem('virtucraft-token');
  sessionStorage.removeItem('virtucraft-job-id');
  sessionStorage.removeItem('virtucraft-model-url');
  window.location.assign('/');
});

void loadProfile();
