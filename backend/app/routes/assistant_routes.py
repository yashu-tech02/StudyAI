from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.ai.content_generator import answer_study_question
from app.database.session import get_db
from app.models.models import ChatMessage, UploadedDocument, User
from app.schemas.schemas import ChatMessageResponse, ChatRequest
from app.services.analytics_service import record_study_progress
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/api/assistant", tags=["AI Study Assistant"])


@router.post("/chat", response_model=ChatMessageResponse, status_code=status.HTTP_201_CREATED)
def send_chat_message(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = None
    if payload.document_id is not None:
        doc = (
            db.query(UploadedDocument)
            .filter(UploadedDocument.id == payload.document_id, UploadedDocument.user_id == current_user.id)
            .first()
        )
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected study document not found.")

    user_msg = ChatMessage(
        user_id=current_user.id,
        document_id=doc.id if doc else None,
        role="user",
        content=payload.message.strip(),
        source_reference=doc.original_filename if doc else "",
        is_demo=False,
    )
    db.add(user_msg)
    db.flush()

    recent_history_rows = (
        db.query(ChatMessage)
        .filter(
            ChatMessage.user_id == current_user.id,
            ChatMessage.is_demo.is_(False),
        )
        .order_by(ChatMessage.created_at.desc())
        .limit(8)
        .all()
    )
    history = [{"role": m.role, "content": m.content} for m in reversed(recent_history_rows)]

    reply_text, source_ref, is_demo, _ = answer_study_question(
        question=payload.message.strip(),
        document_text=doc.extracted_text if doc else None,
        document_name=doc.original_filename if doc else None,
        history=history,
    )

    assistant_msg = ChatMessage(
        user_id=current_user.id,
        document_id=doc.id if doc else None,
        role="assistant",
        content=reply_text,
        source_reference=source_ref,
        is_demo=is_demo,
    )
    db.add(assistant_msg)

    if doc:
        first_topic = (doc.topics_json or ["General"])[0]
        record_study_progress(db, current_user.id, first_topic, document_id=doc.id, add_minutes=2)

    db.commit()
    db.refresh(assistant_msg)

    return ChatMessageResponse(
        id=assistant_msg.id,
        document_id=assistant_msg.document_id,
        document_name=doc.original_filename if doc else None,
        role=assistant_msg.role,
        content=assistant_msg.content,
        source_reference=assistant_msg.source_reference,
        is_demo=assistant_msg.is_demo,
        created_at=assistant_msg.created_at,
    )


@router.get("/history", response_model=List[ChatMessageResponse])
def get_chat_history(
    document_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(ChatMessage, UploadedDocument.original_filename)
        .outerjoin(UploadedDocument, ChatMessage.document_id == UploadedDocument.id)
        .filter(ChatMessage.user_id == current_user.id)
    )
    if document_id is not None:
        query = query.filter(ChatMessage.document_id == document_id)

    rows = query.order_by(ChatMessage.created_at.asc(), ChatMessage.id.asc()).all()
    return [
        ChatMessageResponse(
            id=msg.id,
            document_id=msg.document_id,
            document_name=doc_name,
            role=msg.role,
            content=msg.content,
            source_reference=msg.source_reference,
            is_demo=msg.is_demo,
            created_at=msg.created_at,
        )
        for msg, doc_name in rows
    ]


@router.delete("/history")
def clear_chat_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(ChatMessage).filter(ChatMessage.user_id == current_user.id).delete()
    db.commit()
    return {"message": "Conversation history cleared."}
