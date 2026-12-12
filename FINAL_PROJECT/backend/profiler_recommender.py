"""
Multi-Source Behavioral Profiler, Contextual Bandit Teacher Recommender &
Personalized Parent Home-Transfer Coach — AI Engine v2.0

Synthesizes 6 distinct telemetry & clinical sources into a real-time 6-domain profile:
1. Normalized multimodal game metrics (accuracy, CV stability/smoothness, response time)
2. Recency-weighted temporal progression & trajectory momentum
3. Attention drift & distress/frustration indicators
4. Teacher structured classroom observations (1-5 scales + notes)
5. Parent home observations (transitions, speech attempts, sensory sensitivity)
6. Parent game reviews (enjoyment, frustration, assistance needed)

Dual-Audience Recommendation Pipeline:
- Teacher Queue (`ai_recommendations`): Multi-factor Contextual UCB Bandit ranks all 15
  games using domain skill gaps, level readiness, IEP/interest alignment, sensory safety,
  and anti-repetition novelty. Awaits educator approval/customization before quest unlock.
- Parent Coach (`parent_recommendations` + `notifications`): Automatically generates & syncs
  practical, empathetic home transfer activities, sensory co-regulation cues, and teacher-
  approved home practice updates whenever sessions complete or observations update.
"""

import json
import math
import sqlite3
import uuid
from datetime import datetime
from typing import Dict, List, Optional, Tuple, Any

from db_schema import DB_PATH, get_db_connection
from student_model import GAME_SCORE_TARGETS


# All 15 Games mapped to Primary & Secondary Domains + Sensory/Interest Metadata
GAME_DOMAIN_MAP = {
    # Level 1
    "bubble-hunt": {
        "domain": "motor_skills",
        "sec_domain": "attention_focus",
        "level": 1,
        "name": "Bubble Hunt",
        "icon": "🫧",
        "sensory_load": "low",
        "keywords": ["bubble", "hand", "pinch", "motor", "focus", "space", "drawing", "visual"],
    },
    "follow-the-star": {
        "domain": "attention_focus",
        "sec_domain": "motor_skills",
        "level": 1,
        "name": "Follow the Star",
        "icon": "⭐",
        "sensory_load": "low",
        "keywords": ["star", "space", "gaze", "head", "attention", "visual", "tracking"],
    },
    "pattern-trail": {
        "domain": "motor_skills",
        "sec_domain": "attention_focus",
        "level": 1,
        "name": "Pattern Trail",
        "icon": "✏️",
        "sensory_load": "low",
        "keywords": ["trace", "drawing", "art", "letter", "number", "fine motor", "precision"],
    },
    # Level 2
    "emotion-mirror": {
        "domain": "emotion_recognition",
        "sec_domain": "attention_focus",
        "level": 2,
        "name": "Emotion Mirror",
        "icon": "🪞",
        "sensory_load": "moderate",
        "keywords": ["emotion", "face", "smile", "feeling", "empathy", "mirror", "expression"],
    },
    "body-says-it": {
        "domain": "emotion_recognition",
        "sec_domain": "social_interaction",
        "level": 2,
        "name": "Body Says It",
        "icon": "🧍",
        "sensory_load": "low",
        "keywords": ["posture", "body", "emotion", "social", "cue", "calm", "feelings"],
    },
    "object-quest": {
        "domain": "attention_focus",
        "sec_domain": "communication_language",
        "level": 2,
        "name": "Object Quest",
        "icon": "🔍",
        "sensory_load": "moderate",
        "keywords": ["object", "toy", "find", "scan", "identify", "curiosity", "exploration"],
    },
    # Level 3
    "talk-and-build": {
        "domain": "communication_language",
        "sec_domain": "attention_focus",
        "level": 3,
        "name": "Talk & Build",
        "icon": "🐿️",
        "sensory_load": "low",
        "keywords": ["talk", "speech", "word", "sentence", "story", "animal", "squirrel", "communication"],
    },
    "describe-the-scene": {
        "domain": "communication_language",
        "sec_domain": "social_interaction",
        "level": 3,
        "name": "Describe the Scene",
        "icon": "🎬",
        "sensory_load": "low",
        "keywords": ["story", "scene", "describe", "speak", "sentence", "animal", "expressive"],
    },
    "object-quest-see-say": {
        "domain": "communication_language",
        "sec_domain": "attention_focus",
        "level": 3,
        "name": "Object Quest: See & Say",
        "icon": "🗣️",
        "sensory_load": "low",
        "keywords": ["vocabulary", "say", "speech", "naming", "food", "fruit", "everyday"],
    },
    # Level 4
    "look-point-share": {
        "domain": "social_interaction",
        "sec_domain": "attention_focus",
        "level": 4,
        "name": "Look–Point–Share",
        "icon": "👆",
        "sensory_load": "low",
        "keywords": ["animal", "dog", "cat", "rabbit", "pig", "point", "joint attention", "share"],
    },
    "my-turn-your-turn": {
        "domain": "social_interaction",
        "sec_domain": "attention_focus",
        "level": 4,
        "name": "My Turn / Your Turn",
        "icon": "🔄",
        "sensory_load": "moderate",
        "keywords": ["turn", "wait", "waiting", "impulse", "reciprocal", "traffic", "share"],
    },
    "copy-my-move": {
        "domain": "social_interaction",
        "sec_domain": "motor_skills",
        "level": 4,
        "name": "Copy My Move",
        "icon": "🤹",
        "sensory_load": "moderate",
        "keywords": ["imitation", "move", "wave", "clap", "gesture", "social", "motor"],
    },
    # Level 5
    "school-day-simulator": {
        "domain": "daily_living",
        "sec_domain": "social_interaction",
        "level": 5,
        "name": "School Day Simulator",
        "icon": "🏫",
        "sensory_load": "moderate",
        "keywords": ["school", "class", "friend", "teacher", "routine", "classroom", "transition"],
    },
    "community-travel-simulator": {
        "domain": "daily_living",
        "sec_domain": "social_interaction",
        "level": 5,
        "name": "Community Travel Simulator",
        "icon": "🚌",
        "sensory_load": "moderate",
        "keywords": ["bus", "train", "travel", "car", "community", "transit", "safety"],
    },
    "shopping-adventure": {
        "domain": "daily_living",
        "sec_domain": "communication_language",
        "level": 5,
        "name": "Shopping Adventure",
        "icon": "🛒",
        "sensory_load": "moderate",
        "keywords": ["shop", "store", "food", "market", "grocery", "fruit", "checkout", "independent"],
    },
}

