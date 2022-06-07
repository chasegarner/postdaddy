interface BaseError {
  type: "string";
}

export interface CsvUploadError {
  type: "csv";
  missing: string[];
  unknown: string[];
}

export interface NotACsvError {
  type: "badcsv";
}

export type ServerError = CsvUploadError | BaseError | NotACsvError;
