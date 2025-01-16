FROM public.ecr.aws/lambda/python:3.13

RUN dnf install gcc -y
RUN dnf install tar -y
RUN dnf install xz -y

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

COPY record_email ./record_email

COPY setup.py .

RUN pip install pdm
COPY pyproject.toml .
COPY pdm.lock .
RUN pdm export --without-hashes --format requirements > requirements.txt
# COPY requirements.txt  .
RUN pip3 install -r requirements.txt --target "${LAMBDA_TASK_ROOT}"

# Install wheel for the newer package format
RUN pip3 install wheel

RUN pip3 install . --target "${LAMBDA_TASK_ROOT}"

WORKDIR /tmp/ffmpeg
COPY ffmpeg-release-arm64-static.tar.xz .
RUN tar xvf ffmpeg-release-arm64-static.tar.xz
RUN mv ffmpeg-6.1-arm64-static/ffmpeg /usr/bin

WORKDIR ${LAMBDA_TASK_ROOT}

# Copy resource files to the temporary directory for use in Lambda invocations
COPY resources ./resources
