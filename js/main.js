/* ============================================================
   Kaycee CEP Panel — main.js (Redesign v4 · Tight Wrap)
   ============================================================ */

'use strict';

// Detect Node.js environment in CEP
var nodeRequire   = (typeof window.require === 'function') ? window.require : null;
var child_process = nodeRequire ? nodeRequire('child_process') : null;
var fs            = nodeRequire ? nodeRequire('fs') : null;
var path          = nodeRequire ? nodeRequire('path') : null;
var os            = nodeRequire ? nodeRequire('os') : null;

// ── CSInterface ──────────────────────────────────────────────
var csInterface = new CSInterface();

function runJSX(code, callback) {
  if (!window.__adobe_cep__) {
    if (typeof callback === 'function') {
      callback(JSON.stringify({ ok: false, error: 'After Effects CEP runtime not attached.' }));
    }
    return;
  }
  csInterface.evalScript(code, function (result) {
    if (typeof callback === 'function') callback(result);
  });
}

function parseResult(result) {
  try {
    var obj = JSON.parse(result);
    if (!obj.ok) console.error('[Kaycee] JSX error:', obj.error);
    return obj;
  } catch (e) {
    console.error('[Kaycee] Could not parse result:', result);
    return null;
  }
}

function btn(id) {
  return document.getElementById(id);
}

function onBtn(id, handler) {
  var el = btn(id);
  if (el) el.addEventListener('click', handler);
}

// ── Slider Fill Helper ───────────────────────────────────────
function updateSliderFill(slider) {
  if (!slider) return;
  var min = parseFloat(slider.min) || 0;
  var max = parseFloat(slider.max) || 100;
  var val = parseFloat(slider.value) || 0;
  var pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
  slider.style.setProperty('--fill-pct', pct + '%');
}

// ── Pre-Comp Prefix & Custom Name Modal ──────────────────────
var STORAGE_KEY_PRECOMP_PREFIX = 'kaycee_precomp_prefix';
var precompPendingShift = false;

function getSavedPrecompPrefix() {
  try {
    return localStorage.getItem(STORAGE_KEY_PRECOMP_PREFIX) || '';
  } catch (e) {
    return '';
  }
}

function updatePrecompButtonTooltip() {
  var precompBtn = btn('btn-precomp');
  if (!precompBtn) return;
  var prefix = getSavedPrecompPrefix().trim();
  if (prefix.length > 0) {
    var lastChar = prefix.charAt(prefix.length - 1);
    var sep = (lastChar === '_' || lastChar === '-') ? '' : ' ';
    precompBtn.title = "Pre-Comp ('" + prefix + sep + "1', '" + prefix + sep + "2'...) | Shift: into one | Ctrl/Right-click: custom name";
  } else {
    precompBtn.title = 'Pre-Comp (1, 2, 3...) | Shift: into one | Ctrl/Right-click: custom name';
  }
}

function openPrecompModal(shift) {
  precompPendingShift = !!shift;
  var modal = btn('precomp-modal');
  var input = btn('modal-precomp-input');
  if (!modal || !input) return;

  input.value = getSavedPrecompPrefix();
  modal.classList.add('open');
  setTimeout(function () {
    input.focus();
    input.select();
  }, 40);
}

function closePrecompModal() {
  var modal = btn('precomp-modal');
  if (modal) modal.classList.remove('open');
}

function savePrecompPrefix(val) {
  var clean = (val || '').trim();
  try {
    if (clean.length > 0) localStorage.setItem(STORAGE_KEY_PRECOMP_PREFIX, clean);
    else localStorage.removeItem(STORAGE_KEY_PRECOMP_PREFIX);
  } catch (e) {}
  updatePrecompButtonTooltip();
  return clean;
}

function initPrecompModal() {
  updatePrecompButtonTooltip();
  var modal    = btn('precomp-modal');
  var input    = btn('modal-precomp-input');
  var btnClose = btn('btn-precomp-modal-close');
  var btnReset = btn('btn-precomp-modal-reset');
  var btnApply = btn('btn-precomp-modal-apply');

  if (btnClose) btnClose.addEventListener('click', closePrecompModal);
  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closePrecompModal();
    });
  }
  if (btnReset) {
    btnReset.addEventListener('click', function () {
      savePrecompPrefix('');
      if (input) input.value = '';
      closePrecompModal();
    });
  }
  if (btnApply) {
    btnApply.addEventListener('click', function () {
      var prefix = savePrecompPrefix(input ? input.value : '');
      closePrecompModal();
      var shiftStr = precompPendingShift ? 'true' : 'false';
      runJSX('kaycee_preComp(' + shiftStr + ', ' + JSON.stringify(prefix) + ')', parseResult);
    });
  }
  if (input) {
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (btnApply) btnApply.click(); }
      else if (e.key === 'Escape') closePrecompModal();
    });
  }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal && modal.classList.contains('open')) closePrecompModal();
  });

  var precompBtn = btn('btn-precomp');
  if (precompBtn) {
    precompBtn.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      openPrecompModal(e.shiftKey);
    });
  }
}

// ── Composition & Layer Actions ──────────────────────────────
onBtn('btn-precomp', function (e) {
  if (e.ctrlKey || e.metaKey) {
    e.preventDefault();
    openPrecompModal(e.shiftKey);
    return;
  }
  var shift  = e.shiftKey ? 'true' : 'false';
  var prefix = getSavedPrecompPrefix();
  runJSX('kaycee_preComp(' + shift + ', ' + JSON.stringify(prefix) + ')', parseResult);
});

onBtn('btn-decomp', function (e) {
  runJSX('kaycee_deComp(' + (e.shiftKey ? 'true' : 'false') + ')', parseResult);
});

onBtn('btn-invert', function (e) {
  runJSX('kaycee_invertLayer(' + (e.shiftKey ? 'true' : 'false') + ')', parseResult);
});

onBtn('btn-mt', function (e) {
  runJSX('kaycee_motionTile(' + (e.shiftKey ? 'true' : 'false') + ')', parseResult);
});

onBtn('btn-trim-remap', function () {
  runJSX('kaycee_trimToLastRemap()', parseResult);
});

onBtn('btn-null', function (e) {
  runJSX('kaycee_addNull(' + (e.shiftKey ? 'true' : 'false') + ')', parseResult);
});

onBtn('btn-sld', function (e) {
  runJSX('kaycee_addSolid(' + (e.shiftKey ? 'true' : 'false') + ')', parseResult);
});

onBtn('btn-fit', function (e) {
  runJSX('kaycee_fitToComp(' + (e.shiftKey ? 'true' : 'false') + ')', parseResult);
});

// ── Opacity Sync (Input + Slider + Preset Chips + AE Apply) ──
var opacityInput  = btn('opacity-input');
var opacitySlider = btn('opacity-slider');

function syncOpacityUI(val) {
  var num = Math.max(0, Math.min(100, Math.round(parseFloat(val) || 0)));
  if (opacityInput)  opacityInput.value = num;
  if (opacitySlider) {
    opacitySlider.value = num;
    updateSliderFill(opacitySlider);
  }
  document.querySelectorAll('.opacity-chip').forEach(function (chip) {
    var cv = parseInt(chip.getAttribute('data-opacity'), 10);
    if (cv === num) chip.classList.add('active-clear');
    else chip.classList.remove('active-clear');
  });
  return num;
}

onBtn('btn-opacity', function () {
  var val = syncOpacityUI(opacityInput ? opacityInput.value : 100);
  runJSX('kaycee_setOpacity(' + val + ')', parseResult);
});

if (opacityInput) {
  opacityInput.addEventListener('input', function () {
    syncOpacityUI(this.value);
  });
  opacityInput.addEventListener('wheel', function (e) {
    e.preventDefault();
    var cur = parseFloat(this.value);
    if (isNaN(cur)) cur = 100;
    var next = syncOpacityUI(cur + (e.deltaY < 0 ? 1 : -1));
    this.value = next;
  }, { passive: false });
}

if (opacitySlider) {
  updateSliderFill(opacitySlider);
  opacitySlider.addEventListener('input', function () {
    syncOpacityUI(this.value);
  });
  opacitySlider.addEventListener('change', function () {
    var val = syncOpacityUI(this.value);
    runJSX('kaycee_setOpacity(' + val + ')', parseResult);
  });
}

document.querySelectorAll('.opacity-chip').forEach(function (chip) {
  chip.addEventListener('click', function () {
    var val = syncOpacityUI(this.getAttribute('data-opacity'));
    runJSX('kaycee_setOpacity(' + val + ')', parseResult);
  });
});

