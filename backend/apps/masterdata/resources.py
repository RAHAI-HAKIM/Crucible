"""The F2 resources served under /api/v1/masterdata/<resource> (agent context §4, DO-3).

Each entry says which model a resource is, which fields may be written and how a record reaches its site.
Lines, stations and shifts belong to one site and are seen only by users of that site; everything else is
shared by every site of the deployment (data model §1). Codes and the parent (site or line) are set at creation
and never change, so references kept in other records and in exports stay true.
"""

from dataclasses import dataclass

from apps.masterdata import models as m

NAME_FIELDS = ("name_fr", "name_ar", "name_en")


@dataclass(frozen=True)
class Resource:
    slug: str
    model: type
    fields: tuple[str, ...] = ()  # editable plain fields besides the names
    parent: str | None = None  # foreign key fixed at creation that places the record in a site
    refs: tuple[str, ...] = ()  # editable foreign keys
    site_path: str | None = None  # path from the record to its site; None = shared by all sites

    @property
    def foreign_keys(self) -> tuple[str, ...]:
        return ((self.parent,) if self.parent else ()) + self.refs

    def site_of(self, obj):
        """The site an audit event of this record belongs to (decision 20), or None for shared data."""
        if self.model is m.Site:
            return obj
        if self.site_path is None:
            return None
        target = obj
        for step in self.site_path.split("__"):
            target = getattr(target, step)
        return target

    def api_name(self, field: str) -> str:
        """The wire name of a model field: foreign keys travel as `<name>Id` (UUID), except the default
        severity, which travels as its fixed v1 code (CRITICAL, MAJOR, MINOR)."""
        if field in self.foreign_keys and field != "default_severity":
            return f"{field}_id"
        return field


RESOURCES: dict[str, Resource] = {
    r.slug: r
    for r in (
        Resource("sites", m.Site),
        Resource("lines", m.Line, parent="site", site_path="site"),
        Resource("stations", m.Station, parent="line", site_path="line__site"),
        Resource("shifts", m.Shift, fields=("starts_at", "ends_at"), parent="site", site_path="site"),
        Resource("product-families", m.ProductFamily),
        Resource("products", m.Product, refs=("family",)),
        Resource("suppliers", m.Supplier),
        Resource("units", m.Unit, fields=("symbol",)),
        Resource("defect-categories", m.DefectCategory, fields=("is_other",)),
        Resource("defect-codes", m.DefectCode, refs=("category", "default_severity")),
        Resource("part-zones", m.PartZone, fields=("position",), refs=("product_family",)),
    )
}
