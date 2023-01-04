def api_handler(event, context):
    from api.app import handler

    return handler(event, context)


def post_loader_handler(event, context):
    from post_submitter.loader import handler

    return handler(event, context)


def post_submission_handler(event, context):
    from post_submitter.runner import handler

    return handler(event, context)


def feedback_api_handler(event, context):
    from api.feedback.app import handler

    return handler(event, context)


def authorizer_handler(event, context):
    from authorizer.app import handler

    return handler(event, context)


def hmac_authorizer_handler(event, context):
    from authorizer.hmac import handler

    return handler(event, context)


def authenticator_handler(event, context):
    from authenticator.app import handler

    return handler(event, context)


def payment_initiator_handler(event, context):
    from payment.api import handler

    return handler(event, context)


def payment_listener_handler(event, context):
    from payment.listener import handler

    return handler(event, context)


def usage_tracker_handler(event, context):
    from usage_tracker.app import handler

    return handler(event, context)


def event_loader_handler(event, context):
    from events.loader import handler

    return handler(event, context)


def event_runner_handler(event, context):
    from events.runner import handler

    return handler(event, context)


def config_validator_handler(event, context):
    from config.validator import handler

    return handler(event, context)


def indexing_api_handler(event, context):
    from indexing.api import handler

    return handler(event, context)


def indexing_listener_handler(event, context):
    from indexing.listener import handler

    return handler(event, context)


def user_pre_sign_up_handler(event, context):
    from authenticator.pre_signup import handler

    return handler(event, context)


def user_post_pre_sign_up_handler(event, context):
    from authenticator.post_pre_signup import handler

    return handler(event, context)


def post_authentication_handler(event, context):
    from authenticator.post_authentication import handler

    return handler(event, context)


def uc_hook_handler(event, context):
    from uc_hook.app import handler

    return handler(event, context)


def table_watcher_lambda(event, context):
    from watcher.app import handler

    return handler(event, context)