// ── Anchor D-Pad with Active Highlight & Status Sync ─────────
var dpadMap = {
  'dpad-tl': { coords: [0.0, 0.0], label: 'Top Left ↖' },
  'dpad-tm': { coords: [0.5, 0.0], label: 'Top Mid ↑' },
  'dpad-tr': { coords: [1.0, 0.0], label: 'Top Right ↗' },
  'dpad-ml': { coords: [0.0, 0.5], label: 'Mid Left ←' },
  'dpad-mc': { coords: [0.5, 0.5], label: 'Center ◎' },
  'dpad-mr': { coords: [1.0, 0.5], label: 'Mid Right →' },
  'dpad-bl': { coords: [0.0, 1.0], label: 'Bot Left ↙' },
  'dpad-bm': { coords: [0.5, 1.0], label: 'Bot Mid ↓' },
  'dpad-br': { coords: [1.0, 1.0], label: 'Bot Right ↘' }
};

Object.keys(dpadMap).forEach(function (id) {
  var entry = dpadMap[id];
  onBtn(id, function () {
    Object.keys(dpadMap).forEach(function (otherId) {
      var el = btn(otherId);
      if (el) {
        el.classList.remove('center', 'active-clear');
      }
    });
    var clicked = btn(id);
    if (clicked) clicked.classList.add('center', 'active-clear');

    var badge = btn('anchor-status-badge');
    var stat  = btn('comp-status-anchor');
    if (badge) badge.textContent = entry.label;
    if (stat)  stat.textContent  = entry.label;

    runJSX('kaycee_dpad(' + entry.coords[0] + ',' + entry.coords[1] + ')', parseResult);
  });
});

// ── Dock Actions (Trash, Lock, Preferences) ──────────────────
onBtn('btn-trash', function () { runJSX('kaycee_deleteLayers()', parseResult); });
onBtn('btn-shield', function () { runJSX('kaycee_lockLayers()', parseResult); });
onBtn('btn-gear', openSettings);
onBtn('btn-quick-wrap-badge', openSettings);

// ── Settings / Preferences Panel State ───────────────────────
var settingsPanel = btn('settings-panel');
var bgLayer       = btn('bg-layer');
var bgOverlay     = btn('bg-overlay');

var DEFAULT_WALLPAPER_SRC = 'assets/Anime_Sky.png';
var DEFAULT_MASCOT_SRC    = 'assets/Columbina.png';
var DEFAULT_MASCOT_NAME   = 'Columbina.png';

var pendingFileDataURL = null;
var pendingFileType    = null; // 'image' | 'video' | 'cleared' | null (default sky)

var mascotState = {
  enabled: true,
  wrapMode: 'tight', // 'tight' | 'behind'
  scale: 100,
  opacity: 100,
  dataURL: null,
  name: DEFAULT_MASCOT_NAME
};

function openSettings() {
  if (settingsPanel) settingsPanel.classList.add('open');
  updateCacheStats();
  if (window.KayceeEngineManager) window.KayceeEngineManager.checkStatus();
}

function closeSettings() {
  if (settingsPanel) settingsPanel.classList.remove('open');
}

onBtn('btn-settings-close', closeSettings);

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && settingsPanel && settingsPanel.classList.contains('open')) {
    closeSettings();
  }
});

// ── IndexedDB Persistence ────────────────────────────────────
var DB_NAME    = 'kaycee_db';
var DB_VERSION = 1;
var STORE_NAME = 'bg_store';
var db         = null;

function openDB(onReady, onError) {
  if (db) { onReady(db); return; }
  var req = indexedDB.open(DB_NAME, DB_VERSION);
  req.onupgradeneeded = function (e) {
    var database = e.target.result;
    if (!database.objectStoreNames.contains(STORE_NAME)) {
      database.createObjectStore(STORE_NAME);
    }
  };
  req.onsuccess = function (e) { db = e.target.result; onReady(db); };
  req.onerror   = function (e) {
    console.warn('[Kaycee] IndexedDB error:', e.target.error);
    if (typeof onError === 'function') onError(e.target.error);
  };
}

function dbPut(key, value, onDone) {
  openDB(function (database) {
    var tx = database.transaction(STORE_NAME, 'readwrite');
    var req = tx.objectStore(STORE_NAME).put(value, key);
    req.onsuccess = function () { if (typeof onDone === 'function') onDone(true); };
    req.onerror   = function () { if (typeof onDone === 'function') onDone(false); };
  });
}

function dbGet(key, cb) {
  openDB(function (database) {
    var tx = database.transaction(STORE_NAME, 'readonly');
    var req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = function (e) { cb(e.target.result); };
    req.onerror   = function () { cb(undefined); };
  }, function () { cb(undefined); });
}

function dbDelete(key, onDone) {
  openDB(function (database) {
    var tx = database.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = function () { if (typeof onDone === 'function') onDone(); };
  });
}

// ── Background Media Controls ────────────────────────────────
onBtn('btn-pick-file', function () {
  var inp = btn('bg-file-input');
  if (inp) inp.click();
});

function updateBgFileInfo(name, type) {
  var nameEl = btn('bg-file-name');
  var iconEl = btn('bg-file-icon');
  if (nameEl) nameEl.textContent = name || 'Anime_Sky.png';
  if (iconEl) {
    if (type === 'video')        iconEl.textContent = '🎬';
    else if (type === 'cleared') iconEl.textContent = '✨';
    else                         iconEl.textContent = '🖼️';
  }
}

var bgFileInput = btn('bg-file-input');
if (bgFileInput) {
  bgFileInput.addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    pendingFileType = file.type.indexOf('video') === 0 ? 'video' : 'image';
    updateBgFileInfo(file.name, pendingFileType);

    var reader = new FileReader();
    reader.onload = function (ev) {
      pendingFileDataURL = ev.target.result;
      applyBackground();
      saveSettings();
    };
    reader.readAsDataURL(file);
  });
}

onBtn('btn-clear-bg', function () {
  pendingFileDataURL = null;
  pendingFileType    = 'cleared';
  if (bgFileInput) bgFileInput.value = '';
  updateBgFileInfo('Sky Gradient (Cleared)', 'cleared');
  applyBackground();
  saveSettings();
});

function applyBackground() {
  if (!bgLayer) return;
  var existingVideo = bgLayer.querySelector('video');
  if (existingVideo) {
    existingVideo.pause();
    bgLayer.removeChild(existingVideo);
  }
  bgLayer.classList.remove('has-image');
  bgLayer.style.backgroundImage = '';
  bgLayer.style.background      = '';

  if (pendingFileType === 'cleared') {
    return; // Uses clean --bg-sky gradient
  }

  if (pendingFileType === 'video' && pendingFileDataURL) {
    bgLayer.style.background = '#0d1528';
    var video = document.createElement('video');
    video.src         = pendingFileDataURL;
    video.autoplay    = true;
    video.loop        = true;
    video.muted       = true;
    video.playsInline = true;
    bgLayer.appendChild(video);
    video.load();
    video.play().catch(function () {
      document.addEventListener('click', function retry() {
        video.play().catch(function () {});
        document.removeEventListener('click', retry);
      }, { once: true });
    });
    return;
  }

  var srcUrl = (pendingFileType === 'image' && pendingFileDataURL)
    ? pendingFileDataURL
    : DEFAULT_WALLPAPER_SRC;

  bgLayer.classList.add('has-image');
  bgLayer.style.backgroundImage    = 'url("' + srcUrl + '")';
  bgLayer.style.backgroundSize     = 'cover';
  bgLayer.style.backgroundPosition = 'center';
  bgLayer.style.backgroundRepeat   = 'no-repeat';
}

// ── Mascot PNG Silhouette Analysis, Dominant Shadow & Tight Wrap
var cachedContour = null; // { leftFrac[10], rightFrac[10], aspect }

