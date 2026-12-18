from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.models import User
from app.schemas.schemas import AnalyticsOverviewResponse
from app.services.analytics_service import build_analytics_overview
from app.services.auth_service import get_current_user

router = APIRouter(prefix="/api/analytics", tags=["Performance Analytics"])


@router.get("/overview", response_model=AnalyticsOverviewResponse)
def get_analytics_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return build_analytics_overview(db, current_user.id)
