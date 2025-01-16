import { Stage, StageProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import { ApplicationConfigStack } from "./application-config-stack";
import { AuthenticationServiceStack } from "./authentication-service-stack";
import { AuthorizerServiceStack } from "./authorizer-service-stack";
import { BaseApiStack } from "./base-api-stack";
import { CertificateStack } from "./certificate-stack";
import { ConfigurationPipelineStack } from "./configuration-pipeline";
import { EventLoaderServiceStack } from "./event-loader-service-stack";
import { EventRunnerServiceStack } from "./event-runner-service-stack";
import { HomepageAppStack } from "./homepage-app-stack";
import { HooksApiStack } from "./hooks-api-stack";
import { RedditIndexingServiceStack } from "./reddit-indexing-service-stack";
import { PaymentWebhookStack } from "./payment-webhook-stack";
import { PostLoaderServiceStack } from "./post-loader-service-stack";
import { ApiServiceStack } from "./api-service-stack";
import { RedditPostSubmissionServiceStack } from "./reddit-post-submission-service-stack";
import { RumMonitorStack } from "./rum-monitor-stack";
import { StageConfig } from "./stage-config";
import { SharedResourceStack } from "./shared-resource-stack";
import { TableWatcherServiceStack } from "./table-watcher-service";
import { UcHookServiceStack } from "./uc-hook-service";
import { UsageTrackerServiceStack } from "./usage-tracker-service-stack";
import { UserPoolStack } from "./user-stack";
import { WebClientAppStack } from "./web-client-app-stack";
import { CloudfrontCertificateStack } from "./cloudfront-certificate-stack";
import { CognitoCertificateStack } from "./cognito-certificate-stack";
import { EmailConfigStack } from "./email-config-stack";
import { AlertListenerStack } from "./alert-listener-stack";
import { AccountConnectionTokenRotationServiceStack } from "./account-connection-token-rotation-service";
import { CleanupServiceStack } from "./cleanup-service-stack";
import { WafStack } from "./waf-stack";
import { ActiveCampaignHookProcessorStack } from "./active-campaign-hook-processor";
import { StageName } from "./types";
import { EmailSenderServiceStack } from "./email-sender-service-stack";
import { CdkCleanupStack } from "./cdk-cleanup-stack";
import { DowntimeAppStack } from "./dt/downtime-app-stack";
import { DowntimeRedirectStack } from "./dt/downtime-redirect-stack";
import { DowntimeApiServiceStack } from "./dt/downtime-api-service-stack";

interface ApplicationStageProps extends StageProps {
  stage: StageName;
  stageConfig: StageConfig;
  publishWebsites: boolean;
}

/**
 * Deployable unit of web service this
 */
export class ApplicationStage extends Stage {
  stage: StageName;
  webDomainName: string;
  baseApiEndpoint: string;

  constructor(scope: Construct, id: string, props: ApplicationStageProps) {
    super(scope, id, props);

    this.stage = props.stage;

    const webDomainName = props.stageConfig.webDomainName;
    this.webDomainName = webDomainName;
    const baseApiEndpoint = props.stageConfig.baseApiEndpoint;
    const authApiEndpoint = props.stageConfig.authApiEndpoint;
    const alarmTopicArn = props.stageConfig.alarmTopicArn;
    const countryWhitelistPerCapita: string[] =
      props.stageConfig.countryWhitelistPerCapita;
    const countryWhitelistForConvenience: string[] =
      props.stageConfig.countryWhitelistForConvenience;
    const countryWhitelist = countryWhitelistPerCapita.concat(
      countryWhitelistForConvenience,
    );
    const imgurClientId = "4682dce69de7062";

    const originVerifyToken = "dd0bb5142d0399d53fb5a53ca44ba43c";
    const emailMarketingEnabled = false;

    const subdomains = [
      "www",
      "auth",
      "app",
      "api",
      "support",
      "blog",
      "status",
      "hooks",
    ];

    const certificateStack = new CertificateStack(this, "Certificates", {
      stage: props.stage,
      webDomainName,
      hostedZoneId: props.stageConfig.hostedZoneId,
      subdomains,
    });

    let cognitoCertificateStack: CognitoCertificateStack | undefined =
      undefined;

    const cloudfrontCertificateStack = new CloudfrontCertificateStack(
      this,
      "CloudfrontCertificates",
      {
        webDomainName,
        hostedZone: certificateStack.hostedZone,
        regionalCertificate: certificateStack.regionalCertificate,
        stage: props.stage,
        subdomains,
        env: {
          region: "us-east-1",
        },
        crossRegionReferences: true,
        defaultRegion: props.stageConfig.region,
      },
    );

    let webAclId = undefined;

    if (props.stage === "prod") {
      new DowntimeAppStack(this, "DowntimeApp", {
        stage: props.stage,
        hostedZone: certificateStack.hostedZone,
        cloudfrontCertificate: cloudfrontCertificateStack.cloudfrontCertificate,
        webDomainName,
        baseApiEndpoint,
        countryWhitelist,
        crossRegionReferences: true,
      });
      new DowntimeRedirectStack(this, "DowntimeRedirect", {
        webDomainName,
        cloudfrontCertificate: cloudfrontCertificateStack.cloudfrontCertificate,
        applicationSubdomain: props.stageConfig.applicationSubdomain,
        hostedZone: certificateStack.hostedZone,
        countryWhitelist,
        crossRegionReferences: true,
      });
      new DowntimeApiServiceStack(this, "DowntimeApi", {
        certificate: cloudfrontCertificateStack.cloudfrontCertificate,
        hostedZone: certificateStack.hostedZone,
        countryWhitelist,
        webDomainName,
        baseApiEndpoint,
        crossRegionReferences: true,
      });
      return;
    }

    if (props.publishWebsites) {
      const homepageAppStack = new HomepageAppStack(this, "HomepageApp", {
        stage: props.stage,
        hostedZone: certificateStack.hostedZone,
        cloudfrontCertificate: cloudfrontCertificateStack.cloudfrontCertificate,
        webDomainName,
        baseApiEndpoint,
        countryWhitelist,
        authApiEndpoint,
        crossRegionReferences: true,
      });

      cognitoCertificateStack = new CognitoCertificateStack(
        this,
        "CognitoCertificates",
        {
          webDomainName,
          hostedZone: certificateStack.hostedZone,
          regionalCertificate: certificateStack.regionalCertificate,
          stage: props.stage,
          subdomains,
          env: {
            region: "us-east-1",
          },
          crossRegionReferences: true,
          defaultRegion: props.stageConfig.region,
        },
      );

      cognitoCertificateStack.addDependency(
        homepageAppStack,
        "Cognito custom domain usage requires an A record for the base domain, so the homepage must be set up before the user pool can be successfully created.",
      );

      new WebClientAppStack(this, "WebClientApp", {
        webDomainName,
        baseApiEndpoint,
        cloudfrontCertificate: cloudfrontCertificateStack.cloudfrontCertificate,
        applicationSubdomain: props.stageConfig.applicationSubdomain,
        hostedZone: certificateStack.hostedZone,
        countryWhitelist,
        authApiEndpoint,
        rum: props.stageConfig.rum,
        crossRegionReferences: true,
        stage: props.stage,
      });
    }

    const sharedResourceStack = new SharedResourceStack(this, "Resources", {
      stage: props.stage,
      env: props.env,
      alarmTopicArn,
    });

    // if (props.stage === "prod") {
    //   // Only deploy the WAF stack in production since it costs extra $$$
    //   const wafStack = new WafStack(this, "WafRules", {
    //     stage: props.stage,
    //     env: {
    //       region: "us-east-1",
    //     },
    //     crossRegionReferences: true,
    //   });
    //   webAclId = wafStack.webAclId;
    // }

    new EmailConfigStack(this, "EmailConfiguration", {
      stage: props.stage,
      hostedZone: certificateStack.hostedZone,
      alarmTopic: sharedResourceStack.alarmTopic,
    });

    new AccountConnectionTokenRotationServiceStack(
      this,
      "AccountConnectionTokenRotationService",
      {
        stage: props.stage,
        alarmTopic: sharedResourceStack.alarmTopic,
        socialAccountsTable: sharedResourceStack.socialAccountsTable,
        socialAccountsTableTokenRotationIndexName:
          sharedResourceStack.socialAccountsTableTokenRotationIndexName,
        eventsQueue: sharedResourceStack.eventsQueue,
        eventsTable: sharedResourceStack.scheduledEventsTable,
      },
    );

    const userPoolStack = new UserPoolStack(this, "UserPool", {
      webDomainName,
      env: props.env,
      stage: props.stage,
      cognitoCustomDomainCertificate:
        cognitoCertificateStack?.cognitoCustomDomainCertificate,
      hostedZone: certificateStack.hostedZone,
      temporaryAuthorizationTable:
        sharedResourceStack.pendingAuthorizationsTable,
      miscAuthTable: sharedResourceStack.miscAuthTable,
      crossRegionReferences: true,
      alarmTopic: sharedResourceStack.alarmTopic,
      usersTable: sharedResourceStack.usersTable,
      appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
    });

    // Even though I could programatically get the user pool ID and ARN via UserPoolStack, it creates dependencies
    // on other stacks which significantly impacts deployment time.
    const userPoolId = props.stageConfig.userPool.id;
    const userPoolArn = props.stageConfig.userPool.arn;

    const authorizerServiceStack = new AuthorizerServiceStack(
      this,
      "AuthorizerService",
      {
        stage: props.stage,
        alarmTopic: sharedResourceStack.alarmTopic,
        userPoolId,
        env: props.env,
        appSecretKey: sharedResourceStack.encKeySecret,
        originVerifyToken,
      },
    );

    const authenticationServiceStack = new AuthenticationServiceStack(
      this,
      "AuthenticationService",
      {
        stage: props.stage,
        webDomainName,
        certificate: cloudfrontCertificateStack.cloudfrontCertificate,
        hostedZone: certificateStack.hostedZone,
        userPoolStack,
        pendingAuthorizationsTable:
          sharedResourceStack.pendingAuthorizationsTable,
        alarmTopic: sharedResourceStack.alarmTopic,
        miscAuthTable: sharedResourceStack.miscAuthTable,
        appSecretKey: sharedResourceStack.encKeySecret,
        usersTable: sharedResourceStack.usersTable,
        countryWhitelist,
        originVerifyToken,
        authorizerServiceStack,
        crossRegionReferences: true,
        webAclId,
        eventTable: sharedResourceStack.scheduledEventsTable,
        eventQueue: sharedResourceStack.eventsQueue,
        sendEmailQueue: sharedResourceStack.sendEmailQueue,
        appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
        emailMarketingEnabled,
      },
    );

    new RumMonitorStack(this, "RumMonitorStack", {
      stage: props.stage,
      webDomainName,
      alarmTopic: sharedResourceStack.alarmTopic,
    });

    const eventRunnerServiceStack = new EventRunnerServiceStack(
      this,
      "EventRunnerService",
      {
        eventsQueue: sharedResourceStack.eventsQueue,
        eventsDlq: sharedResourceStack.eventsDlq,
        stage: props.stage,
        socialAccountsTable: sharedResourceStack.socialAccountsTable,
        redditApplicationSecret: sharedResourceStack.redditApplicationSecret,
        redgifsSecret: sharedResourceStack.redgifsSecret,
        webDomainName,
        baseApiEndpoint,
        alarmTopic: sharedResourceStack.alarmTopic,
        postTable: sharedResourceStack.postTable,
        postTableIndexName: sharedResourceStack.fireDateIndexName,
        teamTable: sharedResourceStack.teamTable,
        userPoolArn,
        userPoolId,
        eventTable: sharedResourceStack.scheduledEventsTable,
        redditPostImportTable: sharedResourceStack.redditPostImportTable,
        ucSecret: sharedResourceStack.ucSecret,
        contentFilesystemTable: sharedResourceStack.contentFilesystemTable,
        subredditManagerTable: sharedResourceStack.subredditManagementTable,
        filterTrackerTable: sharedResourceStack.filterTrackerTable,
        usageTable: sharedResourceStack.usageTrackingTable,
        usersTable: sharedResourceStack.usersTable,
        lemonsqueezySecret: sharedResourceStack.lemonsqueezySecret,
        subscriptionTable: sharedResourceStack.subscriptionsTable,
        activeCampaignSecret: sharedResourceStack.activeCampaignSecret,
        customerAnalyticsTable: sharedResourceStack.customerAnalyticsTable,
        maxmindSecret: sharedResourceStack.maxmindSecret,
        sendEmailQueue: sharedResourceStack.sendEmailQueue,
        appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
        emailMarketingEnabled,
      },
    );

    new EventLoaderServiceStack(this, "EventLoaderService", {
      stage: props.stage,
      eventTable: sharedResourceStack.scheduledEventsTable,
      eventTableFireIndexName: sharedResourceStack.fireDateIndexName,
      eventsQueue: sharedResourceStack.eventsQueue,
      alarmTopic: sharedResourceStack.alarmTopic,
    });

    new CleanupServiceStack(this, "CleanupService", {
      stage: props.stage,
      cleanupQueue: sharedResourceStack.cleanupQueue,
      cleanupDlq: sharedResourceStack.cleanupDlq,
      postTable: sharedResourceStack.postTable,
      postTableIndexName: sharedResourceStack.fireDateIndexName,
      alarmTopic: sharedResourceStack.alarmTopic,
      operationLockTable: sharedResourceStack.operationLockTable,
    });

    const baseApiStack = new BaseApiStack(this, "BaseApiStack", {
      webDomainName,
      certificate: cloudfrontCertificateStack.cloudfrontCertificate,
      stage: props.stage,
      authorizerServiceStack,
      hostedZone: certificateStack.hostedZone,
      countryWhitelist,
      originVerifyToken,
      webAclId,
      crossRegionReferences: true,
    });

    const apiServiceStack = new ApiServiceStack(this, "ApiService", {
      api: baseApiStack.api,
      webDomainName,
      baseApiEndpoint,
      userPoolArn,
      stage: props.stage,
      alarmTopic: sharedResourceStack.alarmTopic,
      subscriptionsTable: sharedResourceStack.subscriptionsTable,
      usageTrackingTable: sharedResourceStack.usageTrackingTable,
      redditApplicationSecret: sharedResourceStack.redditApplicationSecret,
      cursorEncSecret: sharedResourceStack.encKeySecret,
      userPoolId,
      pendingAuthorizationsTable:
        sharedResourceStack.pendingAuthorizationsTable,
      postTable: sharedResourceStack.postTable,
      socialAccountsTable: sharedResourceStack.socialAccountsTable,
      settingsTable: sharedResourceStack.settingsTable,
      redditPostImportTable: sharedResourceStack.redditPostImportTable,
      eventsQueue: sharedResourceStack.eventsQueue,
      teamTable: sharedResourceStack.teamTable,
      eventTable: sharedResourceStack.scheduledEventsTable,
      redditIndexingQueue: sharedResourceStack.redditIndexingQueue,
      redditIndexTable: sharedResourceStack.redditIndexTable,
      subredditManagementTable: sharedResourceStack.subredditManagementTable,
      contentFilesystemTable: sharedResourceStack.contentFilesystemTable,
      ucSecret: sharedResourceStack.ucSecret,
      imgurClientId,
      usersTable: sharedResourceStack.usersTable,
      filterTrackerTable: sharedResourceStack.filterTrackerTable,
      crispSecret: sharedResourceStack.crispSecret,
      authorizerServiceStack,
      fireDateIndexName: sharedResourceStack.fireDateIndexName,
      redgifsSecret: sharedResourceStack.redgifsSecret,
      tiktokSecret: sharedResourceStack.tiktokSecret,
      imgvaultSecret: sharedResourceStack.imgvaultSecret,
      thirdPartyUploadTrackerTable:
        sharedResourceStack.thirdPartyUploadTrackerTable,
      lemonsqueezySecret: sharedResourceStack.lemonsqueezySecret,
      operationLockTable: sharedResourceStack.operationLockTable,
      cleanupQueue: sharedResourceStack.cleanupQueue,
      customerAnalyticsTable: sharedResourceStack.customerAnalyticsTable,
      maxmindSecret: sharedResourceStack.maxmindSecret,
      churnTable: sharedResourceStack.churnTable,
      sendEmailQueue: sharedResourceStack.sendEmailQueue,
      appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
      emailMarketingEnabled,
    });

    const usageTrackerServiceStack = new UsageTrackerServiceStack(
      this,
      "UsageTrackerService",
      {
        stage: props.stage,
        subscriptionsTable: sharedResourceStack.subscriptionsTable,
        socialAccountsTable: sharedResourceStack.socialAccountsTable,
        usageTrackingTable: sharedResourceStack.usageTrackingTable,
        postTable: sharedResourceStack.postTable,
        alarmTopic: sharedResourceStack.alarmTopic,
        contentFilesystemTable: sharedResourceStack.contentFilesystemTable,
        redditPostImportTable: sharedResourceStack.redditPostImportTable,
        eventsQueue: sharedResourceStack.eventsQueue,
        eventsTable: sharedResourceStack.scheduledEventsTable,
      },
    );

    const redditPostSubmissionServiceStack =
      new RedditPostSubmissionServiceStack(
        this,
        "RedditPostSubmissionService",
        {
          stage: props.stage,
          socialAccountsTable: sharedResourceStack.socialAccountsTable,
          redditApplicationSecret: sharedResourceStack.redditApplicationSecret,
          redgifsSecret: sharedResourceStack.redgifsSecret,
          imgvaultSecret: sharedResourceStack.imgvaultSecret,
          baseApiEndpoint,
          postTable: sharedResourceStack.postTable,
          alertTopic: sharedResourceStack.alertTopic,
          alarmTopic: sharedResourceStack.alarmTopic,
          contentFilesystemTable: sharedResourceStack.contentFilesystemTable,
          imgurClientId,
          fireDateIndexName: sharedResourceStack.fireDateIndexName,
          subscriptionsTable: sharedResourceStack.subscriptionsTable,
          thirdPartyUploadTrackerTable:
            sharedResourceStack.thirdPartyUploadTrackerTable,
          appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
          sendEmailQueue: sharedResourceStack.sendEmailQueue,
          usersTable: sharedResourceStack.usersTable,
        },
      );

    const postLoaderServiceStack = new PostLoaderServiceStack(
      this,
      "PostLoaderService",
      {
        stage: props.stage,
        postTable: sharedResourceStack.postTable,
        fireDateIndexName: sharedResourceStack.fireDateIndexName,
        redditPostQueue: redditPostSubmissionServiceStack.queue,
        alarmTopic: sharedResourceStack.alarmTopic,
        subscriptionTable: sharedResourceStack.subscriptionsTable,
        usageTrackingTable: sharedResourceStack.usageTrackingTable,
        usersTable: sharedResourceStack.usersTable,
        appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
        socialAccountsTable: sharedResourceStack.socialAccountsTable,
      },
    );

    const pipelineName = "PostDaddyConfiguration";
    const appConfig = new ApplicationConfigStack(
      this,
      "ApplicationConfigStack",
      {
        lemonsqueezySecret: sharedResourceStack.lemonsqueezySecret,
        pipelineName,
        subscriptionTable: sharedResourceStack.subscriptionsTable,
        alarmTopic: sharedResourceStack.alarmTopic,
        stage: props.stage,
      },
    );
    new ConfigurationPipelineStack(this, "ConfigPipeline", {
      stage: props.stage,
      validationLambda: appConfig.validationLambda,
      applicationConfigurationBucket:
        sharedResourceStack.applicationConfigurationBucket,
      codestarRoleArn: props.stageConfig.codestarRoleArn,
      pipelineName,
    });

    new RedditIndexingServiceStack(this, "RedditIndexingService", {
      stage: props.stage,
      domainName: webDomainName,
      hostedZone: certificateStack.hostedZone,
      authorizerServiceStack,
      userPoolId,
      userPoolArn,
      redditIndexingQueue: sharedResourceStack.redditIndexingQueue,
      redditIndexingDlq: sharedResourceStack.redditIndexingDlq,
      redditIndexTable: sharedResourceStack.redditIndexTable,
      settingsTable: sharedResourceStack.settingsTable,
      alarmTopic: sharedResourceStack.alarmTopic,
      redditSecret: sharedResourceStack.redditApplicationSecret,
      socialAccountsTable: sharedResourceStack.socialAccountsTable,
      usersTable: sharedResourceStack.usersTable,
      appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
    });

    const hooksApiStack = new HooksApiStack(this, "HooksApiStack", {
      webDomainName,
      certificate: cloudfrontCertificateStack.cloudfrontCertificate,
      stage: props.stage,
      hostedZone: certificateStack.hostedZone,
      countryWhitelist,
      originVerifyToken,
      crossRegionReferences: true,
      authorizerServiceStack,
    });

    new UcHookServiceStack(this, "UploadcareHookService", {
      stage: props.stage,
      userPoolId,
      alarmTopic: sharedResourceStack.alarmTopic,
      contentFilesystemTable: sharedResourceStack.contentFilesystemTable,
      ucSecret: sharedResourceStack.ucSecret,
      api: hooksApiStack.api,
      webDomainName,
      usageTrackingTable: sharedResourceStack.usageTrackingTable,
      subscriptionTable: sharedResourceStack.subscriptionsTable,
      usersTable: sharedResourceStack.usersTable,
      eventsQueue: sharedResourceStack.eventsQueue,
      eventTable: sharedResourceStack.scheduledEventsTable,
      appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
    });

    new ActiveCampaignHookProcessorStack(this, "ActiveCampaignHookProcessor", {
      stage: props.stage,
      userPoolId,
      alarmTopic: sharedResourceStack.alarmTopic,
      api: hooksApiStack.api,
      webDomainName,
      subscriptionTable: sharedResourceStack.subscriptionsTable,
      usersTable: sharedResourceStack.usersTable,
      eventsQueue: sharedResourceStack.eventsQueue,
      eventTable: sharedResourceStack.scheduledEventsTable,
      appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
    });

    new TableWatcherServiceStack(this, "TableWatcherService", {
      stage: props.stage,
      postTable: sharedResourceStack.postTable,
      eventsQueue: sharedResourceStack.eventsQueue,
      eventTable: sharedResourceStack.scheduledEventsTable,
      alarmTopic: sharedResourceStack.alarmTopic,
      contentFilesystemTable: sharedResourceStack.contentFilesystemTable,
    });

    const paymentWebhookStack = new PaymentWebhookStack(
      this,
      "PaymentWebhookService",
      {
        stage: props.stage,
        subscriptionsTable: sharedResourceStack.subscriptionsTable,
        lemonsqueezySecret: sharedResourceStack.lemonsqueezySecret,
        hooksApi: hooksApiStack.api,
        eventsQueue: sharedResourceStack.eventsQueue,
        eventTable: sharedResourceStack.scheduledEventsTable,
        alarmTopic: sharedResourceStack.alarmTopic,
        appConfigBucket: sharedResourceStack.applicationConfigurationBucket,
      },
    );

    new AlertListenerStack(this, "AlertListenerService", {
      stage: props.stage,
      notificationTopic: sharedResourceStack.notificationTopic,
      alertTopic: sharedResourceStack.alertTopic,
      alarmTopic: sharedResourceStack.alarmTopic,
      manualAlertLogGroups: [
        apiServiceStack.logGroup,
        authenticationServiceStack.logGroup,
        paymentWebhookStack.logGroup,
        redditPostSubmissionServiceStack.logGroup,
        usageTrackerServiceStack.logGroup,
        userPoolStack.socialLinkageLambdaLogGroup,
        postLoaderServiceStack.logGroup,
        eventRunnerServiceStack.logGroup,
      ],
      exceptionAlertLogGroups: [eventRunnerServiceStack.logGroup],
    });

    new EmailSenderServiceStack(this, "EmailSenderService", {
      stage: props.stage,
      sendEmailQueue: sharedResourceStack.sendEmailQueue,
      sendEmailDlq: sharedResourceStack.sendEmailDlq,
      alarmTopic: sharedResourceStack.alarmTopic,
      domainName: webDomainName,
    });

    new CdkCleanupStack(this, "CdkGarbageCollector");
  }
}
