import { HttpApi, HttpMethod } from "@aws-cdk/aws-apigatewayv2-alpha";
import { HttpLambdaIntegration } from "@aws-cdk/aws-apigatewayv2-integrations-alpha";
import { Duration, Stack, StackProps, Tags } from "aws-cdk-lib";
import { Alarm, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import { SnsAction } from "aws-cdk-lib/aws-cloudwatch-actions";
import { Effect, Policy, PolicyStatement } from "aws-cdk-lib/aws-iam";
import {
  Architecture,
  DockerImageCode,
  DockerImageFunction,
  Tracing,
} from "aws-cdk-lib/aws-lambda";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import { Secret } from "aws-cdk-lib/aws-secretsmanager";
import { ITopic, Topic } from "aws-cdk-lib/aws-sns";
import { Construct } from "constructs";
import * as path from "path";

interface FeedbackServiceStackProps extends StackProps {
  api: HttpApi;
  userPoolArn: string;
  stage: string;
  alarmTopic: ITopic;
  userPoolId: string;
}

export class FeedbackServiceStack extends Stack {
  constructor(scope: Construct, id: string, props: FeedbackServiceStackProps) {
    super(scope, id, props);

    const telegramSecretName = "TelegramFeedbackKey";

    const alarmSnsTopic = Topic.fromTopicArn(
      this,
      "AlarmSnsTopicMainApiLambdas",
      props.alarmTopic.topicArn
    );
    const alarmAction = new SnsAction(alarmSnsTopic);

    const feedbackLambda = new DockerImageFunction(this, "FeedbackLambda", {
      memorySize: 1024,
      code: DockerImageCode.fromImageAsset(
        path.join(__dirname, "..", "services"),
        {
          cmd: ["app.feedback_api_handler"],
        }
      ),
      // Required because Docker is building on an Apple ARM platform. Either an ARM target
      // must be specified here or x86_64 must be specified to the Docker build command.
      architecture: Architecture.ARM_64,
      environment: {
        STAGE: props.stage,
        TELEGRAM_SECRET_NAME: telegramSecretName,
        USER_POOL_ID: props.userPoolId,
      },
      logRetention: RetentionDays.FIVE_DAYS,
      timeout: Duration.seconds(20),
      tracing: Tracing.ACTIVE,
    });

    // TODO: Update for production, setting a retention period
    // lambda.logGroup.applyRemovalPolicy(RemovalPolicy.DESTROY);

    const secret = Secret.fromSecretNameV2(
      this,
      "TelegramSecretReference",
      telegramSecretName
    );

    feedbackLambda.role?.attachInlinePolicy(
      new Policy(this, "ReadUserPoolPolicyForFeedback", {
        statements: [
          new PolicyStatement({
            actions: ["cognito-idp:GetUser"],
            resources: [props.userPoolArn],
            effect: Effect.ALLOW,
          }),
        ],
      })
    );

    secret.grantRead(feedbackLambda);

    const feedbackLambdaIntegration = new HttpLambdaIntegration(
      "RPSFeedbackLambdaApiIntegration",
      feedbackLambda
    );

    props.api.addRoutes({
      path: "/support/{proxy+}",
      integration: feedbackLambdaIntegration,
      methods: [HttpMethod.POST],
    });

    // TODO: Add a high latency alarm

    new Alarm(this, "FeedbackBotErrorAlarm", {
      metric: feedbackLambda.metricErrors({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lambda-based Feedback Bot failed unexpectedly.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);

    new Alarm(this, "FeedbackBotThrottleAlarm", {
      metric: feedbackLambda.metricThrottles({
        period: Duration.minutes(5),
        statistic: "sum",
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "The Lamba-based Feedback Bot is getting throttled.",
      treatMissingData: TreatMissingData.NOT_BREACHING,
    }).addAlarmAction(alarmAction);
  }
}
