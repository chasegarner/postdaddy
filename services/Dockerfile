FROM public.ecr.aws/lambda/python:3.9

# Copy function code
COPY app.py ${LAMBDA_TASK_ROOT}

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

COPY api ./api
COPY authenticator ./authenticator
COPY authorizer ./authorizer
COPY config ./config
COPY events ./events
COPY indexing ./indexing
COPY payment ./payment
COPY post_submitter ./post_submitter
COPY shared ./shared
COPY usage_tracker ./usage_tracker
COPY uc_hook ./uc_hook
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

# Set the CMD to your handler (could also be done as a parameter override outside of the Dockerfile)
CMD [ "app.handler" ]
