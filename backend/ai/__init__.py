"""WorkOn AI dual-provider AI engine package.

Provides unified access to Google Gemini and OpenAI APIs with automatic fallback,
local sandbox intelligence, multilingual detection (EN/TE/HI/TA/KN), intent
recognition, authorized DB tools, route optimization, recommendations, and
role-specific assistants (customer, worker, admin).
"""

__all__ = [
    "gemini_service",
    "openai_service",
    "language_detection",
    "intent_recognition",
    "route_assistant",
    "recommendation_engine",
    "tools",
    "ai_router",
    "customer_assistant",
    "worker_assistant",
    "admin_assistant",
]