function extractMascotContourAndColor(imgEl) {
  if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) return;

  var nw = imgEl.naturalWidth;
  var nh = imgEl.naturalHeight;
  var sampleW = Math.min(220, nw);
  var sampleH = Math.max(20, Math.round(sampleW * (nh / nw)));

  var canvas = document.createElement('canvas');
  canvas.width  = sampleW;
  canvas.height = sampleH;
  var ctx = canvas.getContext('2d');

  try {
    ctx.drawImage(imgEl, 0, 0, sampleW, sampleH);
    var data = ctx.getImageData(0, 0, sampleW, sampleH).data;
  } catch (err) {
    // Fallback if canvas tainted
    applyTightWrapLayout();
    return;
  }

  // 1. Dominant chromatic shadow color extraction
  var vividSamples = [];
  var nonWhiteSamples = [];

  for (var idx = 0; idx < data.length; idx += 16) {
    var r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];
    if (a < 180) continue;

    var maxc = Math.max(r, g, b) / 255;
    var minc = Math.min(r, g, b) / 255;
    var sat  = maxc > 0 ? (maxc - minc) / maxc : 0;

    if (sat > 0.22 && maxc > 0.18 && maxc < 0.92) {
      vividSamples.push([r, g, b]);
    }
    if (maxc < 0.86) {
      nonWhiteSamples.push([r, g, b]);
    }
  }

  var chosen = vividSamples.length > 40 ? vividSamples : nonWhiteSamples;
  if (chosen.length > 0) {
    var sr = 0, sg = 0, sb = 0;
    for (var i = 0; i < chosen.length; i++) {
      sr += chosen[i][0];
      sg += chosen[i][1];
      sb += chosen[i][2];
    }
    var avgR = Math.round(sr / chosen.length);
    var avgG = Math.round(sg / chosen.length);
    var avgB = Math.round(sb / chosen.length);
    document.documentElement.style.setProperty(
      '--mascot-shadow-color',
      'rgba(' + avgR + ', ' + avgG + ', ' + avgB + ', 0.87)'
    );
  }

  // 2. 20-band horizontal silhouette left/right contours
  var bands = 20;
  var leftFrac  = [];
  var rightFrac = [];

  for (var band = 0; band < bands; band++) {
    var y0 = Math.floor((band * sampleH) / bands);
    var y1 = Math.floor(((band + 1) * sampleH) / bands);
    var minX = sampleW;
    var maxX = -1;

    for (var y = y0; y < y1; y++) {
      var rowOff = y * sampleW * 4;
      for (var x = 0; x < sampleW; x++) {
        if (data[rowOff + x * 4 + 3] > 56) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }

    leftFrac.push(maxX >= minX ? (minX / sampleW) : 0.25);
    rightFrac.push(maxX >= minX ? ((maxX + 1) / sampleW) : 0.75);
  }

  cachedContour = {
    leftFrac:  leftFrac,
    rightFrac: rightFrac,
    aspect:    nw / nh
  };

  applyTightWrapLayout();
}

function getSilhouetteSpanInY(contour, mascotTop, mascotH, mascotLeft, mascotW, yStart, yEnd) {
  var minLeft  = mascotLeft + mascotW * 0.25;
  var maxRight = mascotLeft + mascotW * 0.75;
  var bands    = contour.leftFrac.length;
  var anyHit   = false;

  for (var i = 0; i < bands; i++) {
    var bTop = mascotTop + (i * mascotH) / bands;
    var bBot = mascotTop + ((i + 1) * mascotH) / bands;
    if (bBot >= yStart && bTop <= yEnd) {
      var lx = mascotLeft + contour.leftFrac[i] * mascotW;
      var rx = mascotLeft + contour.rightFrac[i] * mascotW;
      if (!anyHit) {
        minLeft  = lx;
        maxRight = rx;
        anyHit   = true;
      } else {
        if (lx < minLeft)  minLeft  = lx;
        if (rx > maxRight) maxRight = rx;
      }
    }
  }
  return anyHit ? { left: minLeft, right: maxRight } : null;
}

function applyTightWrapLayout() {
  var vw = window.innerWidth  || 620;
  var vh = window.innerHeight || 520;
  var root = document.documentElement;

  // Body mode flags
  document.body.classList.remove('mascot-tight-active', 'mascot-behind', 'mascot-off');
  if (!mascotState.enabled) {
    document.body.classList.add('mascot-off');
  } else if (mascotState.wrapMode === 'behind') {
    document.body.classList.add('mascot-behind');
  } else {
    document.body.classList.add('mascot-tight-active');
  }

  if (!mascotState.enabled || mascotState.wrapMode !== 'tight' || vw < 520) {
    return;
  }

  // Fit mascot proportionally in viewport height (~73.5% height -> 382px at H=520)
  var aspect   = (cachedContour && cachedContour.aspect) ? cachedContour.aspect : 0.6494;
  var mascotH  = Math.round(vh * 0.735);
  var mascotW  = Math.round(mascotH * aspect);
  var scaleFac = (mascotState.scale || 100) / 100;

  // Shift mascot slightly right of center so left controls have generous room
  var effW = mascotW * scaleFac;
  var effH = mascotH * scaleFac;
  var mascotTop  = vh - effH;
  var mascotLeft = Math.round((vw - mascotW) * 0.527);
  var effLeft    = Math.round(mascotLeft - (effW - mascotW) * 0.5);

  root.style.setProperty('--mascot-left',   mascotLeft + 'px');
  root.style.setProperty('--mascot-width',  mascotW + 'px');
  root.style.setProperty('--mascot-height', mascotH + 'px');

  if (!cachedContour) return;

  // Shell horizontal inner boundaries: padding 12px each side (no outer inset anymore)
  var leftEdgeX   = 12;
  var rightEdgeX  = vw - 12;
  var gutter      = -6; // Negative gutter merges card borders smoothly right under mascot contour
  var maxCorridor = Math.floor((vw - 44) * 0.45);

  // Vertical card bands mapped cleanly across viewport height
  var rRatio = vh / 520;
  var leftBands = [
    { key: '--tight-l1', y0: 52 * rRatio,  y1: 112 * rRatio, minW: 180 },
    { key: '--tight-l2', y0: 114 * rRatio, y1: 210 * rRatio, minW: 175 },
    { key: '--tight-l3', y0: 216 * rRatio, y1: 310 * rRatio, minW: 180 },
    { key: '--tight-l4', y0: 314 * rRatio, y1: 422 * rRatio, minW: 170 },
    { key: '--tight-l5', y0: 446 * rRatio, y1: 506 * rRatio, minW: 160 }
  ];

  leftBands.forEach(function (b) {
    var span = getSilhouetteSpanInY(cachedContour, mascotTop, effH, effLeft, effW, b.y0, b.y1);
    var avail = span ? Math.floor(span.left - gutter - leftEdgeX) : maxCorridor;
    var w = Math.max(b.minW, Math.min(maxCorridor, avail));
    root.style.setProperty(b.key, Math.round(w) + 'px');
  });

  var rightBands = [
    { key: '--tight-r1', y0: 52 * rRatio,  y1: 194 * rRatio, minW: 180 },
    { key: '--tight-r2', y0: 200 * rRatio, y1: 278 * rRatio, minW: 165 },
    { key: '--tight-r3', y0: 284 * rRatio, y1: 382 * rRatio, minW: 145 },
    { key: '--tight-r4', y0: 388 * rRatio, y1: 452 * rRatio, minW: 145 }
  ];

  rightBands.forEach(function (b) {
    var span = getSilhouetteSpanInY(cachedContour, mascotTop, effH, effLeft, effW, b.y0, b.y1);
    var avail = span ? Math.floor(rightEdgeX - (span.right + gutter)) : maxCorridor;
    var w = Math.max(b.minW, Math.min(maxCorridor, avail));
    root.style.setProperty(b.key, Math.round(w) + 'px');
  });
}

function updateMascotUI() {
  var imgEl   = btn('mascot-img');
  var thumbEl = btn('char-thumb');
  var nameEl  = btn('char-file-name');

  var src = mascotState.dataURL || DEFAULT_MASCOT_SRC;
  if (imgEl && imgEl.getAttribute('src') !== src) {
    imgEl.src = src;
  }
  if (thumbEl) thumbEl.src = src;
  if (nameEl)  nameEl.textContent = mascotState.enabled ? (mascotState.name || DEFAULT_MASCOT_NAME) : 'Off';

  var root = document.documentElement;
  root.style.setProperty('--mascot-scale',   (mascotState.scale / 100).toFixed(2));
  root.style.setProperty('--mascot-opacity', (mascotState.opacity / 100).toFixed(2));

  var elScaleVal   = btn('val-mascot-scale');
  var elOpacityVal = btn('val-mascot-opacity');
  if (elScaleVal)   elScaleVal.textContent   = mascotState.scale + '%';
  if (elOpacityVal) elOpacityVal.textContent = mascotState.opacity + '%';
  // Sync sliders if present
  var slS = document.getElementById('slider-mascot-scale');
  var slO = document.getElementById('slider-mascot-opacity');
  if (slS) { slS.value = mascotState.scale; updateSliderFill(slS); }
  if (slO) { slO.value = mascotState.opacity; updateSliderFill(slO); }

  var btnTight  = btn('btn-wrap-tight');
  var btnBehind = btn('btn-wrap-behind');
  var badgeWrap = btn('prefs-wrap-badge');
  var btnClearChar = btn('btn-clear-char');

  if (btnTight) {
    if (mascotState.wrapMode === 'tight' && mascotState.enabled) {
      btnTight.classList.add('active-clear');
      btnTight.textContent = 'Tight Wrap ✓';
    } else {
      btnTight.classList.remove('active-clear');
      btnTight.textContent = 'Tight Wrap';
    }
  }
  if (btnBehind) {
    if (mascotState.wrapMode === 'behind' && mascotState.enabled) {
      btnBehind.classList.add('active-clear');
      btnBehind.textContent = 'Behind UI ✓';
    } else {
      btnBehind.classList.remove('active-clear');
      btnBehind.textContent = 'Behind UI';
    }
  }
  if (btnClearChar) {
    btnClearChar.textContent = mascotState.enabled ? 'Off' : 'Show ✓';
    if (!mascotState.enabled) btnClearChar.classList.add('active-clear');
    else btnClearChar.classList.remove('active-clear');
  }

  var badgeText = !mascotState.enabled
    ? 'Off'
    : (mascotState.wrapMode === 'tight' ? 'Tight · Top ✓' : 'Behind UI ✓');
  if (badgeWrap) badgeWrap.textContent = mascotState.enabled
    ? (mascotState.wrapMode === 'tight' ? 'Tight ✓' : 'Behind ✓')
    : 'Off';

  ['quick-wrap-label', 'audio-wrap-label', 'bg-wrap-label', 'cap-wrap-label'].forEach(function (id) {
    var el = btn(id);
    if (el) el.textContent = badgeText;
  });

  var baseName = (mascotState.name || DEFAULT_MASCOT_NAME).replace(/\.[^.]+$/, '');
  var capText = mascotState.enabled ? (baseName + ' · Active') : 'Hidden';
  ['quick-mascot-name', 'audio-mascot-name', 'bg-mascot-name', 'cap-mascot-name'].forEach(function (id) {
    var el = btn(id);
    if (el) el.textContent = capText;
  });

  applyTightWrapLayout();
}

