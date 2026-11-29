/* ============================================================
   Kaycee CEP Panel — autoCaption.js
   CapCut-style Auto Caption (Word-Level Speech-to-Text)
   with editable transcript & instant AE timeline generation.
   ============================================================ */

'use strict';

(function (window) {
  var nodeRequire = (typeof window.require === 'function') ? window.require : null;
  var child_process = nodeRequire ? nodeRequire('child_process') : null;
  var fs = nodeRequire ? nodeRequire('fs') : null;
  var path = nodeRequire ? nodeRequire('path') : null;
  var os = nodeRequire ? nodeRequire('os') : null;

  var selectedQuality = 'fast';       // 'fast' or 'ultra'
  var selectedWordsPerLine = 3;       // 1, 3, or 5
  var isProcessing = false;
  var lastLayerInfo = null;
  var lastRawWords = [];
  var currentCues = [];

  // DOM references
  var elStatusBox, elStatusText, elStatusPercent, elProgressBar;
  var elBtnGenerate, elBtnGenerateText, elBtnApply;
  var elLangSelect, elChkUppercase, elFontSize, elPosY;
  var elTranscriptList;

  function initAutoCaption() {
    elStatusBox       = document.getElementById('cap-status-box');
    elStatusText      = document.getElementById('cap-status-text');
    elStatusPercent   = document.getElementById('cap-status-percent');
    elProgressBar     = document.getElementById('cap-progress-bar');
    elBtnGenerate     = document.getElementById('btn-cap-generate');
    elBtnGenerateText = document.getElementById('btn-cap-generate-text');
    elBtnApply        = document.getElementById('btn-cap-apply');
    elLangSelect      = document.getElementById('cap-lang');
    elChkUppercase    = document.getElementById('chk-cap-uppercase');
    elFontSize        = document.getElementById('cap-font-size');
    elPosY            = document.getElementById('cap-pos-y');
    elTranscriptList  = document.getElementById('cap-transcript-list');

    // Quality cards (Fast Quality / Studio Quality)
    var qualityCards = document.querySelectorAll('#tab-caption .model-card');
    qualityCards.forEach(function (card) {
      card.addEventListener('click', function () {
        if (isProcessing) return;
        selectedQuality = this.getAttribute('data-model') || 'fast';
        qualityCards.forEach(function (c) { c.classList.remove('active'); });
        this.classList.add('active');
      });
    });

    // Words per line buttons
    var wordBtns = document.querySelectorAll('#tab-caption .cap-words-btn');
    wordBtns.forEach(function (b) {
      b.addEventListener('click', function () {
        if (isProcessing) return;
        selectedWordsPerLine = parseInt(this.getAttribute('data-words'), 10) || 3;
        wordBtns.forEach(function (x) { x.classList.remove('active-clear'); });
        this.classList.add('active-clear');
        if (lastRawWords.length > 0) {
          rebuildCuesFromRaw();
        }
      });
    });

    // Uppercase toggle re-renders preview immediately
    if (elChkUppercase) {
      elChkUppercase.addEventListener('change', function () {
        if (lastRawWords.length > 0) {
          rebuildCuesFromRaw();
        }
      });
    }

    // Main CTA: Transcribe & Generate Captions
    if (elBtnGenerate) {
      elBtnGenerate.addEventListener('click', function () {
        startAutoCaption();
      });
    }

    // Secondary CTA: Apply edited transcript / updated style directly without re-transcribing
    if (elBtnApply) {
      elBtnApply.addEventListener('click', function () {
        if (isProcessing) return;
        if (!currentCues || currentCues.length === 0) {
          alert('Generate captions first before applying edits.');
          return;
        }
        applyCaptionsToAE(true);
      });
    }
  }

  function getPanelRoot() {
    var currentDir = window.location.pathname;
    if (process.platform === 'win32' && currentDir.startsWith('/')) {
      currentDir = currentDir.substring(1);
    }
    return path.dirname(decodeURIComponent(currentDir));
  }

  function getCustomEnv() {
    var env = Object.assign({}, process.env);
    var userHome = process.env.USERPROFILE || process.env.HOME || '';
    var localApp = process.env.LOCALAPPDATA || (userHome + '\\AppData\\Local');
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
    env.PYTHONIOENCODING = 'utf-8';
    env.HF_HUB_DISABLE_SYMLINKS_WARNING = '1';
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
        'C:\\Python311\\python.exe'
      ];
      for (var i = 0; i < candidates.length; i++) {
        if (fs && fs.existsSync(candidates[i])) return candidates[i];
      }
    }
    return 'python';
  }

  function detectActiveLayer(callback, previewOnly) {
    if (isProcessing && typeof callback !== 'function') return;
    if (typeof window.runJSX !== 'function') return;
    var expr = previewOnly ? 'kaycee_getSelectedAudioLayer(true)' : 'kaycee_getSelectedAudioLayer(false)';
    window.runJSX(expr, function (rawResult) {
      try {
        var res = JSON.parse(rawResult);
        var titleEl = document.getElementById('cap-layer-title');
        var clipEl  = document.getElementById('cap-source-clip');
        var durEl   = document.getElementById('cap-source-dur');
        if (res && res.ok) {
          var lName = res.name || res.layerName || 'Audio Layer';
          lastLayerInfo = res;
          if (titleEl) {
            titleEl.textContent = lName;
            titleEl.title = lName;
          }
          if (clipEl) {
            clipEl.textContent = lName;
            clipEl.title = lName;
          }
          if (durEl) {
            durEl.textContent = (typeof res.trimDuration === 'number' && res.trimDuration > 0)
              ? res.trimDuration.toFixed(1) + 's'
              : '--';
          }
        } else {
          lastLayerInfo = null;
          if (titleEl) {
            titleEl.textContent = 'Audio · Caption Layer';
            titleEl.title = (res && res.error) ? res.error : '';
          }
          if (clipEl) {
            clipEl.textContent = 'No Selection';
            clipEl.title = (res && res.error) ? res.error : '';
          }
          if (durEl) durEl.textContent = '--';
        }
        if (typeof callback === 'function') callback(res);
      } catch (err) {
        console.error('[Kaycee AutoCaption] Parse error:', err);
      }
    });
  }

  var currentProgressVal = 0;
  function updateProgress(percent, statusText, allowReset) {
    if (typeof percent === 'number') {
      if (allowReset || percent > currentProgressVal) {
        currentProgressVal = Math.max(0, Math.min(100, percent));
      }
    }
    if (elStatusBox) elStatusBox.classList.remove('collapsed');
    if (elProgressBar) elProgressBar.style.width = currentProgressVal + '%';
    if (elStatusPercent) elStatusPercent.textContent = Math.round(currentProgressVal) + '%';
    if (elStatusText && statusText) elStatusText.textContent = statusText;
  }

  // Group word-level timestamps into punchy CapCut-style cues
  function groupWordsIntoCues(words, maxWords, uppercase) {
    var cues = [];
    if (!words || words.length === 0) return cues;

    var limit = Math.max(1, parseInt(maxWords, 10) || 3);
    var cur = [];

    function flush() {
      if (cur.length === 0) return;
      var text = cur.map(function (w) { return uppercase ? w.word.toUpperCase() : w.word; }).join(' ');
      var normWords = cur.map(function (w) {
        return {
          word: uppercase ? w.word.toUpperCase() : w.word,
          start: w.start,
          end: w.end
        };
      });
      cues.push({
        text: text,
        start: normWords[0].start,
        end: normWords[normWords.length - 1].end,
        words: normWords
      });
      cur = [];
    }

    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      if (!w || !w.word) continue;

      if (cur.length > 0) {
        var prev = cur[cur.length - 1];
        var gap = w.start - prev.end;
        var prevEndsSentence = /[.!?。！？,;:]$/.test(prev.word);
        var curLen = cur.reduce(function (acc, item) { return acc + item.word.length + 1; }, 0);

        if (cur.length >= limit || gap > 0.52 || (prevEndsSentence && cur.length >= Math.min(2, limit)) || (limit > 1 && curLen + w.word.length > 26)) {
          flush();
        }
      }
      cur.push(w);
    }
    flush();

    // Prevent cue overlap while keeping smooth flow
    for (var j = 0; j < cues.length - 1; j++) {
      if (cues[j].end > cues[j + 1].start) {
        cues[j].end = Math.max(cues[j].start + 0.06, cues[j + 1].start - 0.01);
      }
    }
    return cues;
  }

  function formatSec(sec) {
    var s = Math.max(0, Number(sec) || 0);
    var m = Math.floor(s / 60);
    var r = (s % 60).toFixed(1);
    return m > 0 ? (m + ':' + (r < 10 ? '0' : '') + r) : (r + 's');
  }

  function rebuildCuesFromRaw() {
    var upper = elChkUppercase ? !!elChkUppercase.checked : true;
    currentCues = groupWordsIntoCues(lastRawWords, selectedWordsPerLine, upper);
    renderTranscriptEditor();
  }

  function renderTranscriptEditor() {
    if (!elTranscriptList) return;
    elTranscriptList.innerHTML = '';

    if (!currentCues || currentCues.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'cap-transcript-empty';
      empty.textContent = 'Run Generate to preview & edit words';
      elTranscriptList.appendChild(empty);
      if (elBtnApply) elBtnApply.disabled = true;
      return;
    }

    if (elBtnApply) elBtnApply.disabled = false;

    currentCues.forEach(function (cue, idx) {
      var row = document.createElement('div');
      row.className = 'cap-cue-row';

      var badge = document.createElement('span');
      badge.className = 'cap-cue-time';
      badge.textContent = formatSec(cue.start);

      var inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'cap-cue-input';
      inp.value = cue.text;
      inp.setAttribute('data-cue-index', String(idx));
      inp.addEventListener('input', function () {
        updateCueText(idx, this.value);
      });

      row.appendChild(badge);
      row.appendChild(inp);
      elTranscriptList.appendChild(row);
    });
  }

  // Keep word-level timings in sync even when the user edits a cue line
  function updateCueText(cueIndex, newText) {
    var cue = currentCues[cueIndex];
    if (!cue) return;
    cue.text = newText;
    var tokens = newText.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      cue.words = [];
      return;
    }
    if (cue.words && cue.words.length === tokens.length) {
      for (var i = 0; i < tokens.length; i++) {
        cue.words[i].word = tokens[i];
      }
    } else {
      var total = Math.max(0.08, cue.end - cue.start);
      var step = total / tokens.length;
      cue.words = tokens.map(function (tok, i) {
        return {
          word: tok,
          start: Number((cue.start + i * step).toFixed(3)),
          end: Number((cue.start + (i + 1) * step).toFixed(3))
        };
      });
    }
  }

  function setButtonBusy(label) {
    if (elBtnGenerate) {
      elBtnGenerate.disabled = true;
      elBtnGenerate.classList.add('processing');
      if (elBtnGenerateText) elBtnGenerateText.textContent = label || 'Generating Captions...';
    }
    if (elBtnApply) elBtnApply.disabled = true;
  }

  function resetProcessingState() {
    isProcessing = false;
    if (elBtnGenerate) {
      elBtnGenerate.disabled = false;
      elBtnGenerate.classList.remove('processing');
      if (elBtnGenerateText) elBtnGenerateText.textContent = 'Generate & Apply Captions';
    }
    if (elBtnApply) elBtnApply.disabled = !(currentCues && currentCues.length > 0);
  }

  function startAutoCaption() {
    if (isProcessing) return;

    if (!child_process || !fs || !path || !os) {
      alert('Node.js is not active in this CEP panel. Ensure --enable-nodejs is set in manifest.xml.');
      return;
    }

    detectActiveLayer(function (layerRes) {
      if (!layerRes || !layerRes.ok) {
        alert(layerRes && layerRes.error ? layerRes.error : 'Please select an audio or video layer in After Effects first.');
        return;
      }

      var sourceFile = layerRes.filePath;
      if (!sourceFile || !fs.existsSync(sourceFile)) {
        alert('Media file not found on disk: ' + (sourceFile || 'Unknown'));
        return;
      }

      // Sync source display labels
      var titleEl = document.getElementById('cap-layer-title');
      var clipEl  = document.getElementById('cap-source-clip');
      if (titleEl) titleEl.textContent = layerRes.name || 'Audio · Caption Layer';
      if (clipEl)  clipEl.textContent  = layerRes.name || 'AE Selected';

      isProcessing = true;
      setButtonBusy('Transcribing Audio...');
      updateProgress(8, 'Preparing audio...', true);

      var outDir = path.join(os.tmpdir(), 'kaycee_captions');
      try {
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
      } catch (e) {}

      var baseName = path.basename(sourceFile, path.extname(sourceFile)).replace(/[^a-zA-Z0-9_-]/g, '_');
      var outputJson = path.join(outDir, baseName + '_cap_' + Date.now() + '.json');
      var pyExe = getPythonExecutable();
      var pyScript = path.join(getPanelRoot(), 'bin', 'transcribe.py');
      var lang = elLangSelect ? elLangSelect.value : 'auto';

      var cmdArgs = [
        pyScript,
        '-i', sourceFile,
        '-o', outputJson,
        '-m', selectedQuality,
        '-l', lang
      ];
      if (typeof layerRes.trimStart === 'number' && layerRes.trimStart > 0.001) {
        cmdArgs.push('--trim-start', String(layerRes.trimStart));
      }
      if (typeof layerRes.trimDuration === 'number' && layerRes.trimDuration > 0.01) {
        cmdArgs.push('--trim-duration', String(layerRes.trimDuration));
      }

      var proc = child_process.spawn(pyExe, cmdArgs, {
        windowsHide: true,
        env: getCustomEnv()
      });

      var logAcc = '';
      var stderrAcc = '';
      proc.stdout.on('data', function (data) {
        var str = data.toString();
        logAcc += str;
        var lines = str.split(/\r?\n/);
        for (var i = 0; i < lines.length; i++) {
          var m = lines[i].trim().match(/\[PROGRESS:(\d+)\]\s*(.*)/i);
          if (m) {
            var pct = Math.min(92, parseInt(m[1], 10));
            updateProgress(pct, m[2] || 'Transcribing...');
          }
        }
      });

      proc.stderr.on('data', function (data) {
        var s = data.toString();
        stderrAcc += s;
        logAcc += s;
      });

      proc.on('error', function (err) {
        handleFailure('Process launch error: ' + err.message);
      });

      proc.on('close', function (code) {
        if (code === 2 || (logAcc.indexOf('faster_whisper') !== -1 && logAcc.indexOf('ModuleNotFoundError') !== -1)) {
          resetProcessingState();
          updateProgress(0, 'Setup required in Settings', true);
          if (window.KayceeEngineManager && typeof window.KayceeEngineManager.openSetupInSettings === 'function') {
            window.KayceeEngineManager.openSetupInSettings('Auto Caption', 'faster-whisper belum terpasang');
          } else {
            alert('Caption AI engine (faster-whisper) belum terpasang. Buka Settings (ikon gear) -> klik "Setup AI Engine".');
          }
          return;
        }

        if (code !== 0 || !fs.existsSync(outputJson)) {
          var cleanErr = stderrAcc
            .split(/\r?\n/)
            .map(function (l) { return l.trim(); })
            .filter(function (l) {
              return l && l.indexOf('UserWarning:') === -1 && l.indexOf('warnings.warn(') === -1 && l.indexOf('huggingface.co/docs') === -1 && l.indexOf('Developer Mode') === -1;
            })
            .join('\n');
          handleFailure((cleanErr || logAcc || 'Unknown error') + ' (Exit ' + code + ')');
          return;
        }

        try {
          var parsed = JSON.parse(fs.readFileSync(outputJson, 'utf8'));
          lastRawWords = Array.isArray(parsed.words) ? parsed.words : [];
          if (lastRawWords.length === 0) {
            handleFailure('No speech was detected in the selected audio layer.');
            return;
          }
          rebuildCuesFromRaw();
          applyCaptionsToAE(false);
        } catch (err) {
          handleFailure('Failed to read caption transcript: ' + err.message);
        }
      });
    });
  }

  function applyCaptionsToAE(replaceExisting) {
    if (!currentCues || currentCues.length === 0) return;
    if (!fs || !path || !os) return;

    var activeCues = currentCues.filter(function (c) {
      return c && c.text && c.text.trim().length > 0;
    });
    if (activeCues.length === 0) {
      alert('Transcript is empty.');
      return;
    }

    isProcessing = true;
    setButtonBusy('Applying to Timeline...');
    updateProgress(95, 'Creating caption layers...', false);

    var fontSize = elFontSize ? Math.max(16, Math.min(300, parseInt(elFontSize.value, 10) || 72)) : 72;
    var posY = elPosY ? Math.max(5, Math.min(95, parseInt(elPosY.value, 10) || 78)) : 78;

    var payload = {
      compId: lastLayerInfo ? (lastLayerInfo.compId || 0) : 0,
      baseInPoint: lastLayerInfo ? (Number(lastLayerInfo.inPoint) || 0) : 0,
      sourceName: lastLayerInfo ? (lastLayerInfo.name || 'Audio') : 'Audio',
      fontSize: fontSize,
      posY: posY,
      replaceExisting: !!replaceExisting,
      cues: activeCues
    };

    var outDir = path.join(os.tmpdir(), 'kaycee_captions');
    try {
      if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    } catch (e) {}
    var payloadFile = path.join(outDir, 'payload_' + Date.now() + '.json');

    try {
      fs.writeFileSync(payloadFile, JSON.stringify(payload), 'utf8');
    } catch (e) {
      handleFailure('Could not write caption payload: ' + e.message);
      return;
    }

    var safePath = payloadFile.replace(/\\/g, '/');
    window.runJSX('kaycee_generateCaptions(' + JSON.stringify(safePath) + ')', function (rawRes) {
      try {
        var res = JSON.parse(rawRes);
        if (res && res.ok) {
          updateProgress(100, 'Added ' + (res.count || activeCues.length) + ' caption layers!', true);
        } else {
          handleFailure('AE Caption error: ' + (res ? res.error : rawRes));
        }
      } catch (e) {
        handleFailure('Response error from AE: ' + rawRes);
      }
      resetProcessingState();
    });
  }

  function handleFailure(msg) {
    updateProgress(0, 'Failed', true);
    alert('Auto Caption failed:\n' + msg);
    resetProcessingState();
  }

  window.KayceeAutoCaption = {
    init: initAutoCaption,
    detect: detectActiveLayer
  };
})(window);
