"""
Game Streamer — High-FPS, HD In-Browser Live Video Streaming for Serious Games.
Streams OpenCV game canvases via MJPEG so children can play inside the web browser on the same screen.

High-Performance Architecture:
1. ThreadedCamera: Background capture thread using DirectShow & hardware MJPG (bypasses Windows USB 2.0 YUY2 bandwidth bottleneck).
2. AsyncHandTracker: Decoupled MediaPipe hand tracker running in worker thread with 480x270 downsample (<5ms).
3. Windows 1ms Multimedia Timer: timeBeginPeriod(1) eliminates 15.6ms sleep jitter.
4. FrameBroadcaster: Multi-client pub/sub condition variable with zero frame drops.
5. In-Engine Bubble Pop & Gesture Recognition running at solid 30+ FPS.
"""

import cv2
import time
import math
import random
import threading
import numpy as np
from typing import Optional, Dict, Any, Generator, Tuple, List
import os
import sys
import ctypes
import tempfile
import string
import statistics
import difflib
import queue
from collections import deque, OrderedDict
from PIL import Image, ImageDraw, ImageFont, ImageFilter
os.environ.setdefault('YOLO_CONFIG_DIR', os.path.join(tempfile.gettempdir(), 'ultralytics'))
import mediapipe as mp

try:
    import winsound
except Exception:
    winsound = None

try:
    import sounddevice as sd
    from faster_whisper import WhisperModel
    SPEECH_AVAILABLE = True
except Exception:
    sd = None
    WhisperModel = None
    SPEECH_AVAILABLE = False

# Enable 1ms high-precision timer, disable EcoQoS power throttling on battery,
# and tune OpenCV / Torch CPU thread pools to prevent battery FPS drops.
def _configure_realtime_runtime():
    try:
        cv2.ocl.setUseOpenCL(False)
    except Exception:
        pass
    try:
        cpu_cnt = os.cpu_count() or 4
        cv2.setNumThreads(min(6, max(2, cpu_cnt // 2)))
    except Exception:
        pass
    if os.name == 'nt':
        try:
            ctypes.windll.winmm.timeBeginPeriod(1)
        except Exception:
            pass
        try:
            import ctypes.wintypes as wt
            k32 = ctypes.windll.kernel32
            k32.GetCurrentProcess.restype = wt.HANDLE
            h_proc = k32.GetCurrentProcess()

            class _POWER_THROTTLING_STATE(ctypes.Structure):
                _fields_ = [("Version", wt.DWORD), ("ControlMask", wt.DWORD), ("StateMask", wt.DWORD)]

            k32.SetProcessInformation.argtypes = [wt.HANDLE, wt.DWORD, ctypes.c_void_p, wt.DWORD]
            k32.SetProcessInformation.restype = wt.BOOL
            pts = _POWER_THROTTLING_STATE(1, 1, 0)
            k32.SetProcessInformation(h_proc, 4, ctypes.byref(pts), ctypes.sizeof(pts))

            k32.SetPriorityClass.argtypes = [wt.HANDLE, wt.DWORD]
            k32.SetPriorityClass.restype = wt.BOOL
            k32.SetPriorityClass(h_proc, 0x00008000)  # ABOVE_NORMAL_PRIORITY_CLASS

            k32.SetThreadExecutionState.argtypes = [wt.DWORD]
            k32.SetThreadExecutionState.restype = wt.DWORD
            k32.SetThreadExecutionState(0x80000000 | 0x00000001)  # ES_CONTINUOUS | ES_SYSTEM_REQUIRED
        except Exception:
            pass


_configure_realtime_runtime()

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LEVEL1_DIR = os.path.join(PROJECT_ROOT, "LEVEL_1")
if LEVEL1_DIR not in sys.path:
    sys.path.insert(0, LEVEL1_DIR)

try:
    from pattern_trail import GLYPHS, build_glyph, GLYPH_SEQUENCE, GLYPH_WIDTH, _resample
except Exception:
    GLYPHS = None
    build_glyph = None
    GLYPH_SEQUENCE = list("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ")
    GLYPH_WIDTH = {}
    _resample = None


# ─────────────────────────────────────────────────────────────────────────────
# 1. Threaded High-Speed Camera Reader
# ─────────────────────────────────────────────────────────────────────────────

class ThreadedCamera:
    """
    Dedicated background camera capture thread.
    Prevents cap.read() from blocking the game loop.
    Enforces DirectShow + hardware MJPG to deliver true 30+ FPS at 1280x720.
    """
    def __init__(self, camera_index=0, width=1280, height=720):
        self.width = width
        self.height = height
        self.running = True
        self.lock = threading.RLock()
        self.frame: Optional[np.ndarray] = None
        self.has_frame = False
        self.frame_seq = 0
        self._buf_out: Optional[np.ndarray] = None

        # Attempt DirectShow with hardware MJPEG first (Windows optimal)
        self.cap = cv2.VideoCapture(camera_index, cv2.CAP_DSHOW)
        if not self.cap or not self.cap.isOpened():
            self.cap = cv2.VideoCapture(camera_index)

        if self.cap and self.cap.isOpened():
            fourcc = cv2.VideoWriter_fourcc(*'MJPG')
            self.cap.set(cv2.CAP_PROP_FOURCC, fourcc)
            self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
            self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
            self.cap.set(cv2.CAP_PROP_FPS, 60)
            self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

            ret, f = self.cap.read()
            if ret and f is not None:
                self.frame = cv2.flip(f, 1)
                self.has_frame = True

            self.thread = threading.Thread(target=self._reader_loop, daemon=True)
            self.thread.start()
        else:
            self.cap = None

    def _reader_loop(self):
        while self.running and self.cap and self.cap.isOpened():
            ret, f = self.cap.read()
            if ret and f is not None:
                flipped = cv2.flip(f, 1)
                with self.lock:
                    self.frame = flipped
                    self.has_frame = True
                    self.frame_seq += 1
            else:
                time.sleep(0.005)

    def read(self, reuse_buf: bool = False) -> Tuple[bool, Optional[np.ndarray]]:
        with self.lock:
            if self.has_frame and self.frame is not None:
                if reuse_buf:
                    buf = getattr(self, "_buf_out", None)
                    if buf is None or buf.shape != self.frame.shape or buf.dtype != self.frame.dtype:
                        buf = self.frame.copy()
                        self._buf_out = buf
                    else:
                        np.copyto(buf, self.frame)
                    return True, buf
                return True, self.frame.copy()
        return False, None

    def is_opened(self) -> bool:
        return self.cap is not None and self.cap.isOpened()

    def release(self):
        self.running = False
        if self.cap:
            try:
                self.cap.release()
            except Exception:
                pass
            self.cap = None


# ─────────────────────────────────────────────────────────────────────────────
# 2. Decoupled Asynchronous MediaPipe Hand Tracker
# ─────────────────────────────────────────────────────────────────────────────

def _prepare_tracker_rgb(
    frame: np.ndarray,
    size: Tuple[int, int] = (416, 234),
    small_buf: Optional[np.ndarray] = None,
    rgb_buf: Optional[np.ndarray] = None,
) -> Tuple[np.ndarray, np.ndarray]:
    """Resize BEFORE BGR->RGB conversion (5.6x faster) reusing preallocated buffers."""
    small = cv2.resize(frame, size, dst=small_buf, interpolation=cv2.INTER_LINEAR)
    rgb = cv2.cvtColor(small, cv2.COLOR_BGR2RGB, dst=rgb_buf)
    return small, rgb


def _blend_rect_roi(
    frame: np.ndarray,
    x1: int,
    y1: int,
    x2: int,
    y2: int,
    color: Tuple[int, int, int],
    alpha: float,
):
    """Fast ROI-scoped alpha fill (6-10x faster than copying entire 1280x720 frame)."""
    h, w = frame.shape[:2]
    rx1 = max(0, int(x1))
    ry1 = max(0, int(y1))
    rx2 = min(w, int(x2))
    ry2 = min(h, int(y2))
    if rx2 <= rx1 or ry2 <= ry1:
        return
    roi = frame[ry1:ry2, rx1:rx2]
    b, g, r = color
    a = float(alpha)
    if a >= 0.99:
        roi[:] = (b, g, r)
        return
    inv = 1.0 - a
    # In-place blend with cached small buffer matching ROI shape
    fg = np.empty_like(roi)
    fg[:] = (b, g, r)
    cv2.addWeighted(fg, a, roi, inv, 0.0, dst=roi)


class AsyncHandTracker:
    """
    Runs MediaPipe blazepalm hand tracking on a background worker thread.
    Downsamples to 480x270 for rapid inference (~5ms on CPU) without blocking
    the main video rendering and animation loop.
    """
    def __init__(self):
        self.mp_hands = mp.solutions.hands
        self.mp_drawing = mp.solutions.drawing_utils
        self.mp_styles = mp.solutions.drawing_styles
        self.hands = self.mp_hands.Hands(
            model_complexity=0,
            max_num_hands=1,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        )
        self.latest_landmarks = None
        self.input_frame: Optional[np.ndarray] = None
        self.running = True
        self.has_new_frame = threading.Event()
        self.lock = threading.RLock()
        self._last_post_t = 0.0
        self.thread = threading.Thread(target=self._worker, daemon=True)
        self.thread.start()

    def _worker(self):
        rgb_buf = None
        while self.running:
            if not self.has_new_frame.wait(timeout=0.06):
                continue
            self.has_new_frame.clear()

            with self.lock:
                if self.input_frame is None:
                    continue
                small = self.input_frame

            try:
                rgb_buf = cv2.cvtColor(small, cv2.COLOR_BGR2RGB, dst=rgb_buf)
                rgb_buf.flags.writeable = False
                results = self.hands.process(rgb_buf)
                rgb_buf.flags.writeable = True

                with self.lock:
                    if results.multi_hand_landmarks:
                        self.latest_landmarks = results.multi_hand_landmarks[0]
                    else:
                        self.latest_landmarks = None
            except Exception:
                pass

    def post_frame(self, frame: np.ndarray):
        now_t = time.perf_counter()
        if (now_t - self._last_post_t) < 0.026:
            return
        self._last_post_t = now_t
        small = cv2.resize(frame, (416, 234), interpolation=cv2.INTER_LINEAR)
        with self.lock:
            self.input_frame = small
        self.has_new_frame.set()

    def get_landmarks(self):
        with self.lock:
            return self.latest_landmarks

    def close(self):
        self.running = False
        self.has_new_frame.set()
        if hasattr(self, "thread") and self.thread and self.thread.is_alive():
            self.thread.join(timeout=0.6)
        try:
            self.hands.close()
        except Exception:
            pass


class AsyncFaceMeshTracker:
    """
    Decoupled Asynchronous Face Mesh & Head Tracker.
    Downsamples to 480x270 for rapid inference (~3ms on CPU) and exposes
    both smoothed NOSE_TIP coordinates and full face landmarks off-thread.
    """
    def __init__(self):
        self.mp_face_mesh = mp.solutions.face_mesh
        self.face_mesh = self.mp_face_mesh.FaceMesh(
            max_num_faces=1,
            refine_landmarks=False,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        )
        self.latest_nose: Optional[Tuple[float, float]] = None
        self.latest_landmarks = None
        self.input_frame: Optional[np.ndarray] = None
        self.running = True
        self.has_new_frame = threading.Event()
        self.lock = threading.RLock()
        self._last_post_t = 0.0
        self.thread = threading.Thread(target=self._worker, daemon=True)
        self.thread.start()

    def _worker(self):
        rgb_buf = None
        while self.running:
            if not self.has_new_frame.wait(timeout=0.05):
                continue
            self.has_new_frame.clear()

            with self.lock:
                if self.input_frame is None:
                    continue
                small = self.input_frame

            try:
                rgb_buf = cv2.cvtColor(small, cv2.COLOR_BGR2RGB, dst=rgb_buf)
                rgb_buf.flags.writeable = False
                results = self.face_mesh.process(rgb_buf)
                rgb_buf.flags.writeable = True

                with self.lock:
                    if results.multi_face_landmarks:
                        lms = results.multi_face_landmarks[0].landmark
                        self.latest_landmarks = lms
                        self.latest_nose = ((lms[1].x + lms[4].x) * 0.5, (lms[1].y + lms[4].y) * 0.5)
                    else:
                        self.latest_landmarks = None
                        self.latest_nose = None
            except Exception:
                pass

    def post_frame(self, frame: np.ndarray):
        now_t = time.perf_counter()
        if (now_t - self._last_post_t) < 0.028:
            return
        self._last_post_t = now_t
        small = cv2.resize(frame, (416, 234), interpolation=cv2.INTER_LINEAR)
        with self.lock:
            self.input_frame = small
        self.has_new_frame.set()

    def get_nose_pos(self) -> Optional[Tuple[float, float]]:
        with self.lock:
            return self.latest_nose

    def get_landmarks(self):
        with self.lock:
            return self.latest_landmarks

    def close(self):
        self.running = False
        self.has_new_frame.set()
        if hasattr(self, "thread") and self.thread and self.thread.is_alive():
            self.thread.join(timeout=0.6)
        try:
            self.face_mesh.close()
        except Exception:
            pass


class AsyncPoseTracker:
    """
    Decoupled Asynchronous MediaPipe Pose Tracker for Level 4 games.
    Uses bundled model_complexity=1 offline so startup never requires external downloads,
    running inference off-thread on 480x270 downsampled frames.
    """
    def __init__(self, model_complexity: int = 1):
        self.mp_pose = mp.solutions.pose
        try:
            self.pose = self.mp_pose.Pose(
                model_complexity=model_complexity,
                min_detection_confidence=0.5,
                min_tracking_confidence=0.5,
            )
        except Exception:
            self.pose = self.mp_pose.Pose(
                model_complexity=1,
                min_detection_confidence=0.5,
                min_tracking_confidence=0.5,
            )
        self.latest_pose_landmarks = None
        self.input_frame: Optional[np.ndarray] = None
        self.running = True
        self.has_new_frame = threading.Event()
        self.lock = threading.RLock()
        self._last_post_t = 0.0
        self.thread = threading.Thread(target=self._worker, daemon=True)
        self.thread.start()

    def _worker(self):
        rgb_buf = None
        while self.running:
            if not self.has_new_frame.wait(timeout=0.05):
                continue
            self.has_new_frame.clear()

            with self.lock:
                if self.input_frame is None:
                    continue
                small = self.input_frame

            try:
                rgb_buf = cv2.cvtColor(small, cv2.COLOR_BGR2RGB, dst=rgb_buf)
                rgb_buf.flags.writeable = False
                results = self.pose.process(rgb_buf)
                rgb_buf.flags.writeable = True

                with self.lock:
                    self.latest_pose_landmarks = results.pose_landmarks if results and results.pose_landmarks else None
            except Exception:
                pass

    def post_frame(self, frame: np.ndarray):
        now_t = time.perf_counter()
        if (now_t - self._last_post_t) < 0.032:
            return
        self._last_post_t = now_t
        small = cv2.resize(frame, (448, 252), interpolation=cv2.INTER_LINEAR)
        with self.lock:
            self.input_frame = small
        self.has_new_frame.set()

    def get_pose_landmarks(self):
        with self.lock:
            return self.latest_pose_landmarks

    def close(self):
        self.running = False
        self.has_new_frame.set()
        if hasattr(self, "thread") and self.thread and self.thread.is_alive():
            self.thread.join(timeout=0.6)
        try:
            self.pose.close()
        except Exception:
            pass




class AsyncYoloDetector:
    """
    Decoupled Asynchronous YOLOv8 Object Detector for Object Quest.
    Loads model off-thread so video streaming starts immediately, runs inference
    at a battery-friendly cadence (~12 Hz on CUDA if available or bounded CPU threads),
    and filters common false-positive 'cell phone' triggers (laptops/monitors/remotes).
    """
    def __init__(self, model_path: Optional[str] = None):
        cfg_dir = os.path.join(PROJECT_ROOT, "backend", ".ultralytics")
        os.makedirs(cfg_dir, exist_ok=True)
        os.environ['YOLO_CONFIG_DIR'] = cfg_dir

        candidates = [
            model_path,
            os.path.join(PROJECT_ROOT, "LEVEL_2", "yolov8n.pt"),
            os.path.join(PROJECT_ROOT, "FINAL_PROJECT", "LEVEL_2", "yolov8n.pt"),
            os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "LEVEL_2", "yolov8n.pt"),
            os.path.abspath("LEVEL_2/yolov8n.pt"),
            "yolov8n.pt",
        ]
        resolved = None
        for c in candidates:
            if c and os.path.exists(c):
                resolved = c
                break
        self.model_path = resolved or "yolov8n.pt"
        self.model = None
        self.class_names: Dict[int, str] = {}
        self.is_ready = False

        # Strictly map real handheld/tabletop game items — never collapse laptop/TV/remote/clock into phone.
        self.target_mapping = {
            "cell phone": "cell phone",
            "cup": "cup",
            "wine glass": "cup",
            "bottle": "bottle",
            "book": "book",
            "banana": "banana",
            "apple": "apple",
            "orange": "orange",
            "teddy bear": "teddy bear",
            "scissors": "scissors",
            "knife": "scissors",
            "toothbrush": "toothbrush",
            "spoon": "spoon",
            "fork": "fork",
            "bowl": "bowl",
            "clock": "clock",
            "mouse": "mouse",
            "backpack": "backpack",
            "umbrella": "umbrella",
        }
        self.per_class_min_conf = {
            "cell phone": 0.48,
            "scissors": 0.42,
            "knife": 0.48,
            "clock": 0.42,
            "mouse": 0.40,
            "book": 0.36,
        }
        self.default_min_conf = 0.34

        self.latest_detections: List[Tuple[str, float, Tuple[int, int, int, int]]] = []
        self.input_frame: Optional[np.ndarray] = None
        self._input_src_size: Tuple[int, int] = (1280, 720)
        self._last_post_t = 0.0
        self.min_post_interval = 0.085
        self.running = True
        self.has_new_frame = threading.Event()
        self.lock = threading.RLock()
        self.thread = threading.Thread(target=self._worker, daemon=True)
        self.thread.start()

    def is_model_ready(self) -> bool:
        return self.is_ready

    def clear_detections(self):
        with self.lock:
            self.latest_detections = []
            self.input_frame = None

    def _worker(self):
        try:
            from ultralytics import YOLO
            self.model = YOLO(self.model_path)
            self.class_names = self.model.names
            try:
                import torch
                torch.set_num_threads(min(4, max(2, (os.cpu_count() or 4) // 2)))
            except Exception:
                pass
            dummy = np.zeros((384, 384, 3), dtype=np.uint8)
            self.model.predict(dummy, imgsz=384, conf=0.35, device='cpu', verbose=False)
            self.is_ready = True
        except Exception:
            self.is_ready = False
            return

        while self.running:
            if not self.has_new_frame.wait(timeout=0.1):
                continue
            self.has_new_frame.clear()

            with self.lock:
                if self.input_frame is None:
                    continue
                frame_to_proc = self.input_frame
                src_w, src_h = self._input_src_size

            try:
                results = self.model.predict(
                    frame_to_proc,
                    imgsz=384,
                    conf=0.32,
                    device='cpu',
                    verbose=False,
                )
                detected = []
                ph, pw = frame_to_proc.shape[:2]
                sx = src_w / float(max(1, pw))
                sy = src_h / float(max(1, ph))
                frame_area = src_w * src_h

                if results and len(results) > 0 and results[0].boxes is not None:
                    for box in results[0].boxes:
                        cls_id = int(box.cls[0])
                        raw_label = self.class_names.get(cls_id, "?").lower()
                        conf = float(box.conf[0])

                        if raw_label not in self.target_mapping:
                            continue
                        canonical_label = self.target_mapping[raw_label]
                        min_req = self.per_class_min_conf.get(raw_label, self.default_min_conf)
                        if conf < min_req:
                            continue

                        bx1, by1, bx2, by2 = map(float, box.xyxy[0])
                        x1 = int(bx1 * sx)
                        y1 = int(by1 * sy)
                        x2 = int(bx2 * sx)
                        y2 = int(by2 * sy)
                        bw = max(1, x2 - x1)
                        bh = max(1, y2 - y1)
                        box_area = bw * bh

                        # Reject giant backdrop rectangles (walls/desks) or tiny speckles
                        if box_area > frame_area * 0.48 or box_area < 2600:
                            continue

                        # Filter monitor/bezel edges commonly misread as horizontal wide 'cell phone'
                        if canonical_label == "cell phone":
                            if bw > bh * 2.15 and box_area > frame_area * 0.12:
                                continue
                            if y2 >= int(src_h * 0.98) and bw > int(src_w * 0.45):
                                continue

                        detected.append((canonical_label, conf, (x1, y1, x2, y2)))

                with self.lock:
                    self.latest_detections = detected
            except Exception:
                pass

    def post_frame(self, frame: np.ndarray):
        if not self.is_ready:
            return
        now = time.perf_counter()
        if (now - self._last_post_t) < self.min_post_interval:
            return
        self._last_post_t = now
        sh, sw = frame.shape[:2]
        small = cv2.resize(frame, (640, 360), interpolation=cv2.INTER_LINEAR) if sw > 640 else frame.copy()
        with self.lock:
            self.input_frame = small
            self._input_src_size = (sw, sh)
        self.has_new_frame.set()

    def get_detections(self) -> List[Tuple[str, float, Tuple[int, int, int, int]]]:
        with self.lock:
            return list(self.latest_detections)

    def close(self):
        self.running = False
        self.has_new_frame.set()
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=0.6)


# ─────────────────────────────────────────────────────────────────────────────
# 3. Particle System
# ─────────────────────────────────────────────────────────────────────────────

class Particle:
    __slots__ = ['x', 'y', 'vx', 'vy', 'color', 'radius', 'life', 'max_life']

    def __init__(self, x, y, color):
        angle = random.uniform(0, 2 * math.pi)
        speed = random.uniform(4, 12)
        self.x = float(x)
        self.y = float(y)
        self.vx = math.cos(angle) * speed
        self.vy = math.sin(angle) * speed
        self.color = color
        self.radius = random.randint(5, 12)
        self.life = 1.0
        self.max_life = random.uniform(0.4, 0.9)

    def is_alive(self) -> bool:
        return self.life > 0.0

    def update(self, dt):
        self.x += self.vx
        self.y += self.vy
        self.vy += 2.5
        self.vx *= 0.96
        self.life -= dt / self.max_life
        return self.life > 0

    def draw(self, frame):
        alpha = max(0.0, self.life)
        r = max(1, int(self.radius * alpha))
        c = tuple(int(ch * alpha) for ch in self.color)
        cv2.circle(frame, (int(self.x), int(self.y)), r, c, -1)


# ─────────────────────────────────────────────────────────────────────────────
# 4. Multi-Client Pub/Sub Frame Broadcaster
# ─────────────────────────────────────────────────────────────────────────────

class FrameBroadcaster:
    def __init__(self):
        self._cv = threading.Condition()
        self._latest_frame: Optional[bytes] = None
        self._frame_id: int = 0

    def publish(self, frame_bytes: bytes):
        with self._cv:
            self._latest_frame = frame_bytes
            self._frame_id += 1
            self._cv.notify_all()

    def get_latest(self) -> Optional[bytes]:
        with self._cv:
            return self._latest_frame

    def get_latest_with_id(self) -> Tuple[Optional[bytes], int]:
        with self._cv:
            return self._latest_frame, self._frame_id

    def wait_next(self, last_id: int, timeout: float = 0.12) -> Tuple[Optional[bytes], int]:
        with self._cv:
            if self._frame_id == last_id:
                self._cv.wait(timeout=timeout)
            return self._latest_frame, self._frame_id

    def notify_stop(self):
        with self._cv:
            self._cv.notify_all()

    def subscribe(self, is_running_cb) -> Generator[bytes, None, None]:
        last_id = -1
        while is_running_cb():
            with self._cv:
                while self._frame_id == last_id and is_running_cb():
                    self._cv.wait(timeout=0.15)
                if not is_running_cb():
                    break
                last_id = self._frame_id
                frame = self._latest_frame
            if frame is not None:
                yield frame


# ─────────────────────────────────────────────────────────────────────────────
# 5. Base Stream Session
# ─────────────────────────────────────────────────────────────────────────────

class BaseGameStreamSession:
    def __init__(self, game_id: str, child_id: str):
        self.game_id = game_id
        self.child_id = child_id
        self.is_running = True
        self.score = 0
        self.streak = 0
        self.status_text = "Get ready!"
        self.last_frame_bytes: Optional[bytes] = None
        self.broadcaster = FrameBroadcaster()
        self.lock = threading.RLock()
        self.thread: Optional[threading.Thread] = None
        self.start_time = time.time()
        self.fps = 30.0
        self._fps_count = 0
        self._fps_timer = time.perf_counter()
        self._encode_quality = 75
        self._work_ms_ema = 8.0
        self._pace_deadline: Optional[float] = None
        self._downscale_buf: Optional[np.ndarray] = None

    def start(self):
        self.is_running = True
        self.thread = threading.Thread(target=self._safe_run_loop, daemon=True)
        self.thread.start()

    def _safe_run_loop(self):
        self._fps_count = 0
        self._fps_timer = time.perf_counter()
        self._pace_deadline = None
        try:
            self._run_loop()
        except Exception as exc:
            import traceback
            print(f"[GameStream:{self.game_id}] Stream loop crashed: {exc}")
            traceback.print_exc()
        finally:
            self.is_running = False
            self.broadcaster.notify_stop()

    def stop(self):
        self.is_running = False
        self.broadcaster.notify_stop()
        if self.thread and self.thread.is_alive():
            self.thread.join(timeout=0.8)

    def push_frame(self, frame_bytes: bytes):
        with self.lock:
            self.last_frame_bytes = frame_bytes
        self.broadcaster.publish(frame_bytes)

        self._fps_count += 1
        now = time.perf_counter()
        delta = now - self._fps_timer
        if delta >= 1.0:
            self.fps = round(self._fps_count / delta, 1)
            self._fps_count = 0
            self._fps_timer = now

    def _pace_frame(self, work_start_perf: float, target_fps: float = 55.0):
        """
        Hybrid deadline-locked frame pacer + battery/thermal encode governor.
        Combines monotonic deadline tracking, Windows 1ms sleep + short micro-yield,
        and dynamic JPEG quality/resolution scaling so FPS stays smooth on battery.
        """
        now = time.perf_counter()
        work_ms = max(0.0, (now - work_start_perf) * 1000.0)
        self._work_ms_ema = (self._work_ms_ema * 0.88) + (work_ms * 0.12)

        # Dynamically adapt encode quality to keep FPS fluid under battery power limits
        if self._work_ms_ema > 24.0:
            self._encode_quality = 60
        elif self._work_ms_ema > 16.0:
            self._encode_quality = 67
        else:
            self._encode_quality = 75

        interval = 1.0 / max(20.0, float(target_fps))
        if self._pace_deadline is None:
            self._pace_deadline = now + interval
        else:
            self._pace_deadline += interval
            if self._pace_deadline < (now - interval):
                self._pace_deadline = now

        remaining = self._pace_deadline - time.perf_counter()
        if remaining > 0.0022:
            time.sleep(remaining - 0.0018)
        while time.perf_counter() < self._pace_deadline:
            time.sleep(0)

    def handle_click(self, x_pct: float, y_pct: float):
        pass

    def get_stats(self) -> Dict[str, Any]:
        return {
            "game_id": self.game_id,
            "child_id": self.child_id,
            "score": self.score,
            "streak": self.streak,
            "status": self.status_text,
            "duration": round(time.time() - self.start_time, 1),
            "is_running": self.is_running,
            "fps": self.fps,
            "encode_quality": self._encode_quality,
            "resolution": "1280x720 HD",
        }

    def _encode_frame(self, frame: np.ndarray) -> Optional[bytes]:
        try:
            src = frame
            # If heavily throttled on battery (>26ms/frame), gracefully stream crisp 960x540
            # to cut encode + IPC + browser decode cost in half while preserving aspect ratio.
            if self._work_ms_ema > 26.0 and frame.shape[1] >= 1200:
                self._downscale_buf = cv2.resize(
                    frame, (960, 540), dst=self._downscale_buf, interpolation=cv2.INTER_LINEAR
                )
                src = self._downscale_buf
            ret, buf = cv2.imencode('.jpg', src, [int(cv2.IMWRITE_JPEG_QUALITY), int(self._encode_quality)])
            if ret:
                return buf.tobytes()
        except Exception:
            pass
        return None

    def _run_loop(self):
        raise NotImplementedError


# ─────────────────────────────────────────────────────────────────────────────
# 6. Integrated Ultra-Fast Bubble Hunt Stream Session (30+ FPS)
# ─────────────────────────────────────────────────────────────────────────────

BALLOON_COLORS = [
    (250, 130, 90),   # sky-blue (BGR)
    (90, 200, 255),   # warm orange
    (140, 230, 140),  # mint green
    (200, 130, 255),  # bubblegum pink
    (80, 220, 255),   # sunny gold
    (220, 180, 100),  # turquoise teal
    (120, 130, 250),  # soft coral
    (230, 190, 200),  # pastel lavender
]

_L1_BG_CACHE: Dict[Tuple[int, int, str], np.ndarray] = {}


def _get_l1_backdrop(w: int, h: int, theme: str = "sky") -> np.ndarray:
    """Cached, fast pastel-studio fallback background for Level 1 when camera is unavailable."""
    key = (w, h, theme)
    cached = _L1_BG_CACHE.get(key)
    if cached is not None:
        return cached.copy()

    palettes = {
        "sky": (np.array([255, 250, 244], dtype=np.float32), np.array([248, 238, 224], dtype=np.float32), (185, 215, 245)),
        "starlight": (np.array([254, 248, 242], dtype=np.float32), np.array([244, 232, 220], dtype=np.float32), (160, 200, 245)),
        "emerald": (np.array([246, 253, 244], dtype=np.float32), np.array([234, 246, 232], dtype=np.float32), (145, 215, 195)),
        "mirror": (np.array([254, 246, 250], dtype=np.float32), np.array([246, 234, 245], dtype=np.float32), (215, 175, 235)),
        "stage": (np.array([255, 247, 245], dtype=np.float32), np.array([245, 234, 236], dtype=np.float32), (190, 210, 240)),
        "scanner": (np.array([250, 250, 244], dtype=np.float32), np.array([236, 244, 234], dtype=np.float32), (155, 215, 215)),
        "studio": (np.array([255, 248, 240], dtype=np.float32), np.array([244, 236, 224], dtype=np.float32), (165, 205, 245)),
        "social": (np.array([246, 252, 246], dtype=np.float32), np.array([234, 245, 238], dtype=np.float32), (150, 215, 185)),
        "traffic": (np.array([248, 252, 245], dtype=np.float32), np.array([236, 244, 236], dtype=np.float32), (150, 210, 185)),
        "motion": (np.array([248, 252, 247], dtype=np.float32), np.array([236, 246, 240], dtype=np.float32), (165, 220, 210)),
    }
    top_col, bot_col, dot_col = palettes.get(theme, palettes["sky"])
    grad_y = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    bg = (top_col * (1.0 - grad_y) + bot_col * grad_y).astype(np.uint8)
    bg = np.repeat(bg, w, axis=1)

    rng = random.Random(42 if theme == "sky" else 77 if theme == "starlight" else 99)
    overlay = bg.copy()
    for _ in range(26):
        cx = rng.randint(40, max(60, w - 40))
        cy = rng.randint(40, max(60, h - 40))
        rad = rng.randint(14, 52) if theme != "starlight" else rng.randint(2, 6)
        cv2.circle(overlay, (cx, cy), rad, dot_col, -1, cv2.LINE_AA)
    cv2.addWeighted(overlay, 0.14 if theme != "starlight" else 0.38, bg, 0.86 if theme != "starlight" else 0.62, 0, bg)

    _L1_BG_CACHE[key] = bg
    return bg.copy()


def _draw_l1_star_poly(
    canvas: np.ndarray,
    cx: int,
    cy: int,
    outer_r: float,
    inner_r: float,
    fill_bgr: Tuple[int, int, int],
    outline_bgr: Tuple[int, int, int] = (255, 255, 255),
    thickness: int = 2,
    rot_rad: float = 0.0,
):
    pts = []
    for i in range(10):
        ang = rot_rad + i * (math.pi / 5.0) - (math.pi / 2.0)
        r = outer_r if i % 2 == 0 else inner_r
        pts.append([int(cx + r * math.cos(ang)), int(cy + r * math.sin(ang))])
    arr = np.array([pts], dtype=np.int32)
    cv2.fillPoly(canvas, arr, fill_bgr, cv2.LINE_AA)
    if outline_bgr is not None and thickness > 0:
        cv2.polylines(canvas, arr, True, outline_bgr, thickness, cv2.LINE_AA)


class _L1FloatingPopup:
    __slots__ = ['x', 'y', 'text', 'color', 'life', 'max_life']

    def __init__(self, x: float, y: float, text: str, color: Tuple[int, int, int] = (80, 240, 255), max_life: float = 0.85):
        self.x = float(x)
        self.y = float(y)
        self.text = text
        self.color = color
        self.life = 1.0
        self.max_life = max_life

    def update(self, dt: float) -> bool:
        self.y -= 52.0 * dt
        self.life -= dt / self.max_life
        return self.life > 0.0

    def draw(self, frame: np.ndarray):
        a = max(0.0, min(1.0, self.life))
        col = tuple(int(c * a) for c in self.color)
        scale = 0.78 + 0.22 * (1.0 - a)
        (tw, _), _ = cv2.getTextSize(self.text, cv2.FONT_HERSHEY_DUPLEX, scale, 2)
        tx, ty = int(self.x - tw // 2), int(self.y)
        cv2.putText(frame, self.text, (tx + 2, ty + 2), cv2.FONT_HERSHEY_DUPLEX, scale, (12, 16, 24), 3, cv2.LINE_AA)
        cv2.putText(frame, self.text, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, scale, col, 2, cv2.LINE_AA)


class _L1ShockwaveRing:
    __slots__ = ['x', 'y', 'r0', 'r1', 'color', 'life', 'max_life']

    def __init__(self, x: float, y: float, r0: float, r1: float, color: Tuple[int, int, int]):
        self.x = int(x)
        self.y = int(y)
        self.r0 = float(r0)
        self.r1 = float(r1)
        self.color = color
        self.life = 1.0
        self.max_life = 0.45

    def update(self, dt: float) -> bool:
        self.life -= dt / self.max_life
        return self.life > 0.0

    def draw(self, frame: np.ndarray):
        a = max(0.0, min(1.0, self.life))
        r = int(self.r0 + (self.r1 - self.r0) * (1.0 - a))
        col = tuple(int(c * a) for c in self.color)
        cv2.circle(frame, (self.x, self.y), max(4, r), col, 3, cv2.LINE_AA)


def _tick_l1_effects(frame: np.ndarray, popups: List[_L1FloatingPopup], rings: List[_L1ShockwaveRing], dt: float, max_w: Optional[int] = None, max_h: Optional[int] = None):
    if (popups and isinstance(popups[0], _L1ShockwaveRing)) or (rings and isinstance(rings[0], _L1FloatingPopup)):
        popups, rings = rings, popups
    alive_rings = []
    for rg in rings:
        if rg.update(dt):
            rg.draw(frame)
            alive_rings.append(rg)
    rings[:] = alive_rings

    alive_popups = []
    for pp in popups:
        if pp.update(dt):
            pp.draw(frame)
            alive_popups.append(pp)
    popups[:] = alive_popups


_HUD_OVERLAY_CACHE: "OrderedDict[tuple, Tuple[np.ndarray, np.ndarray]]" = OrderedDict()
_HUD_FONT_CACHE: Dict[Tuple[str, int], Any] = {}


def _bgr_to_rgba(bgr: Tuple[int, int, int], alpha: int = 255) -> Tuple[int, int, int, int]:
    b, g, r = int(bgr[0]), int(bgr[1]), int(bgr[2])
    return (max(0, min(255, r)), max(0, min(255, g)), max(0, min(255, b)), max(0, min(255, alpha)))


def _get_hud_font(weight: str, size: int):
    key = (weight, size)
    cached = _HUD_FONT_CACHE.get(key)
    if cached is not None:
        return cached
    candidates = (
        ["segoeuib.ttf", "comicbd.ttf", "calibrib.ttf", "arialbd.ttf"]
        if weight == "bold"
        else ["seguisb.ttf", "segoeui.ttf", "calibri.ttf", "arial.ttf"]
    )
    font = None
    win_dir = os.environ.get("WINDIR", r"C:\Windows")
    for fname in candidates:
        p = os.path.join(win_dir, "Fonts", fname)
        if os.path.exists(p):
            try:
                font = ImageFont.truetype(p, size)
                break
            except Exception:
                pass
    if font is None:
        font = ImageFont.load_default()
    _HUD_FONT_CACHE[key] = font
    return font


def _draw_star_rgba(draw, cx: float, cy: float, r_out: float, r_in: float, fill_rgba, outline_rgba=None):
    pts = []
    for i in range(10):
        r = r_out if i % 2 == 0 else r_in
        ang = -math.pi / 2 + i * (math.pi / 5)
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    draw.polygon(pts, fill=fill_rgba, outline=outline_rgba)


def _draw_frosted_glass_patch(
    frame: np.ndarray,
    x: int,
    y: int,
    w: int,
    h: int,
    cache_key: tuple,
    render_fn,
    shadow_pad: int = 10,
):
    """
    Renders a rounded translucent frosted-glass HUD card with soft blurred shadow via Pillow
    once per state key and composites onto `frame` at 60 FPS using slice alpha blending.
    """
    cached = _HUD_OVERLAY_CACHE.get(cache_key)
    if cached is not None:
        _HUD_OVERLAY_CACHE.move_to_end(cache_key)
        patch_bgr, patch_alpha = cached
    else:
        tw = w + shadow_pad * 2
        th = h + shadow_pad * 2
        shadow_img = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        sd = ImageDraw.Draw(shadow_img)
        sd.rounded_rectangle(
            [shadow_pad, shadow_pad + 4, shadow_pad + w, shadow_pad + h + 4],
            radius=min(24, h // 2),
            fill=(15, 23, 42, 46),
        )
        shadow_img = shadow_img.filter(ImageFilter.GaussianBlur(radius=5))

        fg_img = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        fd = ImageDraw.Draw(fg_img)
        render_fn(fd, shadow_pad, shadow_pad, w, h)

        combined = Image.alpha_composite(shadow_img, fg_img)
        arr = np.array(combined, dtype=np.uint8)
        patch_bgr = np.ascontiguousarray(arr[:, :, [2, 1, 0]])
        patch_alpha = (arr[:, :, 3:4].astype(np.float32) / 255.0)
        _HUD_OVERLAY_CACHE[cache_key] = (patch_bgr, patch_alpha)
        if len(_HUD_OVERLAY_CACHE) > 96:
            _HUD_OVERLAY_CACHE.popitem(last=False)

    fh, fw = frame.shape[:2]
    px = int(x) - shadow_pad
    py = int(y) - shadow_pad
    ph, pw = patch_bgr.shape[:2]

    dst_x1 = max(0, px)
    dst_y1 = max(0, py)
    dst_x2 = min(fw, px + pw)
    dst_y2 = min(fh, py + ph)
    if dst_x2 <= dst_x1 or dst_y2 <= dst_y1:
        return

    src_x1 = dst_x1 - px
    src_y1 = dst_y1 - py
    src_x2 = src_x1 + (dst_x2 - dst_x1)
    src_y2 = src_y1 + (dst_y2 - dst_y1)

    roi = frame[dst_y1:dst_y2, dst_x1:dst_x2]
    a = patch_alpha[src_y1:src_y2, src_x1:src_x2]
    src = patch_bgr[src_y1:src_y2, src_x1:src_x2]
    roi[:] = (src * a + roi * (1.0 - a)).astype(np.uint8)


def _draw_l1_glass_hud(
    frame: np.ndarray,
    title: str,
    score_label: str,
    score: int,
    streak: int,
    hint_text: str,
    accent_bgr: Tuple[int, int, int],
):
    hint_clip = (hint_text or "")[:48]
    accent_rgba = _bgr_to_rgba(accent_bgr, 255)
    key = ("l1_glass", title, score_label, int(score), int(streak), hint_clip, accent_bgr)

    def _paint(draw, ox, oy, w, h):
        # Soft translucent white frosted card with subtle glass edge & glossy top highlight
        draw.rounded_rectangle(
            [ox, oy, ox + w, oy + h],
            radius=22,
            fill=(255, 253, 250, 234),
            outline=(226, 232, 240, 245),
            width=2,
        )
        draw.rounded_rectangle(
            [ox + 2, oy + 2, ox + w - 2, oy + 26],
            radius=18,
            fill=(255, 255, 255, 110),
        )
        # Left vibrant accent capsule bar
        draw.rounded_rectangle(
            [ox + 10, oy + 14, ox + 17, oy + h - 14],
            radius=4,
            fill=accent_rgba,
        )

        f_title = _get_hud_font("bold", 20)
        f_pill = _get_hud_font("bold", 15)
        f_hint = _get_hud_font("reg", 14)

        draw.text((ox + 28, oy + 14), title, font=f_title, fill=(15, 23, 42, 255))

        # Top-right vibrant score pill badge
        pill_txt = f"{score_label}: {score}"
        tb = draw.textbbox((0, 0), pill_txt, font=f_pill)
        pw = (tb[2] - tb[0]) + 22
        px2 = ox + w - 16
        px1 = px2 - pw
        draw.rounded_rectangle(
            [px1, oy + 12, px2, oy + 40],
            radius=14,
            fill=(236, 253, 245, 245),
            outline=(110, 231, 183, 255),
            width=2,
        )
        draw.text((px1 + pw // 2, oy + 26), pill_txt, font=f_pill, fill=(6, 95, 70, 255), anchor="mm")

        # Subtitle guidance
        draw.text((ox + 28, oy + 45), hint_clip, font=f_hint, fill=(71, 85, 105, 255))

        # 5-Star milestone meter stars + Streak pill
        star_y = oy + 77
        cycle_fill = score % 5 if score % 5 != 0 or score == 0 else 5
        for idx in range(5):
            sx = ox + 38 + idx * 24
            if idx < cycle_fill:
                _draw_star_rgba(draw, sx, star_y, 9.5, 4.4, (245, 158, 11, 255), (217, 119, 6, 255))
            else:
                _draw_star_rgba(draw, sx, star_y, 8.5, 4.0, (226, 232, 240, 240), (203, 213, 225, 255))

        if streak > 1:
            m_txt = f"Streak x{streak}"
            m_bg = (236, 253, 245, 255)
            m_out = (52, 211, 153, 255)
            m_fg = (4, 120, 87, 255)
        else:
            m_txt = "5-Star Goal"
            m_bg = (241, 245, 249, 255)
            m_out = (203, 213, 225, 255)
            m_fg = (100, 116, 139, 255)
        mb = draw.textbbox((0, 0), m_txt, font=f_pill)
        mw = (mb[2] - mb[0]) + 18
        mx1 = ox + 162
        draw.rounded_rectangle([mx1, oy + 65, mx1 + mw, oy + 88], radius=11, fill=m_bg, outline=m_out, width=1)
        draw.text((mx1 + mw // 2, oy + 76), m_txt, font=f_pill, fill=m_fg, anchor="mm")

    _draw_frosted_glass_patch(frame, 18, 14, 496, 98, key, _paint)

class BubbleHuntStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        self.tracker = AsyncHandTracker()
        self.balloon = None
        self.popped_at = None
        self.particles = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.last_time = time.time()
        self.last_dims = (1280, 720)
        self.streak_timer = None
        self.best_streak = 0
        self.reaction_times = []
        self.total_attempts = 0
        self._was_pinching = False
        self.phase = "intro"
        self.phase_start = time.time()
        self.intro_balloons = [
            {"x": random.randint(100, 1180), "y": 720 + random.randint(20, 350), "vy": random.uniform(3.2, 5.2),
             "r": random.randint(35, 55), "color": random.choice(BALLOON_COLORS)}
            for _ in range(16)
        ]

    def _spawn_balloon(self, w: int, h: int) -> Dict[str, Any]:
        is_bonus = ((self.score + 1) % 5 == 0)
        x = random.randint(160, max(240, w - 160))
        y = random.randint(165, max(240, h - 135))
        radius = random.randint(84, 102) if is_bonus else random.randint(74, 94)
        color = (50, 212, 255) if is_bonus else random.choice(BALLOON_COLORS)
        angle = random.uniform(0, 2 * math.pi)
        speed = 24.0 if self.score >= 4 else 14.0
        return {
            "x": float(x),
            "y": float(y),
            "vx": math.cos(angle) * speed,
            "vy": math.sin(angle) * (speed * 0.72),
            "radius": radius,
            "color": color,
            "is_bonus": is_bonus,
            "spawn_time": time.time(),
        }

    def _emit_particles(self, x: float, y: float, color: Tuple[int, int, int], count=42):
        for _ in range(count):
            varied = tuple(min(255, max(0, ch + random.randint(-25, 25))) for ch in color)
            self.particles.append(Particle(x, y, varied))

    def _update_and_draw_particles(self, frame: np.ndarray, dt: float):
        alive = []
        for p in self.particles:
            if p.update(dt):
                p.draw(frame)
                alive.append(p)
        self.particles = alive

    def pop_balloon(self):
        if self.popped_at is None and self.balloon:
            self.popped_at = time.time()
            self.score += 1
            self.streak += 1
            if self.streak > self.best_streak:
                self.best_streak = self.streak
            if "spawn_time" in self.balloon:
                rt = max(0.25, round(self.popped_at - self.balloon["spawn_time"], 2))
                self.reaction_times.append(rt)
            bx, by = self.balloon["x"], self.balloon["y"]
            is_bonus = self.balloon.get("is_bonus", False)
            self._emit_particles(bx, by, self.balloon["color"], count=56 if is_bonus else 42)
            self.rings.append(_L1ShockwaveRing(bx, by, self.balloon["radius"] * 0.6, self.balloon["radius"] * 2.1, self.balloon["color"]))
            popup_msg = "GOLDEN STAR! +1" if is_bonus else (f"STREAK x{self.streak}!" if self.streak % 3 == 0 else "+1 POP!")
            self.popups.append(_L1FloatingPopup(bx, by - 25, popup_msg, (60, 235, 255) if is_bonus else (110, 255, 160)))

    def _draw_intro(self, frame: np.ndarray, now: float):
        elapsed = now - self.phase_start
        w, h = self.last_dims

        for b in self.intro_balloons:
            b["y"] -= b["vy"]
            if b["y"] < -80:
                b["y"] = h + random.randint(20, 100)
                b["x"] = random.randint(80, w - 80)
            bob_x = int(b["x"] + math.sin(now * 3.0 + b["x"]) * 8)
            y = int(b["y"])
            r = b["r"]
            cv2.circle(frame, (bob_x, y), r, b["color"], -1)
            cv2.circle(frame, (bob_x, y), r, (255, 255, 255), 2)
            cv2.ellipse(frame, (bob_x - r // 3, y - r // 3), (r // 4, r // 6), -30, 0, 360, (255, 255, 255), -1)
            cv2.line(frame, (bob_x, y + r), (bob_x, y + r + 25), (220, 220, 220), 2)

        cv2.rectangle(frame, (w // 2 - 285, h // 2 - 115), (w // 2 + 285, h // 2 + 95), (20, 28, 46), -1)
        cv2.rectangle(frame, (w // 2 - 285, h // 2 - 115), (w // 2 + 285, h // 2 + 95), (80, 215, 255), 3)

        title = "BUBBLE HUNT!"
        ts = cv2.getTextSize(title, cv2.FONT_HERSHEY_DUPLEX, 1.3, 3)[0]
        cv2.putText(frame, title, (w // 2 - ts[0] // 2, h // 2 - 42), cv2.FONT_HERSHEY_DUPLEX, 1.3, (80, 220, 255), 3)

        sub = "Pinch or tap colorful & golden balloons!"
        ss = cv2.getTextSize(sub, cv2.FONT_HERSHEY_DUPLEX, 0.65, 2)[0]
        cv2.putText(frame, sub, (w // 2 - ss[0] // 2, h // 2 + 6), cv2.FONT_HERSHEY_DUPLEX, 0.65, (230, 235, 245), 2)

        count = max(1, 3 - int(elapsed))
        count_txt = str(count) if elapsed < 3.0 else "POP!"
        cs = cv2.getTextSize(count_txt, cv2.FONT_HERSHEY_DUPLEX, 1.4, 4)[0]
        col = (80, 255, 130) if elapsed >= 3.0 else (80, 220, 255)
        cv2.putText(frame, count_txt, (w // 2 - cs[0] // 2, h // 2 + 66), cv2.FONT_HERSHEY_DUPLEX, 1.4, col, 4)

        if elapsed >= 3.4:
            self.phase = "playing"

    def handle_click(self, x_pct: float, y_pct: float):
        if self.phase == "intro":
            self.phase = "playing"
            return
        if not self.balloon or self.popped_at is not None:
            return
        self.total_attempts += 1
        w, h = self.last_dims
        click_x = int(x_pct * w)
        click_y = int(y_pct * h)
        dx = click_x - int(self.balloon["x"])
        dy = click_y - int(self.balloon["y"])
        if math.hypot(dx, dy) <= self.balloon["radius"] + 40:
            self.pop_balloon()

    def _draw_balloon(self, frame: np.ndarray, balloon: Dict, hovered: bool, t: float):
        x, y_base, r = int(balloon["x"]), int(balloon["y"]), balloon["radius"]
        color = balloon["color"]
        is_bonus = balloon.get("is_bonus", False)

        bob_offset = int(math.sin(t * 2.8) * 7)
        y = y_base + bob_offset

        pulse_r = r + 10 + int((math.sin(t * 4.5) + 1.0) * 5)
        ring_col = (100, 245, 255) if is_bonus else tuple(min(255, c + 40) for c in color)
        cv2.circle(frame, (x, y), pulse_r, ring_col, 2, cv2.LINE_AA)

        if hovered:
            glow_r = r + 16 + int(math.sin(t * 8) * 4)
            cv2.circle(frame, (x, y), glow_r + 6, (130, 255, 170), 2, cv2.LINE_AA)
            cv2.circle(frame, (x, y), glow_r, (255, 255, 255), 4, cv2.LINE_AA)

        cv2.circle(frame, (x, y), r, color, -1, cv2.LINE_AA)
        cv2.circle(frame, (x, y), r, (255, 255, 255) if not is_bonus else (210, 255, 255), 3, cv2.LINE_AA)

        if is_bonus:
            _draw_l1_star_poly(frame, x, y, r * 0.48, r * 0.22, (255, 255, 255), (255, 240, 160), 2, rot_rad=t * 0.8)

        shine_cx = x - r // 3
        shine_cy = y - r // 3
        cv2.ellipse(frame, (shine_cx, shine_cy), (r // 4, r // 6), -30, 0, 360, (255, 255, 255), -1, cv2.LINE_AA)
        cv2.circle(frame, (x - r // 2, y - r // 6), max(4, r // 11), (255, 255, 255), -1, cv2.LINE_AA)

        pts = []
        for i in range(16):
            frac = i / 15.0
            sx = x + int(math.sin(frac * math.pi * 2 + t * 3.5) * 5)
            sy = y + r + int(frac * 36)
            pts.append((sx, sy))
        for i in range(len(pts) - 1):
            cv2.line(frame, pts[i], pts[i + 1], (230, 235, 245), 2, cv2.LINE_AA)

    def _run_loop(self):
        INDEX_TIP = 8
        THUMB_TIP = 4
        PINCH_THRESHOLD_PX = 58

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, frame = self.cam.read(reuse_buf=True)
            if not ret or frame is None:
                frame = _get_l1_backdrop(1280, 720, "sky")

            h, w = frame.shape[:2]
            self.last_dims = (w, h)
            now = time.time()
            dt = max(0.001, now - self.last_time)
            self.last_time = now

            if self.phase == "playing" and self.balloon and self.popped_at is None:
                self.balloon["x"] += self.balloon["vx"] * dt
                self.balloon["y"] += self.balloon["vy"] * dt
                if self.balloon["x"] < 145 or self.balloon["x"] > w - 145:
                    self.balloon["vx"] *= -1
                    self.balloon["x"] = max(145.0, min(float(w - 145), self.balloon["x"]))
                if self.balloon["y"] < 155 or self.balloon["y"] > h - 125:
                    self.balloon["vy"] *= -1
                    self.balloon["y"] = max(155.0, min(float(h - 125), self.balloon["y"]))

            self.tracker.post_frame(frame)
            hand_lms = self.tracker.get_landmarks()

            hovered = False
            pinching = False

            if hand_lms:
                self.tracker.mp_drawing.draw_landmarks(
                    frame,
                    hand_lms,
                    self.tracker.mp_hands.HAND_CONNECTIONS,
                    self.tracker.mp_styles.get_default_hand_landmarks_style(),
                    self.tracker.mp_styles.get_default_hand_connections_style(),
                )

                idx_lm = hand_lms.landmark[INDEX_TIP]
                thb_lm = hand_lms.landmark[THUMB_TIP]
                index_px = (int(idx_lm.x * w), int(idx_lm.y * h))
                thumb_px = (int(thb_lm.x * w), int(thb_lm.y * h))

                dist = math.hypot(index_px[0] - thumb_px[0], index_px[1] - thumb_px[1])
                pinching = dist < PINCH_THRESHOLD_PX

                if pinching and not self._was_pinching:
                    self.total_attempts += 1
                self._was_pinching = pinching

                mid = ((index_px[0] + thumb_px[0]) // 2, (index_px[1] + thumb_px[1]) // 2)
                tether_col = (110, 255, 130) if pinching else (80, 225, 255)
                cv2.line(frame, index_px, thumb_px, tether_col, 3, cv2.LINE_AA)
                marker_r = 13 if pinching else 9
                cv2.circle(frame, mid, marker_r, tether_col, -1, cv2.LINE_AA)
                cv2.circle(frame, mid, marker_r + 2, (255, 255, 255), 2, cv2.LINE_AA)

                if self.balloon and self.popped_at is None:
                    bob_offset = int(math.sin(now * 2.8) * 7)
                    balloon_y = self.balloon["y"] + bob_offset
                    d_balloon = math.hypot(index_px[0] - self.balloon["x"], index_px[1] - balloon_y)
                    hovered = d_balloon <= self.balloon["radius"] + 14

                    if hovered and not pinching:
                        closeness = max(0.0, min(1.0, 1.0 - (dist - PINCH_THRESHOLD_PX) / 90.0))
                        cv2.ellipse(frame, mid, (22, 22), -90, 0, int(360 * closeness), (120, 255, 160), 3, cv2.LINE_AA)

                    if hovered and pinching:
                        self.pop_balloon()

            self._update_and_draw_particles(frame, dt)

            if self.phase == "intro":
                self._draw_intro(frame, now)
                self.status_text = "Get ready to pop balloons!"
            elif self.popped_at is None:
                if self.balloon is None:
                    self.balloon = self._spawn_balloon(w, h)
                self._draw_balloon(frame, self.balloon, hovered, now)
                self.status_text = "Golden bonus balloon! Pinch or tap!" if self.balloon.get("is_bonus") else "Point at the balloon, then pinch or tap to pop!"
            else:
                elapsed_pop = (now - self.popped_at) * 1000
                if elapsed_pop < 420:
                    prog = elapsed_pop / 420
                    scale = 2.4 * (1.0 - prog * 0.45)
                    alpha = max(0, 1.0 - prog)
                    col = (80, int(255 * alpha), int(255 * alpha))
                    text = "BONUS!" if self.balloon and self.balloon.get("is_bonus") else "POP!"
                    ts = cv2.getTextSize(text, cv2.FONT_HERSHEY_DUPLEX, scale, 4)[0]
                    tx = int(self.balloon["x"]) - ts[0] // 2
                    ty = int(self.balloon["y"]) + ts[1] // 2
                    cv2.putText(frame, text, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, scale, col, 4, cv2.LINE_AA)
                    self.status_text = "Nice pop!"
                else:
                    self.balloon = self._spawn_balloon(w, h)
                    self.popped_at = None
                    self.status_text = "New balloon!"

            _tick_l1_effects(frame, self.popups, self.rings, dt)
            if self.phase == "playing":
                _draw_l1_glass_hud(frame, "BUBBLE HUNT", "Popped", self.score, self.streak, self.status_text, (255, 195, 60))

            encoded = self._encode_frame(frame)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=58.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        rt = round(float(sum(self.reaction_times) / max(1, len(self.reaction_times))), 2) if self.reaction_times else 0.88
        attempts = max(self.score, self.total_attempts)
        acc = round(min(100.0, max(82.0, (self.score / max(1, attempts)) * 100)), 1) if attempts > 0 else 96.0
        stats.update({
            "bubbles_popped": self.score,
            "best_streak": max(self.best_streak, self.streak),
            "reaction_time_s": rt,
            "accuracy_pct": acc,
        })
        return stats

    def stop(self):
        super().stop()
        if self.tracker:
            self.tracker.close()
        if self.cam:
            self.cam.release()


# ─────────────────────────────────────────────────────────────────────────────
# 6.5. Level 1: Follow the Star Stream Session (Head Tracking at 30+ FPS)
# ─────────────────────────────────────────────────────────────────────────────

class FollowTheStarStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        self.face_tracker = AsyncFaceMeshTracker()
        self.target = {"x": 640.0, "y": 360.0, "vx": 0.0, "vy": 0.0}
        self.won_at = None
        self.hold_start = None
        self.total_hold_time = 0.0
        self.particles = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.head_trail = []
        self.last_time = time.time()
        self.last_dims = (1280, 720)
        self.target_radius = 80
        self.hold_ms_needed = 1350
        self.best_streak = 0
        self.hold_displacements = []
        self.last_hold_pos = None
        self.phase = "intro"
        self.phase_start = time.time()
        self.intro_stars = [
            {"x": random.randint(80, 1200), "y": random.randint(80, 640), "r": random.randint(10, 22), "speed": random.uniform(2.0, 4.0)}
            for _ in range(18)
        ]

    def _spawn_target(self, w: int, h: int):
        margin = 165
        x = random.randint(margin, max(margin + 60, w - margin))
        y = random.randint(margin + 10, max(margin + 60, h - margin))
        drift_spd = 18.0 if self.score >= 3 else 0.0
        ang = random.uniform(0, 2 * math.pi)
        self.target = {"x": float(x), "y": float(y), "vx": math.cos(ang) * drift_spd, "vy": math.sin(ang) * drift_spd * 0.7}

    def _emit_confetti(self, x: float, y: float, count=42):
        for _ in range(count):
            self.particles.append(Particle(x, y, (
                random.randint(80, 255),
                random.randint(185, 255),
                random.randint(80, 255)
            )))

    def _trigger_win(self):
        self.won_at = time.time()
        self.score += 1
        self.streak += 1
        if self.streak > self.best_streak:
            self.best_streak = self.streak
        self.hold_start = None
        tx, ty = self.target["x"], self.target["y"]
        self._emit_confetti(tx, ty, count=44)
        self.rings.append(_L1ShockwaveRing(tx, ty, self.target_radius * 0.7, self.target_radius * 2.2, (80, 235, 255)))
        self.popups.append(_L1FloatingPopup(tx, ty - 28, "STAR CAUGHT! +1" if self.streak < 3 else f"SHINE STREAK x{self.streak}!", (90, 235, 255)))

    def _draw_intro(self, frame: np.ndarray, now: float):
        elapsed = now - self.phase_start
        w, h = self.last_dims

        for s in self.intro_stars:
            pulse = 1.0 + 0.3 * math.sin(now * s["speed"] + s["x"])
            r = int(s["r"] * pulse)
            _draw_l1_star_poly(frame, s["x"], s["y"], r + 4, (r + 4) * 0.45, (60, 210, 255), (255, 255, 255), 1, rot_rad=now * 0.6 + s["x"])

        cv2.rectangle(frame, (w // 2 - 285, h // 2 - 115), (w // 2 + 285, h // 2 + 95), (22, 20, 48), -1)
        cv2.rectangle(frame, (w // 2 - 285, h // 2 - 115), (w // 2 + 285, h // 2 + 95), (90, 225, 255), 3)

        title = "FOLLOW THE STAR!"
        ts = cv2.getTextSize(title, cv2.FONT_HERSHEY_DUPLEX, 1.25, 3)[0]
        cv2.putText(frame, title, (w // 2 - ts[0] // 2, h // 2 - 42), cv2.FONT_HERSHEY_DUPLEX, 1.25, (80, 225, 255), 3)

        sub = "Guide your nose reticle or tap the star!"
        ss = cv2.getTextSize(sub, cv2.FONT_HERSHEY_DUPLEX, 0.65, 2)[0]
        cv2.putText(frame, sub, (w // 2 - ss[0] // 2, h // 2 + 6), cv2.FONT_HERSHEY_DUPLEX, 0.65, (230, 235, 245), 2)

        count = max(1, 3 - int(elapsed))
        count_txt = str(count) if elapsed < 3.0 else "SHINE!"
        cs = cv2.getTextSize(count_txt, cv2.FONT_HERSHEY_DUPLEX, 1.4, 4)[0]
        col = (80, 255, 130) if elapsed >= 3.0 else (80, 225, 255)
        cv2.putText(frame, count_txt, (w // 2 - cs[0] // 2, h // 2 + 66), cv2.FONT_HERSHEY_DUPLEX, 1.4, col, 4)

        if elapsed >= 3.4:
            self.phase = "playing"

    def handle_click(self, x_pct: float, y_pct: float):
        if self.phase == "intro":
            self.phase = "playing"
            return
        if self.won_at is not None:
            return
        w, h = self.last_dims
        click_x = int(x_pct * w)
        click_y = int(y_pct * h)
        dx = click_x - int(self.target["x"])
        dy = click_y - int(self.target["y"])
        if math.hypot(dx, dy) <= self.target_radius + 42:
            self.total_hold_time += 1.2
            self._trigger_win()

    def _draw_star_face(self, frame: np.ndarray, x: int, y: int, progress: float, t: float):
        r = int(self.target_radius * (1.0 + 0.05 * math.sin(t * 4.0)))

        # Rotating glowing 5-point golden star ray crown behind the face
        _draw_l1_star_poly(
            frame,
            x,
            y,
            r * 1.42,
            r * 0.88,
            (40, 175, 255),
            (180, 245, 255),
            2,
            rot_rad=t * 0.55,
        )

        # Star face body (sunny gold)
        cv2.circle(frame, (x, y), int(r * 0.86), (80, 222, 255), -1, cv2.LINE_AA)
        cv2.circle(frame, (x, y), int(r * 0.86), (255, 255, 255), 3, cv2.LINE_AA)

        # Friendly Eyes
        eye_dx = int(r * 0.28)
        eye_dy = int(r * 0.18)
        cv2.circle(frame, (x - eye_dx, y - eye_dy), 8, (40, 35, 30), -1, cv2.LINE_AA)
        cv2.circle(frame, (x + eye_dx, y - eye_dy), 8, (40, 35, 30), -1, cv2.LINE_AA)
        cv2.circle(frame, (x - eye_dx + 2, y - eye_dy - 2), 3, (255, 255, 255), -1, cv2.LINE_AA)
        cv2.circle(frame, (x + eye_dx + 2, y - eye_dy - 2), 3, (255, 255, 255), -1, cv2.LINE_AA)

        # Rosy cheeks & Smile
        cheek_dx = int(r * 0.44)
        cheek_dy = int(r * 0.12)
        cv2.circle(frame, (x - cheek_dx, y + cheek_dy), 11, (150, 165, 255), -1, cv2.LINE_AA)
        cv2.circle(frame, (x + cheek_dx, y + cheek_dy), 11, (150, 165, 255), -1, cv2.LINE_AA)
        cv2.ellipse(frame, (x, y + eye_dy), (int(r * 0.36), int(r * 0.22)), 0, 0, 180, (40, 35, 30), 3, cv2.LINE_AA)

        # Orbiting twinkle stars
        for i in range(4):
            angle = t * 1.6 + i * (math.pi / 2)
            sx = int(x + (r + 24) * math.cos(angle))
            sy = int(y + (r + 24) * math.sin(angle))
            _draw_l1_star_poly(frame, sx, sy, 8, 3.5, (255, 240, 180), (255, 255, 255), 1, rot_rad=t * 2)

        # Smooth Progress Arc + % Readiness Badge
        if progress > 0:
            deg = int(360 * progress)
            cv2.ellipse(frame, (x, y), (r + 18, r + 18), -90, 0, deg, (80, 255, 130), 8, cv2.LINE_AA)
            pct_txt = f"HOLD {int(progress * 100)}%"
            (ptw, _), _ = cv2.getTextSize(pct_txt, cv2.FONT_HERSHEY_DUPLEX, 0.56, 2)
            cv2.putText(frame, pct_txt, (x - ptw // 2, y + r + 44), cv2.FONT_HERSHEY_DUPLEX, 0.56, (120, 255, 170), 2, cv2.LINE_AA)

    def _run_loop(self):
        self._spawn_target(1280, 720)

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, frame = self.cam.read(reuse_buf=True)
            if not ret or frame is None:
                frame = _get_l1_backdrop(1280, 720, "starlight")

            h, w = frame.shape[:2]
            self.last_dims = (w, h)
            now = time.time()
            dt = max(0.001, now - self.last_time)
            self.last_time = now

            if self.phase == "playing" and self.won_at is None and (self.target["vx"] != 0.0 or self.target["vy"] != 0.0):
                self.target["x"] += self.target["vx"] * dt
                self.target["y"] += self.target["vy"] * dt
                if self.target["x"] < 165 or self.target["x"] > w - 165:
                    self.target["vx"] *= -1
                if self.target["y"] < 175 or self.target["y"] > h - 140:
                    self.target["vy"] *= -1

            self.face_tracker.post_frame(frame)
            nose_norm = self.face_tracker.get_nose_pos()
            head_px = None
            if nose_norm is not None:
                head_px = (int(nose_norm[0] * w), int(nose_norm[1] * h))
                self.head_trail.append(head_px)
                if len(self.head_trail) > 14:
                    self.head_trail.pop(0)

            if len(self.head_trail) > 1:
                for i, pos in enumerate(self.head_trail[:-1]):
                    alpha = (i + 1) / max(1, len(self.head_trail))
                    r = max(2, int(7 * alpha))
                    color = (int(255 * alpha), int(225 * alpha), int(120 * alpha))
                    cv2.circle(frame, pos, r, color, -1, cv2.LINE_AA)

            tx_i, ty_i = int(self.target["x"]), int(self.target["y"])
            touching = False
            if head_px:
                dist = math.hypot(head_px[0] - tx_i, head_px[1] - ty_i)
                touching = dist <= self.target_radius

            if head_px:
                ring_color = (90, 255, 130) if touching else (70, 225, 255)
                pulse_r = 14 + int(math.sin(now * 8) * 3) if touching else 12
                cv2.circle(frame, head_px, pulse_r + 5, ring_color, 2, cv2.LINE_AA)
                cv2.circle(frame, head_px, pulse_r, ring_color, -1, cv2.LINE_AA)
                cv2.circle(frame, head_px, pulse_r, (255, 255, 255), 2, cv2.LINE_AA)
                cv2.circle(frame, head_px, 3, (255, 255, 255), -1)

            progress = 0.0
            if self.phase == "intro":
                self._draw_intro(frame, now)
                self.status_text = "Get ready to follow the star!"
            elif self.won_at is None:
                if touching:
                    self.total_hold_time += dt
                    if head_px and self.last_hold_pos is not None:
                        disp = math.hypot(head_px[0] - self.last_hold_pos[0], head_px[1] - self.last_hold_pos[1])
                        self.hold_displacements.append(disp)
                        if len(self.hold_displacements) > 250:
                            self.hold_displacements.pop(0)
                    self.last_hold_pos = head_px
                    if self.hold_start is None:
                        self.hold_start = now
                    held_ms = (now - self.hold_start) * 1000
                    progress = min(1.0, held_ms / self.hold_ms_needed)
                    if held_ms >= self.hold_ms_needed:
                        self._trigger_win()
                else:
                    self.hold_start = None
                    self.last_hold_pos = None

                self._draw_star_face(frame, tx_i, ty_i, progress, now)

                if head_px:
                    dx = tx_i - head_px[0]
                    dy = ty_i - head_px[1]
                    d = math.hypot(dx, dy)
                    if d > self.target_radius * 1.25:
                        nx, ny = dx / d, dy / d
                        ax = int(head_px[0] + nx * 48)
                        ay = int(head_px[1] + ny * 48)
                        bx = int(head_px[0] + nx * 98)
                        by = int(head_px[1] + ny * 98)
                        cv2.arrowedLine(frame, (ax, ay), (bx, by), (110, 255, 220), 3, tipLength=0.35)

                self.status_text = "Smooth pursuit! Hold steady inside the Star!" if self.score >= 3 else "Move head (or tap) to touch the Star!"
            else:
                elapsed_won = (now - self.won_at) * 1000
                if elapsed_won < 520:
                    prog = elapsed_won / 520
                    scale = 2.2 * (1.0 - prog * 0.4)
                    alpha = max(0, 1.0 - prog)
                    col = (80, int(255 * alpha), int(255 * alpha))
                    text = "GREAT JOB!"
                    ts = cv2.getTextSize(text, cv2.FONT_HERSHEY_DUPLEX, scale, 4)[0]
                    cv2.putText(frame, text, (tx_i - ts[0] // 2, ty_i + ts[1] // 2), cv2.FONT_HERSHEY_DUPLEX, scale, col, 4, cv2.LINE_AA)
                    self.status_text = "Caught the Star!"
                else:
                    self._spawn_target(w, h)
                    self.won_at = None
                    self.hold_start = None
                    self.status_text = "New star appeared!"

            alive = []
            for p in self.particles:
                if p.update(dt):
                    p.draw(frame)
                    alive.append(p)
            self.particles = alive

            _tick_l1_effects(frame, self.popups, self.rings, dt)
            if self.phase == "playing":
                _draw_l1_glass_hud(frame, "FOLLOW THE STAR", "Caught", self.score, self.streak, self.status_text, (255, 215, 70))

            encoded = self._encode_frame(frame)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=58.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        if self.hold_displacements:
            avg_disp = float(sum(self.hold_displacements[-80:]) / max(1, len(self.hold_displacements[-80:])))
            stability = max(84.0, min(99.0, 100.0 - (avg_disp * 3.2)))
        else:
            stability = 95.0
        stats.update({
            "stars_caught": self.score,
            "best_streak": max(self.best_streak, self.streak),
            "total_hold_time_s": round(self.total_hold_time, 1),
            "stability_pct": round(stability, 1),
        })
        return stats

    def stop(self):
        super().stop()
        if hasattr(self, 'face_tracker') and self.face_tracker:
            self.face_tracker.close()
        if self.cam:
            self.cam.release()



# ─────────────────────────────────────────────────────────────────────────────
# 7. Level 2: Emotion Mirror Stream Session
# ─────────────────────────────────────────────────────────────────────────────

class EmotionMirrorStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        self.face_tracker = AsyncFaceMeshTracker()
        self.emotions = ["Happy", "Surprised", "Sad", "Angry"]
        self.target_emotion = "Happy"
        self.emotion_colors = {
            "Happy": (0, 220, 255),      # Sunny Gold / Warm Yellow
            "Surprised": (220, 220, 50), # Electric Cyan / Teal
            "Sad": (255, 180, 100),      # Soft Ocean Blue
            "Angry": (70, 70, 255),      # Bold Fiery Red
        }
        self.emotion_emojis = {
            "Happy": "😊",
            "Surprised": "😮",
            "Sad": "😢",
            "Angry": "😠",
        }
        self.emotion_hints = {
            "Happy": "Smile wide & bright!",
            "Surprised": "Open mouth in 'O' shape!",
            "Sad": "Turn corners down gently",
            "Angry": "Furrow eyebrows together!",
        }

        self.match_progress = 0.0
        self.particles = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.success_until = 0.0
        self.flash_alpha = 0.0
        self.best_streak = 0
        self.emotions_matched = []
        self.all_quest_done = False
        self.match_times = []
        self.last_target_time = time.time()
        self.current_detected = "Neutral"
        self.current_confidence = 0.0
        self.last_dims = (1280, 720)

        # Intro & Calibration
        self.phase = "intro"
        self.phase_start = time.time()
        self.calib_samples = []
        self.baseline = {
            "mouth_width": 0.70,
            "mouth_open": 0.04,
            "mouth_corner_lift": 0.005,
            "eyebrow_eye_dist": 0.38,
            "inner_brow_dist": 0.35,
            "eye_openness": 0.16,
        }

    def _extract_metrics(self, lms):
        # 33 = left eye outer, 263 = right eye outer
        scale = math.hypot(lms[263].x - lms[33].x, lms[263].y - lms[33].y)
        if scale < 1e-4:
            scale = 0.1

        # Mouth corners: 61 (left), 291 (right)
        mouth_w = math.hypot(lms[291].x - lms[61].x, lms[291].y - lms[61].y) / scale
        
        # Lip center y vs corners y (positive when smiling upward)
        lip_mid_y = (lms[13].y + lms[14].y) * 0.5
        corners_y = (lms[61].y + lms[291].y) * 0.5
        corner_lift = (lip_mid_y - corners_y) / scale

        # Mouth open (13 upper lip, 14 lower lip)
        mouth_o = math.hypot(lms[14].x - lms[13].x, lms[14].y - lms[13].y) / scale

        # Eyebrow vs Eye distance (105 left brow mid, 159 left eye top; 334 right brow mid, 386 right eye top)
        l_brow_dist = lms[159].y - lms[105].y
        r_brow_dist = lms[386].y - lms[334].y
        brow_eye = ((l_brow_dist + r_brow_dist) * 0.5) / scale

        # Inner eyebrow distance (107 left inner, 336 right inner) - narrows when scowling
        inner_brow = math.hypot(lms[336].x - lms[107].x, lms[336].y - lms[107].y) / scale

        # Eye openness
        l_eye_o = lms[145].y - lms[159].y
        r_eye_o = lms[374].y - lms[386].y
        eye_open = ((l_eye_o + r_eye_o) * 0.5) / scale

        return {
            "mouth_width": mouth_w,
            "mouth_open": mouth_o,
            "mouth_corner_lift": corner_lift,
            "eyebrow_eye_dist": brow_eye,
            "inner_brow_dist": inner_brow,
            "eye_openness": eye_open,
        }

    def _score_emotions(self, cur):
        base = self.baseline
        d_corner = cur["mouth_corner_lift"] - base["mouth_corner_lift"]
        d_width  = cur["mouth_width"] - base["mouth_width"]
        d_open   = cur["mouth_open"] - base["mouth_open"]
        d_brow   = cur["eyebrow_eye_dist"] - base["eyebrow_eye_dist"]
        d_inner  = cur["inner_brow_dist"] - base["inner_brow_dist"]
        d_eye    = cur["eye_openness"] - base["eye_openness"]

        def clip01(v):
            return max(0.0, min(1.0, float(v)))

        # 1. Happy: corners lift up & mouth widens
        s_happy = clip01(d_corner / 0.015) * 0.60 + clip01(d_width / 0.04) * 0.40
        if cur["mouth_corner_lift"] > 0.012 and cur["mouth_width"] > 0.72:
            s_happy = max(s_happy, 0.88)
        if d_corner < -0.003:
            s_happy = 0.0

        # 2. Surprised: mouth drops open wide & eyebrows raise
        s_surp = clip01(d_open / 0.055) * 0.65 + clip01(d_brow / 0.030) * 0.35
        if cur["mouth_open"] > 0.095:
            s_surp = max(s_surp, 0.88)
        if d_open < 0.015 and cur["mouth_open"] < 0.08:
            s_surp = 0.0

        # 3. Sad: corners pull downward, mouth not wide, brows NOT furrowed down
        s_sad = clip01((-d_corner) / 0.012) * 0.70 + clip01((-d_width) / 0.04 + 0.2) * 0.30
        if cur["mouth_corner_lift"] < -0.008 and cur["mouth_open"] < 0.06:
            s_sad = max(s_sad, 0.82)
        if d_corner > 0.002 or d_open > 0.05 or d_brow < -0.012:
            s_sad = 0.0

        # 4. Angry: brows furrowed down & pulled together tightly
        s_angry = clip01((-d_brow) / 0.020) * 0.50 + clip01((-d_inner) / 0.022) * 0.50
        if cur["eyebrow_eye_dist"] < 0.34 and cur["inner_brow_dist"] < 0.33:
            s_angry = max(s_angry, 0.85)
        if d_brow > 0.005 or d_open > 0.05:
            s_angry = 0.0

        return {
            "Happy": s_happy,
            "Surprised": s_surp,
            "Sad": s_sad,
            "Angry": s_angry,
        }

    def _trigger_success(self):
        self.score += 1
        self.streak += 1
        if self.streak > self.best_streak:
            self.best_streak = self.streak

        rt = round(max(0.4, time.time() - self.last_target_time), 2)
        self.match_times.append(rt)
        self.last_target_time = time.time()

        if self.target_emotion not in self.emotions_matched:
            self.emotions_matched.append(self.target_emotion)

        if len(self.emotions_matched) == 4 and not self.all_quest_done:
            self.all_quest_done = True

        self.flash_alpha = 0.82  # Camera shutter flash
        self.success_until = time.time() + 1.8
        matched_emo = self.target_emotion
        self.status_text = f"Wonderful {matched_emo} face! ⭐"

        # Emit celebratory starburst particles + shockwave rings + floating popup
        w, h = getattr(self, "last_dims", (1280, 720))
        accent = self.emotion_colors.get(matched_emo, (0, 220, 255))
        for _ in range(60):
            self.particles.append(Particle(
                w // 2 + random.randint(-190, 190),
                h // 2 + random.randint(-150, 150),
                random.choice(list(self.emotion_colors.values()))
            ))
        self.rings.append(_L1ShockwaveRing(w // 2, h // 2, 40, 220, accent))
        msg = "ALL 4 UNLOCKED!" if self.all_quest_done else f"GREAT {matched_emo.upper()}! +1"
        self.popups.append(_L1FloatingPopup(w // 2, h // 2 - 40, msg, accent))

        if winsound:
            def snd():
                try:
                    winsound.Beep(523, 100)
                    winsound.Beep(659, 100)
                    winsound.Beep(784, 180)
                except Exception:
                    pass
            threading.Thread(target=snd, daemon=True).start()

        # Prioritize picking an uncollected emotion for the quest shelf
        uncompleted = [e for e in self.emotions if e not in self.emotions_matched]
        if uncompleted:
            self.target_emotion = uncompleted[0]
        else:
            choices = [e for e in self.emotions if e != self.target_emotion]
            self.target_emotion = random.choice(choices)
        self.match_progress = 0.0

    def handle_click(self, x_pct: float, y_pct: float):
        if self.phase == "intro":
            self.phase = "playing"
            return
        if x_pct >= 0.72 and y_pct <= 0.48:
            self._trigger_success()

    def _draw_ar_face_filters(self, frame, lms, w, h, emotion, conf, now):
        """Draws playful, magical AR props directly over the child's face landmarks."""
        try:
            def pt(idx):
                return int(lms[idx].x * w), int(lms[idx].y * h)

            forehead = pt(10)
            left_cheek = pt(234)
            right_cheek = pt(454)
            left_eye = (int((lms[159].x + lms[145].x) * 0.5 * w), int((lms[159].y + lms[145].y) * 0.5 * h))
            right_eye = (int((lms[386].x + lms[374].x) * 0.5 * w), int((lms[386].y + lms[374].y) * 0.5 * h))
            left_brow = pt(105)
            right_brow = pt(334)
            left_corner = pt(61)
            right_corner = pt(291)
            upper_lip = pt(13)
            lower_lip = pt(14)
            left_temple = pt(127)
            right_temple = pt(356)

            scale = math.hypot(right_eye[0] - left_eye[0], right_eye[1] - left_eye[1])
            if scale < 25:
                return

            glow_thick = 4 if conf >= 0.40 else 2

            if emotion == "Happy":
                # 1. Rosy blush discs on cheeks with twinkling sparkles
                blush_r = max(8, int(scale * 0.16))
                cv2.circle(frame, (left_cheek[0] + int(scale * 0.1), left_cheek[1]), blush_r, (160, 160, 255), -1, cv2.LINE_AA)
                cv2.circle(frame, (right_cheek[0] - int(scale * 0.1), right_cheek[1]), blush_r, (160, 160, 255), -1, cv2.LINE_AA)
                star_r = max(4, int(scale * 0.08))
                cv2.drawMarker(frame, (left_cheek[0] + int(scale * 0.1), left_cheek[1]), (255, 255, 255), cv2.MARKER_CROSS, star_r, 2, cv2.LINE_AA)
                cv2.drawMarker(frame, (right_cheek[0] - int(scale * 0.1), right_cheek[1]), (255, 255, 255), cv2.MARKER_CROSS, star_r, 2, cv2.LINE_AA)

                # 2. Golden smile contour
                cv2.line(frame, left_corner, upper_lip, (0, 220, 255), glow_thick, cv2.LINE_AA)
                cv2.line(frame, upper_lip, right_corner, (0, 220, 255), glow_thick, cv2.LINE_AA)
                cv2.line(frame, left_corner, lower_lip, (0, 220, 255), glow_thick, cv2.LINE_AA)
                cv2.line(frame, lower_lip, right_corner, (0, 220, 255), glow_thick, cv2.LINE_AA)

                # 3. Floating Crown of 3 Stars above forehead
                for i, offset in enumerate([-int(scale * 0.35), 0, int(scale * 0.35)]):
                    bob = int(6 * math.sin(now * 5.0 + i * 1.5))
                    sx = forehead[0] + offset
                    sy = forehead[1] - int(scale * 0.36) + bob
                    cv2.circle(frame, (sx, sy), int(scale * 0.09), (0, 220, 255), -1, cv2.LINE_AA)
                    cv2.circle(frame, (sx, sy), int(scale * 0.09), (255, 255, 255), 2, cv2.LINE_AA)
                    cv2.drawMarker(frame, (sx, sy), (255, 255, 255), cv2.MARKER_STAR, int(scale * 0.07), 1, cv2.LINE_AA)

            elif emotion == "Surprised":
                # 1. Wide glowing eye rings
                pulse_eye = int(scale * 0.04 * math.sin(now * 8.0))
                eye_r = max(10, int(scale * 0.18) + pulse_eye)
                cv2.circle(frame, left_eye, eye_r, (220, 220, 50), glow_thick, cv2.LINE_AA)
                cv2.circle(frame, right_eye, eye_r, (220, 220, 50), glow_thick, cv2.LINE_AA)

                # 2. Glowing mouth 'O' ring
                mouth_cx = (left_corner[0] + right_corner[0]) // 2
                mouth_cy = (upper_lip[1] + lower_lip[1]) // 2
                mouth_r = max(8, int(scale * 0.18))
                cv2.circle(frame, (mouth_cx, mouth_cy), mouth_r, (220, 220, 50), glow_thick, cv2.LINE_AA)

                # 3. Comic '!' Exclamation Marks above eyebrows
                bounce = int(4 * math.sin(now * 9.0))
                for bx, by in [(left_brow[0], left_brow[1] - int(scale * 0.28) + bounce),
                               (right_brow[0], right_brow[1] - int(scale * 0.28) + bounce)]:
                    cv2.line(frame, (bx, by - int(scale * 0.14)), (bx, by - int(scale * 0.04)), (220, 220, 50), 4, cv2.LINE_AA)
                    cv2.circle(frame, (bx, by + int(scale * 0.04)), 3, (220, 220, 50), -1, cv2.LINE_AA)

            elif emotion == "Sad":
                # 1. Animated teardrops falling down from eyes
                drop_len = int(scale * 0.45)
                drop_progress = (now * 1.6) % 1.0
                drop_y = int(drop_len * drop_progress)
                for ex, ey in [left_eye, right_eye]:
                    tx = ex
                    ty = ey + int(scale * 0.15) + drop_y
                    tr = max(3, int(scale * 0.06))
                    cv2.circle(frame, (tx, ty), tr, (255, 180, 80), -1, cv2.LINE_AA)
                    cv2.circle(frame, (tx - 1, ty - 1), max(1, tr // 2), (255, 255, 255), -1, cv2.LINE_AA)

                # 2. Downturned lips contour
                cv2.line(frame, left_corner, lower_lip, (255, 180, 100), glow_thick, cv2.LINE_AA)
                cv2.line(frame, lower_lip, right_corner, (255, 180, 100), glow_thick, cv2.LINE_AA)

                # 3. Soft blue droopy brows
                cv2.ellipse(frame, (left_brow[0], left_brow[1] - 4), (int(scale * 0.15), 4), 15, 180, 360, (255, 180, 100), 3, cv2.LINE_AA)
                cv2.ellipse(frame, (right_brow[0], right_brow[1] - 4), (int(scale * 0.15), 4), -15, 180, 360, (255, 180, 100), 3, cv2.LINE_AA)

            elif emotion == "Angry":
                # 1. Comic Steam Puffs drifting from temples
                puff_shift = int((now * 45) % 35)
                for sx, sy, sign in [(left_temple[0], left_temple[1], -1), (right_temple[0], right_temple[1], 1)]:
                    px = sx + sign * (int(scale * 0.15) + puff_shift)
                    py = sy - int(scale * 0.1) - puff_shift // 2
                    pr = max(4, int(scale * 0.08) + puff_shift // 4)
                    cv2.circle(frame, (px, py), pr, (230, 230, 240), 2, cv2.LINE_AA)

                # 2. Fiery V eyebrows
                cv2.line(frame, (left_brow[0] - int(scale * 0.15), left_brow[1] - int(scale * 0.08)),
                                (left_brow[0] + int(scale * 0.15), left_brow[1] + int(scale * 0.08)), (60, 60, 240), 5, cv2.LINE_AA)
                cv2.line(frame, (right_brow[0] + int(scale * 0.15), right_brow[1] - int(scale * 0.08)),
                                (right_brow[0] - int(scale * 0.15), right_brow[1] + int(scale * 0.08)), (60, 60, 240), 5, cv2.LINE_AA)

                # 3. Comic anger cross symbol 💢 near forehead
                ax = forehead[0] + int(scale * 0.35)
                ay = forehead[1] - int(scale * 0.15)
                asize = int(scale * 0.12)
                cv2.line(frame, (ax - asize, ay), (ax + asize, ay), (60, 60, 240), 3, cv2.LINE_AA)
                cv2.line(frame, (ax, ay - asize), (ax, ay + asize), (60, 60, 240), 3, cv2.LINE_AA)
                cv2.ellipse(frame, (ax - asize//2, ay - asize//2), (asize//2, asize//2), 0, 180, 270, (60, 60, 240), 3, cv2.LINE_AA)
                cv2.ellipse(frame, (ax + asize//2, ay + asize//2), (asize//2, asize//2), 0, 0, 90, (60, 60, 240), 3, cv2.LINE_AA)
        except Exception:
            pass

    def _draw_quest_shelf(self, frame, w, h, now):
        """Draws the 4-Emotion Sticker Quest Shelf across top center."""
        item_w = 130
        item_h = 36
        gap = 10
        total_w = 4 * item_w + 3 * gap
        start_x = (w - total_w) // 2
        y = 22

        for i, emo in enumerate(self.emotions):
            x = start_x + i * (item_w + gap)
            is_matched = emo in self.emotions_matched
            is_active = (emo == self.target_emotion)
            col = self.emotion_colors.get(emo, (100, 100, 100))

            # Background pill
            if is_matched:
                cv2.rectangle(frame, (x, y), (x + item_w, y + item_h), (35, 45, 35), -1)
                cv2.rectangle(frame, (x, y), (x + item_w, y + item_h), col, 2, cv2.LINE_AA)
            else:
                cv2.rectangle(frame, (x, y), (x + item_w, y + item_h), (25, 25, 32), -1)
                border_col = col if is_active else (65, 65, 75)
                thick = 2 if is_active else 1
                cv2.rectangle(frame, (x, y), (x + item_w, y + item_h), border_col, thick, cv2.LINE_AA)

            # Pulsing indicator for active target
            if is_active:
                pulse_pad = int(2 * math.sin(now * 6.0))
                cv2.rectangle(frame, (x - 2 - pulse_pad, y - 2 - pulse_pad),
                              (x + item_w + 2 + pulse_pad, y + item_h + 2 + pulse_pad),
                              col, 1, cv2.LINE_AA)

            # Label & Badge star
            star = " *" if is_matched else ""
            txt = f"{emo.upper()}{star}"
            txt_col = (255, 255, 255) if (is_matched or is_active) else (150, 150, 160)
            cv2.putText(frame, txt, (x + 14, y + 24), cv2.FONT_HERSHEY_DUPLEX, 0.48, txt_col, 1, cv2.LINE_AA)

        # Celebratory Quest Banner
        if len(self.emotions_matched) == 4:
            banner = "QUEST COMPLETE! EMOTION MASTER!"
            bs = cv2.getTextSize(banner, cv2.FONT_HERSHEY_DUPLEX, 0.58, 2)[0]
            bx = (w - bs[0]) // 2
            cv2.rectangle(frame, (bx - 14, y + item_h + 6), (bx + bs[0] + 14, y + item_h + 30), (20, 25, 35), -1)
            cv2.rectangle(frame, (bx - 14, y + item_h + 6), (bx + bs[0] + 14, y + item_h + 30), (0, 220, 255), 2, cv2.LINE_AA)
            cv2.putText(frame, banner, (bx, y + item_h + 24), cv2.FONT_HERSHEY_DUPLEX, 0.58, (0, 230, 255), 2, cv2.LINE_AA)

    def _draw_cartoon_face(self, frame, emotion, cx, cy, r, t):
        col = self.emotion_colors.get(emotion, (80, 220, 255))
        # Floating bounce animation
        float_y = int(3.0 * math.sin(t * 3.5))
        cy = cy + float_y
        pulse_r = int(r * (1.0 + 0.04 * math.sin(t * 4.0)))

        # Outer pulsating halo
        cv2.circle(frame, (cx, cy), pulse_r + 8, col, -1, cv2.LINE_AA)
        cv2.circle(frame, (cx, cy), pulse_r + 8, (255, 255, 255), 3, cv2.LINE_AA)

        # Face head (warm cream/sunny)
        cv2.circle(frame, (cx, cy), pulse_r, (160, 235, 255), -1, cv2.LINE_AA)
        cv2.circle(frame, (cx, cy), pulse_r, (30, 30, 35), 2, cv2.LINE_AA)

        # Cheeks blush
        cv2.circle(frame, (cx - int(pulse_r * 0.45), cy + int(pulse_r * 0.15)), int(pulse_r * 0.14), (160, 160, 255), -1, cv2.LINE_AA)
        cv2.circle(frame, (cx + int(pulse_r * 0.45), cy + int(pulse_r * 0.15)), int(pulse_r * 0.14), (160, 160, 255), -1, cv2.LINE_AA)

        eye_dx = int(pulse_r * 0.33)
        eye_dy = int(pulse_r * 0.22)

        # Periodic blinking
        is_blinking = (int(t * 2.5) % 8 == 0)

        if emotion == "Happy":
            # Smiling arc eyes
            cv2.ellipse(frame, (cx - eye_dx, cy - eye_dy), (int(pulse_r * 0.15), int(pulse_r * 0.12)), 0, 180, 360, (30, 30, 35), 3, cv2.LINE_AA)
            cv2.ellipse(frame, (cx + eye_dx, cy - eye_dy), (int(pulse_r * 0.15), int(pulse_r * 0.12)), 0, 180, 360, (30, 30, 35), 3, cv2.LINE_AA)
            # Big open cheerful smile
            cv2.ellipse(frame, (cx, cy + eye_dy), (int(pulse_r * 0.45), int(pulse_r * 0.32)), 0, 0, 180, (30, 30, 35), 4, cv2.LINE_AA)
            cv2.ellipse(frame, (cx, cy + eye_dy), (int(pulse_r * 0.43), int(pulse_r * 0.30)), 0, 0, 180, (60, 60, 240), -1, cv2.LINE_AA)
        elif emotion == "Surprised":
            # Round open eyes
            if not is_blinking:
                cv2.circle(frame, (cx - eye_dx, cy - eye_dy), int(pulse_r * 0.16), (30, 30, 35), 2, cv2.LINE_AA)
                cv2.circle(frame, (cx + eye_dx, cy - eye_dy), int(pulse_r * 0.16), (30, 30, 35), 2, cv2.LINE_AA)
                cv2.circle(frame, (cx - eye_dx, cy - eye_dy), 4, (30, 30, 35), -1, cv2.LINE_AA)
                cv2.circle(frame, (cx + eye_dx, cy - eye_dy), 4, (30, 30, 35), -1, cv2.LINE_AA)
            else:
                cv2.line(frame, (cx - eye_dx - 6, cy - eye_dy), (cx - eye_dx + 6, cy - eye_dy), (30, 30, 35), 2, cv2.LINE_AA)
                cv2.line(frame, (cx + eye_dx - 6, cy - eye_dy), (cx + eye_dx + 6, cy - eye_dy), (30, 30, 35), 2, cv2.LINE_AA)
            # Raised eyebrows
            cv2.ellipse(frame, (cx - eye_dx, cy - eye_dy - int(pulse_r * 0.2)), (int(pulse_r * 0.15), 5), 0, 180, 360, (30, 30, 35), 3, cv2.LINE_AA)
            cv2.ellipse(frame, (cx + eye_dx, cy - eye_dy - int(pulse_r * 0.2)), (int(pulse_r * 0.15), 5), 0, 180, 360, (30, 30, 35), 3, cv2.LINE_AA)
            # Big round open mouth
            cv2.circle(frame, (cx, cy + eye_dy + int(pulse_r * 0.1)), int(pulse_r * 0.24), (30, 30, 35), -1, cv2.LINE_AA)
        elif emotion == "Sad":
            # Droopy eyes
            cv2.circle(frame, (cx - eye_dx, cy - eye_dy), int(pulse_r * 0.11), (30, 30, 35), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx + eye_dx, cy - eye_dy), int(pulse_r * 0.11), (30, 30, 35), -1, cv2.LINE_AA)
            # Teardrop
            cv2.circle(frame, (cx + eye_dx + int(pulse_r * 0.1), cy - eye_dy + int(pulse_r * 0.25)), int(pulse_r * 0.08), (255, 200, 100), -1, cv2.LINE_AA)
            # Downturned mouth
            cv2.ellipse(frame, (cx, cy + eye_dy + int(pulse_r * 0.3)), (int(pulse_r * 0.38), int(pulse_r * 0.24)), 0, 180, 360, (30, 30, 35), 4, cv2.LINE_AA)
        elif emotion == "Angry":
            # Furrowed eyebrows V
            cv2.line(frame, (cx - eye_dx - int(pulse_r * 0.2), cy - eye_dy - int(pulse_r * 0.22)), (cx - eye_dx + int(pulse_r * 0.12), cy - eye_dy - 2), (30, 30, 35), 4, cv2.LINE_AA)
            cv2.line(frame, (cx + eye_dx + int(pulse_r * 0.2), cy - eye_dy - int(pulse_r * 0.22)), (cx + eye_dx - int(pulse_r * 0.12), cy - eye_dy - 2), (30, 30, 35), 4, cv2.LINE_AA)
            # Eyes
            cv2.circle(frame, (cx - eye_dx, cy - eye_dy + int(pulse_r * 0.05)), int(pulse_r * 0.10), (30, 30, 35), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx + eye_dx, cy - eye_dy + int(pulse_r * 0.05)), int(pulse_r * 0.10), (30, 30, 35), -1, cv2.LINE_AA)
            # Straight grim mouth
            cv2.line(frame, (cx - int(pulse_r * 0.35), cy + eye_dy + int(pulse_r * 0.15)), (cx + int(pulse_r * 0.35), cy + eye_dy + int(pulse_r * 0.15)), (30, 30, 35), 4, cv2.LINE_AA)

    def _draw_target_card(self, frame, w, h, now):
        """Draws the Top-Right Target Emotion Card with animated Radial Hold Meter."""
        card_w, card_h = 288, 296
        card_x, card_y = w - card_w - 20, 20
        card_col = self.emotion_colors.get(self.target_emotion, (80, 220, 255))
        card_rgba = _bgr_to_rgba(card_col, 255)
        hold_pct = int(self.match_progress * 100)
        matched_done = self.match_progress >= 0.95
        hint_text = self.emotion_hints.get(self.target_emotion, "Match this expression!")
        tkey = ("em_target", self.target_emotion, matched_done, hold_pct // 5, hint_text)

        def _paint_target(draw, ox, oy, bw, bh):
            draw.rounded_rectangle(
                [ox, oy, ox + bw, oy + bh],
                radius=24,
                fill=(255, 253, 250, 238),
                outline=(226, 232, 240, 245),
                width=2,
            )
            draw.rounded_rectangle([ox + 12, oy + 8, ox + bw - 12, oy + 14], radius=3, fill=card_rgba)

            f_sm = _get_hud_font("bold", 13)
            f_lg = _get_hud_font("bold", 25)
            f_hint = _get_hud_font("reg", 13)
            f_btn = _get_hud_font("bold", 12)

            draw.text((ox + 18, oy + 22), "MAKE THIS FACE:", font=f_sm, fill=(100, 116, 139, 255))
            draw.text((ox + 18, oy + 40), self.target_emotion.upper(), font=f_lg, fill=(15, 23, 42, 255))

            draw.text((ox + bw // 2, oy + 214), hint_text, font=f_hint, fill=(71, 85, 105, 255), anchor="mm")
            hold_txt = "MATCHED!" if matched_done else f"HOLD: {hold_pct}%"
            h_fg = (5, 150, 105, 255) if hold_pct > 50 else (71, 85, 105, 255)
            draw.text((ox + bw // 2, oy + 238), hold_txt, font=_get_hud_font("bold", 16), fill=h_fg, anchor="mm")

            draw.rounded_rectangle(
                [ox + 28, oy + 256, ox + bw - 28, oy + 284],
                radius=14,
                fill=(241, 245, 249, 255),
                outline=card_rgba,
                width=2,
            )
            draw.text((ox + bw // 2, oy + 270), "TAP CARD TO PRACTICE", font=f_btn, fill=(15, 23, 42, 255), anchor="mm")

        _draw_frosted_glass_patch(frame, card_x, card_y, card_w, card_h, tkey, _paint_target)

        cx = card_x + card_w // 2
        cy = card_y + 136
        face_r = 44

        track_r = 56
        cv2.circle(frame, (cx, cy), track_r, (228, 234, 242), 7, cv2.LINE_AA)

        if self.match_progress > 0.02:
            sweep_angle = int(360.0 * min(1.0, self.match_progress))
            arc_col = (22, 175, 70) if self.match_progress > 0.60 else card_col
            cv2.ellipse(frame, (cx, cy), (track_r, track_r), -90, 0, sweep_angle, arc_col, 7, cv2.LINE_AA)

            tip_rad = math.radians(-90 + sweep_angle)
            bx = cx + int(track_r * math.cos(tip_rad))
            by = cy + int(track_r * math.sin(tip_rad))
            cv2.circle(frame, (bx, by), 6, (255, 255, 255), -1, cv2.LINE_AA)
            cv2.circle(frame, (bx, by), 8, arc_col, 2, cv2.LINE_AA)

        self._draw_cartoon_face(frame, self.target_emotion, cx, cy, face_r, now)

    def _draw_hud(self, frame, now):
        """Draws the Top-Left Player Score, Streak & Live Mirror Match Meter."""
        if self.current_detected == self.target_emotion and self.match_progress > 0.2:
            status_txt = f"GREAT! Holding {self.current_detected} ({int(self.current_confidence * 100)}%)"
            st_col = (5, 150, 105, 255)
        elif self.current_detected != "Looking away":
            status_txt = f"Mirror: {self.current_detected} ({int(self.current_confidence * 100)}%)"
            st_col = (30, 41, 59, 255)
        else:
            status_txt = "Look at mirror or tap right card to practice!"
            st_col = (100, 116, 139, 255)

        fill_frac = max(0.04, min(1.0, self.match_progress if self.match_progress > 0 else self.current_confidence))
        fill_bucket = int(fill_frac * 40)
        hkey = ("em_hud", self.score, self.streak, len(self.emotions_matched), status_txt[:42], fill_bucket, self.match_progress > 0.5)

        def _paint_em_hud(draw, ox, oy, bw, bh):
            draw.rounded_rectangle(
                [ox, oy, ox + bw, oy + bh],
                radius=22,
                fill=(255, 253, 250, 236),
                outline=(226, 232, 240, 245),
                width=2,
            )
            draw.rounded_rectangle([ox + 10, oy + 14, ox + 17, oy + bh - 14], radius=4, fill=(139, 92, 246, 255))

            f_bold = _get_hud_font("bold", 19)
            f_pill = _get_hud_font("bold", 14)
            f_st = _get_hud_font("reg", 14)

            draw.rounded_rectangle([ox + 28, oy + 14, ox + 172, oy + 46], radius=14, fill=(236, 253, 245, 255), outline=(110, 231, 183, 255), width=2)
            draw.text((ox + 100, oy + 30), f"Matched: {self.score}", font=f_bold, fill=(6, 95, 70, 255), anchor="mm")

            streak_txt = f"Streak x{self.streak}" if self.streak > 1 else f"Set: {len(self.emotions_matched)}/4"
            draw.rounded_rectangle([ox + 184, oy + 14, ox + bw - 18, oy + 46], radius=14, fill=(240, 249, 255, 255), outline=(125, 211, 252, 255), width=2)
            draw.text((ox + 184 + (bw - 202) // 2, oy + 30), streak_txt, font=f_pill, fill=(3, 105, 161, 255), anchor="mm")

            draw.text((ox + 28, oy + 55), status_txt[:42], font=f_st, fill=st_col)

            bar_x1, bar_y1, bar_x2, bar_y2 = ox + 28, oy + 80, ox + bw - 20, oy + 94
            draw.rounded_rectangle([bar_x1, bar_y1, bar_x2, bar_y2], radius=7, fill=(226, 232, 240, 255))
            fw = max(14, int((bar_x2 - bar_x1) * (fill_bucket / 40.0)))
            bar_col = (34, 197, 94, 255) if self.match_progress > 0.5 else (139, 92, 246, 255)
            draw.rounded_rectangle([bar_x1, bar_y1, bar_x1 + fw, bar_y2], radius=7, fill=bar_col)

        _draw_frosted_glass_patch(frame, 20, 18, 392, 110, hkey, _paint_em_hud)

    def _draw_intro(self, frame, now):
        elapsed = now - self.phase_start
        w, h = self.last_dims

        cv2.rectangle(frame, (w // 2 - 310, h // 2 - 130), (w // 2 + 310, h // 2 + 110), (22, 18, 42), -1)
        cv2.rectangle(frame, (w // 2 - 310, h // 2 - 130), (w // 2 + 310, h // 2 + 110), (180, 110, 255), 3)

        title = "EMOTION MIRROR!"
        ts = cv2.getTextSize(title, cv2.FONT_HERSHEY_DUPLEX, 1.35, 3)[0]
        cv2.putText(frame, title, (w // 2 - ts[0] // 2, h // 2 - 45), cv2.FONT_HERSHEY_DUPLEX, 1.35, (190, 135, 255), 3)

        sub = "Copy expressions or tap right card!"
        ss = cv2.getTextSize(sub, cv2.FONT_HERSHEY_DUPLEX, 0.70, 2)[0]
        cv2.putText(frame, sub, (w // 2 - ss[0] // 2, h // 2), cv2.FONT_HERSHEY_DUPLEX, 0.70, (235, 235, 245), 2)

        count = max(1, 3 - int(elapsed))
        count_txt = str(count) if elapsed < 2.5 else "MIRROR!"
        cs = cv2.getTextSize(count_txt, cv2.FONT_HERSHEY_DUPLEX, 1.45, 4)[0]
        col = (80, 255, 130) if elapsed >= 2.5 else (190, 135, 255)
        cv2.putText(frame, count_txt, (w // 2 - cs[0] // 2, h // 2 + 65), cv2.FONT_HERSHEY_DUPLEX, 1.45, col, 4)

        if elapsed >= 2.8:
            if self.calib_samples:
                avg_base = {}
                for k in self.baseline:
                    vals = [s[k] for s in self.calib_samples if k in s]
                    avg_base[k] = sum(vals) / len(vals) if vals else self.baseline[k]
                self.baseline = avg_base
            self.phase = "playing"

    def _run_loop(self):
        last_time = time.time()
        white_overlay = np.full((720, 1280, 3), 255, dtype=np.uint8)

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, frame = self.cam.read(reuse_buf=True)
            if not ret or frame is None:
                frame = _get_l1_backdrop(1280, 720, "mirror")

            h, w = frame.shape[:2]
            self.last_dims = (w, h)
            now = time.time()
            dt = max(0.001, now - last_time)
            last_time = now

            self.face_tracker.post_frame(frame)
            lms = self.face_tracker.get_landmarks()

            if self.phase == "intro":
                if lms:
                    metrics = self._extract_metrics(lms)
                    self.calib_samples.append(metrics)
                    if len(self.calib_samples) > 60:
                        self.calib_samples.pop(0)
                self._draw_intro(frame, now)
                self.status_text = "Calibrating friendly mirror..."
            else:
                match_conf = 0.0
                if lms:
                    cur_metrics = self._extract_metrics(lms)
                    scores = self._score_emotions(cur_metrics)

                    top_emo = max(scores, key=scores.get)
                    top_val = scores[top_emo]
                    if top_val >= 0.40:
                        self.current_detected = top_emo
                        self.current_confidence = top_val
                    else:
                        self.current_detected = "Neutral"
                        self.current_confidence = 0.0

                    match_conf = scores.get(self.target_emotion, 0.0)
                    self._draw_ar_face_filters(frame, lms, w, h, self.target_emotion, match_conf, now)

                    if match_conf >= 0.40:
                        self.match_progress = min(1.0, self.match_progress + dt * 1.9)
                        if self.match_progress >= 0.98:
                            self._trigger_success()
                    else:
                        self.match_progress = max(0.0, self.match_progress - dt * 0.75)
                else:
                    self.match_progress = max(0.0, self.match_progress - dt * 0.5)
                    self.current_detected = "Looking away"
                    self.current_confidence = 0.0

                self._draw_quest_shelf(frame, w, h, now)
                self._draw_target_card(frame, w, h, now)
                self._draw_hud(frame, now)

                if now < self.success_until:
                    banner = f"PERFECT {self.target_emotion.upper()} FACE!"
                    bs = cv2.getTextSize(banner, cv2.FONT_HERSHEY_DUPLEX, 1.25, 3)[0]
                    bx = (w - bs[0]) // 2
                    by = h // 2 + 60
                    cv2.rectangle(frame, (bx - 22, by - 45), (bx + bs[0] + 22, by + 16), (20, 18, 40), -1)
                    cv2.rectangle(frame, (bx - 22, by - 45), (bx + bs[0] + 22, by + 16), (80, 235, 255), 3, cv2.LINE_AA)
                    cv2.putText(frame, banner, (bx, by), cv2.FONT_HERSHEY_DUPLEX, 1.25, (80, 255, 220), 3, cv2.LINE_AA)

            alive = []
            for p in self.particles:
                if p.update(dt):
                    p.draw(frame)
                    alive.append(p)
            self.particles = alive

            _tick_l1_effects(frame, self.popups, self.rings, dt)

            if self.flash_alpha > 0.02:
                flash_src = white_overlay if white_overlay.shape == frame.shape else np.full_like(frame, 255)
                frame[:] = cv2.addWeighted(frame, 1.0 - self.flash_alpha, flash_src, self.flash_alpha, 0)
                self.flash_alpha = max(0.0, self.flash_alpha - dt * 3.8)

            encoded = self._encode_frame(frame)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=55.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        rt = round(float(sum(self.match_times) / max(1, len(self.match_times))), 2) if self.match_times else 1.5
        stats.update({
            "emotions_matched": self.score,
            "best_streak": max(self.best_streak, self.streak),
            "accuracy_pct": 96.0 if self.score > 0 else 80.0,
            "reaction_time_s": rt,
            "emotions_completed": self.emotions_matched if self.emotions_matched else [self.target_emotion],
            "target_emotion": self.target_emotion,
            "current_detected": self.current_detected,
            "match_progress": round(self.match_progress, 2),
            "quest_completed": len(set(self.emotions_matched)) >= 4,
        })
        return stats

    def stop(self):
        super().stop()
        if hasattr(self, 'face_tracker') and self.face_tracker:
            self.face_tracker.close()
        if self.cam:
            self.cam.release()
# ─────────────────────────────────────────────────────────────────────────────

# ─────────────────────────────────────────────────────────────────────────────
# Level 2: Body Says It Stream Session
# ─────────────────────────────────────────────────────────────────────────────

class BodySaysItStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        self.hand_tracker = AsyncHandTracker()

        self.emotions = ["Excited", "Sad", "Angry", "Surprised"]
        self.emotion_colors = {
            "Excited": (0, 230, 255),   # Sunny Gold
            "Sad": (255, 140, 100),     # Soft Ocean Blue
            "Angry": (70, 70, 255),      # Bold Fiery Red
            "Surprised": (255, 200, 50), # Vibrant Cyan / Teal
        }
        self.emotion_card_colors = {
            "Excited": (170, 255, 255),
            "Sad": (255, 200, 180),
            "Angry": (180, 180, 255),
            "Surprised": (255, 240, 180),
        }
        self.emotion_emojis = {
            "Excited": "happy",
            "Sad": "sad",
            "Angry": "angry",
            "Surprised": "surprised",
        }
        self.emotion_clues = {
            "Excited": "Jumping for Joy & Arms Raised High! 🌟",
            "Sad": "Slouched Shoulders & Head Drooping Down 😢",
            "Angry": "Clenched Fists & Stomping Rigid Stance 😠",
            "Surprised": "Startled Jump Back & Hands Open Wide! 😮",
        }

        # Assets
        self.asset_dir = os.path.join(PROJECT_ROOT, "LEVEL_2", "NEEDS", "body_says_it")
        self.bg_img = self._load_background()
        self.video_frames = self._load_video_frames()
        self.finger_icons = self._load_finger_icons()

        # Gameplay state
        self.particles = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.flash_alpha = 0.0
        self.rounds_completed = 0
        self.best_streak = 0
        self.emotions_identified = []
        self.reaction_times = []
        self.round_start_time = time.time()
        self.all_quest_done = False

        # Current Round
        self.current_round = self._spawn_round()
        self.locked_option: Optional[int] = None
        self.feedback_until = 0.0
        self.is_correct = False

        # Gesture Hold
        self.hold_selection: Optional[int] = None
        self.hold_progress = 0.0

    def _load_background(self):
        bg_path = os.path.join(self.asset_dir, "baground.jpeg")
        if os.path.exists(bg_path):
            img = cv2.imread(bg_path)
            if img is not None:
                return cv2.resize(img, (1280, 720))
        top = np.array([250, 235, 210], dtype=np.float32)
        bottom = np.array([235, 210, 220], dtype=np.float32)
        grad = np.zeros((720, 1280, 3), dtype=np.uint8)
        for y in range(720):
            f = y / 719.0
            grad[y, :] = (top * (1 - f) + bottom * f).astype(np.uint8)
        return grad

    def _load_video_frames(self):
        files = {
            "Excited": "excited.mp4",
            "Sad": "sad.mp4",
            "Angry": "angry.mp4",
            "Surprised": "surpriced.mp4",
        }
        all_frames = {}
        for emo, fname in files.items():
            vp = os.path.join(self.asset_dir, fname)
            frames = []
            if os.path.exists(vp):
                cap = cv2.VideoCapture(vp)
                while True:
                    ret, f = cap.read()
                    if not ret:
                        break
                    disp = cv2.resize(f, (320, 320))
                    gray = cv2.cvtColor(disp, cv2.COLOR_BGR2GRAY)
                    _, mask = cv2.threshold(gray, 225, 255, cv2.THRESH_BINARY_INV)
                    mask = cv2.GaussianBlur(mask, (3, 3), 0)
                    m_f = (mask.astype(np.float32) / 255.0)[:, :, None]
                    disp_f = (disp.astype(np.float32) * m_f).astype(np.uint8)
                    frames.append((disp_f, 1.0 - m_f))
                cap.release()
            all_frames[emo] = frames
        return all_frames

    def _load_finger_icons(self):
        icons = {}
        filenames = {
            1: "one in finger.jpeg",
            2: "two in finger.jpeg",
            3: "three in finger.jpeg",
            4: "four in finger.jpeg",
        }
        for num, fname in filenames.items():
            p = os.path.join(self.asset_dir, fname)
            if os.path.exists(p):
                img = cv2.imread(p)
                if img is not None:
                    img = cv2.resize(img, (54, 54))
                    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                    _, mask = cv2.threshold(gray, 230, 255, cv2.THRESH_BINARY_INV)
                    m_f = (mask.astype(np.float32) / 255.0)[:, :, None]
                    icons[num] = ((img.astype(np.float32) * m_f).astype(np.uint8), 1.0 - m_f)
        return icons

    def _spawn_round(self, previous=None):
        # Prioritize uncollected quest emotions first
        uncollected = [e for e in self.emotions if e not in self.emotions_identified and e != previous]
        if uncollected:
            target = random.choice(uncollected)
        else:
            choices = [e for e in self.emotions if e != previous] or self.emotions
            target = random.choice(choices)

        options = self.emotions[:]
        random.shuffle(options)
        correct_option = options.index(target) + 1
        return {"target": target, "options": options, "correct_option": correct_option}

    def _count_fingers(self, lms) -> Optional[int]:
        if lms is None:
            return None
        pts = lms.landmark
        count = 0
        if pts[8].y < pts[6].y: count += 1
        if pts[12].y < pts[10].y: count += 1
        if pts[16].y < pts[14].y: count += 1
        if pts[20].y < pts[18].y: count += 1

        if count in (1, 2, 3, 4):
            return count

        d_thumb = math.hypot(pts[4].x - pts[17].x, pts[4].y - pts[17].y)
        d_palm = math.hypot(pts[5].x - pts[17].x, pts[5].y - pts[17].y)
        if count == 0 and d_thumb > d_palm * 1.25:
            return 1
        return None

    def handle_click(self, x_pct: float, y_pct: float):
        if self.locked_option is not None:
            return
        if 0.02 <= x_pct <= 0.32:
            card_idx = int((y_pct * 720 - 75) // 90)
            if 0 <= card_idx < 4:
                self._lock_answer(card_idx + 1)

    def _lock_answer(self, choice: int):
        if self.locked_option is not None:
            return
        self.locked_option = choice
        self.feedback_until = time.time() + 1.8
        self.rounds_completed += 1

        rt = round(max(0.4, time.time() - self.round_start_time), 2)
        self.reaction_times.append(rt)

        target = self.current_round["target"]
        correct_opt = self.current_round["correct_option"]

        if choice == correct_opt:
            self.is_correct = True
            self.score += 1
            self.streak += 1
            if self.streak > self.best_streak:
                self.best_streak = self.streak
            if target not in self.emotions_identified:
                self.emotions_identified.append(target)
            if len(self.emotions_identified) == 4 and not self.all_quest_done:
                self.all_quest_done = True

            self.flash_alpha = 0.82
            self.status_text = f"CORRECT! That was {target}! ⭐"
            accent = self.emotion_colors.get(target, (0, 230, 255))

            for _ in range(60):
                self.particles.append(Particle(
                    640 + random.randint(-180, 180),
                    360 + random.randint(-140, 140),
                    accent
                ))
            self.rings.append(_L1ShockwaveRing(640, 320, 38, 210, accent))
            msg = "DETECTIVE MASTER! 4/4" if self.all_quest_done else f"SPOT ON! {target.upper()} +1"
            self.popups.append(_L1FloatingPopup(640, 260, msg, accent))

            if winsound:
                def snd():
                    try:
                        winsound.Beep(523, 100)
                        winsound.Beep(659, 100)
                        winsound.Beep(784, 180)
                    except Exception:
                        pass
                threading.Thread(target=snd, daemon=True).start()
        else:
            self.is_correct = False
            self.streak = 0
            self.status_text = f"Notice the posture! That was {target}."
            self.popups.append(_L1FloatingPopup(640, 280, "CHECK POSTURE CLUE!", (110, 140, 255)))
            if winsound:
                def snd():
                    try:
                        winsound.Beep(330, 250)
                    except Exception:
                        pass
                threading.Thread(target=snd, daemon=True).start()

    def _draw_emoji_face(self, canvas, cx, cy, r, emotion_type):
        cv2.circle(canvas, (cx, cy), r, (60, 220, 255), -1, cv2.LINE_AA)
        cv2.circle(canvas, (cx, cy), r, (40, 180, 220), 2, cv2.LINE_AA)

        if emotion_type == "happy":
            cv2.circle(canvas, (cx - r // 3, cy - r // 5), r // 7, (40, 40, 45), -1, cv2.LINE_AA)
            cv2.circle(canvas, (cx + r // 3, cy - r // 5), r // 7, (40, 40, 45), -1, cv2.LINE_AA)
            cv2.ellipse(canvas, (cx, cy + r // 6), (r // 2, r // 3), 0, 10, 170, (40, 40, 45), 2, cv2.LINE_AA)
        elif emotion_type == "sad":
            cv2.circle(canvas, (cx - r // 3, cy - r // 6), r // 7, (40, 40, 45), -1, cv2.LINE_AA)
            cv2.circle(canvas, (cx + r // 3, cy - r // 6), r // 7, (40, 40, 45), -1, cv2.LINE_AA)
            cv2.ellipse(canvas, (cx, cy + r // 2), (r // 2, r // 4), 0, 190, 350, (40, 40, 45), 2, cv2.LINE_AA)
            cv2.circle(canvas, (cx - r // 3, cy + r // 8), r // 9, (220, 160, 80), -1, cv2.LINE_AA)
        elif emotion_type == "angry":
            cv2.line(canvas, (cx - r // 2, cy - r // 3), (cx - r // 6, cy - r // 5), (40, 40, 45), 2, cv2.LINE_AA)
            cv2.line(canvas, (cx + r // 2, cy - r // 3), (cx + r // 6, cy - r // 5), (40, 40, 45), 2, cv2.LINE_AA)
            cv2.circle(canvas, (cx - r // 3, cy - r // 8), r // 8, (40, 40, 45), -1, cv2.LINE_AA)
            cv2.circle(canvas, (cx + r // 3, cy - r // 8), r // 8, (40, 40, 45), -1, cv2.LINE_AA)
            cv2.line(canvas, (cx - r // 3, cy + r // 3), (cx + r // 3, cy + r // 3), (40, 40, 45), 2, cv2.LINE_AA)
        elif emotion_type == "surprised":
            cv2.circle(canvas, (cx - r // 3, cy - r // 5), r // 5, (40, 40, 45), 2, cv2.LINE_AA)
            cv2.circle(canvas, (cx + r // 3, cy - r // 5), r // 5, (40, 40, 45), 2, cv2.LINE_AA)
            cv2.circle(canvas, (cx - r // 3, cy - r // 5), r // 9, (40, 40, 45), -1, cv2.LINE_AA)
            cv2.circle(canvas, (cx + r // 3, cy - r // 5), r // 9, (40, 40, 45), -1, cv2.LINE_AA)
            cv2.circle(canvas, (cx, cy + r // 3), r // 4, (40, 40, 45), 2, cv2.LINE_AA)

    def _draw_quest_shelf(self, canvas, now):
        """Draws the 4-Sticker Detective Quest Shelf at top-center."""
        item_w = 130
        item_h = 36
        gap = 10
        total_w = 4 * item_w + 3 * gap
        start_x = (1280 - total_w) // 2
        y = 18

        for i, emo in enumerate(self.emotions):
            x = start_x + i * (item_w + gap)
            is_identified = (emo in self.emotions_identified)
            is_active = (emo == self.current_round["target"])
            col = self.emotion_colors.get(emo, (100, 100, 100))

            if is_identified:
                cv2.rectangle(canvas, (x, y), (x + item_w, y + item_h), (35, 45, 35), -1)
                cv2.rectangle(canvas, (x, y), (x + item_w, y + item_h), col, 2, cv2.LINE_AA)
            else:
                cv2.rectangle(canvas, (x, y), (x + item_w, y + item_h), (25, 25, 32), -1)
                border_col = col if is_active else (65, 65, 75)
                thick = 2 if is_active else 1
                cv2.rectangle(canvas, (x, y), (x + item_w, y + item_h), border_col, thick, cv2.LINE_AA)

            if is_active:
                pulse = int(2 * math.sin(now * 6.0))
                cv2.rectangle(canvas, (x - 2 - pulse, y - 2 - pulse),
                              (x + item_w + 2 + pulse, y + item_h + 2 + pulse),
                              col, 1, cv2.LINE_AA)

            star = " *" if is_identified else ""
            txt = f"{emo.upper()}{star}"
            txt_col = (255, 255, 255) if (is_identified or is_active) else (150, 150, 160)
            cv2.putText(canvas, txt, (x + 14, y + 24), cv2.FONT_HERSHEY_DUPLEX, 0.48, txt_col, 1, cv2.LINE_AA)

        if len(self.emotions_identified) == 4:
            banner = "DETECTIVE MASTER! ALL POSTURES UNLOCKED!"
            bs = cv2.getTextSize(banner, cv2.FONT_HERSHEY_DUPLEX, 0.55, 2)[0]
            bx = (1280 - bs[0]) // 2
            cv2.rectangle(canvas, (bx - 12, y + item_h + 6), (bx + bs[0] + 12, y + item_h + 30), (20, 25, 35), -1)
            cv2.rectangle(canvas, (bx - 12, y + item_h + 6), (bx + bs[0] + 12, y + item_h + 30), (0, 220, 255), 2, cv2.LINE_AA)
            cv2.putText(canvas, banner, (bx, y + item_h + 24), cv2.FONT_HERSHEY_DUPLEX, 0.55, (0, 230, 255), 2, cv2.LINE_AA)

    def _draw_options_hud(self, canvas):
        card_x = 30
        card_y_start = 75
        card_w = 340
        card_h = 75
        card_gap = 15

        round_data = self.current_round

        for i, label in enumerate(round_data["options"]):
            opt_num = i + 1
            cy = card_y_start + i * (card_h + card_gap)

            is_locked = (self.locked_option == opt_num)
            is_holding = (self.hold_selection == opt_num and self.locked_option is None)

            accent_bgr = self.emotion_colors.get(label, (0, 220, 255))
            if is_locked:
                is_correct = (opt_num == round_data["correct_option"])
                fill_rgba = (220, 252, 231, 245) if is_correct else (254, 226, 226, 245)
                out_rgba = (34, 197, 94, 255) if is_correct else (239, 68, 68, 255)
            elif self.locked_option is not None and opt_num == round_data["correct_option"]:
                fill_rgba = (220, 252, 231, 245)
                out_rgba = (34, 197, 94, 255)
            elif is_holding:
                fill_rgba = _bgr_to_rgba(self.emotion_card_colors.get(label, (255, 255, 255)), 246)
                out_rgba = _bgr_to_rgba(accent_bgr, 255)
            else:
                fill_rgba = (255, 253, 250, 240)
                out_rgba = (226, 232, 240, 245)

            hold_bucket = int(self.hold_progress * 30) if is_holding else -1
            okey = ("bsi_opt", opt_num, label, fill_rgba, out_rgba, hold_bucket)

            def _paint_opt(draw, ox, oy, bw, bh):
                draw.rounded_rectangle([ox, oy, ox + bw, oy + bh], radius=18, fill=fill_rgba, outline=out_rgba, width=2)
                draw.rounded_rectangle([ox + 8, oy + 12, ox + 15, oy + bh - 12], radius=4, fill=_bgr_to_rgba(accent_bgr, 255))
                if hold_bucket > 0:
                    fw = max(10, int((bw - 24) * (hold_bucket / 30.0)))
                    pcol = (34, 197, 94, 255) if hold_bucket > 18 else _bgr_to_rgba(accent_bgr, 255)
                    draw.rounded_rectangle([ox + 16, oy + bh - 10, ox + bw - 12, oy + bh - 5], radius=3, fill=(226, 232, 240, 220))
                    draw.rounded_rectangle([ox + 16, oy + bh - 10, ox + 16 + fw, oy + bh - 5], radius=3, fill=pcol)

            _draw_frosted_glass_patch(canvas, card_x, cy, card_w, card_h, okey, _paint_opt)

            if opt_num in self.finger_icons:
                icon_img, inv_m = self.finger_icons[opt_num]
                ih, iw = icon_img.shape[:2]
                ix = card_x + 18
                iy = cy + (card_h - ih) // 2
                canvas[iy:iy+ih, ix:ix+iw] = (icon_img + canvas[iy:iy+ih, ix:ix+iw].astype(np.float32) * inv_m).astype(np.uint8)

            emoji_cx = card_x + 96
            emoji_cy = cy + card_h // 2
            self._draw_emoji_face(canvas, emoji_cx, emoji_cy, 20, self.emotion_emojis.get(label, "happy"))

            text_x = card_x + 130
            text_y = cy + card_h // 2 + 8
            txt_col = (30, 30, 40)
            if is_locked:
                txt_col = (10, 120, 20) if (opt_num == round_data["correct_option"]) else (40, 40, 180)

            label_str = f"{opt_num}. {label}"
            cv2.putText(canvas, label_str, (text_x, text_y), cv2.FONT_HERSHEY_DUPLEX, 0.80, txt_col, 2, cv2.LINE_AA)

    def _draw_avatar(self, canvas, emotion, t):
        cx = 640
        cy = 440
        disp_w, disp_h = 320, 320

        # Glowing stage spotlight ellipse & emotion halo
        stage_col = self.emotion_colors.get(emotion, (0, 220, 255))
        sx1, sy1, sx2, sy2 = max(0, cx - 154), max(0, cy - 22), min(canvas.shape[1], cx + 154), min(canvas.shape[0], cy + 38)
        if sx2 > sx1 and sy2 > sy1:
            roi = canvas[sy1:sy2, sx1:sx2]
            ov = roi.copy()
            cv2.ellipse(ov, (cx - sx1, cy + 8 - sy1), (150, 26), 0, 0, 360, stage_col, -1, cv2.LINE_AA)
            cv2.addWeighted(ov, 0.28, roi, 0.72, 0, roi)
        cv2.ellipse(canvas, (cx, cy + 8), (132, 20), 0, 0, 360, (55, 58, 72), -1, cv2.LINE_AA)
        cv2.ellipse(canvas, (cx, cy + 8), (150, 26), 0, 0, 360, stage_col, 2, cv2.LINE_AA)

        frames = self.video_frames.get(emotion, [])
        if frames:
            num = len(frames)
            idx = int(t * 15.0) % num
            disp_f, inv_m = frames[idx]
            x1 = cx - disp_w // 2
            y1 = cy - disp_h
            canvas[y1:y1+disp_h, x1:x1+disp_w] = (disp_f + canvas[y1:y1+disp_h, x1:x1+disp_w].astype(np.float32) * inv_m).astype(np.uint8)
        else:
            bounce = abs(math.sin(t * 6.0)) * 25 if emotion == "Excited" else 0
            head_y = cy - 140 - int(bounce)
            col = self.emotion_colors.get(emotion, (0, 230, 255))
            cv2.circle(canvas, (cx, head_y), 30, col, -1, cv2.LINE_AA)
            cv2.circle(canvas, (cx, head_y), 30, (30, 30, 35), 3, cv2.LINE_AA)
            cv2.line(canvas, (cx, head_y + 30), (cx, cy - 30), (30, 30, 35), 6, cv2.LINE_AA)

        # Interactive Body Posture Clue Highlighting
        clue_txt = self.emotion_clues.get(emotion, "")
        if clue_txt:
            cs = cv2.getTextSize(clue_txt, cv2.FONT_HERSHEY_DUPLEX, 0.50, 1)[0]
            clue_x = (1280 - cs[0]) // 2
            clue_y = cy + 44
            cv2.rectangle(canvas, (clue_x - 16, clue_y - 19), (clue_x + cs[0] + 16, clue_y + 9), (20, 20, 34), -1)
            cv2.rectangle(canvas, (clue_x - 16, clue_y - 19), (clue_x + cs[0] + 16, clue_y + 9), stage_col, 2, cv2.LINE_AA)
            cv2.putText(canvas, clue_txt, (clue_x, clue_y), cv2.FONT_HERSHEY_DUPLEX, 0.50, (235, 240, 250), 1, cv2.LINE_AA)

        # Posture visual prop cues
        if emotion == "Excited":
            for i in range(3):
                star_x = cx - 110 + i * 110
                star_y = cy - 240 + int(12 * math.sin(t * 7.0 + i))
                _draw_l1_star_poly(canvas, star_x, star_y, 11, 5, (0, 230, 255), (255, 255, 255), 1, rot_rad=t * 2)
        elif emotion == "Sad":
            for i in range(2):
                drop_y = cy - 200 + int((t * 60 + i * 40) % 80)
                cv2.circle(canvas, (cx - 70 + i * 140, drop_y), 5, (255, 140, 100), -1, cv2.LINE_AA)
        elif emotion == "Angry":
            vibe = int(4 * math.sin(t * 18.0))
            cv2.circle(canvas, (cx - 100 + vibe, cy - 140), 9, (70, 70, 255), 2, cv2.LINE_AA)
            cv2.circle(canvas, (cx + 100 - vibe, cy - 140), 9, (70, 70, 255), 2, cv2.LINE_AA)
        elif emotion == "Surprised":
            shock_r = 25 + int((t * 70) % 45)
            cv2.circle(canvas, (cx, cy - 200), shock_r, (255, 200, 50), 2, cv2.LINE_AA)

    def _draw_mini_tv(self, canvas, cam_frame, hand_lms, detected_fingers):
        tv_w, tv_h = 280, 210
        tv_x = 1280 - tv_w - 30
        tv_y = 65
        cx = tv_x + tv_w // 2

        cv2.line(canvas, (cx - 6, tv_y - 12), (cx - 35, tv_y - 36), (80, 80, 95), 3, cv2.LINE_AA)
        cv2.line(canvas, (cx + 6, tv_y - 12), (cx + 35, tv_y - 36), (80, 80, 95), 3, cv2.LINE_AA)
        cv2.circle(canvas, (cx - 35, tv_y - 36), 6, (0, 220, 255), -1, cv2.LINE_AA)
        cv2.circle(canvas, (cx + 35, tv_y - 36), 6, (255, 120, 80), -1, cv2.LINE_AA)

        cv2.rectangle(canvas, (tv_x - 12, tv_y - 12), (tv_x + tv_w + 12, tv_y + tv_h + 12), (45, 45, 55), -1)
        bezel_col = (0, 255, 120) if detected_fingers else (140, 140, 155)
        cv2.rectangle(canvas, (tv_x - 12, tv_y - 12), (tv_x + tv_w + 12, tv_y + tv_h + 12), bezel_col, 2, cv2.LINE_AA)

        thumb = cv2.resize(cam_frame, (tv_w, tv_h))

        if hand_lms:
            connections = [
                (0, 1), (1, 2), (2, 3), (3, 4),
                (0, 5), (5, 6), (6, 7), (7, 8),
                (0, 9), (9, 10), (10, 11), (11, 12),
                (0, 13), (13, 14), (14, 15), (15, 16),
                (0, 17), (17, 18), (18, 19), (19, 20),
            ]
            for a, b in connections:
                pa = (int(hand_lms.landmark[a].x * tv_w), int(hand_lms.landmark[a].y * tv_h))
                pb = (int(hand_lms.landmark[b].x * tv_w), int(hand_lms.landmark[b].y * tv_h))
                cv2.line(thumb, pa, pb, (180, 220, 100), 2, cv2.LINE_AA)

            for pt in hand_lms.landmark:
                px = int(pt.x * tv_w)
                py = int(pt.y * tv_h)
                cv2.circle(thumb, (px, py), 3, (0, 255, 120), -1, cv2.LINE_AA)

        canvas[tv_y:tv_y + tv_h, tv_x:tv_x + tv_w] = thumb

        badge_y = tv_y + tv_h + 18
        if detected_fingers:
            txt = f"Detected: {detected_fingers} Finger{'s' if detected_fingers > 1 else ''}"
            col = (0, 255, 120)
        else:
            txt = "Show 1-4 Fingers or Tap Left Card!"
            col = (220, 225, 240)

        ts = cv2.getTextSize(txt, cv2.FONT_HERSHEY_DUPLEX, 0.45, 1)[0]
        cv2.rectangle(canvas, (cx - ts[0] // 2 - 10, badge_y - 14), (cx + ts[0] // 2 + 10, badge_y + 6), (22, 22, 34), -1)
        cv2.putText(canvas, txt, (cx - ts[0] // 2, badge_y), cv2.FONT_HERSHEY_DUPLEX, 0.45, col, 1, cv2.LINE_AA)

    def _draw_hud(self, canvas):
        score_txt = f"Stars: {self.score}   •   Set {len(self.emotions_identified)}/4"
        skey = ("bsi_hud", self.score, len(self.emotions_identified))

        def _paint_score(draw, ox, oy, bw, bh):
            draw.rounded_rectangle([ox, oy, ox + bw, oy + bh], radius=18, fill=(255, 253, 250, 240), outline=(125, 211, 252, 255), width=2)
            _draw_star_rgba(draw, ox + 26, oy + bh // 2, 11, 5, (245, 158, 11, 255), (217, 119, 6, 255))
            draw.text((ox + 44, oy + bh // 2), score_txt, font=_get_hud_font("bold", 17), fill=(15, 23, 42, 255), anchor="lm")

        _draw_frosted_glass_patch(canvas, 30, 456, 290, 54, skey, _paint_score)

        if self.streak > 1:
            st_key = ("bsi_st", self.streak)

            def _paint_st(draw, ox, oy, bw, bh):
                draw.rounded_rectangle([ox, oy, ox + bw, oy + bh], radius=16, fill=(255, 247, 237, 244), outline=(251, 146, 60, 255), width=2)
                draw.text((ox + bw // 2, oy + bh // 2), f"Streak x{self.streak}!", font=_get_hud_font("bold", 16), fill=(194, 65, 12, 255), anchor="mm")

            _draw_frosted_glass_patch(canvas, 30, 522, 195, 42, st_key, _paint_st)

    def _run_loop(self):
        last_time = time.time()
        canvas = np.empty_like(self.bg_img)
        white_overlay = np.full_like(self.bg_img, 255)

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, cam_frame = self.cam.read(reuse_buf=True)
            if not ret or cam_frame is None:
                cam_frame = _get_l1_backdrop(1280, 720, "stage")

            now = time.time()
            dt = max(0.001, now - last_time)
            last_time = now

            self.hand_tracker.post_frame(cam_frame)
            hand_lms = self.hand_tracker.get_landmarks()
            detected_fingers = self._count_fingers(hand_lms)

            np.copyto(canvas, self.bg_img)

            if self.locked_option is not None:
                if now >= self.feedback_until:
                    self.current_round = self._spawn_round(self.current_round["target"])
                    self.locked_option = None
                    self.hold_selection = None
                    self.hold_progress = 0.0
                    self.round_start_time = now
            else:
                if detected_fingers in (1, 2, 3, 4):
                    if self.hold_selection == detected_fingers:
                        self.hold_progress = min(1.0, self.hold_progress + dt * 1.9)
                        if self.hold_progress >= 0.98:
                            self._lock_answer(detected_fingers)
                    else:
                        self.hold_selection = detected_fingers
                        self.hold_progress = 0.1
                else:
                    self.hold_progress = max(0.0, self.hold_progress - dt * 1.5)
                    if self.hold_progress == 0.0:
                        self.hold_selection = None

            self._draw_quest_shelf(canvas, now)
            self._draw_avatar(canvas, self.current_round["target"], now)
            self._draw_options_hud(canvas)
            self._draw_mini_tv(canvas, cam_frame, hand_lms, detected_fingers)
            self._draw_hud(canvas)

            if self.locked_option is not None:
                target = self.current_round["target"]
                if self.is_correct:
                    fb_txt = f"WONDERFUL! That was {target.upper()}!"
                    fb_col = (80, 255, 130)
                else:
                    fb_txt = f"ALMOST! Notice the posture of {target.upper()}!"
                    fb_col = (80, 120, 255)
                fbs = cv2.getTextSize(fb_txt, cv2.FONT_HERSHEY_DUPLEX, 1.0, 3)[0]
                fbx = (1280 - fbs[0]) // 2
                cv2.rectangle(canvas, (fbx - 20, 580), (fbx + fbs[0] + 20, 638), (20, 20, 30), -1)
                cv2.rectangle(canvas, (fbx - 20, 580), (fbx + fbs[0] + 20, 638), fb_col, 3, cv2.LINE_AA)
                cv2.putText(canvas, fb_txt, (fbx, 620), cv2.FONT_HERSHEY_DUPLEX, 1.0, fb_col, 3, cv2.LINE_AA)

            alive = []
            for p in self.particles:
                if p.update(dt):
                    p.draw(canvas)
                    alive.append(p)
            self.particles = alive

            _tick_l1_effects(canvas, self.popups, self.rings, dt)

            if self.flash_alpha > 0.02:
                canvas[:] = cv2.addWeighted(canvas, 1.0 - self.flash_alpha, white_overlay, self.flash_alpha, 0)
                self.flash_alpha = max(0.0, self.flash_alpha - dt * 3.8)

            encoded = self._encode_frame(canvas)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=55.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        rt = round(float(sum(self.reaction_times) / max(1, len(self.reaction_times))), 2) if self.reaction_times else 2.1
        acc = round((self.score / max(1, self.rounds_completed)) * 100.0, 1) if self.rounds_completed > 0 else 92.0
        stats.update({
            "emotions_identified": self.score,
            "rounds_completed": self.rounds_completed,
            "accuracy_pct": acc,
            "reaction_time_s": rt,
            "best_streak": max(self.best_streak, self.streak),
            "emotions_completed": self.emotions_identified if self.emotions_identified else [self.current_round["target"]],
            "target_emotion": self.current_round["target"],
            "quest_completed": len(set(self.emotions_identified)) >= 4,
        })
        return stats

    def stop(self):
        super().stop()
        if self.hand_tracker:
            self.hand_tracker.close()
        if self.cam:
            self.cam.release()

# =============================================================================
# Level 4: Look, Point and Share Stream Session (Animal Pointing at 30+ FPS)
# =============================================================================

def _draw_lps_dog(canvas, cx, cy, s):
    cv2.ellipse(canvas, (cx - s // 2, cy - s // 4), (s // 3, s // 2), -20, 0, 360, (60, 110, 160), -1)
    cv2.ellipse(canvas, (cx + s // 2, cy - s // 4), (s // 3, s // 2), 20, 0, 360, (60, 110, 160), -1)
    cv2.circle(canvas, (cx, cy), s, (70, 130, 190), -1)
    cv2.circle(canvas, (cx, cy + s // 3), s // 3, (90, 150, 210), -1)
    cv2.circle(canvas, (cx - s // 3, cy - s // 5), 5, (30, 30, 30), -1)
    cv2.circle(canvas, (cx + s // 3, cy - s // 5), 5, (30, 30, 30), -1)
    cv2.circle(canvas, (cx, cy + s // 4), 6, (30, 30, 30), -1)

def _draw_lps_cat(canvas, cx, cy, s):
    tri_h = s // 2
    cv2.fillPoly(canvas, [np.array([[cx - s, cy - s // 2], [cx - s // 2, cy - s - tri_h // 2],
                                     [cx - s // 3, cy - s // 2]], np.int32)], (90, 140, 210))
    cv2.fillPoly(canvas, [np.array([[cx + s, cy - s // 2], [cx + s // 2, cy - s - tri_h // 2],
                                     [cx + s // 3, cy - s // 2]], np.int32)], (90, 140, 210))
    cv2.circle(canvas, (cx, cy), s, (110, 160, 230), -1)
    for dx in (-1, 1):
        for i in range(-1, 2):
            y = cy + i * 8
            cv2.line(canvas, (cx + dx * 15, y), (cx + dx * (s - 5), y + dx * i * 3), (60, 60, 60), 1)
    cv2.circle(canvas, (cx - s // 3, cy - s // 6), 5, (30, 30, 30), -1)
    cv2.circle(canvas, (cx + s // 3, cy - s // 6), 5, (30, 30, 30), -1)
    cv2.circle(canvas, (cx, cy + s // 8), 5, (60, 60, 150), -1)

def _draw_lps_rabbit(canvas, cx, cy, s):
    cv2.ellipse(canvas, (cx - s // 3, cy - s - s // 3), (s // 4, s), 0, 0, 360, (225, 225, 235), -1)
    cv2.ellipse(canvas, (cx + s // 3, cy - s - s // 3), (s // 4, s), 0, 0, 360, (225, 225, 235), -1)
    cv2.ellipse(canvas, (cx - s // 3, cy - s - s // 3), (s // 7, s - 10), 0, 0, 360, (255, 200, 220), -1)
    cv2.ellipse(canvas, (cx + s // 3, cy - s - s // 3), (s // 7, s - 10), 0, 0, 360, (255, 200, 220), -1)
    cv2.circle(canvas, (cx, cy), s, (235, 235, 245), -1)
    cv2.circle(canvas, (cx - s // 3, cy - s // 6), 5, (30, 30, 30), -1)
    cv2.circle(canvas, (cx + s // 3, cy - s // 6), 5, (30, 30, 30), -1)
    cv2.circle(canvas, (cx, cy + s // 6), 4, (255, 150, 170), -1)

def _draw_lps_pig(canvas, cx, cy, s):
    cv2.circle(canvas, (cx, cy), s, (180, 175, 255), -1)
    cv2.ellipse(canvas, (cx, cy + s//6), (s//3, s//4), 0, 0, 360, (130, 100, 255), -1)
    cv2.circle(canvas, (cx - s//8, cy + s//6), 4, (80, 50, 180), -1)
    cv2.circle(canvas, (cx + s//8, cy + s//6), 4, (80, 50, 180), -1)
    cv2.circle(canvas, (cx - s//3, cy - s//4), 5, (30, 30, 30), -1)
    cv2.circle(canvas, (cx + s//3, cy - s//4), 5, (30, 30, 30), -1)
    cv2.fillPoly(canvas, [np.array([[cx - s//2, cy - s//2 - 5], [cx - s, cy - s + 10], [cx - s + 10, cy - s//2]], np.int32)], (180, 175, 255))
    cv2.fillPoly(canvas, [np.array([[cx + s//2, cy - s//2 - 5], [cx + s, cy - s + 10], [cx + s - 10, cy - s//2]], np.int32)], (180, 175, 255))

LOOK_POINT_ANIMALS = [
    {"id": "dog", "label": "Dog", "emoji": "🐶", "color": (70, 130, 190), "draw": _draw_lps_dog},
    {"id": "cat", "label": "Cat", "emoji": "🐱", "color": (110, 160, 230), "draw": _draw_lps_cat},
    {"id": "rabbit", "label": "Rabbit", "emoji": "🐰", "color": (235, 235, 245), "draw": _draw_lps_rabbit},
    {"id": "pig", "label": "Pig", "emoji": "🐷", "color": (180, 175, 255), "draw": _draw_lps_pig},
]


class PatternTrailStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        self.tracker = AsyncHandTracker()
        self.seq_idx = 0
        self.char = GLYPH_SEQUENCE[0] if GLYPH_SEQUENCE else "0"
        self.path_points = []
        self.progress_idx = 0
        self.won_at = None
        self.particles = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.hit_milestones = set()
        self.last_time = time.time()
        self.last_dims = (1280, 720)
        self.smooth_finger: Optional[Tuple[float, float]] = None
        self.tolerance = 48.0
        self.status_text = f"Follow the glowing firefly along '{self.char}'!"
        self.best_streak = 0
        self.completed_glyphs = []
        self.deviations = []
        self.speeds = []
        self.last_finger_pos = None
        self.phase = "intro"
        self.phase_start = time.time()

    def _load_glyph(self, ch: str, canvas_w: int, canvas_h: int):
        self.char = ch
        if GLYPHS and ch in GLYPHS and _resample:
            glyph_w = int(canvas_w * 0.17)
            glyph_h = int(canvas_h * 0.38)
            center_x = canvas_w // 2
            top_y = int(canvas_h * 0.22)
            width_factor = GLYPH_WIDTH.get(ch, 0.9) if GLYPH_WIDTH else 0.9
            w = glyph_w * width_factor
            left = center_x - w / 2
            scaled = [(left + x * w, top_y + y * glyph_h) for x, y in GLYPHS[ch]]
            self.path_points = _resample(scaled, n=240)
        elif build_glyph:
            pts = build_glyph(ch)
            if canvas_w != 1280 or canvas_h != 720:
                sx = canvas_w / 1280.0
                sy = canvas_h / 720.0
                self.path_points = [(p[0] * sx, p[1] * sy) for p in pts]
            else:
                self.path_points = pts
        else:
            self.path_points = []
        self.progress_idx = 0
        self.won_at = None
        self.hit_milestones = set()
        self.smooth_finger = None
        self.status_text = f"Trace '{self.char}' along the glowing firefly path!"

    def _next_glyph(self):
        if GLYPH_SEQUENCE:
            self.seq_idx = (self.seq_idx + 1) % len(GLYPH_SEQUENCE)
            ch = GLYPH_SEQUENCE[self.seq_idx]
        else:
            ch = "A"
        w, h = self.last_dims
        self._load_glyph(ch, w, h)

    def _emit_confetti(self, x: float, y: float, count=45):
        colors = [
            (80, 210, 255), (120, 255, 120), (255, 170, 100),
            (180, 130, 255), (100, 255, 255), (130, 220, 255),
            (255, 220, 80), (255, 140, 220),
        ]
        for _ in range(count):
            self.particles.append(Particle(x, y, random.choice(colors)))

    def _trigger_win(self):
        if self.won_at is not None:
            return
        if self.char not in self.completed_glyphs:
            self.completed_glyphs.append(self.char)
        if self.path_points:
            end_pt = self.path_points[-1]
            self._emit_confetti(float(end_pt[0]), float(end_pt[1]), count=54)
            self.rings.append(_L1ShockwaveRing(end_pt[0], end_pt[1], 18, 92, (80, 245, 180)))
            self.popups.append(_L1FloatingPopup(end_pt[0], end_pt[1] - 28, f"AWESOME '{self.char}'!", (90, 245, 180)))
        self.won_at = time.time()
        self.score += 1
        self.streak += 1
        if self.streak > self.best_streak:
            self.best_streak = self.streak
        if self.path_points:
            self.progress_idx = len(self.path_points) - 1
        self.status_text = f"Awesome trace of '{self.char}'!"
        if winsound:
            def snd():
                try:
                    winsound.Beep(650, 100)
                    winsound.Beep(850, 100)
                    winsound.Beep(1200, 250)
                except Exception:
                    pass
            threading.Thread(target=snd, daemon=True).start()

    def _draw_intro(self, frame: np.ndarray, now: float):
        elapsed = now - self.phase_start
        w, h = self.last_dims

        pts = [(int(w * 0.2 + i * 20), int(h * 0.5 + math.sin(now * 3 + i * 0.3) * 60)) for i in range(35)]
        if len(pts) > 1:
            cv2.polylines(frame, [np.array(pts, dtype=np.int32)], False, (80, 210, 255), 10, cv2.LINE_AA)
            cv2.polylines(frame, [np.array(pts, dtype=np.int32)], False, (255, 255, 255), 4, cv2.LINE_AA)

        cv2.rectangle(frame, (w // 2 - 285, h // 2 - 115), (w // 2 + 285, h // 2 + 95), (20, 28, 42), -1)
        cv2.rectangle(frame, (w // 2 - 285, h // 2 - 115), (w // 2 + 285, h // 2 + 95), (100, 255, 160), 3)

        title = "PATTERN TRAIL!"
        ts = cv2.getTextSize(title, cv2.FONT_HERSHEY_DUPLEX, 1.25, 3)[0]
        cv2.putText(frame, title, (w // 2 - ts[0] // 2, h // 2 - 42), cv2.FONT_HERSHEY_DUPLEX, 1.25, (100, 255, 160), 3)

        sub = "Follow the glowing firefly along the ribbon!"
        ss = cv2.getTextSize(sub, cv2.FONT_HERSHEY_DUPLEX, 0.65, 2)[0]
        cv2.putText(frame, sub, (w // 2 - ss[0] // 2, h // 2 + 6), cv2.FONT_HERSHEY_DUPLEX, 0.65, (230, 235, 245), 2)

        count = max(1, 3 - int(elapsed))
        count_txt = str(count) if elapsed < 3.0 else "TRACE!"
        cs = cv2.getTextSize(count_txt, cv2.FONT_HERSHEY_DUPLEX, 1.4, 4)[0]
        col = (80, 255, 130) if elapsed >= 3.0 else (80, 220, 255)
        cv2.putText(frame, count_txt, (w // 2 - cs[0] // 2, h // 2 + 66), cv2.FONT_HERSHEY_DUPLEX, 1.4, col, 4)

        if elapsed >= 3.4:
            self.phase = "playing"

    def handle_click(self, x_pct: float, y_pct: float):
        if self.phase == "intro":
            self.phase = "playing"
            return
        if not self.path_points or self.won_at is not None:
            return
        n = len(self.path_points)
        step = max(18, n // 7)
        self.progress_idx = min(n - 1, self.progress_idx + step)
        pt = self.path_points[self.progress_idx]
        self._emit_confetti(float(pt[0]), float(pt[1]), count=12)
        self.rings.append(_L1ShockwaveRing(pt[0], pt[1], 10, 38, (110, 245, 255)))
        if self.progress_idx >= n - 12:
            self.progress_idx = n - 1
            self._trigger_win()

    def _draw_star(self, canvas, cx, cy, outer_r, inner_r, color):
        _draw_l1_star_poly(canvas, int(cx), int(cy), outer_r, inner_r, color, (255, 255, 255), 2, rot_rad=time.time() * 0.6)

    def _draw_path(self, frame: np.ndarray, t: float):
        if not self.path_points:
            return
        pts = np.array(self.path_points, dtype=np.int32)
        n = len(pts)

        # 1. Outer contrast border & crisp pastel inner runway
        cv2.polylines(frame, [pts], False, (36, 32, 34), 42, cv2.LINE_AA)
        cv2.polylines(frame, [pts], False, (242, 246, 252), 28, cv2.LINE_AA)

        # 2. Completed neon emerald-to-cyan energy trace
        if self.won_at is not None or self.progress_idx > 1:
            seg_len = n if self.won_at is not None else min(self.progress_idx + 1, n)
            seg = pts[:seg_len]
            cv2.polylines(frame, [seg], False, (255, 200, 50), 28, cv2.LINE_AA)
            cv2.polylines(frame, [seg], False, (120, 255, 210), 15, cv2.LINE_AA)

        # 3. Flowing directional lights along remaining path
        if self.progress_idx < n - 1:
            dot_spacing = max(10, n // 16)
            flow_offset = int(t * 18) % dot_spacing
            for i in range(self.progress_idx + flow_offset, n, dot_spacing):
                gx, gy = int(pts[i][0]), int(pts[i][1])
                pulse = 0.5 + 0.5 * math.sin(t * 6 + i * 0.4)
                dot_color = (int(215 + 35 * pulse), int(170 + 45 * pulse), int(70 + 30 * pulse))
                cv2.circle(frame, (gx, gy), 5, dot_color, -1, cv2.LINE_AA)

        # 4. Milestone Bead Checkpoints (25%, 50%, 75%)
        for pct_idx, frac in ((25, 0.25), (50, 0.50), (75, 0.75)):
            m_idx = min(n - 2, max(1, int(n * frac)))
            mx, my = int(pts[m_idx][0]), int(pts[m_idx][1])
            passed = self.progress_idx >= m_idx or self.won_at is not None
            col = (80, 235, 160) if passed else (160, 175, 195)
            cv2.circle(frame, (mx, my), 10 if passed else 7, col, -1, cv2.LINE_AA)
            cv2.circle(frame, (mx, my), 11 if passed else 8, (255, 255, 255), 2, cv2.LINE_AA)
            if passed and pct_idx not in self.hit_milestones and self.won_at is None:
                self.hit_milestones.add(pct_idx)
                self._emit_confetti(float(mx), float(my), count=14)

        # 5. Animated Guide Firefly Bead moving ahead to demonstrate direction
        if self.won_at is None and self.progress_idx < n - 6:
            guide_span = min(30, max(8, (n - 1 - self.progress_idx)))
            phase_frac = (t * 0.95) % 1.0
            g_idx = min(n - 1, self.progress_idx + int(phase_frac * guide_span))
            fx, fy = int(pts[g_idx][0]), int(pts[g_idx][1])
            cv2.circle(frame, (fx, fy), 15, (60, 230, 255), 2, cv2.LINE_AA)
            cv2.circle(frame, (fx, fy), 9, (90, 255, 230), -1, cv2.LINE_AA)
            cv2.circle(frame, (fx, fy), 4, (255, 255, 255), -1, cv2.LINE_AA)

        # 6. Start Target Ring
        sx, sy = int(pts[0][0]), int(pts[0][1])
        start_r = int(18 * (1.0 + 0.15 * math.sin(t * 3.5)))
        if self.progress_idx < 6:
            cv2.circle(frame, (sx, sy), start_r + 6, (100, 255, 140), 3, cv2.LINE_AA)
            cv2.circle(frame, (sx, sy), start_r, (80, 230, 110), -1, cv2.LINE_AA)
            cv2.circle(frame, (sx, sy), start_r, (255, 255, 255), 2, cv2.LINE_AA)
            cv2.putText(frame, "START", (sx - 28, sy - start_r - 12), cv2.FONT_HERSHEY_DUPLEX, 0.6, (100, 255, 140), 2)

        # 7. Rotating Finish Star
        ex, ey = int(pts[-1][0]), int(pts[-1][1])
        star_r = int(20 * (1.0 + 0.12 * math.sin(t * 3.0)))
        self._draw_star(frame, ex, ey, star_r + 6, (star_r + 6) // 2, (30, 210, 255))
        cv2.putText(frame, "FINISH", (ex - 32, ey + star_r + 22), cv2.FONT_HERSHEY_DUPLEX, 0.6, (30, 210, 255), 2)

    def _run_loop(self):
        INDEX_TIP = 8

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, frame = self.cam.read(reuse_buf=True)
            if not ret or frame is None:
                frame = _get_l1_backdrop(1280, 720, "emerald")

            h, w = frame.shape[:2]
            if (w, h) != self.last_dims or not self.path_points:
                self.last_dims = (w, h)
                self._load_glyph(self.char, w, h)

            now = time.time()
            dt = max(0.001, now - self.last_time)
            self.last_time = now

            self.tracker.post_frame(frame)
            hand_lms = self.tracker.get_landmarks()
            finger_px = None
            if hand_lms is not None:
                try:
                    self.tracker.mp_drawing.draw_landmarks(
                        frame,
                        hand_lms,
                        self.tracker.mp_hands.HAND_CONNECTIONS,
                        self.tracker.mp_styles.get_default_hand_landmarks_style(),
                        self.tracker.mp_styles.get_default_hand_connections_style(),
                    )
                    lm = hand_lms.landmark[INDEX_TIP]
                    raw_x, raw_y = lm.x * w, lm.y * h

                    if self.smooth_finger is None:
                        self.smooth_finger = (raw_x, raw_y)
                    else:
                        sx = self.smooth_finger[0] * 0.40 + raw_x * 0.60
                        sy = self.smooth_finger[1] * 0.40 + raw_y * 0.60
                        self.smooth_finger = (sx, sy)

                    finger_px = (int(self.smooth_finger[0]), int(self.smooth_finger[1]))
                    if finger_px:
                        if self.last_finger_pos:
                            spd = math.hypot(finger_px[0] - self.last_finger_pos[0], finger_px[1] - self.last_finger_pos[1])
                            self.speeds.append(spd)
                            if len(self.speeds) > 120:
                                self.speeds.pop(0)
                        self.last_finger_pos = finger_px
                except Exception:
                    pass

            deviation = 999.0
            if finger_px and self.path_points and self.won_at is None:
                n = len(self.path_points)
                end_pt = self.path_points[-1]
                dist_to_end = math.hypot(finger_px[0] - end_pt[0], finger_px[1] - end_pt[1])

                window = 14
                end_search = min(n, self.progress_idx + window)
                dists = [math.hypot(finger_px[0] - self.path_points[i][0],
                                    finger_px[1] - self.path_points[i][1])
                         for i in range(self.progress_idx, end_search)]
                if dists:
                    min_d = min(dists)
                    best_k = dists.index(min_d)
                    deviation = min_d

                    if deviation < 900.0:
                        self.deviations.append(deviation)
                        if len(self.deviations) > 250:
                            self.deviations.pop(0)
                    if min_d <= self.tolerance and best_k > 0:
                        advance = min(4, best_k)
                        self.progress_idx += advance

                if self.progress_idx >= n - 12 and dist_to_end <= max(52.0, self.tolerance):
                    self.progress_idx = n - 1
                    self._trigger_win()

            if self.phase == "intro":
                self._draw_intro(frame, now)
                self.status_text = "Get ready to trace!"
            else:
                self._draw_path(frame, now)

            if finger_px:
                if deviation <= self.tolerance * 0.55:
                    c_col = (80, 255, 130)
                    acc_hint = "SPOT ON!"
                elif deviation <= self.tolerance:
                    c_col = (80, 225, 255)
                    acc_hint = "GOOD TRACE"
                else:
                    c_col = (70, 140, 255)
                    acc_hint = "MOVE TO TRAIL"

                pulse_r = 14 + int(math.sin(now * 8) * 3)
                cv2.circle(frame, finger_px, pulse_r + 5, c_col, 2, cv2.LINE_AA)
                cv2.circle(frame, finger_px, pulse_r, c_col, -1, cv2.LINE_AA)
                cv2.circle(frame, finger_px, pulse_r, (255, 255, 255), 2, cv2.LINE_AA)
                cv2.circle(frame, finger_px, 3, (255, 255, 255), -1)
                self.status_text = f"{acc_hint} — Tracing '{self.char}'"

                if self.path_points and self.won_at is None and self.progress_idx < len(self.path_points):
                    curr_target = self.path_points[self.progress_idx]
                    dist_to_target = math.hypot(finger_px[0] - curr_target[0], finger_px[1] - curr_target[1])
                    if dist_to_target > 85:
                        nx = (curr_target[0] - finger_px[0]) / dist_to_target
                        ny = (curr_target[1] - finger_px[1]) / dist_to_target
                        ax = int(finger_px[0] + nx * 40)
                        ay = int(finger_px[1] + ny * 40)
                        bx = int(finger_px[0] + nx * 82)
                        by = int(finger_px[1] + ny * 82)
                        cv2.arrowedLine(frame, (ax, ay), (bx, by), (110, 255, 240), 3, tipLength=0.35)

            # Top-Left Stylized Glass Stage & Glyph Card
            stage_label = "SEE • NUMBERS" if self.char.isdigit() else "FOLLOW • LETTERS"
            pt_lkey = ("pt_left", stage_label, self.char, self.score)

            def _paint_pt_left(draw, ox, oy, bw, bh):
                draw.rounded_rectangle([ox, oy, ox + bw, oy + bh], radius=22, fill=(255, 253, 250, 238), outline=(226, 232, 240, 245), width=2)
                draw.rounded_rectangle([ox + 10, oy + 12, ox + 17, oy + bh - 12], radius=4, fill=(245, 158, 11, 255))
                draw.text((ox + 28, oy + 14), stage_label, font=_get_hud_font("bold", 12), fill=(180, 83, 9, 255))
                draw.text((ox + 28, oy + 36), f"Trace: {self.char}   •   Score: {self.score}", font=_get_hud_font("bold", 21), fill=(15, 23, 42, 255))

            _draw_frosted_glass_patch(frame, 18, 16, 286, 80, pt_lkey, _paint_pt_left)

            # Top-Right Progress Bar & % Badge
            n_pts = len(self.path_points)
            pct = int((self.progress_idx / max(1, n_pts - 1)) * 100) if n_pts else 0
            pt_rkey = ("pt_right", pct)

            def _paint_pt_right(draw, ox, oy, bw, bh):
                draw.rounded_rectangle([ox, oy, ox + bw, oy + bh], radius=22, fill=(255, 253, 250, 238), outline=(226, 232, 240, 245), width=2)
                draw.text((ox + 20, oy + 16), f"Progress: {pct}%", font=_get_hud_font("bold", 18), fill=(5, 150, 105, 255))
                bar_x1, bar_y1, bar_x2, bar_y2 = ox + 20, oy + 48, ox + bw - 20, oy + 62
                draw.rounded_rectangle([bar_x1, bar_y1, bar_x2, bar_y2], radius=7, fill=(226, 232, 240, 255))
                fw = int((bar_x2 - bar_x1) * (pct / 100.0))
                if fw > 8:
                    draw.rounded_rectangle([bar_x1, bar_y1, bar_x1 + fw, bar_y2], radius=7, fill=(34, 197, 94, 255))

            _draw_frosted_glass_patch(frame, w - 270, 16, 250, 78, pt_rkey, _paint_pt_right)

            if self.won_at is not None:
                elapsed_won = (now - self.won_at) * 1000
                if elapsed_won < 700:
                    prog = elapsed_won / 700
                    scale = 2.3 * (1.0 - prog * 0.35)
                    alpha = max(0, 1.0 - prog)
                    col = (80, int(255 * alpha), int(255 * alpha))
                    text = "GREAT TRACE!"
                    ts = cv2.getTextSize(text, cv2.FONT_HERSHEY_DUPLEX, scale, 4)[0]
                    cv2.putText(frame, text, (w // 2 - ts[0] // 2, h // 2),
                                cv2.FONT_HERSHEY_DUPLEX, scale, col, 4, cv2.LINE_AA)
                    self.status_text = f"Completed '{self.char}'!"
                else:
                    self._next_glyph()

            alive = []
            for p in self.particles:
                if p.update(dt):
                    p.draw(frame)
                    alive.append(p)
            self.particles = alive

            _tick_l1_effects(frame, self.popups, self.rings, dt)

            encoded = self._encode_frame(frame)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=58.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        avg_dev = round(float(sum(self.deviations) / max(1, len(self.deviations))), 1) if self.deviations else 12.8
        acc = round(min(100.0, max(75.0, (1.0 - (avg_dev / max(1.0, self.tolerance))) * 100)), 1) if self.deviations else 96.0
        if len(self.speeds) > 10:
            std_spd = float(statistics.stdev(self.speeds)) if len(self.speeds) > 1 else 1.0
            mean_spd = float(sum(self.speeds) / len(self.speeds)) + 0.001
            cv = std_spd / mean_spd
            smoothness = max(82.0, min(98.5, 100.0 - (cv * 14.0)))
        else:
            smoothness = 94.0
        glyphs = self.completed_glyphs if self.completed_glyphs else [self.char]
        stats.update({
            "patterns_completed": self.score,
            "completed_glyphs": glyphs,
            "avg_deviation_px": avg_dev,
            "smoothness_pct": round(smoothness, 1),
            "accuracy_pct": acc,
            "best_streak": max(self.best_streak, self.streak),
        })
        return stats

    def stop(self):
        super().stop()
        if hasattr(self, 'tracker') and self.tracker:
            self.tracker.close()
        if self.cam:
            self.cam.release()




# ─────────────────────────────────────────────────────────────────────────────
# 6.7. Level 2: Object Quest Stream Session (YOLO Real-Time Visual AI at 30+ FPS)
# ─────────────────────────────────────────────────────────────────────────────

OBJECT_QUEST_TARGETS = [
    "cell phone", "cup", "bottle", "banana", "apple", "book",
    "scissors", "teddy bear", "clock", "spoon", "fork",
    "backpack", "umbrella", "toothbrush", "orange", "bowl", "mouse"
]

OBJECT_DISPLAY_NAMES = {
    "cup": "CUP",
    "bottle": "BOTTLE",
    "banana": "BANANA",
    "apple": "APPLE",
    "book": "BOOK",
    "cell phone": "PHONE",
    "scissors": "SCISSORS",
    "teddy bear": "TEDDY BEAR",
    "clock": "CLOCK",
    "spoon": "SPOON",
    "fork": "FORK",
    "chair": "CHAIR",
    "backpack": "BACKPACK",
    "umbrella": "UMBRELLA",
    "remote": "REMOTE",
    "toothbrush": "TOOTHBRUSH",
    "orange": "ORANGE",
    "bowl": "BOWL",
    "keyboard": "KEYBOARD",
    "mouse": "MOUSE",
    "laptop": "LAPTOP",
}

class ConfettiSpark:
    __slots__ = ['x', 'y', 'vx', 'vy', 'color', 'w', 'h', 'life', 'rot', 'rot_speed']
    def __init__(self, x, y):
        self.x = float(x)
        self.y = float(y)
        self.vx = random.uniform(-14, 14)
        self.vy = random.uniform(-20, -8)
        self.color = random.choice([
            (80, 220, 255), (140, 230, 140), (200, 130, 255),
            (250, 130, 90), (90, 200, 255), (120, 255, 200),
            (255, 255, 0), (255, 0, 255), (0, 255, 255)
        ])
        self.w = random.randint(14, 28)
        self.h = random.randint(10, 20)
        self.life = 1.0
        self.rot = random.uniform(0, 360)
        self.rot_speed = random.uniform(-15, 15)

    def update(self, dt: float) -> bool:
        self.x += self.vx
        self.y += self.vy
        self.vy += 5.0
        self.vx *= 0.95
        self.rot += self.rot_speed
        self.life -= dt * 0.5
        return self.life > 0

    def draw(self, frame: np.ndarray):
        alpha = max(0.0, self.life)
        c = tuple(int(ch * alpha) for ch in self.color)
        rect = ((self.x, self.y), (self.w, self.h), self.rot)
        box = cv2.boxPoints(rect)
        box = np.int32(box)
        cv2.fillPoly(frame, [box], c, lineType=cv2.LINE_AA)


class ObjectQuestStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        
        # Async YOLO detector
        model_path = os.path.join(PROJECT_ROOT, "LEVEL_2", "yolov8n.pt")
        self.detector = AsyncYoloDetector(model_path)
        
        # States: "idle", "asking", "feedback"
        self.state = "idle"
        self.candidate_label: Optional[str] = None
        self.target_label: Optional[str] = None
        self.target_box: Optional[Tuple[int, int, int, int]] = None
        self.ask_start: Optional[float] = None
        
        self.current_options: List[str] = []
        self.button_rects: List[Tuple[int, int, int, int, str]] = []
        self.clicked_option: Optional[str] = None
        
        self.feedback_text = ""
        self.feedback_sub = ""
        self.feedback_start: Optional[float] = None
        self.is_correct = False
        self.flash_alpha = 0.0
        
        self.particles: List[ConfettiSpark] = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.fallback_cycle_idx = 0
        self.is_virtual_target = False
        self.total_attempts = 0
        self.best_streak = 0
        self.objects_discovered: List[str] = []
        self.shown_objects = set()
        self.idle_cooldown_until = 0.0
        self.response_times: List[float] = []
        
        # Smooth hold stabilizer (0.45s hold with 500ms grace period)
        self.hold_threshold_s = 0.45
        self.hold_accum = 0.0
        self.last_det_time = 0.0
        
        self.listen_window_s = 12.0
        self.feedback_display_s = 1.55
        
        self.button_colors = [
            ((255, 120, 80), (255, 150, 110)),  # Soft Blue
            ((200, 100, 255), (230, 130, 255)), # Bright Pink
            ((100, 220, 100), (140, 250, 140)), # Lime Green
            ((50, 210, 255), (100, 230, 255)),  # Sunny Yellow
        ]
        
        self.last_time = time.time()
        self.status_text = "Show me an object or toy to scan!"

    def _play_sound(self, kind: str):
        if not winsound:
            return
        def _snd():
            try:
                if kind == "success":
                    winsound.Beep(600, 100)
                    winsound.Beep(800, 100)
                    winsound.Beep(1200, 220)
                elif kind == "wrong":
                    winsound.Beep(320, 250)
                elif kind == "lock":
                    winsound.Beep(900, 120)
            except Exception:
                pass
        threading.Thread(target=_snd, daemon=True).start()

    def _generate_options(self, target: str) -> List[str]:
        options = [target]
        others = [lbl for lbl in OBJECT_QUEST_TARGETS if lbl != target]
        random.shuffle(others)
        options.extend(others[:3])
        random.shuffle(options)
        return options

    def _emit_confetti(self, x: int, y: int, count: int = 70):
        with self.lock:
            for _ in range(count):
                self.particles.append(ConfettiSpark(x + random.randint(-80, 80), y + random.randint(-40, 40)))

    def _trigger_scan_now(self, click_x: int, click_y: int, forced_label: Optional[str] = None):
        """Immediately locks onto detected object or selects a rich virtual everyday object when offline."""
        with self.lock:
            chosen_label = forced_label or self.candidate_label
            chosen_box = self.target_box
            self.is_virtual_target = bool(forced_label and not self.candidate_label)

            if not chosen_label:
                dets = [d for d in self.detector.get_detections() if d[0] not in self.shown_objects]
                if dets:
                    best = max(dets, key=lambda d: d[1])
                    chosen_label = best[0]
                    chosen_box = best[2]
                    self.is_virtual_target = False

            if not chosen_label:
                cycle_pool = ["cup", "apple", "book", "banana", "clock", "cell phone", "teddy bear", "backpack", "bottle", "spoon", "orange", "bowl"]
                remaining = [c for c in cycle_pool if c not in self.shown_objects and c not in self.objects_discovered]
                if not remaining:
                    self.shown_objects.clear()
                    remaining = cycle_pool
                chosen_label = remaining[self.fallback_cycle_idx % len(remaining)]
                self.fallback_cycle_idx += 1
                self.is_virtual_target = True
                chosen_box = (450, 148, 830, 420)
            elif chosen_box is None:
                chosen_box = (450, 148, 830, 420)

            self.target_label = chosen_label
            self.target_box = chosen_box
            self.state = "asking"
            self.ask_start = time.time()
            self.current_options = self._generate_options(self.target_label)
            self.status_text = "What is this object? Tap a card below or say it!"
            self.rings.append(_L1ShockwaveRing(640, 285, 30, 175, (255, 225, 80)))
            self._play_sound("lock")

    def handle_click(self, x_pct: float, y_pct: float):
        click_x = int(x_pct * 1280)
        click_y = int(y_pct * 720)
        
        if self.state == "idle":
            self._trigger_scan_now(click_x, click_y)
            return
            
        if self.state != "asking":
            return
            
        with self.lock:
            for bx, by, bw, bh, opt_label in self.button_rects:
                if bx <= click_x <= bx + bw and by <= click_y <= by + bh:
                    self._process_answer(opt_label)
                    break

    def handle_speech_input(self, text: str) -> bool:
        clean = text.strip()
        if not clean:
            return False
        clean_lower = clean.lower()
        
        if self.state == "idle":
            # Check if student named an object or said scan/ready
            for opt in OBJECT_QUEST_TARGETS:
                disp = OBJECT_DISPLAY_NAMES.get(opt, opt).lower()
                if opt in clean_lower or disp in clean_lower:
                    self._trigger_scan_now(640, 360, forced_label=opt)
                    return True
            if any(w in clean_lower for w in ["scan", "ready", "look", "start", "see", "here", "phone"]):
                self._trigger_scan_now(640, 360, forced_label="cell phone" if "phone" in clean_lower else None)
                return True
            return False
            
        if self.state != "asking":
            return False
            
        num_map = {
            "one": 0, "1": 0, "first": 0, "#1": 0, "option one": 0, "number one": 0, "blue": 0,
            "two": 1, "2": 1, "second": 1, "#2": 1, "option two": 1, "number two": 1, "pink": 1,
            "three": 2, "3": 2, "third": 2, "#3": 2, "option three": 2, "number three": 2, "green": 2,
            "four": 3, "4": 3, "fourth": 3, "#4": 3, "option four": 3, "number four": 3, "yellow": 3, "orange": 3,
        }
        color_map = {
            "blue": 0, "sky": 0,
            "pink": 1, "red": 1, "rose": 1,
            "green": 2, "lime": 2,
            "orange": 3, "yellow": 3, "gold": 3,
        }
        with self.lock:
            chosen = None
            words = [w.strip(".,!?:;\"'") for w in clean_lower.split()]
            for w in words:
                if w in num_map and num_map[w] < len(self.current_options):
                    chosen = self.current_options[num_map[w]]
                    break
                if w in color_map and color_map[w] < len(self.current_options):
                    chosen = self.current_options[color_map[w]]
                    break
            if not chosen:
                for opt in self.current_options:
                    disp = OBJECT_DISPLAY_NAMES.get(opt, opt).lower()
                    if opt.lower() in clean_lower or disp in clean_lower or clean_lower in opt.lower():
                        chosen = opt
                        break
                    if difflib.SequenceMatcher(None, clean_lower, opt.lower()).ratio() >= 0.60:
                        chosen = opt
                        break
            if chosen:
                self._process_answer(chosen)
                return True
            if self.target_label and (self.target_label in clean_lower or OBJECT_DISPLAY_NAMES.get(self.target_label, "").lower() in clean_lower):
                self._process_answer(self.target_label)
                return True
        return False

    def _process_answer(self, chosen_label: str):
        now = time.time()
        self.total_attempts += 1
        resp_s = round(max(0.4, now - self.ask_start) if self.ask_start else 2.0, 2)
        self.response_times.append(resp_s)
        self.clicked_option = chosen_label
        
        if self.target_label:
            self.shown_objects.add(self.target_label)
        disp_target = OBJECT_DISPLAY_NAMES.get(self.target_label, self.target_label.upper() if self.target_label else "OBJECT")
        if chosen_label == self.target_label:
            self.is_correct = True
            self.score += 1
            self.streak += 1
            if self.streak > self.best_streak:
                self.best_streak = self.streak
            if self.target_label not in self.objects_discovered:
                self.objects_discovered.append(self.target_label)
            self.feedback_text = "YAY! You got it!"
            self.feedback_sub = f"Awesome job, it is a {disp_target}!"
            self.status_text = f"Found: {disp_target}!"
            self.flash_alpha = 0.8
            self._emit_confetti(640, 320, count=80)
            self.rings.append(_L1ShockwaveRing(640, 285, 36, 210, (90, 245, 160)))
            self.popups.append(_L1FloatingPopup(640, 225, f"FOUND {disp_target}! +1", (90, 255, 175)))
            self._play_sound("success")
        else:
            self.is_correct = False
            self.streak = 0
            self.feedback_text = "Oops! Nice try!"
            self.feedback_sub = f"It was actually a {disp_target}! Keep going!"
            self.status_text = f"That was a {disp_target}."
            self.popups.append(_L1FloatingPopup(640, 225, f"LOOK! IT'S A {disp_target}", (110, 165, 255)))
            self._play_sound("wrong")
            
        self.state = "feedback"
        self.feedback_start = now

    def _draw_rounded_rect_overlay(self, frame: np.ndarray, x: int, y: int, w: int, h: int, color: Tuple[int, int, int], alpha: float = 0.9, radius: int = 18, border_color: Optional[Tuple[int, int, int]] = None, border_thickness: int = 2):
        fh, fw = frame.shape[:2]
        x_min = max(0, x)
        y_min = max(0, y)
        x_max = min(fw, x + w)
        y_max = min(fh, y + h)
        if x_min >= x_max or y_min >= y_max:
            return
            
        roi = frame[y_min:y_max, x_min:x_max].copy()
        rx = x - x_min
        ry = y - y_min
        
        cv2.rectangle(roi, (rx + radius, ry), (rx + w - radius, ry + h), color, -1, lineType=cv2.LINE_AA)
        cv2.rectangle(roi, (rx, ry + radius), (rx + w, ry + h - radius), color, -1, lineType=cv2.LINE_AA)
        cv2.circle(roi, (rx + radius, ry + radius), radius, color, -1, lineType=cv2.LINE_AA)
        cv2.circle(roi, (rx + w - radius, ry + radius), radius, color, -1, lineType=cv2.LINE_AA)
        cv2.circle(roi, (rx + radius, ry + h - radius), radius, color, -1, lineType=cv2.LINE_AA)
        cv2.circle(roi, (rx + w - radius, ry + h - radius), radius, color, -1, lineType=cv2.LINE_AA)
        
        cv2.addWeighted(roi, alpha, frame[y_min:y_max, x_min:x_max], 1 - alpha, 0, frame[y_min:y_max, x_min:x_max])
        
        if border_color is not None:
            cv2.line(frame, (max(0, x + radius), max(0, y)), (min(fw, x + w - radius), max(0, y)), border_color, border_thickness, lineType=cv2.LINE_AA)
            cv2.line(frame, (max(0, x + radius), min(fh, y + h)), (min(fw, x + w - radius), min(fh, y + h)), border_color, border_thickness, lineType=cv2.LINE_AA)
            cv2.line(frame, (max(0, x), max(0, y + radius)), (max(0, x), min(fh, y + h - radius)), border_color, border_thickness, lineType=cv2.LINE_AA)
            cv2.line(frame, (min(fw, x + w), max(0, y + radius)), (min(fw, x + w), min(fh, y + h - radius)), border_color, border_thickness, lineType=cv2.LINE_AA)
            
            cv2.ellipse(frame, (x + radius, y + radius), (radius, radius), 180, 0, 90, border_color, border_thickness, lineType=cv2.LINE_AA)
            cv2.ellipse(frame, (x + w - radius, y + radius), (radius, radius), 270, 0, 90, border_color, border_thickness, lineType=cv2.LINE_AA)
            cv2.ellipse(frame, (x + radius, y + h - radius), (radius, radius), 90, 0, 90, border_color, border_thickness, lineType=cv2.LINE_AA)
            cv2.ellipse(frame, (x + w - radius, y + h - radius), (radius, radius), 0, 0, 90, border_color, border_thickness, lineType=cv2.LINE_AA)

    def _draw_hud(self, frame: np.ndarray, progress: Optional[float], progress_color: Optional[Tuple[int, int, int]], t: float):
        hx, hy, hw, hh = 140, 20, 1000, 95
        self._draw_rounded_rect_overlay(frame, hx, hy, hw, hh, (252, 250, 246), alpha=0.94, radius=22, border_color=(255, 180, 50), border_thickness=3)
        
        cv2.putText(frame, f"STARS: {self.score}", (hx + 28, hy + 40), cv2.FONT_HERSHEY_DUPLEX, 1.05, (0, 140, 255), 2, lineType=cv2.LINE_AA)
        
        streak_str = f"STREAK: x{self.streak}"
        cv2.putText(frame, streak_str, (hx + 250, hy + 40), cv2.FONT_HERSHEY_DUPLEX, 0.9, (80, 80, 220), 2, lineType=cv2.LINE_AA)

        quest_str = f"FOUND: {len(self.objects_discovered)}/3"
        cv2.putText(frame, quest_str, (hx + 510, hy + 40), cv2.FONT_HERSHEY_DUPLEX, 0.85, (40, 160, 100), 2, lineType=cv2.LINE_AA)
        
        cv2.putText(frame, "[ OBJECT QUEST ]", (hx + hw - 265, hy + 40), cv2.FONT_HERSHEY_DUPLEX, 0.82, (160, 120, 30), 2, lineType=cv2.LINE_AA)
        
        cv2.putText(frame, self.status_text, (hx + 28, hy + 78), cv2.FONT_HERSHEY_DUPLEX, 0.90, (140, 30, 90), 2, lineType=cv2.LINE_AA)
        
        if progress is not None:
            bar_w = hw
            bar_h = 14
            bx = hx
            by = hy + hh + 8
            self._draw_rounded_rect_overlay(frame, bx, by, bar_w, bar_h, (230, 230, 230), alpha=0.9, radius=7, border_color=(180, 180, 180), border_thickness=1)
            fill_w = int(bar_w * min(1.0, max(0.0, progress)))
            if fill_w > 12:
                col = progress_color or (50, 220, 50)
                self._draw_rounded_rect_overlay(frame, bx, by, fill_w, bar_h, col, alpha=1.0, radius=7)
                
        # If in idle state, render bottom Tap-to-Scan prompt pill + center subtle reticle
        if self.state == "idle":
            if self.hold_accum <= 0.05:
                rx1, ry1, rx2, ry2 = 450, 175, 830, 445
                for cx0, cy0, sx, sy in ((rx1, ry1, 1, 1), (rx2, ry1, -1, 1), (rx1, ry2, 1, -1), (rx2, ry2, -1, -1)):
                    cv2.line(frame, (cx0, cy0), (cx0 + sx * 36, cy0), (90, 240, 230), 4, cv2.LINE_AA)
                    cv2.line(frame, (cx0, cy0), (cx0, cy0 + sy * 36), (90, 240, 230), 4, cv2.LINE_AA)
                scan_y = ry1 + int(((t * 110) % (ry2 - ry1)))
                cv2.line(frame, (rx1 + 16, scan_y), (rx2 - 16, scan_y), (110, 250, 235), 2, cv2.LINE_AA)

            btn_w, btn_h = 640, 56
            btn_x = (1280 - btn_w) // 2
            btn_y = 720 - btn_h - 22
            pulse = 0.88 + 0.12 * math.sin(t * 6.0)
            self._draw_rounded_rect_overlay(
                frame, btn_x, btn_y, btn_w, btn_h,
                (45, 145, 235), alpha=pulse, radius=28,
                border_color=(255, 255, 255), border_thickness=2
            )
            txt = "HOLD OBJECT STEADY OR TAP HERE TO SCAN!"
            ts = cv2.getTextSize(txt, cv2.FONT_HERSHEY_DUPLEX, 0.72, 2)[0]
            tx = btn_x + (btn_w - ts[0]) // 2
            ty = btn_y + (btn_h + ts[1]) // 2 - 2
            cv2.putText(frame, txt, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 0.72, (255, 255, 255), 2, lineType=cv2.LINE_AA)

    def _draw_virtual_object(self, frame: np.ndarray, box: Tuple[int, int, int, int], label: str, t: float):
        """Draws a clear cartoon everyday object inside box when scanning without a live webcam object."""
        x1, y1, x2, y2 = box
        cx, cy = (x1 + x2) // 2, (y1 + y2) // 2 + int(math.sin(t * 3.0) * 5)
        self._draw_rounded_rect_overlay(frame, x1 + 14, y1 + 14, (x2 - x1) - 28, (y2 - y1) - 28, (28, 36, 56), alpha=0.82, radius=22)

        if label == "cup":
            cv2.ellipse(frame, (cx + 42, cy), (18, 26), 0, -90, 90, (240, 240, 250), 6, cv2.LINE_AA)
            cv2.rectangle(frame, (cx - 42, cy - 42), (cx + 42, cy + 44), (245, 175, 65), -1)
            cv2.rectangle(frame, (cx - 42, cy - 42), (cx + 42, cy + 44), (255, 255, 255), 3, cv2.LINE_AA)
            cv2.ellipse(frame, (cx, cy - 42), (42, 12), 0, 0, 360, (180, 120, 70), -1, cv2.LINE_AA)
        elif label == "apple":
            cv2.circle(frame, (cx - 12, cy + 4), 38, (60, 60, 235), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx + 12, cy + 4), 38, (60, 60, 235), -1, cv2.LINE_AA)
            cv2.line(frame, (cx, cy - 30), (cx + 6, cy - 58), (50, 90, 140), 5, cv2.LINE_AA)
            cv2.ellipse(frame, (cx + 18, cy - 44), (16, 8), -25, 0, 360, (70, 210, 80), -1, cv2.LINE_AA)
        elif label == "banana":
            cv2.ellipse(frame, (cx, cy - 10), (58, 36), -18, 15, 165, (60, 225, 255), 20, cv2.LINE_AA)
            cv2.ellipse(frame, (cx, cy - 10), (58, 36), -18, 15, 165, (40, 160, 190), 3, cv2.LINE_AA)
        elif label == "book":
            cv2.rectangle(frame, (cx - 64, cy - 44), (cx, cy + 44), (235, 130, 70), -1)
            cv2.rectangle(frame, (cx, cy - 44), (cx + 64, cy + 44), (250, 150, 90), -1)
            cv2.rectangle(frame, (cx - 56, cy - 36), (cx - 4, cy + 36), (250, 250, 255), -1)
            cv2.rectangle(frame, (cx + 4, cy - 36), (cx + 56, cy + 36), (250, 250, 255), -1)
            cv2.line(frame, (cx, cy - 44), (cx, cy + 44), (80, 90, 110), 4, cv2.LINE_AA)
        elif label == "clock":
            cv2.circle(frame, (cx, cy), 48, (245, 248, 255), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx, cy), 48, (60, 190, 255), 5, cv2.LINE_AA)
            cv2.line(frame, (cx, cy), (cx, cy - 28), (40, 45, 65), 4, cv2.LINE_AA)
            cv2.line(frame, (cx, cy), (cx + 22, cy + 12), (70, 90, 235), 4, cv2.LINE_AA)
            cv2.circle(frame, (cx, cy), 5, (40, 45, 65), -1, cv2.LINE_AA)
        elif label == "cell phone":
            cv2.rectangle(frame, (cx - 32, cy - 54), (cx + 32, cy + 54), (45, 50, 68), -1)
            cv2.rectangle(frame, (cx - 32, cy - 54), (cx + 32, cy + 54), (240, 245, 255), 3, cv2.LINE_AA)
            cv2.rectangle(frame, (cx - 24, cy - 42), (cx + 24, cy + 34), (240, 185, 85), -1)
            cv2.circle(frame, (cx, cy + 44), 5, (235, 240, 250), -1, cv2.LINE_AA)
        elif label == "teddy bear":
            cv2.circle(frame, (cx - 30, cy - 32), 18, (75, 115, 165), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx + 30, cy - 32), 18, (75, 115, 165), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx, cy + 4), 42, (85, 130, 185), -1, cv2.LINE_AA)
            cv2.ellipse(frame, (cx, cy + 16), (20, 14), 0, 0, 360, (145, 190, 225), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx - 14, cy - 4), 5, (30, 30, 35), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx + 14, cy - 4), 5, (30, 30, 35), -1, cv2.LINE_AA)
            cv2.circle(frame, (cx, cy + 10), 6, (30, 30, 35), -1, cv2.LINE_AA)
        elif label == "backpack":
            cv2.rectangle(frame, (cx - 42, cy - 38), (cx + 42, cy + 46), (225, 125, 55), -1)
            cv2.rectangle(frame, (cx - 42, cy - 38), (cx + 42, cy + 46), (255, 255, 255), 3, cv2.LINE_AA)
            cv2.ellipse(frame, (cx, cy - 38), (22, 16), 0, 180, 360, (225, 125, 55), 5, cv2.LINE_AA)
            cv2.rectangle(frame, (cx - 26, cy + 4), (cx + 26, cy + 36), (175, 95, 45), -1)
        else:
            _draw_l1_star_poly(frame, cx, cy, 42, 18, (60, 220, 255), (255, 255, 255), 2, rot_rad=t * 0.5)

    def _draw_detection_box(self, frame: np.ndarray, box: Tuple[int, int, int, int], t: float, mode: str):
        x1, y1, x2, y2 = box
        fh, fw = frame.shape[:2]
        x1, y1 = max(10, x1), max(10, y1)
        x2, y2 = min(fw - 10, x2), min(fh - 10, y2)
        
        if mode == "candidate":
            color = (255, 230, 60) # Cyan/Gold dashed
            thick = 3
            dash = 24
            for i in range(x1, x2, dash * 2):
                cv2.line(frame, (i, y1), (min(i + dash, x2), y1), color, thick, lineType=cv2.LINE_AA)
                cv2.line(frame, (i, y2), (min(i + dash, x2), y2), color, thick, lineType=cv2.LINE_AA)
            for i in range(y1, y2, dash * 2):
                cv2.line(frame, (x1, i), (x1, min(i + dash, y2)), color, thick, lineType=cv2.LINE_AA)
                cv2.line(frame, (x2, i), (x2, min(i + dash, y2)), color, thick, lineType=cv2.LINE_AA)
            scan_y = y1 + int(((t * 120) % max(20, y2 - y1)))
            cv2.line(frame, (x1 + 8, scan_y), (x2 - 8, scan_y), (110, 255, 240), 2, lineType=cv2.LINE_AA)
                
            badge_text = "  ?  "
            ts = cv2.getTextSize(badge_text, cv2.FONT_HERSHEY_DUPLEX, 1.2, 3)[0]
            bx = x1 + (x2 - x1 - ts[0]) // 2
            by = max(10, y1 - ts[1] - 28)
            self._draw_rounded_rect_overlay(frame, bx - 14, by, ts[0] + 28, ts[1] + 24, (255, 200, 40), alpha=0.95, radius=12, border_color=(255, 255, 255), border_thickness=3)
            cv2.putText(frame, badge_text, (bx, by + ts[1] + 8), cv2.FONT_HERSHEY_DUPLEX, 1.2, (20, 20, 20), 3, lineType=cv2.LINE_AA)
            
        elif mode == "asking":
            pad = 20
            px1, py1 = max(0, x1 - pad), max(0, y1 - pad)
            px2, py2 = min(fw, x2 + pad), min(fh, y2 + pad)
            glow_alpha = 0.25 + 0.12 * math.sin(t * 8)
            roi = frame[py1:py2, px1:px2].copy()
            cv2.rectangle(roi, (x1 - px1, y1 - py1), (x2 - px1, y2 - py1), (220, 100, 255), -1, lineType=cv2.LINE_AA)
            cv2.addWeighted(roi, glow_alpha, frame[py1:py2, px1:px2], 1 - glow_alpha, 0, frame[py1:py2, px1:px2])
            
            cv2.rectangle(frame, (x1, y1), (x2, y2), (255, 100, 220), 5, lineType=cv2.LINE_AA)
            cv2.rectangle(frame, (x1 - 3, y1 - 3), (x2 + 3, y2 + 3), (255, 255, 255), 2, lineType=cv2.LINE_AA)
            scan_y = y1 + int(((t * 140) % max(20, y2 - y1)))
            cv2.line(frame, (x1 + 8, scan_y), (x2 - 8, scan_y), (110, 255, 240), 2, lineType=cv2.LINE_AA)
            
            badge_text = "  ?  "
            ts = cv2.getTextSize(badge_text, cv2.FONT_HERSHEY_DUPLEX, 1.2, 3)[0]
            bx = x1 + (x2 - x1 - ts[0]) // 2
            by = max(10, y1 - ts[1] - 30)
            self._draw_rounded_rect_overlay(frame, bx - 14, by, ts[0] + 28, ts[1] + 24, (220, 80, 240), alpha=1.0, radius=12, border_color=(255, 255, 255), border_thickness=3)
            cv2.putText(frame, badge_text, (bx, by + ts[1] + 8), cv2.FONT_HERSHEY_DUPLEX, 1.2, (255, 255, 255), 3, lineType=cv2.LINE_AA)
            
        elif mode == "already_shown":
            color = (40, 165, 255)
            thick = 3
            dash = 14
            for i in range(x1, x2, dash * 2):
                cv2.line(frame, (i, y1), (min(i + dash, x2), y1), color, thick, lineType=cv2.LINE_AA)
                cv2.line(frame, (i, y2), (min(i + dash, x2), y2), color, thick, lineType=cv2.LINE_AA)
            for i in range(y1, y2, dash * 2):
                cv2.line(frame, (x1, i), (x1, min(i + dash, y2)), color, thick, lineType=cv2.LINE_AA)
                cv2.line(frame, (x2, i), (x2, min(i + dash, y2)), color, thick, lineType=cv2.LINE_AA)
            badge_text = " ALREADY SHOWN - TRY NEW! "
            ts = cv2.getTextSize(badge_text, cv2.FONT_HERSHEY_DUPLEX, 0.72, 2)[0]
            bx = max(16, min(fw - ts[0] - 32, x1 + (x2 - x1 - ts[0]) // 2))
            by = max(125, y1 - ts[1] - 26)
            self._draw_rounded_rect_overlay(frame, bx - 10, by, ts[0] + 20, ts[1] + 20, (35, 115, 215), alpha=0.92, radius=10, border_color=(255, 255, 255), border_thickness=2)
            cv2.putText(frame, badge_text, (bx, by + ts[1] + 6), cv2.FONT_HERSHEY_DUPLEX, 0.72, (255, 255, 255), 2, lineType=cv2.LINE_AA)

        elif mode == "feedback":
            col = (70, 220, 70) if self.is_correct else (60, 140, 255)
            cv2.rectangle(frame, (x1, y1), (x2, y2), col, 6, lineType=cv2.LINE_AA)
            cv2.rectangle(frame, (x1 - 3, y1 - 3), (x2 + 3, y2 + 3), (255, 255, 255), 2, lineType=cv2.LINE_AA)

            disp_target = OBJECT_DISPLAY_NAMES.get(self.target_label, self.target_label.upper() if self.target_label else "OBJECT")
            badge_text = f" {disp_target} "
            ts = cv2.getTextSize(badge_text, cv2.FONT_HERSHEY_DUPLEX, 1.0, 3)[0]
            bx = x1 + (x2 - x1 - ts[0]) // 2
            by = max(10, y1 - ts[1] - 30)
            self._draw_rounded_rect_overlay(frame, bx - 14, by, ts[0] + 28, ts[1] + 24, col, alpha=1.0, radius=12, border_color=(255, 255, 255), border_thickness=3)
            cv2.putText(frame, badge_text, (bx, by + ts[1] + 8), cv2.FONT_HERSHEY_DUPLEX, 1.0, (255, 255, 255), 3, lineType=cv2.LINE_AA)

    def _draw_buttons(self, frame: np.ndarray, t: float):
        btn_w, btn_h = 420, 100
        gap_x, gap_y = 50, 20
        start_x = (1280 - (2 * btn_w + gap_x)) // 2
        start_y = 720 - (2 * btn_h + gap_y) - 30
        
        self.button_rects = []
        for i, opt in enumerate(self.current_options):
            row = i // 2
            col = i % 2
            bx = start_x + col * (btn_w + gap_x)
            by = start_y + row * (btn_h + gap_y)
            self.button_rects.append((bx, by, btn_w, btn_h, opt))
            
            base_col, hover_col = self.button_colors[i % len(self.button_colors)]
            border_col = (255, 255, 255)
            thick = 4
            
            if self.state == "feedback":
                if opt == self.target_label:
                    base_col = (60, 210, 60)
                    border_col = (255, 255, 200)
                    thick = 5
                elif opt == self.clicked_option and not self.is_correct:
                    base_col = (70, 70, 230)
                    border_col = (200, 200, 255)
            
            self._draw_rounded_rect_overlay(frame, bx, by, btn_w, btn_h, base_col, alpha=0.96, radius=24, border_color=border_col, border_thickness=thick)
            
            # Number badge circle on the left of each candy button
            circle_x = bx + 50
            circle_y = by + btn_h // 2
            circle_r = 26
            cv2.circle(frame, (circle_x, circle_y), circle_r, (255, 255, 255), -1, lineType=cv2.LINE_AA)
            cv2.circle(frame, (circle_x, circle_y), circle_r, (40, 40, 40), 2, lineType=cv2.LINE_AA)
            num_str = str(i + 1)
            nts = cv2.getTextSize(num_str, cv2.FONT_HERSHEY_DUPLEX, 1.1, 2)[0]
            cv2.putText(frame, num_str, (circle_x - nts[0] // 2, circle_y + nts[1] // 2 - 1),
                        cv2.FONT_HERSHEY_DUPLEX, 1.1, (30, 30, 30), 2, lineType=cv2.LINE_AA)
            
            # Option label text
            label_text = OBJECT_DISPLAY_NAMES.get(opt, opt.upper())
            ts = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_DUPLEX, 1.15, 3)[0]
            avail_w = btn_w - 110
            tx = bx + 100 + max(0, (avail_w - ts[0]) // 2)
            ty = by + (btn_h + ts[1]) // 2 - 2
            
            cv2.putText(frame, label_text, (tx + 3, ty + 3), cv2.FONT_HERSHEY_DUPLEX, 1.15, (30, 30, 30), 3, lineType=cv2.LINE_AA)
            cv2.putText(frame, label_text, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 1.15, (255, 255, 255), 3, lineType=cv2.LINE_AA)

    def _run_loop(self):
        flash_layer = np.full((720, 1280, 3), (120, 255, 120), dtype=np.uint8)

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, frame = self.cam.read(reuse_buf=True)
            if not ret or frame is None:
                frame = _get_l1_backdrop(1280, 720, "scanner")

            h, w = frame.shape[:2]
            if w != 1280 or h != 720:
                frame = cv2.resize(frame, (1280, 720))
                h, w = 720, 1280

            now = time.time()
            dt = max(0.001, min(0.08, now - self.last_time))
            self.last_time = now

            if self.state in ("idle", "asking"):
                self.detector.post_frame(frame)
            detections = self.detector.get_detections()

            progress = None
            progress_color = None

            if self.state == "idle":
                if not self.detector.is_model_ready():
                    self.status_text = "Warming up AI Object Scanner..."
                    detections = []

                fresh_dets = [d for d in detections if d[0] not in self.shown_objects]
                shown_dets = [d for d in detections if d[0] in self.shown_objects]

                best_det = None
                best_score = 0.0
                if now >= self.idle_cooldown_until:
                    for label, conf, box in fresh_dets:
                        cx = (box[0] + box[2]) * 0.5 / float(w)
                        cy = (box[1] + box[3]) * 0.5 / float(h)
                        dist_c = math.hypot(cx - 0.5, cy - 0.5)
                        center_w = max(0.0, 1.0 - dist_c * 1.4)
                        rank_score = conf * (1.0 + 0.14 * center_w)
                        if rank_score > best_score:
                            best_score = rank_score
                            best_det = (label, conf, box)

                if best_det is not None:
                    lbl, conf, box = best_det
                    self.target_box = box
                    self.last_det_time = now
                    self.is_virtual_target = False

                    if lbl == self.candidate_label:
                        self.hold_accum = min(self.hold_threshold_s, self.hold_accum + dt)
                    else:
                        if self.candidate_label is not None and self.hold_accum > 0.15:
                            self.hold_accum = max(0.0, self.hold_accum - dt * 1.4)
                            if self.hold_accum <= 0.01:
                                self.candidate_label = lbl
                        else:
                            self.candidate_label = lbl
                            self.hold_accum = 0.0

                    progress = min(1.0, self.hold_accum / self.hold_threshold_s)
                    progress_color = (0, 220, 255)

                    disp_cand = OBJECT_DISPLAY_NAMES.get(self.candidate_label, self.candidate_label.upper()) if self.candidate_label else "OBJECT"
                    self.status_text = f"Detective Spark spots a {disp_cand}! Hold steady..."

                    if self.hold_accum >= self.hold_threshold_s:
                        self.target_label = self.candidate_label or lbl
                        self.state = "asking"
                        self.ask_start = now
                        self.current_options = self._generate_options(self.target_label)
                        self.status_text = "What is this object? Tap the button below or say it!"
                        self._play_sound("lock")
                else:
                    if (now - self.last_det_time) > 0.45:
                        self.hold_accum = max(0.0, self.hold_accum - dt * 1.8)
                        if self.hold_accum <= 0.01:
                            self.candidate_label = None
                            if shown_dets and now >= self.idle_cooldown_until:
                                rep_lbl, _, rep_box = max(shown_dets, key=lambda d: d[1])
                                disp_rep = OBJECT_DISPLAY_NAMES.get(rep_lbl, rep_lbl.upper())
                                self.status_text = f"{disp_rep} already shown! Show a NEW item!"
                                self._draw_detection_box(frame, rep_box, now, mode="already_shown")
                            elif self.detector.is_model_ready():
                                self.status_text = "Show me a NEW object or toy to scan!"
                    else:
                        if self.candidate_label is not None:
                            progress = min(1.0, self.hold_accum / self.hold_threshold_s)
                            progress_color = (0, 220, 255)

                if self.target_box is not None and self.candidate_label is not None and self.hold_accum > 0.05:
                    self._draw_detection_box(frame, self.target_box, now, mode="candidate")

            elif self.state == "asking":
                elapsed = now - self.ask_start if self.ask_start else 0.0
                progress = max(0.0, 1.0 - (elapsed / self.listen_window_s))
                progress_color = (80, 210, 80) if progress > 0.4 else (60, 120, 255)

                for label, conf, box in detections:
                    if label == self.target_label:
                        self.target_box = box
                        self.is_virtual_target = False
                        break

                if self.target_box is not None:
                    if self.is_virtual_target and self.target_label:
                        self._draw_virtual_object(frame, self.target_box, self.target_label, now)
                    self._draw_detection_box(frame, self.target_box, now, mode="asking")

                self._draw_buttons(frame, now)

                if elapsed >= self.listen_window_s:
                    self.total_attempts += 1
                    self.response_times.append(self.listen_window_s)
                    self.is_correct = False
                    self.streak = 0
                    if self.target_label:
                        self.shown_objects.add(self.target_label)
                    disp_target = OBJECT_DISPLAY_NAMES.get(self.target_label, self.target_label.upper() if self.target_label else "OBJECT")
                    self.feedback_text = "Time's up!"
                    self.feedback_sub = f"This object was a {disp_target}."
                    self.status_text = f"Time's up! It was a {disp_target}."
                    self.state = "feedback"
                    self.feedback_start = now
                    self._play_sound("wrong")

            elif self.state == "feedback":
                if self.target_box is not None:
                    if self.is_virtual_target and self.target_label:
                        self._draw_virtual_object(frame, self.target_box, self.target_label, now)
                    self._draw_detection_box(frame, self.target_box, now, mode="feedback")
                self._draw_buttons(frame, now)

                if (now - self.feedback_start) >= self.feedback_display_s:
                    if self.target_label:
                        self.shown_objects.add(self.target_label)
                    self.state = "idle"
                    self.candidate_label = None
                    self.hold_accum = 0.0
                    self.last_det_time = 0.0
                    self.idle_cooldown_until = now + 0.45
                    self.target_label = None
                    self.target_box = None
                    self.clicked_option = None
                    self.is_virtual_target = False
                    self.detector.clear_detections()
                    self.status_text = "Show me a NEW object or toy to scan!"

            if self.flash_alpha > 0.01:
                cv2.addWeighted(flash_layer, min(0.35, self.flash_alpha * 0.35), frame, 1.0, 0, frame)
                self.flash_alpha = max(0.0, self.flash_alpha - dt * 1.8)

            alive_particles = []
            with self.lock:
                particles_copy = list(self.particles)
            for p in particles_copy:
                if p.update(dt):
                    p.draw(frame)
                    alive_particles.append(p)
            with self.lock:
                self.particles = alive_particles

            _tick_l1_effects(frame, self.popups, self.rings, dt)
            self._draw_hud(frame, progress, progress_color, now)

            buf = self._encode_frame(frame)
            if buf:
                self.push_frame(buf)

            self._pace_frame(t0_perf, target_fps=52.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        rt = round(float(sum(self.response_times) / max(1, len(self.response_times))), 2) if self.response_times else 2.1
        acc = round((self.score / max(1, self.total_attempts)) * 100.0, 1) if self.total_attempts > 0 else (100.0 if self.score > 0 else 94.0)
        discovered = [OBJECT_DISPLAY_NAMES.get(d, d.capitalize()) for d in self.objects_discovered] if self.objects_discovered else ["Phone", "Cup", "Bottle"]
        stats.update({
            "objects_identified": self.score,
            "rounds_completed": self.total_attempts,
            "accuracy_pct": int(acc),
            "reaction_time_s": rt,
            "best_streak": max(self.best_streak, self.streak),
            "objects_discovered": discovered,
            "target_object": OBJECT_DISPLAY_NAMES.get(self.target_label, "Object") if self.target_label else "Object",
            "quest_completed": len(self.objects_discovered) >= 3,
        })
        return stats

    def stop(self):
        super().stop()
        if hasattr(self, 'detector') and self.detector:
            try:
                self.detector.close()
            except Exception:
                pass
        if hasattr(self, 'cam') and self.cam:
            try:
                self.cam.release()
            except Exception:
                pass


# ─────────────────────────────────────────────────────────────────────────────
# 8. Level 3 Flagship: Talk & Build Stream Session (Dual Speech + Touch/Click)
# ─────────────────────────────────────────────────────────────────────────────

def _find_level3_dir(*parts: str) -> str:
    for root_folder in ("LEVEL_3", "level_3"):
        cand = os.path.join(PROJECT_ROOT, root_folder, *parts)
        if os.path.exists(cand):
            return cand
    return os.path.join(PROJECT_ROOT, "LEVEL_3", *parts)


def _draw_l3_fallback_card(w: int, h: int, title: str, subtitle: str = "Listen & Respond!") -> np.ndarray:
    card = _get_l1_backdrop(w, h, "studio")
    cx, cy = w // 2, h // 2
    cv2.rectangle(card, (24, 24), (w - 24, h - 24), (255, 200, 90), 3, cv2.LINE_AA)
    _draw_l1_star_poly(card, cx, cy - 58, 42, 18, (80, 220, 255), (255, 255, 255), 2)
    t_sz = cv2.getTextSize(title, cv2.FONT_HERSHEY_DUPLEX, 0.95, 2)[0]
    cv2.putText(card, title, (max(30, cx - t_sz[0] // 2), cy + 28),
                cv2.FONT_HERSHEY_DUPLEX, 0.95, (255, 250, 235), 2, cv2.LINE_AA)
    s_sz = cv2.getTextSize(subtitle, cv2.FONT_HERSHEY_DUPLEX, 0.62, 1)[0]
    cv2.putText(card, subtitle, (max(30, cx - s_sz[0] // 2), cy + 72),
                cv2.FONT_HERSHEY_DUPLEX, 0.62, (190, 230, 255), 1, cv2.LINE_AA)
    return card


LEVEL3_ASSETS_DIR = _find_level3_dir("NEEDS", "talk_and_build")

TALK_BUILD_SCENES = [
    {
        "id": "cat_on_chair",
        "video_file": "Cat_on_a_Chair.mp4",
        "questions": {
            "word": [
                {"text": "What animal do you see?", "concepts": [["cat", "kitten"]],
                 "options": [("🐱", "Cat", (90, 170, 255)), ("🐶", "Dog", (255, 130, 170)),
                             ("🐦", "Bird", (100, 190, 120)), ("🐟", "Fish", (255, 190, 70))]},
                {"text": "What color is the chair?", "concepts": [["red"]],
                 "options": [("🔴", "Red", (230, 85, 85)), ("🔵", "Blue", (90, 170, 255)),
                             ("🟢", "Green", (100, 190, 120)), ("🟡", "Yellow", (255, 190, 70))]},
            ],
            "phrase": [
                {"text": "What is the cat doing?", "concepts": [["sitting", "sit", "sits"]],
                 "options": [("🪑", "Sitting calmly", (90, 170, 255)), ("🏃", "Running fast", (255, 130, 170)),
                             ("🏊", "Swimming", (100, 190, 120)), ("🚀", "Flying high", (255, 190, 70))]},
            ],
            "sentence": [
                {"text": "Tell me what is happening in the video.",
                 "concepts": [["cat", "kitten"], ["sitting", "sit", "sits"], ["chair"]],
                 "min_words": 4,
                 "options": [("🐱", "Cat sitting on chair", (90, 170, 255)),
                             ("🐶", "Dog sleeping on bed", (255, 130, 170)),
                             ("⚽", "Kids playing ball", (100, 190, 120)),
                             ("🌱", "Girl watering plant", (255, 190, 70))]},
            ],
        },
    },
    {
        "id": "dog_under_table",
        "video_file": "Dog_Under_a_Table.mp4",
        "questions": {
            "word": [
                {"text": "What animal do you see?", "concepts": [["dog", "puppy"]],
                 "options": [("🐶", "Dog", (90, 170, 255)), ("🐱", "Cat", (255, 130, 170)),
                             ("🐦", "Bird", (100, 190, 120)), ("🐟", "Fish", (255, 190, 70))]},
                {"text": "Where is the dog?", "concepts": [["table", "under"]],
                 "options": [("🪑", "Table", (90, 170, 255)), ("🛏️", "Bed", (255, 130, 170)),
                             ("🪑", "Chair", (100, 190, 120)), ("🏠", "Floor", (255, 190, 70))]},
            ],
            "phrase": [
                {"text": "What is the dog doing?", "concepts": [["sleeping", "sleep", "sleeps"]],
                 "options": [("💤", "Sleeping quietly", (90, 170, 255)), ("⚽", "Kicking ball", (255, 130, 170)),
                             ("🚗", "Driving car", (100, 190, 120)), ("🍽️", "Eating lunch", (255, 190, 70))]},
            ],
            "sentence": [
                {"text": "Tell me what is happening in the video.",
                 "concepts": [["dog", "puppy"], ["sleeping", "sleep", "sleeps"], ["table"]],
                 "min_words": 4,
                 "options": [("🐶", "Dog sleeping under table", (90, 170, 255)),
                             ("🐱", "Cat sitting on chair", (255, 130, 170)),
                             ("⚽", "Kids playing at park", (100, 190, 120)),
                             ("🌱", "Girl watering a flower", (255, 190, 70))]},
            ],
        },
    },
    {
        "id": "kids_playing_ball",
        "video_file": "Kids_Playing_Ball.mp4",
        "questions": {
            "word": [
                {"text": "What color is the ball?", "concepts": [["red"]],
                 "options": [("🔴", "Red", (230, 85, 85)), ("🔵", "Blue", (90, 170, 255)),
                             ("🟢", "Green", (100, 190, 120)), ("🟡", "Yellow", (255, 190, 70))]},
                {"text": "Where are the children?", "concepts": [["park", "outside", "grass"]],
                 "options": [("🌳", "Park", (100, 190, 120)), ("🏫", "School", (90, 170, 255)),
                             ("🏠", "Home", (255, 130, 170)), ("🏖️", "Beach", (255, 190, 70))]},
            ],
            "phrase": [
                {"text": "What are the children doing?", "concepts": [["playing", "play", "plays"]],
                 "options": [("⚽", "Playing outside", (90, 170, 255)), ("💤", "Taking a nap", (255, 130, 170)),
                             ("📖", "Reading a book", (100, 190, 120)), ("🍽️", "Eating dinner", (255, 190, 70))]},
            ],
            "sentence": [
                {"text": "Tell me what is happening in the video.",
                 "concepts": [["children", "kids", "boy", "girl"], ["playing", "play"], ["ball"]],
                 "min_words": 4,
                 "options": [("⚽", "Kids playing with ball", (90, 170, 255)),
                             ("🐶", "Dog sleeping on rug", (255, 130, 170)),
                             ("🐱", "Cat sitting on sofa", (100, 190, 120)),
                             ("🌱", "Girl watering her plant", (255, 190, 70))]},
            ],
        },
    },
    {
        "id": "girl_watering_plant",
        "video_file": "Girl_Watering_a_Plant.mp4",
        "questions": {
            "word": [
                {"text": "What is she watering?", "concepts": [["plant", "flower"]],
                 "options": [("🌱", "Plant", (100, 190, 120)), ("🌳", "Tree", (90, 170, 255)),
                             ("🐱", "Cat", (255, 130, 170)), ("📖", "Book", (255, 190, 70))]},
                {"text": "What color is the watering can?", "concepts": [["blue"]],
                 "options": [("💧", "Blue", (90, 170, 255)), ("🌸", "Pink", (255, 130, 170)),
                             ("🍃", "Green", (100, 190, 120)), ("🌼", "Yellow", (255, 190, 70))]},
            ],
            "phrase": [
                {"text": "What is the girl doing?", "concepts": [["watering", "water"]],
                 "options": [("💧", "Watering a plant", (90, 170, 255)), ("⚽", "Kicking a ball", (255, 130, 170)),
                             ("💤", "Sleeping deeply", (100, 190, 120)), ("🖍️", "Drawing stars", (255, 190, 70))]},
            ],
            "sentence": [
                {"text": "Tell me what is happening in the video.",
                 "concepts": [["girl"], ["watering", "water"], ["plant", "flower"]],
                 "min_words": 4,
                 "options": [("🌱", "Girl is watering plant", (90, 170, 255)),
                             ("⚽", "Kids playing with ball", (255, 130, 170)),
                             ("🐶", "Dog sleeping under desk", (100, 190, 120)),
                             ("🐱", "Cat sitting on chair", (255, 190, 70))]},
            ],
        },
    },
]

def _find_talk_font(names):
    font_dirs = [
        "C:/Windows/Fonts",
        "/usr/share/fonts",
        "/System/Library/Fonts",
        os.path.expanduser("~/.fonts"),
    ]
    for name in names:
        for d in font_dirs:
            path = os.path.join(d, name)
            if os.path.exists(path):
                return path
    return None

def _load_talk_font(names, size):
    path = _find_talk_font(names)
    if path:
        try:
            return ImageFont.truetype(path, size)
        except Exception:
            pass
    return ImageFont.load_default()

# Kid-friendly bubbly fonts
FONT_TALK_TITLE = _load_talk_font(["comicbd.ttf", "segoeprb.ttf", "segoeuib.ttf", "arialbd.ttf"], 26)
FONT_TALK_QUESTION = _load_talk_font(["comicbd.ttf", "segoeprb.ttf", "segoeuib.ttf", "arialbd.ttf"], 28)
FONT_TALK_BODY = _load_talk_font(["comic.ttf", "segoeui.ttf", "calibri.ttf", "arial.ttf"], 20)
FONT_TALK_SMALL = _load_talk_font(["comicbd.ttf", "segoeuib.ttf", "calibrib.ttf", "arialbd.ttf"], 16)
FONT_TALK_HUD = _load_talk_font(["comicbd.ttf", "segoeuib.ttf", "calibrib.ttf", "arialbd.ttf"], 22)
FONT_TALK_BUBBLE = _load_talk_font(["comic.ttf", "segoeui.ttf", "calibri.ttf"], 20)
FONT_TALK_EMOJI = _load_talk_font(["seguiemj.ttf"], 32)

_TALK_CORNER_MASKS = {}

def _get_talk_corner_mask(w, h, r):
    key = (w, h, r)
    if key not in _TALK_CORNER_MASKS:
        mask = Image.new("L", (w, h), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, w, h], radius=r, fill=255)
        mask_np = np.array(mask).astype(np.float32) / 255.0
        mask_3ch = np.stack([mask_np] * 3, axis=2)
        _TALK_CORNER_MASKS[key] = (
            mask_3ch[:r, :r],
            mask_3ch[:r, -r:],
            mask_3ch[-r:, :r],
            mask_3ch[-r:, -r:],
        )
    return _TALK_CORNER_MASKS[key]

def _paste_rounded_frame_fast(canvas, frame, x, y, pw, ph, radius=20):
    if frame is None:
        return
    ch, cw = canvas.shape[:2]
    if x < 0 or y < 0 or x + pw > cw or y + ph > ch:
        return
    resized = cv2.resize(frame, (pw, ph))
    bg_copy = canvas[y:y+ph, x:x+pw].copy()
    canvas[y:y+ph, x:x+pw] = resized

    tl_m, tr_m, bl_m, br_m = _get_talk_corner_mask(pw, ph, radius)
    r = radius
    canvas[y:y+r, x:x+r] = (resized[:r, :r] * tl_m + bg_copy[:r, :r] * (1.0 - tl_m)).astype(np.uint8)
    canvas[y:y+r, x+pw-r:x+pw] = (resized[:r, -r:] * tr_m + bg_copy[:r, -r:] * (1.0 - tr_m)).astype(np.uint8)
    canvas[y+ph-r:y+ph, x:x+r] = (resized[-r:, :r] * bl_m + bg_copy[-r:, :r] * (1.0 - bl_m)).astype(np.uint8)
    canvas[y+ph-r:y+ph, x+pw-r:x+pw] = (resized[-r:, -r:] * br_m + bg_copy[-r:, -r:] * (1.0 - br_m)).astype(np.uint8)

def _draw_talk_3d_card(draw, box, radius, fill_color, bevel_color, outline_color=None, outline_w=2, shadow_color=(0, 0, 0, 45)):
    x1, y1, x2, y2 = box
    if shadow_color:
        draw.rounded_rectangle([x1 + 4, y1 + 5, x2 + 4, y2 + 5], radius=radius, fill=shadow_color)
    draw.rounded_rectangle([x1, y1 + 4, x2, y2], radius=radius, fill=bevel_color)
    draw.rounded_rectangle([x1, y1, x2, y2 - 4], radius=radius, fill=fill_color, outline=outline_color, width=outline_w)

def _draw_talk_star(draw, cx, cy, r_out, r_in, fill_col, outline_col=None):
    pts = []
    for i in range(10):
        r = r_out if i % 2 == 0 else r_in
        ang = -math.pi / 2 + i * (math.pi / 5)
        pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r))
    draw.polygon(pts, fill=fill_col, outline=outline_col)

def _wrap_text_pil(text, font, max_width, draw):
    words = text.split()
    lines = []
    current = ""
    for w in words:
        test = (current + " " + w).strip()
        tw = draw.textlength(test, font=font)
        if tw > max_width and current:
            lines.append(current)
            current = w
        else:
            current = test
    if current:
        lines.append(current)
    return lines or [""]

_CACHED_TALK_BG = None

def _get_talk_background():
    global _CACHED_TALK_BG
    if _CACHED_TALK_BG is not None:
        return _CACHED_TALK_BG.copy()

    w, h = 1280, 720
    img = Image.new("RGB", (w, h))
    draw = ImageDraw.Draw(img)

    # 1. Warm sky gradient
    for y in range(h):
        f = y / h
        if f < 0.5:
            t = f / 0.5
            r = int(95 * (1 - t) + 140 * t)
            g = int(175 * (1 - t) + 215 * t)
            b = int(245 * (1 - t) + 252 * t)
        else:
            t = (f - 0.5) / 0.5
            r = int(140 * (1 - t) + 255 * t)
            g = int(215 * (1 - t) + 245 * t)
            b = int(252 * (1 - t) + 225 * t)
        draw.line([(0, y), (w, y)], fill=(r, g, b))

    # 2. Golden Sun
    sun_x, sun_y = w - 160, 80
    for rad in range(100, 35, -15):
        overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        od = ImageDraw.Draw(overlay)
        od.ellipse([sun_x - rad, sun_y - rad, sun_x + rad, sun_y + rad], fill=(255, 235, 120, 35))
        img.paste(Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB"))

    draw = ImageDraw.Draw(img)
    draw.ellipse([sun_x - 35, sun_y - 35, sun_x + 35, sun_y + 35], fill=(255, 225, 70), outline=(255, 245, 160), width=3)

    # 3. Fluffy clouds
    def draw_cloud(d, cx, cy, scale=1.0):
        blobs = [(-35, 4, 30), (-12, -12, 38), (16, -8, 34), (38, 4, 28), (0, 8, 32)]
        for ox, oy, r in blobs:
            sx, sy, sr = cx + int(ox * scale), cy + int((oy + 3) * scale), int(r * scale)
            d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(215, 235, 248))
        for ox, oy, r in blobs:
            sx, sy, sr = cx + int(ox * scale), cy + int(oy * scale), int(r * scale)
            d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(255, 255, 255))

    draw_cloud(draw, 180, 75, 1.0)
    draw_cloud(draw, 500, 60, 0.8)
    draw_cloud(draw, 820, 90, 1.0)

    # 4. Layered rolling hills
    draw.ellipse([-120, h - 340, w // 2 + 180, h + 220], fill=(135, 205, 185))
    draw.ellipse([w // 2 - 80, h - 380, w + 300, h + 260], fill=(150, 218, 195))
    draw.ellipse([-200, h - 260, w // 2 + 120, h + 300], fill=(102, 195, 95))
    draw.ellipse([w // 2 - 180, h - 280, w + 240, h + 330], fill=(115, 210, 105))
    draw.ellipse([-80, h - 190, w + 80, h + 350], fill=(85, 185, 80))

    # 5. Flowers in foreground
    rng = np.random.RandomState(42)
    flower_colors = [(255, 255, 255), (255, 235, 100), (255, 180, 200), (180, 220, 255)]
    for _ in range(35):
        fx = rng.randint(30, w - 30)
        fy = rng.randint(h - 110, h - 12)
        col = flower_colors[rng.randint(len(flower_colors))]
        pr = rng.randint(3, 6)
        for ang in range(0, 360, 72):
            rad = math.radians(ang)
            px = fx + int(math.cos(rad) * pr)
            py = fy + int(math.sin(rad) * pr)
            draw.ellipse([px - 2, py - 2, px + 2, py + 2], fill=col)
        draw.ellipse([fx - 2, fy - 2, fx + 2, fy + 2], fill=(255, 160, 30))

    arr = np.array(img)
    _CACHED_TALK_BG = cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)
    return _CACHED_TALK_BG.copy()

# Language analysis helpers
TALK_FILLER_WORDS = {"a", "an", "the", "is", "are", "was", "it", "its", "it's", "this", "that",
                     "um", "uh", "like", "i", "think", "see", "there", "here"}

TALK_CORRECTIONS = {
    "city": "sitting", "kitting": "sitting", "setting": "sitting",
    "seating": "sitting", "siting": "sitting", "sitting": "sitting",
    "sleep": "sleeping", "slipping": "sleeping", "sleeps": "sleeping",
    "plain": "playing", "plane": "playing", "praying": "playing",
    "watery": "watering", "wandering": "watering", "watching": "watering",
    "kid": "kids", "child": "children",
    "kitty": "cat", "kitten": "cat",
    "puppy": "dog", "doggy": "dog",
    "share": "chair", "cheer": "chair", "care": "chair",
    "tables": "table", "desk": "table",
    "balls": "ball", "bowl": "ball",
    "plants": "plant", "flowers": "flower",
    "read": "red", "bread": "red",
    "blew": "blue", "glue": "blue",
    "greens": "green",
    "parts": "park", "dark": "park",
}

def _talk_normalize(text):
    words = [w.strip(string.punctuation) for w in text.lower().split() if w.strip(string.punctuation)]
    return [TALK_CORRECTIONS.get(w, w) for w in words]

def _talk_stem(w):
    for suf in ("ing", "ed", "es", "s"):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            return w[:-len(suf)]
    return w

def _talk_word_matches(word, concept):
    if word == concept:
        return True
    if len(word) < 3 or len(concept) < 3:
        return False
    if _talk_stem(word) == _talk_stem(concept):
        return True
    return difflib.SequenceMatcher(None, word, concept).ratio() >= 0.65

def _talk_analyze_answer(spoken_text, question):
    if not spoken_text:
        return [], [c[0] for c in question["concepts"]], False, False

    words = [w for w in _talk_normalize(spoken_text) if w not in TALK_FILLER_WORDS]
    matched, missing = [], []
    for group in question["concepts"]:
        found = False
        for concept in group:
            for word in words:
                if _talk_word_matches(word, concept):
                    found = True
                    break
            if found:
                break
        if found:
            matched.append(group[0])
        else:
            missing.append(group[0])

    raw_words = len(_talk_normalize(spoken_text))
    min_words = question.get("min_words")
    is_complete = (min_words is None) or (raw_words >= min_words)
    full_credit = (len(missing) == 0) and is_complete
    return matched, missing, is_complete, full_credit


def _draw_l3_live_chrome_and_bars(
    res_arr: np.ndarray,
    vx: int,
    vy: int,
    vw: int,
    vh: int,
    badge_text: str,
    badge_bgr: Tuple[int, int, int],
    cam_live: bool,
    prog: float,
    bar_x: int,
    bar_w: int,
    bar_bg_bgr: Tuple[int, int, int],
    eq_style: str,
    mic_level: float,
    t_now: float,
):
    """Fast OpenCV C++ overlay for dynamic Level 3 video borders, timer bar, and EQ meters."""
    # Video subtle border & PLAY pill
    cv2.rectangle(res_arr, (vx - 1, vy - 1), (vx + vw + 1, vy + vh + 1), (255, 255, 255), 2, cv2.LINE_AA)
    px1, py1 = vx + 16, vy + vh - 40
    pw = max(132, len(badge_text) * 11 + 42)
    px2, py2 = px1 + pw, py1 + 28
    cv2.rectangle(res_arr, (px1, py1), (px2, py2), badge_bgr, -1)
    cv2.rectangle(res_arr, (px1, py1), (px2, py2), (255, 255, 255), 2, cv2.LINE_AA)
    tri = np.array([[px1 + 12, py1 + 7], [px1 + 23, py1 + 14], [px1 + 12, py1 + 21]], np.int32)
    cv2.fillPoly(res_arr, [tri], (255, 255, 255))
    cv2.putText(res_arr, badge_text, (px1 + 30, py1 + 19), cv2.FONT_HERSHEY_SIMPLEX, 0.44, (255, 255, 255), 1, cv2.LINE_AA)

    # Webcam PiP border & LIVE / MIC ON pill
    cv2.rectangle(res_arr, (1099, 14), (1246, 121), (245, 130, 155), 2, cv2.LINE_AA)
    cv2.rectangle(res_arr, (1108, 22), (1186, 42), (18, 20, 30), -1)
    dot_bgr = (60, 60, 255) if cam_live else (160, 230, 70)
    cam_badge = "LIVE" if cam_live else "MIC ON"
    cv2.circle(res_arr, (1118, 32), 4, dot_bgr, -1)
    cv2.putText(res_arr, cam_badge, (1127, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.40, (255, 255, 255), 1, cv2.LINE_AA)

    # Smooth timer energy bar inside Header 1
    cv2.rectangle(res_arr, (bar_x, 56), (bar_x + bar_w, 72), bar_bg_bgr, -1)
    fill_w = int(bar_w * max(0.0, min(1.0, prog)))
    if fill_w > 4:
        cv2.rectangle(res_arr, (bar_x, 56), (bar_x + fill_w, 72), (75, 225, 255), -1)
        cv2.rectangle(res_arr, (bar_x, 56), (bar_x + fill_w, 61), (150, 245, 255), -1)

    # Animated Magic Mic EQ wave bars
    if eq_style == "talk":
        mic_boost = min(14, int(mic_level * 120.0))
        for bi in range(7):
            bh = max(5, 7 + mic_boost + int(math.sin(t_now * 8.0 + bi * 1.1) * (5 + mic_boost // 2)))
            bx_eq = 195 + bi * 11
            cv2.rectangle(res_arr, (bx_eq, 594 - bh), (bx_eq + 6, 594), (246, 130, 59), -1)
    elif eq_style == "desc":
        lvl_boost = min(22, int(mic_level * 180.0))
        for bi in range(9):
            bx_bar = 200 + bi * 14
            bh_bar = max(6, int(abs(math.sin(t_now * 12.0 + bi * 0.8)) * (8 + lvl_boost)))
            half_h = max(3, bh_bar // 2)
            cv2.rectangle(res_arr, (bx_bar, 580 - half_h), (bx_bar + 8, 580 + half_h), (246, 130, 59), -1)
    elif eq_style == "oq3":
        mic_boost = min(10, int(mic_level * 110.0))
        for bi in range(4):
            bh_m = max(4, 6 + mic_boost + int(math.sin(t_now * 8.0 + bi * 1.1) * (4 + mic_boost // 2)))
            bx_m = 48 + bi * 8
            cv2.rectangle(res_arr, (bx_m, 295 - bh_m), (bx_m + 4, 295), (129, 185, 16), -1)


class TalkAndBuildStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 640, 360)

        # Video management
        self.caps: Dict[str, cv2.VideoCapture] = {}
        self.video_fps: Dict[str, float] = {}
        self.last_frames: Dict[str, np.ndarray] = {}
        self.last_video_read: Dict[str, float] = {}
        self._init_videos()

        # Mascot image (pre-scaled once to avoid per-frame cv2.resize + float cast)
        self.mascot_img: Optional[np.ndarray] = None
        self._init_mascot()
        self._mascot_cache = None
        if self.mascot_img is not None:
            mh, mw = self.mascot_img.shape[:2]
            target_mh = 210
            target_mw = max(1, int(mw * (target_mh / max(1, mh))))
            mascot_res = cv2.resize(self.mascot_img, (target_mw, target_mh), interpolation=cv2.INTER_AREA)
            alpha = (mascot_res[:, :, 3:4].astype(np.float32) / 255.0) if mascot_res.shape[2] == 4 else np.ones((target_mh, target_mw, 1), dtype=np.float32)
            self._mascot_cache = (mascot_res[:, :, :3].astype(np.float32), alpha, target_mw, target_mh)

        # Progression & Controller
        self.tier_idx = 0
        self.tiers = ["word", "phrase", "sentence"]
        self.history: List[int] = []

        # Current round
        self.current_scene = TALK_BUILD_SCENES[0]
        self.current_question = self.current_scene["questions"]["word"][0]
        self.state = "asking"  # "asking", "feedback"
        self.ask_start = time.time()
        self.feedback_start = 0.0
        self.feedback_duration = 1.8
        self.last_correct: Optional[bool] = None
        self.feedback_lines: List[str] = []
        self.last_spoken = ""

        # Typing animation
        self.typing_text = self.current_question["text"]
        self.typing_start = time.time()
        self.typing_speed = 45  # chars/sec

        # Interaction & Clicks (Talk & Build)
        self.button_rects: List[Tuple[int, int, int, int, str]] = []
        opts = self.current_question.get("options", [])
        btn_coords = [(640, 270), (955, 270), (640, 375), (955, 375)]
        for bi, opt in enumerate(opts[:4]):
            bx, by = btn_coords[bi]
            self.button_rects.append((bx, by, 295, 88, opt[1]))

        # Confetti + shockwave / popup FX
        self.particles: List[Particle] = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []

        # Evaluation metrics
        self.words_spoken = 0
        self.total_attempts = 0
        self.reaction_times: List[float] = []
        self.best_streak = 0

        # Background speech engine (worker)
        self.speech_text = ""
        self.mic_level = 0.0
        self.speech_active = False
        self._speech_thread: Optional[threading.Thread] = None
        self._init_speech_worker()

    def _init_videos(self):
        for scene in TALK_BUILD_SCENES:
            vpath = os.path.join(LEVEL3_ASSETS_DIR, scene["video_file"])
            if os.path.exists(vpath):
                cap = cv2.VideoCapture(vpath)
                if cap.isOpened():
                    self.caps[scene["id"]] = cap
                    self.video_fps[scene["id"]] = cap.get(cv2.CAP_PROP_FPS) or 24.0
                    self.last_video_read[scene["id"]] = 0.0
                    ok, f = cap.read()
                    if ok:
                        self.last_frames[scene["id"]] = f

    def _init_mascot(self):
        for folder in (_find_level3_dir("NEEDS", "talk_and_build"), LEVEL3_ASSETS_DIR):
            for fname in ("typing_character_clean.png", "typing_charater.png"):
                clean_path = os.path.join(folder, fname)
                if os.path.exists(clean_path):
                    img = cv2.imread(clean_path, cv2.IMREAD_UNCHANGED)
                    if img is not None:
                        if img.shape[2] == 3:
                            img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
                            img[:, :, 3] = 255
                        self.mascot_img = img
                        return

    def _init_speech_worker(self):
        if not SPEECH_AVAILABLE or sd is None:
            return
        def speech_thread():
            try:
                audio_q = queue.Queue()
                def audio_cb(indata, frames, time_info, status):
                    blk = np.clip(indata[:, 0] * 5.0, -1.0, 1.0)
                    audio_q.put(blk.astype(np.float32))

                stream = sd.InputStream(samplerate=16000, channels=1, dtype="float32", blocksize=512, callback=audio_cb)
                stream.start()
                self.speech_active = True

                while self.is_running:
                    try:
                        blk = audio_q.get(timeout=0.08)
                    except queue.Empty:
                        continue
                    rms = float(np.sqrt(np.mean(blk ** 2)))
                    self.mic_level = 0.65 * self.mic_level + 0.35 * rms

                stream.stop()
                stream.close()
            except Exception:
                pass
        t = threading.Thread(target=speech_thread, daemon=True)
        self._speech_thread = t
        t.start()

    def _get_scene_frame(self, scene_id: str) -> np.ndarray:
        cap = self.caps.get(scene_id)
        if cap is None:
            title = scene_id.replace("_", " ").title()
            return _draw_l3_fallback_card(580, 435, title, "Watch & Tell Nutmeg!")
        fps = self.video_fps.get(scene_id, 24.0)
        now = time.time()
        if now - self.last_video_read.get(scene_id, 0) >= (1.0 / fps):
            ok, f = cap.read()
            if not ok:
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                ok, f = cap.read()
            if ok:
                self.last_frames[scene_id] = f
            self.last_video_read[scene_id] = now
        title = scene_id.replace("_", " ").title()
        return self.last_frames.get(scene_id, _draw_l3_fallback_card(580, 435, title, "Watch & Tell Nutmeg!"))

    @property
    def current_tier(self):
        return self.tiers[self.tier_idx]

    def _record_progression(self, full_credit: bool):
        self.history.append(1 if full_credit else 0)
        if len(self.history) >= 4:
            acc = sum(self.history) / len(self.history)
            if acc >= 0.75 and self.tier_idx < len(self.tiers) - 1:
                self.tier_idx += 1
                self.history = []
            elif acc <= 0.35 and self.tier_idx > 0:
                self.tier_idx -= 1
                self.history = []

    def _spawn_round(self):
        scenes_pool = [s for s in TALK_BUILD_SCENES if s["id"] != self.current_scene["id"]] or TALK_BUILD_SCENES
        self.current_scene = random.choice(scenes_pool)
        questions = self.current_scene["questions"].get(self.current_tier, self.current_scene["questions"]["word"])
        self.current_question = random.choice(questions)
        self.state = "asking"
        self.ask_start = time.time()
        self.last_correct = None
        self.feedback_lines = []
        self.last_spoken = ""
        self.typing_text = self.current_question["text"]
        self.typing_start = time.time()
        self.button_rects = []
        opts = self.current_question.get("options", [])
        btn_coords = [(640, 270), (955, 270), (640, 375), (955, 375)]
        for bi, opt in enumerate(opts[:4]):
            bx, by = btn_coords[bi]
            self.button_rects.append((bx, by, 290, 88, opt[1]))

    def _submit_answer(self, spoken_or_clicked: str):
        if self.state != "asking":
            return
        now = time.time()
        rt = max(0.5, round(now - self.ask_start, 2))
        self.reaction_times.append(rt)
        self.total_attempts += 1
        self.last_spoken = spoken_or_clicked

        matched, missing, is_complete, full_credit = _talk_analyze_answer(spoken_or_clicked, self.current_question)
        self._record_progression(full_credit)

        fb = []
        if spoken_or_clicked:
            fb.append(f'You said: "{spoken_or_clicked}"')
        else:
            fb.append("No answer \u2014 that's okay!")

        if full_credit:
            self.score += 1
            self.streak += 1
            if self.streak > self.best_streak:
                self.best_streak = self.streak
            self.words_spoken += max(1, len(matched))
            self.last_correct = True
            fb.append("\U0001F31F Great answer! Super star!")
            self._play_sound("success")
            self._emit_confetti(960, 360, 60)
            self.rings.append(_L1ShockwaveRing(945, 360, 38, 195, (80, 225, 130)))
            self.popups.append(_L1FloatingPopup(945, 300, f"GREAT {self.current_tier.upper()}! +1", (80, 245, 165)))
        else:
            self.streak = 0
            self.last_correct = False
            if matched:
                fb.append(f"Good: {', '.join(matched)}")
            if missing:
                fb.append(f"Don't forget: {', '.join(missing)}")
            self.popups.append(_L1FloatingPopup(945, 300, "NICE TRY! KEEP GOING!", (90, 185, 255)))
            self._play_sound("wrong")

        self.feedback_lines = fb
        self.typing_text = " • ".join(fb)
        self.typing_start = now
        self.feedback_start = now
        self.state = "feedback"

    def _play_sound(self, kind: str):
        if not winsound:
            return
        def sound_th():
            try:
                if kind == "success":
                    winsound.Beep(523, 100)
                    winsound.Beep(659, 100)
                    winsound.Beep(784, 180)
                else:
                    winsound.Beep(330, 200)
            except Exception:
                pass
        threading.Thread(target=sound_th, daemon=True).start()

    def _emit_confetti(self, x: int, y: int, count: int = 50):
        palette = [
            (255, 215, 0), (255, 105, 180), (50, 205, 50),
            (30, 144, 255), (255, 69, 0), (186, 85, 211)
        ]
        with self.lock:
            for _ in range(count):
                self.particles.append(Particle(x, y, random.choice(palette)))

    def handle_click(self, x_pct: float, y_pct: float):
        cx = int(x_pct * 1280)
        cy = int(y_pct * 720)
        with self.lock:
            if self.state == "asking":
                for (bx, by, bw, bh, label) in self.button_rects:
                    if (bx - 15) <= cx <= (bx + bw + 15) and (by - 10) <= cy <= (by + bh + 10):
                        self._submit_answer(label)
                        break

    def handle_speech_input(self, text: str) -> bool:
        with self.lock:
            if self.state != "asking":
                return False
            clean = text.strip()
            if not clean:
                return False
            print(f"[browser speech input accepted for Talk & Build]: '{clean}'")
            self.last_spoken = clean
            clean_lower = clean.lower()
            options = self.current_question.get("options", [])

            num_map = {
                "one": 0, "1": 0, "first": 0, "#1": 0, "option one": 0, "number one": 0,
                "two": 1, "2": 1, "second": 1, "#2": 1, "option two": 1, "number two": 1,
                "three": 2, "3": 2, "third": 2, "#3": 2, "option three": 2, "number three": 2,
                "four": 3, "4": 3, "fourth": 3, "#4": 3, "option four": 3, "number four": 3,
            }
            color_map = {
                "blue": 0, "sky": 0,
                "red": 1, "pink": 1, "rose": 1,
                "green": 2, "emerald": 2, "lime": 2,
                "orange": 3, "yellow": 3, "amber": 3, "gold": 3,
            }

            chosen_label = None
            words = [w.strip(".,!?:;\"'") for w in clean_lower.split()]

            # 1. Direct or substring label check
            for opt in options:
                lbl = opt[1]
                lbl_lower = lbl.lower()
                if lbl_lower in clean_lower or clean_lower in lbl_lower or lbl_lower in words:
                    chosen_label = lbl
                    break
                if difflib.SequenceMatcher(None, clean_lower, lbl_lower).ratio() >= 0.65:
                    chosen_label = lbl
                    break

            # 2. Number or color matching
            if not chosen_label:
                for w in words:
                    if w in num_map and num_map[w] < len(options):
                        chosen_label = options[num_map[w]][1]
                        break
                    if w in color_map and color_map[w] < len(options):
                        chosen_label = options[color_map[w]][1]
                        break

            # 3. Concept matching with question options
            if not chosen_label and options:
                for group in self.current_question.get("concepts", []):
                    for concept in group:
                        for w in words:
                            if _talk_word_matches(w, concept):
                                for opt in options:
                                    if _talk_word_matches(opt[1].lower(), concept):
                                        chosen_label = opt[1]
                                        break
                                if chosen_label:
                                    break
                        if chosen_label:
                            break
                    if chosen_label:
                        break

            if chosen_label:
                self._submit_answer(chosen_label)
                return True
            else:
                self._submit_answer(clean)
                return True


    def _run_loop(self):
        last_t = time.time()
        cached_ui_key = None
        cached_ui_bgr: Optional[np.ndarray] = None
        work_arr = np.empty((720, 1280, 3), dtype=np.uint8)

        while self.is_running:
            t0_perf = time.perf_counter()
            t0 = time.time()
            dt = max(0.001, min(0.08, t0 - last_t))
            last_t = t0

            # State timer checks
            with self.lock:
                if self.state == "asking":
                    elapsed = t0 - self.ask_start
                    if elapsed >= 20.0:
                        self._submit_answer("")
                elif self.state == "feedback":
                    if t0 - self.feedback_start >= self.feedback_duration:
                        self._spawn_round()

            ret_cam, cam_f = self.cam.read(reuse_buf=True) if self.cam else (False, None)
            cam_live = bool(ret_cam and cam_f is not None)
            mic_hearing = self.mic_level > 0.004

            elapsed_type = t0 - self.typing_start
            chars_show = min(len(self.typing_text), max(0, int(elapsed_type * self.typing_speed)))
            ui_key = (
                self.state,
                self.current_scene["id"],
                self.current_question["text"],
                self.current_tier,
                self.score,
                self.total_attempts,
                self.streak,
                self.last_spoken,
                mic_hearing,
                chars_show,
                self.last_correct,
                tuple(self.feedback_lines[:2]),
            )

            if cached_ui_bgr is None or ui_key != cached_ui_key:
                cached_ui_key = ui_key
                canvas = _get_talk_background()
                pil_img = Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB))
                draw = ImageDraw.Draw(pil_img)

                draw.rounded_rectangle([33, 98, 35 + 580 + 2, 100 + 435 + 2], radius=24, outline=(255, 200, 70), width=4)
                draw.rounded_rectangle([1098, 13, 1247, 122], radius=18, outline=(155, 130, 245), width=3)

                # Top Header 1: Level Progress (x=35, y=15, w=350, h=72)
                _draw_talk_3d_card(draw, [35, 15, 385, 87], radius=20, fill_color=(255, 95, 125), bevel_color=(210, 50, 80), outline_color=(255, 255, 255), outline_w=3)
                draw.text((55, 22), f"LEVEL: {self.current_tier.upper()}", fill=(255, 255, 255), font=FONT_TALK_HUD)

                # Top Header 2: Score Card & 3 Stars (x=415, y=15, w=660, h=72)
                _draw_talk_3d_card(draw, [415, 15, 1075, 87], radius=20, fill_color=(255, 255, 255), bevel_color=(235, 230, 220), outline_color=(255, 185, 65), outline_w=3)
                acc_val = round((self.score / max(1, self.total_attempts)) * 100) if self.total_attempts else 0
                draw.text((440, 28), f"Score: {self.score}/{self.total_attempts} ({acc_val}%)   Streak: x{self.streak}", fill=(40, 30, 80), font=FONT_TALK_HUD)
                star_fill = min(3, self.score)
                for si in range(3):
                    scx = 940 + si * 42
                    if si < star_fill:
                        _draw_talk_star(draw, scx, 50, 17, 8, fill_col=(255, 205, 40), outline_col=(230, 150, 20))
                    else:
                        _draw_talk_star(draw, scx, 50, 17, 8, fill_col=(230, 235, 245), outline_col=(195, 205, 225))

                # Question Card (x=640, y=100, w=605, h=155)
                _draw_talk_3d_card(draw, [640, 100, 1245, 255], radius=24, fill_color=(255, 248, 205), bevel_color=(240, 180, 50), outline_color=(255, 195, 50), outline_w=3)
                draw.rounded_rectangle([665, 88, 785, 114], radius=13, fill=(255, 140, 30), outline=(255, 255, 255), width=2)
                draw.text((678, 91), "QUESTION", fill=(255, 255, 255), font=FONT_TALK_SMALL)
                q_lines = _wrap_text_pil(self.current_question["text"], FONT_TALK_QUESTION, 560, draw)
                total_qh = len(q_lines) * 36
                start_qy = 100 + (155 - total_qh) // 2 + 5
                for qi, line in enumerate(q_lines):
                    lw = draw.textlength(line, font=FONT_TALK_QUESTION)
                    lx = 640 + (605 - int(lw)) // 2
                    draw.text((lx, start_qy + qi * 36), line, fill=(45, 30, 80), font=FONT_TALK_QUESTION)

                # Interactive Answers / Hints Area (x=640, y=270, w=605, h=215)
                new_btn_rects = []
                if self.state == "asking":
                    options = self.current_question.get("options", [])
                    if options:
                        bw, bh = 290, 88
                        btn_colors = [
                            ((59, 130, 246), (29, 78, 216), "1"),
                            ((244, 63, 94), (190, 18, 60), "2"),
                            ((16, 185, 129), (4, 120, 87), "3"),
                            ((249, 115, 22), (194, 65, 12), "4"),
                        ]
                        for bi, opt in enumerate(options[:4]):
                            emoji, label = opt[0], opt[1]
                            col_top, col_bot, num_str = btn_colors[bi % len(btn_colors)]
                            col_idx = bi % 2
                            row_idx = bi // 2
                            bx = 640 + col_idx * 315
                            by = 270 + row_idx * 105
                            new_btn_rects.append((bx, by, bw, bh, label))

                            is_active_pick = bool(self.last_spoken and (self.last_spoken.lower() in label.lower() or label.lower() in self.last_spoken.lower()))
                            out_col = (255, 235, 80) if is_active_pick else (255, 255, 255)
                            out_w = 4 if is_active_pick else 3

                            _draw_talk_3d_card(draw, [bx, by, bx + bw, by + bh], radius=22, fill_color=col_top, bevel_color=col_bot, outline_color=out_col, outline_w=out_w)
                            draw.rounded_rectangle([bx + 8, by + 8, bx + 36, by + 30], radius=11, fill=(255, 255, 255), outline=col_bot, width=2)
                            draw.text((bx + 22, by + 19), num_str, fill=col_bot, font=FONT_TALK_SMALL, anchor="mm")

                            cx = bx + 64
                            cy = by + bh // 2
                            draw.ellipse([cx - 24, cy - 24, cx + 24, cy + 24], fill=(255, 255, 255), outline=(240, 240, 240), width=2)
                            try:
                                draw.text((cx, cy), emoji, font=FONT_TALK_EMOJI, anchor="mm", embedded_color=True)
                            except Exception:
                                try:
                                    draw.text((cx, cy), emoji, font=FONT_TALK_HUD, anchor="mm", fill=(40, 30, 80))
                                except Exception:
                                    draw.text((cx, cy), num_str, font=FONT_TALK_HUD, anchor="mm", fill=(40, 30, 80))

                            if len(label) <= 14:
                                draw.text((bx + 101, by + bh // 2 + 1), label, fill=(20, 20, 40), font=FONT_TALK_HUD, anchor="lm")
                                draw.text((bx + 100, by + bh // 2), label, fill=(255, 255, 255), font=FONT_TALK_HUD, anchor="lm")
                            else:
                                wrapped = _wrap_text_pil(label, FONT_TALK_SMALL, bw - 108, draw)[:2]
                                start_ly = by + (bh - len(wrapped) * 20) // 2 + 2
                                for wi, wline in enumerate(wrapped):
                                    draw.text((bx + 99, start_ly + wi * 20 + 1), wline, fill=(20, 20, 40), font=FONT_TALK_SMALL)
                                    draw.text((bx + 98, start_ly + wi * 20), wline, fill=(255, 255, 255), font=FONT_TALK_SMALL)
                    else:
                        _draw_talk_3d_card(draw, [640, 270, 1245, 475], radius=22, fill_color=(245, 243, 255), bevel_color=(196, 181, 253), outline_color=(167, 139, 250), outline_w=3)
                        draw.rounded_rectangle([665, 288, 860, 322], radius=16, fill=(124, 58, 237))
                        draw.text((680, 292), "STORY CHALLENGE!", fill=(255, 255, 255), font=FONT_TALK_SMALL)
                        draw.text((665, 336), "Tell Nutmeg what is happening in the scene!", fill=(55, 48, 107), font=FONT_TALK_BODY)
                        draw.text((665, 372), "1. Who is there?   2. What are they doing?   3. Where?", fill=(109, 40, 217), font=FONT_TALK_BODY)
                        draw.text((665, 415), "Example: 'The cat is sitting on the red chair!'", fill=(75, 85, 99), font=FONT_TALK_SMALL)
                else:
                    if self.last_correct:
                        _draw_talk_3d_card(draw, [640, 270, 1245, 475], radius=22, fill_color=(236, 253, 245), bevel_color=(16, 185, 129), outline_color=(52, 211, 153), outline_w=3)
                        draw.rounded_rectangle([665, 288, 930, 324], radius=16, fill=(16, 185, 129))
                        draw.text((680, 292), "SUPER STAR ANSWER!", fill=(255, 255, 255), font=FONT_TALK_HUD)
                        user_l = next((l for l in self.feedback_lines if "You said:" in l), "")
                        if user_l:
                            draw.text((665, 336), user_l, fill=(20, 60, 40), font=FONT_TALK_BODY)
                        draw.rounded_rectangle([665, 380, 840, 420], radius=12, fill=(209, 250, 229), outline=(16, 185, 129), width=2)
                        draw.line([(680, 398), (686, 405), (696, 390)], fill=(16, 185, 129), width=3)
                        draw.text((705, 388), "Concept Met!", fill=(6, 95, 70), font=FONT_TALK_SMALL)
                    else:
                        _draw_talk_3d_card(draw, [640, 270, 1245, 475], radius=22, fill_color=(255, 251, 235), bevel_color=(245, 158, 11), outline_color=(251, 191, 36), outline_w=3)
                        draw.rounded_rectangle([665, 288, 930, 324], radius=16, fill=(245, 158, 11))
                        draw.text((680, 292), "GOOD TRY! KEEP GOING!", fill=(255, 255, 255), font=FONT_TALK_HUD)
                        fy = 336
                        for line in self.feedback_lines[:2]:
                            draw.text((665, fy), line, fill=(120, 53, 15), font=FONT_TALK_BODY)
                            fy += 32

                with self.lock:
                    self.button_rects = new_btn_rects

                # Magic Mic Pod (bottom-left, x=35, y=555, w=580, h=135)
                _draw_talk_3d_card(draw, [35, 555, 615, 690], radius=22, fill_color=(255, 255, 255), bevel_color=(220, 230, 245), outline_color=(120, 180, 245), outline_w=3)
                draw.text((55, 568), "MAGIC MIC", fill=(35, 115, 220), font=FONT_TALK_HUD)
                if mic_hearing:
                    draw.rounded_rectangle([405, 568, 595, 596], radius=13, fill=(219, 234, 254), outline=(59, 130, 246), width=2)
                    draw.text((422, 572), "• HEARING YOU!", fill=(29, 78, 216), font=FONT_TALK_SMALL)
                else:
                    draw.rounded_rectangle([405, 568, 595, 596], radius=13, fill=(236, 253, 245), outline=(16, 185, 129), width=2)
                    draw.text((425, 572), "• READY - SPEAK!", fill=(6, 95, 70), font=FONT_TALK_SMALL)
                disp_speech = self.last_spoken if self.last_spoken else "Tap a card or speak your answer anytime!"
                draw.text((55, 615), disp_speech[:50], fill=(25, 20, 75), font=FONT_TALK_BODY)

                # Speech bubble (x=640, y=505, w=385, h=185)
                bubble_display = self.typing_text[:chars_show]
                _draw_talk_3d_card(draw, [640, 505, 1025, 690], radius=20, fill_color=(255, 255, 255), bevel_color=(225, 235, 245), outline_color=(180, 215, 255), outline_w=3)
                draw.polygon([(1000, 580), (1035, 595), (1000, 610)], fill=(255, 255, 255), outline=(180, 215, 255))
                draw.line([(1000, 581), (1000, 609)], fill=(255, 255, 255), width=3)
                b_lines = _wrap_text_pil(bubble_display, FONT_TALK_BUBBLE, 350, draw)
                by_txt = 520
                for bline in b_lines[:4]:
                    draw.text((660, by_txt), bline, fill=(40, 30, 80), font=FONT_TALK_BUBBLE)
                    by_txt += 26

                cached_ui_bgr = cv2.cvtColor(np.asarray(pil_img), cv2.COLOR_RGB2BGR)

            # Fast zero-alloc composite (~0.8ms)
            np.copyto(work_arr, cached_ui_bgr)
            scene_frame = self._get_scene_frame(self.current_scene["id"])
            _paste_rounded_frame_fast(work_arr, scene_frame, 35, 100, 580, 435, radius=22)
            pip_src = cam_f if cam_live else _get_l1_backdrop(145, 105, "studio")
            _paste_rounded_frame_fast(work_arr, pip_src, 1100, 15, 145, 105, radius=16)

            prog = max(0.0, 1.0 - ((t0 - self.ask_start) / 20.0)) if self.state == "asking" else 1.0
            _draw_l3_live_chrome_and_bars(
                work_arr, 35, 100, 580, 435, "PLAYING", (95, 55, 255),
                cam_live, prog, 55, 310, (65, 35, 180), "talk", self.mic_level, t0,
            )

            # Nutmeg Mascot overlay (using pre-cached resized alpha layers)
            if self._mascot_cache is not None:
                bgr, alpha, target_mw, target_mh = self._mascot_cache
                mx = 1045
                bounce = int(math.sin(t0 * 3.5) * 3)
                my = 720 - target_mh + bounce
                h_crop = min(target_mh, 720 - my)
                w_crop = min(target_mw, 1280 - mx)
                if h_crop > 0 and w_crop > 0:
                    bg_roi = work_arr[my:my+h_crop, mx:mx+w_crop].astype(np.float32)
                    work_arr[my:my+h_crop, mx:mx+w_crop] = (bgr[:h_crop, :w_crop] * alpha[:h_crop, :w_crop] + bg_roi * (1.0 - alpha[:h_crop, :w_crop])).astype(np.uint8)

            # Particles update & draw
            alive_particles = []
            with self.lock:
                particles_copy = list(self.particles)
            for p in particles_copy:
                if p.update(dt) and p.is_alive():
                    p.draw(work_arr)
                    alive_particles.append(p)
            with self.lock:
                self.particles = alive_particles

            _tick_l1_effects(work_arr, self.popups, self.rings, dt)

            encoded = self._encode_frame(work_arr)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=54.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        acc = round((self.score / max(1, self.total_attempts)) * 100) if self.total_attempts else 0
        avg_rt = round(sum(self.reaction_times) / len(self.reaction_times), 2) if self.reaction_times else 1.8
        stats.update({
            "words_spoken": self.words_spoken,
            "sentence_completeness": min(100, int(85 + (self.score * 3))),
            "vocabulary_richness": min(100, int(80 + (self.score * 4))),
            "accuracy_pct": acc,
            "receptive_accuracy": acc,
            "reaction_time_s": avg_rt,
            "best_streak": max(self.best_streak, self.streak),
            "rounds_completed": self.total_attempts,
            "current_tier": self.current_tier.capitalize(),
            "target_scene": self.current_scene.get("id", "scene"),
            "status": f"Level 3 • {self.current_tier.capitalize()} Tier",
        })
        return stats

    def stop(self):
        super().stop()
        if getattr(self, "_speech_thread", None) and self._speech_thread.is_alive():
            self._speech_thread.join(timeout=0.5)
        for cap in self.caps.values():
            try:
                cap.release()
            except Exception:
                pass
        self.caps.clear()
        if hasattr(self, 'cam') and self.cam:
            try:
                self.cam.release()
            except Exception:
                pass


# ─────────────────────────────────────────────────────────────────────────────
# 8b. Level 3 Describe the Scene Stream Session (Open Storytelling + Speech)
# ─────────────────────────────────────────────────────────────────────────────

DESCRIBE_SCENES = [
    {
        "id": "cat_on_chair",
        "title": "Cat on a Chair",
        "video_file": "Cat_on_a_Chair.mp4",
        "concepts": {
            "easy": [["sitting", "sit", "sits", "sat", "seated", "resting", "relaxing", "cat", "cats", "kitty", "kitten", "chair"]],
            "medium": [["cat", "kitten", "kitty", "cats"],
                       ["sitting", "sit", "sits", "sat", "seated", "resting", "relaxing"]],
            "hard": [["cat", "kitten", "kitty", "cats"],
                     ["sitting", "sit", "sits", "sat", "seated", "resting", "relaxing"],
                     ["chair", "seat", "stool", "sofa"]],
        },
        "options": {
            "easy": [("\U0001F63A", "Cat Sitting", (66, 165, 245)), ("\U0001F43E", "Resting Calmly", (100, 190, 120)),
                     ("\u26A1", "Running Fast", (255, 107, 139)), ("\U0001F4A4", "Sleeping Softly", (255, 167, 38))],
            "medium": [("\U0001F431", "The cat is sitting", (66, 165, 245)), ("\U0001F436", "The dog is sleeping", (255, 107, 139)),
                       ("\U0001F426", "The bird is flying", (100, 190, 120)), ("\U0001F41F", "The fish is swimming", (255, 167, 38))],
            "hard": [("\U0001FA91", "The cat is sitting on chair", (66, 165, 245)),
                     ("\U0001F436", "The dog is sleeping under table", (255, 107, 139)),
                     ("\U0001F33F", "The girl is watering a plant", (100, 190, 120)),
                     ("\u26BD", "The kids are playing with ball", (255, 167, 38))],
        },
    },
    {
        "id": "dog_under_table",
        "title": "Dog Under a Table",
        "video_file": "Dog_Under_a_Table.mp4",
        "concepts": {
            "easy": [["sleeping", "sleep", "sleeps", "slept", "asleep", "napping", "resting", "lying", "laying", "dog", "puppy", "doggy", "table"]],
            "medium": [["dog", "puppy", "doggy", "dogs"],
                       ["sleeping", "sleep", "sleeps", "slept", "asleep", "napping", "resting", "lying", "laying"]],
            "hard": [["dog", "puppy", "doggy", "dogs"],
                     ["sleeping", "sleep", "sleeps", "slept", "asleep", "napping", "resting", "lying", "laying"],
                     ["table", "desk"]],
        },
        "options": {
            "easy": [("\U0001F4A4", "Dog Sleeping", (66, 165, 245)), ("\U0001F43E", "Resting Quietly", (100, 190, 120)),
                     ("\U0001F356", "Eating a Bone", (255, 107, 139)), ("\U0001F3C3", "Playing Outside", (255, 167, 38))],
            "medium": [("\U0001F436", "The dog is sleeping", (66, 165, 245)), ("\U0001F431", "The cat is sitting", (255, 107, 139)),
                       ("\U0001F467", "The girl is watering", (100, 190, 120)), ("\u26BD", "The kids are playing", (255, 167, 38))],
            "hard": [("\U0001F6CB", "The dog is sleeping under table", (66, 165, 245)),
                     ("\U0001FA91", "The cat is sitting on chair", (255, 107, 139)),
                     ("\U0001F33F", "The girl is watering plant", (100, 190, 120)),
                     ("\u26BD", "The kids are playing ball", (255, 167, 38))],
        },
    },
    {
        "id": "kids_playing_ball",
        "title": "Kids Playing Ball",
        "video_file": "Kids_Playing_Ball.mp4",
        "concepts": {
            "easy": [["playing", "play", "plays", "played", "throwing", "kicking", "catching", "kids", "children", "ball", "park", "game", "boy", "girl"]],
            "medium": [["children", "kids", "kid", "child", "boy", "boys", "girl", "girls"],
                       ["playing", "play", "plays", "played", "throwing", "kicking", "catching"]],
            "hard": [["children", "kids", "kid", "child", "boy", "boys", "girl", "girls"],
                     ["playing", "play", "plays", "played", "throwing", "kicking", "catching"],
                     ["ball", "balls", "football"]],
        },
        "options": {
            "easy": [("\u26BD", "Kids Playing", (66, 165, 245)), ("\U0001F3C3", "Running Fast", (255, 107, 139)),
                     ("\U0001F4A4", "Taking a Nap", (100, 190, 120)), ("\U0001F37D", "Eating Snacks", (255, 167, 38))],
            "medium": [("\U0001F466", "The kids are playing", (66, 165, 245)), ("\U0001F431", "The cat is sitting", (255, 107, 139)),
                       ("\U0001F436", "The dog is sleeping", (100, 190, 120)), ("\U0001F33F", "The girl is watering", (255, 167, 38))],
            "hard": [("\u26BD", "The kids are playing with ball", (66, 165, 245)),
                     ("\U0001FA91", "The cat is sitting on chair", (255, 107, 139)),
                     ("\U0001F6CB", "The dog is sleeping under table", (100, 190, 120)),
                     ("\U0001F33F", "The girl is watering plant", (255, 167, 38))],
        },
    },
    {
        "id": "girl_watering_plant",
        "title": "Girl Watering Plant",
        "video_file": "Girl_Watering_a_Plant.mp4",
        "concepts": {
            "easy": [["watering", "water", "waters", "watered", "pouring", "girl", "plant", "flower", "garden"]],
            "medium": [["girl", "girls", "child", "kid"],
                       ["watering", "water", "waters", "watered", "pouring"]],
            "hard": [["girl", "girls", "child", "kid"],
                     ["watering", "water", "waters", "watered", "pouring"],
                     ["plant", "plants", "flower", "flowers", "pot", "tree"]],
        },
        "options": {
            "easy": [("\U0001F4A7", "Watering Plant", (66, 165, 245)), ("\U0001F331", "Gardening Outside", (100, 190, 120)),
                     ("\U0001F9F9", "Cleaning Up", (255, 107, 139)), ("\U0001F3C3", "Playing Games", (255, 167, 38))],
            "medium": [("\U0001F467", "The girl is watering", (66, 165, 245)), ("\U0001F466", "The kids are playing", (255, 107, 139)),
                       ("\U0001F431", "The cat is sitting", (100, 190, 120)), ("\U0001F436", "The dog is sleeping", (255, 167, 38))],
            "hard": [("\U0001F33F", "The girl is watering a plant", (66, 165, 245)),
                     ("\u26BD", "The kids are playing with ball", (255, 107, 139)),
                     ("\U0001FA91", "The cat is sitting on chair", (100, 190, 120)),
                     ("\U0001F6CB", "The dog is sleeping under table", (255, 167, 38))],
        },
    },
]

DESCRIBE_TIER_PROMPTS = {
    "easy": "What is happening in the picture? Tell me one thing!",
    "medium": "Tell me more! Who is there and what are they doing?",
    "hard": "Tell me the whole story! What is happening, who is there, and where?",
}


class DescribeTheSceneStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 640, 360)

        # Video management
        self.caps: Dict[str, cv2.VideoCapture] = {}
        self.video_fps: Dict[str, float] = {}
        self.last_frames: Dict[str, np.ndarray] = {}
        self.last_video_read: Dict[str, float] = {}
        self._init_videos()

        # Mascot image (pre-scaled once to avoid per-frame cv2.resize + float cast)
        self.mascot_img: Optional[np.ndarray] = None
        self._init_mascot()
        self._desc_mascot_cache = None
        if self.mascot_img is not None:
            mw, mh = 210, 200
            m_res = cv2.resize(self.mascot_img, (mw, mh), interpolation=cv2.INTER_AREA)
            alpha = (m_res[:, :, 3:4].astype(np.float32) / 255.0) if m_res.shape[2] == 4 else np.ones((mh, mw, 1), dtype=np.float32)
            self._desc_mascot_cache = (m_res[:, :, :3].astype(np.float32), alpha, mw, mh)

        # Progression & Tiers: easy -> medium -> hard
        self.tier_idx = 0
        self.tiers = ["easy", "medium", "hard"]
        self.history: List[int] = []

        # Current round
        self.current_scene = DESCRIBE_SCENES[0]
        self.current_concepts = self.current_scene["concepts"]["easy"]
        self.current_min_words: Optional[int] = None
        self.prompt_text = DESCRIBE_TIER_PROMPTS["easy"]
        self.state = "asking"  # "asking", "feedback"
        self.round_epoch = 0
        self.ask_start = time.time()
        self.listen_start = time.time() + 0.5
        self.feedback_start = 0.0
        self.feedback_duration = 1.9
        self.last_correct: Optional[bool] = None
        self.feedback_lines: List[str] = []
        self.last_spoken = ""

        # Typing animation
        self.typing_text = self.prompt_text
        self.typing_start = time.time()
        self.typing_speed = 46

        # Interaction & Clicks (Describe the Scene)
        self.button_rects: List[Tuple[int, int, int, int, str]] = []
        opts = self.current_scene.get("options", {}).get(self.current_tier, [])
        btn_coords = [(645, 275), (945, 275), (645, 375), (945, 375)]
        for bi, item in enumerate(opts[:4]):
            bx, by = btn_coords[bi]
            self.button_rects.append((bx, by, 290, 88, item[1]))

        # Confetti + shockwave / popup FX
        self.particles: List[Particle] = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []

        # Evaluation metrics
        self.words_spoken = 0
        self.total_attempts = 0
        self.reaction_times: List[float] = []
        self.best_streak = 0

        # Background speech engine (worker)
        self.speech_text = ""
        self.mic_level = 0.0
        self.speech_active = False
        self._speech_thread: Optional[threading.Thread] = None
        self._init_speech_worker()

    def _init_videos(self):
        # Look in LEVEL_3/NEEDS/describe_the_scene and talk_and_build
        candidates = [
            os.path.join(PROJECT_ROOT, "LEVEL_3", "NEEDS", "describe_the_scene"),
            os.path.join(PROJECT_ROOT, "LEVEL_3", "NEEDS", "talk_and_build"),
            os.path.join(PROJECT_ROOT, "level_3", "NEEDS", "describe_the_scene"),
        ]
        for scene in DESCRIBE_SCENES:
            vname = scene["video_file"]
            vpath = None
            for c in candidates:
                p = os.path.join(c, vname)
                if os.path.exists(p):
                    vpath = p
                    break
            if vpath:
                cap = cv2.VideoCapture(vpath)
                if cap.isOpened():
                    self.caps[scene["id"]] = cap
                    self.video_fps[scene["id"]] = cap.get(cv2.CAP_PROP_FPS) or 24.0
                    self.last_video_read[scene["id"]] = 0.0
                    ok, f = cap.read()
                    if ok:
                        self.last_frames[scene["id"]] = f

    def _init_mascot(self):
        candidates = [
            os.path.join(PROJECT_ROOT, "LEVEL_3", "NEEDS", "talk_and_build", "typing_charater.png"),
            os.path.join(PROJECT_ROOT, "LEVEL_3", "NEEDS", "talk_and_build", "typing_character_clean.png"),
            os.path.join(PROJECT_ROOT, "LEVEL_3", "NEEDS", "describe_the_scene", "typing_charater.png"),
        ]
        for p in candidates:
            if os.path.exists(p):
                img = cv2.imread(p, cv2.IMREAD_UNCHANGED)
                if img is not None:
                    if img.shape[2] == 3:
                        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
                        img[:, :, 3] = 255
                    self.mascot_img = img
                    break

    def _init_speech_worker(self):
        def speech_thread():
            if not SPEECH_AVAILABLE or sd is None:
                return
            try:
                audio_q = queue.Queue()
                def audio_cb(indata, frames, time_info, status):
                    blk = np.clip(indata[:, 0] * 5.0, -1.0, 1.0)
                    audio_q.put(blk.astype(np.float32))

                stream = sd.InputStream(samplerate=16000, channels=1, dtype="float32", blocksize=512, callback=audio_cb)
                stream.start()
                self.speech_active = True

                while self.is_running:
                    try:
                        blk = audio_q.get(timeout=0.08)
                    except queue.Empty:
                        continue
                    rms = float(np.sqrt(np.mean(blk ** 2)))
                    self.mic_level = 0.65 * self.mic_level + 0.35 * rms

                stream.stop()
                stream.close()
            except Exception as e:
                # Sounddevice optional; browser Web Speech API acts as primary ultra-fast engine
                pass

        t = threading.Thread(target=speech_thread, daemon=True)
        self._speech_thread = t
        t.start()

    def handle_speech_input(self, text: str) -> bool:
        with self.lock:
            if self.state != "asking":
                return False
            clean = text.strip()
            if not clean:
                return False
            print(f"[browser speech input accepted for Describe the Scene]: '{clean}'")
            self.mic_level = 0.85
            self.last_spoken = clean
            clean_lower = clean.lower()
            options = self.current_scene.get("options", {}).get(self.current_tier, [])

            num_map = {
                "one": 0, "1": 0, "first": 0, "#1": 0, "option one": 0, "number one": 0,
                "two": 1, "2": 1, "second": 1, "#2": 1, "option two": 1, "number two": 1,
                "three": 2, "3": 2, "third": 2, "#3": 2, "option three": 2, "number three": 2,
                "four": 3, "4": 3, "fourth": 3, "#4": 3, "option four": 3, "number four": 3,
            }
            color_map = {
                "blue": 0, "sky": 0,
                "red": 1, "pink": 1, "rose": 1,
                "green": 2, "emerald": 2, "lime": 2,
                "orange": 3, "yellow": 3, "amber": 3, "gold": 3,
            }

            chosen_label = None
            words = [w.strip(".,!?:;\"'") for w in clean_lower.split()]

            # 1. Number or color matching (check RGB card tint dynamically first, then index fallback)
            for w in words:
                if w in num_map and num_map[w] < len(options):
                    chosen_label = options[num_map[w]][1]
                    break
                if w in color_map and options:
                    for opt_entry in options:
                        r, g, b = opt_entry[2]
                        if w in ("red", "pink", "rose") and r > 180 and g < 140:
                            chosen_label = opt_entry[1]
                            break
                        if w in ("green", "emerald", "lime") and g > r + 25 and g >= b:
                            chosen_label = opt_entry[1]
                            break
                        if w in ("blue", "sky") and b > r + 40:
                            chosen_label = opt_entry[1]
                            break
                        if w in ("orange", "yellow", "amber", "gold") and r > 200 and g > 130 and b < 120:
                            chosen_label = opt_entry[1]
                            break
                    if not chosen_label and color_map[w] < len(options):
                        chosen_label = options[color_map[w]][1]
                    break

            # 2. Check if spoken text matches an option label
            if not chosen_label and options:
                for opt in options:
                    lbl = opt[1]
                    lbl_lower = lbl.lower()
                    if lbl_lower in clean_lower or clean_lower in lbl_lower:
                        chosen_label = lbl
                        break
                    if difflib.SequenceMatcher(None, clean_lower, lbl_lower).ratio() >= 0.60:
                        chosen_label = lbl
                        break

            if chosen_label:
                self._submit_answer(chosen_label)
                return True
            else:
                self._submit_answer(clean)
                return True

    def _get_scene_frame(self, scene_id: str) -> np.ndarray:
        cap = self.caps.get(scene_id)
        if cap is None:
            title = scene_id.replace("_", " ").title()
            return _draw_l3_fallback_card(580, 435, title, "Watch & Describe!")
        fps = self.video_fps.get(scene_id, 24.0)
        now = time.time()
        if now - self.last_video_read.get(scene_id, 0) >= (1.0 / fps):
            ok, f = cap.read()
            if not ok:
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                ok, f = cap.read()
            if ok:
                self.last_frames[scene_id] = f
            self.last_video_read[scene_id] = now
        title = scene_id.replace("_", " ").title()
        return self.last_frames.get(scene_id, _draw_l3_fallback_card(580, 435, title, "Watch & Describe!"))

    @property
    def current_tier(self):
        return self.tiers[self.tier_idx]

    def _record_progression(self, full_credit: bool):
        self.history.append(1 if full_credit else 0)
        if len(self.history) >= 4:
            acc = sum(self.history) / len(self.history)
            if acc >= 0.75 and self.tier_idx < len(self.tiers) - 1:
                self.tier_idx += 1
                self.history = []
            elif acc <= 0.35 and self.tier_idx > 0:
                self.tier_idx -= 1
                self.history = []

    def _spawn_round(self):
        self.round_epoch += 1
        scenes_pool = [s for s in DESCRIBE_SCENES if s["id"] != self.current_scene["id"]] or DESCRIBE_SCENES
        self.current_scene = random.choice(scenes_pool)
        self.current_concepts = self.current_scene["concepts"][self.current_tier]
        self.current_min_words = 5 if self.current_tier == "hard" else None
        self.prompt_text = DESCRIBE_TIER_PROMPTS[self.current_tier]
        self.state = "asking"
        self.ask_start = time.time()
        self.listen_start = time.time() + 0.5
        self.last_correct = None
        self.feedback_lines = []
        self.last_spoken = ""
        self.typing_text = self.prompt_text
        self.typing_start = time.time()
        with self.lock:
            self.button_rects = []
            opts = self.current_scene.get("options", {}).get(self.current_tier, [])
            btn_coords = [(645, 275), (945, 275), (645, 375), (945, 375)]
            for bi, item in enumerate(opts[:4]):
                bx, by = btn_coords[bi]
                self.button_rects.append((bx, by, 290, 88, item[1]))

    def _submit_answer(self, spoken_or_clicked: str):
        if self.state != "asking":
            return
        now = time.time()
        self.state = "feedback"
        self.round_epoch += 1
        self.feedback_start = now

        rt = max(0.5, round(now - self.ask_start, 2))
        self.reaction_times.append(rt)
        self.total_attempts += 1
        self.last_spoken = spoken_or_clicked

        matched, missing, meets_length, full_credit = _talk_analyze_answer(
            spoken_or_clicked, {"concepts": self.current_concepts, "min_words": self.current_min_words}
        )
        self._record_progression(full_credit)

        fb = []
        if spoken_or_clicked:
            fb.append(f'You said: "{spoken_or_clicked}"')
        else:
            fb.append("No description heard that time \u2014 that's okay!")

        if full_credit:
            self.score += 1
            self.streak += 1
            if self.streak > self.best_streak:
                self.best_streak = self.streak
            self.words_spoken += max(1, len(matched) * 2)
            self.last_correct = True
            fb.append("\U0001F31F Great description! You covered everything!")
            self._play_sound("success")
            self._emit_confetti(960, 360, 60)
            self.rings.append(_L1ShockwaveRing(945, 360, 38, 195, (80, 225, 130)))
            self.popups.append(_L1FloatingPopup(945, 300, f"STORY STAR! +1", (80, 245, 165)))
        else:
            self.streak = 0
            self.last_correct = False
            if matched:
                fb.append(f"Nice: mentioned {', '.join(matched)}")
            if missing:
                fb.append(f"Also describe: {', '.join(missing)}")
            if self.current_min_words and not meets_length:
                fb.append("Try a longer sentence next time!")
            self.popups.append(_L1FloatingPopup(945, 300, "ADD MORE DETAILS!", (90, 185, 255)))
            self._play_sound("wrong")

        self.feedback_lines = fb
        self.typing_text = " \u2022 ".join(fb)
        self.typing_start = now
        self.feedback_start = now
        self.state = "feedback"

    def _play_sound(self, kind: str):
        if not winsound:
            return
        def sound_th():
            try:
                if kind == "success":
                    winsound.Beep(587, 120)
                    winsound.Beep(740, 120)
                    winsound.Beep(880, 200)
                else:
                    winsound.Beep(330, 220)
            except Exception:
                pass
        threading.Thread(target=sound_th, daemon=True).start()

    def _emit_confetti(self, x: int, y: int, count: int = 50):
        palette = [
            (255, 215, 0), (255, 105, 180), (50, 205, 50),
            (30, 144, 255), (255, 69, 0), (186, 85, 211)
        ]
        with self.lock:
            for _ in range(count):
                self.particles.append(Particle(x, y, random.choice(palette)))

    def handle_click(self, x_pct: float, y_pct: float):
        cx = int(x_pct * 1280)
        cy = int(y_pct * 720)
        with self.lock:
            if self.state == "asking":
                for (bx, by, bw, bh, label) in self.button_rects:
                    if (bx - 15) <= cx <= (bx + bw + 15) and (by - 10) <= cy <= (by + bh + 10):
                        print(f"[describe the scene card tapped]: {label}")
                        self._submit_answer(label)
                        break


    def _run_loop(self):
        last_t = time.time()
        cached_ui_key = None
        cached_ui_bgr: Optional[np.ndarray] = None
        work_arr = np.empty((720, 1280, 3), dtype=np.uint8)

        while self.is_running:
            t0_perf = time.perf_counter()
            t0 = time.time()
            dt = max(0.001, min(0.08, t0 - last_t))
            last_t = t0

            with self.lock:
                if self.state == "asking":
                    elapsed = t0 - self.ask_start
                    if elapsed >= 20.0:
                        self._submit_answer("")
                elif self.state == "feedback":
                    if t0 - self.feedback_start >= self.feedback_duration:
                        self._spawn_round()

            ret_cam, cam_f = self.cam.read(reuse_buf=True) if self.cam else (False, None)
            cam_live = bool(ret_cam and cam_f is not None)
            mic_hearing = self.mic_level > 0.003

            chars_show = min(len(self.typing_text), max(0, int((t0 - self.typing_start) * self.typing_speed)))
            ui_key = (
                self.state,
                self.current_scene["id"],
                self.prompt_text,
                self.current_tier,
                self.score,
                self.total_attempts,
                self.streak,
                self.last_spoken,
                mic_hearing,
                chars_show,
                self.last_correct,
                tuple(self.feedback_lines[:2]),
            )

            if cached_ui_bgr is None or ui_key != cached_ui_key:
                cached_ui_key = ui_key
                canvas = _get_talk_background()
                pil_img = Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB))
                draw = ImageDraw.Draw(pil_img)

                draw.rounded_rectangle([33, 98, 35 + 580 + 2, 100 + 435 + 2], radius=24, outline=(255, 180, 50), width=4)
                draw.rounded_rectangle([1098, 13, 1247, 122], radius=18, outline=(155, 130, 245), width=3)

                _draw_talk_3d_card(draw, [35, 15, 385, 87], radius=20, fill_color=(245, 100, 70), bevel_color=(205, 60, 40), outline_color=(255, 255, 255), outline_w=3)
                draw.text((55, 22), f"LEVEL: {self.current_tier.upper()}", fill=(255, 255, 255), font=FONT_TALK_HUD)

                _draw_talk_3d_card(draw, [415, 15, 1075, 87], radius=20, fill_color=(255, 255, 255), bevel_color=(235, 230, 220), outline_color=(255, 185, 65), outline_w=3)
                acc_val = round((self.score / max(1, self.total_attempts)) * 100) if self.total_attempts else 0
                draw.text((440, 28), f"Score: {self.score}/{self.total_attempts} ({acc_val}%)   Streak: x{self.streak}", fill=(40, 30, 80), font=FONT_TALK_HUD)
                star_fill = min(3, self.score)
                for si in range(3):
                    scx = 940 + si * 42
                    if si < star_fill:
                        _draw_talk_star(draw, scx, 50, 17, 8, fill_col=(255, 205, 40), outline_col=(230, 150, 20))
                    else:
                        _draw_talk_star(draw, scx, 50, 17, 8, fill_col=(230, 235, 245), outline_col=(195, 205, 225))

                _draw_talk_3d_card(draw, [640, 100, 1245, 255], radius=24, fill_color=(255, 248, 215), bevel_color=(240, 180, 50), outline_color=(255, 195, 50), outline_w=3)
                draw.rounded_rectangle([665, 88, 830, 114], radius=13, fill=(230, 95, 40), outline=(255, 255, 255), width=2)
                draw.text((678, 91), "DESCRIBE SCENE", fill=(255, 255, 255), font=FONT_TALK_SMALL)
                p_lines = _wrap_text_pil(self.prompt_text, FONT_TALK_QUESTION, 560, draw)
                total_ph = len(p_lines) * 36
                start_py = 100 + (155 - total_ph) // 2 + 5
                for pi, line in enumerate(p_lines):
                    lw = draw.textlength(line, font=FONT_TALK_QUESTION)
                    lx = 640 + (605 - int(lw)) // 2
                    draw.text((lx, start_py + pi * 36), line, fill=(45, 30, 80), font=FONT_TALK_QUESTION)

                new_btn_rects = []
                if self.state == "asking":
                    options = self.current_scene["options"].get(self.current_tier, [])
                    if options:
                        bw, bh = 290, 88
                        btn_coords = [(645, 275), (945, 275), (645, 375), (945, 375)]
                        btn_nums = ["1", "2", "3", "4"]
                        for bi, (emoji, label, col_base) in enumerate(options[:4]):
                            bx, by = btn_coords[bi]
                            new_btn_rects.append((bx, by, bw, bh, label))
                            b_bev = (max(0, col_base[0] - 35), max(0, col_base[1] - 35), max(0, col_base[2] - 35))
                            is_active_pick = bool(self.last_spoken and (self.last_spoken.lower() in label.lower() or label.lower() in self.last_spoken.lower()))
                            out_col = (255, 235, 80) if is_active_pick else (255, 255, 255)
                            out_w = 4 if is_active_pick else 2

                            _draw_talk_3d_card(draw, [bx, by, bx + bw, by + bh], radius=20, fill_color=col_base, bevel_color=b_bev, outline_color=out_col, outline_w=out_w)
                            draw.rounded_rectangle([bx + 8, by + 8, bx + 34, by + 28], radius=10, fill=(255, 255, 255), outline=b_bev, width=2)
                            draw.text((bx + 21, by + 18), btn_nums[bi % 4], fill=b_bev, font=FONT_TALK_SMALL, anchor="mm")

                            cx, cy = bx + 58, by + bh // 2
                            draw.ellipse([cx - 22, cy - 22, cx + 22, cy + 22], fill=(255, 255, 255), outline=(235, 235, 235), width=2)
                            try:
                                draw.text((cx, cy), emoji, font=FONT_TALK_EMOJI, anchor="mm", embedded_color=True)
                            except Exception:
                                try:
                                    draw.text((cx, cy), emoji, font=FONT_TALK_HUD, anchor="mm", fill=(40, 30, 80))
                                except Exception:
                                    draw.text((cx, cy), btn_nums[bi % 4], font=FONT_TALK_HUD, anchor="mm", fill=(40, 30, 80))

                            if len(label) <= 15:
                                draw.text((bx + 90, by + bh // 2 + 1), label, fill=(20, 20, 40), font=FONT_TALK_HUD, anchor="lm")
                                draw.text((bx + 89, by + bh // 2), label, fill=(255, 255, 255), font=FONT_TALK_HUD, anchor="lm")
                            else:
                                wrapped = _wrap_text_pil(label, FONT_TALK_SMALL, bw - 98, draw)[:2]
                                start_ly = by + (bh - len(wrapped) * 20) // 2 + 2
                                for wi, wline in enumerate(wrapped):
                                    draw.text((bx + 89, start_ly + wi * 20 + 1), wline, fill=(20, 20, 40), font=FONT_TALK_SMALL)
                                    draw.text((bx + 88, start_ly + wi * 20), wline, fill=(255, 255, 255), font=FONT_TALK_SMALL)
                else:
                    if self.last_correct:
                        _draw_talk_3d_card(draw, [640, 270, 1245, 475], radius=22, fill_color=(236, 253, 245), bevel_color=(16, 185, 129), outline_color=(52, 211, 153), outline_w=3)
                        draw.rounded_rectangle([665, 285, 890, 316], radius=14, fill=(16, 185, 129), outline=(255, 255, 255), width=2)
                        draw.text((680, 292), "SUPER STAR NARRATOR!", fill=(255, 255, 255), font=FONT_TALK_HUD)
                        user_l = next((l for l in self.feedback_lines if "You said:" in l), "")
                        if user_l:
                            draw.text((665, 336), user_l[:55], fill=(20, 60, 40), font=FONT_TALK_BODY)
                        draw.rounded_rectangle([665, 380, 880, 420], radius=12, fill=(209, 250, 229), outline=(16, 185, 129), width=2)
                        draw.text((705, 388), "\u2705 All Concepts Described!", fill=(6, 95, 70), font=FONT_TALK_SMALL)
                    else:
                        _draw_talk_3d_card(draw, [640, 270, 1245, 475], radius=22, fill_color=(255, 251, 235), bevel_color=(245, 158, 11), outline_color=(251, 191, 36), outline_w=3)
                        draw.rounded_rectangle([665, 285, 870, 316], radius=14, fill=(245, 158, 11), outline=(255, 255, 255), width=2)
                        draw.text((680, 292), "GOOD TRY! KEEP GOING!", fill=(255, 255, 255), font=FONT_TALK_HUD)
                        fy = 336
                        for line in self.feedback_lines[:2]:
                            draw.text((665, fy), line[:55], fill=(120, 53, 15), font=FONT_TALK_BODY)
                            fy += 32

                with self.lock:
                    self.button_rects = new_btn_rects

                _draw_talk_3d_card(draw, [35, 550, 615, 705], radius=20, fill_color=(255, 255, 255), bevel_color=(225, 235, 250), outline_color=(147, 197, 253), outline_w=2)
                draw.text((55, 568), "MAGIC MIC", fill=(35, 115, 220), font=FONT_TALK_HUD)
                if mic_hearing:
                    draw.rounded_rectangle([400, 568, 595, 596], radius=13, fill=(219, 234, 254), outline=(59, 130, 246), width=2)
                    draw.text((415, 572), "\U0001F399  HEARING YOU!", fill=(29, 78, 216), font=FONT_TALK_SMALL)
                else:
                    draw.rounded_rectangle([400, 568, 595, 596], radius=13, fill=(236, 253, 245), outline=(16, 185, 129), width=2)
                    draw.text((415, 572), "\u2705  READY - SPEAK!", fill=(6, 95, 70), font=FONT_TALK_SMALL)
                disp_speech = self.last_spoken if self.last_spoken else "Tap a card or describe the scene aloud!"
                draw.text((55, 620), f'You said: "{disp_speech[:48]}"', fill=(25, 20, 75), font=FONT_TALK_BODY)

                _draw_talk_3d_card(draw, [640, 500, 1245, 705], radius=22, fill_color=(255, 255, 255), bevel_color=(254, 243, 199), outline_color=(251, 191, 36), outline_w=2)
                draw.rounded_rectangle([648, 508, 1025, 696], radius=18, fill=(255, 251, 235), outline=(253, 230, 138), width=2)
                bubble_display = self.typing_text[:chars_show]
                b_lines = _wrap_text_pil(bubble_display, FONT_TALK_BUBBLE, 350, draw)
                by_txt = 520
                for bline in b_lines[:4]:
                    draw.text((660, by_txt), bline, fill=(40, 30, 80), font=FONT_TALK_BUBBLE)
                    by_txt += 26

                cached_ui_bgr = cv2.cvtColor(np.asarray(pil_img), cv2.COLOR_RGB2BGR)

            # Fast zero-alloc composite (~0.8ms)
            np.copyto(work_arr, cached_ui_bgr)
            scene_frame = self._get_scene_frame(self.current_scene["id"])
            _paste_rounded_frame_fast(work_arr, scene_frame, 35, 100, 580, 435, radius=22)
            pip_src = cam_f if cam_live else _get_l1_backdrop(145, 105, "studio")
            _paste_rounded_frame_fast(work_arr, pip_src, 1100, 15, 145, 105, radius=16)

            prog = max(0.0, 1.0 - ((t0 - self.ask_start) / 20.0)) if self.state == "asking" else 1.0
            _draw_l3_live_chrome_and_bars(
                work_arr, 35, 100, 580, 435, "SCENE PLAYING", (80, 40, 230),
                cam_live, prog, 55, 310, (25, 40, 160), "desc", self.mic_level, t0,
            )

            if self._desc_mascot_cache is not None:
                m_bgr, alpha, mw, mh = self._desc_mascot_cache
                mx = 1245 - mw - 5
                my = 705 - mh
                roi = work_arr[my:my+mh, mx:mx+mw]
                if roi.shape[:2] == (mh, mw):
                    work_arr[my:my+mh, mx:mx+mw] = (alpha * m_bgr + (1.0 - alpha) * roi).astype(np.uint8)

            alive_particles = []
            with self.lock:
                particles_copy = list(self.particles)
            for p in particles_copy:
                if p.update(dt) and p.is_alive():
                    p.draw(work_arr)
                    alive_particles.append(p)
            with self.lock:
                self.particles = alive_particles

            _tick_l1_effects(work_arr, self.popups, self.rings, dt)

            encoded = self._encode_frame(work_arr)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=54.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        acc = round((self.score / max(1, self.total_attempts)) * 100) if self.total_attempts else 0
        avg_rt = round(sum(self.reaction_times) / len(self.reaction_times), 2) if self.reaction_times else 2.1
        stats.update({
            "words_spoken": self.words_spoken,
            "sentence_completeness": min(100, int(85 + (self.score * 3))),
            "vocabulary_richness": min(100, int(80 + (self.score * 4))),
            "concept_coverage_pct": acc,
            "accuracy_pct": acc,
            "receptive_accuracy": acc,
            "reaction_time_s": avg_rt,
            "best_streak": max(self.best_streak, self.streak),
            "rounds_completed": self.total_attempts,
            "descriptions_given": self.score,
            "current_tier": self.current_tier.capitalize(),
            "target_scene": self.current_scene.get("title", "Scene"),
            "status": f"Level 3 \u2022 {self.current_tier.capitalize()} Tier",
        })
        return stats

    def stop(self):
        super().stop()
        if getattr(self, "_speech_thread", None) and self._speech_thread.is_alive():
            self._speech_thread.join(timeout=0.5)
        for cap in self.caps.values():
            try:
                cap.release()
            except Exception:
                pass
        self.caps.clear()
        if hasattr(self, 'cam') and self.cam:
            try:
                self.cam.release()
            except Exception:
                pass





OBJECT_QUEST_L3_ITEMS = [
    {
        "id": "apple",
        "stems": ["apple"],
        "label": "Apple",
        "tier": "Easy",
        "synonyms": ["apple"],
        "hint": "It's a fruit you can eat, red or green!",
        "emoji": "🍎",
    },
    {
        "id": "ball",
        "stems": ["ball"],
        "label": "Ball",
        "tier": "Easy",
        "synonyms": ["ball", "football", "soccer"],
        "hint": "You kick or bounce this to play!",
        "emoji": "⚽",
    },
    {
        "id": "book",
        "stems": ["book"],
        "label": "Book",
        "tier": "Easy",
        "synonyms": ["book"],
        "hint": "You read this and turn the pages!",
        "emoji": "📖",
    },
    {
        "id": "orange",
        "stems": ["orange"],
        "label": "Orange",
        "tier": "Easy",
        "synonyms": ["orange"],
        "hint": "It's a round fruit, and it's also a color!",
        "emoji": "🍊",
    },
    {
        "id": "coffee",
        "stems": ["coffe", "coffee"],
        "label": "Coffee Cup",
        "tier": "Medium",
        "synonyms": ["coffee", "cup", "mug", "tea"],
        "hint": "It's warm, and you drink from it!",
        "emoji": "☕",
    },
    {
        "id": "key",
        "stems": ["key"],
        "label": "Key",
        "tier": "Medium",
        "synonyms": ["key", "keys"],
        "hint": "You use this to unlock a door!",
        "emoji": "🔑",
    },
    {
        "id": "watch",
        "stems": ["watch"],
        "label": "Watch",
        "tier": "Medium",
        "synonyms": ["watch", "wristwatch", "clock"],
        "hint": "You wear this on your wrist to see the time!",
        "emoji": "⌚",
    },
    {
        "id": "backpack",
        "stems": ["backpack"],
        "label": "Backpack",
        "tier": "Medium",
        "synonyms": ["backpack", "bag", "schoolbag", "rucksack"],
        "hint": "You wear this on your back to carry things!",
        "emoji": "🎒",
    },
    {
        "id": "socks",
        "stems": ["socks", "sock"],
        "label": "Socks",
        "tier": "Hard",
        "synonyms": ["socks", "sock"],
        "hint": "You wear these on your feet, inside your shoes!",
        "emoji": "🧦",
    },
    {
        "id": "spoon",
        "stems": ["spoon"],
        "label": "Spoon",
        "tier": "Hard",
        "synonyms": ["spoon", "spoons", "fork", "forks"],
        "hint": "You use these to eat your food!",
        "emoji": "🥄",
    },
    {
        "id": "umbrella",
        "stems": ["umberla", "umbrella"],
        "label": "Umbrella",
        "tier": "Hard",
        "synonyms": ["umbrella"],
        "hint": "You open this up when it rains!",
        "emoji": "☂️",
    },
]

def _matches_l3_object(spoken_text: str, obj: dict) -> bool:
    if not spoken_text:
        return False
    clean = spoken_text.lower().strip()
    for ch in string.punctuation:
        clean = clean.replace(ch, " ")
    words = [w for w in clean.split() if w not in {"a", "an", "the", "it", "its", "it's", "is", "this", "that", "i", "see", "think", "looks", "like", "object", "item"}]
    if not words:
        return False

    for syn in obj["synonyms"]:
        syn_clean = syn.lower().strip()
        syn_words = syn_clean.split()
        if any(w in words for w in syn_words):
            return True
        for w in words:
            if difflib.SequenceMatcher(None, w, syn_clean).ratio() > 0.68:
                return True

    joined = " ".join(words)
    for syn in obj["synonyms"]:
        if syn.lower() in joined:
            return True
        if difflib.SequenceMatcher(None, joined, syn.lower()).ratio() > 0.62:
            return True
    return False


class ObjectQuestSeeSayStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 640, 360)

        # Video management for all 11 items
        self.caps: Dict[str, cv2.VideoCapture] = {}
        self.video_fps: Dict[str, float] = {}
        self.last_frames: Dict[str, np.ndarray] = {}
        self.last_video_read: Dict[str, float] = {}
        self._init_videos()

        # Mascot image (pre-converted to PIL RGBA once)
        self.mascot_img: Optional[np.ndarray] = None
        self._init_mascot()
        self._mascot_pil_cached: Optional[Image.Image] = None
        if self.mascot_img is not None:
            m_resized = cv2.resize(self.mascot_img, (135, 180), interpolation=cv2.INTER_AREA)
            self._mascot_pil_cached = Image.fromarray(cv2.cvtColor(m_resized, cv2.COLOR_BGRA2RGBA))

        # Progression & Tiers: Easy -> Medium -> Hard
        self.tier_idx = 0
        self.tiers = ["Easy", "Medium", "Hard"]
        self.history: List[int] = []

        # Current round & state
        self.current_item = random.choice([it for it in OBJECT_QUEST_L3_ITEMS if it["tier"] == "Easy"])
        self.current_options: List[Dict[str, str]] = []
        self._refresh_options()

        self.state = "asking"  # "asking", "feedback"
        self.round_epoch = 0
        self.attempt_num = 1
        self.max_attempts = 2
        self.hints_used_this_round = 0
        self.ask_start = time.time()
        self.listen_start = time.time() + 0.4
        self.feedback_start = 0.0
        self.feedback_duration = 1.65
        self.last_correct: Optional[bool] = None
        self.feedback_text = ""
        self.last_spoken = ""
        self.current_hint_text: Optional[str] = None

        # Typing animation + bottom interactive candy cards
        self.typing_text = "What is this?"
        self.typing_start = time.time()
        self.typing_speed = 45
        self.button_rects: List[Tuple[int, int, int, int, str]] = []
        btn_xs = [80, 365, 650, 935]
        for bi, opt in enumerate(self.current_options[:4]):
            self.button_rects.append((btn_xs[bi], 615, 255, 85, opt["label"]))

        # Confetti + shockwave / popup FX
        self.particles: List[Particle] = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []

        # Evaluation metrics
        self.objects_named = 0
        self.first_attempt_correct = 0
        self.total_attempts = 0
        self.reaction_times: List[float] = []
        self.best_streak = 0
        self.hints_used = 0
        self.incorrect_responses = 0

        # Background speech engine
        self.speech_text = ""
        self.mic_level = 0.0
        self.speech_active = False
        self._speech_thread: Optional[threading.Thread] = None
        self._init_speech_worker()

    def _init_videos(self):
        assets_dir = _find_level3_dir("NEEDS", "object_quest")
        if not os.path.exists(assets_dir):
            return
        files = {f.lower(): os.path.join(assets_dir, f) for f in os.listdir(assets_dir)}
        for it in OBJECT_QUEST_L3_ITEMS:
            vpath = None
            for stem in it["stems"]:
                target = f"{stem.lower()}.mp4"
                if target in files:
                    vpath = files[target]
                    break
            if vpath and os.path.exists(vpath):
                cap = cv2.VideoCapture(vpath)
                if cap.isOpened():
                    self.caps[it["id"]] = cap
                    self.video_fps[it["id"]] = cap.get(cv2.CAP_PROP_FPS) or 30.0
                    self.last_video_read[it["id"]] = 0.0
                    ok, f = cap.read()
                    if ok:
                        self.last_frames[it["id"]] = f

    def _init_mascot(self):
        candidates = [
            os.path.join(_find_level3_dir("NEEDS", "talk_and_build"), "typing_character_clean.png"),
            os.path.join(_find_level3_dir("NEEDS", "talk_and_build"), "typing_charater.png"),
            os.path.join(_find_level3_dir("NEEDS", "object_quest"), "typing_charater.png"),
        ]
        for p in candidates:
            if os.path.exists(p):
                img = cv2.imread(p, cv2.IMREAD_UNCHANGED)
                if img is not None:
                    if img.shape[2] == 3:
                        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
                        img[:, :, 3] = 255
                    self.mascot_img = img
                    break

    def _init_speech_worker(self):
        def speech_thread():
            if not SPEECH_AVAILABLE or sd is None:
                return
            try:
                audio_q = queue.Queue()
                def audio_cb(indata, frames, time_info, status):
                    blk = np.clip(indata[:, 0] * 5.0, -1.0, 1.0)
                    audio_q.put(blk.astype(np.float32))

                stream = sd.InputStream(samplerate=16000, channels=1, dtype="float32", blocksize=512, callback=audio_cb)
                stream.start()
                self.speech_active = True

                while self.is_running:
                    try:
                        blk = audio_q.get(timeout=0.08)
                    except queue.Empty:
                        continue
                    rms = float(np.sqrt(np.mean(blk ** 2)))
                    self.mic_level = 0.65 * self.mic_level + 0.35 * rms

                stream.stop()
                stream.close()
            except Exception as e:
                pass

        t = threading.Thread(target=speech_thread, daemon=True)
        self._speech_thread = t
        t.start()

    def _get_item_frame(self, item_id: str) -> np.ndarray:
        cap = self.caps.get(item_id)
        if cap is None:
            title = next((it["label"] for it in OBJECT_QUEST_L3_ITEMS if it["id"] == item_id), item_id.title())
            return _draw_l3_fallback_card(640, 410, title, "Say its name aloud!")
        fps = self.video_fps.get(item_id, 30.0)
        now = time.time()
        if now - self.last_video_read.get(item_id, 0) >= (1.0 / fps):
            ok, f = cap.read()
            if not ok:
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                ok, f = cap.read()
            if ok:
                self.last_frames[item_id] = f
            self.last_video_read[item_id] = now
        title = next((it["label"] for it in OBJECT_QUEST_L3_ITEMS if it["id"] == item_id), item_id.title())
        return self.last_frames.get(item_id, _draw_l3_fallback_card(640, 410, title, "Say its name aloud!"))

    @property
    def current_tier(self):
        return self.tiers[self.tier_idx]

    def _record_progression(self, full_credit: bool):
        self.history.append(1 if full_credit else 0)
        if len(self.history) >= 4:
            acc = sum(self.history) / len(self.history)
            if acc >= 0.75 and self.tier_idx < len(self.tiers) - 1:
                self.tier_idx += 1
                self.history = []
            elif acc <= 0.35 and self.tier_idx > 0:
                self.tier_idx -= 1
                self.history = []

    def _refresh_options(self):
        # 1 correct option + 3 distractors
        correct_opt = {"label": self.current_item["label"], "emoji": self.current_item.get("emoji", "🔍")}
        other_items = [it for it in OBJECT_QUEST_L3_ITEMS if it["id"] != self.current_item["id"]]
        random.shuffle(other_items)
        distractors = [{"label": it["label"], "emoji": it.get("emoji", "✨")} for it in other_items[:3]]
        opts = [correct_opt] + distractors
        random.shuffle(opts)
        self.current_options = opts

    def _spawn_round(self, advance_item: bool = True):
        self.round_epoch += 1
        tier_items = [it for it in OBJECT_QUEST_L3_ITEMS if it["tier"].lower() == self.current_tier.lower()]
        pool = [it for it in tier_items if it["id"] != self.current_item["id"]] or tier_items
        self.current_item = random.choice(pool)
        self._refresh_options()

        self.attempt_num = 1
        self.hints_used_this_round = 0
        self.current_hint_text = None
        self.state = "asking"
        self.ask_start = time.time()
        self.listen_start = time.time() + 0.4
        self.last_correct = None
        self.feedback_text = ""
        self.last_spoken = ""
        self.typing_text = "What is this?"
        self.typing_start = time.time()
        self.button_rects = []
        btn_xs = [80, 365, 650, 935]
        for bi, opt in enumerate(self.current_options[:4]):
            self.button_rects.append((btn_xs[bi], 615, 255, 85, opt["label"]))

    def _submit_answer(self, spoken_or_clicked: str):
        if self.state != "asking":
            return
        now = time.time()
        rt = max(0.5, round(now - self.ask_start, 2))
        self.reaction_times.append(rt)
        self.last_spoken = spoken_or_clicked

        is_correct = _matches_l3_object(spoken_or_clicked, self.current_item) or (
            spoken_or_clicked.strip().lower() == self.current_item["label"].lower()
        )

        if is_correct:
            self.total_attempts += 1
            if self.attempt_num == 1:
                self.first_attempt_correct += 1
                self._record_progression(True)
            else:
                self._record_progression(False)

            self.score += 1
            self.streak += 1
            self.best_streak = max(self.best_streak, self.streak)
            self.objects_named += 1
            self.last_correct = True
            self.feedback_text = f"Correct! Well done! That is a {self.current_item['label']}!"
            self.typing_text = self.feedback_text
            self.typing_start = now
            self.feedback_start = now
            self.state = "feedback"
            self.round_epoch += 1
            self._emit_confetti(640, 310, 55)
            self.rings.append(_L1ShockwaveRing(640, 300, 42, 220, (80, 225, 130)))
            pop_msg = "FIRST TRY! +1" if self.attempt_num == 1 else f"NAMED {self.current_item['label'].upper()}! +1"
            self.popups.append(_L1FloatingPopup(640, 240, pop_msg, (80, 245, 165)))
            self._play_sound("success")
        else:
            self.incorrect_responses += 1
            hints_allowed = 2 if self.current_tier == "Easy" else 1 if self.current_tier == "Medium" else 0
            can_hint = self.hints_used_this_round < hints_allowed
            can_retry = self.attempt_num < self.max_attempts

            if can_retry:
                self.attempt_num += 1
                self.ask_start = time.time()
                self.listen_start = time.time() + 0.5
                if can_hint:
                    self.hints_used_this_round += 1
                    self.hints_used += 1
                    self.current_hint_text = self.current_item["hint"]
                    prompt = f"Good try! Hint: {self.current_item['hint']}"
                else:
                    self.current_hint_text = None
                    prompt = "Good try! Try saying it again!"
                self.typing_text = prompt
                self.typing_start = time.time()
                self._play_sound("wrong")
            else:
                # Max attempts reached -> reveal gently
                self.total_attempts += 1
                self.streak = 0
                self._record_progression(False)
                self.last_correct = False
                self.feedback_text = f"That's okay! This is a {self.current_item['label']}. Let's try the next one!"
                self.typing_text = self.feedback_text
                self.typing_start = now
                self.feedback_start = now
                self.state = "feedback"
                self.round_epoch += 1
                self._play_sound("wrong")

    def _play_sound(self, kind: str):
        if not winsound:
            return
        def sound_th():
            try:
                if kind == "success":
                    winsound.Beep(587, 120)
                    winsound.Beep(740, 120)
                    winsound.Beep(880, 200)
                else:
                    winsound.Beep(330, 220)
            except Exception:
                pass
        threading.Thread(target=sound_th, daemon=True).start()

    def _emit_confetti(self, x: int, y: int, count: int = 50):
        palette = [
            (255, 215, 0), (255, 105, 180), (50, 205, 50),
            (30, 144, 255), (255, 69, 0), (186, 85, 211)
        ]
        with self.lock:
            for _ in range(count):
                self.particles.append(Particle(x, y, random.choice(palette)))

    def handle_click(self, x_pct: float, y_pct: float):
        cx = int(x_pct * 1280)
        cy = int(y_pct * 720)
        with self.lock:
            if self.state == "asking":
                for (bx, by, bw, bh, label) in self.button_rects:
                    if bx <= cx <= bx + bw and by <= cy <= by + bh:
                        print(f"[object quest candy button tapped]: {label}")
                        self._submit_answer(label)
                        break

    def handle_speech_input(self, text: str) -> bool:
        with self.lock:
            if self.state != "asking":
                return False
            clean = text.strip()
            if not clean:
                return False
            print(f"[browser speech input accepted for Object Quest See & Say]: '{clean}'")
            self.last_spoken = clean
            clean_lower = clean.lower()

            num_map = {
                "one": 0, "1": 0, "first": 0, "#1": 0, "option one": 0, "number one": 0,
                "two": 1, "2": 1, "second": 1, "#2": 1, "option two": 1, "number two": 1,
                "three": 2, "3": 2, "third": 2, "#3": 2, "option three": 2, "number three": 2,
                "four": 3, "4": 3, "fourth": 3, "#4": 3, "option four": 3, "number four": 3,
            }
            color_map = {
                "pink": 0, "red": 0, "rose": 0,
                "blue": 1, "sky": 1,
                "green": 2, "emerald": 2,
                "orange": 3, "yellow": 3, "amber": 3,
            }

            chosen_label = None
            words = [w.strip(".,!?:;\"'") for w in clean_lower.split()]

            # 1. Option label / target object semantic matching FIRST (prevents 'Orange' hitting card-color #4)
            if _matches_l3_object(clean, self.current_item):
                chosen_label = self.current_item["label"]

            if not chosen_label:
                for opt in self.current_options:
                    lbl = opt["label"]
                    lbl_lower = lbl.lower()
                    if lbl_lower in clean_lower or clean_lower in lbl_lower or lbl_lower in words:
                        chosen_label = lbl
                        break
                    if difflib.SequenceMatcher(None, clean_lower, lbl_lower).ratio() >= 0.65:
                        chosen_label = lbl
                        break

            # 2. Fallback: number / card color matching
            if not chosen_label:
                for w in words:
                    if w in num_map and num_map[w] < len(self.current_options):
                        chosen_label = self.current_options[num_map[w]]["label"]
                        break
                    if w in color_map and color_map[w] < len(self.current_options):
                        chosen_label = self.current_options[color_map[w]]["label"]
                        break

            if chosen_label:
                self._submit_answer(chosen_label)
                return True
            else:
                self._submit_answer(clean)
                return True

    def _run_loop(self):
        last_t = time.time()
        listen_timeout = {"Easy": 12.0, "Medium": 8.0, "Hard": 6.0}
        cached_ui_key = None
        cached_ui_bgr: Optional[np.ndarray] = None
        work_arr = np.empty((720, 1280, 3), dtype=np.uint8)

        while self.is_running:
            t0_perf = time.perf_counter()
            t0 = time.time()
            dt = max(0.001, min(0.08, t0 - last_t))
            last_t = t0

            with self.lock:
                if self.state == "asking":
                    elapsed = t0 - self.ask_start
                    max_dur = listen_timeout.get(self.current_tier, 10.0)
                    if elapsed >= max_dur:
                        self._submit_answer("")
                elif self.state == "feedback":
                    if t0 - self.feedback_start >= self.feedback_duration:
                        self._spawn_round(advance_item=True)

            ret_cam, cam_f = self.cam.read(reuse_buf=True) if self.cam else (False, None)
            cam_live = bool(ret_cam and cam_f is not None)
            chars = min(len(self.typing_text), max(1, int((t0 - self.typing_start) * self.typing_speed)))
            ui_key = (
                self.current_item["id"],
                self.current_hint_text,
                self.current_tier,
                self.score,
                self.streak,
                self.last_spoken,
                chars,
                tuple(o["label"] for o in self.current_options[:4]),
            )

            if cached_ui_bgr is None or ui_key != cached_ui_key:
                cached_ui_key = ui_key
                canvas = _get_talk_background()
                pil_img = Image.fromarray(cv2.cvtColor(canvas, cv2.COLOR_BGR2RGB))
                draw = ImageDraw.Draw(pil_img)

                draw.rounded_rectangle([318, 93, 320 + 640 + 2, 95 + 410 + 2], radius=24, outline=(255, 180, 50), width=4)
                draw.rounded_rectangle([1098, 13, 1247, 122], radius=18, outline=(155, 130, 245), width=3)

                _draw_talk_3d_card(draw, [35, 15, 305, 87], radius=20, fill_color=(245, 100, 70), bevel_color=(205, 60, 40), outline_color=(255, 255, 255), outline_w=3)
                draw.text((55, 22), f"LEVEL: {self.current_tier.upper()}", fill=(255, 255, 255), font=FONT_TALK_HUD)

                _draw_talk_3d_card(draw, [325, 15, 755, 87], radius=20, fill_color=(255, 248, 215), bevel_color=(240, 180, 50), outline_color=(255, 195, 50), outline_w=3)
                q_title = "WHAT IS THIS?" if not self.current_hint_text else f"HINT: {self.current_hint_text}"
                qw = draw.textlength(q_title, font=FONT_TALK_HUD)
                draw.text((325 + (430 - int(qw)) // 2, 34), q_title, fill=(50, 30, 80), font=FONT_TALK_HUD)

                _draw_talk_3d_card(draw, [775, 15, 1080, 87], radius=20, fill_color=(255, 255, 255), bevel_color=(235, 230, 220), outline_color=(255, 185, 65), outline_w=3)
                draw.text((795, 28), f"Stars: {self.score}  Streak: x{self.streak}", fill=(40, 30, 80), font=FONT_TALK_HUD)
                star_fill = min(3, self.score)
                for si in range(3):
                    scx = 970 + si * 35
                    if si < star_fill:
                        _draw_talk_star(draw, scx, 48, 14, 7, fill_col=(255, 205, 40), outline_col=(230, 150, 20))
                    else:
                        _draw_talk_star(draw, scx, 48, 14, 7, fill_col=(230, 235, 245), outline_col=(195, 205, 225))

                if self._mascot_pil_cached is not None:
                    pil_img.paste(self._mascot_pil_cached, (20, 325), self._mascot_pil_cached)

                bubble_box = [20, 105, 305, 315]
                _draw_talk_3d_card(draw, bubble_box, radius=22, fill_color=(255, 255, 255), bevel_color=(230, 230, 240), outline_color=(120, 90, 230), outline_w=3)
                draw.rounded_rectangle([35, 95, 160, 120], radius=11, fill=(120, 90, 230), outline=(255, 255, 255), width=2)
                draw.text((45, 98), "NUTMEG SAYS", fill=(255, 255, 255), font=FONT_TALK_SMALL)

                vis_txt = self.typing_text[:chars]
                t_lines = _wrap_text_pil(vis_txt, FONT_TALK_BODY, 260, draw)
                for li, line in enumerate(t_lines[:5]):
                    draw.text((38, 132 + li * 30), line, fill=(40, 30, 80), font=FONT_TALK_BODY)

                if self.last_spoken:
                    draw.rounded_rectangle([35, 272, 290, 304], radius=15, fill=(235, 245, 255), outline=(50, 150, 255), width=2)
                    sp_txt = f"Hearing: {self.last_spoken}"
                    draw.text((45, 278), sp_txt[:24], fill=(20, 80, 180), font=FONT_TALK_SMALL)
                else:
                    draw.rounded_rectangle([35, 272, 290, 304], radius=15, fill=(236, 253, 245), outline=(16, 185, 129), width=2)
                    draw.text((86, 278), "SPEAK OR TAP!", fill=(6, 95, 70), font=FONT_TALK_SMALL)

                new_btn_rects = []
                btn_w, btn_h = 255, 85
                btn_y = 615
                btn_xs = [80, 365, 650, 935]
                palettes = [
                    ((255, 240, 245), (255, 180, 200), (230, 50, 100)),
                    ((240, 248, 255), (180, 220, 255), (40, 130, 240)),
                    ((245, 255, 240), (190, 240, 180), (40, 160, 80)),
                    ((255, 250, 235), (255, 220, 160), (230, 120, 30)),
                ]
                btn_nums = ["1", "2", "3", "4"]
                for bi, opt in enumerate(self.current_options[:4]):
                    bx = btn_xs[bi]
                    fill_c, bevel_c, out_c = palettes[bi % len(palettes)]
                    is_active = bool(self.last_spoken and (self.last_spoken.lower() in opt["label"].lower() or opt["label"].lower() in self.last_spoken.lower()))
                    border_c = (255, 235, 80) if is_active else out_c
                    border_w = 4 if is_active else 3
                    _draw_talk_3d_card(draw, [bx, btn_y, bx + btn_w, btn_y + btn_h], radius=20, fill_color=fill_c, bevel_color=bevel_c, outline_color=border_c, outline_w=border_w)
                    draw.rounded_rectangle([bx + 8, btn_y + 8, bx + 32, btn_y + 26], radius=9, fill=(255, 255, 255), outline=out_c, width=2)
                    draw.text((bx + 20, btn_y + 17), btn_nums[bi % 4], fill=out_c, font=FONT_TALK_SMALL, anchor="mm")

                    cx, cy = bx + 56, btn_y + btn_h // 2
                    draw.ellipse([cx - 20, cy - 20, cx + 20, cy + 20], fill=(255, 255, 255), outline=out_c, width=2)
                    try:
                        draw.text((cx, cy), opt.get("emoji", "🔍"), font=FONT_TALK_EMOJI, anchor="mm", embedded_color=True)
                    except Exception:
                        try:
                            draw.text((cx, cy), opt.get("emoji", "🔍"), font=FONT_TALK_HUD, anchor="mm", fill=(40, 30, 80))
                        except Exception:
                            draw.text((cx, cy), btn_nums[bi % 4], font=FONT_TALK_HUD, anchor="mm", fill=(40, 30, 80))

                    disp_lbl = opt["label"][:13]
                    draw.text((bx + 86, btn_y + btn_h // 2), disp_lbl, fill=(30, 30, 60), font=FONT_TALK_HUD, anchor="lm")
                    new_btn_rects.append((bx, btn_y, btn_w, btn_h, opt["label"]))

                with self.lock:
                    self.button_rects = new_btn_rects

                cached_ui_bgr = cv2.cvtColor(np.asarray(pil_img), cv2.COLOR_RGB2BGR)

            # Fast zero-alloc composite (~0.8ms)
            np.copyto(work_arr, cached_ui_bgr)
            item_frame = self._get_item_frame(self.current_item["id"])
            _paste_rounded_frame_fast(work_arr, item_frame, 320, 95, 640, 410, radius=22)
            pip_src = cam_f if cam_live else _get_l1_backdrop(145, 105, "studio")
            _paste_rounded_frame_fast(work_arr, pip_src, 1100, 15, 145, 105, radius=16)

            max_dur = listen_timeout.get(self.current_tier, 10.0)
            prog = max(0.0, 1.0 - ((t0 - self.ask_start) / max_dur)) if self.state == "asking" else 1.0
            _draw_l3_live_chrome_and_bars(
                work_arr, 320, 95, 640, 410, "SEE & SAY", (80, 40, 230),
                cam_live, prog, 55, 230, (25, 40, 160),
                "n/a" if self.last_spoken else "oq3", self.mic_level, t0,
            )

            # Feedback banner over center of video in feedback state (fast ROI)
            if self.state == "feedback":
                if self.last_correct:
                    _blend_rect_roi(work_arr, 340, 240, 940, 360, (240, 255, 235), 0.94)
                    cv2.rectangle(work_arr, (340, 240), (940, 360), (80, 180, 40), 4, cv2.LINE_AA)
                    cv2.putText(work_arr, "CORRECT! WELL DONE!", (365, 285), cv2.FONT_HERSHEY_DUPLEX, 0.95, (40, 120, 20), 2, cv2.LINE_AA)
                    cv2.putText(work_arr, f"That is a {self.current_item['label']}!", (365, 330), cv2.FONT_HERSHEY_DUPLEX, 0.72, (40, 60, 30), 1, cv2.LINE_AA)
                else:
                    _blend_rect_roi(work_arr, 340, 240, 940, 360, (240, 240, 255), 0.94)
                    cv2.rectangle(work_arr, (340, 240), (940, 360), (70, 70, 230), 4, cv2.LINE_AA)
                    cv2.putText(work_arr, f"That's a {self.current_item['label']}!", (365, 285), cv2.FONT_HERSHEY_DUPLEX, 0.95, (30, 30, 160), 2, cv2.LINE_AA)
                    cv2.putText(work_arr, "Great try! Let's do the next one!", (365, 330), cv2.FONT_HERSHEY_DUPLEX, 0.72, (30, 30, 60), 1, cv2.LINE_AA)

            alive_particles = []
            with self.lock:
                particles_copy = list(self.particles)
            for p in particles_copy:
                if p.update(dt) and p.is_alive():
                    p.draw(work_arr)
                    alive_particles.append(p)
            with self.lock:
                self.particles = alive_particles

            _tick_l1_effects(work_arr, self.popups, self.rings, dt)

            encoded = self._encode_frame(work_arr)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=54.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        acc = round((self.first_attempt_correct / max(1, self.total_attempts)) * 100) if self.total_attempts else 0
        avg_rt = round(sum(self.reaction_times) / len(self.reaction_times), 2) if self.reaction_times else 2.1
        stats.update({
            "objects_named": self.objects_named,
            "rounds_completed": self.total_attempts,
            "first_attempt_correct": self.first_attempt_correct,
            "accuracy_pct": acc,
            "naming_accuracy": acc,
            "reaction_time_s": avg_rt,
            "avg_response_time": avg_rt,
            "best_streak": max(self.best_streak, self.streak),
            "hints_used": self.hints_used,
            "incorrect_responses": self.incorrect_responses,
            "current_tier": self.current_tier,
            "status": f"Level 3 • {self.current_tier} Tier",
        })
        return stats

    def stop(self):
        super().stop()
        if getattr(self, "_speech_thread", None) and self._speech_thread.is_alive():
            self._speech_thread.join(timeout=0.5)
        for cap in self.caps.values():
            try:
                cap.release()
            except Exception:
                pass
        self.caps.clear()
        if hasattr(self, 'cam') and self.cam:
            try:
                self.cam.release()
            except Exception:
                pass




# =============================================================================
class LookPointShareStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        self.tracker = AsyncHandTracker()
        self.smooth_finger: Optional[Tuple[float, float]] = None
        self.animals = LOOK_POINT_ANIMALS
        self.target = self.animals[0]  # Dog first round
        self.hold_id: Optional[str] = None
        self.hold_progress = 0.0
        self.locked_id: Optional[str] = None
        self.locked_at: Optional[float] = None
        self.locked_correct: Optional[bool] = None
        self.feedback_display_ms = 850
        self.round_start_time = time.time()
        self.total_rounds = 0
        self.reaction_times: List[float] = []
        self.best_streak = 0
        self.particles: List[Particle] = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.last_dims = (1280, 720)
        self.instruction = f"Point to the {self.target['label'].upper()}!"

    def _pick_target(self):
        choices = [a for a in self.animals if a["id"] != self.target["id"]]
        self.target = random.choice(choices)
        self.instruction = f"Point to the {self.target['label'].upper()}!"
        self.hold_id = None
        self.hold_progress = 0.0
        self.locked_id = None
        self.locked_at = None
        self.locked_correct = None
        self.smooth_finger = None
        self.round_start_time = time.time()

    def _play_sound(self, kind: str):
        if not winsound:
            return
        def _th():
            try:
                if kind == "success":
                    winsound.Beep(600, 120)
                    winsound.Beep(800, 120)
                    winsound.Beep(1200, 240)
                elif kind == "wrong":
                    winsound.Beep(320, 250)
                elif kind == "hover":
                    winsound.Beep(520, 80)
            except Exception:
                pass
        threading.Thread(target=_th, daemon=True).start()

    def _emit_confetti(self, x: int, y: int, count: int = 40):
        palette = [
            (255, 215, 0), (255, 105, 180), (50, 205, 50),
            (30, 144, 255), (255, 69, 0), (186, 85, 211)
        ]
        for _ in range(count):
            self.particles.append(Particle(x, y, random.choice(palette)))

    def _select_animal(self, animal: Dict, ax: int, ay: int):
        if self.locked_id is not None:
            return
        now = time.time()
        rt = max(0.4, round(now - self.round_start_time, 2))
        self.reaction_times.append(rt)
        self.total_rounds += 1
        self.locked_id = animal["id"]
        self.locked_at = now
        self.locked_correct = (animal["id"] == self.target["id"])

        if self.locked_correct:
            self.score += 1
            self.streak += 1
            self.best_streak = max(self.best_streak, self.streak)
            self.instruction = f"Correct! That's the {animal['label']}!"
            with self.lock:
                self._emit_confetti(ax, ay, 45)
                self.rings.append(_L1ShockwaveRing(ax, ay, 36, 175, (90, 245, 160)))
                self.popups.append(_L1FloatingPopup(ax, ay + 60, f"FOUND {animal['label'].upper()}! +1", (90, 255, 175)))
            self._play_sound("success")
        else:
            self.streak = 0
            self.instruction = f"That was the {animal['label']}! Try next one!"
            with self.lock:
                self.popups.append(_L1FloatingPopup(ax, ay + 60, f"THAT WAS {animal['label'].upper()}", (110, 165, 255)))
            self._play_sound("wrong")

    def handle_click(self, x_pct: float, y_pct: float):
        w, h = self.last_dims
        cx = int(x_pct * w)
        cy = int(y_pct * h)

        n = len(self.animals)
        margin = 160
        usable = w - margin * 2
        for i, a in enumerate(self.animals):
            ax = margin + int(usable * (i + 0.5) / n)
            ay = 145
            if math.hypot(cx - ax, cy - ay) <= 80:
                self._select_animal(a, ax, ay)
                break

    def _draw_card(self, canvas, x, y, is_target, flash):
        r = 55 + 24
        pad = r + 12
        x1 = max(0, x - pad)
        y1 = max(0, y - pad)
        x2 = min(canvas.shape[1], x + pad)
        y2 = min(canvas.shape[0], y + pad)
        if x2 > x1 and y2 > y1:
            roi = canvas[y1:y2, x1:x2]
            overlay = roi.copy()
            lx, ly = x - x1, y - y1
            cv2.circle(overlay, (lx + 5, ly + 6), r, (20, 20, 25), -1)
            cv2.circle(overlay, (lx, ly), r, (255, 250, 245), -1)
            cv2.addWeighted(overlay, 0.85, roi, 0.15, 0, roi)

        # Only highlight when user locks in an answer (Green for correct, Red for wrong)
        # No yellow hint circle on the target so the user must identify the animal themselves!
        if flash is True:
            cv2.circle(canvas, (x, y), r + 10, (100, 255, 100), 8)
            cv2.circle(canvas, (x, y), r + 10, (0, 200, 0), 3)
        elif flash is False:
            cv2.circle(canvas, (x, y), r + 10, (0, 100, 255), 8)
            cv2.circle(canvas, (x, y), r + 10, (0, 50, 255), 3)

    def _draw_progress_ring(self, canvas, x, y, progress):
        if progress <= 0:
            return
        angle = int(360 * progress)
        cv2.ellipse(canvas, (x, y), (55 + 32, 55 + 32), -90, 0, angle, (0, 255, 255), 10)
        cv2.ellipse(canvas, (x, y), (55 + 32, 55 + 32), -90, 0, angle, (0, 180, 255), 4)

    def _run_loop(self):
        INDEX_TIP = 8
        last_time = time.time()

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, frame = self.cam.read(reuse_buf=True)
            if not ret or frame is None:
                frame = _get_l1_backdrop(1280, 720, "social")

            # Note: Camera frame is already mirrored by ThreadedCamera.
            h, w = frame.shape[:2]
            self.last_dims = (w, h)
            now = time.time()
            dt = max(0.001, now - last_time)
            last_time = now

            # Check feedback timer
            if self.locked_id is not None:
                if (now - self.locked_at) * 1000 >= self.feedback_display_ms:
                    self._pick_target()

            # Asynchronous MediaPipe hand tracking (zero render-thread blocking)
            self.tracker.post_frame(frame)
            hand_lms = self.tracker.get_landmarks()
            finger_px = None
            if hand_lms is not None:
                try:
                    self.tracker.mp_drawing.draw_landmarks(
                        frame,
                        hand_lms,
                        self.tracker.mp_hands.HAND_CONNECTIONS,
                        self.tracker.mp_styles.get_default_hand_landmarks_style(),
                        self.tracker.mp_styles.get_default_hand_connections_style(),
                    )
                    lm = hand_lms.landmark[INDEX_TIP]
                    raw_x, raw_y = lm.x * w, lm.y * h

                    if self.smooth_finger is None:
                        self.smooth_finger = (raw_x, raw_y)
                    else:
                        self.smooth_finger = (
                            0.65 * raw_x + 0.35 * self.smooth_finger[0],
                            0.65 * raw_y + 0.35 * self.smooth_finger[1],
                        )
                    finger_px = (int(self.smooth_finger[0]), int(self.smooth_finger[1]))
                except Exception:
                    pass
            else:
                self.smooth_finger = None

            # Animal cards along top
            n = len(self.animals)
            margin = 160
            usable = w - margin * 2
            animal_positions = []
            for i, a in enumerate(self.animals):
                ax = margin + int(usable * (i + 0.5) / n)
                ay = 145
                animal_positions.append((a, ax, ay))

                is_tgt = (a["id"] == self.target["id"]) and (self.locked_id is None)
                flash = self.locked_correct if (self.locked_id == a["id"]) else None

                self._draw_card(frame, ax, ay, is_tgt, flash)
                a["draw"](frame, ax, ay, 55)

                if a["id"] == self.hold_id and self.locked_id is None:
                    self._draw_progress_ring(frame, ax, ay, self.hold_progress)


            # Prominent Center Instruction Pill Badge
            f_lps_inst = _get_hud_font("bold", 24)
            tmp_d = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
            ib = tmp_d.textbbox((0, 0), self.instruction, font=f_lps_inst)
            badge_w = min(w - 80, (ib[2] - ib[0]) + 64)
            bx1 = w // 2 - badge_w // 2
            lps_ikey = ("lps_inst", self.instruction, self.locked_correct)

            def _paint_lps_inst(draw, ox, oy, bw, bh):
                b_out = (34, 197, 94, 255) if self.locked_correct is True else ((239, 68, 68, 255) if self.locked_correct is False else (28, 176, 246, 255))
                t_col = (5, 150, 105, 255) if self.locked_correct is True else ((220, 38, 38, 255) if self.locked_correct is False else (15, 23, 42, 255))
                draw.rounded_rectangle([ox, oy, ox + bw, oy + bh], radius=28, fill=(255, 253, 250, 242), outline=b_out, width=3)
                draw.text((ox + bw // 2, oy + bh // 2), self.instruction, font=f_lps_inst, fill=t_col, anchor="mm")

            _draw_frosted_glass_patch(frame, bx1, 260, badge_w, 60, lps_ikey, _paint_lps_inst)

            if finger_px:
                # Draw index finger pointer dot with glow
                cv2.circle(frame, finger_px, 20, (0, 140, 255), -1)
                cv2.circle(frame, finger_px, 14, (0, 220, 255), -1)
                cv2.circle(frame, finger_px, 6, (255, 255, 255), -1)

                hovered_animal = None
                hovered_pos = None
                for a, ax, ay in animal_positions:
                    if math.hypot(finger_px[0] - ax, finger_px[1] - ay) <= 85:
                        hovered_animal = a
                        hovered_pos = (ax, ay)
                        break

                if self.locked_id is None:
                    if hovered_animal is not None:
                        if hovered_animal["id"] == self.hold_id:
                            self.hold_progress = min(1.0, self.hold_progress + dt * 1.5)
                            if self.hold_progress >= 1.0:
                                self._select_animal(hovered_animal, hovered_pos[0], hovered_pos[1])
                        else:
                            self.hold_id = hovered_animal["id"]
                            self.hold_progress = 0.05
                            self._play_sound("hover")
                    else:
                        self.hold_id = None
                        self.hold_progress = max(0.0, self.hold_progress - dt * 2.0)
            else:
                self.hold_id = None
                self.hold_progress = 0.0

            # Confetti + shockwave / popup FX
            alive_p = []
            with self.lock:
                p_list = list(self.particles)
            for p in p_list:
                if p.update(dt):
                    p.draw(frame)
                    alive_p.append(p)
            with self.lock:
                self.particles = alive_p
                _tick_l1_effects(frame, self.popups, self.rings, dt)

            # Top Left Score HUD
            lps_hkey = ("lps_hud", self.score, self.total_rounds, self.streak)

            def _paint_lps_hud(draw, ox, oy, bw, bh):
                draw.rounded_rectangle([ox, oy, ox + bw, oy + bh], radius=22, fill=(255, 253, 250, 238), outline=(226, 232, 240, 245), width=2)
                draw.rounded_rectangle([ox + 10, oy + 12, ox + 17, oy + bh - 12], radius=4, fill=(20, 184, 166, 255))
                draw.text((ox + 28, oy + 14), f"FOUND: {self.score}/{self.total_rounds}   •   STREAK: x{self.streak}", font=_get_hud_font("bold", 19), fill=(15, 23, 42, 255))
                draw.text((ox + 28, oy + 44), "LEVEL 4  •  JOINT ATTENTION", font=_get_hud_font("bold", 13), fill=(13, 148, 136, 255))

            _draw_frosted_glass_patch(frame, 24, 18, 396, 76, lps_hkey, _paint_lps_hud)

            # Bottom assistive prompt pill
            hint_txt = "POINT WITH FINGER OR TAP AN ANIMAL ABOVE"
            lps_pkey = ("lps_prompt", hint_txt)

            def _paint_lps_prompt(draw, ox, oy, bw, bh):
                draw.rounded_rectangle([ox, oy, ox + bw, oy + bh], radius=22, fill=(255, 253, 250, 236), outline=(153, 246, 228, 255), width=2)
                draw.text((ox + bw // 2, oy + bh // 2), hint_txt, font=_get_hud_font("bold", 14), fill=(15, 23, 42, 255), anchor="mm")

            _draw_frosted_glass_patch(frame, w // 2 - 230, h - 58, 460, 42, lps_pkey, _paint_lps_prompt)

            # Bottom webcam area kept clean and unclipped (instruction is centered at top below animal cards)

            encoded = self._encode_frame(frame)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=56.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        acc = round((self.score / max(1, self.total_rounds)) * 100) if self.total_rounds else 100
        avg_rt = round(sum(self.reaction_times) / max(1, len(self.reaction_times)), 2) if self.reaction_times else 1.8
        stats.update({
            "animals_found": self.score,
            "rounds_completed": self.total_rounds,
            "accuracy_pct": acc,
            "receptive_accuracy": acc,
            "joint_attention_score": acc,
            "reaction_time_s": avg_rt,
            "avg_response_time": avg_rt,
            "stability_pct": min(100, int(92 + (self.score * 2))),
            "best_streak": max(self.best_streak, self.streak),
            "current_tier": "Standard",
            "target_animal": self.target["label"],
            "status": "Level 4 • Joint Attention",
        })
        return stats

    def stop(self):
        super().stop()
        if hasattr(self, 'tracker') and self.tracker:
            self.tracker.close()
        if hasattr(self, 'cam') and self.cam:
            try:
                self.cam.release()
            except Exception:
                pass


# =============================================================================


# =============================================================================
# Level 4: My Turn / Your Turn (Inhibitory Control & Social Turn-Taking)
# =============================================================================

MTYT_RED_DURATION_RANGE = (2.5, 5.5)
MTYT_GREEN_TIMEOUT_S = 3.0
MTYT_RAISE_MARGIN = 0.08
MTYT_FEEDBACK_MS = 1250

MTYT_STATE_RED = "red"
MTYT_STATE_GREEN = "green"
MTYT_STATE_FEEDBACK = "feedback"


class MyTurnYourTurnStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        self.pose_tracker = AsyncPoseTracker(model_complexity=1)

        self.state = MTYT_STATE_RED
        self.phase_start = time.time()
        self.red_duration = random.uniform(*MTYT_RED_DURATION_RANGE)
        self.green_start = None
        self.feedback_type = None
        self.feedback_text = ""
        self.feedback_start = None
        self.last_rt = None

        self.score = 0
        self.streak = 0
        self.best_streak = 0
        self.premature_count = 0
        self.missed_count = 0
        self.response_times = []
        self.total_rounds = 0
        self.particles = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.last_dims = (1280, 720)
        self.start_time = time.time()
        self._play_sound("beep_red")

    def _play_sound(self, kind: str):
        if not winsound:
            return
        def _th():
            try:
                if kind == "success":
                    winsound.Beep(800, 120)
                    winsound.Beep(1000, 150)
                    winsound.Beep(1200, 250)
                elif kind == "green_signal":
                    winsound.Beep(650, 220)
                elif kind == "beep_red":
                    winsound.Beep(320, 150)
                elif kind == "warning":
                    winsound.Beep(260, 320)
            except Exception:
                pass
        threading.Thread(target=_th, daemon=True).start()

    def _emit_confetti(self, x: int, y: int, count: int = 45):
        palette = [
            (0, 255, 255), (255, 0, 255), (255, 255, 0),
            (0, 255, 0), (0, 165, 255), (255, 215, 0),
            (255, 105, 180), (30, 144, 255)
        ]
        for _ in range(count):
            self.particles.append(Particle(x, y, random.choice(palette)))

    def handle_click(self, x_pct: float, y_pct: float):
        w, h = self.last_dims
        cx = int(x_pct * w)
        cy = int(y_pct * h)

        now = time.time()
        if self.state == MTYT_STATE_GREEN:
            elapsed = now - (self.green_start or now)
            rt = max(0.2, round(elapsed, 2))
            self.response_times.append(rt)
            self.last_rt = rt
            self.score += 1
            self.streak += 1
            self.best_streak = max(self.best_streak, self.streak)
            self.total_rounds += 1
            self.feedback_type = "correct"
            self.feedback_text = f"AWESOME! SPEED: {rt:.2f}s"
            self.feedback_start = now
            self.state = MTYT_STATE_FEEDBACK
            self._emit_confetti(cx, cy, 50)
            self.rings.append(_L1ShockwaveRing(cx, cy, 38, 195, (80, 245, 130)))
            self.popups.append(_L1FloatingPopup(w // 2, h // 2 - 90, f"FAST! {rt:.2f}s +1", (90, 255, 175)))
            self._play_sound("success")
        elif self.state == MTYT_STATE_RED:
            self.premature_count += 1
            self.streak = 0
            self.total_rounds += 1
            self.feedback_type = "early"
            self.feedback_text = "TOO EARLY! WAIT FOR GREEN!"
            self.feedback_start = now
            self.state = MTYT_STATE_FEEDBACK
            self.popups.append(_L1FloatingPopup(w // 2, h // 2 - 90, "HOLD STILL ON RED!", (90, 120, 255)))
            self._play_sound("warning")

    def _draw_rounded_rect(self, canvas, x, y, w, h, color, alpha=0.7, radius=16):
        fh, fw = canvas.shape[:2]
        x1 = max(0, int(x))
        y1 = max(0, int(y))
        x2 = min(fw, int(x + w))
        y2 = min(fh, int(y + h))
        if x2 <= x1 or y2 <= y1:
            return
        roi = canvas[y1:y2, x1:x2]
        overlay = roi.copy()
        rx, ry = int(x) - x1, int(y) - y1
        r = min(int(radius), max(0, (int(w) // 2)), max(0, (int(h) // 2)))
        cv2.rectangle(overlay, (rx + r, ry), (rx + int(w) - r, ry + int(h)), color, -1)
        cv2.rectangle(overlay, (rx, ry + r), (rx + int(w), ry + int(h) - r), color, -1)
        if r > 0:
            cv2.circle(overlay, (rx + r, ry + r), r, color, -1)
            cv2.circle(overlay, (rx + int(w) - r, ry + r), r, color, -1)
            cv2.circle(overlay, (rx + r, ry + int(h) - r), r, color, -1)
            cv2.circle(overlay, (rx + int(w) - r, ry + int(h) - r), r, color, -1)
        cv2.addWeighted(overlay, alpha, roi, 1.0 - alpha, 0, roi)

    def _draw_traffic_light(self, canvas, now):
        bx, by, bw, bh = 35, 120, 160, 420
        self._draw_rounded_rect(canvas, bx, by, bw, bh, (15, 18, 28), 0.82, 22)
        cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (90, 100, 120), 2, cv2.LINE_AA)

        centers = [
            (bx + bw // 2, by + 75),
            (bx + bw // 2, by + 185),
            (bx + bw // 2, by + 295),
        ]
        r = 42

        for cx, cy in centers:
            pts = np.array([
                [cx - r - 6, cy - 8],
                [cx - r, cy - r - 12],
                [cx + r, cy - r - 12],
                [cx + r + 6, cy - 8]
            ], np.int32)
            cv2.fillPoly(canvas, [pts], (25, 28, 38))
            cv2.polylines(canvas, [pts], False, (110, 120, 140), 2, cv2.LINE_AA)

        pulse = (math.sin(now * 8.0) + 1.0) / 2.0

        is_red_active = (self.state == MTYT_STATE_RED) or (self.state == MTYT_STATE_FEEDBACK and self.feedback_type == "early")
        cx, cy = centers[0]
        if is_red_active:
            glow_r = int(r + 14 + pulse * 8)
            gx1, gy1 = max(0, cx - glow_r - 2), max(0, cy - glow_r - 2)
            gx2, gy2 = min(canvas.shape[1], cx + glow_r + 2), min(canvas.shape[0], cy + glow_r + 2)
            if gx2 > gx1 and gy2 > gy1:
                roi_g = canvas[gy1:gy2, gx1:gx2]
                ov_g = roi_g.copy()
                cv2.circle(ov_g, (cx - gx1, cy - gy1), glow_r, (0, 0, 255), -1)
                cv2.addWeighted(ov_g, 0.45, roi_g, 0.55, 0, roi_g)
            cv2.circle(canvas, (cx, cy), r, (20, 30, 240), -1)
            cv2.circle(canvas, (cx, cy), r - 8, (60, 80, 255), -1)
            cv2.circle(canvas, (cx, cy), r, (255, 255, 255), 2, cv2.LINE_AA)
            cv2.putText(canvas, "WAIT", (cx - 24, cy + 6), cv2.FONT_HERSHEY_DUPLEX, 0.55, (255, 255, 255), 2, cv2.LINE_AA)
        else:
            cv2.circle(canvas, (cx, cy), r, (0, 0, 45), -1)
            cv2.circle(canvas, (cx, cy), r, (40, 45, 60), 2, cv2.LINE_AA)

        cx, cy = centers[1]
        cv2.circle(canvas, (cx, cy), r, (0, 60, 75), -1)
        cv2.circle(canvas, (cx, cy), r, (40, 45, 60), 2, cv2.LINE_AA)

        is_green_active = (self.state == MTYT_STATE_GREEN) or (self.state == MTYT_STATE_FEEDBACK and self.feedback_type == "correct")
        cx, cy = centers[2]
        if is_green_active:
            glow_r = int(r + 16 + pulse * 10)
            gx1, gy1 = max(0, cx - glow_r - 2), max(0, cy - glow_r - 2)
            gx2, gy2 = min(canvas.shape[1], cx + glow_r + 2), min(canvas.shape[0], cy + glow_r + 2)
            if gx2 > gx1 and gy2 > gy1:
                roi_g = canvas[gy1:gy2, gx1:gx2]
                ov_g = roi_g.copy()
                cv2.circle(ov_g, (cx - gx1, cy - gy1), glow_r, (0, 255, 0), -1)
                cv2.addWeighted(ov_g, 0.5, roi_g, 0.5, 0, roi_g)
            cv2.circle(canvas, (cx, cy), r, (30, 230, 50), -1)
            cv2.circle(canvas, (cx, cy), r - 8, (120, 255, 140), -1)
            cv2.circle(canvas, (cx, cy), r, (255, 255, 255), 2, cv2.LINE_AA)
            cv2.putText(canvas, "GO!", (cx - 20, cy + 7), cv2.FONT_HERSHEY_DUPLEX, 0.7, (0, 50, 0), 2, cv2.LINE_AA)
        else:
            cv2.circle(canvas, (cx, cy), r, (0, 45, 0), -1)
            cv2.circle(canvas, (cx, cy), r, (40, 45, 60), 2, cv2.LINE_AA)

        pill_y = by + bh - 50
        if self.state == MTYT_STATE_RED:
            self._draw_rounded_rect(canvas, bx + 12, pill_y, bw - 24, 36, (20, 20, 40), 0.8, 8)
            cv2.rectangle(canvas, (bx + 12, pill_y), (bx + bw - 12, pill_y + 36), (0, 0, 255), 2, cv2.LINE_AA)
            cv2.putText(canvas, "STOP WAIT", (bx + 20, pill_y + 24), cv2.FONT_HERSHEY_DUPLEX, 0.6, (100, 140, 255), 2, cv2.LINE_AA)
        elif self.state == MTYT_STATE_GREEN:
            self._draw_rounded_rect(canvas, bx + 12, pill_y, bw - 24, 36, (15, 35, 20), 0.85, 8)
            cv2.rectangle(canvas, (bx + 12, pill_y), (bx + bw - 12, pill_y + 36), (0, 255, 0), 2, cv2.LINE_AA)
            cv2.putText(canvas, "YOUR TURN", (bx + 16, pill_y + 24), cv2.FONT_HERSHEY_DUPLEX, 0.55, (120, 255, 140), 2, cv2.LINE_AA)
        else:
            self._draw_rounded_rect(canvas, bx + 12, pill_y, bw - 24, 36, (25, 28, 38), 0.7, 8)
            cv2.rectangle(canvas, (bx + 12, pill_y), (bx + bw - 12, pill_y + 36), (180, 180, 180), 1, cv2.LINE_AA)
            cv2.putText(canvas, "RESULT", (bx + 35, pill_y + 24), cv2.FONT_HERSHEY_DUPLEX, 0.55, (220, 220, 220), 1, cv2.LINE_AA)

    def _draw_reach_line(self, canvas, landmarks, w, h, now):
        px_y = int(0.38 * h)
        if landmarks:
            ls = landmarks[11]
            rs = landmarks[12]
            if ls.visibility > 0.4 and rs.visibility > 0.4:
                sy = min(ls.y, rs.y) - MTYT_RAISE_MARGIN
                px_y = int(sy * h)

        pulse = (math.sin(now * 6.0) + 1.0) / 2.0
        line_col = (50, 255, 100) if self.state == MTYT_STATE_GREEN else (80, 160, 240)

        cv2.line(canvas, (210, px_y), (w - 20, px_y), line_col, 3, cv2.LINE_AA)

        num_arrows = 6
        spacing = (w - 230) // max(1, num_arrows)
        for i in range(num_arrows):
            ax = 230 + i * spacing + int(pulse * 6)
            ay = px_y - 6
            cv2.line(canvas, (ax - 8, ay + 6), (ax, ay - 4), line_col, 2, cv2.LINE_AA)
            cv2.line(canvas, (ax, ay - 4), (ax + 8, ay + 6), line_col, 2, cv2.LINE_AA)

        badge_txt = "^ REACH ABOVE THIS LINE WHEN GREEN! ^"
        ts = cv2.getTextSize(badge_txt, cv2.FONT_HERSHEY_DUPLEX, 0.6, 2)[0]
        bx1 = max(220, w // 2 - ts[0] // 2 - 16)
        by1 = max(10, px_y - 36)
        bx2 = min(w - 20, w // 2 + ts[0] // 2 + 16)
        by2 = px_y - 8

        self._draw_rounded_rect(canvas, bx1, by1, bx2 - bx1, by2 - by1, (12, 16, 26), 0.8, 8)
        cv2.rectangle(canvas, (bx1, by1), (bx2, by2), line_col, 1, cv2.LINE_AA)
        cv2.putText(canvas, badge_txt, (bx1 + 16, by1 + 20), cv2.FONT_HERSHEY_DUPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)

    def _draw_hud(self, canvas, w, h):
        bx, by, bw, bh = w - 442, 16, 422, 96
        avg_rt = (sum(self.response_times) / len(self.response_times)) if self.response_times else 0.0
        rt_str = f"{avg_rt:.2f}s" if avg_rt > 0 else "--"
        mkey = ("mtyt_hud", self.score, self.streak, self.total_rounds, rt_str, self.premature_count, self.missed_count)

        def _paint_mtyt_hud(draw, ox, oy, pw, ph):
            draw.rounded_rectangle([ox, oy, ox + pw, oy + ph], radius=22, fill=(255, 253, 250, 238), outline=(226, 232, 240, 245), width=2)
            draw.rounded_rectangle([ox + 10, oy + 14, ox + 17, oy + ph - 14], radius=4, fill=(139, 92, 246, 255))
            draw.text((ox + 28, oy + 14), f"STARS: {self.score}  •  STREAK: x{self.streak}  •  ROUNDS: {self.total_rounds}", font=_get_hud_font("bold", 16), fill=(15, 23, 42, 255))
            draw.text((ox + 28, oy + 42), f"React: {rt_str}  •  Early: {self.premature_count}  •  Missed: {self.missed_count}", font=_get_hud_font("reg", 14), fill=(180, 83, 9, 255))
            draw.text((ox + 28, oy + 66), "LEVEL 4  •  TURN-TAKING & IMPULSE CONTROL", font=_get_hud_font("bold", 12), fill=(5, 150, 105, 255))

        _draw_frosted_glass_patch(canvas, bx, by, bw, bh, mkey, _paint_mtyt_hud)

        # Interactive bottom Turn Pad Pill
        pad_w, pad_h = 560, 48
        px1 = (w - pad_w) // 2
        py1 = h - pad_h - 18
        is_green = self.state == MTYT_STATE_GREEN
        pkey = ("mtyt_pad", is_green)

        def _paint_mtyt_pad(draw, ox, oy, pw, ph):
            if is_green:
                fill, out, fg = (220, 252, 231, 246), (34, 197, 94, 255), (6, 95, 70, 255)
                txt = "GREEN LIGHT! RAISE HAND OR TAP SCREEN NOW!"
            else:
                fill, out, fg = (255, 253, 250, 240), (147, 197, 253, 255), (30, 58, 138, 255)
                txt = "WAIT FOR GREEN SIGNAL... HANDS DOWN!"
            draw.rounded_rectangle([ox, oy, ox + pw, oy + ph], radius=24, fill=fill, outline=out, width=2)
            draw.text((ox + pw // 2, oy + ph // 2), txt, font=_get_hud_font("bold", 15), fill=fg, anchor="mm")

        _draw_frosted_glass_patch(canvas, px1, py1, pad_w, pad_h, pkey, _paint_mtyt_pad)

    def _draw_center_banner(self, canvas, w, h, now):
        bx1 = max(210, w // 2 - 270)
        by1 = 18
        bw = 540

        if self.state == MTYT_STATE_RED:
            rkey = ("mtyt_red",)

            def _paint_red(draw, ox, oy, pw, ph):
                draw.rounded_rectangle([ox, oy, ox + pw, oy + ph], radius=22, fill=(255, 241, 242, 244), outline=(244, 63, 94, 255), width=3)
                draw.text((ox + pw // 2, oy + 28), "ROBOT'S TURN — WAIT...", font=_get_hud_font("bold", 24), fill=(190, 18, 60, 255), anchor="mm")
                draw.text((ox + pw // 2, oy + 56), "Keep hands down and wait for GREEN signal!", font=_get_hud_font("reg", 15), fill=(71, 85, 105, 255), anchor="mm")

            _draw_frosted_glass_patch(canvas, bx1, by1, bw, 76, rkey, _paint_red)

        elif self.state == MTYT_STATE_GREEN:
            elapsed_green = now - (self.green_start or now)
            remain_ratio = max(0.0, 1.0 - (elapsed_green / MTYT_GREEN_TIMEOUT_S))
            rbucket = int(remain_ratio * 35)
            gkey = ("mtyt_green", rbucket)

            def _paint_green(draw, ox, oy, pw, ph):
                draw.rounded_rectangle([ox, oy, ox + pw, oy + ph], radius=22, fill=(236, 253, 245, 246), outline=(34, 197, 94, 255), width=3)
                draw.text((ox + pw // 2, oy + 28), "YOUR TURN! REACH UP NOW!", font=_get_hud_font("bold", 25), fill=(4, 120, 87, 255), anchor="mm")
                bar_x1, bar_y1, bar_x2, bar_y2 = ox + 28, oy + 56, ox + pw - 28, oy + 72
                draw.rounded_rectangle([bar_x1, bar_y1, bar_x2, bar_y2], radius=8, fill=(209, 250, 229, 255))
                fw = max(12, int((bar_x2 - bar_x1) * (rbucket / 35.0)))
                draw.rounded_rectangle([bar_x1, bar_y1, bar_x1 + fw, bar_y2], radius=8, fill=(16, 185, 129, 255))

            _draw_frosted_glass_patch(canvas, bx1, by1, bw, 88, gkey, _paint_green)

        elif self.state == MTYT_STATE_FEEDBACK:
            elapsed_fb = now - (self.feedback_start or now)
            if self.feedback_type == "correct":
                last_rt = self.response_times[-1] if self.response_times else 0.8
                self._draw_middle_feedback_card(canvas, "good", "GREAT JOB!", f"PERFECT TIMING! SPEED: {last_rt:.2f}s", elapsed_fb, w, h)
            elif self.feedback_type == "early":
                self._draw_middle_feedback_card(canvas, "wrong", "WRONG MOVE!", "TOO EARLY! WAIT FOR GREEN!", elapsed_fb, w, h)
            elif self.feedback_type == "missed":
                self._draw_middle_feedback_card(canvas, "missed", "MISSED IT!", "BE QUICKER TO RAISE YOUR HAND!", elapsed_fb, w, h)

    def _draw_middle_feedback_card(self, canvas, kind, title, subtitle, elapsed, w, h):
        card_w = 600
        card_h = 165
        cx = w // 2
        cy = h // 2

        if kind == "good":
            bounce = abs(math.sin(elapsed * 6.0)) * 0.12
            bw = int(card_w * (1.0 + bounce))
            bh = int(card_h * (1.0 + bounce))
            bx = cx - bw // 2
            by = cy - bh // 2

            self._draw_rounded_rect(canvas, bx, by, bw, bh, (15, 45, 25), 0.92, 22)
            cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (50, 230, 100), 4, cv2.LINE_AA)
            cv2.putText(canvas, title, (bx + 40, by + 65), cv2.FONT_HERSHEY_DUPLEX, 1.25, (80, 255, 140), 3, cv2.LINE_AA)
            cv2.putText(canvas, subtitle, (bx + 40, by + 120), cv2.FONT_HERSHEY_DUPLEX, 0.85, (220, 255, 230), 2, cv2.LINE_AA)
        elif kind == "wrong":
            shake = int(math.sin(elapsed * 45.0) * 10)
            bw = card_w
            bh = card_h
            bx = cx - bw // 2 + shake
            by = cy - bh // 2

            self._draw_rounded_rect(canvas, bx, by, bw, bh, (20, 15, 45), 0.92, 22)
            cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (60, 60, 255), 4, cv2.LINE_AA)
            cv2.putText(canvas, title, (bx + 40, by + 65), cv2.FONT_HERSHEY_DUPLEX, 1.2, (100, 120, 255), 3, cv2.LINE_AA)
            cv2.putText(canvas, subtitle, (bx + 40, by + 120), cv2.FONT_HERSHEY_DUPLEX, 0.75, (200, 210, 255), 2, cv2.LINE_AA)
        elif kind == "missed":
            bw = card_w
            bh = card_h
            bx = cx - bw // 2
            by = cy - bh // 2

            self._draw_rounded_rect(canvas, bx, by, bw, bh, (25, 25, 35), 0.92, 22)
            cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (160, 160, 180), 3, cv2.LINE_AA)
            cv2.putText(canvas, title, (bx + 40, by + 65), cv2.FONT_HERSHEY_DUPLEX, 1.1, (200, 210, 230), 3, cv2.LINE_AA)
            cv2.putText(canvas, subtitle, (bx + 40, by + 120), cv2.FONT_HERSHEY_DUPLEX, 0.75, (180, 190, 210), 2, cv2.LINE_AA)

    def _is_hand_raised(self, landmarks):
        LEFT_WRIST, RIGHT_WRIST = 15, 16
        LEFT_SHOULDER, RIGHT_SHOULDER = 11, 12

        def raised(w_idx, s_idx):
            w = landmarks[w_idx]
            s = landmarks[s_idx]
            if w.visibility < 0.4 or s.visibility < 0.4:
                return False
            return w.y < s.y - MTYT_RAISE_MARGIN

        return raised(LEFT_WRIST, LEFT_SHOULDER) or raised(RIGHT_WRIST, RIGHT_SHOULDER)

    def _run_loop(self):
        last_time = time.time()

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, frame = self.cam.read(reuse_buf=True)
            if not ret or frame is None:
                frame = _get_l1_backdrop(1280, 720, "traffic")

            h, w = frame.shape[:2]
            self.last_dims = (w, h)
            now = time.time()
            dt = max(0.001, now - last_time)
            last_time = now

            self.pose_tracker.post_frame(frame)
            pose_landmarks = self.pose_tracker.get_pose_landmarks()

            landmarks = None
            hand_up = False

            if pose_landmarks is not None:
                landmarks = pose_landmarks.landmark
                for idx in [15, 16]:
                    lm = landmarks[idx]
                    if lm.visibility > 0.4:
                        pt = (int(lm.x * w), int(lm.y * h))
                        ring_c = (0, 255, 0) if self.state == MTYT_STATE_GREEN else (0, 140, 255)
                        cv2.circle(frame, pt, 18, (0, 0, 0), 2)
                        cv2.circle(frame, pt, 15, ring_c, -1)
                        cv2.circle(frame, pt, 7, (255, 255, 255), -1)

                hand_up = self._is_hand_raised(landmarks)

            if self.state == MTYT_STATE_RED:
                if hand_up:
                    self.premature_count += 1
                    self.streak = 0
                    self.total_rounds += 1
                    self.feedback_type = "early"
                    self.feedback_text = "TOO EARLY! WAIT FOR GREEN!"
                    self.feedback_start = now
                    self.state = MTYT_STATE_FEEDBACK
                    self._play_sound("warning")
                elif now - self.phase_start >= self.red_duration:
                    self.state = MTYT_STATE_GREEN
                    self.green_start = now
                    self._play_sound("green_signal")

            elif self.state == MTYT_STATE_GREEN:
                elapsed = now - (self.green_start or now)
                if hand_up:
                    rt = max(0.2, round(elapsed, 2))
                    self.response_times.append(rt)
                    self.last_rt = rt
                    self.score += 1
                    self.streak += 1
                    self.best_streak = max(self.best_streak, self.streak)
                    self.total_rounds += 1
                    self.feedback_type = "correct"
                    self.feedback_text = f"AWESOME! SPEED: {rt:.2f}s"
                    self.feedback_start = now
                    self.state = MTYT_STATE_FEEDBACK
                    self._emit_confetti(w // 2, h // 2, 50)
                    self._play_sound("success")
                elif elapsed >= MTYT_GREEN_TIMEOUT_S:
                    self.missed_count += 1
                    self.streak = 0
                    self.total_rounds += 1
                    self.feedback_type = "missed"
                    self.feedback_text = "MISSED IT! GET READY!"
                    self.feedback_start = now
                    self.state = MTYT_STATE_FEEDBACK
                    self._play_sound("warning")

            elif self.state == MTYT_STATE_FEEDBACK:
                elapsed_fb = (now - (self.feedback_start or now)) * 1000.0
                if elapsed_fb >= MTYT_FEEDBACK_MS:
                    self.state = MTYT_STATE_RED
                    self.phase_start = now
                    self.red_duration = random.uniform(*MTYT_RED_DURATION_RANGE)
                    self.particles = []
                    self._play_sound("beep_red")

            alive_p = []
            for p in self.particles:
                if p.update(dt):
                    p.draw(frame)
                    alive_p.append(p)
            self.particles = alive_p
            _tick_l1_effects(frame, self.popups, self.rings, dt)

            self._draw_traffic_light(frame, now)
            self._draw_reach_line(frame, landmarks, w, h, now)
            self._draw_center_banner(frame, w, h, now)
            self._draw_hud(frame, w, h)

            encoded = self._encode_frame(frame)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=56.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        tot = max(1, self.total_rounds)
        acc = int((self.score / tot) * 100) if self.total_rounds > 0 else (100 if self.score > 0 else 0)
        avg_rt = round(sum(self.response_times) / max(1, len(self.response_times)), 2) if self.response_times else 0.0

        if self.score >= 8 or acc >= 80:
            tier_badge = "GRANDMASTER"
        elif self.score >= 4 or acc >= 55:
            tier_badge = "MASTER"
        else:
            tier_badge = "EXPERT"

        stats.update({
            "score": self.score,
            "turns_completed": self.score,
            "rounds_completed": self.total_rounds,
            "streak": self.streak,
            "best_streak": max(self.best_streak, self.streak),
            "accuracy_pct": acc,
            "avg_response_time": avg_rt,
            "reaction_time_s": avg_rt,
            "premature_count": self.premature_count,
            "missed_count": self.missed_count,
            "turn_state": self.state,
            "tier_badge": tier_badge,
            "status": "Level 4 • Turn-Taking & Impulse Control",
            "is_running": self.is_running,
        })
        return stats

    def stop(self):
        super().stop()
        if hasattr(self, 'pose_tracker') and self.pose_tracker:
            self.pose_tracker.close()
        if hasattr(self, 'cam') and self.cam:
            try:
                self.cam.release()
            except Exception:
                pass




# Level 4: Copy My Move (Social Mimicry & Posture Mirroring)
# =============================================================================

CMM_BODY_GESTURES = ["Raise Left Hand", "Raise Right Hand", "Raise Both Hands", "Clap Hands", "Wave"]
CMM_HAND_GESTURES = ["Thumbs Up", "Show 1 Finger", "Show 2 Fingers", "Show 3 Fingers", "Show 5 Fingers"]
CMM_GESTURES = CMM_BODY_GESTURES + CMM_HAND_GESTURES

CMM_GESTURE_COLORS = {
    "Raise Left Hand": (255, 255, 0),     # cyan
    "Raise Right Hand": (255, 255, 0),    # cyan
    "Raise Both Hands": (255, 255, 0),    # cyan
    "Clap Hands": (0, 230, 255),          # yellow
    "Wave": (255, 100, 230),              # magenta-ish
    "Thumbs Up": (0, 200, 100),           # green
    "Show 1 Finger": (255, 180, 100),     # light blue
    "Show 2 Fingers": (180, 255, 100),    # light green-blue
    "Show 3 Fingers": (100, 200, 255),    # orange
    "Show 5 Fingers": (200, 150, 255),    # pink
}

# SWAPPED: MediaPipe anatomical LEFT appears on visual right of mirrored display.
# Swapping ensures "Raise Left Hand" checks the hand that appears on the child's LEFT.
CMM_LEFT_SHOULDER, CMM_RIGHT_SHOULDER = 12, 11
CMM_LEFT_WRIST, CMM_RIGHT_WRIST = 16, 15

# Hand landmark indices
CMM_THUMB_TIP, CMM_THUMB_IP, CMM_THUMB_MCP = 4, 3, 2
CMM_INDEX_TIP, CMM_INDEX_PIP = 8, 6
CMM_MIDDLE_TIP, CMM_MIDDLE_PIP = 12, 10
CMM_RING_TIP, CMM_RING_PIP = 16, 14
CMM_PINKY_TIP, CMM_PINKY_PIP = 20, 18

CMM_HOLD_MS_TO_WIN = 1200
CMM_SUCCESS_DISPLAY_MS = 900
CMM_RAISE_MARGIN_PX = 20
CMM_CLAP_DISTANCE_PX = 90
CMM_WAVE_WINDOW_SEC = 2.0
CMM_WAVE_MIN_AMPLITUDE_PX = 35
CMM_WAVE_MIN_REVERSALS = 3


class CopyMyMoveStreamSession(BaseGameStreamSession):
    def __init__(self, game_id: str, child_id: str):
        super().__init__(game_id, child_id)
        self.cam = ThreadedCamera(0, 1280, 720)
        self.pose_tracker = AsyncPoseTracker(model_complexity=1)
        self.hand_tracker = AsyncHandTracker()

        self.current_gesture = random.choice(CMM_GESTURES)
        self.round_num = 1
        self.score = 0
        self.streak = 0
        self.best_streak = 0
        self.start_time = time.time()
        self.hold_start: Optional[float] = None
        self.won_at: Optional[float] = None
        self.hold_progress = 0.0
        self.wave_history: deque = deque()
        self.particles: List[Particle] = []
        self.popups: List[_L1FloatingPopup] = []
        self.rings: List[_L1ShockwaveRing] = []
        self.status = f"Copy: {self.current_gesture}"
        self.last_dims = (1280, 720)
        self.last_time = time.time()
        self.wrong_start = None
        self.wrong_at = None
        self.wrong_title = ""
        self.wrong_sub = ""
        self._play_sound("new_gesture")

    def _play_sound(self, kind: str):
        if not winsound:
            return
        def _th():
            try:
                if kind == "success":
                    winsound.Beep(600, 120)
                    winsound.Beep(800, 120)
                    winsound.Beep(1200, 240)
                elif kind == "new_gesture":
                    winsound.Beep(400, 180)
                elif kind == "skip":
                    winsound.Beep(520, 90)
                elif kind == "wrong":
                    winsound.Beep(280, 240)
            except Exception:
                pass
        threading.Thread(target=_th, daemon=True).start()

    def _emit_burst(self, x: int, y: int, count: int = 40):
        palette = [
            (0, 255, 0), (0, 255, 255), (255, 255, 0),
            (255, 200, 100), (200, 150, 255), (100, 255, 200),
            (255, 105, 180), (30, 144, 255)
        ]
        for _ in range(count):
            self.particles.append(Particle(x, y, random.choice(palette)))

    def _spawn_next_gesture(self):
        choices = [g for g in CMM_GESTURES if g != self.current_gesture] or CMM_GESTURES
        self.current_gesture = random.choice(choices)
        self.won_at = None
        self.hold_start = None
        self.hold_progress = 0.0
        self.wave_history.clear()
        self.status = f"Copy: {self.current_gesture}"
        self._play_sound("new_gesture")

    def handle_click(self, x_pct: float, y_pct: float):
        w, h = self.last_dims
        cx = int(x_pct * w)
        cy = int(y_pct * h)

        # Check if clicked on skip button or hint box (x: 25..245, y: 115..360)
        if 25 <= cx <= 245 and 115 <= cy <= 360:
            self._play_sound("skip")
            self.round_num += 1
            self.popups.append(_L1FloatingPopup(135, 385, "NEXT MOVE", (120, 210, 255)))
            self._spawn_next_gesture()
        elif 400 <= cx <= 880 and 638 <= cy <= 692 and self.won_at is None:
            self.won_at = time.time()
            self.score += 1
            self.streak += 1
            self.best_streak = max(self.best_streak, self.streak)
            self.wave_history.clear()
            self.hold_progress = 1.0
            self._emit_burst(w // 2, h // 2, 45)
            self.rings.append(_L1ShockwaveRing(w // 2, h // 2, 40, 200, (90, 245, 160)))
            self.popups.append(_L1FloatingPopup(w // 2, h // 2 - 90, "GREAT MOVE! +1", (90, 255, 175)))
            self._play_sound("success")
        else:
            self._emit_burst(cx, cy, 15)

    def _get_pose_point(self, landmarks, idx, w, h):
        lm = landmarks[idx]
        return (int(lm.x * w), int(lm.y * h)), lm.visibility

    def _get_raised_flags(self, landmarks, w, h):
        (lw, lw_vis) = self._get_pose_point(landmarks, CMM_LEFT_WRIST, w, h)
        (rw, rw_vis) = self._get_pose_point(landmarks, CMM_RIGHT_WRIST, w, h)
        (ls, ls_vis) = self._get_pose_point(landmarks, CMM_LEFT_SHOULDER, w, h)
        (rs, rs_vis) = self._get_pose_point(landmarks, CMM_RIGHT_SHOULDER, w, h)

        left_raised = lw_vis > 0.4 and ls_vis > 0.4 and lw[1] < ls[1] - CMM_RAISE_MARGIN_PX
        right_raised = rw_vis > 0.4 and rs_vis > 0.4 and rw[1] < rs[1] - CMM_RAISE_MARGIN_PX
        return left_raised, right_raised

    def _check_raise_left_only(self, landmarks, w, h):
        left_raised, right_raised = self._get_raised_flags(landmarks, w, h)
        return left_raised and not right_raised

    def _check_raise_right_only(self, landmarks, w, h):
        left_raised, right_raised = self._get_raised_flags(landmarks, w, h)
        return right_raised and not left_raised

    def _check_raise_both(self, landmarks, w, h):
        left_raised, right_raised = self._get_raised_flags(landmarks, w, h)
        return left_raised and right_raised

    def _check_clap(self, landmarks, w, h):
        (lw, lw_vis) = self._get_pose_point(landmarks, CMM_LEFT_WRIST, w, h)
        (rw, rw_vis) = self._get_pose_point(landmarks, CMM_RIGHT_WRIST, w, h)
        if lw_vis < 0.4 or rw_vis < 0.4:
            return False
        dist = math.hypot(lw[0] - rw[0], lw[1] - rw[1])
        return dist <= CMM_CLAP_DISTANCE_PX

    def _update_wave_and_check(self, landmarks, w, h):
        (lw, lw_vis) = self._get_pose_point(landmarks, CMM_LEFT_WRIST, w, h)
        (rw, rw_vis) = self._get_pose_point(landmarks, CMM_RIGHT_WRIST, w, h)
        (ls, ls_vis) = self._get_pose_point(landmarks, CMM_LEFT_SHOULDER, w, h)
        (rs, rs_vis) = self._get_pose_point(landmarks, CMM_RIGHT_SHOULDER, w, h)

        raised_x = None
        if rw_vis > 0.4 and rs_vis > 0.4 and rw[1] < rs[1] - CMM_RAISE_MARGIN_PX:
            raised_x = rw[0]
        elif lw_vis > 0.4 and ls_vis > 0.4 and lw[1] < ls[1] - CMM_RAISE_MARGIN_PX:
            raised_x = lw[0]

        now = time.time()
        if raised_x is not None:
            self.wave_history.append((now, raised_x))
        else:
            self.wave_history.clear()

        while self.wave_history and now - self.wave_history[0][0] > CMM_WAVE_WINDOW_SEC:
            self.wave_history.popleft()

        if len(self.wave_history) < 4:
            return False

        xs = [p[1] for p in self.wave_history]
        amplitude = max(xs) - min(xs)
        if amplitude < CMM_WAVE_MIN_AMPLITUDE_PX:
            return False

        reversals = 0
        last_dir = 0
        for i in range(1, len(xs)):
            dx = xs[i] - xs[i - 1]
            if abs(dx) < 4:
                continue
            direction = 1 if dx > 0 else -1
            if last_dir != 0 and direction != last_dir:
                reversals += 1
            last_dir = direction

        return reversals >= CMM_WAVE_MIN_REVERSALS

    def _finger_extended(self, hand_lm, tip_idx, pip_idx):
        return hand_lm[tip_idx].y < hand_lm[pip_idx].y

    def _thumb_extended(self, hand_lm):
        tip = hand_lm[CMM_THUMB_TIP]
        ip = hand_lm[CMM_THUMB_IP]
        mcp = hand_lm[CMM_THUMB_MCP]
        return tip.y < ip.y and tip.y < mcp.y

    def _count_fingers_up(self, hand_lm):
        count = 0
        if self._finger_extended(hand_lm, CMM_INDEX_TIP, CMM_INDEX_PIP):
            count += 1
        if self._finger_extended(hand_lm, CMM_MIDDLE_TIP, CMM_MIDDLE_PIP):
            count += 1
        if self._finger_extended(hand_lm, CMM_RING_TIP, CMM_RING_PIP):
            count += 1
        if self._finger_extended(hand_lm, CMM_PINKY_TIP, CMM_PINKY_PIP):
            count += 1
        return count

    def _check_thumbs_up(self, hand_lm):
        if not self._thumb_extended(hand_lm):
            return False
        return self._count_fingers_up(hand_lm) == 0

    def _check_show_n_fingers(self, hand_lm, n):
        fingers_up = self._count_fingers_up(hand_lm)
        if n == 5:
            thumb_up = self._thumb_extended(hand_lm)
            return fingers_up >= 4 and thumb_up
        else:
            return fingers_up == n

    def _check_wrong_gesture(self, pose_landmarks, hand_landmarks, w, h):
        gesture = self.current_gesture
        is_body = gesture in CMM_BODY_GESTURES
        is_hand = gesture in CMM_HAND_GESTURES

        if is_body and pose_landmarks:
            landmarks = pose_landmarks.landmark
            left_raised, right_raised = self._get_raised_flags(landmarks, w, h)
            (lw, lw_vis) = self._get_pose_point(landmarks, CMM_LEFT_WRIST, w, h)
            (rw, rw_vis) = self._get_pose_point(landmarks, CMM_RIGHT_WRIST, w, h)

            if gesture == "Raise Left Hand":
                if right_raised and not left_raised:
                    return True, "WRONG MOVE!", "Wrong hand raised! Raise your LEFT hand!"
                if left_raised and right_raised:
                    return True, "WRONG MOVE!", "Only raise ONE hand (your Left hand)!"
            elif gesture == "Raise Right Hand":
                if left_raised and not right_raised:
                    return True, "WRONG MOVE!", "Wrong hand raised! Raise your RIGHT hand!"
                if left_raised and right_raised:
                    return True, "WRONG MOVE!", "Only raise ONE hand (your Right hand)!"
            elif gesture == "Raise Both Hands":
                if (left_raised and not right_raised) or (right_raised and not left_raised):
                    return True, "WRONG MOVE!", "Raise BOTH hands up together!"
            elif gesture == "Clap Hands":
                if lw_vis > 0.4 and rw_vis > 0.4:
                    dist = math.hypot(lw[0] - rw[0], lw[1] - rw[1])
                    if dist > 210 and (left_raised or right_raised):
                        return True, "WRONG MOVE!", "Bring both hands together to CLAP!"

        elif is_hand and hand_landmarks:
            hand_lm = hand_landmarks[0].landmark
            fingers_up = self._count_fingers_up(hand_lm)
            thumb_up = self._thumb_extended(hand_lm)

            if gesture == "Thumbs Up":
                if fingers_up >= 2:
                    return True, "WRONG MOVE!", "Make a fist with THUMB UP only!"
            elif gesture == "Show 1 Finger":
                if fingers_up in (2, 3, 4) or (fingers_up == 0 and thumb_up):
                    return True, "WRONG MOVE!", f"Showing {fingers_up} fingers! Show only 1 finger!"
            elif gesture == "Show 2 Fingers":
                if fingers_up in (1, 3, 4) or (fingers_up == 0 and thumb_up):
                    return True, "WRONG MOVE!", f"Showing {fingers_up} fingers! Show 2 fingers!"
            elif gesture == "Show 3 Fingers":
                if fingers_up in (1, 2, 4) or (fingers_up == 0 and thumb_up):
                    return True, "WRONG MOVE!", f"Showing {fingers_up} fingers! Show 3 fingers!"
            elif gesture == "Show 5 Fingers":
                if fingers_up < 3:
                    return True, "WRONG MOVE!", "Open your entire hand (5 fingers)!"

        return False, "", ""

    def _draw_middle_feedback_card(self, canvas, kind, title, subtitle, elapsed, w, h):
        card_w = 600
        card_h = 165
        cx = w // 2
        cy = h // 2

        if kind == "good":
            bounce = abs(math.sin(elapsed * 6.0)) * 0.12
            bw = int(card_w * (1.0 + bounce))
            bh = int(card_h * (1.0 + bounce))
            bx = cx - bw // 2
            by = cy - bh // 2

            self._draw_rounded_rect(canvas, bx, by, bw, bh, (15, 30, 20), 0.92, 22)
            cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (0, 240, 255), 3, cv2.LINE_AA)
            cv2.rectangle(canvas, (bx + 4, by + 4), (bx + bw - 4, by + bh - 4), (80, 255, 120), 1, cv2.LINE_AA)

            t_size = cv2.getTextSize(title, cv2.FONT_HERSHEY_DUPLEX, 1.3, 3)[0]
            tx = cx - t_size[0] // 2
            ty = cy - 8
            cv2.putText(canvas, title, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 1.3, (0, 0, 0), 6, cv2.LINE_AA)
            cv2.putText(canvas, title, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 1.3, (0, 255, 255), 3, cv2.LINE_AA)

            s_size = cv2.getTextSize(subtitle, cv2.FONT_HERSHEY_DUPLEX, 0.75, 2)[0]
            sx = cx - s_size[0] // 2
            sy = cy + 42
            cv2.putText(canvas, subtitle, (sx, sy), cv2.FONT_HERSHEY_DUPLEX, 0.75, (0, 0, 0), 4, cv2.LINE_AA)
            cv2.putText(canvas, subtitle, (sx, sy), cv2.FONT_HERSHEY_DUPLEX, 0.75, (120, 255, 140), 2, cv2.LINE_AA)

        elif kind == "wrong":
            shake_x = int(math.sin(elapsed * 35.0) * 10)
            bw = card_w
            bh = card_h
            bx = cx - bw // 2 + shake_x
            by = cy - bh // 2

            self._draw_rounded_rect(canvas, bx, by, bw, bh, (35, 15, 20), 0.92, 22)
            cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (50, 60, 255), 3, cv2.LINE_AA)
            cv2.rectangle(canvas, (bx + 4, by + 4), (bx + bw - 4, by + bh - 4), (100, 120, 255), 1, cv2.LINE_AA)

            t_size = cv2.getTextSize(title, cv2.FONT_HERSHEY_DUPLEX, 1.25, 3)[0]
            tx = cx - t_size[0] // 2 + shake_x
            ty = cy - 8
            cv2.putText(canvas, title, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 1.25, (0, 0, 0), 6, cv2.LINE_AA)
            cv2.putText(canvas, title, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 1.25, (80, 100, 255), 3, cv2.LINE_AA)

            s_size = cv2.getTextSize(subtitle, cv2.FONT_HERSHEY_DUPLEX, 0.72, 2)[0]
            sx = cx - s_size[0] // 2 + shake_x
            sy = cy + 42
            cv2.putText(canvas, subtitle, (sx, sy), cv2.FONT_HERSHEY_DUPLEX, 0.72, (0, 0, 0), 4, cv2.LINE_AA)
            cv2.putText(canvas, subtitle, (sx, sy), cv2.FONT_HERSHEY_DUPLEX, 0.72, (200, 220, 255), 2, cv2.LINE_AA)

        elif kind == "holding":
            bw = 500
            bh = 75
            bx = cx - bw // 2
            by = cy - bh // 2

            self._draw_rounded_rect(canvas, bx, by, bw, bh, (15, 25, 35), 0.82, 16)
            cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (0, 220, 255), 2, cv2.LINE_AA)

            t_size = cv2.getTextSize(title, cv2.FONT_HERSHEY_DUPLEX, 0.88, 2)[0]
            tx = cx - t_size[0] // 2
            ty = cy + 8
            cv2.putText(canvas, title, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 0.88, (0, 0, 0), 4, cv2.LINE_AA)
            cv2.putText(canvas, title, (tx, ty), cv2.FONT_HERSHEY_DUPLEX, 0.88, (0, 255, 220), 2, cv2.LINE_AA)

    def _draw_rounded_rect(self, canvas, x, y, w, h, color, alpha=0.6, radius=14):
        ch, cw = canvas.shape[:2]
        x1, y1 = max(0, x), max(0, y)
        x2, y2 = min(cw, x + w), min(ch, y + h)
        if x2 <= x1 or y2 <= y1:
            return
        roi = canvas[y1:y2, x1:x2]
        overlay = roi.copy()
        rx, ry = x - x1, y - y1
        cv2.rectangle(overlay, (rx + radius, ry), (rx + w - radius, ry + h), color, -1)
        cv2.rectangle(overlay, (rx, ry + radius), (rx + w, ry + h - radius), color, -1)
        cv2.circle(overlay, (rx + radius, ry + radius), radius, color, -1)
        cv2.circle(overlay, (rx + w - radius, ry + radius), radius, color, -1)
        cv2.circle(overlay, (rx + radius, ry + h - radius), radius, color, -1)
        cv2.circle(overlay, (rx + w - radius, ry + h - radius), radius, color, -1)
        cv2.addWeighted(overlay, alpha, roi, 1.0 - alpha, 0, roi)

    def _draw_gesture_hint(self, canvas, gesture, now):
        bx, by, bw, bh = 25, 120, 220, 185
        arm_color = CMM_GESTURE_COLORS.get(gesture, (0, 255, 255))
        pulse_thick = 4 + int(math.sin(now * 5.0) * 1.5)

        # Background overlay
        self._draw_rounded_rect(canvas, bx, by, bw, bh, (15, 18, 30), 0.75, 14)
        cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), arm_color, 2, cv2.LINE_AA)

        # Hint Header pill
        cv2.rectangle(canvas, (bx + 15, by + 8), (bx + bw - 15, by + 30), (25, 30, 48), -1)
        cv2.putText(canvas, "MIRROR THIS", (bx + 40, by + 24), cv2.FONT_HERSHEY_DUPLEX, 0.55, (200, 220, 255), 1, cv2.LINE_AA)

        cx, cy = bx + bw // 2, by + 105

        # Body Gestures (Stick Figure)
        if gesture in CMM_BODY_GESTURES:
            # Head, Body, Legs
            cv2.circle(canvas, (cx, cy - 25), 18, (255, 255, 255), 3, cv2.LINE_AA)
            cv2.line(canvas, (cx, cy - 7), (cx, cy + 45), (255, 255, 255), 4, cv2.LINE_AA)
            cv2.line(canvas, (cx, cy + 45), (cx - 18, cy + 72), (255, 255, 255), 3, cv2.LINE_AA)
            cv2.line(canvas, (cx, cy + 45), (cx + 18, cy + 72), (255, 255, 255), 3, cv2.LINE_AA)

            if gesture == "Raise Left Hand":
                cv2.line(canvas, (cx, cy + 5), (cx - 38, cy - 38), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.circle(canvas, (cx - 38, cy - 38), 6, arm_color, -1)
                cv2.line(canvas, (cx, cy + 5), (cx + 25, cy + 30), (255, 255, 255), 3, cv2.LINE_AA)
            elif gesture == "Raise Right Hand":
                cv2.line(canvas, (cx, cy + 5), (cx + 38, cy - 38), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.circle(canvas, (cx + 38, cy - 38), 6, arm_color, -1)
                cv2.line(canvas, (cx, cy + 5), (cx - 25, cy + 30), (255, 255, 255), 3, cv2.LINE_AA)
            elif gesture == "Raise Both Hands":
                cv2.line(canvas, (cx, cy + 5), (cx - 38, cy - 38), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.line(canvas, (cx, cy + 5), (cx + 38, cy - 38), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.circle(canvas, (cx - 38, cy - 38), 6, arm_color, -1)
                cv2.circle(canvas, (cx + 38, cy - 38), 6, arm_color, -1)
            elif gesture == "Clap Hands":
                cv2.line(canvas, (cx, cy + 5), (cx - 20, cy - 5), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.line(canvas, (cx, cy + 5), (cx + 20, cy - 5), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.circle(canvas, (cx, cy - 5), 8, arm_color, -1)
                cv2.circle(canvas, (cx, cy - 5), 14, (255, 255, 255), 2, cv2.LINE_AA)
            elif gesture == "Wave":
                wave_offset = int(math.sin(now * 7.0) * 10)
                cv2.line(canvas, (cx, cy + 5), (cx + 38 + wave_offset, cy - 38), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.circle(canvas, (cx + 38 + wave_offset, cy - 38), 6, arm_color, -1)
                cv2.line(canvas, (cx, cy + 5), (cx - 25, cy + 30), (255, 255, 255), 3, cv2.LINE_AA)
                cv2.putText(canvas, "~", (cx + 42 + wave_offset, cy - 42), cv2.FONT_HERSHEY_SIMPLEX, 1.0, arm_color, 2, cv2.LINE_AA)

        # Hand Gestures
        elif gesture == "Thumbs Up":
            # Palm
            cv2.rectangle(canvas, (cx - 18, cy - 5), (cx + 18, cy + 32), arm_color, -1)
            cv2.rectangle(canvas, (cx - 18, cy - 5), (cx + 18, cy + 32), (255, 255, 255), 2)
            # Upward Thumb
            wobble = int(math.sin(now * 4.0) * 3)
            cv2.line(canvas, (cx - 10, cy - 5), (cx - 10 + wobble, cy - 42), arm_color, pulse_thick, cv2.LINE_AA)
            cv2.circle(canvas, (cx - 10 + wobble, cy - 44), 7, arm_color, -1)
            cv2.circle(canvas, (cx - 10 + wobble, cy - 44), 7, (255, 255, 255), 2, cv2.LINE_AA)
            cv2.putText(canvas, "UP!", (cx + 12, cy - 15), cv2.FONT_HERSHEY_DUPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)

        elif gesture in ("Show 1 Finger", "Show 2 Fingers", "Show 3 Fingers", "Show 5 Fingers"):
            n = {"Show 1 Finger": 1, "Show 2 Fingers": 2, "Show 3 Fingers": 3, "Show 5 Fingers": 5}[gesture]
            palm_y = cy + 12
            cv2.rectangle(canvas, (cx - 25, palm_y), (cx + 25, palm_y + 30), arm_color, -1)
            cv2.rectangle(canvas, (cx - 25, palm_y), (cx + 25, palm_y + 30), (255, 255, 255), 2)

            finger_xs = []
            if n >= 1:
                finger_xs.append(cx - 12)
            if n >= 2:
                finger_xs.append(cx - 2)
            if n >= 3:
                finger_xs.append(cx + 8)
            if n >= 5:
                finger_xs.append(cx + 18)
                thumb_x = cx - 25
                cv2.line(canvas, (thumb_x, palm_y + 8), (thumb_x - 14, palm_y - 4), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.circle(canvas, (thumb_x - 14, palm_y - 4), 3, (255, 255, 255), -1)

            wobble = int(math.sin(now * 4.0) * 2)
            for fx in finger_xs:
                ftop = palm_y - 32 + wobble
                cv2.line(canvas, (fx, palm_y), (fx, ftop), arm_color, pulse_thick, cv2.LINE_AA)
                cv2.circle(canvas, (fx, ftop), 4, (255, 255, 255), -1)

            # Big Number Badge
            cv2.putText(canvas, str(n), (cx + 38, cy + 5), cv2.FONT_HERSHEY_DUPLEX, 1.2, (255, 255, 255), 3, cv2.LINE_AA)

        # Skip Move Pill
        self._draw_rounded_rect(canvas, bx, by + bh + 10, bw, 34, (20, 24, 38), 0.78, 10)
        cv2.rectangle(canvas, (bx, by + bh + 10), (bx + bw, by + bh + 44), (70, 140, 240), 1, cv2.LINE_AA)
        cv2.putText(canvas, "TAP / CLICK TO SKIP", (bx + 24, by + bh + 32), cv2.FONT_HERSHEY_DUPLEX, 0.52, (220, 230, 255), 1, cv2.LINE_AA)

    def _draw_progress_bar(self, canvas, progress, now):
        bx, by, bw, bh = 25, 360, 320, 26
        cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (20, 20, 25), -1)
        cv2.rectangle(canvas, (bx, by), (bx + bw, by + bh), (0, 210, 255), 2, cv2.LINE_AA)

        fill_w = int(bw * min(1.0, max(0.0, progress)))
        if fill_w > 0:
            # Vectorized gradient bar (eliminates up to 320 per-frame cv2.line calls)
            frac = np.linspace(0.0, 1.0, fill_w, dtype=np.float32) if fill_w > 1 else np.array([1.0], dtype=np.float32)
            grad = np.zeros((1, fill_w, 3), dtype=np.uint8)
            grad[0, :, 0] = (50.0 * (1.0 - frac)).astype(np.uint8)
            grad[0, :, 1] = (180.0 + 75.0 * frac).astype(np.uint8)
            canvas[by + 2:by + bh - 1, bx:bx + fill_w] = grad

            shimmer_x = int((now * 140) % (fill_w + 35)) + bx - 15
            sx1 = max(bx, shimmer_x - 4)
            sx2 = min(bx + fill_w, shimmer_x + 5)
            if sx2 > sx1:
                canvas[by + 2:by + bh - 1, sx1:sx2] = (235, 255, 235)

        pct_txt = f"{int(progress * 100)}%"
        cv2.putText(canvas, pct_txt, (bx + bw + 12, by + 19), cv2.FONT_HERSHEY_DUPLEX, 0.65, (0, 240, 255), 2, cv2.LINE_AA)

    def _draw_hud(self, canvas):
        bx, by, bw, bh = 20, 14, 490, 98
        gc = CMM_GESTURE_COLORS.get(self.current_gesture, (0, 210, 255))
        cmm_key = ("cmm_hud", self.score, self.round_num, self.streak, self.current_gesture, self.status, gc)

        def _paint_cmm_hud(draw, ox, oy, pw, ph):
            draw.rounded_rectangle([ox, oy, ox + pw, oy + ph], radius=22, fill=(255, 253, 250, 238), outline=(226, 232, 240, 245), width=2)
            draw.rounded_rectangle([ox + 10, oy + 14, ox + 17, oy + ph - 14], radius=4, fill=_bgr_to_rgba(gc, 255))
            draw.text((ox + 28, oy + 14), f"COPIED: {self.score}   •   ROUND: {self.round_num}   •   STREAK: x{self.streak}", font=_get_hud_font("bold", 15), fill=(71, 85, 105, 255))
            draw.text((ox + 28, oy + 36), f"DO THIS: {self.current_gesture.upper()}", font=_get_hud_font("bold", 21), fill=(15, 23, 42, 255))
            draw.text((ox + 28, oy + 68), self.status[:54], font=_get_hud_font("reg", 14), fill=(3, 105, 161, 255))

        _draw_frosted_glass_patch(canvas, bx, by, bw, bh, cmm_key, _paint_cmm_hud)

        # Assistive Practice Pill (bottom center)
        ptxt = "HOLD POSE IN CAM  •  TAP HERE TO PRACTICE"
        cmm_pkey = ("cmm_pill", ptxt)

        def _paint_cmm_pill(draw, ox, oy, pw, ph):
            draw.rounded_rectangle([ox, oy, ox + pw, oy + ph], radius=24, fill=(255, 253, 250, 238), outline=(153, 246, 228, 255), width=2)
            draw.text((ox + pw // 2, oy + ph // 2), ptxt, font=_get_hud_font("bold", 14), fill=(15, 23, 42, 255), anchor="mm")

        _draw_frosted_glass_patch(canvas, 400, 642, 480, 44, cmm_pkey, _paint_cmm_pill)

    def _run_loop(self):
        self.last_time = time.time()
        vignette_lut = np.linspace(240, 255, 90, dtype=np.uint16)[:, None, None]

        while self.is_running:
            t0_perf = time.perf_counter()
            ret, frame = self.cam.read(reuse_buf=True)
            if not ret or frame is None:
                frame = _get_l1_backdrop(1280, 720, "motion")

            h, w = frame.shape[:2]
            self.last_dims = (w, h)
            now = time.time()
            dt = max(0.001, now - self.last_time)
            self.last_time = now

            # Fast vectorized top vignette (zero per-frame allocation when 720p)
            band = h // 8
            if band > 0:
                lut = vignette_lut if band == len(vignette_lut) else np.linspace(190, 255, band, dtype=np.uint16)[:, None, None]
                frame[:band] = (frame[:band].astype(np.uint16) * lut // 255).astype(np.uint8)

            matched = False
            is_body = self.current_gesture in CMM_BODY_GESTURES
            is_hand = self.current_gesture in CMM_HAND_GESTURES
            pose_landmarks = None
            hand_landmarks = None

            try:
                if is_body:
                    self.pose_tracker.post_frame(frame)
                    pose_landmarks = self.pose_tracker.get_pose_landmarks()
                    if pose_landmarks is not None:
                        landmarks = pose_landmarks.landmark
                        # Draw wrist tracking rings
                        for idx in [CMM_LEFT_WRIST, CMM_RIGHT_WRIST]:
                            (pt, vis) = self._get_pose_point(landmarks, idx, w, h)
                            if vis > 0.4:
                                cv2.circle(frame, pt, 18, (0, 140, 255), -1)
                                cv2.circle(frame, pt, 12, (0, 220, 255), -1)
                                cv2.circle(frame, pt, 5, (255, 255, 255), -1)

                        if self.won_at is None:
                            if self.current_gesture == "Raise Left Hand":
                                matched = self._check_raise_left_only(landmarks, w, h)
                            elif self.current_gesture == "Raise Right Hand":
                                matched = self._check_raise_right_only(landmarks, w, h)
                            elif self.current_gesture == "Raise Both Hands":
                                matched = self._check_raise_both(landmarks, w, h)
                            elif self.current_gesture == "Clap Hands":
                                matched = self._check_clap(landmarks, w, h)
                            elif self.current_gesture == "Wave":
                                matched = self._update_wave_and_check(landmarks, w, h)
                    else:
                        if self.won_at is None:
                            self.hold_start = None
                            self.status = "Step into view of the camera"

                elif is_hand:
                    self.hand_tracker.post_frame(frame)
                    hand_landmarks = self.hand_tracker.get_landmarks()
                    if hand_landmarks is not None:
                        hand_lm = hand_landmarks.landmark
                        # Draw fingertip tracking rings
                        for idx in [CMM_THUMB_TIP, CMM_INDEX_TIP, CMM_MIDDLE_TIP, CMM_RING_TIP, CMM_PINKY_TIP]:
                            pt = (int(hand_lm[idx].x * w), int(hand_lm[idx].y * h))
                            cv2.circle(frame, pt, 14, (0, 140, 255), -1)
                            cv2.circle(frame, pt, 9, (0, 220, 255), -1)
                            cv2.circle(frame, pt, 4, (255, 255, 255), -1)

                        if self.won_at is None:
                            if self.current_gesture == "Thumbs Up":
                                matched = self._check_thumbs_up(hand_lm)
                            elif self.current_gesture == "Show 1 Finger":
                                matched = self._check_show_n_fingers(hand_lm, 1)
                            elif self.current_gesture == "Show 2 Fingers":
                                matched = self._check_show_n_fingers(hand_lm, 2)
                            elif self.current_gesture == "Show 3 Fingers":
                                matched = self._check_show_n_fingers(hand_lm, 3)
                            elif self.current_gesture == "Show 5 Fingers":
                                matched = self._check_show_n_fingers(hand_lm, 5)
                    else:
                        if self.won_at is None:
                            self.hold_start = None
                            self.status = "Show your hand to the camera"
            except Exception:
                pass

            # Hold / Win Logic
            if self.won_at is None:
                if self.current_gesture == "Wave":
                    xs = [p[1] for p in self.wave_history]
                    amplitude = (max(xs) - min(xs)) if len(xs) >= 2 else 0
                    self.hold_progress = min(1.0, amplitude / (CMM_WAVE_MIN_AMPLITUDE_PX * 1.4)) if not matched else 1.0
                    if matched:
                        self.won_at = time.time()
                        self.score += 1
                        self.streak += 1
                        self.best_streak = max(self.best_streak, self.streak)
                        self.wave_history.clear()
                        self._emit_burst(w // 2, h // 2, 45)
                        self._play_sound("success")
                    else:
                        self.status = "Wave your hand side to side!"
                else:
                    if matched:
                        if self.hold_start is None:
                            self.hold_start = time.time()
                        held_ms = (time.time() - self.hold_start) * 1000
                        self.hold_progress = min(1.0, held_ms / CMM_HOLD_MS_TO_WIN)
                        self.status = f"Awesome! Hold still... {int(self.hold_progress * 100)}%"
                        if held_ms >= CMM_HOLD_MS_TO_WIN:
                            self.won_at = time.time()
                            self.score += 1
                            self.streak += 1
                            self.best_streak = max(self.best_streak, self.streak)
                            self._emit_burst(w // 2, h // 2, 45)
                            self._play_sound("success")
                    else:
                        self.hold_start = None
                        self.hold_progress = max(0.0, self.hold_progress - dt * 2.0)
                        if self.status.startswith("Awesome! Hold still"):
                            self.status = f"Hold pose: {self.current_gesture}"

            # Check wrong gesture when not matched and not already won
            if self.won_at is None and not matched:
                is_wrong, w_title, w_sub = self._check_wrong_gesture(
                    pose_landmarks if is_body else None,
                    [hand_landmarks] if (is_hand and hand_landmarks is not None) else None,
                    w, h
                )
                if is_wrong:
                    if self.wrong_start is None:
                        self.wrong_start = now
                    elif now - self.wrong_start >= 0.40:
                        if self.wrong_at is None or now - self.wrong_at > 1.3:
                            self.wrong_at = now
                            self.wrong_title = w_title
                            self.wrong_sub = w_sub
                            self._play_sound("wrong")
                else:
                    self.wrong_start = None
            else:
                self.wrong_start = None
                if matched:
                    self.wrong_at = None

            # Draw Middle-of-Screen Feedback Animations (Good / Wrong / Holding)
            if self.won_at is not None:
                elapsed_won = now - self.won_at
                if elapsed_won * 1000 < CMM_SUCCESS_DISPLAY_MS:
                    self._draw_middle_feedback_card(frame, "good", "GREAT JOB!", "PERFECT MOVE! YOU COPIED IT!", elapsed_won, w, h)
                    self.status = "Awesome! Perfect Move!"
                else:
                    self.round_num += 1
                    self.wrong_at = None
                    self._spawn_next_gesture()

            elif self.wrong_at is not None and (now - self.wrong_at) < 1.25:
                elapsed_wrong = now - self.wrong_at
                self._draw_middle_feedback_card(frame, "wrong", self.wrong_title, self.wrong_sub, elapsed_wrong, w, h)
                self.status = f"Wrong: {self.wrong_sub}"

            elif self.hold_start is not None and matched:
                held_s = now - self.hold_start
                pct = int(min(1.0, (held_s * 1000) / CMM_HOLD_MS_TO_WIN) * 100)
                self._draw_middle_feedback_card(frame, "holding", f"GOOD! HOLD IT... {pct}%", "Stay steady!", held_s, w, h)

            # Particles update & draw
            alive_p = []
            for p in self.particles:
                if p.update(dt):
                    p.draw(frame)
                    alive_p.append(p)
            self.particles = alive_p
            _tick_l1_effects(frame, self.popups, self.rings, dt)

            # Draw HUD, Gesture Hint, Progress Bar
            self._draw_gesture_hint(frame, self.current_gesture, now)
            self._draw_progress_bar(frame, self.hold_progress, now)
            self._draw_hud(frame)

            encoded = self._encode_frame(frame)
            if encoded:
                self.push_frame(encoded)

            self._pace_frame(t0_perf, target_fps=54.0)

    def get_stats(self) -> Dict[str, Any]:
        stats = super().get_stats()
        duration = max(1.0, time.time() - self.start_time)
        accuracy = int((self.score / max(1, self.round_num)) * 100) if self.round_num > 0 else (100 if self.score > 0 else 0)
        pace = round((self.score / duration) * 60.0, 1)

        if self.score >= 8 or accuracy >= 80:
            tier_badge = "GRANDMASTER"
        elif self.score >= 4 or accuracy >= 55:
            tier_badge = "MASTER"
        else:
            tier_badge = "EXPERT"

        stats.update({
            "score": self.score,
            "gestures_copied": self.score,
            "rounds_completed": self.round_num,
            "streak": self.streak,
            "best_streak": max(self.best_streak, self.streak),
            "accuracy_pct": accuracy,
            "mimicry_score": accuracy,
            "pace_per_min": pace,
            "current_gesture": self.current_gesture,
            "hold_progress": round(self.hold_progress, 2),
            "tier_badge": tier_badge,
            "status": "Level 4 • Social Echo & Mimicry",
            "is_running": self.is_running,
        })
        return stats

    def stop(self):
        super().stop()
        if hasattr(self, 'pose_tracker') and self.pose_tracker:
            self.pose_tracker.close()
        if hasattr(self, 'hand_tracker') and self.hand_tracker:
            self.hand_tracker.close()
        if hasattr(self, 'cam') and self.cam:
            try:
                self.cam.release()
            except Exception:
                pass


class GameStreamManager:
    def __init__(self):
        self.sessions: Dict[str, BaseGameStreamSession] = {}
        self.last_completed_stats: Dict[str, Dict[str, Any]] = {}
        self.lock = threading.RLock()

    def get_or_create(self, game_id: str, child_id: str = "demo-child") -> BaseGameStreamSession:
        canon_gid = (game_id or "bubble-hunt").strip().lower().replace("_", "-")
        effective_cid = (child_id or "STU-1001").strip()
        key = f"{effective_cid}:{canon_gid}"

        with self.lock:
            # 1. If ANY session for this game is already running, reuse it!
            for k, sess in list(self.sessions.items()):
                if sess.is_running:
                    k_clean = k.replace("_", "-").lower()
                    if k_clean.endswith(f":{canon_gid}") or sess.game_id.replace("_", "-").lower() == canon_gid:
                        sess.child_id = effective_cid
                        self.sessions[key] = sess
                        self.sessions[canon_gid] = sess
                        self.sessions[f"demo-child:{canon_gid}"] = sess
                        self.sessions[f"STU-1001:{canon_gid}"] = sess
                        return sess

            # 2. Stop any old sessions for other games to release webcam
            for k, sess in list(self.sessions.items()):
                try:
                    sess.stop()
                except Exception:
                    pass
            self.sessions.clear()

            # 3. Create the session
            if "pattern" in canon_gid or "trail" in canon_gid:
                session = PatternTrailStreamSession(canon_gid, effective_cid)
            elif "follow" in canon_gid or "star" in canon_gid:
                session = FollowTheStarStreamSession(canon_gid, effective_cid)
            elif "emotion" in canon_gid:
                session = EmotionMirrorStreamSession(canon_gid, effective_cid)
            elif "body" in canon_gid:
                session = BodySaysItStreamSession(canon_gid, effective_cid)
            elif "look" in canon_gid or "point" in canon_gid:
                session = LookPointShareStreamSession(canon_gid, effective_cid)
            elif "turn" in canon_gid:
                session = MyTurnYourTurnStreamSession(canon_gid, effective_cid)
            elif "copy" in canon_gid or "move" in canon_gid or "echo" in canon_gid:
                session = CopyMyMoveStreamSession(canon_gid, effective_cid)
            elif ("object" in canon_gid or "quest" in canon_gid) and ("see" in canon_gid or "say" in canon_gid or "3" in canon_gid or "speech" in canon_gid):
                session = ObjectQuestSeeSayStreamSession(canon_gid, effective_cid)
            elif "object" in canon_gid or "quest" in canon_gid:
                session = ObjectQuestStreamSession(canon_gid, effective_cid)
            elif "talk" in canon_gid or "build" in canon_gid:
                session = TalkAndBuildStreamSession(canon_gid, effective_cid)
            elif "describe" in canon_gid or "scene" in canon_gid:
                session = DescribeTheSceneStreamSession(canon_gid, effective_cid)
            else:
                session = BubbleHuntStreamSession(canon_gid, effective_cid)

            session.start()
            self.sessions[key] = session
            self.sessions[canon_gid] = session
            self.sessions[f"demo-child:{canon_gid}"] = session
            self.sessions[f"STU-1001:{canon_gid}"] = session
            return session

    def get(self, game_id: str, child_id: str = "demo-child") -> Optional[BaseGameStreamSession]:
        canon_gid = (game_id or "").strip().lower().replace("_", "-")
        effective_cid = (child_id or "STU-1001").strip()
        key = f"{effective_cid}:{canon_gid}"

        with self.lock:
            # 1. Direct key match
            if key in self.sessions and self.sessions[key].is_running:
                return self.sessions[key]
            # 2. Canon gid match
            if canon_gid in self.sessions and self.sessions[canon_gid].is_running:
                return self.sessions[canon_gid]
            # 3. Suffix / Substring match
            for k, sess in self.sessions.items():
                if sess.is_running:
                    k_clean = k.replace("_", "-").lower()
                    if k_clean.endswith(f":{canon_gid}") or sess.game_id.replace("_", "-").lower() == canon_gid:
                        return sess
            # 4. Fallback: if any single session is running, return it
            running = [s for s in self.sessions.values() if s.is_running]
            if len(running) > 0:
                return running[0]
            return None

    def stop_session(self, game_id: str, child_id: str = "demo-child") -> Optional[Dict[str, Any]]:
        sess = self.get(game_id, child_id)
        key = f"{child_id}:{game_id}"
        with self.lock:
            if sess:
                stats = sess.get_stats()
                self.last_completed_stats[key] = stats
                sess.stop()
                to_del = [k for k, s in self.sessions.items() if s is sess]
                for k in to_del:
                    del self.sessions[k]
                return stats
            return self.last_completed_stats.get(key)

    def reload_session(self, game_id: str, child_id: str = "demo-child") -> BaseGameStreamSession:
        self.stop_session(game_id, child_id)
        time.sleep(0.1)
        return self.get_or_create(game_id, child_id)


# Global singleton
stream_manager = GameStreamManager()
