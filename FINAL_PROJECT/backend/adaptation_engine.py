"""
Contextual Q-Learning Adaptation Engine (v2.0) — UCB1 + Safety-Bounded Policy

Combines tabular Q-Learning with Upper Confidence Bound (UCB1) exploration,
learning momentum states, attention-drift / distress safety guardrails, and
accurate Bellman TD action-credit assignment.

Safety constraints:
  - Rule-based baseline policy retains hard veto power
  - Shadow-mode calibration during early baseline sessions
  - Maximum single-step difficulty change: ±1
  - Distress & attention-drift triggers immediate safe step-down support
"""

import json
import math
from typing import Dict, List, Optional, Any


DIFFICULTIES = ["easy", "medium", "hard"]
INPUT_MODES = ["camera-hand", "camera-face", "camera-pose", "speech", "pointer", "keyboard", "choice-select"]

SKILL_BINS = ["low", "mid", "high"]  # 0-0.33, 0.33-0.66, 0.66-1.0

ACTIONS = [
    {"name": "easier", "diff_delta": -1, "desc": "Lower cognitive/motor load"},
    {"name": "same", "diff_delta": 0, "desc": "Maintain optimal flow zone"},
    {"name": "harder", "diff_delta": +1, "desc": "Advance challenge gradually"},
]

MIN_SESSIONS_BEFORE_ADAPT = 3
MAX_DIFFICULTY_JUMP = 1
SHADOW_MODE_SESSIONS = 6  # Faster transition once baseline trajectory is observed

ALPHA = 0.18     # Learning rate
GAMMA = 0.88     # Discount factor
UCB_C = 0.45     # Exploration constant for UCB1


def _bin_skill(estimate: float) -> str:
    if estimate < 0.33:
        return "low"
    elif estimate < 0.66:
        return "mid"
    return "high"


def _bin_momentum(momentum: float) -> str:
    if momentum >= 0.06:
        return "rising"
    elif momentum <= -0.07:
        return "dipping"
    return "steady"


def _infer_action_taken(prev_diff: Optional[str], current_diff: str, momentum: float) -> str:
    if prev_diff and prev_diff in DIFFICULTIES and current_diff in DIFFICULTIES:
        delta = DIFFICULTIES.index(current_diff) - DIFFICULTIES.index(prev_diff)
        if delta < 0:
            return "easier"
        if delta > 0:
            return "harder"
        return "same"
    if momentum >= 0.08:
        return "harder"
    if momentum <= -0.08:
        return "easier"
    return "same"


def _compute_reward(metrics: Dict, performance: float, difficulty: str, momentum: float = 0.0) -> float:
    """
    Compute clinical reinforcement reward balancing mastery, emotional comfort, and flow.
    """
    reward = (performance * 2.0) - 1.0  # -1..+1 baseline

    # Reward maintaining optimal flow challenge when child succeeds comfortably
    diff_bonus = {"easy": 0.05, "medium": 0.22, "hard": 0.42, "standard": 0.12}
    if performance >= 0.55:
        reward += diff_bonus.get(difficulty, 0.05)

    # Trajectory momentum reward
    reward += max(-0.25, min(0.25, momentum * 1.5))

    # Independence bonus & status weighting
    status = metrics.get("status", "completed")
    if status == "completed":
        reward += 0.30
        if (metrics.get("hints_used", 0) or 0) == 0 and performance >= 0.60:
            reward += 0.15
    elif status == "abandoned":
        reward -= 0.60

    # Boredom penalty: effortless perfection at Easy suggests advancing challenge
    if performance > 0.92 and difficulty == "easy":
        reward -= 0.18

    # Distress / overload penalties
    if performance < 0.25 and difficulty in ("medium", "hard"):
        reward -= 0.35
    if (metrics.get("premature_count", 0) or 0) >= 3 or (metrics.get("wrong_picks", 0) or 0) >= 3:
        reward -= 0.25

    return round(max(-2.0, min(2.0, reward)), 4)


