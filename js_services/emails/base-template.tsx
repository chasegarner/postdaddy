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
    // Wrapping Html with Tailwind is probably wrong but it doesn't work to move it one level down
    // Will revisit when the team gets its shit together
    <Tailwind>
      <Html>
        <Head />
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
        {/* Responsive styles aren't working either, will revisit at a later version of react-email */}
        <Body className="mx-auto my-auto bg-white font-sans">
          <Container className="mx-auto my-[20px] w-full rounded border border-solid border-[#eaeaea] p-[20px] sm:my-[40px] sm:w-[500px]">
            {children}
          </Container>
        </Body>
      </Html>
    </Tailwind>
  );
}

export default BaseTemplate;
