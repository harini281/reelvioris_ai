"""Bring the database schema up to date at startup.

Databases created by the earlier create_all() code have every table but no
alembic_version row. Those are stamped at the baseline revision first, so the
upgrade only applies newer migrations.
"""
import os

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from .config import settings
from .db import engine

BASELINE = "0001_baseline"
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def alembic_config(url: str | None = None) -> Config:
    cfg = Config(os.path.join(HERE, "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(HERE, "migrations"))
    cfg.attributes["url"] = url or settings.database_url
    return cfg


def upgrade(url: str | None = None, eng=None):
    eng = eng or engine
    cfg = alembic_config(url)
    from .db import Base
    from . import models  # noqa: F401
    tables = set(inspect(eng).get_table_names())
    if "users" in tables and "alembic_version" not in tables:
        # Created by the older create_all() startup: adopt it without recreating tables.
        command.stamp(cfg, "head" if set(Base.metadata.tables) <= tables else BASELINE)
    command.upgrade(cfg, "head")
