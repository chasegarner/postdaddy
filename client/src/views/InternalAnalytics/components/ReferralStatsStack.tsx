import React from "react";
import { useIsDesktop } from "../../../hooks/desktop";
import {
  Grid,
  GridItem,
  Spinner,
  Stat,
  StatLabel,
  StatNumber,
} from "@chakra-ui/react";
import { Card } from "../../../components/Card";
import { UserReferralInfo } from "../../../api/internal_analytics";
import { formatPercentage } from "../../../utilities/number";
import { CustomerType } from "../types";

type Props = {
  referrals: UserReferralInfo[] | undefined | "error";
  customerType: CustomerType | undefined;
};

export function ReferralStatsStack(props: Props) {
  const { referrals, customerType } = props;
  const isDesktop = useIsDesktop();

  const conversionInfo =
    referrals !== undefined && typeof referrals !== "string"
      ? computeConversionInfo(referrals)
      : undefined;

  return (
    <Grid
      gap={6}
      gridAutoRows="1fr"
      templateColumns={isDesktop ? "1fr 1fr 1fr" : "1fr 1fr"}
    >
      <GridItem>
        <Card height="100%">
          <Stat>
            <StatLabel>
              {customerType === undefined ? "Sign Ups" : "Total"}
            </StatLabel>
            {referrals === undefined && <Spinner size="sm" mt="2" />}
            {referrals === "error" && <StatNumber>—</StatNumber>}
            {conversionInfo !== undefined && (
              <StatNumber>{conversionInfo.signUps}</StatNumber>
            )}
          </Stat>
        </Card>
      </GridItem>
      {customerType === undefined && (
        <GridItem>
          <Card height="100%">
            <Stat>
              <StatLabel>Conversions</StatLabel>
              {referrals === undefined && <Spinner size="sm" mt="2" />}
              {referrals === "error" && <StatNumber>—</StatNumber>}
              {conversionInfo !== undefined && (
                <StatNumber>{conversionInfo.conversions}</StatNumber>
              )}
            </Stat>
          </Card>
        </GridItem>
      )}
      {customerType === undefined && (
        <GridItem>
          <Card height="100%">
            <Stat>
              <StatLabel>Conversion Rate</StatLabel>
              {referrals === undefined && <Spinner size="sm" mt="2" />}
              {referrals === "error" && <StatNumber>—</StatNumber>}
              {conversionInfo !== undefined && (
                <StatNumber>{conversionInfo.conversionRate}</StatNumber>
              )}
            </Stat>
          </Card>
        </GridItem>
      )}
    </Grid>
  );
}

function computeConversionInfo(referrals: UserReferralInfo[]) {
  let signUpCount = 0;
  let conversionCount = 0;

  for (const referral of referrals) {
    signUpCount += 1;
    if (referral.conversion) {
      conversionCount += 1;
    }
  }

  return {
    signUps: signUpCount,
    conversions: conversionCount,
    conversionRate:
      signUpCount === 0
        ? "N/A"
        : `${formatPercentage(conversionCount / signUpCount)}%`,
  };
}
