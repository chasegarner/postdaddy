import {
  Body,
  Container,
  Font,
  Head,
  Html,
  Preview,
  Tailwind,
} from "@react-email/components";
import * as React from "react";

interface Props {
  previewText: string;
  children: React.ReactNode;
}

export function BaseTemplate(props: Props) {
  const { previewText, children } = props;
  return (
    <Html>
      <Tailwind>
        {/* https://github.com/resend/react-email/issues/1112 */}
        <head>
          <meta content="text/html; charset=UTF-8" httpEquiv="Content-Type" />
        </head>
        <Preview>{previewText}</Preview>
        <Font
          fontFamily="Inter Variable"
          fallbackFontFamily="sans-serif"
          webFont={{
            url: "https://cdn.jsdelivr.net/fontsource/fonts/inter:vf@latest/latin-wght-normal.woff2",
            format: "woff2",
          }}
          fontWeight={"100 900"}
          fontStyle="normal"
        />
        <Body className="mx-auto my-auto bg-white font-sans">
          <Container className="mx-auto my-[20px] w-full rounded border border-solid border-[#eaeaea] p-[20px] sm:my-[40px] sm:w-[500px]">
            {children}
          </Container>
        </Body>
      </Tailwind>
    </Html>
  );
}

export default BaseTemplate;
