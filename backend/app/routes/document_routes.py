from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.models import UploadedDocument, User
from app.schemas.schemas import DocumentDetailResponse, DocumentResponse
from app.services.auth_service import get_current_user
from app.services.document_service import save_and_extract_document

router = APIRouter(prefix="/api/documents", tags=["Study Materials"])


def _to_document_response(doc: UploadedDocument) -> DocumentResponse:
    preview = doc.extracted_text[:600] + ("..." if len(doc.extracted_text) > 600 else "")
    return DocumentResponse(
        id=doc.id,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        file_size_bytes=doc.file_size_bytes,
        word_count=doc.word_count,
        page_count=doc.page_count,
        topics=doc.topics_json or [],
        status=doc.status,
        preview_text=preview,
        created_at=doc.created_at,
    )


@router.post("/upload", response_model=DocumentDetailResponse, status_code=status.HTTP_201_CREATED)
async def upload_study_material(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    extracted = await save_and_extract_document(file, current_user.id)
    doc = UploadedDocument(
        user_id=current_user.id,
        filename=extracted["filename"],
        original_filename=extracted["original_filename"],
        file_type=extracted["file_type"],
        file_size_bytes=extracted["file_size_bytes"],
        file_path=extracted["file_path"],
        extracted_text=extracted["extracted_text"],
        word_count=extracted["word_count"],
        page_count=extracted["page_count"],
        topics_json=extracted["topics"],
        status="processed",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    preview = doc.extracted_text[:600] + ("..." if len(doc.extracted_text) > 600 else "")
    return DocumentDetailResponse(
        id=doc.id,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        file_size_bytes=doc.file_size_bytes,
        word_count=doc.word_count,
        page_count=doc.page_count,
        topics=doc.topics_json or [],
        status=doc.status,
        preview_text=preview,
        extracted_text=doc.extracted_text,
        created_at=doc.created_at,
    )


@router.get("", response_model=List[DocumentResponse])
def list_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    docs = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.user_id == current_user.id)
        .order_by(UploadedDocument.created_at.desc())
        .all()
    )
    return [_to_document_response(d) for d in docs]


@router.get("/{document_id}", response_model=DocumentDetailResponse)
def get_document_detail(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.id == document_id, UploadedDocument.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    preview = doc.extracted_text[:600] + ("..." if len(doc.extracted_text) > 600 else "")
    return DocumentDetailResponse(
        id=doc.id,
        original_filename=doc.original_filename,
        file_type=doc.file_type,
        file_size_bytes=doc.file_size_bytes,
        word_count=doc.word_count,
        page_count=doc.page_count,
        topics=doc.topics_json or [],
        status=doc.status,
        preview_text=preview,
        extracted_text=doc.extracted_text,
        created_at=doc.created_at,
    )


@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    doc = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.id == document_id, UploadedDocument.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")

    try:
        Path(doc.file_path).unlink(missing_ok=True)
    except Exception:
        pass

    db.delete(doc)
    db.commit()
    return {"message": f"Deleted '{doc.original_filename}' and its associated study content."}
