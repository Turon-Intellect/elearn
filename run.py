#!/usr/bin/env python3
"""Run the offline presentation from project-local SQLite and media files."""

import errno
import os
from pathlib import Path
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request


ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
BACKEND_PYTHON = BACKEND_DIR / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


class ProcessTree:
    """Keep Windows descendants in a job so npm cannot leave Vite running."""

    def __init__(self):
        self.handle = None
        if os.name != "nt":
            return

        import ctypes
        from ctypes import wintypes

        class BasicLimits(ctypes.Structure):
            _fields_ = [
                ("PerProcessUserTimeLimit", ctypes.c_longlong),
                ("PerJobUserTimeLimit", ctypes.c_longlong),
                ("LimitFlags", wintypes.DWORD),
                ("MinimumWorkingSetSize", ctypes.c_size_t),
                ("MaximumWorkingSetSize", ctypes.c_size_t),
                ("ActiveProcessLimit", wintypes.DWORD),
                ("Affinity", ctypes.c_size_t),
                ("PriorityClass", wintypes.DWORD),
                ("SchedulingClass", wintypes.DWORD),
            ]

        class IoCounters(ctypes.Structure):
            _fields_ = [
                (name, ctypes.c_ulonglong)
                for name in (
                    "ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
                    "ReadTransferCount", "WriteTransferCount", "OtherTransferCount",
                )
            ]

        class ExtendedLimits(ctypes.Structure):
            _fields_ = [
                ("BasicLimitInformation", BasicLimits),
                ("IoInfo", IoCounters),
                ("ProcessMemoryLimit", ctypes.c_size_t),
                ("JobMemoryLimit", ctypes.c_size_t),
                ("PeakProcessMemoryUsed", ctypes.c_size_t),
                ("PeakJobMemoryUsed", ctypes.c_size_t),
            ]

        class BasicAccounting(ctypes.Structure):
            _fields_ = [
                ("TotalUserTime", ctypes.c_longlong),
                ("TotalKernelTime", ctypes.c_longlong),
                ("ThisPeriodTotalUserTime", ctypes.c_longlong),
                ("ThisPeriodTotalKernelTime", ctypes.c_longlong),
                ("TotalPageFaultCount", wintypes.DWORD),
                ("TotalProcesses", wintypes.DWORD),
                ("ActiveProcesses", wintypes.DWORD),
                ("TotalTerminatedProcesses", wintypes.DWORD),
            ]

        self.ctypes = ctypes
        self.accounting_type = BasicAccounting
        self.kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        self.kernel.CreateJobObjectW.argtypes = [wintypes.LPVOID, wintypes.LPCWSTR]
        self.kernel.CreateJobObjectW.restype = wintypes.HANDLE
        self.kernel.SetInformationJobObject.argtypes = [
            wintypes.HANDLE, ctypes.c_int, wintypes.LPVOID, wintypes.DWORD,
        ]
        self.kernel.SetInformationJobObject.restype = wintypes.BOOL
        self.kernel.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
        self.kernel.AssignProcessToJobObject.restype = wintypes.BOOL
        self.kernel.TerminateJobObject.argtypes = [wintypes.HANDLE, wintypes.UINT]
        self.kernel.TerminateJobObject.restype = wintypes.BOOL
        self.kernel.QueryInformationJobObject.argtypes = [
            wintypes.HANDLE, ctypes.c_int, wintypes.LPVOID, wintypes.DWORD, wintypes.LPVOID,
        ]
        self.kernel.QueryInformationJobObject.restype = wintypes.BOOL
        self.kernel.CloseHandle.argtypes = [wintypes.HANDLE]
        self.kernel.CloseHandle.restype = wintypes.BOOL

        self.handle = self.kernel.CreateJobObjectW(None, None)
        if not self.handle:
            raise ctypes.WinError(ctypes.get_last_error())
        limits = ExtendedLimits()
        limits.BasicLimitInformation.LimitFlags = 0x2000  # KILL_ON_JOB_CLOSE
        if not self.kernel.SetInformationJobObject(
            self.handle, 9, ctypes.byref(limits), ctypes.sizeof(limits)
        ):
            error = ctypes.WinError(ctypes.get_last_error())
            self.close()
            raise error

    def add(self, process):
        if self.handle and not self.kernel.AssignProcessToJobObject(
            self.handle, int(process._handle)
        ):
            raise self.ctypes.WinError(self.ctypes.get_last_error())

    def kill(self):
        if not self.handle:
            return
        if not self.kernel.TerminateJobObject(self.handle, 1):
            raise self.ctypes.WinError(self.ctypes.get_last_error())
        deadline = time.monotonic() + 5
        while True:
            accounting = self.accounting_type()
            if not self.kernel.QueryInformationJobObject(
                self.handle, 1, self.ctypes.byref(accounting),
                self.ctypes.sizeof(accounting), None,
            ):
                raise self.ctypes.WinError(self.ctypes.get_last_error())
            if accounting.ActiveProcesses == 0:
                return
            if time.monotonic() >= deadline:
                raise RuntimeError("Owned child processes did not exit within five seconds after being killed.")
            time.sleep(0.05)

    def close(self):
        if self.handle:
            self.kernel.CloseHandle(self.handle)
            self.handle = None


