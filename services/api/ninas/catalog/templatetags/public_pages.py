from django import template
from django.utils.html import format_html

register = template.Library()


@register.simple_tag
def detail(value, missing):
    """The owner's detail, or a visible marker while it is still blank (escaped either way)."""
    if value and str(value).strip():
        return value
    return format_html('<span class="missing">{}</span>', missing)