var mascotImgEl = btn('mascot-img');
if (mascotImgEl) {
  mascotImgEl.addEventListener('load', function () {
    extractMascotContourAndColor(mascotImgEl);
  });
  if (mascotImgEl.complete && mascotImgEl.naturalWidth > 0) {
    extractMascotContourAndColor(mascotImgEl);
  }
}

window.addEventListener('resize', applyTightWrapLayout);

// Preferences Mascot Controls
onBtn('btn-pick-char', function () {
  var inp = btn('char-file-input');
  if (inp) inp.click();
});

var charFileInput = btn('char-file-input');
if (charFileInput) {
  charFileInput.addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      mascotState.enabled = true;
      mascotState.dataURL = ev.target.result;
      mascotState.name    = file.name;
      updateMascotUI();
      saveSettings();
    };
    reader.readAsDataURL(file);
  });
}

onBtn('btn-clear-char', function () {
  mascotState.enabled = !mascotState.enabled;
  updateMascotUI();
  saveSettings();
});

onBtn('btn-wrap-tight', function () {
  mascotState.enabled  = true;
  mascotState.wrapMode = 'tight';
  updateMascotUI();
  saveSettings();
});

onBtn('btn-wrap-behind', function () {
  mascotState.enabled  = true;
  mascotState.wrapMode = 'behind';
  updateMascotUI();
  saveSettings();
});

onBtn('btn-mascot-scale', function () {
  var steps = [100, 115, 85];
  var nextIdx = (steps.indexOf(mascotState.scale) + 1) % steps.length;
  mascotState.scale = steps[nextIdx];
  updateMascotUI();
  saveSettings();
});

onBtn('btn-mascot-opacity', function () {
  var steps = [100, 85, 70];
  var nextIdx = (steps.indexOf(mascotState.opacity) + 1) % steps.length;
  mascotState.opacity = steps[nextIdx];
  updateMascotUI();
  saveSettings();
});

// -- Mascot Scale / Opacity Sliders --
(function () {
  var sliderScale   = document.getElementById('slider-mascot-scale');
  var sliderOpacity = document.getElementById('slider-mascot-opacity');

  if (sliderScale) {
    sliderScale.addEventListener('input', function () {
      mascotState.scale = parseInt(this.value, 10);
      var valEl = document.getElementById('val-mascot-scale');
      if (valEl) valEl.textContent = mascotState.scale + '%';
      document.documentElement.style.setProperty('--mascot-scale', (mascotState.scale / 100).toFixed(2));
      updateSliderFill(sliderScale);
      applyTightWrapLayout();
    });
    sliderScale.addEventListener('change', function () { saveSettings(); });
    updateSliderFill(sliderScale);
  }

  if (sliderOpacity) {
    sliderOpacity.addEventListener('input', function () {
      mascotState.opacity = parseInt(this.value, 10);
      var valEl = document.getElementById('val-mascot-opacity');
      if (valEl) valEl.textContent = mascotState.opacity + '%';
      document.documentElement.style.setProperty('--mascot-opacity', (mascotState.opacity / 100).toFixed(2));
      updateSliderFill(sliderOpacity);
    });
    sliderOpacity.addEventListener('change', function () { saveSettings(); });
    updateSliderFill(sliderOpacity);
  }
}());
// ── Theme Color, Glow Strength & Frost Sliders ───────────────
var fontColorInput  = btn('font-color-input');
var fontColorHex    = btn('font-color-hex');
var sliderGlow      = btn('slider-glow-strength');
var valGlow         = btn('val-glow-strength');
var sliderBlur      = btn('slider-blur');
var valBlur         = btn('val-blur');
var sliderOverlay   = btn('slider-overlay');
var valOverlay      = btn('val-overlay');
var sliderBtnBlur   = btn('slider-btn-blur');
var valBtnBlur      = btn('val-btn-blur');

var DEFAULT_FONT_COLOR    = '#1d6ff2';
var DEFAULT_GLOW_STRENGTH = 35;

function hexToRgb(hex) {
  var c = (hex || DEFAULT_FONT_COLOR).replace('#', '');
  if (c.length === 3) c = c[0]+c[0]+c[1]+c[1]+c[2]+c[2];
  return {
    r: parseInt(c.substring(0, 2), 16) || 29,
    g: parseInt(c.substring(2, 4), 16) || 111,
    b: parseInt(c.substring(4, 6), 16) || 242
  };
}

function applyFontColor(hex) {
  var rgb    = hexToRgb(hex);
  var rgbStr = rgb.r + ',' + rgb.g + ',' + rgb.b;
  var glow55 = 'rgba(' + rgbStr + ',0.35)';
  var light  = 'rgb(' + Math.min(255, rgb.r+45) + ',' + Math.min(255, rgb.g+45) + ',' + Math.min(255, rgb.b+45) + ')';

  document.documentElement.style.setProperty('--accent',       hex);
  document.documentElement.style.setProperty('--accent-rgb',   rgbStr);
  document.documentElement.style.setProperty('--accent-glow',  glow55);
  document.documentElement.style.setProperty('--accent-light', light);
  if (fontColorHex) fontColorHex.textContent = hex.toUpperCase() + ' · Pick';
}

function applyGlowStrength(pct) {
  var clean = Math.max(0, Math.min(100, parseInt(pct, 10) || 0));
  if (sliderGlow) {
    sliderGlow.value = clean;
    updateSliderFill(sliderGlow);
  }
  if (valGlow) valGlow.textContent = clean + '%';
  document.documentElement.style.setProperty('--glow-opacity', (clean / 100).toFixed(2));

  document.querySelectorAll('.glow-preset-btn').forEach(function (b) {
    var g = parseInt(b.getAttribute('data-glow'), 10);
    if (g === clean) {
      b.classList.add('active-clear');
      b.textContent = g === 35 ? 'Soft ✓' : (g === 65 ? 'Med ✓' : 'Off ✓');
    } else {
      b.classList.remove('active-clear');
      b.textContent = g === 35 ? 'Soft' : (g === 65 ? 'Med' : 'Off');
    }
  });
}

if (fontColorInput) {
  fontColorInput.addEventListener('input', function () {
    applyFontColor(this.value);
  });
}

onBtn('btn-font-color-reset', function () {
  if (fontColorInput) fontColorInput.value = DEFAULT_FONT_COLOR;
  applyFontColor(DEFAULT_FONT_COLOR);
  applyGlowStrength(DEFAULT_GLOW_STRENGTH);
});

if (sliderGlow) {
  sliderGlow.addEventListener('input', function () {
    applyGlowStrength(this.value);
  });
}

document.querySelectorAll('.glow-preset-btn').forEach(function (b) {
  b.addEventListener('click', function () {
    applyGlowStrength(this.getAttribute('data-glow'));
  });
});

if (sliderBlur) {
  sliderBlur.addEventListener('input', function () {
    var v = sliderBlur.value;
    if (valBlur) valBlur.textContent = v + 'px';
    document.documentElement.style.setProperty('--blur-amount', v + 'px');
    document.body.classList.toggle('no-bg-blur', !(parseFloat(v) > 0));
    updateSliderFill(sliderBlur);
  });
}

if (sliderOverlay) {
  sliderOverlay.addEventListener('input', function () {
    var v = sliderOverlay.value;
    if (valOverlay) valOverlay.textContent = v + '%';
    document.documentElement.style.setProperty('--overlay-opacity', (v / 100).toFixed(2));
    updateSliderFill(sliderOverlay);
  });
}

