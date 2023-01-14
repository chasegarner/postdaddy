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
  Function,
} from "aws-cdk-lib/aws-lambda";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import * as path from "path";

interface AuthorizerServiceStackProps extends StackProps {
  stage: string;
  alarmTopic: ITopic;
  userPoolId: string;
  appSecretKey: ISecret;
}

export class AuthorizerServiceStack extends Stack {
  private lambda: Function;
  private hmacAuthorizerLambda: Function;
  private stage: string;
  constructor(
    scope: Construct,
    id: string,
    props: AuthorizerServiceStackProps
  ) {
    super(scope, id, props);

    this.stage = props.stage;
    this.lambda = new DockerImageFunction(this, "AuthorizerLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["authorizer.app.handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        REGION: props.env!.region!,
        USER_POOL_ID: props.userPoolId,
        APP_SECRET_KEY_NAME: props.appSecretKey.secretName,
      },
      timeout: Duration.seconds(20),
    });

    props.appSecretKey.grantRead(this.lambda);

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicRedditAuthorizer",
      props.alarmTopic.topicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    // TODO: Add a high latency alarm.

    new Alarm(this, "RedditApiAuthorizerErrorAlarm", {
      metric: this.lambda.metricErrors({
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
      metric: this.lambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription:
        "The Lamba-based authorizer for the Reddit APIs is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    this.hmacAuthorizerLambda = new DockerImageFunction(
      this,
      "HmacAuthorizerLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authorizer.hmac.handler"],
          }
        ),
        // Required because Docker is building on an Apple ARM platform. Either an ARM target
        // must be specified here or x86_64 must be specified to the Docker build command.
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          APP_SECRET_KEY_NAME: props.appSecretKey.secretName,
        },
        timeout: Duration.seconds(5),
      }
    );

    props.appSecretKey.grantRead(this.hmacAuthorizerLambda);
  }

  makeAuthorizer(id: string) {
    const isDev = this.stage === "dev";

    return new HttpLambdaAuthorizer(`RedditApiAuthorizer-${id}`, this.lambda, {
      responseTypes: [HttpLambdaResponseType.SIMPLE],
      resultsCacheTtl: isDev ? Duration.seconds(0) : Duration.minutes(5),
      identitySource: [
        isDev ? "$request.header.Authorization" : "$request.header.Cookie",
      ],
    });
  }

  makeHmacAuthorizer(id: string) {
    return new HttpLambdaAuthorizer(
      `HmacAuthorizer-${id}`,
      this.hmacAuthorizerLambda,
      {
        responseTypes: [HttpLambdaResponseType.SIMPLE],
        resultsCacheTtl: Duration.seconds(0),
        identitySource: ["$request.header.Authorization"],
      }
    );
  }
}
