"""
Multithreaded Computer Vision, Audio Recognition, and Speech Synthesis Pipeline
Target Environment: Windows (Global Python)
Compatible with:
  - NumPy 2.x (zero deprecated 1.x type aliases)
  - OpenCV 5.x (clean import cv2)
  - MediaPipe 0.10.x
  - pyttsx3 2.99 (SAPI5 COM-isolated worker)
  - SpeechRecognition 3.17.x (Non-blocking background listener)
  - Pillow 12.x (High-fidelity HUD rendering)
"""

import os
import sys
import time
import queue
import threading
from typing import Optional, List, Tuple

# Strict version-safe imports
import numpy as np
import cv2
from PIL import Image, ImageDraw, ImageFont
import mediapipe as mp
import pyttsx3
import speech_recognition as sr

# ==============================================================================
# 1. TEXT-TO-SPEECH (TTS) WORKER THREAD (SAPI5 / COM ISOLATED)
# ==============================================================================
class TTSWorker(threading.Thread):
    """
    Dedicated worker thread for Windows SAPI5 voice synthesis.
    Prevents blocking the main vision thread and isolates COM event loops.
    """
    def __init__(self, tts_queue: queue.Queue, shutdown_event: threading.Event):
        super().__init__(name="TTS-Worker-Thread", daemon=True)
        self.tts_queue = tts_queue
        self.shutdown_event = shutdown_event
        self.engine = None
        self.is_speaking = False

    def run(self):
        # Initialize COM library for this specific thread on Windows
        try:
            import pythoncom
            pythoncom.CoInitialize()
        except ImportError:
            pass

        try:
            self.engine = pyttsx3.init('sapi5')
            # Configure voice properties
            self.engine.setProperty('rate', 175)
            self.engine.setProperty('volume', 0.9)
            voices = self.engine.getProperty('voices')
            if voices:
                self.engine.setProperty('voice', voices[0].id)
        except Exception as e:
            print(f"[TTS-ERROR] Failed to initialize SAPI5 engine: {e}")
            return

        while not self.shutdown_event.is_set():
            try:
                # Wait for text to speak with a short timeout to check shutdown flag
                text = self.tts_queue.get(timeout=0.1)
            except queue.Empty:
                continue

            if text is None:  # Sentinel value to exit
                break

            try:
                self.is_speaking = True
                self.engine.say(text)
                self.engine.runAndWait()
            except Exception as e:
                print(f"[TTS-ERROR] Speech output failed: {e}")
            finally:
                self.is_speaking = False
                self.tts_queue.task_done()

        try:
            self.engine.stop()
        except Exception:
            pass


# ==============================================================================
# 2. SPEECH RECOGNITION BACKGROUND HANDLER
# ==============================================================================
class SpeechInputManager:
    """
    Manages non-blocking audio capture and recognition.
    Safely handles PyAudio driver checks and Windows permissions.
    """
    def __init__(self, command_queue: queue.Queue):
        self.command_queue = command_queue
        self.recognizer = sr.Recognizer()
        self.recognizer.energy_threshold = 300
        self.recognizer.dynamic_energy_threshold = True
        self.stop_listening = None
        self.mic_available = False
        self.status_message = "Initializing Audio..."

    def start(self) -> bool:
        try:
            # Check for PyAudio and default microphone
            mic = sr.Microphone()
            with mic as source:
                self.recognizer.adjust_for_ambient_noise(source, duration=0.8)

            # Spawn background daemon listener
            self.stop_listening = self.recognizer.listen_in_background(
                mic, self._audio_callback, phrase_time_limit=4
            )
            self.mic_available = True
            self.status_message = "Listening (Online)"
            return True
        except (AttributeError, OSError, ImportError) as e:
            self.mic_available = False
            self.status_message = f"Mic Inactive: {e}"
            print(f"[SPEECH-WARN] Live microphone unavailable (PyAudio required): {e}")
            return False

    def _audio_callback(self, recognizer: sr.Recognizer, audio: sr.AudioData):
        try:
            # Perform speech-to-text
            recognized_text = recognizer.recognize_google(audio).strip().lower()
            if recognized_text:
                print(f"[VOICE-IN] Recognized: '{recognized_text}'")
                self.command_queue.put(recognized_text)
        except sr.UnknownValueError:
            pass  # Unintelligible audio
        except sr.RequestError as e:
            print(f"[SPEECH-WARN] Recognition service unavailable: {e}")

    def stop(self):
        if self.stop_listening:
            self.stop_listening(wait_for_stop=False)


