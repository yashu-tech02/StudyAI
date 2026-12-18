from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    JSON,
)
from sqlalchemy.orm import relationship

from app.database.session import Base


def utc_now():
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    field_of_study = Column(String(120), default="General Studies")
    target_exam = Column(String(150), default="")
    daily_study_goal_minutes = Column(Integer, default=120)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    documents = relationship("UploadedDocument", back_populates="user", cascade="all, delete-orphan")
    summaries = relationship("GeneratedSummary", back_populates="user", cascade="all, delete-orphan")
    flashcards = relationship("Flashcard", back_populates="user", cascade="all, delete-orphan")
    quiz_attempts = relationship("QuizAttempt", back_populates="user", cascade="all, delete-orphan")
    schedules = relationship("StudySchedule", back_populates="user", cascade="all, delete-orphan")
    progress_entries = relationship("StudyProgress", back_populates="user", cascade="all, delete-orphan")
    performance_records = relationship("PerformanceRecord", back_populates="user", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="user", cascade="all, delete-orphan")


class UploadedDocument(Base):
    __tablename__ = "uploaded_documents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    original_filename = Column(String(255), nullable=False)
    file_type = Column(String(20), nullable=False)
    file_size_bytes = Column(Integer, nullable=False)
    file_path = Column(String(500), nullable=False)
    extracted_text = Column(Text, nullable=False)
    word_count = Column(Integer, default=0)
    page_count = Column(Integer, default=1)
    topics_json = Column(JSON, default=list)
    status = Column(String(40), default="processed")
    created_at = Column(DateTime(timezone=True), default=utc_now)

    user = relationship("User", back_populates="documents")
    summaries = relationship("GeneratedSummary", back_populates="document", cascade="all, delete-orphan")
    flashcards = relationship("Flashcard", back_populates="document", cascade="all, delete-orphan")
    quiz_attempts = relationship("QuizAttempt", back_populates="document", cascade="all, delete-orphan")
    quiz_questions = relationship("QuizQuestion", back_populates="document", cascade="all, delete-orphan")
    chat_messages = relationship("ChatMessage", back_populates="document", cascade="all, delete-orphan")


class GeneratedSummary(Base):
    __tablename__ = "generated_summaries"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    mode = Column(String(40), nullable=False)  # quick | detailed | exam_notes
    title = Column(String(255), nullable=False)
    content_json = Column(JSON, nullable=False)
    plain_text = Column(Text, nullable=False)
    is_demo = Column(Boolean, default=False)
    model_used = Column(String(100), default="demo")
    created_at = Column(DateTime(timezone=True), default=utc_now)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    user = relationship("User", back_populates="summaries")
    document = relationship("UploadedDocument", back_populates="summaries")


class Flashcard(Base):
    __tablename__ = "flashcards"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    question = Column(Text, nullable=False)
    answer = Column(Text, nullable=False)
    topic = Column(String(150), default="General")
    difficulty = Column(String(30), default="medium")  # easy | medium | hard
    mastery_status = Column(String(30), default="new")  # new | easy | difficult
    review_count = Column(Integer, default=0)
    is_completed = Column(Boolean, default=False)
    is_demo = Column(Boolean, default=False)
    last_reviewed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    user = relationship("User", back_populates="flashcards")
    document = relationship("UploadedDocument", back_populates="flashcards")


class QuizAttempt(Base):
    __tablename__ = "quiz_attempts"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(255), nullable=False)
    topic = Column(String(150), default="All Topics")
    difficulty = Column(String(30), default="medium")
    question_type = Column(String(40), default="mcq")  # mcq | true_false | short_answer | mixed
    total_questions = Column(Integer, nullable=False)
    correct_count = Column(Integer, default=0)
    score_percentage = Column(Float, default=0.0)
    status = Column(String(30), default="in_progress")  # in_progress | completed
    time_spent_seconds = Column(Integer, default=0)
    is_demo = Column(Boolean, default=False)
    report_json = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utc_now)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="quiz_attempts")
    document = relationship("UploadedDocument", back_populates="quiz_attempts")
    questions = relationship("QuizQuestion", back_populates="attempt", cascade="all, delete-orphan")
    answers = relationship("StudentAnswer", back_populates="attempt", cascade="all, delete-orphan")


