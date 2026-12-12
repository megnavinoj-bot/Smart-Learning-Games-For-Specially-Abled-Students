"""
Student Model — Multi-Signal Skill Estimation, Momentum & Attention Drift Tracking
Computes per-skill estimates from multimodal CV/speech/behavioral session telemetry.
"""

import json
import math
from typing import Dict, List, Optional, Any
from datetime import datetime


# ─── Skill Definitions ───────────────────────────────────────────────

SKILLS = {
    "attention": {
        "label": "Attention & Focus",
        "level": 1,
        "games": ["bubble-hunt", "follow-the-star", "pattern-trail", "object-quest"],
    },
    "motor": {
        "label": "Motor Control",
        "level": 1,
        "games": ["bubble-hunt", "pattern-trail", "copy-my-move"],
    },
    "emotion-recognition": {
        "label": "Emotion Recognition",
        "level": 2,
        "games": ["emotion-mirror", "body-says-it"],
    },
    "visual-processing": {
        "label": "Visual Processing",
        "level": 2,
        "games": ["object-quest", "emotion-mirror", "pattern-trail"],
    },
    "expressive-language": {
        "label": "Expressive Language",
        "level": 3,
        "games": ["talk-and-build", "describe-the-scene", "object-quest-see-say"],
    },
    "receptive-language": {
        "label": "Receptive Language",
        "level": 3,
        "games": ["talk-and-build", "object-quest-see-say", "describe-the-scene"],
    },
    "joint-attention": {
        "label": "Joint Attention",
        "level": 4,
        "games": ["look-point-share", "my-turn-your-turn"],
    },
    "turn-taking": {
        "label": "Turn Taking",
        "level": 4,
        "games": ["my-turn-your-turn", "talk-and-build"],
    },
    "imitation": {
        "label": "Imitation",
        "level": 4,
        "games": ["copy-my-move", "emotion-mirror"],
    },
    "social-reasoning": {
        "label": "Social Reasoning",
        "level": 5,
        "games": ["school-day-simulator", "community-travel-simulator", "shopping-adventure"],
    },
    "daily-living": {
        "label": "Daily Living Skills",
        "level": 5,
        "games": ["school-day-simulator", "community-travel-simulator", "shopping-adventure"],
    },
}

# Realistic per-session target counts for normalization when raw score is used
GAME_SCORE_TARGETS = {
    "bubble-hunt": 10.0,
    "follow-the-star": 8.0,
    "pattern-trail": 5.0,
    "emotion-mirror": 4.0,
    "body-says-it": 6.0,
    "object-quest": 5.0,
    "talk-and-build": 6.0,
    "describe-the-scene": 5.0,
    "object-quest-see-say": 6.0,
    "look-point-share": 8.0,
    "my-turn-your-turn": 8.0,
    "copy-my-move": 8.0,
    "school-day-simulator": 100.0,
    "community-travel-simulator": 100.0,
    "shopping-adventure": 100.0,
}

# Progress labels — describe practice history, NOT diagnostic ability
PROGRESS_LABELS = [
    (0.0, 0.2, "Just started"),
    (0.2, 0.4, "Exploring"),
    (0.4, 0.6, "Practising"),
    (0.6, 0.8, "Growing"),
    (0.8, 1.01, "Confident"),
]


