def authorizer_handler(event, context):
    from authorizer.app import handler

    return handler(event, context)
