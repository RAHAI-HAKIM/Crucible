"""Users, roles and sites (data model §3, SRS F1)."""

import uuid

from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone


class Role(models.TextChoices):
    ADMINISTRATOR = "ADMINISTRATOR"
    QUALITY_MANAGER = "QUALITY_MANAGER"
    QUALITY_INSPECTOR = "QUALITY_INSPECTOR"
    PRODUCTION_SUPERVISOR = "PRODUCTION_SUPERVISOR"
    ACTION_OWNER = "ACTION_OWNER"
    AUDITOR = "AUDITOR"


class UserManager(BaseUserManager):
    def create_user(self, work_id, password=None, **extra):
        user = self.model(work_id=work_id, **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, work_id, password=None, **extra):
        extra.update(is_staff=True, is_superuser=True)
        return self.create_user(work_id, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    work_id = models.CharField(max_length=40, unique=True)
    email = models.EmailField(unique=True, null=True, blank=True)
    badge_number = models.CharField(max_length=40, unique=True, null=True, blank=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=40, blank=True)
    pin_hash = models.CharField(max_length=200, blank=True)
    language = models.CharField(max_length=2, choices=[("fr", "fr"), ("ar", "ar"), ("en", "en")], default="fr")
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    must_change_password = models.BooleanField(default=False)
    failed_attempts = models.PositiveSmallIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True)
    # PIN tries on signatures, counted apart from password tries.
    pin_failed_attempts = models.PositiveSmallIntegerField(default=0)
    anonymised_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    objects = UserManager()
    USERNAME_FIELD = "work_id"
    REQUIRED_FIELDS = ["full_name"]

    def __str__(self) -> str:
        return f"{self.full_name} ({self.work_id})"

    # --- roles and sites -------------------------------------------------
    @property
    def role_codes(self) -> set[str]:
        return set(self.roles.values_list("role", flat=True))

    def has_role(self, *roles: str) -> bool:
        return bool(self.role_codes.intersection(roles))

    @property
    def site_ids(self) -> list:
        return list(self.sites.values_list("site_id", flat=True))

    # --- PIN (hashed like passwords; AUTH-08) ------------------------------
    def set_pin(self, pin: str) -> None:
        self.pin_hash = make_password(pin)

    def check_pin(self, pin: str) -> bool:
        return bool(self.pin_hash) and check_password(pin, self.pin_hash)

    @property
    def initials(self) -> str:
        return "".join(p[0] for p in self.full_name.split()[:2]).upper()

    def anonymise(self) -> None:
        self.full_name = "—"
        self.email = None
        self.phone = ""
        self.anonymised_at = timezone.now()


class UserRole(models.Model):
    user = models.ForeignKey(User, on_delete=models.PROTECT, related_name="roles")
    role = models.CharField(max_length=30, choices=Role.choices)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "role"], name="userrole_unique")]


class UserSite(models.Model):
    user = models.ForeignKey(User, on_delete=models.PROTECT, related_name="sites")
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="members")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "site"], name="usersite_unique")]