def read_port(name, default):
    value = os.environ.get(name, str(default))
    try:
        port = int(value)
    except ValueError:
        raise ValueError(f"{name} must be an integer between 1 and 65535.") from None
    if not 1 <= port <= 65535:
        raise ValueError(f"{name} must be between 1 and 65535.")
    return port


def check_port(port):
    for family, address in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as listener:
                if os.name == "nt":
                    listener.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
                listener.bind((address, port))
        except OSError as error:
            if family == socket.AF_INET6 and error.errno in (
                errno.EAFNOSUPPORT, errno.EADDRNOTAVAIL, errno.EPROTONOSUPPORT,
            ):
                continue
            raise RuntimeError(
                f"Port {port} is busy or unavailable on {address}: {error}. "
                "Stop the service yourself or set BACKEND_PORT / FRONTEND_PORT."
            ) from None


def stream_logs(process, tag):
    try:
        for line in process.stdout:
            print(f"[{tag}] {line.rstrip()}", flush=True)
    finally:
        process.stdout.close()


def spawn(command, directory, tag, environment, tree, processes, threads):
    options = (
        {"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP}
        if os.name == "nt" else {"start_new_session": True}
    )
    process = subprocess.Popen(
        command, cwd=directory, env=environment, shell=False,
        stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, encoding="utf-8", errors="replace", bufsize=1, **options,
    )
    processes.append((tag, process))
    tree.add(process)
    thread = threading.Thread(target=stream_logs, args=(process, tag), daemon=True)
    threads.append(thread)
    thread.start()
    return process


def wait_for_backend(process, url, stop, timeout=90):
    deadline = time.monotonic() + timeout
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    last_error = "no response"
    while time.monotonic() < deadline:
        if stop.is_set():
            return False
        code = process.poll()
        if code is not None:
            raise RuntimeError(f"Backend exited before readiness (exit {code}); see [BACKEND] logs.")
        try:
            with opener.open(url, timeout=1) as response:
                if response.status == 200:
                    return True
                last_error = f"HTTP {response.status}"
        except (urllib.error.URLError, OSError) as error:
            last_error = str(error)
        stop.wait(0.25)
    raise RuntimeError(
        f"Backend did not return HTTP 200 from {url} within {timeout}s "
        f"({last_error}). Check [BACKEND] logs and PostgreSQL connectivity."
    )


def shutdown(processes, threads, tree):
    for tag, process in reversed(processes):
        try:
            if os.name == "nt":
                if process.poll() is None:
                    process.terminate()
            else:
                os.killpg(process.pid, signal.SIGTERM)
        except ProcessLookupError:
            pass
        except OSError as error:
            print(f"[LAUNCHER] Could not terminate {tag}: {error}", file=sys.stderr)
    if processes:
        time.sleep(1)
    try:
        if tree is not None:
            tree.kill()
    finally:
        if tree is not None:
            tree.close()
    for tag, process in reversed(processes):
        try:
            if os.name != "nt":
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            elif process.poll() is None:
                process.kill()
            process.wait(timeout=5)
        except (OSError, subprocess.TimeoutExpired) as error:
            print(f"[LAUNCHER] Could not reap {tag}: {error}", file=sys.stderr)
    for thread in threads:
        thread.join(timeout=1)


def main():
    for output in (sys.stdout, sys.stderr):
        if hasattr(output, "reconfigure"):
            output.reconfigure(encoding="utf-8", errors="replace")
    stop = threading.Event()
    processes = []
    threads = []
    tree = None
    signal.signal(signal.SIGINT, lambda *_: stop.set())
    signal.signal(signal.SIGTERM, lambda *_: stop.set())
    try:
        backend_port = read_port("BACKEND_PORT", 8000)
        frontend_port = read_port("FRONTEND_PORT", 5173)
        if backend_port == frontend_port:
            raise ValueError("BACKEND_PORT and FRONTEND_PORT must be different.")
        for required in (BACKEND_PYTHON, BACKEND_DIR / "manage.py"):
            if not required.is_file():
                raise RuntimeError(f"Required file is missing: {required}. Restore it before starting.")
        if not (FRONTEND_DIR / "node_modules").is_dir():
            raise RuntimeError(f"Frontend dependencies are missing: {FRONTEND_DIR / 'node_modules'}.")
        npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
        if not npm or not shutil.which("node"):
            raise RuntimeError("Node.js and npm.cmd must be installed and available on PATH.")
        check_port(backend_port)
        check_port(frontend_port)
        if stop.is_set():
            return 130
        tree = ProcessTree()
        backend_env = os.environ.copy()
        backend_env.update(
            PYTHONUNBUFFERED="1", PYTHONIOENCODING="utf-8", PYTHONDONTWRITEBYTECODE="1",
            DJANGO_SETTINGS_MODULE="core.settings_demo",
            BACKEND_PORT=str(backend_port), FRONTEND_PORT=str(frontend_port),
        )
        (BACKEND_DIR / "storage").mkdir(exist_ok=True)
        for arguments in (("migrate", "--run-syncdb", "--noinput"), ("prepare_offline_demo",), ("seed_intellect_demo",)):
            subprocess.run(
                [str(BACKEND_PYTHON), "manage.py", *arguments],
                cwd=BACKEND_DIR, env=backend_env, check=True,
            )
        print(f"[LAUNCHER] Starting backend on http://localhost:{backend_port}", flush=True)
        backend = spawn(
            [str(BACKEND_PYTHON), "manage.py", "runserver", f"127.0.0.1:{backend_port}", "--noreload"],
            BACKEND_DIR, "BACKEND", backend_env, tree, processes, threads,
        )
        health_url = f"http://localhost:{backend_port}/api/health/"
        if not wait_for_backend(backend, health_url, stop):
            return 130
        spawn(
            [str(BACKEND_PYTHON), "manage.py", "proctor_retention_worker", "--interval", "30"],
            BACKEND_DIR, "RETENTION", backend_env, tree, processes, threads,
        )
        if stop.is_set():
            return 130
        frontend_env = os.environ.copy()
        frontend_env.update(
            VITE_API_URL=f"http://localhost:{backend_port}",
            VITE_WS_URL=f"ws://localhost:{backend_port}",
            VITE_DEMO_MODE="true",
        )
        print("[LAUNCHER] Building offline presentation...", flush=True)
        subprocess.run([npm, "run", "build"], cwd=FRONTEND_DIR, env=frontend_env, check=True)
        print(f"[LAUNCHER] Demo ready: http://localhost:{frontend_port}", flush=True)
        spawn(
            [npm, "run", "preview", "--", "--host", "127.0.0.1", "--port", str(frontend_port), "--strictPort"],
            FRONTEND_DIR, "FRONTEND", frontend_env, tree, processes, threads,
        )
        print("[LAUNCHER] Press Ctrl+C to stop both servers.", flush=True)
        while not stop.wait(0.25):
            for (tag, process), thread in zip(processes, threads):
                code = process.poll()
                if code is not None:
                    raise RuntimeError(f"{tag} exited unexpectedly (exit {code}); stopping both servers.")
                if not thread.is_alive():
                    raise RuntimeError(f"{tag} log stream closed unexpectedly; stopping both servers.")
        return 130
    except (OSError, RuntimeError, ValueError, subprocess.SubprocessError) as error:
        print(f"[LAUNCHER] ERROR: {error}", file=sys.stderr, flush=True)
        return 1
    finally:
        shutdown(processes, threads, tree)


if __name__ == "__main__":
    sys.exit(main())
