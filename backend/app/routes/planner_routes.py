from datetime import date, datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.models import StudySchedule, StudyTask, User
from app.schemas.schemas import (
    StudyScheduleCreateRequest,
    StudyScheduleResponse,
    StudyTaskCreateRequest,
    StudyTaskResponse,
    StudyTaskUpdateRequest,
)
from app.services.analytics_service import record_study_progress
from app.services.auth_service import get_current_user
from app.services.scheduler_service import generate_study_tasks_for_schedule

router = APIRouter(prefix="/api/planner", tags=["Study Planner"])


def _to_task_response(task: StudyTask) -> StudyTaskResponse:
    return StudyTaskResponse(
        id=task.id,
        schedule_id=task.schedule_id,
        scheduled_date=task.scheduled_date,
        time_slot=task.time_slot,
        subject=task.subject,
        topic=task.topic,
        task_type=task.task_type,
        difficulty=task.difficulty,
        duration_minutes=task.duration_minutes,
        priority_reason=task.priority_reason,
        is_completed=task.is_completed,
        completed_at=task.completed_at,
    )


def _to_schedule_response(schedule: StudySchedule, tasks: List[StudyTask]) -> StudyScheduleResponse:
    completed = sum(1 for t in tasks if t.is_completed)
    return StudyScheduleResponse(
        id=schedule.id,
        title=schedule.title,
        exam_date=schedule.exam_date,
        subjects=schedule.subjects_json or [],
        topics_config=schedule.topics_config_json or [],
        available_hours_per_day=schedule.available_hours_per_day,
        preferred_study_time=schedule.preferred_study_time,
        total_tasks=len(tasks),
        completed_tasks=completed,
        tasks=[_to_task_response(t) for t in tasks],
        created_at=schedule.created_at,
    )


@router.post("/schedules", response_model=StudyScheduleResponse, status_code=status.HTTP_201_CREATED)
def create_study_schedule(
    payload: StudyScheduleCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.exam_date < date.today():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Examination date must be today or a future date.",
        )

    topics_dicts = [t.model_dump() for t in payload.topics]
    schedule = StudySchedule(
        user_id=current_user.id,
        title=payload.title.strip() or "Exam Preparation Plan",
        exam_date=payload.exam_date,
        subjects_json=[s.strip() for s in payload.subjects if s.strip()],
        topics_config_json=topics_dicts,
        available_hours_per_day=payload.available_hours_per_day,
        preferred_study_time=payload.preferred_study_time.strip(),
    )
    db.add(schedule)
    db.commit()
    db.refresh(schedule)

    tasks = generate_study_tasks_for_schedule(
        db=db,
        user_id=current_user.id,
        schedule=schedule,
        topics_config=topics_dicts,
    )
    return _to_schedule_response(schedule, tasks)


@router.get("/schedules", response_model=List[StudyScheduleResponse])
def list_schedules(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    schedules = (
        db.query(StudySchedule)
        .filter(StudySchedule.user_id == current_user.id)
        .order_by(StudySchedule.created_at.desc())
        .all()
    )
    result = []
    for sched in schedules:
        tasks = (
            db.query(StudyTask)
            .filter(StudyTask.schedule_id == sched.id, StudyTask.user_id == current_user.id)
            .order_by(StudyTask.scheduled_date.asc(), StudyTask.id.asc())
            .all()
        )
        result.append(_to_schedule_response(sched, tasks))
    return result


@router.post("/schedules/{schedule_id}/tasks", response_model=StudyTaskResponse, status_code=status.HTTP_201_CREATED)
def add_custom_task(
    schedule_id: int,
    payload: StudyTaskCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sched = (
        db.query(StudySchedule)
        .filter(StudySchedule.id == schedule_id, StudySchedule.user_id == current_user.id)
        .first()
    )
    if not sched:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study schedule not found.")

    task = StudyTask(
        user_id=current_user.id,
        schedule_id=sched.id,
        scheduled_date=payload.scheduled_date,
        time_slot=payload.time_slot,
        subject=payload.subject.strip(),
        topic=payload.topic.strip(),
        task_type=payload.task_type,
        difficulty=payload.difficulty,
        duration_minutes=payload.duration_minutes,
        priority_reason="Custom study session",
        is_completed=False,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return _to_task_response(task)


@router.patch("/tasks/{task_id}", response_model=StudyTaskResponse)
def update_study_task(
    task_id: int,
    payload: StudyTaskUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = (
        db.query(StudyTask)
        .filter(StudyTask.id == task_id, StudyTask.user_id == current_user.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study task not found.")

    was_completed = task.is_completed
    if payload.scheduled_date is not None:
        task.scheduled_date = payload.scheduled_date
    if payload.time_slot is not None:
        task.time_slot = payload.time_slot.strip()
    if payload.subject is not None:
        task.subject = payload.subject.strip()
    if payload.topic is not None:
        task.topic = payload.topic.strip()
    if payload.duration_minutes is not None:
        task.duration_minutes = payload.duration_minutes
    if payload.difficulty is not None:
        task.difficulty = payload.difficulty
    if payload.is_completed is not None:
        task.is_completed = payload.is_completed
        task.completed_at = datetime.now(timezone.utc) if payload.is_completed else None
        if payload.is_completed and not was_completed:
            record_study_progress(
                db,
                user_id=current_user.id,
                topic=task.topic,
                add_minutes=task.duration_minutes,
                add_tasks=1,
            )

    db.commit()
    db.refresh(task)
    return _to_task_response(task)


@router.delete("/tasks/{task_id}")
def delete_study_task(
    task_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    task = (
        db.query(StudyTask)
        .filter(StudyTask.id == task_id, StudyTask.user_id == current_user.id)
        .first()
    )
    if not task:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study task not found.")
    db.delete(task)
    db.commit()
    return {"message": "Task deleted."}


@router.delete("/schedules/{schedule_id}")
def delete_schedule(
    schedule_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sched = (
        db.query(StudySchedule)
        .filter(StudySchedule.id == schedule_id, StudySchedule.user_id == current_user.id)
        .first()
    )
    if not sched:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Study schedule not found.")
    db.delete(sched)
    db.commit()
    return {"message": "Study schedule deleted."}