# ==============================================================================
# 3. HUD RENDERING UTILITIES (PILLOW + NUMPY 2.X COMPLIANT)
# ==============================================================================
def draw_hud_overlay(
    bgr_frame: np.ndarray,
    fps: float,
    hands_detected: int,
    last_command: str,
    tts_active: bool,
    mic_status: str,
    info_banner: str
) -> np.ndarray:
    """
    Draws a modern anti-aliased HUD overlay using Pillow and NumPy 2.x safe slicing.
    """
    h, w, c = bgr_frame.shape

    # Fast conversion to Pillow RGB
    rgb_frame = cv2.cvtColor(bgr_frame, cv2.COLOR_BGR2RGB)
    pil_img = Image.fromarray(rgb_frame)
    draw = ImageDraw.Draw(pil_img, "RGBA")

    # Top Status Bar (Translucent glassmorphism effect)
    draw.rectangle([(0, 0), (w, 55)], fill=(15, 23, 42, 220))
    # Bottom Command Bar
    draw.rectangle([(0, h - 45), (w, h)], fill=(15, 23, 42, 220))

    # Fallback to default font or system fonts
    try:
        font_large = ImageFont.truetype("arial.ttf", 16)
        font_small = ImageFont.truetype("arial.ttf", 13)
        font_bold = ImageFont.truetype("arialbd.ttf", 14)
    except IOError:
        font_large = ImageFont.load_default()
        font_small = font_large
        font_bold = font_large

    # Status indicators
    draw.text((15, 16), f"FPS: {fps:04.1f}", fill=(56, 189, 248), font=font_bold)
    draw.text((120, 16), f"Hands: {hands_detected}", fill=(74, 222, 128), font=font_large)

    tts_color = (250, 204, 21) if tts_active else (148, 163, 184)
    tts_text = "TTS: Speaking" if tts_active else "TTS: Idle"
    draw.text((220, 16), tts_text, fill=tts_color, font=font_large)

    # Audio status
    mic_color = (74, 222, 128) if "Listening" in mic_status else (248, 113, 113)
    draw.text((360, 16), f"Mic: {mic_status}", fill=mic_color, font=font_small)

    # Right side: Version badges
    draw.text((w - 220, 16), "NumPy 2.x | OpenCV 5.x", fill=(203, 213, 225), font=font_small)

    # Bottom bar details
    command_str = f"Last Voice Command: '{last_command}'" if last_command else "Voice Commands: 'hello', 'snap', 'flip', 'clear', 'quit'"
    draw.text((15, h - 32), command_str, fill=(241, 245, 249), font=font_large)

    if info_banner:
        draw.text((w - 280, h - 32), info_banner, fill=(251, 191, 36), font=font_bold)

    # Convert back to contiguous BGR uint8 NumPy array
    output_rgb = np.asarray(pil_img, dtype=np.uint8)
    return cv2.cvtColor(output_rgb, cv2.COLOR_RGB2BGR)


