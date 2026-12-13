"""Menu editing for the restaurant desk. Every view here is for the Nina’s administrator only
(the default IsDeskAdmin permission); guests read the menu through the public /menu endpoint."""

from django.db import transaction
from django.utils.text import slugify
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from ninas.orders.serializers import ErrorSerializer
from ninas.parsers import MenuPhotoParser

from .models import DeliveryZone, MenuCategory, MenuItem, MenuPhoto
from .photos import PhotoError, process_photo


def unique_slug(model, text: str, fallback: str) -> str:
    base = slugify(text)[:40] or fallback
    slug, n = base, 2
    while model.objects.filter(slug=slug).exists():
        slug, n = f"{base}-{n}", n + 1
    return slug


class StaffCategorySerializer(serializers.ModelSerializer):
    item_count = serializers.SerializerMethodField()

    class Meta:
        model = MenuCategory
        fields = ["id", "slug", "name", "sort_order", "item_count"]
        read_only_fields = ["id", "slug", "item_count"]

    def get_item_count(self, obj) -> int:
        return obj.items.count()

    def validate_name(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter a name.")
        clash = MenuCategory.objects.filter(name__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("A category with this name already exists.")
        return value

    def create(self, validated_data):
        validated_data["slug"] = unique_slug(MenuCategory, validated_data["name"], "category")
        return super().create(validated_data)


class StaffMenuItemSerializer(serializers.ModelSerializer):
    category = serializers.SlugRelatedField(slug_field="slug", queryset=MenuCategory.objects.all())
    price_cents = serializers.IntegerField(min_value=1, max_value=100_000)
    photo_url = serializers.CharField(read_only=True, allow_null=True)

    class Meta:
        model = MenuItem
        fields = [
            "id", "slug", "name", "description", "category", "price_cents", "image_key", "photo_url",
            "is_available", "is_featured", "is_popular", "sort_order", "updated_at",
        ]
        read_only_fields = ["id", "slug", "image_key", "photo_url", "updated_at"]

    def validate_name(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter a name.")
        return value

    def validate_description(self, value: str) -> str:
        return value.strip()

    @transaction.atomic
    def save(self, **kwargs):
        item = super().save(**kwargs)
        if item.is_featured:  # the hero on Kreu shows one dish
            MenuItem.objects.exclude(pk=item.pk).filter(is_featured=True).update(is_featured=False)
        return item

    def create(self, validated_data):
        validated_data["slug"] = unique_slug(MenuItem, validated_data["name"], "dish")
        return super().create(validated_data)


class StaffMenuSerializer(serializers.Serializer):
    categories = StaffCategorySerializer(many=True)
    items = StaffMenuItemSerializer(many=True)


PhotoUploadSerializer = inline_serializer("PhotoUpload", {"photo": serializers.ImageField()})
NOT_FOUND = Response({"code": "not_found"}, status=status.HTTP_404_NOT_FOUND)


def _item(pk):
    return MenuItem.objects.select_related("category").filter(pk=pk).first()


class StaffMenuView(APIView):
    @extend_schema(operation_id="staffGetMenu", responses=StaffMenuSerializer)
    def get(self, request):
        return Response(
            StaffMenuSerializer(
                {"categories": MenuCategory.objects.all(), "items": MenuItem.objects.select_related("category")}
            ).data
        )


class StaffMenuItemsView(APIView):
    @extend_schema(operation_id="staffCreateDish", request=StaffMenuItemSerializer, responses={201: StaffMenuItemSerializer})
    def post(self, request):
        data = StaffMenuItemSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return Response(StaffMenuItemSerializer(data.save()).data, status=status.HTTP_201_CREATED)


class StaffMenuItemView(APIView):
    @extend_schema(
        operation_id="staffUpdateDish",
        request=StaffMenuItemSerializer(partial=True),
        responses={200: StaffMenuItemSerializer, 404: ErrorSerializer},
    )
    def patch(self, request, pk: int):
        item = _item(pk)
        if item is None:
            return NOT_FOUND
        data = StaffMenuItemSerializer(item, data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        return Response(StaffMenuItemSerializer(data.save()).data)

    @extend_schema(operation_id="staffDeleteDish", responses={204: None, 404: ErrorSerializer})
    def delete(self, request, pk: int):
        item = _item(pk)
        if item is None:
            return NOT_FOUND
        item.delete()  # past orders keep the dish's name and price on their own lines
        return Response(status=status.HTTP_204_NO_CONTENT)


class StaffMenuPhotoView(APIView):
    parser_classes = [MenuPhotoParser]

    @extend_schema(
        operation_id="staffUploadDishPhoto",
        request={"multipart/form-data": PhotoUploadSerializer},
        responses={200: StaffMenuItemSerializer, 400: ErrorSerializer, 404: ErrorSerializer},
    )
    @transaction.atomic
    def put(self, request, pk: int):
        item = _item(pk)
        if item is None:
            return NOT_FOUND
        upload = request.FILES.get("photo")
        if upload is None:
            return Response({"code": "photo_missing", "detail": "Choose a photo."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            data, width, height, digest = process_photo(upload)
        except PhotoError as exc:
            return Response({"code": exc.code, "detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        MenuPhoto.objects.update_or_create(item=item, defaults={"data": data, "width": width, "height": height})
        item.photo_digest = digest
        item.save(update_fields=["photo_digest", "updated_at"])
        return Response(StaffMenuItemSerializer(item).data)

    @extend_schema(operation_id="staffDeleteDishPhoto", responses={200: StaffMenuItemSerializer, 404: ErrorSerializer})
    @transaction.atomic
    def delete(self, request, pk: int):
        item = _item(pk)
        if item is None:
            return NOT_FOUND
        MenuPhoto.objects.filter(item=item).delete()
        item.photo_digest = ""
        item.save(update_fields=["photo_digest", "updated_at"])
        return Response(StaffMenuItemSerializer(item).data)


class StaffCategoriesView(APIView):
    @extend_schema(operation_id="staffCreateCategory", request=StaffCategorySerializer, responses={201: StaffCategorySerializer})
    def post(self, request):
        data = StaffCategorySerializer(data=request.data)
        data.is_valid(raise_exception=True)
        return Response(StaffCategorySerializer(data.save()).data, status=status.HTTP_201_CREATED)


class StaffCategoryView(APIView):
    @extend_schema(
        operation_id="staffUpdateCategory",
        request=StaffCategorySerializer(partial=True),
        responses={200: StaffCategorySerializer, 404: ErrorSerializer},
    )
    def patch(self, request, pk: int):
        category = MenuCategory.objects.filter(pk=pk).first()
        if category is None:
            return NOT_FOUND
        data = StaffCategorySerializer(category, data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        return Response(StaffCategorySerializer(data.save()).data)

    @extend_schema(operation_id="staffDeleteCategory", responses={204: None, 404: ErrorSerializer, 409: ErrorSerializer})
    def delete(self, request, pk: int):
        category = MenuCategory.objects.filter(pk=pk).first()
        if category is None:
            return NOT_FOUND
        if category.items.exists():
            return Response(
                {"code": "category_not_empty", "detail": "Move or delete its dishes first."},
                status=status.HTTP_409_CONFLICT,
            )
        category.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class StaffZoneSerializer(serializers.ModelSerializer):
    """A delivery zone as the desk edits it: its name, its fee and whether it delivers. The area
    itself (the polygon) is not edited here."""

    fee_cents = serializers.IntegerField(min_value=0, max_value=10_000)

    class Meta:
        model = DeliveryZone
        fields = ["id", "name", "fee_cents", "priority", "is_active"]
        read_only_fields = ["id", "priority"]

    def validate_name(self, value: str) -> str:
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter a name.")
        clash = DeliveryZone.objects.filter(name__iexact=value)
        if self.instance:
            clash = clash.exclude(pk=self.instance.pk)
        if clash.exists():
            raise serializers.ValidationError("A zone with this name already exists.")
        return value


class StaffZonesView(APIView):
    @extend_schema(operation_id="staffListZones", responses=StaffZoneSerializer(many=True))
    def get(self, request):
        # The order a pin is checked in: the first zone that contains it sets the fee.
        return Response(StaffZoneSerializer(DeliveryZone.objects.order_by("priority", "id"), many=True).data)


class StaffZoneView(APIView):
    @extend_schema(
        operation_id="staffUpdateZone",
        request=StaffZoneSerializer(partial=True),
        responses={200: StaffZoneSerializer, 404: ErrorSerializer},
    )
    def patch(self, request, pk: int):
        zone = DeliveryZone.objects.filter(pk=pk).first()
        if zone is None:
            return NOT_FOUND
        data = StaffZoneSerializer(zone, data=request.data, partial=True)
        data.is_valid(raise_exception=True)
        return Response(StaffZoneSerializer(data.save()).data)
