from django.urls import path, include
from .views import *
from .discovery import discovery_feed, discovery_collection, multi_collections, recommendations, homepage_collections, homepage_offers, homepage_organic
from .marketplace_context import item_marketplace_context_v2
from rest_framework.routers import DefaultRouter

router = DefaultRouter()
router.register(r"banners", BannerViewSet, basename="banners")
router.register(r"vendor-blogs", BlogPostViewSet, basename="vendor-blogs")
router.register(r"api/moderation/banners", AdminBannerApprovalViewSet, basename="moderation-banners")
router.register(r"vendor/banners", VendorBannerViewSet, basename="vendor-banners")
router.register(r"vendor/blogs", VendorBlogViewSet, basename="vendorBlogs")
router.register(r"vendor/items", VendorItemRequestViewSet, basename="vendor-items")

vendor_blog_list = VendorBlogViewSet.as_view({"get": "list", "post": "create"})
vendor_blog_detail = VendorBlogViewSet.as_view({
    "get": "retrieve", "put": "update", "patch": "partial_update", "delete": "destroy"
})
vendor_banner_list = VendorBannerViewSet.as_view({"get": "list", "post": "create"})
blog_list = BlogPostViewSet.as_view({"get": "list", "post": "create"})
blog_detail = BlogPostViewSet.as_view({
    "get": "retrieve", "put": "update", "patch": "partial_update", "delete": "destroy"
})
blog_comment = BlogPostViewSet.as_view({"post": "comment"})
blog_react = BlogPostViewSet.as_view({"post": "react"})
blog_remove_reaction = BlogPostViewSet.as_view({"delete": "remove_reaction"})
admin_blog_list = AdminBlogApprovalViewSet.as_view({"get": "list"})
admin_blog_approve = AdminBlogApprovalViewSet.as_view({"post": "approve"})
admin_blog_deny = AdminBlogApprovalViewSet.as_view({"post": "deny"})

urlpatterns = [
    path("", include(router.urls)),
    path("api/vendor/blogs/", vendor_blog_list, name="vendor-blog-list"),
    path("api/vendor/blogs/<int:pk>/", vendor_blog_detail, name="vendor-blog-detail"),
    path("api/vendor/banners/", vendor_banner_list, name="vendor-banner-list"),
    path("api/vendor/banners/<int:pk>/", banner_detail, name="banner-detail"),
    path("api/vendor/history/timeline/", VendorHistoryTimelineView.as_view(), name="vendor-history-timeline"),
    path("filters/", filters_view, name="filters"),
    path("filter-products/", products_view, name="products"),
    # The production proxy forwards only /api/* to Django, so the app must use these.
    path("api/filters/", filters_view, name="api-filters"),
    path("api/filter-products/", products_view, name="api-products"),
    path("api/brands/", list_brands, name="list_brands"),
    path("api/brands/<int:brand_id>/categories/", brand_categories, name="brand-categories"),
    path("api/discovery/", discovery_feed, name="discovery-feed"),
    path("api/discovery-collection/", discovery_collection, name="discovery-collection"),
    path("api/recommendations/", recommendations, name="recommendations"),
    path("api/homepage-offers/", homepage_offers, name="homepage-offers"),
    path("api/homepage-organic/", homepage_organic, name="homepage-organic"),
    path("api/homepage-collections/", homepage_collections, name="homepage-collections"),
    path("api/items/<int:pk>/marketplace-context/", item_marketplace_context_v2, name="item-marketplace-context"),
    path("api/multi-collections/", multi_collections, name="multi-collections"),
    path("api/blogs/", blog_list, name="list_blogs"),
    path("api/blogs/<int:pk>/", blog_detail, name="blog_detail"),
    path("api/blogs/<int:pk>/comment/", blog_comment, name="blog_comment"),
    path("api/blogs/<int:pk>/react/", blog_react, name="blog_react"),
    path("api/blogs/<int:pk>/remove_reaction/", blog_remove_reaction, name="blog_remove_reaction"),
    path("api/blogs/<int:pk>/view/", record_blog_view, name="blog_record_view"),
    path("api/blogs/popular/", PopularBlogPostsViewSet.as_view({"get": "list"}), name="popular_blogs"),
    path("api/admin/blogs/", admin_blog_list, name="admin_blog_list"),
    path("api/admin-approve/blogs/<int:pk>/approve/", admin_blog_approve, name="admin_blog_approve"),
    path("api/admin-approve/blogs/<int:pk>/deny/", admin_blog_deny, name="admin_blog_deny"),
    path("api/banners-list/", BannerListView.as_view(), name="banners-all"),
    path("api/upload/", FileUploadView.as_view(), name="file-upload"),
    path("api/faqs/", FAQListCreateView.as_view(), name="faq-list-create"),
    path("api/faqs/<int:pk>/", FAQDetailView.as_view(), name="faq-detail"),
    path("api/wishlist/", WishlistAPIView.as_view(), name="wishlist"),
    path("api/wishlist/add/<int:pk>/", WishlistAPIView.as_view(), name="wishlist-item"),
    path("api/wishlist/remove/<int:pk>/", WishlistAPIView.as_view(), name="wishlist-remove"),
    path("api/rate-V/<int:vendor_id>/rate/", VendorRatingView.as_view(), name="vendor-rate"),
    path("api/vendor-reviews/", VendorReviewsUnifiedView.as_view(), name="vendor-rating-page"),

    # Careers
    path("api/careers/", career_vacancies_api, name="career-vacancies"),
    path("api/careers/<int:pk>/", career_vacancy_detail_api, name="career-vacancies"),
    path("api/opening/<int:pk>/", job_vacancy_detail_api, name="job-vacancy-detail"),
    path("api/careers/stats/", career_stats_api, name="career-stats"),
    path("api/careers/apply/", apply_for_job_api, name="career-apply"),
    path("api/applications/", get_job_applications_api, name="job-applications"),
    path("api/applications/unseen/", unseen_applications_count_api, name="unseen-applications-count"),
    path("api/applications/<int:pk>/seen/", mark_application_seen, name="mark-application-seen"),
]