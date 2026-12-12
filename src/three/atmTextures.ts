import * as THREE from 'three';

export type ScreenVisualState =
  | 'WELCOME'
  | 'AUTH'
  | 'MENU'
  | 'BALANCE'
  | 'WITHDRAW'
  | 'DEPOSIT'
  | 'RECEIPT'
  | 'ALERT';

export function drawScreenCanvas(
  canvas: HTMLCanvasElement,
  state: ScreenVisualState,
  accentHex = '#38bdf8'
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  // Deep navy banking gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#071124');
  grad.addColorStop(1, '#0d1e3d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle geometric header bar
  ctx.fillStyle = '#0f2854';
  ctx.fillRect(0, 0, w, 72);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 70, w, 3);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('MERIDIAN TRUST ATM', 28, 44);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '18px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('TLS 1.3 SECURED', w - 28, 44);
  ctx.textAlign = 'left';

  const drawCard = (x: number, y: number, cw: number, ch: number, title: string, sub: string) => {
    ctx.fillStyle = 'rgba(30, 58, 138, 0.35)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, cw, ch, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 21px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(title, x + 20, y + 36);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px "DM Sans", system-ui, sans-serif';
    ctx.fillText(sub, x + 20, y + 62);
  };

  if (state === 'WELCOME') {
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText('TERMINAL MTM-ATM-0428 · READY', 32, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Insert Card or Tap NFC', 32, 182);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '20px "DM Sans", system-ui, sans-serif';
    ctx.fillText('24/7 Encrypted Cash & Transfer Terminal', 32, 218);

    drawCard(32, 260, 290, 92, 'EMV Chip & PIN', 'Insert card in slot');
    drawCard(342, 260, 290, 92, 'Contactless NFC', 'Tap phone or card');
  } else if (state === 'AUTH') {
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText('CARD DETECTED · VERIFY IDENTITY', 32, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Enter 4-Digit Encrypted PIN', 32, 180);

    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#0f2854';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(140 + i * 95, 228, 72, 82, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 40px "JetBrains Mono", monospace';
      ctx.fillText('*', 164 + i * 95, 282);
    }
  } else if (state === 'MENU') {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px "DM Sans", system-ui, sans-serif';
    ctx.fillText('SESSION ACTIVE · SELECT OPERATION', 32, 122);
    drawCard(32, 150, 290, 88, 'Withdraw Cash', '₹20 / ₹50 / ₹100 / Custom');
    drawCard(342, 150, 290, 88, 'Deposit Cash', 'Bunch Note Acceptor');
    drawCard(32, 258, 290, 88, 'Balance Enquiry', 'Live Account Ledger');
    drawCard(342, 258, 290, 88, 'Money Transfer', 'Instant Atomic Transfer');
  } else if (state === 'BALANCE') {
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 20px "JetBrains Mono", monospace';
    ctx.fillText('AVAILABLE BALANCE · REAL-TIME', 32, 128);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px "JetBrains Mono", monospace';
    ctx.fillText('₹18,450.00', 32, 206);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px "DM Sans", system-ui, sans-serif';
    ctx.fillText('Daily Withdrawal Remaining: ₹2,300.00 / ₹2,500.00', 32, 258);
    drawCard(32, 288, 600, 74, 'Account 1000 •••• 9012', 'Platinum Debit · Verified');
  } else if (state === 'WITHDRAW') {
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText('DISPENSING BANKNOTES', 32, 134);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Please Collect Cash', 32, 192);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '20px "DM Sans", system-ui, sans-serif';
    ctx.fillText('Optical sensors verified single-note separation.', 32, 234);
    drawCard(32, 268, 600, 88, 'Shutter Open Below', 'Take notes promptly from presenter');
  } else if (state === 'DEPOSIT') {
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText('CASH ACCEPTOR ACTIVE', 32, 134);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Validating Currency Notes', 32, 192);
    drawCard(32, 244, 600, 100, 'UV / IR / Magnetic Verification', 'Notes routed to secure vault');
  } else if (state === 'RECEIPT') {
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.fillText('TRANSACTION COMPLETE', 32, 134);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Printing QR Thermal Receipt', 32, 192);
    drawCard(32, 244, 600, 100, 'Receipt Ejecting Left Slot', 'Scan QR code to verify ledger');
  } else if (state === 'ALERT') {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(0, 73, w, h - 73);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 38px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('EMERGENCY ALERT TRIGGERED', 32, 185);
    ctx.font = '22px "DM Sans", system-ui, sans-serif';
    ctx.fillText('Session halted · Branch security notified', 32, 232);
  }
}

export function createDisplayScreenTexture(
  maxAnisotropy: number
): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 672;
  canvas.height = 400;
  drawScreenCanvas(canvas, 'WELCOME');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return { canvas, texture };
}

