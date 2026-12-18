import io
import os
import sys
from datetime import date, timedelta
from pathlib import Path

import pymupdf
from docx import Document as DocxDocument
import pytest
from fastapi.testclient import TestClient

# Ensure backend directory is on path and use an isolated test database
BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

TEST_DB_PATH = BACKEND_DIR / "test_studyai.db"
if TEST_DB_PATH.exists():
    TEST_DB_PATH.unlink()

os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["AI_PROVIDER"] = "demo"
os.environ["SMTP_HOST"] = ""
os.environ["SMTP_USERNAME"] = ""
os.environ["SMTP_PASSWORD"] = ""

from app.database.session import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as c:
        yield c
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()


def _create_sample_pdf_bytes() -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text(
        (50, 50),
        (
            "Chapter 1: First Law of Thermodynamics\n"
            "Thermodynamics: Thermodynamics is the science of energy, heat, work, and system properties.\n"
            "Conservation of Energy: Energy cannot be created or destroyed; it only changes forms during a process.\n"
            "Enthalpy: Enthalpy is defined as the sum of internal energy plus the product of pressure and volume.\n\n"
            "Chapter 2: Second Law of Thermodynamics\n"
            "Entropy: Entropy is a measure of molecular disorder and irreversibility in a thermodynamic process.\n"
            "Carnot Cycle: The Carnot cycle represents the most efficient reversible cycle operating between two thermal reservoirs.\n"
        ),
    )
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _create_sample_docx_bytes() -> bytes:
    doc = DocxDocument()
    doc.add_heading("Fluid Mechanics Notes", level=1)
    doc.add_paragraph("Viscosity: Viscosity is the internal resistance of a fluid to shear deformation.")
    doc.add_paragraph("Reynolds Number: Reynolds number predicts whether fluid flow is laminar or turbulent.")
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def test_health_and_auth_lifecycle(client: TestClient):
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    # Unauthenticated request rejected
    assert client.get("/api/documents").status_code == 401

    # Register Student A
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Meera Nair",
            "email": "meera@mech.edu",
            "password": "password123",
            "field_of_study": "Mechanical Engineering",
            "target_exam": "Thermodynamics Final",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    assert reg.json()["user"]["email"] == "meera@mech.edu"

    # Duplicate email rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Meera Duplicate",
            "email": "meera@mech.edu",
            "password": "password123",
        },
    )
    assert dup.status_code == 400

    # Login
    login = client.post("/api/auth/login", json={"email": "meera@mech.edu", "password": "password123"})
    assert login.status_code == 200
    assert "access_token" in login.json()

    # Profile update
    headers = {"Authorization": f"Bearer {token}"}
    upd = client.put("/api/auth/me", json={"daily_study_goal_minutes": 180}, headers=headers)
    assert upd.status_code == 200
    assert upd.json()["daily_study_goal_minutes"] == 180

    # Request OTP for unknown email rejected (404)
    missing_otp = client.post(
        "/api/auth/forgot-password/request-otp",
        json={"email": "nobody@mech.edu"},
    )
    assert missing_otp.status_code == 404

    # Request OTP for registered email (no full name required)
    req_otp = client.post(
        "/api/auth/forgot-password/request-otp",
        json={"email": "meera@mech.edu"},
    )
    assert req_otp.status_code == 200
    otp_data = req_otp.json()
    assert otp_data["delivery_mode"] == "demo"
    otp_code = otp_data["demo_otp"]
    assert len(otp_code) == 6

    # Wrong OTP rejected
    wrong_otp = client.post(
        "/api/auth/forgot-password/verify-otp",
        json={"email": "meera@mech.edu", "otp": "000000" if otp_code != "000000" else "111111", "new_password": "newpassword123"},
    )
    assert wrong_otp.status_code == 400

    # Valid OTP updates password and login succeeds
    good_verify = client.post(
        "/api/auth/forgot-password/verify-otp",
        json={"email": "meera@mech.edu", "otp": otp_code, "new_password": "newpassword123"},
    )
    assert good_verify.status_code == 200
    assert (
        client.post("/api/auth/login", json={"email": "meera@mech.edu", "password": "newpassword123"}).status_code
        == 200
    )

    # Restore original password via OTP for second test
    restore_otp = client.post(
        "/api/auth/forgot-password/request-otp",
        json={"email": "meera@mech.edu"},
    ).json()["demo_otp"]
    client.post(
        "/api/auth/forgot-password/verify-otp",
        json={"email": "meera@mech.edu", "otp": restore_otp, "new_password": "password123"},
    )