class QuizQuestion(Base):
    __tablename__ = "quiz_questions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="CASCADE"), nullable=False, index=True)
    attempt_id = Column(Integer, ForeignKey("quiz_attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    question_order = Column(Integer, default=1)
    question_type = Column(String(40), nullable=False)  # mcq | true_false | short_answer
    question_text = Column(Text, nullable=False)
    options_json = Column(JSON, default=list)
    correct_answer = Column(Text, nullable=False)
    explanation = Column(Text, nullable=False)
    topic = Column(String(150), default="General")
    difficulty = Column(String(30), default="medium")
    created_at = Column(DateTime(timezone=True), default=utc_now)

    document = relationship("UploadedDocument", back_populates="quiz_questions")
    attempt = relationship("QuizAttempt", back_populates="questions")
    student_answers = relationship("StudentAnswer", back_populates="question", cascade="all, delete-orphan")


class StudentAnswer(Base):
    __tablename__ = "student_answers"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    attempt_id = Column(Integer, ForeignKey("quiz_attempts.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id = Column(Integer, ForeignKey("quiz_questions.id", ondelete="CASCADE"), nullable=False, index=True)
    selected_answer = Column(Text, nullable=False)
    is_correct = Column(Boolean, nullable=False)
    feedback = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utc_now)

    attempt = relationship("QuizAttempt", back_populates="answers")
    question = relationship("QuizQuestion", back_populates="student_answers")


class StudySchedule(Base):
    __tablename__ = "study_schedules"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    exam_date = Column(Date, nullable=False)
    subjects_json = Column(JSON, default=list)
    topics_config_json = Column(JSON, default=list)
    available_hours_per_day = Column(Float, default=2.0)
    preferred_study_time = Column(String(60), default="Evening (6:00 PM - 9:00 PM)")
    created_at = Column(DateTime(timezone=True), default=utc_now)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    user = relationship("User", back_populates="schedules")
    tasks = relationship("StudyTask", back_populates="schedule", cascade="all, delete-orphan")


class StudyTask(Base):
    __tablename__ = "study_tasks"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    schedule_id = Column(Integer, ForeignKey("study_schedules.id", ondelete="CASCADE"), nullable=False, index=True)
    scheduled_date = Column(Date, nullable=False, index=True)
    time_slot = Column(String(80), default="Evening")
    subject = Column(String(120), nullable=False)
    topic = Column(String(180), nullable=False)
    task_type = Column(String(40), default="study")  # study | revision | practice_quiz
    difficulty = Column(String(30), default="medium")
    duration_minutes = Column(Integer, default=45)
    priority_reason = Column(String(255), default="")
    is_completed = Column(Boolean, default=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    schedule = relationship("StudySchedule", back_populates="tasks")


class StudyProgress(Base):
    __tablename__ = "study_progress"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="SET NULL"), nullable=True, index=True)
    topic = Column(String(150), nullable=False, index=True)
    study_minutes = Column(Integer, default=0)
    flashcards_reviewed = Column(Integer, default=0)
    flashcards_mastered = Column(Integer, default=0)
    quizzes_completed = Column(Integer, default=0)
    tasks_completed = Column(Integer, default=0)
    last_studied_at = Column(DateTime(timezone=True), default=utc_now)
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    user = relationship("User", back_populates="progress_entries")


class PerformanceRecord(Base):
    __tablename__ = "performance_records"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="SET NULL"), nullable=True, index=True)
    topic = Column(String(150), nullable=False, index=True)
    attempts_count = Column(Integer, default=0)
    total_questions = Column(Integer, default=0)
    correct_answers = Column(Integer, default=0)
    accuracy_percentage = Column(Float, default=0.0)
    strength_level = Column(String(30), default="moderate")  # strong | moderate | weak
    recommendation_text = Column(Text, default="")
    updated_at = Column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)

    user = relationship("User", back_populates="performance_records")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    document_id = Column(Integer, ForeignKey("uploaded_documents.id", ondelete="SET NULL"), nullable=True, index=True)
    role = Column(String(20), nullable=False)  # user | assistant
    content = Column(Text, nullable=False)
    source_reference = Column(String(255), default="")
    is_demo = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utc_now)

    user = relationship("User", back_populates="chat_messages")
    document = relationship("UploadedDocument", back_populates="chat_messages")


class PasswordResetOTP(Base):
    __tablename__ = "password_reset_otps"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    email = Column(String(255), nullable=False, index=True)
    otp_hash = Column(String(128), nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    attempts = Column(Integer, default=0)
    is_used = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), default=utc_now)
