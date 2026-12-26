from django.http import FileResponse, Http404
from rest_framework import status
from rest_framework.parsers import MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import HasAction
from apps.attachments import services
from apps.attachments.models import Attachment


class UploadView(APIView):
    """POST /attachments (multipart, field `file`) -> {id}. The file stays private until linked."""

    permission_classes = [IsAuthenticated, HasAction("defect.report")]
    parser_classes = [MultiPartParser]

    def post(self, request):
        att = services.store_upload(request.FILES.get("file"), user=request.user)
        return Response({"id": str(att.id)}, status=status.HTTP_201_CREATED)


class DownloadView(APIView):
    """The file, after a right and site check on its parent. 404 for anything the user may not see."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        att = Attachment.objects.select_related("defect").filter(pk=pk).first()
        if att is None or not services.can_download(request.user, att) or not att.path.is_file():
            raise Http404
        response = FileResponse(open(att.path, "rb"), content_type=att.content_type)
        response["Content-Disposition"] = f'attachment; filename="{att.id}.{att.storage_name.rsplit(".", 1)[-1]}"'
        response["X-Content-Type-Options"] = "nosniff"
        response["Cache-Control"] = "private, max-age=3600"
        response["Content-Security-Policy"] = "default-src 'none'; sandbox"
        return response
