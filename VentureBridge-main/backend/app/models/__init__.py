"""Model registry. Models from later migrations are imported only when PHASE reaches them."""

from app.core.phase import PHASE
from app.models.user import User  # noqa: F401
from app.models.token import PasswordResetToken, RefreshToken  # noqa: F401
from app.models.profile import EntrepreneurProfile  # noqa: F401
from app.models.startup import Startup  # noqa: F401
from app.models.draft import StartupDraft  # noqa: F401
from app.models.reports import REPORT_MODELS, ValidationReport  # noqa: F401
from app.models.notification import Notification  # noqa: F401

if PHASE >= 2:  # 0002_strategy
    from app.models.reports import (  # noqa: F401
        BusinessPlan, CompetitorAnalysis, CostEstimate, MarketAnalysisReport, MarketingStrategy, SwotReport,
    )

if PHASE >= 3:  # 0003_network
    from app.models.network import (  # noqa: F401
        ConnectionRequest, InvestorMatch, MentorFeedback, MentorshipRequest, MentorshipSession, Message, SavedStartup,
    )
    from app.models.profile import InvestorProfile, MentorProfile  # noqa: F401

if PHASE >= 4:  # 0004_roadmap
    from app.models.milestone import StartupMilestone  # noqa: F401
