from datetime import datetime, timezone
from typing import Any, Dict, List

import pandas as pd
from sqlalchemy.orm import Session

from app.models.models import (
    Flashcard,
    GeneratedSummary,
    PerformanceRecord,
    QuizAttempt,
    StudyProgress,
    StudyTask,
    UploadedDocument,
)


def _classify_strength(accuracy: float) -> str:
    if accuracy >= 75.0:
        return "strong"
    if accuracy >= 55.0:
        return "moderate"
    return "weak"


def _build_topic_recommendation(topic: str, accuracy: float, attempts: int) -> str:
    if accuracy >= 80.0:
        return f"Great mastery in {topic} ({accuracy:.0f}% across {attempts} quiz attempt(s)). Keep sharp with quick periodic review."
    if accuracy >= 60.0:
        return f"Solid foundation in {topic} ({accuracy:.0f}%). Review flashcards and attempt medium/hard quizzes to push above 80%."
    return f"{topic} needs additional practice ({accuracy:.0f}% accuracy). Re-read the AI summary, review difficult flashcards, and schedule extra revision time."


def record_study_progress(
    db: Session,
    user_id: int,
    topic: str,
    document_id: int = None,
    add_minutes: int = 0,
    add_flashcards_reviewed: int = 0,
    add_flashcards_mastered: int = 0,
    add_quizzes: int = 0,
    add_tasks: int = 0,
) -> StudyProgress:
    clean_topic = (topic or "General").strip()[:140]
    row = (
        db.query(StudyProgress)
        .filter(StudyProgress.user_id == user_id, StudyProgress.topic == clean_topic)
        .first()
    )
    if not row:
        row = StudyProgress(
            user_id=user_id,
            document_id=document_id,
            topic=clean_topic,
            study_minutes=0,
            flashcards_reviewed=0,
            flashcards_mastered=0,
            quizzes_completed=0,
            tasks_completed=0,
        )
        db.add(row)

    row.study_minutes = (row.study_minutes or 0) + max(0, add_minutes)
    row.flashcards_reviewed = (row.flashcards_reviewed or 0) + max(0, add_flashcards_reviewed)
    row.flashcards_mastered = (row.flashcards_mastered or 0) + max(0, add_flashcards_mastered)
    row.quizzes_completed = (row.quizzes_completed or 0) + max(0, add_quizzes)
    row.tasks_completed = (row.tasks_completed or 0) + max(0, add_tasks)
    row.last_studied_at = datetime.now(timezone.utc)
    if document_id and not row.document_id:
        row.document_id = document_id
    db.flush()
    return row


