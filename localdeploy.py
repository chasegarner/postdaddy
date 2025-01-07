import argparse
import json
import pathlib
import subprocess
from typing import Final


APP_NAME: Final = "postdaddy"
DEPENDENCIES: Final = ["node", "docker", "awslocal", "cdk", "cdklocal"]


def main():
    ensure_deps_exist()
    args = parse_args()
    clear_config_if_exists(args.stage)
    hosted_zone_id = create_hosted_zone(args.region, args.domain_name)
    alarm_topic_arn = create_sns_topic(args.region, args.alarm_topic)
    write_secrets(
        args.region, pathlib.Path(f"~/.secretsmanager/{APP_NAME}/").expanduser()
    )  # Reddit key, Telegram secret, etc
    write_config(
        args.stage,
        {
            "domainName": args.domain_name,
            "hostedZoneId": hosted_zone_id,
            "alarmTopicArn": alarm_topic_arn,
        },
    )


def parse_args():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "-s",
        "--stage",
        default="localstack",
        help="Name of the stage to generate the CDK config file for",
    )
    parser.add_argument(
        "-r",
        "--region",
        default="us-west-2",
        help="Region to generate the resources in",
    )
    parser.add_argument(
        "-d",
        "--domain_name",
        default=f"{APP_NAME}.internal",
        help="Domain name to associate with the generated resources",
    )
    parser.add_argument(
        "-a",
        "--alarm_topic",
        default="AlarmTopic",
        help="Name of the SNS topic to send alarms to",
    )
    return parser.parse_args()


def ensure_deps_exist():
    for dep in DEPENDENCIES:
        try:
            subprocess.run(
                ["which", dep],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except subprocess.CalledProcessError:
            raise RuntimeError(f'Dependency "{dep}" not installed on system')


def clear_config_if_exists(stage: str):
    pathlib.Path(get_config_file_name(stage)).unlink(missing_ok=True)


def create_hosted_zone(region: str, domain_name: str):
    try:
        result = subprocess.run(
            [
                "awslocal",
                "route53",
                "create-hosted-zone",
                "--region",
                region,
                "--name",
                domain_name,
                "--caller-reference",
                "r1",
            ],
            capture_output=True,
            text=True,
        )
    except subprocess.CalledProcessError as e:
        raise RuntimeError(e)
    data = json.loads(result.stdout)
    try:
        prefixed_id = data["HostedZone"]["Id"]
    except KeyError:
        raise RuntimeError("Couldn't get id from the HostedZone")
    try:
        return prefixed_id.split("/")[-1]
    except (TypeError, IndexError, ValueError):
        raise RuntimeError(f"Couldn't remove prefix from HostedZone id {prefixed_id}")


def create_sns_topic(region: str, topic_name: str):
    try:
        result = subprocess.run(
            [
                "awslocal",
                "sns",
                "create-topic",
                "--region",
                region,
                "--name",
                topic_name,
            ],
            capture_output=True,
            text=True,
        )
    except subprocess.CalledProcessError as e:
        raise RuntimeError(e)
    data = json.loads(result.stdout)
    try:
        return data["TopicArn"]
    except KeyError:
        raise RuntimeError(f"ARN not found in SNS response: {data}")


def write_secrets(region: str, secrets_directory: pathlib.Path):
    for secret_path in secrets_directory.glob("*.json"):
        create_secret(region, secret_path)


def create_secret(region: str, secret_path: pathlib.Path):
    secret_name = secret_path.name.split(".")[0]
    try:
        subprocess.run(
            [
                "awslocal",
                "secretsmanager",
                "create-secret",
                "--region",
                region,
                "--name",
                secret_name,
                "--secret-string",
                f"file://{secret_path.resolve()}",
            ],
            check=True,
            capture_output=True,
        )
    except subprocess.CalledProcessError:
        raise RuntimeError(f'Failed to create secret "{secret_name}"')


def write_config(stage: str, data: dict[str, str]):
    with open(f"{stage}.config.base.json", mode="r") as config_base_file:
        config_base = json.load(config_base_file)
    config = {**config_base, **data}
    with open(get_config_file_name(stage), mode="w") as config_file:
        json.dump(config, config_file, indent=2)


def get_config_file_name(stage: str):
    return f"{stage}.config.json"


if __name__ == "__main__":
    main()
