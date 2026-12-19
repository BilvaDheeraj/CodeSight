"""Identifier document frequencies for IDF-weighted structural retrieval."""
from __future__ import annotations

from sqlalchemy import ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class IdentifierDocumentFrequency(Base):
    __tablename__ = "identifier_document_frequency"
    __table_args__ = (
        Index(
            "ix_idf_repo_commit_ident",
            "repository_id",
            "commit_sha",
            "identifier",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    repository_id: Mapped[int] = mapped_column(
        ForeignKey("repositories.id", ondelete="CASCADE"), index=True, nullable=False
    )
    commit_sha: Mapped[str] = mapped_column(String(64), nullable=False)
    identifier: Mapped[str] = mapped_column(String(255), nullable=False)
    document_frequency: Mapped[int] = mapped_column(Integer, nullable=False)
