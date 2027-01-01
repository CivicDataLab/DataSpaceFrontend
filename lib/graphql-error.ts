/**
 * graphql-request puts the whole request and response into `message`, and
 * screens show `message`. A refusal must read as the server's own words.
 * Only for a 200 answer: other failures keep the status code in the message.
 */
export function withServerMessage<TError>(error: TError): TError {
  const { response } = (error ?? {}) as {
    response?: { status?: number; errors?: Array<{ message?: string }> };
  };
  const message =
    response?.status === 200 ? response.errors?.[0]?.message?.trim() : '';
  if (message && error instanceof Error) error.message = message;
  return error;
}
