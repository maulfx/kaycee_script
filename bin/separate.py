import sys
import os
import subprocess

script_dir = os.path.dirname(os.path.abspath(__file__))
if script_dir not in sys.path:
    sys.path.insert(0, script_dir)

import gpu_env
gpu_env.register_runtime_paths(script_dir)
os.environ.setdefault("OMP_NUM_THREADS", str(gpu_env.recommended_cpu_threads()))


def _cuda_active():
    if os.environ.get("KAYCEE_FORCE_CPU") == "1":
        return False
    try:
        import torch
        return bool(torch.cuda.is_available())
    except Exception:
        return False


def _retry_on_cpu():
    sys.stderr.write("[WARN] GPU separation failed or VRAM full. Retrying automatically on CPU...\n")
    sys.stderr.flush()
    env = os.environ.copy()
    env["CUDA_VISIBLE_DEVICES"] = ""
    env["KAYCEE_FORCE_CPU"] = "1"
    proc = subprocess.run([sys.executable, os.path.abspath(__file__), *sys.argv[1:]], env=env)
    return proc.returncode


def _force_cpu_mode():
    os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
    try:
        import torch
        torch.cuda.is_available = lambda: False
        torch.cuda.device_count = lambda: 0
    except Exception:
        pass


if __name__ == "__main__":
    if os.environ.get("KAYCEE_FORCE_CPU") == "1":
        _force_cpu_mode()

    cuda_before = _cuda_active()
    try:
        from audio_separator.utils.cli import main
        main()
    except SystemExit as se:
        code = se.code if isinstance(se.code, int) else (0 if se.code is None else 1)
        has_inputs = any(not a.startswith("-") for a in sys.argv[1:])
        if code != 0 and cuda_before and has_inputs and "--use_directml" not in sys.argv:
            sys.exit(_retry_on_cpu())
        sys.exit(code)
    except Exception as e:
        has_inputs = any(not a.startswith("-") for a in sys.argv[1:])
        if cuda_before and has_inputs and "--use_directml" not in sys.argv:
            sys.exit(_retry_on_cpu())
        sys.stderr.write(f"Audio separator error: {e}\n")
        sys.exit(1)
