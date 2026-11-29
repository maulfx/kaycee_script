import sys
import os
import json
import math
import time
import ctypes
import shutil
import tempfile
import argparse
import subprocess

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

# Ensure local ffmpeg in bin/ and NVIDIA CUDA pip DLLs are registered
script_dir = os.path.dirname(os.path.abspath(__file__))
if script_dir not in sys.path:
    sys.path.insert(0, script_dir)
try:
    import gpu_env
    gpu_env.register_runtime_paths(script_dir)
    gpu_env.preload_ort_cuda()
except Exception:
    gpu_env = None
    if script_dir not in os.environ.get("PATH", ""):
        os.environ["PATH"] = script_dir + os.pathsep + os.environ.get("PATH", "")


def find_ffmpeg():
    local_exe = os.path.join(script_dir, "ffmpeg.exe" if os.name == "nt" else "ffmpeg")
    if os.path.isfile(local_exe):
        return local_exe
    found = shutil.which("ffmpeg")
    if found:
        return found
    try:
        import static_ffmpeg
        static_ffmpeg.add_paths()
        found = shutil.which("ffmpeg")
        if found:
            return found
    except Exception:
        pass
    return None


def resolve_model_candidates(quality: str):
    q = (quality or "fast").lower().strip()
    if q in ("ultra", "quality", "studio", "turbo", "large"):
        return ["large-v3-turbo", "medium", "small", "base"]
    return ["small", "base", "tiny"]


def detect_device():
    if os.environ.get("KAYCEE_FORCE_CPU") == "1":
        return "cpu", "int8"
    try:
        import ctranslate2
        if ctranslate2.get_cuda_device_count() > 0:
            if gpu_env is not None:
                gpu_env.verify_cublas12()
            elif os.name == "nt":
                # Verify CUDA 12 runtime DLL is actually loadable before selecting CUDA
                ctypes.WinDLL("cublas64_12.dll")
            return "cuda", "float16"
    except Exception:
        pass
    return "cpu", "int8"