if (sliderBtnBlur) {
  sliderBtnBlur.addEventListener('input', function () {
    var v = sliderBtnBlur.value;
    if (valBtnBlur) valBtnBlur.textContent = v + 'px';
    document.documentElement.style.setProperty('--card-blur', v + 'px');
    document.documentElement.style.setProperty('--btn-blur', v + 'px');
    document.body.classList.toggle('no-card-blur', !(parseFloat(v) > 0));
    updateSliderFill(sliderBtnBlur);
  });
}

// ── Reset All Settings & Save/Apply ──────────────────────────
onBtn('btn-settings-reset-all', function () {
  if (sliderBlur)    { sliderBlur.value = 0; if (valBlur) valBlur.textContent = '0px'; updateSliderFill(sliderBlur); }
  if (sliderOverlay) { sliderOverlay.value = 6; if (valOverlay) valOverlay.textContent = '6%'; updateSliderFill(sliderOverlay); }
  if (sliderBtnBlur) { sliderBtnBlur.value = 8; if (valBtnBlur) valBtnBlur.textContent = '8px'; updateSliderFill(sliderBtnBlur); }
  document.documentElement.style.setProperty('--blur-amount', '0px');
  document.documentElement.style.setProperty('--overlay-opacity', '0.06');
  document.documentElement.style.setProperty('--card-blur', '6px');
  document.documentElement.style.setProperty('--btn-blur', '8px');
  document.body.classList.add('no-bg-blur');
  document.body.classList.remove('no-card-blur');

  if (fontColorInput) fontColorInput.value = DEFAULT_FONT_COLOR;
  applyFontColor(DEFAULT_FONT_COLOR);
  applyGlowStrength(DEFAULT_GLOW_STRENGTH);

  pendingFileDataURL = null;
  pendingFileType    = null;
  if (bgFileInput) bgFileInput.value = '';
  updateBgFileInfo('Anime_Sky.png', 'image');
  applyBackground();

  mascotState = {
    enabled:  true,
    wrapMode: 'tight',
    scale:    100,
    opacity:  100,
    dataURL:  null,
    name:     DEFAULT_MASCOT_NAME
  };
  if (charFileInput) charFileInput.value = '';
  updateMascotUI();

  compPresets = JSON.parse(JSON.stringify(DEFAULT_COMP_PRESETS));
  saveCompPresets();
  renderCompPresetButtons();

  fpsPresets = JSON.parse(JSON.stringify(DEFAULT_FPS_PRESETS));
  saveFpsPresets();
  renderCompFpsButtons();

  saveSettings();
});

onBtn('btn-settings-apply', function () {
  applyBackground();
  applyTightWrapLayout();
  saveSettings();
  closeSettings();
});

// ── Save & Load Settings ─────────────────────────────────────
function saveSettings() {
  var settings = {
    bgFileType:     pendingFileType || null,
    blurAmount:     sliderBlur ? sliderBlur.value : '0',
    overlayOpacity: sliderOverlay ? sliderOverlay.value : '6',
    btnBlur:        sliderBtnBlur ? sliderBtnBlur.value : '8',
    fontColor:      fontColorInput ? fontColorInput.value : DEFAULT_FONT_COLOR,
    glowStrength:   sliderGlow ? sliderGlow.value : String(DEFAULT_GLOW_STRENGTH),
    hasBg:          !!pendingFileDataURL,
    mascotEnabled:  mascotState.enabled,
    mascotWrapMode: mascotState.wrapMode,
    mascotScale:    mascotState.scale,
    mascotOpacity:  mascotState.opacity,
    mascotName:     mascotState.name,
    hasCustomChar:  !!mascotState.dataURL
  };
  try {
    localStorage.setItem('kaycee_settings', JSON.stringify(settings));
  } catch (e) {
    console.warn('[Kaycee] localStorage save error:', e);
  }

  if (pendingFileDataURL) dbPut('bgFileDataURL', pendingFileDataURL);
  else dbDelete('bgFileDataURL');

  if (mascotState.dataURL) dbPut('charFileDataURL', mascotState.dataURL);
  else dbDelete('charFileDataURL');
}

function loadSettings() {
  var settings = {};
  try {
    var raw = localStorage.getItem('kaycee_settings');
    if (raw) settings = JSON.parse(raw);
  } catch (e) {}

  var bAmt = settings.blurAmount !== undefined ? settings.blurAmount : '0';
  var oAmt = settings.overlayOpacity !== undefined ? settings.overlayOpacity : '6';
  var cAmt = settings.btnBlur !== undefined ? settings.btnBlur : '8';

  if (sliderBlur)    { sliderBlur.value = bAmt; if (valBlur) valBlur.textContent = bAmt + 'px'; updateSliderFill(sliderBlur); }
  if (sliderOverlay) { sliderOverlay.value = oAmt; if (valOverlay) valOverlay.textContent = oAmt + '%'; updateSliderFill(sliderOverlay); }
  if (sliderBtnBlur) { sliderBtnBlur.value = cAmt; if (valBtnBlur) valBtnBlur.textContent = cAmt + 'px'; updateSliderFill(sliderBtnBlur); }

  document.documentElement.style.setProperty('--blur-amount', bAmt + 'px');
  document.documentElement.style.setProperty('--overlay-opacity', (parseFloat(oAmt) / 100).toFixed(2));
  document.documentElement.style.setProperty('--btn-blur', cAmt + 'px');
  document.documentElement.style.setProperty('--card-blur', cAmt + 'px');
  document.body.classList.toggle('no-bg-blur', !(parseFloat(bAmt) > 0));
  document.body.classList.toggle('no-card-blur', !(parseFloat(cAmt) > 0));

  var activeColor = settings.fontColor || DEFAULT_FONT_COLOR;
  if (fontColorInput) fontColorInput.value = activeColor;
  applyFontColor(activeColor);

  var glowAmt = settings.glowStrength !== undefined ? settings.glowStrength : DEFAULT_GLOW_STRENGTH;
  applyGlowStrength(glowAmt);

  // Restore Mascot preferences
  mascotState.enabled  = settings.mascotEnabled !== undefined ? settings.mascotEnabled : true;
  mascotState.wrapMode = settings.mascotWrapMode || 'tight';
  mascotState.scale    = settings.mascotScale || 100;
  mascotState.opacity  = settings.mascotOpacity || 100;
  mascotState.name     = settings.mascotName || DEFAULT_MASCOT_NAME;
  // Sync sliders to restored values
  var slS2 = document.getElementById('slider-mascot-scale');
  var slO2 = document.getElementById('slider-mascot-opacity');
  if (slS2) { slS2.value = mascotState.scale; updateSliderFill(slS2); }
  if (slO2) { slO2.value = mascotState.opacity; updateSliderFill(slO2); }

  if (settings.hasCustomChar) {
    dbGet('charFileDataURL', function (dataURL) {
      if (dataURL) mascotState.dataURL = dataURL;
      updateMascotUI();
    });
  } else {
    updateMascotUI();
  }

  // Restore Background wallpaper or load default Anime Sky
  if (settings.bgFileType === 'cleared') {
    pendingFileType = 'cleared';
    updateBgFileInfo('Sky Gradient (Cleared)', 'cleared');
    applyBackground();
  } else if (settings.hasBg) {
    dbGet('bgFileDataURL', function (dataURL) {
      if (dataURL) {
        pendingFileDataURL = dataURL;
        pendingFileType    = settings.bgFileType || 'image';
        updateBgFileInfo(pendingFileType === 'video' ? 'Saved Video' : 'Custom Wallpaper', pendingFileType);
      } else {
        pendingFileType = null;
        updateBgFileInfo('Anime_Sky.png', 'image');
      }
      applyBackground();
    });
  } else {
    pendingFileType = null;
    updateBgFileInfo('Anime_Sky.png', 'image');
    applyBackground();
  }

  loadCompPresets();
  renderCompPresetButtons();
  loadFpsPresets();
  renderCompFpsButtons();
}

// ── Comp Size Presets ────────────────────────────────────────
var DEFAULT_COMP_PRESETS = [
  { id: 'p_16_9', name: '16:9', width: 1920, height: 1080 },
  { id: 'p_9_16', name: '9:16', width: 1080, height: 1920 },
  { id: 'p_1_1',  name: '1:1',  width: 1080, height: 1080 },
  { id: 'p_4_5',  name: '4:5',  width: 1080, height: 1350 }
];
var compPresets = [];
var activeSizeId = null;

function loadCompPresets() {
  compPresets = [];
  try {
    var raw = localStorage.getItem('kaycee_comp_presets');
    if (raw) compPresets = JSON.parse(raw);
  } catch (e) {}
  if (!Array.isArray(compPresets) || compPresets.length === 0) {
    compPresets = JSON.parse(JSON.stringify(DEFAULT_COMP_PRESETS));
  }
}

