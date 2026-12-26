"""Demonstrations and usability sessions with seed data. Like dev, but without DEBUG."""

from .dev import *  # noqa: F403

DEBUG = False
CRUCIBLE_MODE = "demo"
