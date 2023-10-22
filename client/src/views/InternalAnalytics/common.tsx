import React from "react";
import { hasFlag } from "country-flag-icons";
import * as Flags from "country-flag-icons/react/3x2";
import getUnicodeFlagIcon from "country-flag-icons/unicode";

export function getFlagForCountry(
  countryCode: string | undefined,
  size: number = 24,
) {
  if (countryCode === undefined) {
    return null;
  }
  const code = countryCode.toUpperCase();
  if (hasFlag(code)) {
    const Component = Flags[code as keyof typeof Flags];
    return <Component width={size} />;
  }
  return null;
}

export function getEmojiFlag(countryCode: string | undefined) {
  if (countryCode === undefined) {
    return "";
  }
  return getUnicodeFlagIcon(countryCode);
}

export function getCountryName(isoCode: string) {
  const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
  return regionNames.of(isoCode);
}
