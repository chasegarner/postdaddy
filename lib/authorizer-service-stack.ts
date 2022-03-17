import {
  HttpLambdaAuthorizer,
  HttpLambdaResponseType,
} from "@aws-cdk/aws-apigatewayv2-authorizers-alpha";
import { Duration, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
} from "aws-cdk-lib/aws-lambda";
import { Topic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import * as path from "path";

interface AuthorizerServiceStackProps extends StackProps {
  stage: string;
  alarmTopicArn: string;
  userPoolId: string;
}

export class AuthorizerServiceStack extends Stack {
  authorizer: HttpLambdaAuthorizer;
  constructor(
    scope: Construct,
    id: string,
    props: AuthorizerServiceStackProps
  ) {
    super(scope, id, props);

    const lambda = new DockerImageFunction(this, "AuthorizerLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.authorizer_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        REGION: props.env!.region!,
        USER_POOL_ID: props.userPoolId,
      },
      timeout: Duration.seconds(20),
    });

    this.authorizer = new HttpLambdaAuthorizer("RedditApiAuthorizer", lambda, {
      responseTypes: [HttpLambdaResponseType.SIMPLE], // Define if returns simple and/or iam response
      resultsCacheTtl: Duration.minutes(5),
      identitySource: [
        // TODO: The comment below is a cope. Fix it the right way.
        // Cookie is the real authorization source but it causes problems when testing.
        "$request.header.Authorization",
      ],
    });

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicRedditAuthorizer",
      props.alarmTopicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a high latency alarm.

    new Alarm(this, "RedditApiAuthorizerErrorAlarm", {
      metric: lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The Lambda-based authorizer for the Reddit APIs failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "RedditApiAuthorizerThrottleAlarm", {
      metric: lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The Lamba-based authorizer for the Reddit APIs is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
