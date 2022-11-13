from api.router import get_controller, router
from shared.principal import Principal
from shared.routing import HttpMethod, RequestContext, success


@router.authorized_route("/reddit/subreddits/list/drafts", method=HttpMethod.GET)
def get_draft_subreddit_filters(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    results = controller.get_subreddit_filter_autocompletions_for_drafts_list_view(
        principal
    )

    return success({"filters": results})


@router.authorized_route("/reddit/subreddits/list/scheduled", method=HttpMethod.GET)
def get_scheduled_subreddit_filters(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    results = controller.get_subreddit_filter_autocompletions_for_scheduled_list_view(
        principal
    )

    return success({"filters": results})


@router.authorized_route("/reddit/subreddits/list/attention", method=HttpMethod.GET)
def get_attention_subreddit_filters(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    results = controller.get_subreddit_filter_autocompletions_for_attention_list_view(
        principal
    )

    return success({"filters": results})


@router.authorized_route("/reddit/subreddits/list/completed", method=HttpMethod.GET)
def get_completed_subreddit_filters(context: RequestContext, principal: Principal):
    controller = get_controller(principal)
    results = controller.get_subreddit_filter_autocompletions_for_completed_list_view(
        principal
    )

    return success({"filters": results})
