"""Wire shape of the F2 resources. JSON is camelCase on the wire (project renderer and parser).

One serializer class per resource, generated from resources.py. Foreign keys travel as `<name>Id` (UUID), the
default severity as its code. Sites and lines offered as a parent are limited to the user's sites, so a record
can never be created in a site the user cannot see (an unknown or foreign id answers `does_not_exist`).
"""

from functools import cache

from rest_framework import serializers

from apps.core.scoping import user_site_ids
from apps.masterdata import models as m
from apps.masterdata.resources import NAME_FIELDS, Resource

READ_ONLY = ("id", "version", "active", "created_at", "updated_at")


class MasterSerializer(serializers.ModelSerializer):
    # The label in the request's language, falling back to French (data model §1).
    name = serializers.CharField(read_only=True)

    resource: Resource

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        sites = user_site_ids(self.context["request"].user)
        for field in self.fields.values():
            queryset = getattr(field, "queryset", None)
            if queryset is None:
                continue
            if queryset.model is m.Site:
                field.queryset = queryset.filter(id__in=sites)
            elif queryset.model is m.Line:
                field.queryset = queryset.filter(site_id__in=sites)


def _relation(resource: Resource, name: str) -> serializers.Field:
    model_field = resource.model._meta.get_field(name)
    related = model_field.related_model
    if related is m.Severity:
        return serializers.SlugRelatedField(slug_field="code", queryset=related.objects.all())  # same name
    return serializers.PrimaryKeyRelatedField(
        source=name,
        queryset=related.objects.all(),
        pk_field=serializers.UUIDField(format="hex_verbose"),
        allow_null=model_field.null,
        required=not model_field.null,
    )


@cache
def serializer_for(resource: Resource) -> type[MasterSerializer]:
    relations = {resource.api_name(name): _relation(resource, name) for name in resource.foreign_keys}
    meta = type(
        "Meta",
        (),
        {
            "model": resource.model,
            "fields": [
                "id",
                "version",
                "code",
                *NAME_FIELDS,
                "name",
                "active",
                *resource.fields,
                *relations,
                "created_at",
                "updated_at",
            ],
            "read_only_fields": READ_ONLY,
            "validators": [],  # uniqueness is checked by the service (full_clean), with the code as field
        },
    )
    name = "".join(part.title() for part in resource.slug.split("-")) + "Serializer"
    return type(name, (MasterSerializer,), {"Meta": meta, "resource": resource, **relations})
