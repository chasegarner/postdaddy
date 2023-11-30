import { Context, SQSBatchResponse, SQSEvent } from "aws-lambda";
import {
  EmailMessageBody,
  EmailPayload,
  Recipient,
  emailBuilders,
} from "./model";
import { SES } from "@aws-sdk/client-ses";

const ses = new SES({ region: process.env["AWS_SES_REGION"] });
const domainName: string = process.env["DOMAIN_NAME"] ?? "";

export const handler = async (
  event: SQSEvent,
  _context: Context,
): Promise<SQSBatchResponse> => {
  const failureIds: string[] = [];

  console.info(`Received email send event: ${JSON.stringify(event, null, 2)}`);

  event.Records.forEach((record) => {
    const recordId = record.messageId;

    let emailMessage: EmailPayload;
    try {
      emailMessage = JSON.parse(record.body);
    } catch (e) {
      console.error();
      failureIds.push(recordId);
      return;
    }

    const succeeded = processEmailMessage(ses, emailMessage);
    if (!succeeded) {
      failureIds.push(recordId);
    }
  });

  return generateBatchItemFailures(failureIds);
};

function processEmailMessage(ses: SES, message: EmailPayload) {
  const emailContents = buildEmail(message.body, message.recipient);

  if (emailContents === undefined) {
    return false;
  }

  // TODO: Try/catch
  ses.sendEmail({
    Source: `no-reply@${domainName}`,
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
