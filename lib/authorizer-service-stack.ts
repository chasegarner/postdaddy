import {
  HttpLambdaAuthorizer,
  HttpLambdaResponseType,
} from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import { Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Function,
} from "aws-cdk-lib/aws-lambda";
import { LogGroup, RetentionDays } from "aws-cdk-lib/aws-logs";
import { ISecret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import * as path from "path";
import { StageName } from "./types";

interface AuthorizerServiceStackProps extends StackProps {
  stage: StageName;
  alarmTopic: ITopic;
  userPoolId: string;
  appSecretKey: ISecret;
  originVerifyToken: string;
}

export class AuthorizerServiceStack extends Stack {
  private lambda: Function;
  private hmacAuthorizerLambda: Function;
  private originAuthorizerLambda: Function;
  private stage: StageName;
  constructor(
    scope: Construct,
    id: string,
    props: AuthorizerServiceStackProps,
  ) {
    super(scope, id, props);

    this.stage = props.stage;
    this.lambda = new DockerImageFunction(this, "AuthorizerLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["authorizer.app.handler"],
        },
      ),
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        REGION: props.env!.region!,
        USER_POOL_ID: props.userPoolId,
        APP_SECRET_KEY_NAME: props.appSecretKey.secretName,
        ORIGIN_VERIFY_TOKEN: props.originVerifyToken,
        AWS_EMF_NAMESPACE: "PostDaddy",
        AWS_EMF_SERVICE_NAME: "Authorizer",
      },
      timeout: Duration.seconds(20),
      logFormat: "JSON",
    });
    new LogGroup(this, "AuthorizerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${this.lambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.appSecretKey.grantRead(this.lambda);

    const alarmAction = new SnsAction(props.alarmTopic);

    // TODO (PD-8): Add a high latency alarm.

    new Alarm(this, "AuthorizerLambdaErrorAlarm", {
      metric: this.lambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The authorizer lambda is erroring out.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "AuthorizerLambdaThrottleAlarm", {
        metric: this.lambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The authorizer lambda is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }

    this.hmacAuthorizerLambda = new DockerImageFunction(
      this,
      "HmacAuthorizerLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authorizer.hmac.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          APP_SECRET_KEY_NAME: props.appSecretKey.secretName,
          ORIGIN_VERIFY_TOKEN: props.originVerifyToken,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "HmacAuthorizer",
        },
        timeout: Duration.seconds(5),
        logFormat: "JSON",
      },
    );
    new LogGroup(this, "HmacAuthorizerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${this.hmacAuthorizerLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    props.appSecretKey.grantRead(this.hmacAuthorizerLambda);

    // TODO (PD-8): Add a high latency alarm.

    new Alarm(this, "HmacAuthorizerLambdaErrorAlarm", {
      metric: this.hmacAuthorizerLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The HMAC authorizer lambda is erroring out.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "HmacAuthorizerLambdaThrottleAlarm", {
        metric: this.hmacAuthorizerLambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The HMAC authorizer lambda is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }

    this.originAuthorizerLambda = new DockerImageFunction(
      this,
      "OriginAuthorizerLambda",
      {
        memorySize: 1024,
        code: DockerImageCode.fromImageAsset(
          path.join(__dirname, "..", "services"),
          {
            cmd: ["authorizer.origin.handler"],
          },
        ),
        architecture: Architecture.ARM_64,
        environment: {
          STAGE: props.stage,
          ORIGIN_VERIFY_TOKEN: props.originVerifyToken,
          AWS_EMF_NAMESPACE: "PostDaddy",
          AWS_EMF_SERVICE_NAME: "OriginAuthorizer",
        },
        timeout: Duration.seconds(5),
        logFormat: "JSON",
      },
    );
    new LogGroup(this, "OriginAuthorizerLambdaLogGroup", {
      logGroupName: `/aws/lambda/${this.originAuthorizerLambda.functionName}`,
      retention: RetentionDays.THREE_MONTHS,
      removalPolicy:
        props.stage === "prod" ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    });

    // TODO (PD-8): Add a high latency alarm.

    new Alarm(this, "OriginAuthorizerLambdaErrorAlarm", {
      metric: this.originAuthorizerLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The origin authorizer lambda is erroring out.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    if (props.stage === "prod") {
      new Alarm(this, "OriginAuthorizerLambdaThrottleAlarm", {
        metric: this.originAuthorizerLambda.metricThrottles({
          period: Duration.minutes(5),
          statistic: "sum",
        }),
        threshold: 1,
        evaluationPeriods: 1,
        alarmDescription: "The origin authorizer lambda is getting throttled.",
        treatMissingData: TreatMissingData.NOT_BREACHING,
      }).addAlarmAction(alarmAction);
    }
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
      },
    );
  }

  makeOriginAuthorizer(id: string) {
    return new HttpLambdaAuthorizer(
      `OriginAuthorizer-${id}`,
      this.originAuthorizerLambda,
      {
        responseTypes: [HttpLambdaResponseType.SIMPLE],
        resultsCacheTtl: Duration.hours(1),
        identitySource: ["$request.header.x-origin-verify"],
      },
    );
  }
}
