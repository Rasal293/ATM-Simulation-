import * as THREE from 'https://unpkg.com/three@0.170.0/build/three.module.js';

let authToken = null;

const alertBox = document.getElementById('alertBox');
const loginSection = document.getElementById('loginSection');
const dashboardSection = document.getElementById('dashboardSection');

function showAlert(message, type = 'info') {
  alertBox.className = `alert alert-${type}`;
  alertBox.textContent = message;
  alertBox.classList.remove('d-none');
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function renderAccount(acc) {
  document.getElementById('holderNameText').textContent = acc.holderName;
  document.getElementById('maskedAccountText').textContent = `${acc.maskedAccount} · ${acc.cardTier}`;
  document.getElementById('balanceText').textContent = `₹${Number(acc.balance).toFixed(2)}`;
}

async function refreshDashboard() {
  const [{ account }, { transactions }] = await Promise.all([
    api('/api/atm/account'),
    api('/api/atm/transactions?limit=10'),
  ]);
  renderAccount(account);
  const tbody = document.getElementById('txTableBody');
  tbody.innerHTML = transactions
    .map(
      (t) => `<tr>
        <td class="font-monospace">${t.txRef}</td>
        <td>${t.type}</td>
        <td class="font-monospace">₹${Number(t.amount).toFixed(2)}</td>
        <td class="font-monospace">₹${Number(t.balanceAfter).toFixed(2)}</td>
        <td>${t.status}</td>
      </tr>`
    )
    .join('');
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const cardNumber = document.getElementById('cardNumber').value;
    const pin = document.getElementById('pinInput').value;
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ cardNumber, pin, authMethod: 'CARD_PIN' }),
    });
    authToken = data.token;
    loginSection.classList.add('d-none');
    dashboardSection.classList.remove('d-none');
    await refreshDashboard();
    showAlert(`Signed in as ${data.account.holderName}`, 'success');
  } catch (err) {
    showAlert(err.message, 'danger');
  }
});

document.getElementById('withdrawForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const amount = Number(document.getElementById('withdrawAmount').value);
    await api('/api/atm/withdraw', {
      method: 'POST',
      body: JSON.stringify({ amount, idempotencyKey: `wd-${Date.now()}` }),
    });
    await refreshDashboard();
    showAlert(`Withdrew ₹${amount.toFixed(2)}`, 'success');
  } catch (err) {
    showAlert(err.message, 'danger');
  }
});

document.getElementById('depositForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const amount = Number(document.getElementById('depositAmount').value);
    await api('/api/atm/deposit', {
      method: 'POST',
      body: JSON.stringify({ amount, idempotencyKey: `dep-${Date.now()}` }),
    });
    await refreshDashboard();
    showAlert(`Deposited ₹${amount.toFixed(2)}`, 'success');
  } catch (err) {
    showAlert(err.message, 'danger');
  }
});

document.getElementById('transferForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const targetAccountNumber = document.getElementById('targetAccount').value;
    const amount = Number(document.getElementById('transferAmount').value);
    await api('/api/atm/transfer', {
      method: 'POST',
      body: JSON.stringify({ targetAccountNumber, amount, saveBeneficiary: true }),
    });
    await refreshDashboard();
    showAlert(`Transferred ₹${amount.toFixed(2)}`, 'success');
  } catch (err) {
    showAlert(err.message, 'danger');
  }
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  try {
    await api('/api/auth/logout', { method: 'POST' });
  } catch {}
  authToken = null;
  dashboardSection.classList.add('d-none');
  loginSection.classList.remove('d-none');
  showAlert('Signed out safely.', 'secondary');
});

document.getElementById('themeToggleBtn').addEventListener('click', () => {
  document.body.classList.toggle('light-theme');
});

// Lightweight Three.js ATM preview for Spring Boot static bundle
const host = document.getElementById('threeHost');
if (host) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060b18);
  const camera = new THREE.PerspectiveCamera(45, host.clientWidth / host.clientHeight, 0.1, 50);
  camera.position.set(1.6, 1.4, 2.5);
  camera.lookAt(0, 1.0, 0);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(host.clientWidth, host.clientHeight);
  host.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 1.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(2, 4, 3);
  scene.add(key);

  const atm = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 2.0, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
  );
  body.position.y = 1.0;
  atm.add(body);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.5, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.7 })
  );
  screen.position.set(0, 1.45, 0.38);
  atm.add(screen);
  scene.add(atm);

  function animate() {
    requestAnimationFrame(animate);
    atm.rotation.y += 0.005;
    renderer.render(scene, camera);
  }
  animate();
}
