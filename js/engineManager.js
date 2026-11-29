/* ============================================================
   Kaycee CEP Panel — engineManager.js
   Centralized AI Environment Checker & Setup Runner in Settings
   ============================================================ */

'use strict';

(function (window) {
  var nodeRequire = (typeof window.require === 'function') ? window.require : null;
  var child_process = nodeRequire ? nodeRequire('child_process') : null;
  var fs = nodeRequire ? nodeRequire('fs') : null;
  var path = nodeRequire ? nodeRequire('path') : null;

  var isChecking = false;
  var isInstalling = false;
  var lastStatus = null;

  var elBadge, elStatusText, elProgressBox, elProgressBar, elBtnCheck, elBtnInstall;
  var elStatAudio, elStatBg, elStatCaption, elStatCompute;

  function getPanelRoot() {
    if (!path) return '';
    try {
      var currentDir = window.location.pathname;
      if (process.platform === 'win32' && currentDir.startsWith('/')) {
        currentDir = currentDir.substring(1);
      }
      return path.dirname(decodeURIComponent(currentDir));
    } catch (e) {
      return '';
    }
  }

  function getCustomEnv() {
    var env = Object.assign({}, process.env);
    if (!path) return env;
    var userHome = process.env.USERPROFILE || process.env.HOME || '';
    var localApp = process.env.LOCALAPPDATA || path.join(userHome, 'AppData', 'Local');
    var binDir = path.join(getPanelRoot(), 'bin');

    var extraPaths = [
      binDir,
      path.join(localApp, 'Programs', 'Python', 'Python311', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python311'),
      path.join(localApp, 'Programs', 'Python', 'Python312', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python312'),
      path.join(localApp, 'Programs', 'Python', 'Python310', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python310'),
      path.join(localApp, 'Programs', 'Python', 'Python313', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python313'),
      'C:\\Program Files\\Python311\\Scripts',
      'C:\\Program Files\\Python311',
      'C:\\Program Files\\Python312\\Scripts',
      'C:\\Program Files\\Python312',
      'C:\\Windows\\System32'
    ];

    var validExtras = extraPaths.filter(function (p) {
      try { return fs && fs.existsSync(p); } catch (e) { return false; }
    });

    var existingPath = env.PATH || env.Path || '';
    env.PATH = validExtras.join(';') + ';' + existingPath;
    env.Path = env.PATH;
    return env;
  }

  function getPythonExecutable() {
    if (process.platform === 'win32' && fs && path) {
      var userHome = process.env.USERPROFILE || process.env.HOME || '';
      var localApp = process.env.LOCALAPPDATA || path.join(userHome, 'AppData', 'Local');
      var candidates = [
        path.join(localApp, 'Programs', 'Python', 'Python311', 'python.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python312', 'python.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python310', 'python.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python313', 'python.exe'),
        'C:\\Program Files\\Python311\\python.exe',
        'C:\\Program Files\\Python312\\python.exe',
        'C:\\Python311\\python.exe'
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (fs.existsSync(candidates[i])) return candidates[i];
      }
    }
    return 'python';
  }

  function cacheElements() {
    elBadge       = document.getElementById('eng-setup-badge');
    elStatusText  = document.getElementById('eng-setup-status-text');
    elProgressBox = document.getElementById('eng-setup-progress-box');
    elProgressBar = document.getElementById('eng-setup-progress-bar');
    elBtnCheck    = document.getElementById('btn-engine-check');
    elBtnInstall  = document.getElementById('btn-engine-install');
    elStatAudio   = document.getElementById('eng-status-audio');
    elStatBg      = document.getElementById('eng-status-bg');
    elStatCaption = document.getElementById('eng-status-caption');
    elStatCompute = document.getElementById('eng-status-compute');
  }

  function setStatValue(el, text, level) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove('status-ok', 'status-warn', 'status-miss');
    if (level) el.classList.add(level);
  }

  function formatFeature(pkgOk, hasFast, hasStudio, needsFfmpeg, ffmpegOk) {
    if (!pkgOk) return { text: 'Not Installed', level: 'status-miss' };
    if (needsFfmpeg && !ffmpegOk) return { text: 'No FFmpeg', level: 'status-warn' };
    if (hasFast && hasStudio) return { text: 'Fast · Studio ✓', level: 'status-ok' };
    if (hasFast) return { text: 'Fast ✓', level: 'status-ok' };
    if (hasStudio) return { text: 'Studio ✓', level: 'status-ok' };
    return { text: 'No Model', level: 'status-warn' };
  }

  function renderMissingPython(errMsg) {
    lastStatus = null;
    setStatValue(elStatAudio, 'No Python', 'status-miss');
    setStatValue(elStatBg, 'No Python', 'status-miss');
    setStatValue(elStatCaption, 'No Python', 'status-miss');
    setStatValue(elStatCompute, 'Needs Setup', 'status-miss');
    if (elBadge) elBadge.textContent = 'Setup Req';
    if (elStatusText && !isInstalling) {
      elStatusText.textContent = errMsg || 'Python/AI Engine not installed. Click Setup AI Engine.';
    }
    if (elBtnInstall && !isInstalling) elBtnInstall.textContent = 'Setup AI Engine';
  }

  function renderStatus(data) {
    lastStatus = data;
    var pkgs = data.packages || {};
    var mods = data.models || {};
    var ffmpegOk = !!data.ffmpeg;

    var sAudio   = formatFeature(!!pkgs.audio, !!mods.audioFast, !!mods.audioStudio, true, ffmpegOk);
    var sBg      = formatFeature(!!pkgs.bg, !!mods.bgFast, !!mods.bgStudio, false, ffmpegOk);
    var sCaption = formatFeature(!!pkgs.caption, !!mods.captionFast, !!mods.captionStudio, true, ffmpegOk);

    setStatValue(elStatAudio, sAudio.text, sAudio.level);
    setStatValue(elStatBg, sBg.text, sBg.level);
    setStatValue(elStatCaption, sCaption.text, sCaption.level);

    var computeText = 'CPU';
    var computeLevel = 'status-warn';
    if (data.cudaReady && data.gpuName) {
      computeText = data.gpuName.replace(/^NVIDIA\s+(GeForce\s+)?/i, '') + ' CUDA';
      computeLevel = 'status-ok';
    } else if (data.gpuName) {
      computeText = 'CPU (GPU No CUDA)';
      computeLevel = 'status-warn';
    } else if (ffmpegOk) {
      computeText = 'CPU · FFmpeg ✓';
      computeLevel = 'status-ok';
    }
    setStatValue(elStatCompute, computeText, computeLevel);

    var r = data.ready || {};
    var allReady = !!(r.audio && r.bg && r.caption);
    var missingList = [];
    if (!r.audio) missingList.push('Audio');
    if (!r.bg) missingList.push('Bg');
    if (!r.caption) missingList.push('Caption');

    if (elBadge) elBadge.textContent = allReady ? 'Ready ✓' : 'Setup Req';
    if (elBtnInstall && !isInstalling) {
      elBtnInstall.textContent = allReady ? 'Reinstall / Repair' : 'Setup AI Engine';
    }
    if (elStatusText && !isInstalling) {
      elStatusText.textContent = allReady
        ? ('All 3 engines & models ready (' + computeText + ')')
        : ('Missing/incomplete: ' + missingList.join(', ') + ' — click Setup AI Engine');
    }

    syncTabIdleStatus('audio-queue-status', !!r.audio);
    syncTabIdleStatus('bg-source-status', !!r.bg);
    syncTabIdleStatus('cap-source-status', !!r.caption);
  }

  function syncTabIdleStatus(elemId, ok) {
    var el = document.getElementById(elemId);
    if (!el) return;
    var cur = (el.textContent || '').trim();
    if (cur === 'Ready' || cur === 'Needs Setup' || cur === 'Checking...') {
      el.textContent = ok ? 'Ready' : 'Needs Setup';
    }
  }

  function checkStatus(callback) {
    cacheElements();
    if (isChecking) {
      if (typeof callback === 'function') callback(lastStatus);
      return;
    }

    if (!child_process || !fs || !path) {
      renderMissingPython('Node.js required for engine inspection.');
      if (typeof callback === 'function') callback(null);
      return;
    }

    var checkScript = path.join(getPanelRoot(), 'bin', 'check_env.py');
    if (!fs.existsSync(checkScript)) {
      renderMissingPython('check_env.py not found in bin/.');
      if (typeof callback === 'function') callback(null);
      return;
    }

    isChecking = true;
    if (elBadge && !isInstalling) elBadge.textContent = 'Checking';
    if (elBtnCheck) elBtnCheck.disabled = true;

    var pyExe = getPythonExecutable();
    var proc = child_process.spawn(pyExe, [checkScript], {
      windowsHide: true,
      env: getCustomEnv()
    });

    var out = '';
    var err = '';
    proc.stdout.on('data', function (d) { out += d.toString(); });
    proc.stderr.on('data', function (d) { err += d.toString(); });

    proc.on('error', function () {
      isChecking = false;
      if (elBtnCheck) elBtnCheck.disabled = false;
      renderMissingPython();
      if (typeof callback === 'function') callback(null);
    });

    proc.on('close', function (code) {
      isChecking = false;
      if (elBtnCheck) elBtnCheck.disabled = false;
      if (code === 0 && out.trim()) {
        try {
          var lines = out.trim().split(/\r?\n/);
          var parsed = JSON.parse(lines[lines.length - 1]);
          if (parsed && parsed.ok) {
            renderStatus(parsed);
            if (typeof callback === 'function') callback(parsed);
            return;
          }
        } catch (e) {}
      }
      renderMissingPython(err ? err.trim().split(/\r?\n/)[0] : '');
      if (typeof callback === 'function') callback(null);
    });
  }

  function setSetupProgress(pct, msg) {
    if (elProgressBox) elProgressBox.classList.add('active');
    if (elProgressBar && typeof pct === 'number') {
      elProgressBar.style.width = Math.max(0, Math.min(100, pct)) + '%';
    }
    if (elStatusText && msg) elStatusText.textContent = msg;
  }

  function finishSetupUI() {
    isInstalling = false;
    if (elBtnCheck) elBtnCheck.disabled = false;
    if (elBtnInstall) elBtnInstall.disabled = false;
  }

  function runSetup() {
    cacheElements();
    if (isInstalling) return;
    if (!child_process || !path || !fs) {
      alert('Node.js is not active in panel. Ensure --enable-nodejs is set in manifest.xml.');
      return;
    }

    var scriptPath = path.join(getPanelRoot(), 'bin', 'setup-engine.ps1');
    if (!fs.existsSync(scriptPath)) {
      alert('Installer script not found: ' + scriptPath);
      return;
    }

    isInstalling = true;
    if (elBtnCheck) elBtnCheck.disabled = true;
    if (elBtnInstall) {
      elBtnInstall.disabled = true;
      elBtnInstall.textContent = 'Installing...';
    }
    if (elBadge) elBadge.textContent = 'Installing';
    setSetupProgress(6, 'Starting AI Engine setup...');

    var setupProc = child_process.spawn('powershell.exe', [
      '-ExecutionPolicy', 'Bypass',
      '-NoProfile',
      '-File', scriptPath
    ], {
      windowsHide: true,
      env: getCustomEnv()
    });

    var outputLogs = '';
    setupProc.stdout.on('data', function (data) {
      var str = data.toString();
      outputLogs += str;
      if (str.indexOf('[1/4]') !== -1) {
        setSetupProgress(15, 'Step 1/4: Checking / Installing Python...');
      } else if (str.indexOf('[2/4]') !== -1) {
        setSetupProgress(40, 'Step 2/4: Installing AI packages & CUDA/CPU runtime...');
      } else if (str.indexOf('[3/4]') !== -1) {
        setSetupProgress(72, 'Step 3/4: Configuring FFmpeg...');
      } else if (str.indexOf('[4/4]') !== -1) {
        setSetupProgress(86, 'Step 4/4: Downloading default AI models...');
      }
    });

    setupProc.stderr.on('data', function (data) {
      outputLogs += data.toString();
    });

    setupProc.on('error', function (err) {
      finishSetupUI();
      if (elBadge) elBadge.textContent = 'Error';
      if (elStatusText) elStatusText.textContent = 'Failed to launch installer: ' + err.message;
    });

    setupProc.on('close', function (code) {
      finishSetupUI();
      if (code === 0 || outputLogs.indexOf('SUCCESS') !== -1) {
        setSetupProgress(100, 'Setup complete! Verifying engines & models...');
        if (window.KayceeAudioSeparator && typeof window.KayceeAudioSeparator.checkEngine === 'function') {
          window.KayceeAudioSeparator.checkEngine();
        }
        checkStatus(function () {
          setTimeout(function () {
            if (elProgressBox) elProgressBox.classList.remove('active');
          }, 1500);
        });
        alert('AI Engine & default models installed successfully!\nAudio AI, Bg Remover, and Auto Caption are ready.');
      } else {
        if (elBadge) elBadge.textContent = 'Error';
        if (elStatusText) elStatusText.textContent = 'Setup failed (Exit ' + code + '). Check network or run bin/setup-engine.bat.';
        alert('Setup did not finish cleanly (Exit ' + code + ').\n\n' + outputLogs.slice(-450));
      }
    });
  }

  function openSetupInSettings(featureName, detail) {
    var msg = (featureName || 'AI Engine') + ' belum siap' + (detail ? ' (' + detail + ')' : '') + '.\n\n' +
      'Buka Settings (ikon gear) -> klik "Setup AI Engine" untuk memasang Python, runtime, dan model AI.';
    alert(msg);
    var sp = document.getElementById('settings-panel');
    if (sp) sp.classList.add('open');
    checkStatus();
  }

  function initEngineManager() {
    cacheElements();
    if (elBtnCheck) {
      elBtnCheck.addEventListener('click', function () { checkStatus(); });
    }
    if (elBtnInstall) {
      elBtnInstall.addEventListener('click', function () { runSetup(); });
    }
    checkStatus();
  }

  window.KayceeEngineManager = {
    init: initEngineManager,
    checkStatus: checkStatus,
    runSetup: runSetup,
    openSetupInSettings: openSetupInSettings,
    getPythonExecutable: getPythonExecutable,
    getCustomEnv: getCustomEnv
  };
})(window);