class StudentModel:
    """
    Maintains per-skill estimates, confidence, learning momentum, and attention drift
    telemetry for a single child across all 15 adaptive games.
    """

    def __init__(self, initial_data: Optional[Dict] = None):
        if initial_data:
            self.skills = {}
            for skill_id, meta in SKILLS.items():
                existing = initial_data.get(skill_id, {})
                self.skills[skill_id] = {
                    "estimate": float(existing.get("estimate", 0.0)),
                    "confidence": float(existing.get("confidence", 0.0)),
                    "session_count": int(existing.get("session_count", 0)),
                    "last_updated": existing.get("last_updated"),
                    "label": existing.get("label", meta["label"]),
                    "level": existing.get("level", meta["level"]),
                    "momentum": float(existing.get("momentum", 0.0)),
                    "trend": existing.get("trend", "steady"),
                    "history": list(existing.get("history", []))[-6:],
                    "distress_count": int(existing.get("distress_count", 0)),
                    "last_reaction_time_s": existing.get("last_reaction_time_s"),
                }
        else:
            self.skills = {}
            for skill_id, meta in SKILLS.items():
                self.skills[skill_id] = {
                    "estimate": 0.0,
                    "confidence": 0.0,
                    "session_count": 0,
                    "last_updated": None,
                    "label": meta["label"],
                    "level": meta["level"],
                    "momentum": 0.0,
                    "trend": "steady",
                    "history": [],
                    "distress_count": 0,
                    "last_reaction_time_s": None,
                }

    def update_from_session(self, game_id: str, metrics: Dict, difficulty: str = "easy") -> Dict[str, float]:
        """
        Update skill estimates, learning velocity, and engagement signals after a session.
        Returns dict of {skill_id: new_estimate} for changed skills.
        """
        changes: Dict[str, float] = {}
        affected_skills = [
            skill_id for skill_id, meta in SKILLS.items()
            if game_id in meta["games"]
        ]
        if not affected_skills:
            return changes

        performance = self._compute_performance(game_id, metrics, difficulty)
        distress_detected = self._is_distress_signal(metrics, performance)
        rt = metrics.get("reaction_time_s") or metrics.get("avg_response_time")

        for skill_id in affected_skills:
            skill = self.skills[skill_id]
            old_estimate = skill["estimate"]
            n = skill["session_count"] + 1

            # Responsive EMA: early sessions adapt quickly, long-term retains 0.22 responsiveness
            alpha = max(0.22, min(0.60, 1.0 / n))
            diff_mult = {"easy": 0.88, "medium": 1.0, "hard": 1.15, "standard": 1.0}.get(difficulty, 1.0)
            target_val = min(1.0, performance * diff_mult)

            new_estimate = old_estimate + alpha * (target_val - old_estimate)
            new_estimate = max(0.0, min(1.0, new_estimate))

            momentum = round(performance - old_estimate, 4) if skill["session_count"] > 0 else 0.0
            if momentum >= 0.06 or (n == 1 and performance >= 0.72):
                trend = "improving"
            elif momentum <= -0.09 or performance < 0.35 or distress_detected:
                trend = "needs_support"
            else:
                trend = "steady"

            history = list(skill.get("history", []))
            history.append(round(performance, 3))
            history = history[-6:]

            new_confidence = min(1.0, 0.20 + n * 0.14)

            skill["estimate"] = round(new_estimate, 4)
            skill["confidence"] = round(new_confidence, 4)
            skill["session_count"] = n
            skill["last_updated"] = datetime.utcnow().isoformat()
            skill["momentum"] = momentum
            skill["trend"] = trend
            skill["history"] = history
            if distress_detected:
                skill["distress_count"] = skill.get("distress_count", 0) + 1
            if isinstance(rt, (int, float)) and rt > 0:
                skill["last_reaction_time_s"] = round(float(rt), 2)

            changes[skill_id] = skill["estimate"]

        return changes

    def _is_distress_signal(self, metrics: Dict, performance: float) -> bool:
        """Identify subtle distress, sensory overwhelm, or impulse overload indicators."""
        if metrics.get("status") == "abandoned":
            return True
        if performance < 0.28:
            return True
        if (metrics.get("premature_count", 0) or 0) >= 3:
            return True
        if (metrics.get("wrong_picks", 0) or 0) >= 3:
            return True
        return False

    def _compute_performance(self, game_id: str, metrics: Dict, difficulty: str) -> float:
        """
        Compute a calibrated 0..1 performance composite using accuracy, stability/smoothness,
        task score, response latency, and independence cues.
        """
        components: List[Tuple[float, float]] = []  # (value_0_to_1, weight)

        # 1. Accuracy / quality metrics emitted across Levels 1-5
        acc_val = None
        for key in (
            "accuracy_pct", "accuracy", "mimicry_score", "receptive_accuracy",
            "naming_accuracy", "joint_attention_score", "sentence_completeness", "social_score"
        ):
            v = metrics.get(key)
            if isinstance(v, (int, float)):
                acc_val = min(1.0, max(0.0, float(v) / 100.0))
                break
        if acc_val is not None:
            components.append((acc_val, 0.45))

        # 2. Motor stability / stroke smoothness indicators (Levels 1 & 4)
        stab_val = None
        for key in ("stability_pct", "smoothness_pct", "vocabulary_richness", "concept_coverage_pct"):
            v = metrics.get(key)
            if isinstance(v, (int, float)):
                stab_val = min(1.0, max(0.0, float(v) / 100.0))
                break
        if stab_val is not None:
            components.append((stab_val, 0.25))

        # 3. Game-specific normalized score
        raw_score = None
        for key in (
            "score", "bubbles_popped", "stars_caught", "patterns_completed",
            "emotions_matched", "emotions_identified", "objects_identified",
            "words_spoken", "descriptions_given", "objects_named",
            "animals_found", "turns_completed", "gestures_copied", "tasks_completed"
        ):
            v = metrics.get(key)
            if isinstance(v, (int, float)):
                raw_score = float(v)
                break
        if raw_score is not None:
            target = GAME_SCORE_TARGETS.get(game_id, 10.0)
            norm_score = min(1.0, max(0.0, raw_score / max(1.0, target)))
            components.append((norm_score, 0.30))

        # 4. Completion percentage fallback
        if not components and isinstance(metrics.get("completion_pct"), (int, float)):
            components.append((min(1.0, max(0.0, float(metrics["completion_pct"]) / 100.0)), 1.0))

        if components:
            total_w = sum(w for _, w in components)
            score = sum(v * (w / total_w) for v, w in components)
        else:
            score = 0.55

        # Fluency / Latency adjustment
        rt = metrics.get("reaction_time_s") or metrics.get("avg_response_time")
        if isinstance(rt, (int, float)) and rt > 0:
            if rt <= 2.2:
                score = min(1.0, score + 0.04)
            elif rt >= 7.5:
                score = max(0.1, score - 0.06)

        # Independence bonus vs excessive wrong-picks / premature taps
        if (metrics.get("hints_used", 0) or 0) == 0 and score > 0.35:
            score = min(1.0, score + 0.04)
        wrong_pen = ((metrics.get("wrong_picks", 0) or 0) + (metrics.get("premature_count", 0) or 0)) * 0.03
        if wrong_pen > 0:
            score = max(0.1, score - min(0.18, wrong_pen))

        return round(min(1.0, max(0.0, score)), 4)

    def detect_attention_drift(self) -> Dict[str, Any]:
        """
        Evaluate cross-skill recent trajectory and impulse/distress indicators
        to detect when the learner may be losing focus or experiencing fatigue.
        """
        active = [s for s in self.skills.values() if s.get("session_count", 0) > 0]
        if not active:
            return {
                "status": "engaged",
                "signal_reason": "Building baseline engagement telemetry.",
                "recommended_action": "Continue cheerful warm-up pacing with Nutmeg cues.",
                "drift_score": 0.0,
            }

        needing_support = [s for s in active if s.get("trend") == "needs_support"]
        improving = [s for s in active if s.get("trend") == "improving"]
        avg_momentum = sum(s.get("momentum", 0.0) for s in active) / len(active)
        total_distress = sum(s.get("distress_count", 0) for s in active)

        if len(needing_support) >= 2 or avg_momentum <= -0.10 or total_distress >= 3:
            return {
                "status": "re_engage_needed",
                "signal_reason": "Noticeable drop in recent performance momentum or elevated distress indicators.",
                "recommended_action": "Offer a Sensory Break, step down difficulty to Easy, or switch to a high-interest visual game.",
                "drift_score": 0.82,
            }
        elif len(needing_support) == 1 or avg_momentum < -0.04:
            return {
                "status": "mild_drift",
                "signal_reason": f"Slight dip noticed in {needing_support[0]['label'] if needing_support else 'recent pacing'}.",
                "recommended_action": "Reinforce prompts with visual countdowns and celebratory audio chimes.",
                "drift_score": 0.45,
            }
        elif improving:
            return {
                "status": "engaged",
                "signal_reason": f"Strong upward momentum across {len(improving)} active skill domains.",
                "recommended_action": "Maintain steady challenge cadence or gently advance prompt fading.",
                "drift_score": 0.08,
            }

        return {
            "status": "engaged",
            "signal_reason": "Consistent engagement and regulated response rhythm.",
            "recommended_action": "Keep current supportive difficulty cadence.",
            "drift_score": 0.15,
        }

    def get_progress_label(self, skill_id: str) -> str:
        """Get a human-friendly practice label for a skill."""
        if skill_id not in self.skills:
            return "Not started"
        estimate = self.skills[skill_id]["estimate"]
        for low, high, label in PROGRESS_LABELS:
            if low <= estimate < high:
                return label
        return "Confident"

    def get_level_readiness(self, level: int) -> Dict:
        """Assess readiness for a given level based on prerequisite level skills."""
        prev_skills = {
            sid: s for sid, s in self.skills.items()
            if SKILLS.get(sid, {}).get("level", 0) == level - 1
        }
        if not prev_skills:
            return {"ready": level <= 1, "score": 0.0, "confidence": 0.0, "skills": []}

        avg_estimate = sum(s["estimate"] for s in prev_skills.values()) / len(prev_skills)
        avg_confidence = sum(s["confidence"] for s in prev_skills.values()) / len(prev_skills)
        ready = avg_estimate >= 0.30 and avg_confidence >= 0.15

        skill_details = [
            {
                "id": sid,
                "label": s.get("label", sid),
                "estimate": s["estimate"],
                "momentum": s.get("momentum", 0.0),
                "trend": s.get("trend", "steady"),
                "progress": self.get_progress_label(sid),
            }
            for sid, s in prev_skills.items()
        ]
        return {
            "ready": ready or level <= 1,
            "score": round(avg_estimate, 3),
            "confidence": round(avg_confidence, 3),
            "skills": skill_details,
        }

    def get_snapshot(self) -> Dict:
        """Return the full model with momentum & attention telemetry."""
        drift = self.detect_attention_drift()
        return {
            "skills": self.skills,
            "attention_status": drift,
            "summary": {
                skill_id: {
                    "estimate": s["estimate"],
                    "confidence": s.get("confidence", 0.0),
                    "label": self.get_progress_label(skill_id),
                    "sessions": s["session_count"],
                    "momentum": s.get("momentum", 0.0),
                    "trend": s.get("trend", "steady"),
                    "history": s.get("history", []),
                }
                for skill_id, s in self.skills.items()
            },
        }

    def to_json(self) -> str:
        return json.dumps(self.skills)

    @classmethod
    def from_json(cls, data: str) -> "StudentModel":
        return cls(initial_data=json.loads(data))
