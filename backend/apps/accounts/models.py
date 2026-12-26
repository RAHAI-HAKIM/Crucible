from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.db import models
from django.utils import timezone

from apps.accounts.roles import DISPLAY_ORDER, Role
from apps.core.models import VersionedModel


class UserManager(BaseUserManager):
    use_in_migrations = True

    def create_user(self, work_id, password=None, **extra):
        if not work_id:
            raise ValueError("A work ID is required")
        user = self.model(work_id=work_id.strip(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, work_id, password=None, **extra):
        extra.setdefault("is_superuser", True)
        extra.setdefault("full_name", work_id)
        user = self.create_user(work_id, password, **extra)
        UserRole.objects.get_or_create(user=user, role=Role.ADMINISTRATOR)
        return user


class User(VersionedModel, AbstractBaseUser):
    """Only work-related personal data (spec §7.3). Login by work ID and password (F1)."""

    work_id = models.CharField("work ID", max_length=40, unique=True)
    badge_number = models.CharField(max_length=40, null=True, blank=True, unique=True)
    full_name = models.CharField(max_length=200)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=40, blank=True)
    language = models.CharField(
        max_length=2, choices=[("fr", "Français"), ("ar", "العربية"), ("en", "English")], default="fr"
    )
    default_site = models.ForeignKey(
        "masterdata.Site", null=True, blank=True, on_delete=models.PROTECT, related_name="+"
    )
    is_active = models.BooleanField(default=True)
    is_superuser = models.BooleanField(
        default=False, help_text="Bootstrap account for the first setup. Has every admin right."
    )
    failed_logins = models.PositiveSmallIntegerField(default=0, editable=False)
    locked_until = models.DateTimeField(null=True, blank=True, editable=False)
    pin_hash = models.CharField(max_length=200, blank=True, editable=False)
    pin_failed_attempts = models.PositiveSmallIntegerField(default=0, editable=False)
    pin_locked_until = models.DateTimeField(null=True, blank=True, editable=False)
    # user life cycle (decision 51, adopted from the team backend and architecture blueprint F1/F18)
    must_change_password = models.BooleanField(
        default=False,
        help_text="Set when an administrator sets a password; the user must choose a new one at the next sign-in.",
    )
    anonymised_at = models.DateTimeField(null=True, blank=True, editable=False)

    objects = UserManager()

    USERNAME_FIELD = "work_id"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        ordering = ["work_id"]

    def __str__(self) -> str:
        return f"{self.full_name} ({self.work_id})"

    # --- roles -------------------------------------------------------------------------------
    @property
    def role_set(self) -> frozenset[str]:
        cached = getattr(self, "_role_cache", None)
        if cached is None:
            cached = frozenset(self.role_links.values_list("role", flat=True))
            self._role_cache = cached
        return cached

    @property
    def display_role(self) -> str | None:
        for role in DISPLAY_ORDER:
            if role in self.role_set:
                return role.value
        return None

    def can(self, action: str) -> bool:
        from apps.accounts.permissions import user_can

        return user_can(self, action)

    # --- Django admin integration (rights come from the matrix, not from Django permissions) --
    @property
    def is_staff(self) -> bool:
        from apps.accounts.permissions import ADMIN_SITE_ACTIONS

        return self.is_active and (self.is_superuser or any(self.can(a) for a in ADMIN_SITE_ACTIONS))

    def has_perm(self, perm: str, obj=None) -> bool:
        from apps.accounts.permissions import admin_perm_allowed

        return self.is_active and (self.is_superuser or admin_perm_allowed(self, perm))

    def has_perms(self, perm_list, obj=None) -> bool:
        return all(self.has_perm(p, obj) for p in perm_list)

    def has_module_perms(self, app_label: str) -> bool:
        from apps.accounts.permissions import admin_module_allowed

        return self.is_active and (self.is_superuser or admin_module_allowed(self, app_label))

    # --- lock state --------------------------------------------------------------------------
    def login_locked(self, now=None) -> bool:
        return bool(self.locked_until and self.locked_until > (now or timezone.now()))

    def pin_locked(self, now=None) -> bool:
        return bool(self.pin_locked_until and self.pin_locked_until > (now or timezone.now()))

    @property
    def initials(self) -> str:
        parts = [p for p in self.full_name.replace("-", " ").split() if p]
        return "".join(p[0] for p in parts[:2]).upper() or self.work_id[:2].upper()


class UserRole(models.Model):
    """A user may hold several roles (spec F1)."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="role_links")
    role = models.CharField(max_length=30, choices=Role.choices)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "role"], name="userrole_uniq")]

    def __str__(self) -> str:
        return self.role


class UserSite(models.Model):
    """Sites a user may see. A user never sees another site's records unless granted (spec §5.2)."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="site_links")
    site = models.ForeignKey("masterdata.Site", on_delete=models.PROTECT, related_name="user_links")

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "site"], name="usersite_uniq")]

    def __str__(self) -> str:
        return str(self.site)
