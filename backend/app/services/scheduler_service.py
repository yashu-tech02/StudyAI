from datetime import date, timedelta
from typing import Dict, List

from sqlalchemy.orm import Session

from app.models.models import PerformanceRecord, StudySchedule, StudyTask


def generate_study_tasks_for_schedule(
    db: Session,
    user_id: int,
    schedule: StudySchedule,
    topics_config: List[Dict],
) -> List[StudyTask]:
    """
    Build a personalized study timetable up to the exam date.
    Allocates more time and revision blocks to hard topics and topics where
    the student has lower recorded quiz performance.
    """
    today = date.today()
    exam_date = schedule.exam_date
    total_days = (exam_date - today).days
    if total_days < 1:
        total_days = 1
    # Generate up to 28 days of actionable daily tasks (or up to exam_date if sooner)
    plan_days = min(total_days, 28)

    # Fetch recorded student performance per topic
    perf_rows = (
        db.query(PerformanceRecord)
        .filter(PerformanceRecord.user_id == user_id)
        .all()
    )
    perf_by_topic = {row.topic.strip().lower(): row for row in perf_rows}

    difficulty_weight = {"easy": 1, "medium": 2, "hard": 3}
    weighted_pool: List[Dict] = []

    for item in topics_config:
        subject = item.get("subject", "General").strip()
        topic = item.get("topic", "Core Topic").strip()
        diff = item.get("difficulty", "medium").lower()
        weight = difficulty_weight.get(diff, 2)
        reason_parts = []
        if diff == "hard":
            reason_parts.append("Hard difficulty")
        elif diff == "medium":
            reason_parts.append("Moderate difficulty")
        else:
            reason_parts.append("Standard review")

        perf = perf_by_topic.get(topic.lower())
        if perf and perf.total_questions > 0:
            if perf.accuracy_percentage < 60:
                weight += 2
                reason_parts.append(f"Needs practice ({perf.accuracy_percentage:.0f}% quiz accuracy)")
            elif perf.accuracy_percentage < 80:
                weight += 1
                reason_parts.append(f"Reinforce ({perf.accuracy_percentage:.0f}% quiz accuracy)")
            else:
                reason_parts.append(f"Strong ({perf.accuracy_percentage:.0f}% quiz accuracy)")

        priority_reason = " • ".join(reason_parts)
        for rep in range(weight):
            task_type = "study" if rep == 0 else ("revision" if rep % 2 == 1 else "practice_quiz")
            weighted_pool.append(
                {
                    "subject": subject,
                    "topic": topic,
                    "difficulty": diff,
                    "task_type": task_type,
                    "priority_reason": priority_reason,
                }
            )

    if not weighted_pool:
        return []

    daily_minutes = max(30, int(schedule.available_hours_per_day * 60))
    block_minutes = 45 if daily_minutes >= 90 else 30
    blocks_per_day = max(1, min(6, daily_minutes // block_minutes))

    tasks: List[StudyTask] = []
    pool_idx = 0

    for day_offset in range(plan_days):
        current_day = today + timedelta(days=day_offset)
        is_final_stretch = (exam_date - current_day).days <= 2

        for block_idx in range(blocks_per_day):
            entry = weighted_pool[pool_idx % len(weighted_pool)]
            pool_idx += 1

            # Final 2 days before exam prioritize revision & practice quizzes
            task_type = entry["task_type"]
            reason = entry["priority_reason"]
            if is_final_stretch:
                task_type = "revision" if block_idx % 2 == 0 else "practice_quiz"
                reason = f"Final exam revision • {entry['priority_reason']}"

            duration = min(block_minutes, daily_minutes) if block_idx < blocks_per_day - 1 else max(
                20, daily_minutes - block_minutes * (blocks_per_day - 1)
            )
            duration = min(duration, 90)

            task = StudyTask(
                user_id=user_id,
                schedule_id=schedule.id,
                scheduled_date=current_day,
                time_slot=schedule.preferred_study_time,
                subject=entry["subject"],
                topic=entry["topic"],
                task_type=task_type,
                difficulty=entry["difficulty"],
                duration_minutes=duration,
                priority_reason=reason[:250],
                is_completed=False,
            )
            db.add(task)
            tasks.append(task)

    db.commit()
    for t in tasks:
        db.refresh(t)
    return tasks