def update_performance_after_quiz(
    db: Session,
    user_id: int,
    document_id: int,
    graded_items: List[Dict[str, Any]],
    time_spent_seconds: int = 0,
) -> None:
    """Update PerformanceRecord & StudyProgress by topic using pandas aggregation."""
    if not graded_items:
        return

    df = pd.DataFrame(
        [
            {
                "topic": (item.get("topic") or "General").strip()[:140],
                "is_correct": 1 if item.get("is_correct") else 0,
            }
            for item in graded_items
        ]
    )

    grouped = df.groupby("topic", as_index=False).agg(
        total_q=("is_correct", "count"),
        correct_q=("is_correct", "sum"),
    )

    est_minutes_total = max(1, round(time_spent_seconds / 60)) if time_spent_seconds > 0 else max(2, len(graded_items))
    per_topic_minutes = max(1, est_minutes_total // max(1, len(grouped)))

    for _, row_data in grouped.iterrows():
        topic_name = str(row_data["topic"])
        q_count = int(row_data["total_q"])
        c_count = int(row_data["correct_q"])

        perf = (
            db.query(PerformanceRecord)
            .filter(PerformanceRecord.user_id == user_id, PerformanceRecord.topic == topic_name)
            .first()
        )
        if not perf:
            perf = PerformanceRecord(
                user_id=user_id,
                document_id=document_id,
                topic=topic_name,
                attempts_count=0,
                total_questions=0,
                correct_answers=0,
                accuracy_percentage=0.0,
                strength_level="moderate",
                recommendation_text="",
            )
            db.add(perf)

        perf.attempts_count = (perf.attempts_count or 0) + 1
        perf.total_questions = (perf.total_questions or 0) + q_count
        perf.correct_answers = (perf.correct_answers or 0) + c_count
        accuracy = round((perf.correct_answers / max(1, perf.total_questions)) * 100.0, 1)
        perf.accuracy_percentage = accuracy
        perf.strength_level = _classify_strength(accuracy)
        perf.recommendation_text = _build_topic_recommendation(topic_name, accuracy, perf.attempts_count)
        if document_id:
            perf.document_id = document_id

        record_study_progress(
            db,
            user_id=user_id,
            topic=topic_name,
            document_id=document_id,
            add_minutes=per_topic_minutes,
            add_quizzes=1,
        )

    db.commit()


def build_analytics_overview(db: Session, user_id: int) -> Dict[str, Any]:
    total_documents = db.query(UploadedDocument).filter(UploadedDocument.user_id == user_id).count()
    total_summaries = db.query(GeneratedSummary).filter(GeneratedSummary.user_id == user_id).count()
    flashcards = db.query(Flashcard).filter(Flashcard.user_id == user_id).all()
    total_flashcards = len(flashcards)
    flashcards_completed = sum(1 for fc in flashcards if fc.is_completed)

    completed_quizzes = (
        db.query(QuizAttempt)
        .filter(QuizAttempt.user_id == user_id, QuizAttempt.status == "completed")
        .order_by(QuizAttempt.completed_at.asc(), QuizAttempt.created_at.asc())
        .all()
    )
    total_quizzes_attempted = len(completed_quizzes)
    if completed_quizzes:
        scores_series = pd.Series([q.score_percentage for q in completed_quizzes], dtype="float64")
        average_quiz_score = round(float(scores_series.mean()), 1)
    else:
        average_quiz_score = 0.0

    tasks = db.query(StudyTask).filter(StudyTask.user_id == user_id).all()
    tasks_completed = sum(1 for t in tasks if t.is_completed)
    tasks_pending = sum(1 for t in tasks if not t.is_completed)

    progress_rows = db.query(StudyProgress).filter(StudyProgress.user_id == user_id).all()
    total_study_minutes = sum(p.study_minutes or 0 for p in progress_rows)
    # Add completed scheduled task minutes if not already accounted
    if tasks_completed > 0 and total_study_minutes == 0:
        total_study_minutes = sum(t.duration_minutes for t in tasks if t.is_completed)

    perf_rows = (
        db.query(PerformanceRecord)
        .filter(PerformanceRecord.user_id == user_id)
        .order_by(PerformanceRecord.accuracy_percentage.asc())
        .all()
    )

    strong_topics = [p.topic for p in perf_rows if p.strength_level == "strong"]
    weak_topics = [p.topic for p in perf_rows if p.strength_level == "weak"]

    topic_performance = [
        {
            "topic": p.topic,
            "attempts_count": p.attempts_count,
            "total_questions": p.total_questions,
            "correct_answers": p.correct_answers,
            "accuracy_percentage": round(p.accuracy_percentage, 1),
            "strength_level": p.strength_level,
            "recommendation_text": p.recommendation_text,
        }
        for p in perf_rows
    ]

    quiz_score_trend = [
        {
            "label": (q.completed_at or q.created_at).strftime("%b %d") + f" (#{idx + 1})",
            "title": q.title,
            "topic": q.topic,
            "score": round(q.score_percentage, 1),
        }
        for idx, q in enumerate(completed_quizzes[-12:])
    ]

    study_activity_by_topic = [
        {
            "topic": p.topic,
            "minutes": p.study_minutes or 0,
            "flashcards_reviewed": p.flashcards_reviewed or 0,
            "quizzes_completed": p.quizzes_completed or 0,
        }
        for p in progress_rows
    ]

    # Overall progress calculation from real user milestones
    fc_ratio = (flashcards_completed / total_flashcards) if total_flashcards > 0 else 0.0
    task_ratio = (tasks_completed / len(tasks)) if tasks else 0.0
    quiz_ratio = (average_quiz_score / 100.0) if total_quizzes_attempted > 0 else 0.0
    active_weights = []
    if total_flashcards > 0:
        active_weights.append(fc_ratio)
    if tasks:
        active_weights.append(task_ratio)
    if total_quizzes_attempted > 0:
        active_weights.append(quiz_ratio)
    overall_progress_percentage = round((sum(active_weights) / len(active_weights)) * 100.0, 1) if active_weights else 0.0

    # Personalized recommendations strictly grounded in real performance data
    recommendations: List[str] = []
    if total_documents == 0:
        recommendations.append("Upload your first PDF, DOCX, or TXT lecture notes in Study Materials to start generating summaries, flashcards, and quizzes.")
    elif total_quizzes_attempted == 0:
        recommendations.append("You have uploaded study materials — attempt your first AI Quiz so StudyAI can measure your topic-wise strengths and build targeted recommendations.")
    else:
        if strong_topics and weak_topics:
            recommendations.append(
                f"You are performing well in {strong_topics[0]}, but {weak_topics[0]} requires additional practice."
            )
        elif weak_topics:
            recommendations.append(
                f"Focus extra revision on {', '.join(weak_topics[:2])}, where your quiz accuracy is currently below 55%."
            )
        elif strong_topics:
            recommendations.append(
                f"Strong performance across {', '.join(strong_topics[:2])}! Try generating a Hard difficulty quiz to test deeper exam readiness."
            )
        for p in perf_rows:
            if p.strength_level == "moderate":
                recommendations.append(
                    f"{p.topic} is at {p.accuracy_percentage:.0f}% accuracy — a short flashcard review session can turn this into a strong topic."
                )
                break

    if total_flashcards > 0 and flashcards_completed < total_flashcards:
        remaining = total_flashcards - flashcards_completed
        recommendations.append(f"You have {remaining} uncompleted flashcard(s) waiting for review in Flashcards.")
    if tasks_pending > 0:
        recommendations.append(f"You have {tasks_pending} pending task(s) in your Study Planner — mark completed sessions to track your study hours.")

    return {
        "total_documents": total_documents,
        "total_summaries": total_summaries,
        "total_flashcards": total_flashcards,
        "flashcards_completed": flashcards_completed,
        "total_quizzes_attempted": total_quizzes_attempted,
        "average_quiz_score": average_quiz_score,
        "total_study_minutes": total_study_minutes,
        "tasks_completed": tasks_completed,
        "tasks_pending": tasks_pending,
        "overall_progress_percentage": overall_progress_percentage,
        "strong_topics": strong_topics,
        "weak_topics": weak_topics,
        "topic_performance": topic_performance,
        "quiz_score_trend": quiz_score_trend,
        "study_activity_by_topic": study_activity_by_topic,
        "recommendations": recommendations,
    }
