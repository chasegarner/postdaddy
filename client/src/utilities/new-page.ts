/* eslint immutable/no-this: 0 -- Written as a class; must use "this" */

import React, { useMemo } from "react";
import { sleep } from "../utils";

type PaginatorState =
  | "uninitialized"
  | "firstLoad"
  | "loaded"
  | "subsequentLoad"
  | "exhausted"
  | "unrecoverable";

interface Props<ResponseType, ErrorType, DataType, CursorType> {
  requestMaker: (
    cursor: CursorType,
  ) => Promise<[true, ResponseType] | [false, ErrorType]>;
  dataLoader: (response: ResponseType) => DataType[];
  cursorBuilder: (
    response: ResponseType,
    lastCursor: CursorType,
  ) => CursorType | false;
  onError: (error: ErrorType) => boolean;
  onSuccess: (
    data: DataType[],
    lastCursor: CursorType,
    hasNext: boolean,
  ) => void;
}

export class Paginator<ResponseType, ErrorType, DataType, CursorType> {
  private pages: DataType[][];
  private loadError: boolean;

  private currentState: PaginatorState;

  private nextCursor: CursorType;

  private props: Props<ResponseType, ErrorType, DataType, CursorType>;

  constructor(
    props: Props<ResponseType, ErrorType, DataType, CursorType>,
    initialCursor: CursorType,
  ) {
    this.reset(initialCursor);
    this.loadError = false;
    this.props = props;
  }

  getData(): DataType[] {
    return this.pages.flat();
  }

  hasLoadError(): boolean {
    return this.loadError;
  }

  async loadData() {
    if (
      this.currentState === "exhausted" ||
      this.currentState === "unrecoverable"
    ) {
      return;
    }

    const lastState = this.currentState;

    if (this.currentState === "uninitialized") {
      this.currentState = "firstLoad";
    } else {
      this.currentState = "subsequentLoad";
    }

    const [success, responseData] = await this.props.requestMaker(
      this.nextCursor,
    );
    const lastCursor = this.nextCursor;

    if (success) {
      const pageData = this.props.dataLoader(responseData);

      if (pageData.length === 0) {
        this.currentState = "exhausted";
      } else {
        this.pages = [...this.pages, pageData];
        const nextCursor = this.props.cursorBuilder(
          responseData,
          this.nextCursor,
        );
        if (nextCursor === false) {
          this.currentState = "exhausted";
        } else {
          this.nextCursor = nextCursor;
          this.currentState = "loaded";
        }
      }

      this.props.onSuccess(this.getData(), lastCursor, this.hasNext());
    } else {
      const recoverable = this.props.onError(responseData);

      if (this.currentState === "firstLoad") {
        this.loadError = true;
      }

      if (recoverable) {
        this.currentState = lastState;
      } else {
        this.currentState = "unrecoverable";
      }
    }
  }

  updateItemAtIndex(index: number, data: DataType) {
    const itemPosition = this.findItemPositionForFlattenedIndex(index);

    if (itemPosition === undefined) {
      // TODO: Report an issue somehow
    } else {
      const [pageNumber, indexInPage] = itemPosition;
      this.pages[pageNumber]![indexInPage] = data;
    }

    return this.getData();
  }

  deleteItemAtIndex(index: number) {
    const itemPosition = this.findItemPositionForFlattenedIndex(index);

    if (itemPosition === undefined) {
      // TODO: Report an issue somehow
    } else {
      const [pageNumber, indexInPage] = itemPosition;
      this.pages[pageNumber]!.splice(indexInPage, 1);
    }

    return this.getData();
  }

  private findItemPositionForFlattenedIndex(
    index: number,
  ): [pageNumber: number, indexInPage: number] | undefined {
    if (index < 0) {
      throw new Error("Negative index for item update");
    }

    let runningItemCount = 0;

    for (let i = 0; i < this.pages.length; ++i) {
      if (this.pages[i]!.length + runningItemCount > index) {
        return [i, index - runningItemCount];
      }
      runningItemCount += this.pages[i]!.length;
    }

    return undefined;
  }

  private hasNext() {
    return (
      this.currentState === "loaded" || this.currentState === "subsequentLoad"
    );
  }

  reset(initialCursor: CursorType) {
    this.pages = [];
    this.currentState = "uninitialized";
    this.nextCursor = initialCursor;
    this.loadError = false;
  }
}

export class WrappedPaginator<ResponseType, ErrorType, DataType, CursorType> {
  private paginator: Paginator<ResponseType, ErrorType, DataType, CursorType>;

  private stateSetter: React.Dispatch<
    React.SetStateAction<DataType[] | undefined>
  >;

  private hasNextSetter: React.Dispatch<React.SetStateAction<boolean>>;

  private idGetter: (data: DataType) => string;

  constructor(
    paginator: Paginator<ResponseType, ErrorType, DataType, CursorType>,
    stateSetter: React.Dispatch<React.SetStateAction<DataType[] | undefined>>,
    hasNextSetter: React.Dispatch<React.SetStateAction<boolean>>,
    idGetter: (data: DataType) => string,
  ) {
    this.paginator = paginator;
    this.stateSetter = stateSetter;
    this.hasNextSetter = hasNextSetter;
    this.idGetter = idGetter;
  }

  getLatestItem = (data: DataType) => {
    const id = this.idGetter(data);
    return this.paginator.getData().find((item) => this.idGetter(item) === id);
  };

  updateItemUsingId = (newData: DataType) => {
    const id = this.idGetter(newData);
    const matchingIndex = this.paginator
      .getData()
      .findIndex((item) => this.idGetter(item) === id);
    if (matchingIndex === -1) {
      return;
    }
    const data = this.paginator.updateItemAtIndex(matchingIndex, newData);
    this.stateSetter(data);
  };

  deleteItem = (data: DataType) => {
    const id = this.idGetter(data);
    const matchingIndex = this.paginator
      .getData()
      .findIndex((item) => this.idGetter(item) === id);
    if (matchingIndex === -1) {
      return;
    }
    const newData = this.paginator.deleteItemAtIndex(matchingIndex);
    this.stateSetter(newData);
  };

  async reload(initialCursor: CursorType) {
    this.stateSetter(undefined);
    this.hasNextSetter(false);
    this.paginator.reset(initialCursor);
    await this.paginator.loadData();
  }

  loadNext = () => {
    this.paginator.loadData();
  };

  hasLoadError(): boolean {
    return this.paginator.hasLoadError();
  }
}

export function usePaginator<ResponseType, ErrorType, DataType, CursorType>(
  props: Props<ResponseType, ErrorType, DataType, CursorType>,
  idGetter: (data: DataType) => string,
  initialCursor: CursorType,
) {
  const [data, setData] = React.useState<DataType[] | undefined>();
  const [hasNext, setHasNext] = React.useState(false);

  function onSuccess(
    data: DataType[],
    lastCursor: CursorType,
    hasNext: boolean,
  ) {
    props.onSuccess(data, lastCursor, hasNext);
    setData(data);
    setHasNext(hasNext);
  }

  const wrappedPaginator = useMemo(
    () =>
      new WrappedPaginator(
        new Paginator(
          {
            ...props,
            onSuccess,
          },
          initialCursor,
        ),
        setData,
        setHasNext,
        idGetter,
      ),
    [],
  );

  return {
    data,
    hasNext,
    paginator: wrappedPaginator,
  };
}
