import asyncio
import functools


def async_lambda_handler(async_func):
    """
    A decorator that lets you write your Lambda handler as an async function,
    but still expose a synchronous function to the AWS Lambda runtime.
    """

    @functools.wraps(async_func)
    def wrapper(event, context):
        # Each invocation creates and runs a new event loop
        return asyncio.run(async_func(event, context))

    return wrapper
