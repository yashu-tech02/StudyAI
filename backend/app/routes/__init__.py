from app.routes.auth_routes import router as auth_router
from app.routes.document_routes import router as document_router
from app.routes.summary_routes import router as summary_router
from app.routes.flashcard_routes import router as flashcard_router
from app.routes.quiz_routes import router as quiz_router
from app.routes.planner_routes import router as planner_router
from app.routes.analytics_routes import router as analytics_router
from app.routes.assistant_routes import router as assistant_router

__all__ = [
    "auth_router",
    "document_router",
    "summary_router",
    "flashcard_router",
    "quiz_router",
    "planner_router",
    "analytics_router",
    "assistant_router",
]
