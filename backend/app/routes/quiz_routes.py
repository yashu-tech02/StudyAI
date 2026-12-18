from datetime import datetime, timezone
from typing import Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.ai.content_generator import evaluate_short_answer, generate_quiz
from app.database.session import get_db
from app.models.models import (
    QuizAttempt,
    QuizQuestion,
    StudentAnswer,
    UploadedDocument,
    User,
)
from app.schemas.schemas import (
    QuizAttemptSummary,
    QuizGenerateRequest,
    QuizQuestionClient,
    QuizQuestionReview,
    QuizResultResponse,
    QuizStartResponse,
    QuizSubmitRequest,
)
from app.services.analytics_service import update_performance_after_quiz
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/api/quizzes", tags=["AI Quizzes"])


@router.post("/generate", response_model=QuizStartResponse, status_code=status.HTTP_201_CREATED)
def create_quiz(
    payload: QuizGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.id == payload.document_id, UploadedDocument.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study document not found.")

    generated_questions, is_demo, _ = generate_quiz(
        document_text=doc.extracted_text,
        filename=doc.original_filename,
        topics=doc.topics_json or [],
        num_questions=payload.num_questions,
        difficulty=payload.difficulty,
        target_topic=payload.topic,
        question_type=payload.question_type,
    )

    topic_label = payload.topic or "All Topics"
    attempt = QuizAttempt(
        user_id=current_user.id,
        document_id=doc.id,
        title=f"{doc.original_filename} — {topic_label} Quiz",
        topic=topic_label,
        difficulty=payload.difficulty,
        question_type=payload.question_type,
        total_questions=len(generated_questions),
        status="in_progress",
        is_demo=is_demo,
    )
    db.add(attempt)
    db.flush()

    q_models: List[QuizQuestion] = []
    for idx, item in enumerate(generated_questions, start=1):
        q = QuizQuestion(
            user_id=current_user.id,
            document_id=doc.id,
            attempt_id=attempt.id,
            question_order=idx,
            question_type=item["question_type"],
            question_text=item["question_text"],
            options_json=item["options"],
            correct_answer=item["correct_answer"],
            explanation=item["explanation"],
            topic=item["topic"],
            difficulty=item["difficulty"],
        )
        db.add(q)
        q_models.append(q)

    db.commit()
    db.refresh(attempt)
    for q in q_models:
        db.refresh(q)

    return QuizStartResponse(
        attempt_id=attempt.id,
        document_id=doc.id,
        document_name=doc.original_filename,
        title=attempt.title,
        topic=attempt.topic,
        difficulty=attempt.difficulty,
        question_type=attempt.question_type,
        total_questions=attempt.total_questions,
        status=attempt.status,
        is_demo=attempt.is_demo,
        questions=[
            QuizQuestionClient(
                id=q.id,
                question_order=q.question_order,
                question_type=q.question_type,
                question_text=q.question_text,
                options=q.options_json or [],
                topic=q.topic,
                difficulty=q.difficulty,
            )
            for q in q_models
        ],
        created_at=attempt.created_at,
    )


@router.get("", response_model=List[QuizAttemptSummary])
def list_quiz_attempts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(QuizAttempt, UploadedDocument.original_filename)
        .join(UploadedDocument, QuizAttempt.document_id == UploadedDocument.id)
        .filter(QuizAttempt.user_id == current_user.id)
        .order_by(QuizAttempt.created_at.desc())
        .all()
    )
    return [
        QuizAttemptSummary(
            attempt_id=att.id,
            document_id=att.document_id,
            document_name=doc_name,
            title=att.title,
            topic=att.topic,
            difficulty=att.difficulty,
            question_type=att.question_type,
            total_questions=att.total_questions,
            correct_count=att.correct_count,
            score_percentage=round(att.score_percentage, 1),
            status=att.status,
            is_demo=att.is_demo,
            created_at=att.created_at,
            completed_at=att.completed_at,
        )
        for att, doc_name in rows
    ]


