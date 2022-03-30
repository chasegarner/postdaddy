import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Table } from "aws-cdk-lib/aws-dynamodb";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  StartingPosition,
} from "aws-cdk-lib/aws-lambda";
import {
  DynamoEventSource,
  SqsDlq,
} from "aws-cdk-lib/aws-lambda-event-sources";
import { Queue } from "aws-cdk-lib/aws-sqs";
import { Construct } from "constructs";
import * as path from "path";

interface UsageTrackerServiceStackProps extends StackProps {
  stage: string;
  usageTable: Table;
  subscriptionsTable: Table;
  redditAccountsTable: Table;
  redditPostsTable: Table;
}

export class UsageTrackerServiceStack extends Stack {
  constructor(
    scope: Construct,
    id: string,
    props: UsageTrackerServiceStackProps
  ) {
    super(scope, id, props);

    const usageTrackerLambda = new DockerImageFunction(
      this,
      "UsageTrackerLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["app.usage_handler"],
          }
        ),
        // Required because Docker is building on an Apple ARM platform. Either an ARM target
        // must be specified here or x86_64 must be specified to the Docker build command.
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          USAGE_TABLE_NAME: props.usageTable.tableName,
          POST_TABLE_NAME: props.redditPostsTable.tableName,
          ACCOUNTS_TABLE_NAME: props.redditAccountsTable.tableName,
          SUBSCRIPTION_TABLE_NAME: props.subscriptionsTable.tableName,
        },
        timeout: Duration.seconds(20),
      }
    );

    props.subscriptionsTable.grantStreamRead(usageTrackerLambda);
    props.redditAccountsTable.grantStreamRead(usageTrackerLambda);
    props.redditPostsTable.grantStreamRead(usageTrackerLambda);

    const deadLetterQueue = new Queue(this, "UsageStreamsDLQ");

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.subscriptionsTable, {
        startingPosition: StartingPosition.TRIM_HORIZON,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
      })
    );

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.redditAccountsTable, {
        startingPosition: StartingPosition.TRIM_HORIZON,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
      })
    );

    usageTrackerLambda.addEventSource(
      new DynamoEventSource(props.redditPostsTable, {
        startingPosition: StartingPosition.TRIM_HORIZON,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        maxBatchingWindow: Duration.seconds(5),
        onFailure: new SqsDlq(deadLetterQueue),
        retryAttempts: 5,
      })
    );

    props.usageTable.grant(
      usageTrackerLambda,
      "dynamodb:GetItem",
      "dynamodb:PutItem",
      "dynamodb:UpdateItem",
      "dynamodb:Query"
    );
  }
}
