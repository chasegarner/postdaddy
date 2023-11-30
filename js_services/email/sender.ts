import { Context, SQSBatchResponse, SQSEvent } from "aws-lambda";
import {
  EmailMessageBody,
  EmailPayload,
  Recipient,
  emailBuilders,
} from "./model";
import { SES } from "@aws-sdk/client-ses";

const ses = new SES();
const domainName: string = process.env["DOMAIN_NAME"] ?? "";
const stage: string = process.env["DOMAIN_NAME"] ?? "dev";

export async function handler(
  event: SQSEvent,
  _context: Context,
): Promise<SQSBatchResponse> {
  const failureIds: string[] = [];

  console.info(process.env["DOMAIN_NAME"]);

  console.info(`Received email send event: ${JSON.stringify(event, null, 2)}`);

  const processingPromises = event.Records.map(async (record) => {
    const recordId = record.messageId;

    let emailMessage: EmailPayload;
    try {
      emailMessage = JSON.parse(record.body);
    } catch (e) {
      console.error(
        "Failed to parse messages body to JSON, body: %s",
        record.body,
      );
      failureIds.push(recordId);
      return;
    }

    const succeeded = await processEmailMessage(ses, emailMessage, stage);
    if (!succeeded) {
      console.error("Failed to send email");
      failureIds.push(recordId);
    }
  });

  await Promise.all(processingPromises);

  return generateBatchItemFailures(failureIds);
}

async function processEmailMessage(
  ses: SES,
  message: EmailPayload,
  stage: string,
) {
  const emailContents = buildEmail(message.body, message.recipient);

  if (emailContents === undefined) {
    console.error("Could not generate email contents");
    return false;
  }

  try {
    const output = await ses.sendEmail({
      ConfigurationSetName: message.configuration_set_name,
      Source: `PostDaddy${
        stage === "prod" ? "" : ` (${stage})`
      } <no-reply@${domainName}>`,
      Destination: {
        ToAddresses: [message.recipient.email],
      },
      Message: {
        Body: {
          Html: {
            Charset: "UTF-8",
            Data: emailContents.contents,
          },
        },
        Subject: {
          Charset: "UTF-8",
          Data: emailContents.subject,
        },
      },
    });
    console.info(JSON.stringify(output));
  } catch (e) {
    console.error("Error hit");
    console.error(e);
    return false;
  }

  return true;
}

function buildEmail(body: EmailMessageBody, recipient: Recipient) {
  const builder = emailBuilders[body.type];

  if (builder === undefined) {
    console.log(
      "Couldn't find a email builder for message %s",
      JSON.stringify(body),
    );
    return undefined;
  }

  return builder(domainName, recipient, body);
}

function generateBatchItemFailures(failureIds: string[]): {
  batchItemFailures: { itemIdentifier: string }[];
} {
  return {
    batchItemFailures: failureIds.map((id) => ({ itemIdentifier: id })),
  };
}