function saveCompPresets() {
  try { localStorage.setItem('kaycee_comp_presets', JSON.stringify(compPresets)); } catch (e) {}
}

function renderCompPresetButtons() {
  var container = btn('comp-preset-buttons');
  if (!container) return;
  container.innerHTML = '';

  if (compPresets.length === 0) {
    var emptyMsg = document.createElement('span');
    emptyMsg.style.cssText = 'font-size:8.5px;color:rgba(255,255,255,0.75);grid-column:span 2;text-align:center;padding:6px 0;';
    emptyMsg.textContent = 'No presets. Click + to add.';
    container.appendChild(emptyMsg);
    return;
  }

  compPresets.forEach(function (p, index) {
    var b = document.createElement('button');
    b.className = 'comp-preset-btn' + (p.id === activeSizeId ? ' active' : '');
    b.setAttribute('title', p.name + ' (' + p.width + ' × ' + p.height + ') | Right-click to delete');

    var nameSpan = document.createElement('span');
    nameSpan.className = 'preset-btn-name';
    nameSpan.textContent = p.name;

    var dimsSpan = document.createElement('span');
    dimsSpan.className = 'preset-btn-dims';
    dimsSpan.textContent = p.width + '×' + p.height;

    var delBadge = document.createElement('span');
    delBadge.className = 'preset-badge-del';
    delBadge.textContent = '✕';
    delBadge.addEventListener('click', function (e) {
      e.stopPropagation();
      deletePresetByIndex(index);
    });

    b.appendChild(nameSpan);
    b.appendChild(dimsSpan);
    b.appendChild(delBadge);

    b.addEventListener('click', function () {
      activeSizeId = p.id;
      renderCompPresetButtons();
      var statSize = btn('comp-status-size');
      if (statSize) statSize.textContent = p.width + '×' + p.height;
      runJSX('kaycee_setCompSize(' + p.width + ',' + p.height + ')', function (res) {
        parseResult(res);
        syncActiveCompStatus(true);
      });
    });

    b.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      if (confirm('Delete preset "' + p.name + '" (' + p.width + '×' + p.height + ')?')) {
        deletePresetByIndex(index);
      }
    });

    container.appendChild(b);
  });
}

function deletePresetByIndex(index) {
  if (index >= 0 && index < compPresets.length) {
    compPresets.splice(index, 1);
    saveCompPresets();
    renderCompPresetButtons();
  }
}

onBtn('btn-toggle-add-preset', function () {
  var drawer = btn('inline-add-preset-box');
  var toggle = btn('btn-toggle-add-preset');
  var icon   = btn('toggle-preset-icon');
  var sec    = btn('section-comp-size');
  if (!drawer) return;

  var isCollapsed = drawer.classList.contains('collapsed');
  if (isCollapsed) {
    drawer.classList.remove('collapsed');
    if (toggle) toggle.classList.add('active');
    if (icon)   icon.textContent = '✕';
    if (sec)    sec.classList.add('edit-mode');
    var nameInput = btn('inline-preset-name');
    if (nameInput) setTimeout(function () { nameInput.focus(); }, 80);
  } else {
    drawer.classList.add('collapsed');
    if (toggle) toggle.classList.remove('active');
    if (icon)   icon.textContent = '+';
    if (sec)    sec.classList.remove('edit-mode');
  }
});

onBtn('btn-get-current-comp', function () {
  runJSX('kaycee_getCompSize()', function (res) {
    var obj = parseResult(res);
    if (obj && obj.ok) {
      var wInput = btn('inline-preset-width');
      var hInput = btn('inline-preset-height');
      var nameInput = btn('inline-preset-name');
      if (wInput) wInput.value = obj.width;
      if (hInput) hInput.value = obj.height;
      if (nameInput && !nameInput.value) {
        if (obj.width === 1920 && obj.height === 1080) nameInput.value = '16:9';
        else if (obj.width === 1080 && obj.height === 1920) nameInput.value = '9:16';
        else if (obj.width === 1080 && obj.height === 1080) nameInput.value = '1:1';
        else if (obj.width === 1080 && obj.height === 1350) nameInput.value = '4:5';
        else if (obj.width === 3840 && obj.height === 2160) nameInput.value = '4K';
        else nameInput.value = obj.name || (obj.width + '×' + obj.height);
      }
    }
  });
});

onBtn('btn-inline-add-preset', function () {
  var nameInput = btn('inline-preset-name');
  var wInput    = btn('inline-preset-width');
  var hInput    = btn('inline-preset-height');
  var name = (nameInput.value || '').trim();
  var w    = parseInt(wInput.value, 10);
  var h    = parseInt(hInput.value, 10);
  if (isNaN(w) || w <= 0) { if (wInput) wInput.focus(); return; }
  if (isNaN(h) || h <= 0) { if (hInput) hInput.focus(); return; }
  if (!name) name = w + ':' + h;

  var p = { id: 'p_' + Date.now(), name: name, width: w, height: h };
  compPresets.push(p);
  saveCompPresets();
  if (nameInput) nameInput.value = '';
  if (wInput) wInput.value = '';
  if (hInput) hInput.value = '';
  renderCompPresetButtons();
  syncActiveCompStatus(true);
});

onBtn('btn-restore-comp-defaults', function () {
  compPresets = JSON.parse(JSON.stringify(DEFAULT_COMP_PRESETS));
  activeSizeId = null;
  saveCompPresets();
  renderCompPresetButtons();
  syncActiveCompStatus(true);
});

['inline-preset-name', 'inline-preset-width', 'inline-preset-height'].forEach(function (id) {
  var el = btn(id);
  if (el) {
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var b = btn('btn-inline-add-preset'); if (b) b.click(); }
    });
  }
});

// ── Comp FPS Presets ─────────────────────────────────────────
var DEFAULT_FPS_PRESETS = [
  { id: 'f_24', fps: 24, name: '24' },
  { id: 'f_25', fps: 25, name: '25' },
  { id: 'f_30', fps: 30, name: '30' },
  { id: 'f_60', fps: 60, name: '60' }
];
var fpsPresets = [];
var activeFpsId = null;

function loadFpsPresets() {
  fpsPresets = [];
  try {
    var raw = localStorage.getItem('kaycee_fps_presets');
    if (raw) fpsPresets = JSON.parse(raw);
  } catch (e) {}
  if (!Array.isArray(fpsPresets) || fpsPresets.length === 0) {
    fpsPresets = JSON.parse(JSON.stringify(DEFAULT_FPS_PRESETS));
  }
}

function saveFpsPresets() {
  try { localStorage.setItem('kaycee_fps_presets', JSON.stringify(fpsPresets)); } catch (e) {}
}

function renderCompFpsButtons() {
  var container = btn('comp-fps-buttons');
  if (!container) return;
  container.innerHTML = '';

  if (fpsPresets.length === 0) {
    var emptyMsg = document.createElement('span');
    emptyMsg.style.cssText = 'font-size:8.5px;color:rgba(255,255,255,0.75);grid-column:span 2;text-align:center;padding:6px 0;';
    emptyMsg.textContent = 'No presets. Click + to add.';
    container.appendChild(emptyMsg);
    return;
  }

  fpsPresets.forEach(function (p, index) {
    var b = document.createElement('button');
    b.className = 'comp-fps-btn' + (p.id === activeFpsId ? ' active' : '');
    var labelText = (p.name && p.name !== String(p.fps)) ? p.name : 'fps';
    b.setAttribute('title', p.fps + ' fps | Right-click to delete');

    var valSpan = document.createElement('span');
    valSpan.className = 'fps-btn-val';
    valSpan.textContent = p.fps;

    var unitSpan = document.createElement('span');
    unitSpan.className = 'fps-btn-unit';
    unitSpan.textContent = labelText;

    var delBadge = document.createElement('span');
    delBadge.className = 'preset-badge-del';
    delBadge.textContent = '✕';
    delBadge.addEventListener('click', function (e) {
      e.stopPropagation();
      deleteFpsPresetByIndex(index);
    });

    b.appendChild(valSpan);
    b.appendChild(unitSpan);
    b.appendChild(delBadge);

    b.addEventListener('click', function () {
      activeFpsId = p.id;
      renderCompFpsButtons();
      var statFps = btn('comp-status-fps');
      if (statFps) statFps.textContent = p.fps + ' fps';
      runJSX('kaycee_setCompFps(' + p.fps + ')', function (res) {
        parseResult(res);
        syncActiveCompStatus(true);
      });
    });

    b.addEventListener('contextmenu', function (e) {
      e.preventDefault();
      if (confirm('Delete FPS preset "' + p.fps + ' fps"?')) {
        deleteFpsPresetByIndex(index);
      }
    });

    container.appendChild(b);
  });
}

function deleteFpsPresetByIndex(index) {
  if (index >= 0 && index < fpsPresets.length) {
    fpsPresets.splice(index, 1);
    saveFpsPresets();
    renderCompFpsButtons();
  }
}

