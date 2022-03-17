import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { SqsEventSource } from "aws-cdk-lib/aws-lambda-event-sources";
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface PostSubmissionServiceStackProps extends StackProps {
  stage: string;
  authorizationTableName: string;
}

export class PostSubmissionServiceStack extends Stack {
  queue: Queue;
  constructor(
    scope: Construct,
    id: string,
    props: PostSubmissionServiceStackProps
  ) {
    super(scope, id, props);

    const scheduledPostDql = new Queue(this, "ScheduledPostDQL");
    this.queue = new Queue(this, "ScheduledPostQueue", {
      deadLetterQueue: {
        queue: scheduledPostDql,
        maxReceiveCount: 3,
      },
    });

    const lambda = new DockerImageFunction(this, "PostSubmissionLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.submitter_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        POST_QUEUE_URL: this.queue.queueUrl,
        AUTHORIZATION_TABLE_NAME: props.authorizationTableName,
      },
      timeout: Duration.seconds(20),
    });

    const authTableReference = Table.fromTableName(
      this,
      "AuthTableReference",
      props.authorizationTableName
    );
    // Granting individually so that "scan" isn't granted.
    authTableReference.grant(
      lambda,
      "dynamodb:BatchGetItem",
      "dynamodb:ConditionCheckItem",
      "dynamodb:GetItem",
      "dynamodb:Query"
    );

    const sqsEventSource = new SqsEventSource(this.queue, {
      reportBatchItemFailures: true,
    });
    lambda.addEventSource(sqsEventSource);

    this.queue.grantConsumeMessages(lambda);

    // MANUAL STEP: Add the RedditApplication secret in the console as:
    // {"client_id": "...", "client_secret": "..."}
    const applicationSecret = Secret.fromSecretNameV2(
      this,
      "RedditAppSecretRef",
      "RedditApplication"
    );
    applicationSecret.grantRead(lambda);
  }
}
