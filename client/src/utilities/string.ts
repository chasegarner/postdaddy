export function makeGrammaticalList(
  items: string[],
  conjunction: string = "and",
  quoteItems: boolean = true,
) {
  if (items.length === 0) {
    return "";
  }
  if (items.length === 1) {
    return quoteItems ? `"${items[0]}"` : items[0];
  }

  let result = "";

  for (const index in items) {
    if (Number.parseInt(index, 10) === items.length - 1) {
      result += `${conjunction} ${quoteItems ? '"' : ""}${items[index]}${
        quoteItems ? '"' : ""
      }`;
    } else {
      result += `${quoteItems ? '"' : ""}${items[index]}${
        quoteItems ? '"' : ""
      }${items.length > 2 ? "," : ""} `;
    }
  }

  return result;
}

export function truncateStringWithEllipsis(
  toShorten: string,
  targetLength: number,
) {
  if (toShorten.length < targetLength) {
    return toShorten;
  }
  return `${toShorten.slice(
    0,
    targetLength - Math.min(3, toShorten.length),
  )}...`;
}

export function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

export function isBooleanString(value: string) {
  return ["true", "false"].includes(value.trim().toLowerCase());
}

export function formatCurrency(
  value: number,
  currency: string,
  fractionDigits = 2,
) {
  if (Math.floor(value) === value) {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: fractionDigits,
      minimumFractionDigits: fractionDigits,
    }).format(value);
  }
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
  }).format(value);
}

export function formatBytes(a: number, b = 2) {
  if (!Number(a)) {
    return "0 bytes";
  }
  // Change 1000 to 1024 for [X]iB format
  const c = b < 0 ? 0 : b,
    d = Math.floor(Math.log(a) / Math.log(1000));
  return `${Number.parseFloat((a / 1000 ** d).toFixed(c))} ${
    ["Bytes", "KB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"][d]
  }`;
}
