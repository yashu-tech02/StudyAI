from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.ai.content_generator import generate_flashcards
from app.database.session import get_db
from app.models.models import Flashcard, UploadedDocument, User
from app.schemas.schemas import (
    FlashcardGenerateRequest,
    FlashcardResponse,
    FlashcardUpdateRequest,
)
from app.services.analytics_service import record_study_progress
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/api/flashcards", tags=["Flashcards"])


def _to_flashcard_response(card: Flashcard, doc_name: str) -> FlashcardResponse:
    return FlashcardResponse(
        id=card.id,
        document_id=card.document_id,
        document_name=doc_name,
        question=card.question,
        answer=card.answer,
        topic=card.topic,
        difficulty=card.difficulty,
        mastery_status=card.mastery_status,
        review_count=card.review_count,
        is_completed=card.is_completed,
        is_demo=card.is_demo,
        last_reviewed_at=card.last_reviewed_at,
        created_at=card.created_at,
    )


@router.post("/generate", response_model=List[FlashcardResponse], status_code=status.HTTP_201_CREATED)
def create_flashcards(
    payload: FlashcardGenerateRequest,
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

    generated_items, is_demo, _ = generate_flashcards(
        document_text=doc.extracted_text,
        filename=doc.original_filename,
        topics=doc.topics_json or [],
        count=payload.count,
        target_topic=payload.topic,
        difficulty=payload.difficulty or "mixed",
    )

    created_cards: List[Flashcard] = []
    for item in generated_items:
        card = Flashcard(
            user_id=current_user.id,
            document_id=doc.id,
            question=item["question"],
            answer=item["answer"],
            topic=item["topic"],
            difficulty=item["difficulty"],
            mastery_status="new",
            review_count=0,
            is_completed=False,
            is_demo=is_demo,
        )
        db.add(card)
        created_cards.append(card)

    db.commit()
    for c in created_cards:
        db.refresh(c)
    return [_to_flashcard_response(c, doc.original_filename) for c in created_cards]


@router.get("", response_model=List[FlashcardResponse])
def list_flashcards(
    document_id: Optional[int] = Query(default=None),
    mastery_status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(Flashcard, UploadedDocument.original_filename)
        .join(UploadedDocument, Flashcard.document_id == UploadedDocument.id)
        .filter(Flashcard.user_id == current_user.id)
    )
    if document_id is not None:
        query = query.filter(Flashcard.document_id == document_id)
    if mastery_status:
        query = query.filter(Flashcard.mastery_status == mastery_status)

    rows = query.order_by(Flashcard.created_at.desc(), Flashcard.id.asc()).all()
    return [_to_flashcard_response(c, doc_name) for c, doc_name in rows]


@router.patch("/{flashcard_id}", response_model=FlashcardResponse)
def update_flashcard_status(
    flashcard_id: int,
    payload: FlashcardUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    row = (
        db.query(Flashcard, UploadedDocument.original_filename)
        .join(UploadedDocument, Flashcard.document_id == UploadedDocument.id)
        .filter(Flashcard.id == flashcard_id, Flashcard.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flashcard not found.")

    card, doc_name = row
    was_completed = card.is_completed
    card.mastery_status = payload.mastery_status
    card.review_count = (card.review_count or 0) + 1
    card.last_reviewed_at = datetime.now(timezone.utc)
    if payload.is_completed is not None:
        card.is_completed = payload.is_completed
    elif payload.mastery_status == "easy":
        card.is_completed = True
    elif payload.mastery_status == "difficult":
        card.is_completed = False

    mastered_delta = 1 if (card.is_completed and not was_completed) else 0
    record_study_progress(
        db,
        user_id=current_user.id,
        topic=card.topic,
        document_id=card.document_id,
        add_minutes=1,
        add_flashcards_reviewed=1,
        add_flashcards_mastered=mastered_delta,
    )

    db.commit()
    db.refresh(card)
    return _to_flashcard_response(card, doc_name)


@router.delete("/{flashcard_id}")
def delete_flashcard(
    flashcard_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    card = (
        db.query(Flashcard)
        .filter(Flashcard.id == flashcard_id, Flashcard.user_id == current_user.id)
        .first()
    )
    if not card:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Flashcard not found.")
    db.delete(card)
    db.commit()
    return {"message": "Flashcard deleted."}