DOMAIN_TITLES = {
    "motor_skills": "Motor Skills & Coordination",
    "attention_focus": "Attention & Focus",
    "emotion_recognition": "Emotion Recognition & Expression",
    "communication_language": "Communication & Language",
    "social_interaction": "Social Interaction & Reciprocity",
    "daily_living": "Daily Living & Functional Routines",
}

HOME_PLAYBOOKS = {
    "motor_skills": {
        "title": "Playful Finger & Tracing Bridges at Home",
        "activity": "Draw large glowing air-letters or trace shapes together on a tray with flour/sand or paper after {game}, celebrating smooth slow movements.",
        "cue": "Model one slow finger-pinch or trace first before asking {name} to copy at their own pace.",
    },
    "attention_focus": {
        "title": "Calm Visual-Tracking & Spotlight Routine",
        "activity": "Try a 2-minute 'Explorer Spotlight': hide 3 favorite household items and ask {name} to hold gentle eye gaze on each one for 3 seconds before naming it.",
        "cue": "Use a predictable 3-2-1 visual finger countdown before switching tasks.",
    },
    "emotion_recognition": {
        "title": "Mirror Detective Feelings Check-In",
        "activity": "Practice making playful happy, surprised, calm, and thoughtful faces together in the bathroom mirror before morning routines, linking to {game}.",
        "cue": "Name body clues softly ('Look how wide your eyebrows went!') without pressure.",
    },
    "communication_language": {
        "title": "Two-Step Storytelling Over Snack or Dinner",
        "activity": "After {game}, look at a favorite picture book or family photo and invite {name} to add one action word ('The cat is sleeping') with supportive wait time.",
        "cue": "Pause 3–4 quiet seconds after asking an open question so {name} can finish their thought.",
    },
    "social_interaction": {
        "title": "Reciprocal Turn-Taking ('My Turn, Your Turn') Micro-Game",
        "activity": "Play a gentle 2-minute rolling-ball or card-flip turn game inspired by {game}: hold a green visual cue for 'Go' and practice calm hands on 'Pause'.",
        "cue": "Celebrate patient waiting specifically: 'Your hands stayed so steady while waiting for green!'",
    },
    "daily_living": {
        "title": "Real-World Choice & Step-by-Step Helper Mission",
        "activity": "Turn a daily routine (packing the school bag, checking 2 grocery items, or lining up shoes) into a 3-step visual checklist inspired by {game}.",
        "cue": "Offer two clear concrete choices ('Red bowl or blue bowl?') to build confident independence.",
    },
}


def get_db():
    return get_db_connection()


def _extract_session_perf(game_id: str, metrics_json: Optional[str], status: str) -> Tuple[float, Dict[str, Any]]:
    """Extract normalized 0..1 performance & distress indicators from game_streamer/WebGL metrics."""
    info = {"distress": status == "abandoned", "rt": None, "accuracy": None}
    if not metrics_json:
        return (0.35 if status == "abandoned" else 0.65), info

    try:
        m = json.loads(metrics_json)
    except Exception:
        return 0.65, info

    parts: List[Tuple[float, float]] = []

    for acc_key in (
        "accuracy_pct", "accuracy", "mimicry_score", "receptive_accuracy",
        "naming_accuracy", "joint_attention_score", "sentence_completeness", "social_score"
    ):
        v = m.get(acc_key)
        if isinstance(v, (int, float)):
            val = min(1.0, max(0.0, float(v) / 100.0))
            parts.append((val, 0.45))
            info["accuracy"] = round(float(v), 1)
            break

    for stab_key in ("stability_pct", "smoothness_pct", "vocabulary_richness", "concept_coverage_pct"):
        v = m.get(stab_key)
        if isinstance(v, (int, float)):
            parts.append((min(1.0, max(0.0, float(v) / 100.0)), 0.25))
            break

    for score_key in (
        "score", "bubbles_popped", "stars_caught", "patterns_completed",
        "emotions_matched", "emotions_identified", "objects_identified",
        "words_spoken", "descriptions_given", "objects_named",
        "animals_found", "turns_completed", "gestures_copied", "tasks_completed"
    ):
        v = m.get(score_key)
        if isinstance(v, (int, float)):
            target = GAME_SCORE_TARGETS.get(game_id, 10.0)
            parts.append((min(1.0, max(0.0, float(v) / max(1.0, target))), 0.30))
            break

    if not parts and isinstance(m.get("completion_pct"), (int, float)):
        parts.append((min(1.0, max(0.0, float(m["completion_pct"]) / 100.0)), 1.0))

    perf = sum(v * w for v, w in parts) / sum(w for _, w in parts) if parts else 0.65

    rt = m.get("reaction_time_s") or m.get("avg_response_time")
    if isinstance(rt, (int, float)) and rt > 0:
        info["rt"] = float(rt)
        if rt <= 2.3:
            perf = min(1.0, perf + 0.04)
        elif rt >= 7.5:
            perf = max(0.15, perf - 0.06)

    wrong_picks = int(m.get("wrong_picks", 0) or 0)
    premature = int(m.get("premature_count", 0) or 0)
    if wrong_picks >= 3 or premature >= 3 or perf < 0.30:
        info["distress"] = True
        perf = max(0.15, perf - min(0.15, (wrong_picks + premature) * 0.025))

    return round(max(0.15, min(0.98, perf)), 4), info


