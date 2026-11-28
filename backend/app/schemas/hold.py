from uuid import UUID
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict


class HoldCreate(BaseModel):
    quantity: int = Field(gt=0)
    ttl_seconds: Optional[int] = Field(default=None, gt=0)


class HoldOut(BaseModel):
    id: UUID
    event_id: UUID
    event_title: str | None = None
    user_id: UUID
    quantity: int
    status: str
    expires_at: datetime
    confirmed_at: datetime | None = None
    cancelled_at: datetime | None = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