# ==============================================================================
# 4. MAIN VISION AND MULTITHREADED ORCHESTRATION PIPELINE
# ==============================================================================
def main():
    print("=" * 60)
    print("Starting Multithreaded Vision & Voice Pipeline")
    print(f"NumPy Version  : {np.__version__}")
    print(f"OpenCV Version : {cv2.__version__}")
    print("=" * 60)

    # Thread-safe inter-thread communication queues
    tts_queue = queue.Queue()
    command_queue = queue.Queue()
    shutdown_event = threading.Event()

    # 1. Start TTS Worker
    tts_worker = TTSWorker(tts_queue, shutdown_event)
    tts_worker.start()
    tts_queue.put("System initialized. Vision and audio online.")

    # 2. Start Speech Recognition
    speech_mgr = SpeechInputManager(command_queue)
    speech_mgr.start()

    # 3. MediaPipe Hands setup
    mp_hands = mp.solutions.hands
    mp_drawing = mp.solutions.drawing_utils
    mp_drawing_styles = mp.solutions.drawing_styles

    # Initialize video capture using DirectShow for fast Windows initialization
    cap = cv2.VideoCapture(0, cv2.CAP_DSHOW)
    if not cap.isOpened():
        # Fallback to default backend if DirectShow index fails
        cap = cv2.VideoCapture(0)

    if not cap.isOpened():
        print("[ERROR] Could not open camera device. Exiting.")
        shutdown_event.set()
        tts_queue.put(None)
        return

    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)

    # Application state
    flip_horizontal = True
    last_command = ""
    info_banner = ""
    info_banner_timeout = 0.0
    frame_count = 0
    start_time = time.time()
    fps = 0.0

    window_name = "Unified CV & Voice Interface (NumPy 2.x & OpenCV 5.x)"
    cv2.namedWindow(window_name, cv2.WINDOW_NORMAL)

    with mp_hands.Hands(
        static_image_mode=False,
        max_num_hands=2,
        min_detection_confidence=0.6,
        min_tracking_confidence=0.5
    ) as hands:

        while not shutdown_event.is_set():
            ret, frame = cap.read()
            if not ret:
                print("[ERROR] Failed to read frame from camera.")
                break

            if flip_horizontal:
                frame = cv2.flip(frame, 1)

            h, w, _ = frame.shape

            # MediaPipe expects contiguous RGB array
            rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            # Explicit NumPy 2.x compatible contiguous array
            rgb_frame = np.ascontiguousarray(rgb_frame, dtype=np.uint8)
            rgb_frame.flags.writeable = False

            results = hands.process(rgb_frame)

            rgb_frame.flags.writeable = True
            hands_count = 0

            # Draw hand landmarks
            if results.multi_hand_landmarks:
                hands_count = len(results.multi_hand_landmarks)
                for hand_landmarks in results.multi_hand_landmarks:
                    mp_drawing.draw_landmarks(
                        frame,
                        hand_landmarks,
                        mp_hands.HAND_CONNECTIONS,
                        mp_drawing_styles.get_default_hand_landmarks_style(),
                        mp_drawing_styles.get_default_hand_connections_style()
                    )

            # Process non-blocking voice commands from queue
            while not command_queue.empty():
                try:
                    cmd = command_queue.get_nowait()
                    last_command = cmd

                    # Command parsing
                    if "hello" in cmd:
                        tts_queue.put("Hello! How can I assist you today?")
                        info_banner = "Greeted User"
                    elif "snap" in cmd or "photo" in cmd or "capture" in cmd:
                        filename = f"capture_{int(time.time())}.jpg"
                        cv2.imwrite(filename, frame)
                        tts_queue.put("Snapshot saved.")
                        info_banner = f"Saved: {filename}"
                    elif "flip" in cmd:
                        flip_horizontal = not flip_horizontal
                        tts_queue.put("Camera display flipped.")
                        info_banner = "Camera Flipped"
                    elif "clear" in cmd:
                        last_command = ""
                        info_banner = ""
                    elif "quit" in cmd or "exit" in cmd:
                        tts_queue.put("Shutting down system. Goodbye.")
                        shutdown_event.set()
                    else:
                        info_banner = f"Command: '{cmd}'"

                    info_banner_timeout = time.time() + 3.0
                    command_queue.task_done()
                except queue.Empty:
                    break

            # Clear expired banner
            if time.time() > info_banner_timeout:
                info_banner = ""

            # Calculate FPS
            frame_count += 1
            elapsed = time.time() - start_time
            if elapsed >= 1.0:
                fps = frame_count / elapsed
                frame_count = 0
                start_time = time.time()

            # Render HUD Overlay
            annotated_frame = draw_hud_overlay(
                bgr_frame=frame,
                fps=fps,
                hands_detected=hands_count,
                last_command=last_command,
                tts_active=tts_worker.is_speaking,
                mic_status=speech_mgr.status_message,
                info_banner=info_banner
            )

            cv2.imshow(window_name, annotated_frame)

            # Keyboard triggers
            key = cv2.waitKey(1) & 0xFF
            if key == ord('q') or key == 27:  # 'q' or ESC
                break
            elif key == ord('f'):
                flip_horizontal = not flip_horizontal
            elif key == ord('s'):
                tts_queue.put("Testing voice synthesis.")

    # Cleanup sequence
    print("\n[INFO] Commencing safe shutdown sequence...")
    shutdown_event.set()
    speech_mgr.stop()
    tts_queue.put(None)  # Exit sentinel for TTS
    cap.release()
    cv2.destroyAllWindows()
    tts_worker.join(timeout=2.0)
    print("[INFO] Shutdown complete. Resources released.")


if __name__ == "__main__":
    main()