import React, {ReactNode} from 'react';
import {ErrorView} from './StateView';

type QueryViewProps<T> = {
  query: {data: T | undefined; isError: boolean; refetch: () => unknown};
  skeleton: ReactNode;
  children: (data: T) => ReactNode;
};

// The data of a query, or its skeleton, or a retry when the first load failed.
export const QueryView = <T,>({
  query,
  skeleton,
  children,
}: QueryViewProps<T>) => {
  if (query.data !== undefined) {
    return <>{children(query.data)}</>;
  }
  return query.isError ? (
    <ErrorView onRetry={query.refetch} />
  ) : (
    <>{skeleton}</>
  );
};