def _run_ffmpeg_wav(ffmpeg, input_path, wav_path, trim_start=0.0, trim_duration=-1.0, filter_mode="ac1"):
    cmd = [ffmpeg, "-y", "-hide_banner", "-v", "error"]
    if trim_start and trim_start > 0.001:
        cmd += ["-ss", f"{trim_start:.4f}"]
    cmd += ["-i", input_path]
    if trim_duration and trim_duration > 0.01:
        cmd += ["-t", f"{trim_duration:.4f}"]
    cmd += ["-map", "0:a:0", "-vn"]
    if filter_mode == "pan":
        # Bypass FFmpeg 8 SWR error on non-standard 2ch layouts (e.g. SL+SR, FR+FC)
        cmd += ["-af", "pan=mono|c0=0.5*c0+0.5*c1", "-ar", "16000", "-c:a", "pcm_s16le"]
    elif filter_mode == "channelmap":
        cmd += ["-af", "channelmap=channel_layout=stereo", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le"]
    else:
        cmd += ["-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le"]
    cmd.append(wav_path)
    creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
    return subprocess.run(
        cmd,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        creationflags=creation_flags,
    )


def _extract_via_pyav(input_path, wav_path, trim_start=0.0, trim_duration=-1.0):
    """Fallback decoder via PyAV + numpy downmix if FFmpeg swresample rejects input channel layout."""
    import wave
    import av
    import numpy as np

    chunks = []
    resampler = av.AudioResampler(format="s16", layout="mono", rate=16000)
    with av.open(input_path, mode="r", metadata_errors="ignore") as container:
        stream = next((s for s in container.streams if s.type == "audio"), None)
        if stream is None:
            return 0.0
        for frame in container.decode(stream):
            pts_sec = float(frame.pts * stream.time_base) if (frame.pts is not None and stream.time_base) else 0.0
            if trim_duration and trim_duration > 0.01 and pts_sec > (trim_start + trim_duration + 0.5):
                break
            arr = frame.to_ndarray()
            # Convert planar (ch, n) or packed (1, n*ch) to float32 mono (1, n) before resampling
            n_ch = frame.layout.nb_channels or 1
            if frame.format.is_planar and arr.ndim == 2:
                mono = arr.astype(np.float32).mean(axis=0, keepdims=True)
            else:
                flat = arr.reshape(-1)
                usable = (len(flat) // n_ch) * n_ch
                mono = flat[:usable].reshape(-1, n_ch).mean(axis=1).astype(np.float32)[None, :]
            if np.issubdtype(arr.dtype, np.signedinteger):
                mono /= float(np.iinfo(arr.dtype).max)
            elif np.issubdtype(arr.dtype, np.unsignedinteger):
                mono = (mono - 128.0) / 128.0
            mono_clipped = np.clip(mono, -1.0, 1.0)
            m_frame = av.AudioFrame.from_ndarray(mono_clipped, format="flt", layout="mono")
            m_frame.sample_rate = frame.sample_rate
            for rf in resampler.resample(m_frame):
                chunks.append(rf.to_ndarray().reshape(-1).astype("<i2"))
        for rf in resampler.resample(None):
            chunks.append(rf.to_ndarray().reshape(-1).astype("<i2"))

    if not chunks:
        return 0.0
    pcm = np.concatenate(chunks)
    if trim_start and trim_start > 0.001:
        start_idx = int(trim_start * 16000)
        if start_idx < len(pcm):
            pcm = pcm[start_idx:]
    if trim_duration and trim_duration > 0.01:
        end_idx = int(trim_duration * 16000)
        if end_idx > 0:
            pcm = pcm[:end_idx]
    if len(pcm) == 0:
        return 0.0
    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(16000)
        wf.writeframes(pcm.tobytes())
    return len(pcm) / 16000.0


def extract_audio_wav(input_path, wav_path, trim_start=0.0, trim_duration=-1.0):
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError("FFmpeg not found. Place ffmpeg.exe in bin/ or install static-ffmpeg.")

    has_trim = (trim_start and trim_start > 0.001) or (trim_duration and trim_duration > 0.01)

    def try_ffmpeg_modes(ts, td):
        last_proc = None
        for mode in ("ac1", "pan", "channelmap"):
            proc = _run_ffmpeg_wav(ffmpeg, input_path, wav_path, ts, td, filter_mode=mode)
            last_proc = proc
            d = probe_wav_duration(wav_path) if (proc.returncode == 0 and os.path.isfile(wav_path)) else 0.0
            if proc.returncode == 0 and d > 0.05:
                return proc, d
        return last_proc, 0.0

    proc, dur = try_ffmpeg_modes(trim_start, trim_duration)
    if (proc.returncode != 0 or dur <= 0.05) and has_trim:
        # Retry full source extraction if trimmed offsets (e.g. Time Remap / stretch) produced empty audio
        proc, dur = try_ffmpeg_modes(0.0, -1.0)

    if proc.returncode != 0 or not os.path.isfile(wav_path) or dur <= 0.05:
        try:
            dur_av = _extract_via_pyav(input_path, wav_path, trim_start if has_trim else 0.0, trim_duration if has_trim else -1.0)
            if dur_av <= 0.05 and has_trim:
                dur_av = _extract_via_pyav(input_path, wav_path, 0.0, -1.0)
            if dur_av > 0.05:
                return dur_av
        except Exception:
            pass

        err = (proc.stderr or "").strip()
        if "Stream map" in err or "matches no streams" in err:
            raise RuntimeError(f"File '{os.path.basename(input_path)}' tidak memiliki audio stream.")
        raise RuntimeError(f"FFmpeg audio extraction failed: {err or 'Empty audio stream (0s)'}")
    return dur


def probe_wav_duration(wav_path):
    try:
        import wave
        with wave.open(wav_path, "rb") as wf:
            frames = wf.getnframes()
            rate = wf.getframerate()
            if rate > 0:
                return frames / float(rate)
    except Exception:
        pass
    return 0.0


def main():
    parser = argparse.ArgumentParser(description="Kaycee Auto Caption (Word-Level Speech-to-Text)")
    parser.add_argument("-i", "--input", required=True, help="Input audio/video file path")
    parser.add_argument("-o", "--output", required=True, help="Output JSON file path")
    parser.add_argument("-m", "--model", default="fast", help="Quality preset: fast or ultra")
    parser.add_argument("-l", "--language", default="auto", help="Language code (auto, id, en, ja, ko, zh, ms)")
    parser.add_argument("--trim-start", type=float, default=0.0, help="Trim start offset in seconds")
    parser.add_argument("--trim-duration", type=float, default=-1.0, help="Trim duration in seconds")
    args = parser.parse_args()

    input_path = os.path.abspath(args.input)
    output_path = os.path.abspath(args.output)

    if not os.path.isfile(input_path):
        sys.stderr.write(f"Input media not found: {input_path}\n")
        sys.exit(1)

    out_dir = os.path.dirname(output_path)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)

    print("[PROGRESS:10] Initializing Caption AI engine...", flush=True)

    try:
        from faster_whisper import WhisperModel
    except Exception as e:
        sys.stderr.write(f"ModuleNotFoundError: faster_whisper ({e})\n")
        sys.exit(2)

    tmp_wav = None
    vocal_tmp_dir = None
    try:
        print("[PROGRESS:18] Extracting & preparing 16kHz audio...", flush=True)
        fd, tmp_wav = tempfile.mkstemp(prefix="kaycee_cap_", suffix=".wav", dir=out_dir or None)
        os.close(fd)
        audio_duration = extract_audio_wav(input_path, tmp_wav, args.trim_start, args.trim_duration)
        if audio_duration <= 0.05:
            raise RuntimeError("Selected layer has no audible duration.")

        device, compute_type = detect_device()
        cpu_threads = gpu_env.recommended_cpu_threads() if gpu_env is not None else 4
        candidates = resolve_model_candidates(args.model)

        print(f"[PROGRESS:28] Loading speech recognition engine ({device.upper()} + CPU)...", flush=True)
        model = None
        chosen_model = None
        last_err = None

        def load_whisper(cand, dev, ctype):
            opts = dict(device=dev, compute_type=ctype, cpu_threads=cpu_threads)
            try:
                return WhisperModel(cand, local_files_only=True, **opts)
            except Exception:
                return WhisperModel(cand, **opts)

        for candidate in candidates:
            try:
                model = load_whisper(candidate, device, compute_type)
                chosen_model = candidate
                break
            except Exception as e:
                last_err = e
                if device == "cuda":
                    try:
                        model = load_whisper(candidate, "cpu", "int8")
                        device, compute_type = "cpu", "int8"
                        chosen_model = candidate
                        break
                    except Exception as e2:
                        last_err = e2
                continue

        if model is None:
            raise RuntimeError(f"Failed to load caption model: {last_err}")

        lang_opt = (args.language or "auto").strip().lower()
        whisper_lang = None if lang_opt in ("", "auto") else lang_opt

        print("[PROGRESS:38] Transcribing speech with word timestamps...", flush=True)

        def _count_tokens(segs):
            total = 0
            for sg in segs:
                rw = getattr(sg, "words", None) or []
                if rw:
                    total += sum(1 for w in rw if (getattr(w, "word", "") or "").strip())
                elif (getattr(sg, "text", "") or "").strip():
                    total += len((sg.text or "").strip().split())
            return total

        def run_transcribe(mdl, wav_file=tmp_wav, use_vad=True, lyrics_mode=False):
            kwargs = dict(
                language=whisper_lang,
                word_timestamps=True,
                vad_filter=use_vad,
                beam_size=5,
                repetition_penalty=1.18 if lyrics_mode else 1.08,
                no_repeat_ngram_size=3 if lyrics_mode else 0,
                hallucination_silence_threshold=0.8,
                condition_on_previous_text=(not lyrics_mode),
            )
            if use_vad:
                kwargs["vad_parameters"] = dict(min_silence_duration_ms=350)
            if lyrics_mode:
                # Relax speech rejection thresholds so singing over music/BGM is kept
                kwargs["no_speech_threshold"] = 0.96
                kwargs["log_prob_threshold"] = -1.8
                kwargs["compression_ratio_threshold"] = 2.6
            seg_iter, inf = mdl.transcribe(wav_file, **kwargs)
            collected = []
            tot = max(audio_duration, float(getattr(inf, "duration", 0.0) or 0.0), 0.1)
            for s in seg_iter:
                collected.append(s)
                s_end = max(0.0, float(s.end))
                pct = 38 + int(min(1.0, s_end / tot) * 54)
                print(f"[PROGRESS:{pct}] Transcribing... ({s_end:.1f}s / {tot:.1f}s)", flush=True)
            return collected, inf

        def isolate_vocals_wav(work_dir):
            ffmpeg = find_ffmpeg()
            src_44k = os.path.join(work_dir, "mix_44k.wav")
            if ffmpeg:
                cmd = [ffmpeg, "-y", "-hide_banner", "-v", "error"]
                if args.trim_start and args.trim_start > 0.001:
                    cmd += ["-ss", f"{args.trim_start:.4f}"]
                cmd += ["-i", input_path]
                if args.trim_duration and args.trim_duration > 0.01:
                    cmd += ["-t", f"{args.trim_duration:.4f}"]
                cmd += ["-map", "0:a:0", "-vn", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", src_44k]
                flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
                pr = subprocess.run(cmd, capture_output=True, text=True, creationflags=flags)
                if (pr.returncode != 0 or probe_wav_duration(src_44k) <= 0.05) and (
                    (args.trim_start and args.trim_start > 0.001) or (args.trim_duration and args.trim_duration > 0.01)
                ):
                    cmd2 = [ffmpeg, "-y", "-hide_banner", "-v", "error", "-i", input_path, "-map", "0:a:0", "-vn", "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", src_44k]
                    subprocess.run(cmd2, capture_output=True, text=True, creationflags=flags)
            sep_input = src_44k if (os.path.isfile(src_44k) and probe_wav_duration(src_44k) > 0.05) else tmp_wav

            model_dir = os.environ.get("AUDIO_SEPARATOR_MODEL_DIR", "").strip()
            if not model_dir and os.name == "nt":
                c_dir = os.path.join(os.environ.get("SystemDrive", "C:") + os.sep, "tmp", "audio-separator-models")
                if os.path.isdir(c_dir):
                    model_dir = c_dir
            if not model_dir:
                model_dir = "/tmp/audio-separator-models/"

            q_norm = (args.model or "").lower().strip()
            roformer_ckpt = "model_bs_roformer_ep_317_sdr_12.9755.ckpt"
            sep_model = "UVR-MDX-NET-Voc_FT.onnx"
            if q_norm in ("ultra", "quality", "studio", "turbo", "large") and os.path.isfile(os.path.join(model_dir, roformer_ckpt)):
                sep_model = roformer_ckpt

            import logging
            from audio_separator.separator import Separator
            sep = Separator(
                log_level=logging.WARNING,
                output_dir=work_dir,
                output_format="WAV",
                output_single_stem="Vocals",
                model_file_dir=model_dir,
            )
            sep.load_model(model_filename=sep_model)
            outs = sep.separate(sep_input)
            if not outs:
                return None
            voc_raw = outs[0] if os.path.isabs(outs[0]) else os.path.join(work_dir, outs[0])
            if not os.path.isfile(voc_raw):
                return None
            voc_16k = os.path.join(work_dir, "vocals_16k.wav")
            if extract_audio_wav(voc_raw, voc_16k, 0.0, -1.0) > 0.05:
                return voc_16k
            return None

        def run_safe(wav_target, use_vad, lyrics_mode):
            nonlocal model, device, compute_type
            try:
                return run_transcribe(model, wav_file=wav_target, use_vad=use_vad, lyrics_mode=lyrics_mode)
            except Exception as err:
                if device == "cuda":
                    print("[PROGRESS:34] Switching to CPU mode (int8)...", flush=True)
                    model = load_whisper(chosen_model, "cpu", "int8")
                    device, compute_type = "cpu", "int8"
                    return run_transcribe(model, wav_file=wav_target, use_vad=use_vad, lyrics_mode=lyrics_mode)
                raise err

        try:
            raw_segments, info = run_safe(tmp_wav, use_vad=True, lyrics_mode=False)
        except Exception:
            raw_segments, info = run_safe(tmp_wav, use_vad=False, lyrics_mode=True)

        token_count = _count_tokens(raw_segments)

        # Pass 2: If VAD filtered everything (common on songs / singing over BGM), retry in Music/Lyrics mode
        if token_count == 0:
            print("[PROGRESS:42] Retrying in Song/Lyrics mode (no VAD)...", flush=True)
            segs_lyrics, info_lyrics = run_safe(tmp_wav, use_vad=False, lyrics_mode=True)
            if _count_tokens(segs_lyrics) > token_count:
                raw_segments, info = segs_lyrics, info_lyrics
                token_count = _count_tokens(raw_segments)

        # Pass 3: If loud instruments still drown out vocals on songs (>= 2s), isolate vocals first via MDX-Net
        if token_count <= 2 and audio_duration >= 2.0:
            try:
                print("[PROGRESS:46] Isolating singing vocals from music...", flush=True)
                vocal_tmp_dir = tempfile.mkdtemp(prefix="kaycee_cap_voc_", dir=out_dir or None)
                voc_16k = isolate_vocals_wav(vocal_tmp_dir)
                if voc_16k:
                    segs_voc, info_voc = run_safe(voc_16k, use_vad=False, lyrics_mode=True)
                    if _count_tokens(segs_voc) > token_count:
                        raw_segments, info = segs_voc, info_voc
            except Exception:
                pass

        total_dur = max(audio_duration, float(getattr(info, "duration", 0.0) or 0.0), 0.1)
        detected_lang = getattr(info, "language", whisper_lang or "auto") or "auto"

        all_words = []
        all_segments = []

        for seg in raw_segments:
            seg_start = max(0.0, round(float(seg.start), 3))
            seg_end = max(seg_start + 0.04, round(float(seg.end), 3))
            seg_text = (seg.text or "").strip()
            seg_words = []

            raw_words = getattr(seg, "words", None) or []
            if raw_words:
                for w in raw_words:
                    token = (getattr(w, "word", "") or "").strip()
                    if not token:
                        continue
                    ws = max(0.0, round(float(getattr(w, "start", seg_start)), 3))
                    we = max(ws + 0.03, round(float(getattr(w, "end", seg_end)), 3))
                    entry = {"word": token, "start": ws, "end": we}
                    seg_words.append(entry)
                    all_words.append(entry)
            elif seg_text:
                # Synthesize evenly spaced word timestamps if segment lacked per-word timings
                tokens = [t for t in seg_text.split() if t]
                if tokens:
                    step = max(0.04, (seg_end - seg_start) / len(tokens))
                    for idx, tok in enumerate(tokens):
                        ws = round(seg_start + idx * step, 3)
                        we = round(min(seg_end, ws + step), 3)
                        entry = {"word": tok, "start": ws, "end": max(ws + 0.03, we)}
                        seg_words.append(entry)
                        all_words.append(entry)

            if seg_text or seg_words:
                all_segments.append({
                    "text": seg_text,
                    "start": seg_start,
                    "end": seg_end,
                    "words": seg_words
                })

        # Ensure monotonically non-decreasing word times
        for i in range(1, len(all_words)):
            if all_words[i]["start"] < all_words[i - 1]["start"]:
                all_words[i]["start"] = all_words[i - 1]["end"]
            if all_words[i]["end"] <= all_words[i]["start"]:
                all_words[i]["end"] = round(all_words[i]["start"] + 0.04, 3)

        result = {
            "language": detected_lang,
            "duration": round(total_dur, 3),
            "model": chosen_model,
            "device": device,
            "wordCount": len(all_words),
            "words": all_words,
            "segments": all_segments,
        }

        print("[PROGRESS:95] Saving word-level transcript...", flush=True)
        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False, indent=2)

        print(f"[PROGRESS:100] Captions ready ({len(all_words)} words, {detected_lang.upper()})!", flush=True)
        print(f"[SUCCESS] {output_path}", flush=True)
        sys.exit(0)

    except Exception as e:
        sys.stderr.write(f"Auto Caption error: {e}\n")
        sys.exit(1)
    finally:
        if tmp_wav and os.path.isfile(tmp_wav):
            try:
                os.remove(tmp_wav)
            except OSError:
                pass
        if vocal_tmp_dir and os.path.isdir(vocal_tmp_dir):
            try:
                shutil.rmtree(vocal_tmp_dir, ignore_errors=True)
            except OSError:
                pass


if __name__ == "__main__":
    main()