def test_full_student_workflow_and_isolation(client: TestClient):
    # Login Student A
    token_a = client.post(
        "/api/auth/login", json={"email": "meera@mech.edu", "password": "password123"}
    ).json()["access_token"]
    headers_a = {"Authorization": f"Bearer {token_a}"}

    # Register Student B for isolation checks
    token_b = client.post(
        "/api/auth/register",
        json={
            "full_name": "Rahul Verma",
            "email": "rahul@mech.edu",
            "password": "password456",
        },
    ).json()["access_token"]
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Reject invalid file extension
    bad_upload = client.post(
        "/api/documents/upload",
        files={"file": ("malware.exe", b"binary", "application/octet-stream")},
        headers=headers_a,
    )
    assert bad_upload.status_code == 400

    # Upload PDF & DOCX
    pdf_res = client.post(
        "/api/documents/upload",
        files={"file": ("thermo_notes.pdf", _create_sample_pdf_bytes(), "application/pdf")},
        headers=headers_a,
    )
    assert pdf_res.status_code == 201
    doc_id = pdf_res.json()["id"]
    assert pdf_res.json()["file_type"] == "PDF"
    assert pdf_res.json()["word_count"] > 20

    docx_res = client.post(
        "/api/documents/upload",
        files={
            "file": (
                "fluid_mechanics.docx",
                _create_sample_docx_bytes(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
        headers=headers_a,
    )
    assert docx_res.status_code == 201
    assert docx_res.json()["file_type"] == "DOCX"

    # Isolation: Student B cannot see or access Student A's document
    assert len(client.get("/api/documents", headers=headers_b).json()) == 0
    assert client.get(f"/api/documents/{doc_id}", headers=headers_b).status_code == 404

    # Generate Quick Summary & Regenerate Exam Notes
    sum_res = client.post(
        "/api/summaries/generate",
        json={"document_id": doc_id, "mode": "quick", "regenerate": False},
        headers=headers_a,
    )
    assert sum_res.status_code == 201
    assert sum_res.json()["is_demo"] is True
    assert len(sum_res.json()["content"]["sections"]) >= 1

    exam_sum = client.post(
        "/api/summaries/generate",
        json={"document_id": doc_id, "mode": "exam_notes", "regenerate": True},
        headers=headers_a,
    )
    assert exam_sum.status_code == 201
    assert exam_sum.json()["mode"] == "exam_notes"

    # Generate & Update Flashcards
    fc_res = client.post(
        "/api/flashcards/generate",
        json={"document_id": doc_id, "count": 5, "difficulty": "mixed"},
        headers=headers_a,
    )
    assert fc_res.status_code == 201
    cards = fc_res.json()
    assert len(cards) == 5

    mark_res = client.patch(
        f"/api/flashcards/{cards[0]['id']}",
        json={"mastery_status": "easy", "is_completed": True},
        headers=headers_a,
    )
    assert mark_res.status_code == 200
    assert mark_res.json()["is_completed"] is True
    assert mark_res.json()["review_count"] == 1

    # Generate Quiz (mixed types) & Verify correct_answer not leaked before submission
    quiz_res = client.post(
        "/api/quizzes/generate",
        json={
            "document_id": doc_id,
            "num_questions": 4,
            "difficulty": "medium",
            "topic": "All Topics",
            "question_type": "mixed",
        },
        headers=headers_a,
    )
    assert quiz_res.status_code == 201
    quiz_data = quiz_res.json()
    attempt_id = quiz_data["attempt_id"]
    assert len(quiz_data["questions"]) == 4
    assert "correct_answer" not in quiz_data["questions"][0]

    # Submit Quiz
    answers_payload = [
        {
            "question_id": q["id"],
            "selected_answer": q["options"][0] if q["options"] else "Energy is conserved in processes",
        }
        for q in quiz_data["questions"]
    ]
    sub_res = client.post(
        f"/api/quizzes/{attempt_id}/submit",
        json={"answers": answers_payload, "time_spent_seconds": 45},
        headers=headers_a,
    )
    assert sub_res.status_code == 200
    result = sub_res.json()
    assert result["status"] == "completed"
    assert len(result["review"]) == 4
    assert "verdict" in result["report"]

    # Personalized Study Schedule
    exam_dt = (date.today() + timedelta(days=7)).isoformat()
    sched_res = client.post(
        "/api/planner/schedules",
        json={
            "title": "Thermo Exam Sprint",
            "exam_date": exam_dt,
            "subjects": ["Thermodynamics"],
            "topics": [
                {"subject": "Thermodynamics", "topic": "First Law", "difficulty": "medium"},
                {"subject": "Thermodynamics", "topic": "Entropy", "difficulty": "hard"},
            ],
            "available_hours_per_day": 2.0,
            "preferred_study_time": "Evening (6:00 PM - 9:00 PM)",
        },
        headers=headers_a,
    )
    assert sched_res.status_code == 201
    sched = sched_res.json()
    assert sched["total_tasks"] > 0
    first_task = sched["tasks"][0]

    # Complete task
    task_upd = client.patch(
        f"/api/planner/tasks/{first_task['id']}",
        json={"is_completed": True, "duration_minutes": 50},
        headers=headers_a,
    )
    assert task_upd.status_code == 200
    assert task_upd.json()["is_completed"] is True

    # Performance Analytics
    analytics = client.get("/api/analytics/overview", headers=headers_a)
    assert analytics.status_code == 200
    ov = analytics.json()
    assert ov["total_documents"] == 2
    assert ov["total_quizzes_attempted"] == 1
    assert ov["flashcards_completed"] == 1
    assert ov["tasks_completed"] == 1
    assert len(ov["recommendations"]) >= 1

    # AI Study Assistant
    chat_res = client.post(
        "/api/assistant/chat",
        json={"message": "Explain enthalpy in simple words", "document_id": doc_id},
        headers=headers_a,
    )
    assert chat_res.status_code == 201
    assert "thermo_notes.pdf" in chat_res.json()["source_reference"]
    assert chat_res.json()["is_demo"] is True

    hist_res = client.get("/api/assistant/history", headers=headers_a)
    assert hist_res.status_code == 200
    assert len(hist_res.json()) == 2
