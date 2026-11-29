"""Fast environment and cached AI model inspector for Kaycee-CEP Settings."""

import importlib.metadata
import importlib.util
import json
import os
import shutil
import subprocess
import sys

script_dir = os.path.dirname(os.path.abspath(__file__))
if script_dir not in sys.path:
    sys.path.insert(0, script_dir)

try:
    import gpu_env
    gpu_env.register_runtime_paths(script_dir)
except Exception:
    gpu_env = None


def _has_mod(name):
    try:
        return importlib.util.find_spec(name) is not None
    except Exception:
        return False


def _pkg_ver(name):
    try:
        return importlib.metadata.version(name)
    except Exception:
        return ""


def _detect_gpu_name():
    try:
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0) if os.name == "nt" else 0
        proc = subprocess.run(
            ["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
            capture_output=True,
            text=True,
            timeout=3,
            creationflags=flags,
        )
        if proc.returncode == 0 and proc.stdout.strip():
            return proc.stdout.strip().splitlines()[0].strip()
    except Exception:
        pass
    return ""


def _detect_ffmpeg():
    local_exe = os.path.join(script_dir, "ffmpeg.exe" if os.name == "nt" else "ffmpeg")
    if os.path.isfile(local_exe):
        return True
    if shutil.which("ffmpeg"):
        return True
    return _has_mod("static_ffmpeg")


def _audio_model_dirs():
    dirs = []
    env_dir = os.environ.get("AUDIO_SEPARATOR_MODEL_DIR", "").strip()
    if env_dir:
        dirs.append(env_dir)
    if os.name == "nt":
        sys_drive = os.environ.get("SystemDrive", "C:")
        dirs.append(os.path.join(sys_drive + os.sep, "tmp", "audio-separator-models"))
    dirs.append(os.path.abspath(os.path.join(os.sep, "tmp", "audio-separator-models")))
    dirs.append(os.path.join(os.path.expanduser("~"), ".cache", "audio-separator"))
    seen = set()
    out = []
    for d in dirs:
        norm = os.path.normcase(os.path.abspath(d))
        if norm not in seen and os.path.isdir(d):
            seen.add(norm)
            out.append(d)
    return out


def _has_audio_model(filename):
    for d in _audio_model_dirs():
        p = os.path.join(d, filename)
        if os.path.isfile(p) and os.path.getsize(p) > 1024 * 1024:
            return True
    return False


def _rembg_base_dirs():
    dirs = []
    u2_env = os.environ.get("U2NET_HOME", "").strip()
    if u2_env:
        dirs.append(u2_env)
    home = os.path.expanduser("~")
    dirs.append(os.path.join(home, ".rembg", "models"))
    dirs.append(os.path.join(home, ".u2net"))
    return [d for d in dirs if os.path.isdir(d)]


def _has_rembg_model(model_key):
    filename = f"{model_key}.onnx"
    for base in _rembg_base_dirs():
        direct = os.path.join(base, filename)
        nested = os.path.join(base, model_key, filename)
        if (os.path.isfile(direct) and os.path.getsize(direct) > 1024 * 1024) or (
            os.path.isfile(nested) and os.path.getsize(nested) > 1024 * 1024
        ):
            return True
    return False


def _has_whisper_model(model_name):
    home = os.path.expanduser("~")
    hub_dir = os.path.join(home, ".cache", "huggingface", "hub", f"models--Systran--faster-whisper-{model_name}")
    snaps = os.path.join(hub_dir, "snapshots")
    if not os.path.isdir(snaps):
        return False
    try:
        for entry in os.listdir(snaps):
            bin_path = os.path.join(snaps, entry, "model.bin")
            if os.path.isfile(bin_path) and os.path.getsize(bin_path) > 1024 * 1024:
                return True
    except Exception:
        pass
    return False


def main():
    torch_ver = _pkg_ver("torch")
    ort_gpu_ver = _pkg_ver("onnxruntime-gpu")
    has_ort = _has_mod("onnxruntime")
    has_torch = _has_mod("torch")
    gpu_name = _detect_gpu_name()
    cuda_torch = "+cu" in torch_ver
    cuda_ct2 = False
    if _has_mod("ctranslate2") and gpu_env is not None:
        try:
            gpu_env.verify_cublas12()
            cuda_ct2 = True
        except Exception:
            cuda_ct2 = False

    has_ffmpeg = _detect_ffmpeg()
    pkg_audio = _has_mod("audio_separator") and (has_torch or has_ort)
    pkg_bg = _has_mod("rembg") and has_ort and _has_mod("PIL")
    pkg_caption = _has_mod("faster_whisper") and _has_mod("ctranslate2")

    models = {
        "audioFast": _has_audio_model("UVR-MDX-NET-Voc_FT.onnx"),
        "audioStudio": _has_audio_model("model_bs_roformer_ep_317_sdr_12.9755.ckpt"),
        "bgFast": _has_rembg_model("isnet-general-use"),
        "bgStudio": _has_rembg_model("birefnet-general"),
        "captionFast": _has_whisper_model("small"),
        "captionStudio": _has_whisper_model("large-v3-turbo"),
    }

    payload = {
        "ok": True,
        "python": sys.executable,
        "pythonVersion": sys.version.split()[0],
        "ffmpeg": has_ffmpeg,
        "gpuName": gpu_name,
        "cudaReady": bool(gpu_name and cuda_torch and ort_gpu_ver and cuda_ct2),
        "packages": {
            "audio": pkg_audio,
            "bg": pkg_bg,
            "caption": pkg_caption,
            "torchCuda": cuda_torch,
            "ortGpu": bool(ort_gpu_ver),
            "cublas12": cuda_ct2,
        },
        "models": models,
        "ready": {
            "audio": pkg_audio and has_ffmpeg and (models["audioFast"] or models["audioStudio"]),
            "bg": pkg_bg and (models["bgFast"] or models["bgStudio"]),
            "caption": pkg_caption and has_ffmpeg and (models["captionFast"] or models["captionStudio"]),
        },
    }
    print(json.dumps(payload))


if __name__ == "__main__":
    main()
