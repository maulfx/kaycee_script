/* ============================================================
   Kaycee CEP Panel — audioSeparator.js
   Handles Audio Source Separation (MDX-Net & BS-RoFormer)
   and Auto-Importing Stems back to After Effects timeline.
   ============================================================ */

'use strict';

(function (window) {
  // Detect Node.js environment in CEP
  var nodeRequire = (typeof window.require === 'function') ? window.require : null;
  var child_process = nodeRequire ? nodeRequire('child_process') : null;
  var fs = nodeRequire ? nodeRequire('fs') : null;
  var path = nodeRequire ? nodeRequire('path') : null;
  var os = nodeRequire ? nodeRequire('os') : null;

  var currentSelectedLayer = null;
  var selectedModel = 'mdx'; // 'mdx' (Fast) or 'roformer' (Quality)
  var isProcessing = false;
  var engineInstalled = false;

  // DOM elements cache
  var elStatusBox, elStatusText, elStatusPercent, elProgressBar, elBtnSeparate;
  var elEngineStatusBox, elEngineDot, elEngineTitle, elEngineSub,
      elLayerName, elLayerPath, elBtnRefresh;

  function initAudioSeparator() {
    elStatusBox        = document.getElementById('audio-status-box');
    elStatusText       = document.getElementById('audio-status-text');
    elStatusPercent    = document.getElementById('audio-status-percent');
    elProgressBar      = document.getElementById('audio-progress-bar');
    elBtnSeparate      = document.getElementById('btn-audio-separate');
    elLayerName        = document.getElementById('audio-layer-title');

    // Model selection cards
    var cardFast = document.getElementById('model-card-fast');
    var cardQuality = document.getElementById('model-card-quality');

    if (cardFast) {
      cardFast.addEventListener('click', function () {
        if (isProcessing) return;
        selectedModel = 'fast';
        cardFast.classList.add('active');
        if (cardQuality) cardQuality.classList.remove('active');
      });
    }

    if (cardQuality) {
      cardQuality.addEventListener('click', function () {
        if (isProcessing) return;
        selectedModel = 'quality';
        cardQuality.classList.add('active');
        if (cardFast) cardFast.classList.remove('active');
      });
    }

    // Main action button
    if (elBtnSeparate) {
      elBtnSeparate.addEventListener('click', function () {
        startAudioSeparation();
      });
    }

    // Silently check AI engine status in background
    checkEngineStatus();
  }

  function getCustomEnv() {
    var env = Object.assign({}, process.env);
    var userHome = process.env.USERPROFILE || process.env.HOME || '';
    var localApp = process.env.LOCALAPPDATA || (userHome + '\\AppData\\Local');

    var currentDir = window.location.pathname;
    if (process.platform === 'win32' && currentDir.startsWith('/')) {
      currentDir = currentDir.substring(1);
    }
    var panelRoot = path.dirname(decodeURIComponent(currentDir));
    var binDir = path.join(panelRoot, 'bin');

    var extraPaths = [
      binDir,
      path.join(binDir, 'ffmpeg'),
      path.join(localApp, 'Programs', 'Python', 'Python311', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python311'),
      path.join(localApp, 'Programs', 'Python', 'Python312', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python312'),
      path.join(localApp, 'Programs', 'Python', 'Python310', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python310'),
      path.join(localApp, 'Programs', 'Python', 'Python313', 'Scripts'),
      path.join(localApp, 'Programs', 'Python', 'Python313'),
      path.join(localApp, 'Microsoft', 'WinGet', 'Links'),
      'C:\\Program Files\\Python311\\Scripts',
      'C:\\Program Files\\Python311',
      'C:\\Program Files\\Python312\\Scripts',
      'C:\\Program Files\\Python312',
      'C:\\ffmpeg\\bin',
      'C:\\Program Files\\ffmpeg\\bin',
      'C:\\Windows\\System32'
    ];

    try {
      var wingetPkgs = path.join(localApp, 'Microsoft', 'WinGet', 'Packages');
      if (fs && fs.existsSync(wingetPkgs)) {
        var dirs = fs.readdirSync(wingetPkgs);
        for (var i = 0; i < dirs.length; i++) {
          if (dirs[i].toLowerCase().indexOf('ffmpeg') !== -1) {
            var fullPkg = path.join(wingetPkgs, dirs[i]);
            extraPaths.push(fullPkg);
            var subList = fs.readdirSync(fullPkg);
            for (var j = 0; j < subList.length; j++) {
              var sPath = path.join(fullPkg, subList[j]);
              if (fs.statSync(sPath).isDirectory()) {
                extraPaths.push(sPath);
                var binSub = path.join(sPath, 'bin');
                if (fs.existsSync(binSub)) extraPaths.push(binSub);
              }
            }
          }
        }
      }
    } catch (e) {}

    var validExtras = extraPaths.filter(function (p) {
      try { return fs && fs.existsSync(p); } catch (e) { return false; }
    });

    var existingPath = env.PATH || env.Path || '';
    env.PATH = validExtras.join(';') + ';' + existingPath;
    env.Path = env.PATH;
    return env;
  }

  function getPythonExecutable() {
    if (process.platform === 'win32') {
      var userHome = process.env.USERPROFILE || process.env.HOME || '';
      var localApp = process.env.LOCALAPPDATA || (userHome + '\\AppData\\Local');
      var candidates = [
        path.join(localApp, 'Programs', 'Python', 'Python311', 'python.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python312', 'python.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python310', 'python.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python313', 'python.exe'),
        'C:\\Program Files\\Python311\\python.exe',
        'C:\\Program Files\\Python312\\python.exe',
        'C:\\Program Files\\Python310\\python.exe',
        'C:\\Python311\\python.exe',
        'C:\\Python312\\python.exe',
        'C:\\Python310\\python.exe'
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (fs && fs.existsSync(candidates[i])) {
          return candidates[i];
        }
      }
    }
    return 'python';
  }

  function getAudioSeparatorExecutable() {
    if (process.platform === 'win32') {
      var userHome = process.env.USERPROFILE || process.env.HOME || '';
      var localApp = process.env.LOCALAPPDATA || (userHome + '\\AppData\\Local');
      var candidates = [
        path.join(localApp, 'Programs', 'Python', 'Python311', 'Scripts', 'audio-separator.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python312', 'Scripts', 'audio-separator.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python310', 'Scripts', 'audio-separator.exe'),
        path.join(localApp, 'Programs', 'Python', 'Python313', 'Scripts', 'audio-separator.exe'),
        'C:\\Program Files\\Python311\\Scripts\\audio-separator.exe',
        'C:\\Program Files\\Python312\\Scripts\\audio-separator.exe'
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (fs && fs.existsSync(candidates[i])) {
          return candidates[i];
        }
      }
    }
    return 'audio-separator';
  }

  function getSeparateScriptPath() {
    try {
      var currentDir = window.location.pathname;
      if (process.platform === 'win32' && currentDir.startsWith('/')) {
        currentDir = currentDir.substring(1);
      }
      var panelRoot = path.dirname(decodeURIComponent(currentDir));
      return path.join(panelRoot, 'bin', 'separate.py');
    } catch (e) {
      return 'bin/separate.py';
    }
  }

  /**
   * Check whether Python audio-separator engine is installed on this machine
   */
  function checkEngineStatus(callback) {
    if (!child_process) {
      setEngineStatus(false, 'Node.js is not active in panel');
      if (typeof callback === 'function') callback(false);
      return;
    }

    if (elEngineTitle) elEngineTitle.textContent = 'Checking engine status...';

    var pyExe = getPythonExecutable();
    var sepScript = getSeparateScriptPath();

    var testProc = child_process.spawn(pyExe, [sepScript, '--version'], {
      windowsHide: true,
      env: getCustomEnv()
    });

    var hasResponded = false;
    var outText = '';

    testProc.stdout.on('data', function (d) {
      var str = d.toString();
      outText += str;
      if (str.toLowerCase().indexOf('separate.py') !== -1 || str.toLowerCase().indexOf('audio-separator') !== -1 || str.match(/\d+\.\d+/)) {
        hasResponded = true;
      }
    });

    testProc.stderr.on('data', function (d) {
      var str = d.toString();
      outText += str;
    });

    testProc.on('close', function (code) {
      var isReady = (code === 0 && hasResponded) &&
                    outText.indexOf('Error') === -1 &&
                    outText.indexOf('ModuleNotFoundError') === -1;

      if (isReady) {
        setEngineStatus(true, 'AI Engine: Ready (MDX & RoFormer active)');
        if (typeof callback === 'function') callback(true);
      } else {
        setEngineStatus(false, 'AI Engine not installed. Click button to install.');
        if (typeof callback === 'function') callback(false);
      }
    });

    testProc.on('error', function () {
      setEngineStatus(false, 'AI Engine not installed. Click button to install.');
      if (typeof callback === 'function') callback(false);
    });
  }

  function setEngineStatus(installed, subText) {
    engineInstalled = !!installed;
    if (elEngineStatusBox) {
      if (installed) {
        elEngineStatusBox.classList.remove('not-installed');
        elEngineStatusBox.classList.add('installed');
      } else {
        elEngineStatusBox.classList.remove('installed');
        elEngineStatusBox.classList.add('not-installed');
      }
    }

    if (elEngineTitle) {
      elEngineTitle.textContent = installed ? 'AI Engine: Ready' : 'Engine Not Installed';
    }

    if (elEngineSub && subText) {
      elEngineSub.textContent = subText;
    }
  }

  /**
   * Ask ExtendScript for current active layer in AE.
   */
  function detectActiveLayer(callback, previewOnly) {
    if (isProcessing && typeof callback !== 'function') return;
    if (typeof window.runJSX !== 'function') return;

    var expr = previewOnly ? 'kaycee_getSelectedAudioLayer(true)' : 'kaycee_getSelectedAudioLayer(false)';
    window.runJSX(expr, function (rawResult) {
      try {
        var res = JSON.parse(rawResult);
        var titleEl = elLayerName || document.getElementById('audio-layer-title');
        var trackEl = document.getElementById('audio-queue-track');
        if (res && res.ok) {
          var lName = res.name || res.layerName || 'Audio Layer';
          currentSelectedLayer = res;
          if (titleEl) {
            titleEl.textContent = lName;
            titleEl.title = lName;
          }
          if (trackEl) {
            trackEl.textContent = lName;
            trackEl.title = lName;
          }
          if (!isProcessing && elBtnSeparate) elBtnSeparate.disabled = false;
        } else {
          currentSelectedLayer = null;
          if (titleEl) {
            titleEl.textContent = 'Clip · Audio Layer';
            titleEl.title = (res && res.error) ? res.error : '';
          }
          if (trackEl) {
            trackEl.textContent = 'No Selection';
            trackEl.title = (res && res.error) ? res.error : '';
          }
        }
        if (typeof callback === 'function') callback(res);
      } catch (err) {
        console.error('[Kaycee Audio] Parse error:', err);
      }
    });
  }

  var currentProgressVal = 0;

  /**
   * Update Progress bar & UI Status (strictly monotonic - never goes backwards!)
   */
  function updateProgress(percent, statusText) {
    if (typeof percent === 'number') {
      if (percent > currentProgressVal) {
        currentProgressVal = Math.min(100, percent);
      }
    }
    if (elStatusBox) elStatusBox.classList.remove('collapsed');
    if (elProgressBar) elProgressBar.style.width = currentProgressVal + '%';
    if (elStatusPercent) elStatusPercent.textContent = Math.round(currentProgressVal) + '%';
    if (elStatusText && statusText) elStatusText.textContent = statusText;
  }

  /**
   * Trim audio file menggunakan ffmpeg secara akurat (sample-accurate).
   * Selalu decode audio ke format PCM WAV 16-bit agar pas dengan durasi & start timeline,
   * tanpa jitter keyframe dari '-c copy'.
   */
  function trimAudioIfNeeded(sourceFile, layerRes, outDir, callback) {
    var trimStart    = (layerRes && typeof layerRes.trimStart    === 'number') ? layerRes.trimStart    : 0;
    var trimDuration = (layerRes && typeof layerRes.trimDuration === 'number') ? layerRes.trimDuration : -1;

    // Tidak perlu trim jika trimStart <= 0.001 dan trimDuration tidak dibatasi (seluruh file)
    var needTrim = (trimStart > 0.001) || (trimDuration > 0.001);
    if (!needTrim) {
      callback(sourceFile);
      return;
    }

    // Output selalu uncompressed PCM WAV agar sample-accurate dan AI separator cepat memproses
    var trimmedFile = path.join(outDir, 'kaycee_trimmed_' + Date.now() + '.wav');

    var args = ['-y', '-ss', trimStart.toFixed(4), '-i', sourceFile];
    if (trimDuration > 0.001) {
      args.push('-t', trimDuration.toFixed(4));
    }
    args.push('-vn', '-acodec', 'pcm_s16le', trimmedFile);

    var ffProc = child_process.spawn('ffmpeg', args, {
      windowsHide: true,
      env: getCustomEnv()
    });

    ffProc.on('close', function (code) {
      if (code === 0 && fs.existsSync(trimmedFile)) {
        callback(trimmedFile);
      } else {
        // Gagal trim → pakai file asli (fallback)
        console.warn('[Kaycee Audio] ffmpeg trim failed (code ' + code + '), using original file');
        callback(sourceFile);
      }
    });

    ffProc.on('error', function (err) {
      console.warn('[Kaycee Audio] ffmpeg error:', err);
      callback(sourceFile);
    });
  }

  /**
   * Run the separation process via local Python / audio-separator
   */
  function startAudioSeparation() {
    if (isProcessing) return;

    function proceed() {
      // Auto-detect currently selected layer in After Effects
      detectActiveLayer(function (layerRes) {
        if (!layerRes || !layerRes.ok) {
          alert(layerRes && layerRes.error ? layerRes.error : 'Please select an audio or video layer in After Effects first.');
          return;
        }

        var sourceFile = layerRes.filePath;
        if (!sourceFile) {
          alert('Audio/video file not found for the selected layer.');
          return;
        }

        if (!child_process || !fs || !path || !os) {
          alert('Node.js is not active in this CEP panel. Ensure --enable-nodejs is set in manifest.xml.');
          return;
        }

        if (!fs.existsSync(sourceFile)) {
          alert('File not found on disk: ' + sourceFile);
          return;
        }

        isProcessing = true;
        if (elBtnSeparate) {
          elBtnSeparate.disabled = true;
          elBtnSeparate.classList.add('processing');
          var btnText = document.getElementById('btn-audio-separate-text');
          if (btnText) btnText.textContent = 'Separating Audio...';
        }

        var isQuality = (selectedModel === 'quality' || selectedModel === 'roformer');
        var qualityLabel = isQuality ? 'Studio Quality' : 'Fast Quality';

        var modelArg = isQuality
          ? 'model_bs_roformer_ep_317_sdr_12.9755.ckpt'
          : 'UVR-MDX-NET-Voc_FT.onnx';

        currentProgressVal = 0;
        updateProgress(10, 'Initializing...');

        var outDir = path.join(os.tmpdir(), 'kaycee_stems_' + Date.now());
        try {
          if (!fs.existsSync(outDir)) {
            fs.mkdirSync(outDir, { recursive: true });
          }
        } catch (e) {
          console.error('[Kaycee Audio] Error creating outDir:', e);
        }

        // Trim audio dulu jika layer adalah precomp atau ada inPoint/outPoint (hanya ambil bagian yang dipakai)
        trimAudioIfNeeded(sourceFile, layerRes, outDir, function (fileToProcess) {
          updateProgress(20, 'Separating (' + qualityLabel + ')...');

          var sepScript = getSeparateScriptPath();
          var pyExe = getPythonExecutable();

          var cmdArgs = [
            sepScript,
            '-m', modelArg,
            '--output_dir', outDir,
            '--output_format', 'WAV',
            fileToProcess
          ];

          var proc = child_process.spawn(pyExe, cmdArgs, {
            windowsHide: true,
            env: getCustomEnv()
          });

        var logAccumulator = '';
          var phase1Done = false;

          proc.stdout.on('data', function (data) {
            var str = data.toString();
            logAccumulator += str;
            console.log('[audio-separator]', str);

            if (str.indexOf('%') !== -1) {
              var match = str.match(/(\d+)%/);
              if (match) {
                var p = parseInt(match[1], 10);
                if (!phase1Done) {
                  // Phase 1 (inference): 20% -> 70%
                  updateProgress(20 + (p * 0.5), 'Separating (' + qualityLabel + ') ' + p + '%');
                  if (p >= 98) phase1Done = true;
                } else {
                  // Phase 2 (post-processing/writing): 70% -> 90%
                  updateProgress(70 + (p * 0.2), 'Generating stems ' + p + '%');
                }
              }
            } else if (str.indexOf('Saving') !== -1 || str.indexOf('Writing') !== -1) {
              updateProgress(90, 'Writing audio stems...');
            }
          });

          proc.stderr.on('data', function (data) {
            var str = data.toString();
            logAccumulator += str;
            console.warn('[audio-separator stderr]', str);
            if (str.indexOf('%') !== -1) {
              var match = str.match(/(\d+)%/);
              if (match) {
                var p = parseInt(match[1], 10);
                if (!phase1Done) {
                  updateProgress(20 + (p * 0.5), 'Separating (' + qualityLabel + ') ' + p + '%');
                  if (p >= 98) phase1Done = true;
                } else {
                  updateProgress(70 + (p * 0.2), 'Generating stems ' + p + '%');
                }
              }
            } else if (str.indexOf('Saving') !== -1 || str.indexOf('Writing') !== -1) {
              updateProgress(90, 'Writing audio stems...');
            }
          });

          proc.on('error', function (err) {
            console.error('[audio-separator spawn error]', err);
            handleSeparationFailure('Process error: ' + err.message);
          });

          proc.on('close', function (code) {
            if (code === 0) {
              handleSeparationSuccess(outDir, sourceFile, layerRes);
            } else {
              handleSeparationFailure('Separation failed (Exit code ' + code + '):\n' + logAccumulator);
            }
          });
        }); // end trimAudioIfNeeded
      });
    }

    if (!engineInstalled) {
      checkEngineStatus(function (ready) {
        if (!ready) {
          if (window.KayceeEngineManager && typeof window.KayceeEngineManager.openSetupInSettings === 'function') {
            window.KayceeEngineManager.openSetupInSettings('Audio AI');
          } else {
            alert('AI Audio Engine belum terpasang. Buka Settings (ikon gear) -> klik "Setup AI Engine".');
          }
          return;
        }
        proceed();
      });
      return;
    }

    proceed();
  }

  function reloadMainJSX(callback) {
    try {
      var currentDir = window.location.pathname;
      if (process.platform === 'win32' && currentDir.startsWith('/')) {
        currentDir = currentDir.substring(1);
      }
      var panelRoot = path.dirname(decodeURIComponent(currentDir));
      var jsxPath = path.join(panelRoot, 'jsx', 'main.jsx').replace(/\\/g, '/');
      var evalCode = 'try { $.evalFile(new File(' + JSON.stringify(jsxPath) + ')); "ok"; } catch(e) { e.toString(); }';
      window.runJSX(evalCode, function (res) {
        if (typeof callback === 'function') callback();
      });
    } catch (e) {
      if (typeof callback === 'function') callback();
    }
  }

  function handleSeparationSuccess(outDir, sourceFile, layerRes) {
    updateProgress(95, 'Importing to After Effects...');

    if (!fs || !fs.existsSync(outDir)) {
      handleSeparationFailure('Output folder not found: ' + outDir);
      return;
    }

    var files = fs.readdirSync(outDir);
    var vocalsFile = null;
    var instFile = null;

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var fLower = f.toLowerCase();
      var fullPath = path.join(outDir, f);

      if (!fLower.endsWith('.wav') && !fLower.endsWith('.flac') && !fLower.endsWith('.mp3')) continue;

      if (fLower.indexOf('(instrumental)') !== -1 || fLower.indexOf('_(instrumental)') !== -1 || fLower.indexOf('_instrumental') !== -1 || fLower.indexOf('(music)') !== -1) {
        instFile = fullPath;
      } else if (fLower.indexOf('(vocals)') !== -1 || fLower.indexOf('_(vocals)') !== -1 || fLower.indexOf('_vocals') !== -1 || fLower.indexOf('(vocal)') !== -1) {
        vocalsFile = fullPath;
      } else if (fLower.indexOf('instrumental') !== -1 || fLower.indexOf('no_vocals') !== -1) {
        instFile = fullPath;
      } else if (fLower.indexOf('vocal') !== -1) {
        vocalsFile = fullPath;
      }
    }

    var chkMute = document.getElementById('chk-audio-mute-original');
    var chkVoc = document.getElementById('chk-audio-import-vocals');
    var chkInst = document.getElementById('chk-audio-import-inst');

    var muteOriginal = chkMute ? chkMute.checked : true;
    var wantVocals = chkVoc ? chkVoc.checked : true;
    var wantInst = chkInst ? chkInst.checked : true;

    var importVocals = wantVocals && vocalsFile;
    var importInst = wantInst && instFile;

    if (!importVocals && !importInst) {
      handleSeparationFailure('No separated stems found in folder: ' + outDir + '\nFiles: ' + files.join(', '));
      return;
    }

    var vPath = importVocals ? vocalsFile.replace(/\\/g, '/') : '';
    var iPath = importInst ? instFile.replace(/\\/g, '/') : '';
    var layerIndex = layerRes.index || 1;
    var layerName = layerRes.name || '';
    var compId = layerRes.compId || 0;

    var isQuality = (selectedModel === 'quality' || selectedModel === 'roformer');
    var qualityLabel = isQuality ? 'Studio Quality' : 'Fast Quality';

    var jsxCall = 'kaycee_importAndAddStems(' +
      JSON.stringify(vPath) + ', ' +
      JSON.stringify(iPath) + ', ' +
      layerIndex + ', ' +
      (muteOriginal ? 'true' : 'false') + ', ' +
      JSON.stringify(qualityLabel) + ', ' +
      JSON.stringify(layerName) + ', ' +
      compId + ')';

    reloadMainJSX(function () {
      window.runJSX(jsxCall, function (rawRes) {
        try {
          var res = JSON.parse(rawRes);
          if (res && res.ok) {
            updateProgress(100, 'Successfully Imported! 🎉');
          } else {
            handleSeparationFailure('Failed to import to timeline: ' + (res ? res.error : rawRes));
          }
        } catch (e) {
          handleSeparationFailure('Response error from AE: ' + rawRes);
        }
        resetProcessingState();
      });
    });
  }

  function handleSeparationFailure(errorMsg) {
    currentProgressVal = 0;
    if (elProgressBar) elProgressBar.style.width = '0%';
    if (elStatusPercent) elStatusPercent.textContent = '0%';
    if (elStatusText) elStatusText.textContent = 'Failed';

    var tip = '';
    var lower = (errorMsg || '').toLowerCase();
    if (lower.indexOf('modulenotfounderror') !== -1 || lower.indexOf('no module named') !== -1) {
      tip = '\n\n💡 Solusi:\nPaket AI belum terpasang di Python Anda.\nBuka Settings (ikon gear) -> klik "Setup AI Engine" untuk memasangnya otomatis.';
    } else if (lower.indexOf('ffmpeg') !== -1 || lower.indexOf('filenotfound') !== -1) {
      tip = '\n\n💡 Solusi:\nFFmpeg tidak ditemukan.\nBuka Settings (ikon gear) -> klik "Setup AI Engine" untuk mengonfigurasinya otomatis.';
    }

    alert('Audio separation failed:\n' + errorMsg + tip);
    resetProcessingState();
  }

  function resetProcessingState() {
    isProcessing = false;
    if (elBtnSeparate) {
      elBtnSeparate.disabled = false;
      elBtnSeparate.classList.remove('processing');
      var btnText = document.getElementById('btn-audio-separate-text');
      if (btnText) btnText.textContent = 'Separate Audio & Import';
    }
  }

  // Export to window
  window.KayceeAudioSeparator = {
    init: initAudioSeparator,
    detect: detectActiveLayer,
    checkEngine: checkEngineStatus
  };

})(window);
