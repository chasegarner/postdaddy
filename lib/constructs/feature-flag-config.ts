import { CfnFeature, CfnProject } from "aws-cdk-lib/aws-evidently";
import { Construct } from "constructs";

interface BooleanFlagLabels {
  forTrue: string;
  forFalse: string;
}

interface BooleanFlagOptions {
  featureName: string;
  description?: string;
  labels?: BooleanFlagLabels;
}

interface AppConfigIntegrationOptions {
  applicationId: string;
  environmentId: string;
}

interface FeatureFlagConfigProps {
  projectName: string;
  appConfigOptions?: AppConfigIntegrationOptions;
}

export class FeatureFlagConfig extends Construct {
  private project: CfnProject;
  constructor(scope: Construct, id: string, props: FeatureFlagConfigProps) {
    super(scope, id);

    this.project = new CfnProject(this, `${props.projectName}-FeatureFlags`, {
      name: props.projectName,
      appConfigResource: props.appConfigOptions
        ? {
            applicationId: props.appConfigOptions.applicationId,
            environmentId: props.appConfigOptions.environmentId,
          }
        : undefined,
    });
  }

  createBooleanFlag(options: BooleanFlagOptions) {
    const feature = new CfnFeature(this, `${options.featureName}-feature`, {
      name: options.featureName,
      project: this.project.name,
      variations: [
        {
          variationName: options.labels?.forTrue ?? "on",
          booleanValue: true,
        },
        {
          variationName: options.labels?.forFalse ?? "off",
          booleanValue: false,
        },
      ],
      defaultVariation: "off",
      description: options.description,
      evaluationStrategy: "ALL_RULES",
    });
    feature.addDependsOn(this.project);
  }
}