export function createKeypadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 512, 512);

  const keys = [
    ['1', '2', '3', 'CANCEL'],
    ['4', '5', '6', 'CLEAR'],
    ['7', '8', '9', ''],
    ['*', '0', '#', 'ENTER'],
  ];

  const pad = 22;
  const gap = 14;
  const keyW = (512 - pad * 2 - gap * 3) / 4;
  const keyH = (512 - pad * 2 - gap * 3) / 4;

  keys.forEach((row, r) => {
    row.forEach((label, c) => {
      const x = pad + c * (keyW + gap);
      const y = pad + r * (keyH + gap);
      let bg = '#cbd5e1';
      let fg = '#0f172a';
      if (label === 'CANCEL') {
        bg = '#dc2626';
        fg = '#ffffff';
      } else if (label === 'CLEAR') {
        bg = '#eab308';
        fg = '#0f172a';
      } else if (label === 'ENTER') {
        bg = '#16a34a';
        fg = '#ffffff';
      } else if (label === '') {
        bg = '#475569';
      }

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(x, y, keyW, keyH, 10);
      ctx.fill();

      if (label) {
        ctx.fillStyle = fg;
        ctx.font =
          label.length > 1
            ? 'bold 20px "Plus Jakarta Sans", sans-serif'
            : 'bold 38px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, x + keyW / 2, y + keyH / 2);
      }
    });
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createNfcTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  for (let i = 1; i <= 4; i++) {
    ctx.beginPath();
    ctx.arc(82, 128, 22 * i, -Math.PI / 3.5, Math.PI / 3.5);
    ctx.stroke();
  }

  ctx.fillStyle = '#34d399';
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(62 + i * 44, 34, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createReceiptTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 512);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px "JetBrains Mono", monospace';
  ctx.fillText('MERIDIAN TRUST', 24, 42);
  ctx.font = '14px "JetBrains Mono", monospace';
  ctx.fillText('------------------', 24, 68);
  ctx.fillText('TERMINAL: MTM-0428', 24, 98);
  ctx.fillText('ACCT: 1000****9012', 24, 126);
  ctx.fillText('TYPE: WITHDRAWAL', 24, 154);
  ctx.fillText('AMT:  ₹200.00', 24, 182);
  ctx.fillText('BAL:  ₹18,250.00', 24, 210);
  ctx.fillText('STATUS: SUCCESS', 24, 238);
  ctx.fillText('------------------', 24, 266);

  // Stylized QR matrix block
  ctx.fillStyle = '#0f172a';
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if ((r * 7 + c * 13) % 3 !== 0) {
        ctx.fillRect(68 + c * 13, 290 + r * 13, 10, 10);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBanknoteTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#dcfce7';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 240, 112);
  ctx.fillStyle = '#166534';
  ctx.beginPath();
  ctx.arc(128, 64, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f0fdf4';
  ctx.font = 'bold 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('₹100', 128, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(0.6, '#1e3a8a');
  grad.addColorStop(1, '#0284c7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 320);

  // Gold EMV chip
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.roundRect(46, 110, 74, 56, 8);
  ctx.fill();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 120, 54, 36);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MERIDIAN PLATINUM', 46, 56);
  ctx.font = 'bold 28px "JetBrains Mono", monospace';
  ctx.fillText('4532  8810  4421  9012', 46, 224);
  ctx.font = '18px "DM Sans", sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('AARAV MEHTA', 46, 274);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createPcbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(0, 0, 512, 512);

  // Copper/gold traces
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 3;
  for (let i = 0; i < 18; i++) {
    ctx.beginPath();
    ctx.moveTo(20, 28 * i + 16);
    ctx.lineTo(180 + (i % 4) * 35, 28 * i + 16);
    ctx.lineTo(240 + (i % 5) * 28, 28 * i + 44);
    ctx.lineTo(490, 28 * i + 44);
    ctx.stroke();
  }

  // CPU & HSM chips
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(156, 156, 140, 140);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(156, 156, 140, 140);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 22px "JetBrains Mono", monospace';
  ctx.fillText('HSM-AES', 180, 232);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBrushedMetalTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const rowJitter = Math.floor(Math.random() * 24);
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const val = 195 + rowJitter + Math.floor(Math.random() * 14);
      data[idx] = val;
      data[idx + 1] = val + 3;
      data[idx + 2] = val + 8;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 6);
  tex.needsUpdate = true;
  return tex;
}
