FROM public.ecr.aws/lambda/python:3.9

# Copy function code
COPY app.py ${LAMBDA_TASK_ROOT}

WORKDIR /tmp/install

COPY loader ./loader
COPY scheduler ./scheduler
COPY shared ./shared
COPY submitter ./submitter
COPY feedback ./feedback
COPY authorizer ./authorizer
COPY authenticator ./authenticator
COPY payment ./payment
COPY subscription_listener ./subscription_listener
COPY usage_tracker ./usage_tracker
COPY events ./events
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