@router.get("/{attempt_id}")
def get_quiz_attempt(
    attempt_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = (
        db.query(QuizAttempt, UploadedDocument.original_filename)
        .join(UploadedDocument, QuizAttempt.document_id == UploadedDocument.id)
        .filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz attempt not found.")

    attempt, doc_name = row
    questions = (
        db.query(QuizQuestion)
        .filter(QuizQuestion.attempt_id == attempt.id)
        .order_by(QuizQuestion.question_order.asc())
        .all()
    )

    if attempt.status == "in_progress":
        return QuizStartResponse(
            attempt_id=attempt.id,
            document_id=attempt.document_id,
            document_name=doc_name,
            title=attempt.title,
            topic=attempt.topic,
            difficulty=attempt.difficulty,
            question_type=attempt.question_type,
            total_questions=attempt.total_questions,
            status=attempt.status,
            is_demo=attempt.is_demo,
            questions=[
                QuizQuestionClient(
                    id=q.id,
                    question_order=q.question_order,
                    question_type=q.question_type,
                    question_text=q.question_text,
                    options=q.options_json or [],
                    topic=q.topic,
                    difficulty=q.difficulty,
                )
                for q in questions
            ],
            created_at=attempt.created_at,
        )

    answers = (
        db.query(StudentAnswer)
        .filter(StudentAnswer.attempt_id == attempt.id)
        .all()
    )
    ans_by_qid = {a.question_id: a for a in answers}

    review = []
    for q in questions:
        ans = ans_by_qid.get(q.id)
        review.append(
            QuizQuestionReview(
                id=q.id,
                question_order=q.question_order,
                question_type=q.question_type,
                question_text=q.question_text,
                options=q.options_json or [],
                topic=q.topic,
                difficulty=q.difficulty,
                correct_answer=q.correct_answer,
                selected_answer=ans.selected_answer if ans else "",
                is_correct=ans.is_correct if ans else False,
                explanation=q.explanation,
                feedback=ans.feedback if ans else "",
            )
        )

    return QuizResultResponse(
        attempt_id=attempt.id,
        document_id=attempt.document_id,
        document_name=doc_name,
        title=attempt.title,
        topic=attempt.topic,
        difficulty=attempt.difficulty,
        question_type=attempt.question_type,
        total_questions=attempt.total_questions,
        correct_count=attempt.correct_count,
        score_percentage=round(attempt.score_percentage, 1),
        status=attempt.status,
        time_spent_seconds=attempt.time_spent_seconds,
        is_demo=attempt.is_demo,
        report=attempt.report_json or {},
        review=review,
        completed_at=attempt.completed_at,
    )


@router.post("/{attempt_id}/submit", response_model=QuizResultResponse)
def submit_quiz(
    attempt_id: int,
    payload: QuizSubmitRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = (
        db.query(QuizAttempt, UploadedDocument.original_filename)
        .join(UploadedDocument, QuizAttempt.document_id == UploadedDocument.id)
        .filter(QuizAttempt.id == attempt_id, QuizAttempt.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Quiz attempt not found.")

    attempt, doc_name = row
    if attempt.status == "completed":
        return get_quiz_attempt(attempt_id, db=db, current_user=current_user)

    questions = (
        db.query(QuizQuestion)
        .filter(QuizQuestion.attempt_id == attempt.id)
        .order_by(QuizQuestion.question_order.asc())
        .all()
    )
    submitted_map: Dict[int, str] = {a.question_id: a.selected_answer for a in payload.answers}

    correct_count = 0
    topic_breakdown: Dict[str, Dict[str, int]] = {}
    graded_items = []
    review: List[QuizQuestionReview] = []

    for q in questions:
        selected = (submitted_map.get(q.id) or "").strip()
        if q.question_type in ("mcq", "true_false"):
            is_correct = selected.lower() == q.correct_answer.strip().lower()
            feedback = (
                "Correct!"
                if is_correct
                else f"Incorrect. Correct answer: {q.correct_answer}."
            )
        else:
            is_correct, feedback = evaluate_short_answer(
                question_text=q.question_text,
                model_answer=q.correct_answer,
                student_answer=selected,
            )

        if is_correct:
            correct_count += 1

        topic_stats = topic_breakdown.setdefault(q.topic, {"total": 0, "correct": 0})
        topic_stats["total"] += 1
        if is_correct:
            topic_stats["correct"] += 1

        ans_row = StudentAnswer(
            user_id=current_user.id,
            attempt_id=attempt.id,
            question_id=q.id,
            selected_answer=selected or "(No answer)",
            is_correct=is_correct,
            feedback=feedback,
        )
        db.add(ans_row)

        graded_items.append({"topic": q.topic, "is_correct": is_correct})
        review.append(
            QuizQuestionReview(
                id=q.id,
                question_order=q.question_order,
                question_type=q.question_type,
                question_text=q.question_text,
                options=q.options_json or [],
                topic=q.topic,
                difficulty=q.difficulty,
                correct_answer=q.correct_answer,
                selected_answer=selected or "(No answer)",
                is_correct=is_correct,
                explanation=q.explanation,
                feedback=feedback,
            )
        )

    total_q = max(1, len(questions))
    score_pct = round((correct_count / total_q) * 100.0, 1)

    topic_summary = []
    weak_areas = []
    strong_areas = []
    for t_name, stats in topic_breakdown.items():
        acc = round((stats["correct"] / max(1, stats["total"])) * 100.0, 1)
        topic_summary.append({"topic": t_name, "correct": stats["correct"], "total": stats["total"], "accuracy": acc})
        if acc >= 75:
            strong_areas.append(t_name)
        elif acc < 60:
            weak_areas.append(t_name)

    if score_pct >= 80:
        summary_verdict = "Excellent mastery! You are well prepared on this material."
    elif score_pct >= 60:
        summary_verdict = "Good progress. Review the missed explanations below to strengthen weak areas."
    else:
        summary_verdict = "Additional revision recommended. Revisit the AI summary and flashcards for missed topics."

    report = {
        "verdict": summary_verdict,
        "topic_breakdown": topic_summary,
        "strong_areas": strong_areas,
        "weak_areas": weak_areas,
    }

    attempt.correct_count = correct_count
    attempt.score_percentage = score_pct
    attempt.status = "completed"
    attempt.time_spent_seconds = payload.time_spent_seconds
    attempt.report_json = report
    attempt.completed_at = datetime.now(timezone.utc)

    db.commit()
    db.refresh(attempt)

    # Update persistent topic-wise PerformanceRecord & StudyProgress
    update_performance_after_quiz(
        db=db,
        user_id=current_user.id,
        document_id=attempt.document_id,
        graded_items=graded_items,
        time_spent_seconds=payload.time_spent_seconds,
    )

    return QuizResultResponse(
        attempt_id=attempt.id,
        document_id=attempt.document_id,
        document_name=doc_name,
        title=attempt.title,
        topic=attempt.topic,
        difficulty=attempt.difficulty,
        question_type=attempt.question_type,
        total_questions=attempt.total_questions,
        correct_count=attempt.correct_count,
        score_percentage=attempt.score_percentage,
        status=attempt.status,
        time_spent_seconds=attempt.time_spent_seconds,
        is_demo=attempt.is_demo,
        report=report,
        review=review,
        completed_at=attempt.completed_at,
    )
