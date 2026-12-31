import { useRef } from "react";

/**
 * Sending the same data again repeats the request, so it gets the key of the first one. The API
 * answers a repeated key with the first result, so changed data is a new request.
 */
export function useIdempotencyKey() {
  const lastRef = useRef<{ data: string; key: string } | null>(null);
  return (request: object): string => {
    const data = JSON.stringify(request);
    if (lastRef.current?.data !== data) lastRef.current = { data, key: crypto.randomUUID() };
    return lastRef.current.key;
  };
}
