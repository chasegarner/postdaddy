FROM public.ecr.aws/lambda/python:3.11

WORKDIR /tmp/install

# Install the AWS AppConfig lambda extension
# How to download the ZIP file:
# https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-integration-lambda-extensions-container-image.html
# https://docs.aws.amazon.com/appconfig/latest/userguide/appconfig-integration-lambda-extensions-versions.html
COPY appconfig_extension.zip appconfig_extension.zip
RUN mkdir -p /opt/extensions
RUN yum install -y unzip \
  && unzip -o appconfig_extension.zip -d /opt \
  && rm -f appconfig_extension.zip

COPY account_token_rotation ./account_token_rotation
COPY alert_listener ./alert_listener
COPY api ./api
COPY authenticator ./authenticator
COPY authorizer ./authorizer
COPY bounce ./bounce
COPY cleanup ./cleanup
COPY config ./config
COPY events ./events
COPY indexing ./indexing
COPY notifications ./notifications
COPY payment ./payment
COPY pipeline_watcher ./pipeline_watcher
COPY post_submitter ./post_submitter
COPY shared ./shared
COPY uc_hook ./uc_hook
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
