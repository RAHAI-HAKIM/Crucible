from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response


class PagePagination(PageNumberPagination):
    """The frontend envelope: {count, page, pageSize, results} plus optional extra keys.

    A view adds keys such as `counts` or `summary` by defining `get_list_extra(queryset)`.
    """

    page_size = 10
    page_size_query_param = "pageSize"
    max_page_size = 100

    def paginate_queryset(self, queryset, request, view=None):
        self._view = view
        self._full_queryset = queryset
        return super().paginate_queryset(queryset, request, view)

    def get_paginated_response(self, data):
        body = {
            "count": self.page.paginator.count,
            "page": self.page.number,
            "page_size": self.get_page_size(self.request),
            "results": data,
        }
        extra = getattr(self._view, "get_list_extra", None)
        if extra:
            body.update(extra(self._full_queryset))
        return Response(body)
