from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.ai.content_generator import generate_summary
from app.database.session import get_db
from app.models.models import GeneratedSummary, UploadedDocument, User
from app.schemas.schemas import SummaryContent, SummaryGenerateRequest, SummaryResponse
from app.services.analytics_service import record_study_progress
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/api/summaries", tags=["AI Summaries"])


def _to_summary_response(summary: GeneratedSummary, doc_name: str) -> SummaryResponse:
    return SummaryResponse(
        id=summary.id,
        document_id=summary.document_id,
        document_name=doc_name,
        mode=summary.mode,
        title=summary.title,
        content=SummaryContent(**summary.content_json),
        plain_text=summary.plain_text,
        is_demo=summary.is_demo,
        model_used=summary.model_used,
        created_at=summary.created_at,
        updated_at=summary.updated_at,
    )


@router.post("/generate", response_model=SummaryResponse, status_code=status.HTTP_201_CREATED)
def create_or_regenerate_summary(
    payload: SummaryGenerateRequest,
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

    existing = (
        db.query(GeneratedSummary)
        .filter(
            GeneratedSummary.user_id == current_user.id,
            GeneratedSummary.document_id == doc.id,
            GeneratedSummary.mode == payload.mode,
        )
        .first()
    )
    if existing and not payload.regenerate:
        return _to_summary_response(existing, doc.original_filename)

    title, content_dict, plain_text, is_demo, model_used = generate_summary(
        document_text=doc.extracted_text,
        filename=doc.original_filename,
        topics=doc.topics_json or [],
        mode=payload.mode,
    )

    if existing:
        existing.title = title
        existing.content_json = content_dict
        existing.plain_text = plain_text
        existing.is_demo = is_demo
        existing.model_used = model_used
        summary = existing
    else:
        summary = GeneratedSummary(
            user_id=current_user.id,
            document_id=doc.id,
            mode=payload.mode,
            title=title,
            content_json=content_dict,
            plain_text=plain_text,
            is_demo=is_demo,
            model_used=model_used,
        )
        db.add(summary)

    first_topic = (doc.topics_json or ["General"])[0]
    record_study_progress(db, current_user.id, first_topic, document_id=doc.id, add_minutes=5)
    db.commit()
    db.refresh(summary)
    return _to_summary_response(summary, doc.original_filename)


@router.get("", response_model=List[SummaryResponse])
def list_summaries(
    document_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(GeneratedSummary, UploadedDocument.original_filename)
        .join(UploadedDocument, GeneratedSummary.document_id == UploadedDocument.id)
        .filter(GeneratedSummary.user_id == current_user.id)
    )
    if document_id is not None:
        query = query.filter(GeneratedSummary.document_id == document_id)
    rows = query.order_by(GeneratedSummary.updated_at.desc()).all()
    return [_to_summary_response(s, doc_name) for s, doc_name in rows]


@router.delete("/{summary_id}")
def delete_summary(
    summary_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    summary = (
        db.query(GeneratedSummary)
        .filter(GeneratedSummary.id == summary_id, GeneratedSummary.user_id == current_user.id)
        .first()
    )
    if not summary:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Summary not found.")
    db.delete(summary)
    db.commit()
    return {"message": "Summary deleted."}
