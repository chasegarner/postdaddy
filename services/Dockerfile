FROM public.ecr.aws/lambda/python:3.9

# Copy function code
COPY app.py ${LAMBDA_TASK_ROOT}

WORKDIR /tmp/install

COPY api ./api
COPY authenticator ./authenticator
COPY authorizer ./authorizer
COPY config ./config
COPY events ./events
COPY payment ./payment
COPY post_submitter ./post_submitter
COPY shared ./shared
COPY usage_tracker ./usage_tracker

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
