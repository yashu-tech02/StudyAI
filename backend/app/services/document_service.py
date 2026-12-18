import re
import uuid
from pathlib import Path
from typing import List, Tuple

import pymupdf
from docx import Document as DocxDocument
from fastapi import HTTPException, UploadFile, status
from pypdf import PdfReader

from app.config import get_settings

settings = get_settings()

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt"}


def sanitize_filename(filename: str) -> str:
    name = Path(filename).name
    name = re.sub(r"[^a-zA-Z0-9._-]", "_", name)
    return name[:180] or "document"


def extract_text_from_pdf(file_path: Path) -> Tuple[str, int]:
    """Extract text from PDF using PyMuPDF, falling back to pypdf if needed."""
    text_parts: List[str] = []
    page_count = 1
    try:
        with pymupdf.open(str(file_path)) as doc:
            page_count = max(len(doc), 1)
            for idx, page in enumerate(doc, start=1):
                page_text = page.get_text("text") or ""
                if page_text.strip():
                    text_parts.append(f"[Page {idx}]\n{page_text.strip()}")
    except Exception:
        text_parts = []

    if not text_parts:
        try:
            reader = PdfReader(str(file_path))
            page_count = max(len(reader.pages), 1)
            for idx, page in enumerate(reader.pages, start=1):
                page_text = page.extract_text() or ""
                if page_text.strip():
                    text_parts.append(f"[Page {idx}]\n{page_text.strip()}")
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Could not read PDF file. Ensure it is not corrupted or password-protected ({exc}).",
            )

    return "\n\n".join(text_parts), page_count


def extract_text_from_docx(file_path: Path) -> Tuple[str, int]:
    try:
        doc = DocxDocument(str(file_path))
        paragraphs: List[str] = []
        for para in doc.paragraphs:
            text = para.text.strip()
            if text:
                paragraphs.append(text)
        for table in doc.tables:
            for row in table.rows:
                cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
                if cells:
                    paragraphs.append(" | ".join(cells))
        combined = "\n".join(paragraphs)
        estimated_pages = max(1, len(combined.split()) // 350 + 1)
        return combined, estimated_pages
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not read DOCX file ({exc}).",
        )


def extract_text_from_txt(file_path: Path) -> Tuple[str, int]:
    raw = file_path.read_bytes()
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            text = raw.decode(encoding)
            estimated_pages = max(1, len(text.split()) // 350 + 1)
            return text, estimated_pages
        except UnicodeDecodeError:
            continue
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Could not decode text file. Please upload UTF-8 encoded text.",
    )


def preprocess_text(raw_text: str) -> str:
    text = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_topics_from_text(text: str, filename: str) -> List[str]:
    """Identify likely chapter/section headings or key topics directly from document text."""
    topics: List[str] = []
    seen = set()

    for line in text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("[Page "):
            continue
        # Match chapter/module/unit/numbered headings or short title-like lines
        is_heading = bool(
            re.match(r"^(chapter|unit|module|section|part|topic)\s+[\divx]+[:.\-\s]+.+", stripped, re.IGNORECASE)
            or re.match(r"^\d+(\.\d+)*[.)]\s+[A-Z][A-Za-z0-9 ,\-()/:]{3,70}$", stripped)
            or (
                4 <= len(stripped) <= 65
                and not stripped.endswith((".", ",", ";"))
                and sum(1 for c in stripped if c.isupper()) >= 2
                and len(stripped.split()) <= 8
                and stripped.istitle()
            )
        )
        if is_heading:
            clean = re.sub(r"\s+", " ", stripped).strip(" :-")
            key = clean.lower()
            if key not in seen and len(clean) >= 4:
                seen.add(key)
                topics.append(clean[:100])
        if len(topics) >= 8:
            break

    if not topics:
        base_name = Path(filename).stem.replace("_", " ").replace("-", " ").strip()
        topics = [base_name.title() if base_name else "Core Concepts"]

    return topics


async def save_and_extract_document(upload_file: UploadFile, user_id: int) -> dict:
    if not upload_file.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No file selected.")

    original_filename = Path(upload_file.filename).name
    ext = Path(original_filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file format '{ext}'. Allowed formats: PDF, DOCX, TXT.",
        )

    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    contents = await upload_file.read()
    file_size = len(contents)

    if file_size == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The uploaded file is empty.")
    if file_size > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the maximum limit of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )

    user_dir = Path(settings.UPLOAD_DIR) / f"user_{user_id}"
    user_dir.mkdir(parents=True, exist_ok=True)
    unique_name = f"{uuid.uuid4().hex[:12]}_{sanitize_filename(original_filename)}"
    saved_path = user_dir / unique_name
    saved_path.write_bytes(contents)

    try:
        if ext == ".pdf":
            raw_text, page_count = extract_text_from_pdf(saved_path)
        elif ext == ".docx":
            raw_text, page_count = extract_text_from_docx(saved_path)
        else:
            raw_text, page_count = extract_text_from_txt(saved_path)
    except HTTPException:
        saved_path.unlink(missing_ok=True)
        raise

    cleaned_text = preprocess_text(raw_text)
    if not cleaned_text or len(cleaned_text) < 20:
        saved_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No readable text could be extracted from this file. If it is a scanned image PDF, please upload a text-based PDF, DOCX, or TXT file.",
        )

    word_count = len(cleaned_text.split())
    topics = extract_topics_from_text(cleaned_text, original_filename)

    return {
        "filename": unique_name,
        "original_filename": original_filename,
        "file_type": ext.lstrip(".").upper(),
        "file_size_bytes": file_size,
        "file_path": str(saved_path),
        "extracted_text": cleaned_text,
        "word_count": word_count,
        "page_count": page_count,
        "topics": topics,
    }


def find_relevant_excerpts(text: str, query: str, max_chars: int = 8000) -> Tuple[str, str]:
    """Select the most relevant paragraphs from a document for a user query or topic."""
    if len(text) <= max_chars:
        return text, "Full document"

    paragraphs = [p.strip() for p in text.split("\n\n") if p.strip()]
    query_terms = [t.lower() for t in re.findall(r"[a-zA-Z0-9]{3,}", query)]

    scored: List[Tuple[int, int, str]] = []
    for idx, para in enumerate(paragraphs):
        lower = para.lower()
        score = sum(lower.count(term) for term in query_terms)
        scored.append((score, idx, para))

    scored.sort(key=lambda x: (-x[0], x[1]))
    chosen = []
    total_len = 0
    top_indices = []
    for score, idx, para in scored:
        if total_len + len(para) + 2 > max_chars and chosen:
            break
        chosen.append((idx, para))
        top_indices.append(idx + 1)
        total_len += len(para) + 2

    chosen.sort(key=lambda x: x[0])
    excerpt = "\n\n".join(p for _, p in chosen)
    section_ref = f"Sections {', '.join(str(i) for i in sorted(top_indices)[:4])}" if top_indices else "Document Excerpt"
    return excerpt, section_ref