onBtn('btn-toggle-add-fps', function () {
  var drawer = btn('inline-add-fps-box');
  var toggle = btn('btn-toggle-add-fps');
  var icon   = btn('toggle-fps-icon');
  var sec    = btn('section-comp-fps');
  if (!drawer) return;

  var isCollapsed = drawer.classList.contains('collapsed');
  if (isCollapsed) {
    drawer.classList.remove('collapsed');
    if (toggle) toggle.classList.add('active');
    if (icon)   icon.textContent = '✕';
    if (sec)    sec.classList.add('edit-mode');
    var fpsInput = btn('inline-fps-value');
    if (fpsInput) setTimeout(function () { fpsInput.focus(); }, 80);
  } else {
    drawer.classList.add('collapsed');
    if (toggle) toggle.classList.remove('active');
    if (icon)   icon.textContent = '+';
    if (sec)    sec.classList.remove('edit-mode');
  }
});

onBtn('btn-get-current-fps', function () {
  runJSX('kaycee_getCompFps()', function (res) {
    var obj = parseResult(res);
    if (obj && obj.ok) {
      var fpsInput  = btn('inline-fps-value');
      var nameInput = btn('inline-fps-name');
      var fpsVal    = Math.round(obj.frameRate * 1000) / 1000;
      if (fpsInput) fpsInput.value = fpsVal;
      if (nameInput && !nameInput.value) {
        if (Math.abs(fpsVal - 23.976) < 0.01) nameInput.value = '23.98';
        else if (fpsVal === 24) nameInput.value = 'Film';
        else if (fpsVal === 25) nameInput.value = 'PAL';
        else if (fpsVal === 30) nameInput.value = '30';
        else if (fpsVal === 60) nameInput.value = '60';
        else nameInput.value = fpsVal + ' fps';
      }
    }
  });
});

onBtn('btn-inline-add-fps', function () {
  var nameInput = btn('inline-fps-name');
  var valInput  = btn('inline-fps-value');
  var name = (nameInput.value || '').trim();
  var val  = parseFloat(valInput.value);
  if (isNaN(val) || val <= 0) { if (valInput) valInput.focus(); return; }
  val = Math.round(val * 1000) / 1000;
  if (!name) name = String(val);

  var f = { id: 'f_' + Date.now(), name: name, fps: val };
  fpsPresets.push(f);
  saveFpsPresets();
  if (nameInput) nameInput.value = '';
  if (valInput) valInput.value = '';
  renderCompFpsButtons();
  syncActiveCompStatus(true);
});

onBtn('btn-restore-fps-defaults', function () {
  fpsPresets = JSON.parse(JSON.stringify(DEFAULT_FPS_PRESETS));
  activeFpsId = null;
  saveFpsPresets();
  renderCompFpsButtons();
  syncActiveCompStatus(true);
});

['inline-fps-name', 'inline-fps-value'].forEach(function (id) {
  var el = btn(id);
  if (el) {
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var b = btn('btn-inline-add-fps'); if (b) b.click(); }
    });
  }
});

// ── Top Navbar & Tab Switching + Engine Mirrors ──────────────
var TAB_SUBTITLES = {
  'tab-tools':   'ケイシー · AE Toolkit',
  'tab-audio':   'ケイシー · Audio AI',
  'tab-bg':      'ケイシー · Bg Remover',
  'tab-caption': 'ケイシー · Auto Caption'
};

var lastAiLayerSyncAt = 0;
var lastCompSyncAt = 0;
var isSyncingActiveComp = false;
var lastCompSyncStartAt = 0;

function syncActiveCompStatus(force) {
  if (!window.__adobe_cep__) return;
  var now = Date.now();
  if (!force && (now - lastCompSyncAt) < 450) return;
  if (isSyncingActiveComp && (now - lastCompSyncStartAt) < 5000) return;

  isSyncingActiveComp = true;
  lastCompSyncStartAt = now;
  lastCompSyncAt = now;

  runJSX('kaycee_getActiveCompInfo()', function (res) {
    isSyncingActiveComp = false;
    var obj = null;
    try { obj = JSON.parse(res); } catch (e) { return; }
    if (!obj || !obj.ok) return;

    var statSize = btn('comp-status-size');
    var statFps  = btn('comp-status-fps');

    if (!obj.hasComp) {
      if (statSize && statSize.textContent !== '—') statSize.textContent = '—';
      if (statFps && statFps.textContent !== '—') statFps.textContent = '—';
      if (activeSizeId !== null) {
        activeSizeId = null;
        renderCompPresetButtons();
      }
      if (activeFpsId !== null) {
        activeFpsId = null;
        renderCompFpsButtons();
      }
      return;
    }

    var w = parseInt(obj.width, 10);
    var h = parseInt(obj.height, 10);
    var fpsVal = Math.round(parseFloat(obj.frameRate) * 1000) / 1000;
    var sizeText = (!isNaN(w) && !isNaN(h)) ? (w + '×' + h) : '—';
    var fpsText  = !isNaN(fpsVal) ? (fpsVal + ' fps') : '—';

    if (statSize && statSize.textContent !== sizeText) statSize.textContent = sizeText;
    if (statFps && statFps.textContent !== fpsText) statFps.textContent = fpsText;

    var matchedSizeId = null;
    for (var i = 0; i < compPresets.length; i++) {
      if (compPresets[i].width === w && compPresets[i].height === h) {
        matchedSizeId = compPresets[i].id;
        break;
      }
    }
    if (matchedSizeId !== activeSizeId) {
      activeSizeId = matchedSizeId;
      renderCompPresetButtons();
    }

    var matchedFpsId = null;
    for (var j = 0; j < fpsPresets.length; j++) {
      if (!isNaN(fpsVal) && Math.abs(fpsPresets[j].fps - fpsVal) < 0.01) {
        matchedFpsId = fpsPresets[j].id;
        break;
      }
    }
    if (matchedFpsId !== activeFpsId) {
      activeFpsId = matchedFpsId;
      renderCompFpsButtons();
    }
  });
}

function syncActiveAiTabLayer(force) {
  var now = Date.now();
  if (!force && (now - lastAiLayerSyncAt) < 450) return;
  lastAiLayerSyncAt = now;

  if (settingsPanel && settingsPanel.classList.contains('open')) return;

  var activeTab = document.querySelector('.tab-content.active');
  if (!activeTab) return;
  var tabId = activeTab.id;

  if (tabId === 'tab-tools') {
    syncActiveCompStatus(force);
  } else if (tabId === 'tab-audio' && window.KayceeAudioSeparator) {
    window.KayceeAudioSeparator.detect(null, true);
  } else if (tabId === 'tab-bg' && window.KayceeBgRemover) {
    window.KayceeBgRemover.detect(null, true);
  } else if (tabId === 'tab-caption' && window.KayceeAutoCaption) {
    window.KayceeAutoCaption.detect(null, true);
  }
}

function initNavTabs() {
  var navBtns = document.querySelectorAll('.nav-btn');
  navBtns.forEach(function (navBtn) {
    navBtn.addEventListener('click', function () {
      var targetTabId = this.getAttribute('data-tab');
      if (!targetTabId) return;

      navBtns.forEach(function (b) { b.classList.remove('active'); });
      this.classList.add('active');

      document.querySelectorAll('.tab-content').forEach(function (tc) {
        tc.classList.remove('active');
      });
      var targetContent = btn(targetTabId);
      if (targetContent) targetContent.classList.add('active');

      var sub = btn('brand-subtitle');
      if (sub && TAB_SUBTITLES[targetTabId]) {
        sub.textContent = TAB_SUBTITLES[targetTabId];
      }

      syncActiveAiTabLayer(true);
    });
  });

  window.addEventListener('focus', function () { syncActiveAiTabLayer(true); });
  var mainShell = btn('main-panel');
  if (mainShell) {
    mainShell.addEventListener('mouseenter', function () { syncActiveAiTabLayer(false); });
  }
  setInterval(function () {
    if (!document.hidden) syncActiveAiTabLayer(false);
  }, 1500);
}

