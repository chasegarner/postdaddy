FROM public.ecr.aws/lambda/python:3.11.2023.11.18.02

WORKDIR /tmp/install

COPY account_token_rotation ./account_token_rotation
COPY alert_listener ./alert_listener
COPY api ./api
COPY authenticator ./authenticator
COPY authorizer ./authorizer
COPY bounce ./bounce
COPY cleanup ./cleanup
COPY config ./config
COPY events ./events
COPY hooks ./hooks
COPY indexing ./indexing
COPY notifications ./notifications
COPY payment ./payment
COPY pipeline_watcher ./pipeline_watcher
COPY post_submitter ./post_submitter
COPY shared ./shared
COPY usage_tracker ./usage_tracker
COPY watcher ./watcher

COPY setup.py .

# Install the function's dependencies using file requirements.txt
# from your project folder.
COPY requirements.txt  .
RUN pip3 install -r requirements.txt --target "${LAMBDA_TASK_ROOT}"

# Install wheel for the newer package format
RUN pip3 install wheel

RUN pip3 install . --target "${LAMBDA_TASK_ROOT}"

WORKDIR ${LAMBDA_TASK_ROOT}
