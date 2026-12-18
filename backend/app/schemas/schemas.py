from datetime import date, datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, EmailStr, Field


# ============================================================
# Auth & User Schemas
# ============================================================
class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=6, max_length=128)
    field_of_study: Optional[str] = Field(default="Mechanical Engineering", max_length=120)
    target_exam: Optional[str] = Field(default="", max_length=150)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    field_of_study: Optional[str] = Field(default=None, max_length=120)
    target_exam: Optional[str] = Field(default=None, max_length=150)
    daily_study_goal_minutes: Optional[int] = Field(default=None, ge=15, le=720)


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=6, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class OTPRequestResponse(BaseModel):
    message: str
    delivery_mode: str  # smtp | demo
    expires_in_minutes: int
    demo_otp: Optional[str] = None


class VerifyOTPResetRequest(BaseModel):
    email: EmailStr
    otp: str = Field(..., min_length=6, max_length=6, pattern="^[0-9]{6}$")
    new_password: str = Field(..., min_length=6, max_length=128)


class UserResponse(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    field_of_study: str
    target_exam: str
    daily_study_goal_minutes: int
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# ============================================================
# Document Upload Schemas
# ============================================================
class DocumentResponse(BaseModel):
    id: int
    original_filename: str
    file_type: str
    file_size_bytes: int
    word_count: int
    page_count: int
    topics: List[str] = Field(default_factory=list)
    status: str
    preview_text: str
    created_at: datetime


class DocumentDetailResponse(DocumentResponse):
    extracted_text: str


# ============================================================
# Summary Schemas
# ============================================================
class SummaryGenerateRequest(BaseModel):
    document_id: int
    mode: str = Field(default="quick", pattern="^(quick|detailed|exam_notes)$")
    regenerate: bool = False


class SummarySection(BaseModel):
    heading: str
    subheadings: List[str] = Field(default_factory=list)
    content: str


class SummaryDefinition(BaseModel):
    term: str
    definition: str


class SummaryContent(BaseModel):
    overview: str
    sections: List[SummarySection] = Field(default_factory=list)
    key_definitions: List[SummaryDefinition] = Field(default_factory=list)
    exam_points: List[str] = Field(default_factory=list)


class SummaryResponse(BaseModel):
    id: int
    document_id: int
    document_name: str
    mode: str
    title: str
    content: SummaryContent
    plain_text: str
    is_demo: bool
    model_used: str
    created_at: datetime
    updated_at: datetime


# ============================================================
# Flashcard Schemas
# ============================================================
class FlashcardGenerateRequest(BaseModel):
    document_id: int
    count: int = Field(default=10, ge=3, le=25)
    topic: Optional[str] = None
    difficulty: Optional[str] = Field(default="mixed", pattern="^(easy|medium|hard|mixed)$")


class FlashcardUpdateRequest(BaseModel):
    mastery_status: str = Field(..., pattern="^(new|easy|difficult)$")
    is_completed: Optional[bool] = None


class FlashcardResponse(BaseModel):
    id: int
    document_id: int
    document_name: str
    question: str
    answer: str
    topic: str
    difficulty: str
    mastery_status: str
    review_count: int
    is_completed: bool
    is_demo: bool
    last_reviewed_at: Optional[datetime] = None
    created_at: datetime


# ============================================================
# Quiz Schemas
# ============================================================
class QuizGenerateRequest(BaseModel):
    document_id: int
    num_questions: int = Field(default=5, ge=3, le=20)
    difficulty: str = Field(default="medium", pattern="^(easy|medium|hard|mixed)$")
    topic: Optional[str] = Field(default="All Topics", max_length=150)
    question_type: str = Field(default="mcq", pattern="^(mcq|true_false|short_answer|mixed)$")


class QuizQuestionClient(BaseModel):
    id: int
    question_order: int
    question_type: str
    question_text: str
    options: List[str] = Field(default_factory=list)
    topic: str
    difficulty: str


class QuizQuestionReview(QuizQuestionClient):
    correct_answer: str
    selected_answer: str
    is_correct: bool
    explanation: str
    feedback: str


class QuizStartResponse(BaseModel):
    attempt_id: int
    document_id: int
    document_name: str
    title: str
    topic: str
    difficulty: str
    question_type: str
    total_questions: int
    status: str
    is_demo: bool
    questions: List[QuizQuestionClient]
    created_at: datetime


class QuizAnswerItem(BaseModel):
    question_id: int
    selected_answer: str


class QuizSubmitRequest(BaseModel):
    answers: List[QuizAnswerItem]
    time_spent_seconds: int = Field(default=0, ge=0)


class QuizResultResponse(BaseModel):
    attempt_id: int
    document_id: int
    document_name: str
    title: str
    topic: str
    difficulty: str
    question_type: str
    total_questions: int
    correct_count: int
    score_percentage: float
    status: str
    time_spent_seconds: int
    is_demo: bool
    report: Dict[str, Any]
    review: List[QuizQuestionReview]
    completed_at: Optional[datetime] = None


class QuizAttemptSummary(BaseModel):
    attempt_id: int
    document_id: int
    document_name: str
    title: str
    topic: str
    difficulty: str
    question_type: str
    total_questions: int
    correct_count: int
    score_percentage: float
    status: str
    is_demo: bool
    created_at: datetime
    completed_at: Optional[datetime] = None


# ============================================================
# Study Scheduler Schemas
# ============================================================
class TopicInput(BaseModel):
    subject: str = Field(..., min_length=1, max_length=120)
    topic: str = Field(..., min_length=1, max_length=180)
    difficulty: str = Field(default="medium", pattern="^(easy|medium|hard)$")


class StudyScheduleCreateRequest(BaseModel):
    title: str = Field(default="Exam Preparation Plan", max_length=200)
    exam_date: date
    subjects: List[str] = Field(..., min_length=1)
    topics: List[TopicInput] = Field(..., min_length=1)
    available_hours_per_day: float = Field(default=2.0, ge=0.5, le=14.0)
    preferred_study_time: str = Field(default="Evening (6:00 PM - 9:00 PM)", max_length=60)


class StudyTaskResponse(BaseModel):
    id: int
    schedule_id: int
    scheduled_date: date
    time_slot: str
    subject: str
    topic: str
    task_type: str
    difficulty: str
    duration_minutes: int
    priority_reason: str
    is_completed: bool
    completed_at: Optional[datetime] = None


class StudyTaskUpdateRequest(BaseModel):
    scheduled_date: Optional[date] = None
    time_slot: Optional[str] = Field(default=None, max_length=80)
    subject: Optional[str] = Field(default=None, max_length=120)
    topic: Optional[str] = Field(default=None, max_length=180)
    duration_minutes: Optional[int] = Field(default=None, ge=10, le=480)
    difficulty: Optional[str] = Field(default=None, pattern="^(easy|medium|hard)$")
    is_completed: Optional[bool] = None


class StudyTaskCreateRequest(BaseModel):
    scheduled_date: date
    time_slot: str = Field(default="Evening", max_length=80)
    subject: str = Field(..., min_length=1, max_length=120)
    topic: str = Field(..., min_length=1, max_length=180)
    task_type: str = Field(default="study", pattern="^(study|revision|practice_quiz)$")
    difficulty: str = Field(default="medium", pattern="^(easy|medium|hard)$")
    duration_minutes: int = Field(default=45, ge=10, le=480)


class StudyScheduleResponse(BaseModel):
    id: int
    title: str
    exam_date: date
    subjects: List[str]
    topics_config: List[Dict[str, Any]]
    available_hours_per_day: float
    preferred_study_time: str
    total_tasks: int
    completed_tasks: int
    tasks: List[StudyTaskResponse]
    created_at: datetime


# ============================================================
# Performance Analytics Schemas
# ============================================================
class TopicPerformanceItem(BaseModel):
    topic: str
    attempts_count: int
    total_questions: int
    correct_answers: int
    accuracy_percentage: float
    strength_level: str
    recommendation_text: str


class AnalyticsOverviewResponse(BaseModel):
    total_documents: int
    total_summaries: int
    total_flashcards: int
    flashcards_completed: int
    total_quizzes_attempted: int
    average_quiz_score: float
    total_study_minutes: int
    tasks_completed: int
    tasks_pending: int
    overall_progress_percentage: float
    strong_topics: List[str]
    weak_topics: List[str]
    topic_performance: List[TopicPerformanceItem]
    quiz_score_trend: List[Dict[str, Any]]
    study_activity_by_topic: List[Dict[str, Any]]
    recommendations: List[str]


# ============================================================
# AI Study Assistant Schemas
# ============================================================
class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=3000)
    document_id: Optional[int] = None


class ChatMessageResponse(BaseModel):
    id: int
    document_id: Optional[int] = None
    document_name: Optional[str] = None
    role: str
    content: str
    source_reference: str
    is_demo: bool
    created_at: datetime