def _weighted_avg(items: List[float], decay: float = 0.85) -> Optional[float]:
    """Exponentially decay older items so recent performance carries greater weight."""
    if not items:
        return None
    w_sum = 0.0
    v_sum = 0.0
    for idx, val in enumerate(items):
        w = decay ** idx
        v_sum += val * w
        w_sum += w
    return v_sum / w_sum if w_sum > 0 else None


def _get_teacher_and_parent_ids(cur, student_id: str) -> Tuple[str, str]:
    cur.execute("""
        SELECT coalesce(c.teacher_id, 'usr-teacher-01')
        FROM students s LEFT JOIN classes c ON s.class_id = c.id
        WHERE s.id = ?
    """, (student_id,))
    t_row = cur.fetchone()
    teacher_id = t_row[0] if t_row and t_row[0] else "usr-teacher-01"

    cur.execute("SELECT parent_id FROM parent_student_links WHERE student_id = ? LIMIT 1", (student_id,))
    p_row = cur.fetchone()
    parent_id = p_row[0] if p_row and p_row[0] else "usr-parent-01"
    return teacher_id, parent_id


def create_notification(
    cur,
    user_id: str,
    notif_type: str,
    title: str,
    body: str,
    link: Optional[str] = None,
) -> Optional[str]:
    """Insert a role-targeted notification while avoiding identical unread duplicates."""
    try:
        cur.execute("""
            SELECT id FROM notifications
            WHERE user_id = ? AND type = ? AND title = ? AND is_read = 0
            LIMIT 1
        """, (user_id, notif_type, title))
        if cur.fetchone():
            return None
        notif_id = f"notif-{uuid.uuid4().hex[:8]}"
        cur.execute("""
            INSERT INTO notifications (id, user_id, type, title, body, link, is_read, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 0, datetime('now'))
        """, (notif_id, user_id, notif_type, title, body, link))
        return notif_id
    except Exception:
        return None


# ─────────────────────────────────────────────────────────────────────────────
# 1. Multi-Source Behavioral Profiler (Recency-Weighted + Attention Telemetry)
# ─────────────────────────────────────────────────────────────────────────────

