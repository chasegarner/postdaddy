def scheduler_handler(event, context):
    from scheduler.app import handler

    return handler(event, context)


def loader_handler(event, context):
    from loader.app import handler

    return handler(event, context)


def submitter_handler(event, context):
    from submitter.app import handler

    return handler(event, context)


def feedback_handler(event, context):
    from feedback.app import handler

    return handler(event, context)


def authorizer_handler(event, context):
    from authorizer.app import handler

    return handler(event, context)


def authenticator_handler(event, context):
    from authenticator.app import handler

    return handler(event, context)


def payment_handler(event, context):
    from payment.app import handler

    return handler(event, context)


def subscription_handler(event, context):
    from subscription_listener.app import handler

    return handler(event, context)


def usage_handler(event, context):
    from usage_tracker.app import handler

    return handler(event, context)


def event_loader_handler(event, context):
    from events.loader import handler

    return handler(event, context)


def event_runner_handler(event, context):
    from events.runner import handler

    return handler(event, context)
