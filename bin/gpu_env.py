"""Shared runtime path, CUDA DLL preloading, and CPU/GPU selection helpers."""

import ctypes
import os
import shutil
import site
import sys


def register_runtime_paths(script_dir=None):
    """Add local bin/, static_ffmpeg fallback, and NVIDIA pip DLL dirs to loader paths."""
    if script_dir:
        if script_dir not in sys.path:
            sys.path.insert(0, script_dir)
        path_val = os.environ.get("PATH", "")
        if script_dir not in path_val:
            os.environ["PATH"] = script_dir + os.pathsep + path_val

    try:
        if not shutil.which("ffmpeg"):
            import static_ffmpeg
            static_ffmpeg.add_paths()
    except Exception:
        pass

    candidates = []
    seen = set()
    roots = list(sys.path)
    try:
        roots.extend(site.getsitepackages())
    except Exception:
        pass
    try:
        user_sp = site.getusersitepackages()
        if user_sp:
            roots.append(user_sp)
    except Exception:
        pass

    for base in roots:
        if not base:
            continue
        nv_dir = os.path.join(base, "nvidia")
        if not os.path.isdir(nv_dir):
            continue
        for root, _, files in os.walk(nv_dir):
            if any(fn.lower().endswith(".dll") for fn in files):
                norm = os.path.normcase(os.path.abspath(root))
                if norm not in seen:
                    seen.add(norm)
                    candidates.append(root)

    current_path = os.environ.get("PATH", "")
    for dll_dir in candidates:
        if hasattr(os, "add_dll_directory"):
            try:
                os.add_dll_directory(dll_dir)
            except Exception:
                pass
        if dll_dir not in current_path:
            current_path = dll_dir + os.pathsep + current_path
    os.environ["PATH"] = current_path
    return candidates


def preload_ort_cuda():
    """Preload CUDA/cuDNN DLLs for ONNX Runtime when available."""
    try:
        import onnxruntime as ort
        if hasattr(ort, "preload_dlls"):
            ort.preload_dlls()
        return ort
    except Exception:
        return None


def get_ort_providers():
    """Return ordered (providers, label) preferring GPU with automatic CPU op fallback."""
    if os.environ.get("KAYCEE_FORCE_CPU") == "1":
        return ["CPUExecutionProvider"], "CPU"

    ort = preload_ort_cuda()
    if ort is None:
        return ["CPUExecutionProvider"], "CPU"

    avail = ort.get_available_providers()
    if "CUDAExecutionProvider" in avail:
        return ["CUDAExecutionProvider", "CPUExecutionProvider"], "GPU (CUDA) + CPU"
    if "DmlExecutionProvider" in avail:
        return ["DmlExecutionProvider", "CPUExecutionProvider"], "GPU (DirectML) + CPU"
    return ["CPUExecutionProvider"], "CPU"


def recommended_cpu_threads():
    """Pick a balanced CPU thread count so host UI/After Effects stays responsive."""
    cores = os.cpu_count() or 4
    return max(2, min(cores, 8))


def verify_cublas12():
    """Verify CUDA 12 cuBLAS DLL is loadable on Windows for CTranslate2."""
    if os.name == "nt":
        ctypes.WinDLL("cublas64_12.dll")
