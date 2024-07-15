import { Button, ButtonProps, Stack } from "@chakra-ui/react";
import React from "react";
import { useIsDesktop } from "@/hooks/desktop";
import {
  Continent,
  ReferralSource,
  CustomerType,
  continentCodeToFullName,
  knownReferralTypesToUserFriendlyName,
  customerTypeToUserFriendlyString,
} from "@/views/InternalAnalytics/types";
import { SingleSelectFilterButton } from "@/components/filter/button/SingleSelectFilterButton";
import { getCountryName, getEmojiFlag } from "@/views/InternalAnalytics/common";

type Props = {
  buttonSize: ButtonProps["size"];
  knownCountries: string[];
  source: ReferralSource | undefined;
  setSource: (source: ReferralSource | undefined) => void;
  customerType: CustomerType | undefined;
  setCustomerType: (type: CustomerType | undefined) => void;
  country: string | undefined;
  setCountry: (country: string | undefined) => void;
  continent: Continent | undefined;
  setContinent: (continent: Continent | undefined) => void;
  filtersEnabled: boolean;
  clearAllFilters: () => void;
};

const knownCountryNamesMap: Map<string, string | undefined> = new Map();

export function ReferralsFilterToolbar(props: Props) {
  const isDesktop = useIsDesktop();

  const {
    buttonSize,
    knownCountries,
    source,
    setSource,
    customerType,
    setCustomerType,
    country,
    setCountry,
    continent,
    setContinent,
    filtersEnabled,
    clearAllFilters,
  } = props;

  getKnownCountryNames(knownCountryNamesMap, knownCountries);

  return (
    <Stack
      alignContent="stretch"
      direction={isDesktop ? "row" : "column"}
      flex={1}
      px={isDesktop ? 0 : 4}
      rowGap={isDesktop ? "10px" : undefined}
      spacing={3}
      wrap="wrap"
    >
      <SingleSelectFilterButton
        size={buttonSize}
        unselectedLabel="Source"
        selectedOption={
          source === undefined
            ? undefined
            : {
                label: knownReferralTypesToUserFriendlyName[source],
                value: source,
              }
        }
        options={Object.entries(knownReferralTypesToUserFriendlyName).map(
          ([key, value]) => ({ label: value, value: key }),
        )}
        onSelect={(option) => {
          if (option === undefined) {
            setSource(undefined);
            return;
          }
          setSource(option.value as ReferralSource);
        }}
      />
      <SingleSelectFilterButton
        size={buttonSize}
        unselectedLabel="Customer Type"
        selectedOption={
          customerType === undefined
            ? undefined
            : {
                label: customerTypeToUserFriendlyString[customerType],
                value: customerType,
              }
        }
        options={Object.entries(customerTypeToUserFriendlyString).map(
          ([key, value]) => ({ label: value, value: key }),
        )}
        onSelect={(option) => {
          if (option === undefined) {
            setCustomerType(undefined);
            return;
          }
          setCustomerType(option.value as CustomerType);
        }}
      />
      <SingleSelectFilterButton
        size={buttonSize}
        unselectedLabel="Country"
        selectedOption={
          country === undefined
            ? undefined
            : {
                label: `${getEmojiFlag(country)} ${getCountryName(country)}`,
                value: country,
              }
        }
        options={[...knownCountryNamesMap].map(([key, value]) => ({
          label: `${getEmojiFlag(key)} ${value}`,
          value: key,
        }))}
        onSelect={(option) => {
          if (option === undefined) {
            setCountry(undefined);
            return;
          }
          setCountry(option.value as Continent);
        }}
      />
      <SingleSelectFilterButton
        size={buttonSize}
        unselectedLabel="Continent"
        selectedOption={
          continent === undefined
            ? undefined
            : {
                label: continentCodeToFullName[continent],
                value: continent,
              }
        }
        options={Object.entries(continentCodeToFullName).map(
          ([key, value]) => ({ label: value, value: key }),
        )}
        onSelect={(option) => {
          if (option === undefined) {
            setContinent(undefined);
            return;
          }
          setContinent(option.value as Continent);
        }}
      />
      {filtersEnabled && (
        <Button
          onClick={() => clearAllFilters()}
          size={buttonSize}
          variant="ghost"
        >
          Clear all
        </Button>
      )}
    </Stack>
  );
}

function getKnownCountryNames(
  countryMap: Map<string, string | undefined>,
  countries: string[],
) {
  const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
  for (const countryCode of countries) {
    countryMap.set(countryCode, regionNames.of(countryCode));
  }
  return countryMap;
}