def compute_and_save_behavioral_profile(student_id: str, db_conn=None) -> Dict[str, Any]:
    close_db = False
    if db_conn is None:
        db_conn = get_db()
        close_db = True

    cur = db_conn.cursor()

    cur.execute("SELECT * FROM students WHERE id = ?", (student_id,))
    stu_row = cur.fetchone()
    if not stu_row:
        if close_db:
            db_conn.close()
        return {}

    # 1. Automated In-Game Telemetry (Most recent 30 sessions, newest first)
    cur.execute("""
        SELECT gs.game_id, gs.difficulty, gs.status, gs.started_at, pm.metrics_json
        FROM game_sessions gs
        LEFT JOIN performance_metrics pm ON gs.id = pm.session_id
        WHERE gs.child_id IN (?, 'demo-child')
        ORDER BY gs.started_at DESC LIMIT 30
    """, (student_id,))
    sessions = cur.fetchall()

    game_scores: Dict[str, List[float]] = {d: [] for d in DOMAIN_TITLES}
    recent_perfs: List[float] = []
    distress_events = 0
    recent_played_ids: List[str] = []
    game_play_counts: Dict[str, int] = {}

    for s in sessions:
        g_id = s["game_id"]
        recent_played_ids.append(g_id)
        game_play_counts[g_id] = game_play_counts.get(g_id, 0) + 1
        meta = GAME_DOMAIN_MAP.get(g_id)
        if not meta:
            continue
        perf, info = _extract_session_perf(g_id, s["metrics_json"], s["status"] or "completed")
        recent_perfs.append(perf)
        if info["distress"]:
            distress_events += 1
        game_scores[meta["domain"]].append(perf)
        if meta.get("sec_domain"):
            game_scores[meta["sec_domain"]].append(perf * 0.92)

    # 2. Teacher Classroom Observations (Newest first)
    cur.execute("""
        SELECT attention_rating, emotional_regulation, peer_interaction, motor_skills, triggers_observed, strategies_used, notes
        FROM teacher_observations
        WHERE student_id = ?
        ORDER BY date DESC, created_at DESC LIMIT 10
    """, (student_id,))
    t_obs = cur.fetchall()

    teacher_ratings: Dict[str, List[float]] = {d: [] for d in DOMAIN_TITLES}
    for tob in t_obs:
        if tob["attention_rating"]:
            teacher_ratings["attention_focus"].append(tob["attention_rating"] / 5.0)
        if tob["emotional_regulation"]:
            teacher_ratings["emotion_recognition"].append(tob["emotional_regulation"] / 5.0)
        if tob["peer_interaction"]:
            teacher_ratings["social_interaction"].append(tob["peer_interaction"] / 5.0)
            teacher_ratings["communication_language"].append((tob["peer_interaction"] / 5.0) * 0.95)
        if tob["motor_skills"]:
            teacher_ratings["motor_skills"].append(tob["motor_skills"] / 5.0)
            teacher_ratings["daily_living"].append((tob["motor_skills"] / 5.0) * 0.92)

    # 3. Parent Home Observations (Newest first)
    cur.execute("""
        SELECT routine_transitions, communication_attempts, sensory_sensitivity, regulation_strategies, home_notes
        FROM parent_observations
        WHERE student_id = ?
        ORDER BY date DESC, created_at DESC LIMIT 10
    """, (student_id,))
    p_obs = cur.fetchall()

    parent_ratings: Dict[str, List[float]] = {d: [] for d in DOMAIN_TITLES}
    sensory_levels: List[float] = []
    for pob in p_obs:
        if isinstance(pob["routine_transitions"], (int, float)):
            parent_ratings["daily_living"].append(pob["routine_transitions"] / 5.0)
            parent_ratings["attention_focus"].append((pob["routine_transitions"] / 5.0) * 0.92)
        if isinstance(pob["communication_attempts"], (int, float)):
            parent_ratings["communication_language"].append(pob["communication_attempts"] / 5.0)
            parent_ratings["social_interaction"].append((pob["communication_attempts"] / 5.0) * 0.92)
        if isinstance(pob["sensory_sensitivity"], (int, float)):
            sensory_levels.append(float(pob["sensory_sensitivity"]))
            # sensory_sensitivity scale: 1=very calm / low reactivity, 5=overwhelmed OR 1=sensitive/5=calm
            # Preserve established convention: higher calm adaptation boosts score smoothly
            calm_val = max(0.35, min(0.95, 1.0 - ((float(pob["sensory_sensitivity"]) - 1.0) * 0.14)))
            parent_ratings["emotion_recognition"].append(calm_val)
        if pob["regulation_strategies"]:
            parent_ratings["emotion_recognition"].append(0.76)

    # 4. Parent Game Feedback
    cur.execute("""
        SELECT game_id, enjoyment_rating, frustration_level, assistance_needed, comments
        FROM parent_game_feedback
        WHERE student_id = ?
        ORDER BY created_at DESC LIMIT 20
    """, (student_id,))
    p_feedback = cur.fetchall()

    frust_vals: List[float] = []
    enjoy_vals: List[float] = []
    for pfb in p_feedback:
        gid = pfb["game_id"]
        enjoy = float(pfb["enjoyment_rating"] if pfb["enjoyment_rating"] is not None else 3.5)
        frust = float(pfb["frustration_level"] if pfb["frustration_level"] is not None else 2.0)
        assist = float(pfb["assistance_needed"] if pfb["assistance_needed"] is not None else 2.0)
        frust_vals.append(frust)
        enjoy_vals.append(enjoy)

        meta = GAME_DOMAIN_MAP.get(gid)
        if meta:
            fb_score = ((enjoy / 5.0) * 0.40) + (((6.0 - frust) / 5.0) * 0.35) + (((6.0 - assist) / 5.0) * 0.25)
            parent_ratings[meta["domain"]].append(fb_score)
            if meta.get("sec_domain"):
                parent_ratings[meta["sec_domain"]].append(fb_score * 0.92)

    # 5. Multi-Source Recency-Weighted Synthesis (Game: 40%, Teacher: 35%, Parent: 25%)
    profile_scores: Dict[str, float] = {}
    domain_sources: Dict[str, Dict[str, Optional[float]]] = {}
    for d in DOMAIN_TITLES:
        g_avg = _weighted_avg(game_scores[d])
        t_avg = _weighted_avg(teacher_ratings[d])
        p_avg = _weighted_avg(parent_ratings[d])
        domain_sources[d] = {
            "game": round(g_avg, 2) if g_avg is not None else None,
            "teacher": round(t_avg, 2) if t_avg is not None else None,
            "parent": round(p_avg, 2) if p_avg is not None else None,
        }

        weights: List[float] = []
        vals: List[float] = []
        if g_avg is not None:
            weights.append(0.40)
            vals.append(g_avg)
        if t_avg is not None:
            weights.append(0.35)
            vals.append(t_avg)
        if p_avg is not None:
            weights.append(0.25)
            vals.append(p_avg)

        if vals:
            total_w = sum(weights)
            final_val = sum(v * (w / total_w) for v, w in zip(vals, weights))
        else:
            final_val = 0.56

        profile_scores[d] = round(max(0.18, min(0.98, final_val)), 3)

    # Attention & Sensory Drift Telemetry
    avg_frust = sum(frust_vals) / len(frust_vals) if frust_vals else 2.0
    avg_enjoy = sum(enjoy_vals) / len(enjoy_vals) if enjoy_vals else 4.0
    sensory_sensitivity_avg = sum(sensory_levels) / len(sensory_levels) if sensory_levels else 2.0

    perf_trend = 0.0
    if len(recent_perfs) >= 4:
        recent_slice = sum(recent_perfs[:2]) / 2.0
        older_slice = sum(recent_perfs[2:6]) / len(recent_perfs[2:6])
        perf_trend = recent_slice - older_slice

    if distress_events >= 2 or avg_frust >= 3.6 or perf_trend <= -0.14:
        attention_status = "re_engage_needed"
    elif perf_trend <= -0.06 or avg_frust >= 2.9:
        attention_status = "mild_drift"
    else:
        attention_status = "engaged"

    sensory_load = "high" if sensory_sensitivity_avg >= 3.5 or avg_frust >= 3.5 else ("moderate" if sensory_sensitivity_avg >= 2.5 else "calm")

    # Strengths & Growth Areas
    strengths = [f"{DOMAIN_TITLES[d]} ({int(s * 100)}%)" for d, s in profile_scores.items() if s >= 0.70]
    growth_areas = [f"{DOMAIN_TITLES[d]} ({int(s * 100)}%)" for d, s in profile_scores.items() if s < 0.62]
    sorted_asc = sorted(profile_scores.items(), key=lambda x: x[1])
    if not strengths:
        top_d, top_s = sorted_asc[-1]
        strengths = [f"{DOMAIN_TITLES[top_d]} ({int(top_s * 100)}%)"]
    if not growth_areas:
        low_d, low_s = sorted_asc[0]
        growth_areas = [f"{DOMAIN_TITLES[low_d]} ({int(low_s * 100)}%)"]

    confidence_score = min(
        0.96,
        0.42 + (len(sessions) * 0.025) + (len(t_obs) * 0.045) + (len(p_obs) * 0.045) + (len(p_feedback) * 0.03),
    )

    now = datetime.utcnow().isoformat()
    cur.execute("SELECT id FROM student_behavioral_profiles WHERE student_id = ?", (student_id,))
    existing = cur.fetchone()
    if existing:
        cur.execute("""
            UPDATE student_behavioral_profiles
            SET attention_focus = ?, motor_skills = ?, communication_language = ?,
                emotion_recognition = ?, social_interaction = ?, daily_living = ?,
                strengths_json = ?, growth_areas_json = ?, confidence_score = ?,
                last_calculated_at = ?, updated_at = ?
            WHERE student_id = ?
        """, (
            profile_scores["attention_focus"], profile_scores["motor_skills"],
            profile_scores["communication_language"], profile_scores["emotion_recognition"],
            profile_scores["social_interaction"], profile_scores["daily_living"],
            json.dumps(strengths), json.dumps(growth_areas), confidence_score, now, now, student_id
        ))
    else:
        prof_id = f"prof-{uuid.uuid4().hex[:8]}"
        cur.execute("""
            INSERT INTO student_behavioral_profiles (
                id, student_id, attention_focus, motor_skills, communication_language,
                emotion_recognition, social_interaction, daily_living,
                strengths_json, growth_areas_json, confidence_score,
                last_calculated_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            prof_id, student_id,
            profile_scores["attention_focus"], profile_scores["motor_skills"],
            profile_scores["communication_language"], profile_scores["emotion_recognition"],
            profile_scores["social_interaction"], profile_scores["daily_living"],
            json.dumps(strengths), json.dumps(growth_areas), confidence_score, now, now
        ))

    db_conn.commit()

    result = {
        "student_id": student_id,
        "profile": profile_scores,
        "domain_sources": domain_sources,
        "strengths": strengths,
        "growth_areas": growth_areas,
        "confidence_score": round(confidence_score, 2),
        "insights": {
            "attention_status": attention_status,
            "sensory_load": sensory_load,
            "performance_trend": round(perf_trend, 3),
            "avg_frustration": round(avg_frust, 2),
            "avg_enjoyment": round(avg_enjoy, 2),
            "latest_teacher_note": t_obs[0]["notes"] if t_obs else None,
            "latest_teacher_triggers": t_obs[0]["triggers_observed"] if t_obs else None,
            "latest_parent_note": p_obs[0]["home_notes"] if p_obs else None,
            "game_play_counts": game_play_counts,
            "recent_played": recent_played_ids[:4],
        },
        "calculated_at": now,
    }

    if close_db:
        db_conn.close()
    return result


# ─────────────────────────────────────────────────────────────────────────────
# 2. Personalized Parent Home-Transfer Recommender & Sync
# ─────────────────────────────────────────────────────────────────────────────

def generate_parent_recommendations(
    student_id: str,
    db_conn=None,
    profile_data: Optional[Dict[str, Any]] = None,
    primary_gid: Optional[str] = None,
    rec_difficulty: str = "easy",
    teacher_approved: bool = False,
    force: bool = True,
) -> List[Dict[str, Any]]:
    """
    Create or refresh actionable, empathetic home recommendations in `parent_recommendations`
    grounded in the child's radar gaps, teacher classroom observations, and sensory profile.
    """
    close_db = False
    if db_conn is None:
        db_conn = get_db()
        close_db = True

    cur = db_conn.cursor()

    if not profile_data:
        profile_data = compute_and_save_behavioral_profile(student_id, db_conn=db_conn)
    if not profile_data:
        if close_db:
            db_conn.close()
        return []

    cur.execute("SELECT * FROM students WHERE id = ?", (student_id,))
    stu = cur.fetchone()
    if not stu:
        if close_db:
            db_conn.close()
        return []

    stu_name = (stu["full_name"] or "your child").split()[0]
    interests = (stu["interests"] or "animals, puzzles").strip()
    accommodations = (stu["support_requirements"] or "Visual countdown cues and gentle praise").strip()
    _, parent_id = _get_teacher_and_parent_ids(cur, student_id)

    scores = profile_data["profile"]
    insights = profile_data.get("insights", {})
    sorted_domains = sorted(scores.items(), key=lambda x: x[1])
    lowest_domain, lowest_score = sorted_domains[0]
    second_domain, second_score = sorted_domains[1] if len(sorted_domains) > 1 else sorted_domains[0]

    # Pick associated game
    if not primary_gid or primary_gid not in GAME_DOMAIN_MAP:
        for gid, meta in GAME_DOMAIN_MAP.items():
            if meta["domain"] == lowest_domain:
                primary_gid = gid
                break
    primary_meta = GAME_DOMAIN_MAP.get(primary_gid or "my-turn-your-turn", GAME_DOMAIN_MAP["my-turn-your-turn"])

    if not force:
        cur.execute("""
            SELECT * FROM parent_recommendations
            WHERE student_id = ? AND status = 'active'
            ORDER BY teacher_approved DESC, created_at DESC LIMIT 3
        """, (student_id,))
        existing = [dict(r) for r in cur.fetchall()]
        if existing:
            if close_db:
                db_conn.close()
            return existing

    # Replace stale uncompleted AI coach items when generating fresh plan
    cur.execute("""
        DELETE FROM parent_recommendations
        WHERE student_id = ? AND status = 'active'
    """, (student_id,))

    now = datetime.utcnow().isoformat()
    created_items: List[Dict[str, Any]] = []

    # Recommendation 1: Core Target Domain + Quest Home Transfer
    pb1 = HOME_PLAYBOOKS.get(lowest_domain, HOME_PLAYBOOKS["social_interaction"])
    domain1_title = DOMAIN_TITLES[lowest_domain]
    activity_1 = pb1["activity"].format(game=primary_meta["name"], name=stu_name)
    cue_1 = pb1["cue"].format(game=primary_meta["name"], name=stu_name)
    sensory_1 = (
        f"Sensory load is '{insights.get('sensory_load', 'calm')}'. Calibrated tip: {accommodations}."
    )
    if insights.get("latest_teacher_triggers"):
        sensory_1 += f" Educator noted watch-out: {insights['latest_teacher_triggers']}."

    rationale_1 = (
        f"{'Teacher-Endorsed Plan: ' if teacher_approved else 'AI Coach Insight: '}"
        f"{domain1_title} is currently at {int(lowest_score * 100)}%. "
        f"Reinforcing {primary_meta['name']} ({rec_difficulty.capitalize()} tier) at home bridges school practice to daily life."
    )

    id1 = f"prec-{uuid.uuid4().hex[:8]}"
    cur.execute("""
        INSERT INTO parent_recommendations (
            id, student_id, parent_id, recommended_game_id, focus_domain,
            title, home_activity, sensory_tip, co_regulation_cue, rationale,
            priority, source, teacher_approved, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'high', ?, ?, 'active', ?)
    """, (
        id1, student_id, parent_id, primary_gid, domain1_title,
        pb1["title"], activity_1, sensory_1, cue_1, rationale_1,
        "teacher_synced" if teacher_approved else "ai_coach",
        1 if teacher_approved else 0, now
    ))
    created_items.append({
        "id": id1, "student_id": student_id, "parent_id": parent_id,
        "recommended_game_id": primary_gid, "recommended_game_name": primary_meta["name"],
        "focus_domain": domain1_title, "title": pb1["title"],
        "home_activity": activity_1, "sensory_tip": sensory_1,
        "co_regulation_cue": cue_1, "rationale": rationale_1,
        "priority": "high", "source": "teacher_synced" if teacher_approved else "ai_coach",
        "teacher_approved": 1 if teacher_approved else 0, "status": "active", "created_at": now,
    })

    # Recommendation 2: Interest-Bridged Secondary Skill Boost
    pb2 = HOME_PLAYBOOKS.get(second_domain, HOME_PLAYBOOKS["communication_language"])
    domain2_title = DOMAIN_TITLES[second_domain]
    sec_game = next(
        ((gid, m) for gid, m in GAME_DOMAIN_MAP.items() if gid != primary_gid and m["domain"] == second_domain),
        (primary_gid, primary_meta),
    )
    activity_2 = (
        f"Connect {stu_name}'s favorite interest ({interests}) with a playful 3-minute round of {sec_game[1]['name']} "
        f"or role-play: let {stu_name} take the lead explaining one step!"
    )
    cue_2 = pb2["cue"].format(game=sec_game[1]["name"], name=stu_name)
    rationale_2 = (
        f"Detected growth opportunity in {domain2_title} ({int(second_score * 100)}%). "
        f"Bridging favorite interests keeps engagement high ({round(insights.get('avg_enjoyment', 4.2), 1)}/5 avg enjoyment)."
    )
    id2 = f"prec-{uuid.uuid4().hex[:8]}"
    cur.execute("""
        INSERT INTO parent_recommendations (
            id, student_id, parent_id, recommended_game_id, focus_domain,
            title, home_activity, sensory_tip, co_regulation_cue, rationale,
            priority, source, teacher_approved, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'medium', 'ai_coach', 0, 'active', ?)
    """, (
        id2, student_id, parent_id, sec_game[0], domain2_title,
        f"Interest Bridge: {interests.split(',')[0].strip().title()} + {domain2_title}",
        activity_2, "Enable Calm Sensory Mode if evening energy is low.",
        cue_2, rationale_2, now
    ))
    created_items.append({
        "id": id2, "student_id": student_id, "parent_id": parent_id,
        "recommended_game_id": sec_game[0], "recommended_game_name": sec_game[1]["name"],
        "focus_domain": domain2_title,
        "title": f"Interest Bridge: {interests.split(',')[0].strip().title()} + {domain2_title}",
        "home_activity": activity_2, "sensory_tip": "Enable Calm Sensory Mode if evening energy is low.",
        "co_regulation_cue": cue_2, "rationale": rationale_2,
        "priority": "medium", "source": "ai_coach", "teacher_approved": 0, "status": "active", "created_at": now,
    })

    # Notification pushed to Parent Portal
    notif_title = (
        f"New Teacher-Approved Plan for {stu['full_name']}" if teacher_approved
        else f"Updated Home Coach Tip for {stu['full_name']}"
    )
    notif_body = f"Focus: {domain1_title} • Recommended practice: {primary_meta['name']} & '{pb1['title']}'."
    create_notification(cur, parent_id, "parent_recommendation", notif_title, notif_body, "/parent")

    db_conn.commit()
    if close_db:
        db_conn.close()
    return created_items


# ─────────────────────────────────────────────────────────────────────────────
# 3. Contextual UCB Bandit Teacher Recommender (Human-in-the-Loop)
# ─────────────────────────────────────────────────────────────────────────────

def generate_ai_recommendation(student_id: str, db_conn=None, force: bool = False) -> Optional[Dict[str, Any]]:
    """
    Generate next adaptive game recommendation using a multi-factor Contextual UCB Bandit.
    Outputs explainable breakdown to Teacher Approval Queue AND syncs tailored home
    guidance to `parent_recommendations` + `notifications`.
    """
    close_db = False
    if db_conn is None:
        db_conn = get_db()
        close_db = True

    cur = db_conn.cursor()

    if not force:
        cur.execute("""
            SELECT * FROM ai_recommendations
            WHERE student_id = ? AND status = 'pending_approval'
            ORDER BY created_at DESC LIMIT 1
        """, (student_id,))
        pending = cur.fetchone()
        if pending:
            p_dict = dict(pending)
            if p_dict.get("alternative_games_json"):
                try:
                    p_dict["alternative_games"] = json.loads(p_dict["alternative_games_json"])
                except Exception:
                    p_dict["alternative_games"] = []
            if close_db:
                db_conn.close()
            return p_dict
    else:
        cur.execute("""
            DELETE FROM ai_recommendations
            WHERE student_id = ? AND status = 'pending_approval'
        """, (student_id,))
        db_conn.commit()

    profile_data = compute_and_save_behavioral_profile(student_id, db_conn=db_conn)
    if not profile_data:
        if close_db:
            db_conn.close()
        return None

    scores = profile_data["profile"]
    insights = profile_data.get("insights", {})
    attention_status = insights.get("attention_status", "engaged")
    sensory_load = insights.get("sensory_load", "calm")

    cur.execute("SELECT * FROM students WHERE id = ?", (student_id,))
    stu = cur.fetchone()
    stu_name = stu["full_name"] if stu else "the student"
    interests = (stu["interests"] or "").lower()
    goals = (stu["learning_objectives"] or "").lower()

    cur.execute("""
        SELECT game_id FROM game_assignments
        WHERE student_id = ? AND status = 'completed'
        ORDER BY created_at DESC LIMIT 10
    """, (student_id,))
    completed_asg = [r["game_id"] for r in cur.fetchall()]
    recent_played = list(dict.fromkeys(insights.get("recent_played", []) + completed_asg))
    play_counts = insights.get("game_play_counts", {})
    total_plays = sum(play_counts.values()) + 1

    # Prioritize weakest domains; softly weight lower levels if foundational attention needs support
    sorted_domains = sorted(scores.items(), key=lambda x: x[1])
    target_domain, target_score = sorted_domains[0]
    secondary_domain = sorted_domains[1][0] if len(sorted_domains) > 1 else target_domain

    # Contextual UCB Bandit scoring across ALL 15 games
    ranked_candidates: List[Tuple[float, str, Dict[str, Any], Dict[str, float]]] = []
    for gid, meta in GAME_DOMAIN_MAP.items():
        skill_gap_score = 0.0
        if meta["domain"] == target_domain:
            skill_gap_score = 1.25 * (1.0 - target_score + 0.35)
        elif meta.get("sec_domain") == target_domain:
            skill_gap_score = 0.85 * (1.0 - target_score + 0.30)
        elif meta["domain"] == secondary_domain:
            skill_gap_score = 0.65

        # Level readiness check: avoid jumping straight to Level 5 if Level 1/2 skills < 0.45
        avg_foundational = (scores.get("motor_skills", 0.5) + scores.get("attention_focus", 0.5)) / 2.0
        readiness_bonus = 0.0
        if meta["level"] <= 2:
            readiness_bonus = 0.20 if avg_foundational < 0.50 else 0.05
        elif meta["level"] >= 4 and avg_foundational < 0.42:
            readiness_bonus = -0.35
        elif meta["level"] >= 3 and avg_foundational >= 0.60:
            readiness_bonus = 0.22

        # Semantic interest + IEP objective keyword match
        kws = meta.get("keywords", [])
        interest_hits = sum(1 for kw in kws if kw in interests)
        goal_hits = sum(1 for kw in kws if kw in goals)
        interest_bonus = min(0.55, (interest_hits * 0.24) + (goal_hits * 0.20))

        # Sensory-load alignment
        sensory_fit = 0.18 if (sensory_load == "high" and meta.get("sensory_load") == "low") else 0.0
        if attention_status == "re_engage_needed" and meta["level"] <= 2:
            sensory_fit += 0.22  # gentle anchor activity during attention drift

        # UCB exploration bonus + anti-repetition penalty
        visits = play_counts.get(gid, 0) + 1
        ucb_explore = 0.32 * math.sqrt(math.log(total_plays + 1.0) / visits)
        repeat_penalty = -0.45 if gid in recent_played[:2] else (-0.15 if gid in recent_played[:4] else 0.0)

        total_score = skill_gap_score + readiness_bonus + interest_bonus + sensory_fit + ucb_explore + repeat_penalty
        breakdown = {
            "skill_gap": round(skill_gap_score, 3),
            "readiness": round(readiness_bonus, 3),
            "interest_ieps": round(interest_bonus, 3),
            "sensory_fit": round(sensory_fit, 3),
            "ucb_bonus": round(ucb_explore, 3),
            "novelty": round(repeat_penalty, 3),
            "total": round(total_score, 3),
        }
        ranked_candidates.append((total_score, gid, meta, breakdown))

    ranked_candidates.sort(key=lambda x: x[0], reverse=True)
    best_score, primary_gid, primary_meta, best_breakdown = ranked_candidates[0]

    alternatives = []
    for _, alt_gid, alt_meta, alt_bd in ranked_candidates[1:3]:
        alternatives.append({
            "game_id": alt_gid,
            "game_name": alt_meta["name"],
            "level": alt_meta["level"],
            "icon": alt_meta["icon"],
            "domain": DOMAIN_TITLES.get(alt_meta["domain"], alt_meta["domain"]),
            "bandit_score": alt_bd["total"],
        })

    # Adaptive difficulty calibration combining domain score, frustration & attention status
    avg_frust = insights.get("avg_frustration", 2.0)
    avg_enjoy = insights.get("avg_enjoyment", 4.0)

    if attention_status == "re_engage_needed" or avg_frust >= 3.4 or sensory_load == "high":
        rec_diff = "easy"
    elif target_score >= 0.84 and avg_enjoy >= 4.0 and attention_status == "engaged":
        rec_diff = "hard"
    elif target_score >= 0.62 and avg_frust < 3.0:
        rec_diff = "medium"
    else:
        rec_diff = "easy"

    target_title = DOMAIN_TITLES[target_domain]
    rationale = (
        f"Recommended for {stu_name} via UCB Contextual Bandit to strengthen {target_title} "
        f"(synthesized at {int(target_score * 100)}% from sessions, classroom & home logs). "
        f"{primary_meta['name']} targets this growth area at {rec_diff.capitalize()} difficulty"
    )
    if attention_status != "engaged":
        rationale += f" with supportive {attention_status.replace('_', ' ')} pacing safeguards"
    rationale += "."
    if interests and best_breakdown["interest_ieps"] > 0:
        rationale += f" Aligned with interests/IEP goals ({stu['interests']})."
    if stu and stu["support_requirements"]:
        rationale += f" Calibrated for accommodations: {stu['support_requirements']}."

    margin = (ranked_candidates[0][0] - ranked_candidates[1][0]) if len(ranked_candidates) > 1 else 0.2
    confidence = round(min(0.97, max(0.72, 0.78 + min(0.14, margin * 0.35) + (profile_data["confidence_score"] * 0.08))), 2)

    rec_id = f"rec-{uuid.uuid4().hex[:8]}"
    now = datetime.utcnow().isoformat()

    cur.execute("""
        INSERT INTO ai_recommendations (
            id, student_id, recommended_game_id, difficulty, target_skill,
            rationale, confidence, status, alternative_games_json,
            attention_status, bandit_breakdown_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending_approval', ?, ?, ?, ?)
    """, (
        rec_id, student_id, primary_gid, rec_diff, target_title,
        rationale, confidence, json.dumps(alternatives),
        attention_status, json.dumps(best_breakdown), now
    ))

    # Notify Teacher Educator Console of fresh AI recommendation
    teacher_id, _ = _get_teacher_and_parent_ids(cur, student_id)
    create_notification(
        cur, teacher_id, "teacher_ai_recommendation",
        f"AI Suggestion: {primary_meta['name']} for {stu_name}",
        f"{target_title} at {int(target_score * 100)}% ({attention_status}). Review & approve to unlock quest + sync Parent Coach.",
        "/teacher"
    )

    db_conn.commit()

    # Keep Parent Home Recommendations synchronized automatically
    generate_parent_recommendations(
        student_id=student_id,
        db_conn=db_conn,
        profile_data=profile_data,
        primary_gid=primary_gid,
        rec_difficulty=rec_diff,
        teacher_approved=False,
        force=True,
    )

    result = {
        "id": rec_id,
        "student_id": student_id,
        "recommended_game_id": primary_gid,
        "difficulty": rec_diff,
        "target_skill": target_title,
        "rationale": rationale,
        "confidence": confidence,
        "status": "pending_approval",
        "alternative_games": alternatives,
        "attention_status": attention_status,
        "bandit_breakdown": best_breakdown,
        "insights": insights,
        "created_at": now,
    }

    if close_db:
        db_conn.close()
    return result


def sync_teacher_approval_to_parent(
    student_id: str,
    game_id: str,
    difficulty: str,
    teacher_notes: Optional[str] = None,
    db_conn=None,
) -> List[Dict[str, Any]]:
    """Called when Teacher approves/customizes an AI recommendation to push a synced plan to Parents."""
    profile_data = compute_and_save_behavioral_profile(student_id, db_conn=db_conn)
    recs = generate_parent_recommendations(
        student_id=student_id,
        db_conn=db_conn,
        profile_data=profile_data,
        primary_gid=game_id,
        rec_difficulty=difficulty,
        teacher_approved=True,
        force=True,
    )
    if teacher_notes and recs:
        close_db = False
        if db_conn is None:
            db_conn = get_db()
            close_db = True
        cur = db_conn.cursor()
        cur.execute("""
            UPDATE parent_recommendations
            SET rationale = rationale || ?
            WHERE id = ?
        """, (f" Educator Note: {teacher_notes}", recs[0]["id"]))
        db_conn.commit()
        if close_db:
            db_conn.close()
    return recs