class AdaptationEngine:
    """
    Safety-Constrained Contextual UCB Q-Learning Engine.

    State space: (skill_bin, difficulty, count_bin, momentum_bin)
    Exploration: UCB1 bonus balances exploitation of high-Q actions with testing
                 under-visited transitions without erratic random jumps.
    """

    def __init__(self, q_table: Optional[Dict] = None, action_counts: Optional[Dict] = None):
        self.q_table: Dict[str, Dict[str, float]] = q_table or {}
        self.action_counts: Dict[str, Dict[str, int]] = action_counts or {}
        self.total_updates = 0
        self.policy_version = "2.0.0"

    def _state_key(self, skill_bin: str, difficulty: str, session_count: int, momentum: float = 0.0) -> str:
        count_bin = "few" if session_count < 5 else ("some" if session_count < 15 else "many")
        mom_bin = _bin_momentum(momentum)
        return f"{skill_bin}|{difficulty}|{count_bin}|{mom_bin}"

    def _get_q_values(self, state: str) -> Dict[str, float]:
        if state not in self.q_table:
            self.q_table[state] = {a["name"]: 0.0 for a in ACTIONS}
        return self.q_table[state]

    def _get_action_counts(self, state: str) -> Dict[str, int]:
        if state not in self.action_counts:
            self.action_counts[state] = {a["name"]: 0 for a in ACTIONS}
        return self.action_counts[state]

    # ─── Rule-Based Safe Baseline ────────────────────────────────────

    def rule_based_decision(
        self,
        skill_estimate: float,
        current_difficulty: str,
        session_count: int,
        recent_performance: float,
        momentum: float = 0.0,
        distress_signal: bool = False,
    ) -> Dict[str, Any]:
        diff_idx = DIFFICULTIES.index(current_difficulty) if current_difficulty in DIFFICULTIES else 0

        if distress_signal or recent_performance < 0.28 or momentum <= -0.15:
            if diff_idx > 0:
                return {
                    "action": "easier",
                    "difficulty": DIFFICULTIES[diff_idx - 1],
                    "source": "safety-rule",
                    "reason": "Reducing cognitive load softly due to frustration/attention-drift indicators",
                    "distress_guard_triggered": True,
                }
            return {
                "action": "same",
                "difficulty": "easy",
                "source": "safety-rule",
                "reason": "Keeping comforting Easy pacing and enabling extra visual cues",
                "distress_guard_triggered": True,
            }

        if session_count < MIN_SESSIONS_BEFORE_ADAPT:
            return {
                "action": "same",
                "difficulty": current_difficulty,
                "source": "rule-based",
                "reason": f"Calibrating baseline skill rhythm ({session_count}/{MIN_SESSIONS_BEFORE_ADAPT} sessions)",
                "distress_guard_triggered": False,
            }

        if skill_estimate < 0.35 and recent_performance < 0.38 and diff_idx > 0:
            return {
                "action": "easier",
                "difficulty": DIFFICULTIES[diff_idx - 1],
                "source": "rule-based",
                "reason": "Stepping down one tier to rebuild confidence and steady accuracy",
                "distress_guard_triggered": False,
            }

        if (skill_estimate > 0.62 or momentum >= 0.12) and recent_performance > 0.72 and diff_idx < len(DIFFICULTIES) - 1:
            return {
                "action": "harder",
                "difficulty": DIFFICULTIES[diff_idx + 1],
                "source": "rule-based",
                "reason": "Advancing one tier — learner shows sustained accuracy and positive momentum",
                "distress_guard_triggered": False,
            }

        return {
            "action": "same",
            "difficulty": current_difficulty,
            "source": "rule-based",
            "reason": "Learner is in the optimal Zone of Proximal Development",
            "distress_guard_triggered": False,
        }

    # ─── UCB1 Contextual Q-Learning Selection ────────────────────────

    def q_learning_decision(
        self,
        skill_estimate: float,
        current_difficulty: str,
        session_count: int,
        momentum: float = 0.0,
    ) -> Dict[str, Any]:
        skill_bin = _bin_skill(skill_estimate)
        state = self._state_key(skill_bin, current_difficulty, session_count, momentum)
        q_values = self._get_q_values(state)
        counts = self._get_action_counts(state)
        total_state_visits = sum(counts.values()) + 1

        ucb_scores: Dict[str, float] = {}
        for act in ACTIONS:
            aname = act["name"]
            q_val = q_values.get(aname, 0.0)
            n_sa = counts.get(aname, 0) + 1
            ucb_bonus = UCB_C * math.sqrt(math.log(total_state_visits + 1.0) / n_sa)
            ucb_scores[aname] = round(q_val + ucb_bonus, 4)

        action_name = max(ucb_scores, key=ucb_scores.get)
        diff_idx = DIFFICULTIES.index(current_difficulty) if current_difficulty in DIFFICULTIES else 0
        act_obj = next(a for a in ACTIONS if a["name"] == action_name)
        new_idx = max(0, min(len(DIFFICULTIES) - 1, diff_idx + act_obj["diff_delta"]))
        new_difficulty = DIFFICULTIES[new_idx]

        return {
            "action": action_name,
            "difficulty": new_difficulty,
            "source": "learned-policy",
            "state": state,
            "q_values": dict(q_values),
            "ucb_scores": ucb_scores,
            "policy_version": self.policy_version,
            "visit_count": self.total_updates,
            "reason": f"UCB1 Q-Policy selected '{action_name}' ({act_obj['desc']}) for state {state}",
        }

    def update_q_table(self, state: str, action: str, reward: float, next_state: str) -> float:
        q_values = self._get_q_values(state)
        next_q_values = self._get_q_values(next_state)
        counts = self._get_action_counts(state)

        old_q = q_values.get(action, 0.0)
        max_next_q = max(next_q_values.values()) if next_q_values else 0.0

        td_error = reward + GAMMA * max_next_q - old_q
        n_sa = counts.get(action, 0) + 1
        adaptive_alpha = max(ALPHA, 1.0 / (n_sa + 2.0))
        q_values[action] = round(old_q + adaptive_alpha * td_error, 6)
        counts[action] = n_sa
        self.total_updates += 1
        return td_error

    # ─── Unified Safe Entry Point ────────────────────────────────────

    def decide(
        self,
        skill_estimate: float,
        current_difficulty: str,
        session_count: int,
        recent_performance: float = 0.5,
        momentum: float = 0.0,
        distress_signal: bool = False,
        attention_status: str = "engaged",
    ) -> Dict[str, Any]:
        is_distressed = distress_signal or attention_status == "re_engage_needed" or recent_performance < 0.25

        rule_decision = self.rule_based_decision(
            skill_estimate=skill_estimate,
            current_difficulty=current_difficulty,
            session_count=session_count,
            recent_performance=recent_performance,
            momentum=momentum,
            distress_signal=is_distressed,
        )

        # Hard safety guard overrides immediately if distress or insufficient history
        if is_distressed or session_count < MIN_SESSIONS_BEFORE_ADAPT:
            return {**rule_decision, "status": "applied"}

        q_decision = self.q_learning_decision(skill_estimate, current_difficulty, session_count, momentum)

        if session_count < SHADOW_MODE_SESSIONS:
            return {
                **rule_decision,
                "status": "applied",
                "shadow_decision": q_decision,
                "shadow_note": f"UCB Q-Learning calibrating in shadow mode ({session_count}/{SHADOW_MODE_SESSIONS})",
            }

        # Safety constraints on learned policy
        diff_idx = DIFFICULTIES.index(current_difficulty) if current_difficulty in DIFFICULTIES else 0
        q_diff_idx = DIFFICULTIES.index(q_decision["difficulty"]) if q_decision["difficulty"] in DIFFICULTIES else diff_idx

        if abs(q_diff_idx - diff_idx) > MAX_DIFFICULTY_JUMP:
            return {
                **rule_decision,
                "status": "applied",
                "vetoed_decision": q_decision,
                "veto_reason": "Policy exceeded maximum ±1 difficulty transition constraint",
            }

        if q_decision["action"] == "harder" and (recent_performance < 0.40 or attention_status == "mild_drift"):
            return {
                **rule_decision,
                "status": "applied",
                "vetoed_decision": q_decision,
                "veto_reason": "Prevented upward difficulty jump during low accuracy or mild attention drift",
            }

        return {**q_decision, "status": "applied", "distress_guard_triggered": False}

    def record_outcome(
        self,
        skill_estimate: float,
        difficulty_used: str,
        session_count: int,
        metrics: Dict,
        performance: float,
        next_skill_estimate: float,
        action_taken: Optional[str] = None,
        previous_difficulty: Optional[str] = None,
        momentum: float = 0.0,
    ) -> Dict[str, Any]:
        skill_bin = _bin_skill(skill_estimate)
        next_skill_bin = _bin_skill(next_skill_estimate)

        state = self._state_key(skill_bin, difficulty_used, session_count, momentum)
        next_state = self._state_key(next_skill_bin, difficulty_used, session_count + 1, momentum)

        reward = _compute_reward(metrics, performance, difficulty_used, momentum=momentum)
        resolved_action = action_taken if action_taken in ("easier", "same", "harder") else _infer_action_taken(
            previous_difficulty, difficulty_used, momentum
        )

        td_error = self.update_q_table(state, resolved_action, reward, next_state)
        return {
            "state": state,
            "action": resolved_action,
            "reward": reward,
            "next_state": next_state,
            "td_error": round(td_error, 6),
            "total_updates": self.total_updates,
            "policy_version": self.policy_version,
        }

    def to_json(self) -> str:
        return json.dumps({
            "q_table": self.q_table,
            "action_counts": self.action_counts,
            "total_updates": self.total_updates,
            "policy_version": self.policy_version,
        })

    @classmethod
    def from_json(cls, data: str) -> "AdaptationEngine":
        parsed = json.loads(data)
        engine = cls(
            q_table=parsed.get("q_table", {}),
            action_counts=parsed.get("action_counts", {}),
        )
        engine.total_updates = parsed.get("total_updates", 0)
        engine.policy_version = parsed.get("policy_version", "2.0.0")
        return engine