function initAiCardMirrors() {
  onBtn('model-card-fast', function () {
    var b = btn('audio-active-engine-badge');
    var s = btn('audio-active-engine-sub');
    if (b) b.textContent = 'Fast Quality ✓';
    if (s) s.textContent = 'Low VRAM · ~4s per minute';
  });
  onBtn('model-card-quality', function () {
    var b = btn('audio-active-engine-badge');
    var s = btn('audio-active-engine-sub');
    if (b) b.textContent = 'Studio Quality ✓';
    if (s) s.textContent = 'Studio Stems · High Precision';
  });
  onBtn('bg-model-card-isnet', function () {
    var b = btn('bg-active-engine-badge');
    var s = btn('bg-active-engine-sub');
    var r = btn('bg-right-res');
    if (b) b.textContent = 'Fast Quality ✓';
    if (s) s.textContent = 'Balanced · Clean Hair Edges';
    if (r) r.textContent = '1024 px';
  });
  onBtn('bg-model-card-birefnet', function () {
    var b = btn('bg-active-engine-badge');
    var s = btn('bg-active-engine-sub');
    var r = btn('bg-right-res');
    if (b) b.textContent = 'Studio Quality ✓';
    if (s) s.textContent = 'Studio Cutout · Clean Edge';
    if (r) r.textContent = '1024 px SOTA';
  });
  onBtn('cap-model-card-fast', function () {
    var b = btn('cap-active-engine-badge');
    if (b) b.textContent = 'Fast Quality ✓';
  });
  onBtn('cap-model-card-ultra', function () {
    var b = btn('cap-active-engine-badge');
    if (b) b.textContent = 'Studio Quality ✓';
  });

  // Mirror status percent texts dynamically without polling
  if (typeof MutationObserver === 'function') {
    var aPct = btn('audio-status-percent');
    var aQ   = btn('audio-queue-status');
    if (aPct && aQ) {
      new MutationObserver(function () {
        aQ.textContent = aPct.textContent;
      }).observe(aPct, { childList: true, characterData: true, subtree: true });
    }
    var bPct = btn('bg-status-percent');
    var bS   = btn('bg-source-status');
    if (bPct && bS) {
      new MutationObserver(function () {
        bS.textContent = bPct.textContent;
      }).observe(bPct, { childList: true, characterData: true, subtree: true });
    }
    var cPct = btn('cap-status-percent');
    var cS   = btn('cap-source-status');
    if (cPct && cS) {
      new MutationObserver(function () {
        cS.textContent = cPct.textContent;
      }).observe(cPct, { childList: true, characterData: true, subtree: true });
    }
  }
}

// ── AI Cache & Temp Storage Management ───────────────────────
onBtn('btn-clear-temp-cache', clearTempCache);
onBtn('btn-open-temp-folder', openTempFolder);

function getDirectorySize(dirPath) {
  var total = 0;
  if (!fs || !fs.existsSync(dirPath)) return 0;
  try {
    var entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (var i = 0; i < entries.length; i++) {
      var full = path.join(dirPath, entries[i].name);
      if (entries[i].isDirectory()) total += getDirectorySize(full);
      else { try { total += fs.statSync(full).size; } catch (e) {} }
    }
  } catch (e) {}
  return total;
}

function formatBytesReadable(bytes) {
  if (bytes <= 0) return '0 KB';
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return bytes + ' B';
}

function updateCacheStats() {
  if (!os || !fs || !path) return;
  var tmp = os.tmpdir();
  var cutoutsSize = getDirectorySize(path.join(tmp, 'kaycee_cutouts'));
  var captionsSize = getDirectorySize(path.join(tmp, 'kaycee_captions'));
  var stemsSize = 0;
  try {
    var items = fs.readdirSync(tmp);
    for (var i = 0; i < items.length; i++) {
      if (items[i].indexOf('kaycee_stems_') === 0) {
        stemsSize += getDirectorySize(path.join(tmp, items[i]));
      }
    }
  } catch (e) {}

  var cStr = formatBytesReadable(cutoutsSize);
  var sStr = formatBytesReadable(stemsSize);
  var kStr = formatBytesReadable(captionsSize);

  if (btn('cache-size-cutouts'))    btn('cache-size-cutouts').textContent    = cStr;
  if (btn('cache-size-stems'))      btn('cache-size-stems').textContent      = sStr;
  if (btn('cache-size-captions'))   btn('cache-size-captions').textContent   = kStr;
  if (btn('cache-compact-summary')) btn('cache-compact-summary').textContent = cStr + ' · ' + sStr;
  if (btn('audio-right-cache'))     btn('audio-right-cache').textContent     = sStr;
  if (btn('bg-right-cache'))        btn('bg-right-cache').textContent        = cStr;
  if (btn('cap-right-cache'))       btn('cap-right-cache').textContent       = kStr;
}

function deleteFolderRecursive(folderPath) {
  if (fs && fs.existsSync(folderPath)) {
    fs.readdirSync(folderPath).forEach(function (file) {
      var cur = path.join(folderPath, file);
      if (fs.lstatSync(cur).isDirectory()) deleteFolderRecursive(cur);
      else fs.unlinkSync(cur);
    });
    fs.rmdirSync(folderPath);
  }
}

function clearTempCache() {
  if (!os || !fs || !path) return;
  var tmp = os.tmpdir();
  var count = 0;
  var cutoutsDir = path.join(tmp, 'kaycee_cutouts');
  if (fs.existsSync(cutoutsDir)) {
    try {
      fs.readdirSync(cutoutsDir).forEach(function (f) {
        try { fs.unlinkSync(path.join(cutoutsDir, f)); count++; } catch (e) {}
      });
    } catch (e) {}
  }
  var captionsDir = path.join(tmp, 'kaycee_captions');
  if (fs.existsSync(captionsDir)) {
    try {
      fs.readdirSync(captionsDir).forEach(function (f) {
        try { fs.unlinkSync(path.join(captionsDir, f)); count++; } catch (e) {}
      });
    } catch (e) {}
  }
  try {
    fs.readdirSync(tmp).forEach(function (item) {
      if (item.indexOf('kaycee_stems_') === 0) {
        var folder = path.join(tmp, item);
        try {
          if (fs.rmSync) fs.rmSync(folder, { recursive: true, force: true });
          else deleteFolderRecursive(folder);
          count++;
        } catch (e) {}
      }
    });
  } catch (e) {}
  updateCacheStats();
  alert('🧹 Cache temporary AI berhasil dibersihkan! (' + count + ' item dihapus)');
}

function openTempFolder() {
  if (!os || !child_process) return;
  var tmp = os.tmpdir();
  if (process.platform === 'win32') child_process.exec('explorer "' + tmp + '"');
  else if (process.platform === 'darwin') child_process.exec('open "' + tmp + '"');
}

function autoCleanOldCache() {
  if (!os || !fs || !path) return;
  var tmp = os.tmpdir();
  var maxAgeMs = 24 * 60 * 60 * 1000;
  var now = Date.now();
  try {
    fs.readdirSync(tmp).forEach(function (item) {
      if (item.indexOf('kaycee_stems_') === 0) {
        var folder = path.join(tmp, item);
        try {
          if (now - fs.statSync(folder).mtimeMs > maxAgeMs) {
            if (fs.rmSync) fs.rmSync(folder, { recursive: true, force: true });
            else deleteFolderRecursive(folder);
          }
        } catch (e) {}
      }
    });
    var cutoutsDir = path.join(tmp, 'kaycee_cutouts');
    if (fs.existsSync(cutoutsDir)) {
      fs.readdirSync(cutoutsDir).forEach(function (f) {
        var cPath = path.join(cutoutsDir, f);
        try {
          if (now - fs.statSync(cPath).mtimeMs > maxAgeMs) fs.unlinkSync(cPath);
        } catch (e) {}
      });
    }
    var captionsDir = path.join(tmp, 'kaycee_captions');
    if (fs.existsSync(captionsDir)) {
      fs.readdirSync(captionsDir).forEach(function (f) {
        var cPath = path.join(captionsDir, f);
        try {
          if (now - fs.statSync(cPath).mtimeMs > maxAgeMs) fs.unlinkSync(cPath);
        } catch (e) {}
      });
    }
  } catch (e) {}
}

// ── CEF Compositor Recovery & Clean Video Unload ─────────────
function nudgeRepaint() {
  if (document.hidden) return;
  requestAnimationFrame(function () {
    document.body.style.transform = 'translateZ(0)';
    requestAnimationFrame(function () { document.body.style.transform = ''; });
  });
}
window.addEventListener('focus', nudgeRepaint);
window.addEventListener('pageshow', nudgeRepaint);
document.addEventListener('visibilitychange', nudgeRepaint);
window.addEventListener('beforeunload', function () {
  var vid = bgLayer ? bgLayer.querySelector('video') : null;
  if (vid) {
    try {
      vid.pause();
      vid.removeAttribute('src');
      vid.load();
    } catch (e) {}
  }
});

// ── Init ─────────────────────────────────────────────────────
loadSettings();
initPrecompModal();
initNavTabs();
initAiCardMirrors();
autoCleanOldCache();
updateCacheStats();
syncActiveCompStatus(true);
setTimeout(function () { syncActiveCompStatus(true); }, 600);

if (window.KayceeEngineManager)  window.KayceeEngineManager.init();
if (window.KayceeAudioSeparator) window.KayceeAudioSeparator.init();
if (window.KayceeBgRemover)      window.KayceeBgRemover.init();
if (window.KayceeAutoCaption)    window.KayceeAutoCaption.init();
