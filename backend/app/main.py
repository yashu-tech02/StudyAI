from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.database.session import Base, engine
from app.routes import (
    analytics_router,
    assistant_router,
    auth_router,
    document_router,
    flashcard_router,
    planner_router,
    quiz_router,
    summary_router,
)

settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure all database tables exist on startup
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="StudyAI API",
    description="AI-Powered Personalized Learning and Assessment Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.FRONTEND_URL,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(document_router)
app.include_router(summary_router)
app.include_router(flashcard_router)
app.include_router(quiz_router)
app.include_router(planner_router)
app.include_router(analytics_router)
app.include_router(assistant_router)


@app.get("/api/health", tags=["Health"])
def health_check():
    return {"status": "ok", "app": settings.APP_NAME}
